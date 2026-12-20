"""Sarvam: the first ears for every voice note, and the voice for eleven languages.

Trained on Indian speech. Saaras hears all 22 scheduled languages and English;
Bulbul reads ten of them and English aloud. Both are paid from credits: about
half a rupee a minute heard, and two rupees per thousand characters read.

One call takes at most 30 seconds of audio, so a longer answer is cut at its
quietest moments and heard in parts.
"""

from __future__ import annotations

import base64
import io
import wave

import httpx

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.core.logging import get_logger
from app.services.ai.provider import ListingProvider
from app.services.ai.schema import GeneratedListing
from app.services.i18n.languages import BY_CODE

log = get_logger(__name__)

BASE = "https://api.sarvam.ai"
STT_MODEL = "saaras:v4"
TTS_MODEL = "bulbul:v4-flash"

# Refusals that are about the key, so another one may still work: bad or
# revoked (401, 403), out of credits (402), over its limit (429).
TRY_NEXT_KEY = {401, 402, 403, 429}

# Sarvam takes 30 s a call. Parts end at a pause somewhere in this stretch.
PART_MIN_S, PART_MAX_S = 20, 29

# Who reads each language. Malayalam and Odia have no voice of their own, but
# the docs allow any: the language code decides how the text is read.
VOICES = {
    "en": "simran_en_conversation",
    "hi": "ritu_hi_customer_warm",
    "mr": "ishita_mr_conversational",
    "te": "pooja_te_conversation",
    "ta": "vijay_ta_narration",
    "bn": "roopa_bn_conversational",
    "gu": "pooja_gu_conversational",
    "kn": "chaitra_kn_conversation",
    "pa": "anand_pa_conversation",
    "ml": "chaitra_kn_conversation",
    "or": "roopa_bn_conversational",
}


def keys() -> list[str]:
    """The keys to try, in order. The second takes over when the first is refused."""
    both = [settings.SARVAM_API_KEY, settings.SARVAM_API_KEY_FALLBACK]
    return [k for k in dict.fromkeys(both) if k]


def available() -> bool:
    return bool(keys()) and not settings.demo_ai


def _code(language: str | None) -> str:
    """Our code to Sarvam's: "or" is "od-IN" there. "unknown" lets it detect."""
    base = (language or "").split("-")[0].lower()
    if base not in BY_CODE:
        return "unknown"
    return "od-IN" if base == "or" else f"{base}-IN"


def _post(path: str, **kwargs) -> dict:
    if not available():
        raise ProviderUnavailableError("SARVAM_API_KEY is not set")
    for number, key in enumerate(keys(), start=1):
        try:
            res = httpx.post(
                BASE + path,
                headers={"api-subscription-key": key},
                timeout=httpx.Timeout(25.0, connect=5.0),
                **kwargs,
            )
        except httpx.HTTPError as exc:
            # The network, not the key: a second key would only make her wait.
            raise ProviderUnavailableError(f"Sarvam could not be reached: {exc}") from exc
        if res.status_code == 200:
            return res.json()
        if res.status_code == 402:
            # Not a glitch: this key fails until someone tops its account up.
            log.error("sarvam_out_of_credits", path=path, key=number)
        if res.status_code not in TRY_NEXT_KEY:
            break
        log.warning("sarvam_key_refused", path=path, key=number, status=res.status_code)
    raise ProviderUnavailableError(f"Sarvam refused ({res.status_code}): {res.text[:200]}")


def _parts(audio: bytes) -> list[bytes]:
    """A WAV in pieces Sarvam accepts. Anything else is passed on as it is."""
    try:
        with wave.open(io.BytesIO(audio)) as f:
            params, pcm = f.getparams(), f.readframes(f.getnframes())
    except (wave.Error, EOFError):
        return [audio]
    if params.sampwidth != 2 or len(pcm) <= PART_MAX_S * params.framerate * params.nchannels * 2:
        return [audio]

    import numpy as np

    samples = np.frombuffer(pcm, "<i2").reshape(-1, params.nchannels)
    rate, step = params.framerate, params.framerate // 5  # listen 0.2 s at a time
    cuts = [0]
    while len(samples) - cuts[-1] > PART_MAX_S * rate:
        starts = range(cuts[-1] + PART_MIN_S * rate, cuts[-1] + PART_MAX_S * rate - step, step)
        quietest = min(starts, key=lambda i: np.abs(samples[i : i + step].astype(int)).mean())
        cuts.append(quietest + step // 2)
    cuts.append(len(samples))

    out = []
    for start, end in zip(cuts, cuts[1:], strict=False):
        part = io.BytesIO()
        with wave.open(part, "wb") as f:
            f.setparams(params)
            f.writeframes(samples[start:end].tobytes())
        out.append(part.getvalue())
    return out


def transcribe(audio: bytes, mime: str = "audio/wav", language: str | None = None) -> str:
    """Audio to text in the language spoken. Raises ProviderUnavailableError.

    `language` is what her screen is in. Someone with an English screen often
    speaks Hindi or Marathi, so English is detected, never assumed.
    """
    mime = (mime or "audio/wav").split(";")[0].strip().lower()
    code = _code(language)
    if code == "en-IN":
        code = "unknown"
    heard = []
    for part in _parts(audio):
        out = _post(
            "/speech-to-text",
            files={"file": ("voice", part, mime)},
            data={"model": STT_MODEL, "mode": "transcribe", "language_code": code},
        )
        heard.append((out.get("transcript") or "").strip())
    text = " ".join(t for t in heard if t)
    log.info("sarvam_heard", chars=len(text), language=code, parts=len(heard))
    return text


def speaks(language: str) -> bool:
    return available() and language in VOICES


def say(text: str, language: str) -> bytes:
    """A WAV of `text`. Raises ProviderUnavailableError."""
    out = _post(
        "/text-to-speech",
        json={
            "text": text,
            "language_code": _code(language),
            "model": TTS_MODEL,
            "speaker": VOICES[language],
            "pace": 0.95,
        },
    )
    try:
        return base64.b64decode(out["audios"][0])
    except (KeyError, IndexError, ValueError) as exc:
        raise ProviderUnavailableError("Sarvam returned no audio") from exc


class SarvamProvider(ListingProvider):
    name = "sarvam"

    def healthy(self) -> bool:
        return available()

    def generate(
        self,
        audio: bytes,
        mime_type: str,
        language_hint: str | None = None,
    ) -> GeneratedListing:
        transcript = transcribe(audio, mime_type, language_hint)

        from app.services.ai.text_listing import listing_from_text

        listing = listing_from_text(transcript, language=language_hint or "hi")
        listing.transcript = transcript
        listing.detected_language = language_hint or "hi"
        return listing
