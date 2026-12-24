"""One question, one short spoken answer.

Asking everything at once and pulling fields out of one long voice note failed
in practice: she does not know what to say, half the fields come back empty,
and one bad recording loses all of it. Now each screen asks one thing, she
answers, sees what we heard, fixes it if needed, and moves on.

Cost: each answer is one Sarvam call (under a paisa a second; Groq Whisper
stands in, free, when Sarvam cannot) plus, for short fields only, one tiny text
call to pull the value out ("twenty two years" -> 22). Story answers need no
text call: what she said is the answer. Gemini is only used when both fail. The
listing itself is then written by one Gemini call from the answers as text,
which is cheaper than sending Gemini the audio.

Like a person listening, it asks back when it did not get it: an answer that
is empty, off the question or too vague comes back with one short follow-up
question ("Which village is that in?"). The screen asks it once, then moves on
whatever she says, so nobody gets stuck in a loop.
"""

from __future__ import annotations

import json
import re

from app.core.errors import ProviderUnavailableError
from app.core.logging import get_logger
from app.services.ai import ears, groq, script

log = get_logger(__name__)

# What each field is, for the small extraction step. Story fields are absent:
# for them the transcript is the value.
SHORT_FIELDS: dict[str, tuple[str, str]] = {
    "name": ("her name", "string, her name in English (Latin) letters, as it sounds"),
    "village": ("her village or town", "string, its usual English spelling"),
    "district": (
        "her district",
        "string, the official English spelling of the Indian district, e.g. "
        "'Kachchh' for कच्छ; speech recognition may have misheard it slightly",
    ),
    "craft": (
        "her craft, in a few words",
        "string, in English, e.g. 'silk weaving', 'shawl weaving'; keep the item she named",
    ),
    "years_experience": ("how many years she has done this craft", "whole number or null"),
    "hours_of_work": ("how many hours this piece took", "number of hours or null"),
    "material_cost": ("what the materials cost in rupees", "number of rupees or null"),
}
STORY_FIELDS = {"what", "how", "how_long", "special", "free"}

QUESTION = {
    "name": "What is your name?",
    "village": "Which village or town are you from?",
    "district": "Which district is that in?",
    "craft": "What do you make?",
    "years_experience": "How many years have you been doing this work?",
    "hours_of_work": "How many hours did this piece take?",
    "material_cost": "How much did the materials cost?",
    "what": "What is this piece?",
    "how": "How did you make it?",
    "how_long": "How long did it take to make?",
    "special": "What makes it special?",
    "free": "Anything else a buyer should know?",
}
FIELDS = set(SHORT_FIELDS) | STORY_FIELDS

NUMERIC = {"years_experience", "hours_of_work", "material_cost"}
# Short text answers that are shown to her in her own script and stored in
# English as well: "देवांश" on her screen, "Devansh" as the main record.
BOTH_SCRIPTS = {"name", "village", "district", "craft"}


def hear(audio: bytes, mime: str, language: str | None = None) -> str:
    """Word for word, in the language spoken. Sarvam, then Groq, then Gemini.

    When her language has its own script and the words come back in Latin
    letters ("maza nav Sita"), they are rewritten into that script, so a
    Marathi answer reads as Marathi on her screen.
    """
    text = ears.hear(audio, mime, language) or _gemini_hear(audio, mime, language)
    return to_script(text, language)


def to_latin(text: str, language: str | None = None) -> str | None:
    """A name in English letters, as it sounds ("देवांश" -> "Devansh"). None on failure."""
    if script.is_latin(text):
        return text
    system = (
        "Write this Indian name or place in English (Latin) letters, the way it is usually "
        'spelled in India, as it sounds. Do not translate it. Reply with JSON only: {"text": ...}.'
    )
    try:
        out = _extract(system, text)
    except ProviderUnavailableError as exc:
        log.warning("answer_latin_failed", error=str(exc)[:200])
        return None
    latin = str(out.get("text") or "").strip()
    return latin if latin and script.is_latin(latin) else None


def to_script(text: str, language: str | None) -> str:
    """The same words in her language's own script. Unchanged when already right."""
    if script.in_right_script(text, language) or not script.is_latin(text):
        return text
    name = script.name_of(language)
    system = (
        f"The text is {name} speech that was written down in Latin letters, or partly in "
        f"English. Rewrite it in the {name} script, word for word. Every word goes into the "
        f"{name} script, names and places too, written as they sound. Do not translate "
        "anything, English words she used included. Keep digits as digits. "
        'Reply with JSON only: {"text": ...}.'
    )
    try:
        out = _extract(system, text)
    except ProviderUnavailableError as exc:
        log.warning("answer_script_fix_failed", language=language, error=str(exc)[:200])
        return text
    fixed = str(out.get("text") or "").strip()
    # Better is enough: a word left in Latin letters still beats a whole line of them.
    better = script.share_in_script(fixed, language) > script.share_in_script(text, language)
    return fixed if fixed and better else text


class Heard:
    """What one answer gave us, and what to ask back if it was not enough."""

    def __init__(
        self,
        value: str | float | None,
        follow_up: str | None = None,
        value_en: str | float | None = None,
    ):
        # `value` is what she sees: her own script for name, village, craft.
        # `value_en` is the English form we store as the main record.
        self.value = value
        self.follow_up = follow_up
        self.value_en = value if value_en is None else value_en


def value_of(
    field: str, transcript: str, follow_up_asked: bool = False, language: str | None = None
) -> Heard:
    """The answer's value, plus a follow-up question when it did not answer.

    One small text call does both. `follow_up_asked`: we already asked back
    once for this question, so take what she said and do not ask again.
    `language`: what she speaks; name, village and craft also come back in
    its script, for her screen.
    """
    transcript = transcript.strip()
    question = QUESTION.get(field, "")
    if not transcript:
        again = None if follow_up_asked else "I could not hear that. Could you say it again?"
        return Heard(None, again)
    if field in NUMERIC:
        quick = _plain_number(transcript)
        if quick is not None:
            return Heard(quick)

    if field in STORY_FIELDS:
        shape = "the transcript itself, unchanged"
        what = f"an answer to: {question}"
    else:
        what, shape = SHORT_FIELDS[field]
    ask = (
        "" if follow_up_asked else
        ' Also "follow_up": if the answer is empty, off the question, or too vague for a '
        "buyer to understand, one short, warm question to ask her back, in the language she "
        "answered in, about exactly what is missing (for example, which material, or which "
        'district). Otherwise null. Ask back only when it really matters.'
    )
    local = field in BOTH_SCRIPTS and script.has_script(language)
    also = (
        f' Also "value_local": the same value written in the {script.name_of(language)} '
        "script, as she said it (a name or place is written as it sounds, not translated; "
        "a craft is said the way she would say it), or null when value is null."
        if local else ""
    )
    keys = '"value": ..., "value_local": ..., "follow_up": ...' if local else (
        '"value": ..., "follow_up": ...'
    )
    system = (
        "An Indian artisan answered one question by voice; you get the transcript, in any "
        f"language. The question was: {question!r}; it asked for {what}. Reply with JSON "
        f"only: {{{keys}}}. value is {shape}. Convert number words "
        "in any language to digits. If she did not answer it, value is null." + also + ask
    )
    try:
        out = _extract(system, transcript)
    except ProviderUnavailableError as exc:
        log.warning("answer_extract_failed", field=field, error=str(exc)[:200])
        return Heard(None if field in NUMERIC else transcript)

    follow = None if follow_up_asked else (str(out.get("follow_up") or "").strip() or None)
    value = out.get("value")
    if field in STORY_FIELDS:
        return Heard(transcript, follow)
    if field in NUMERIC:
        try:
            return Heard(float(value) if value is not None else None, follow)
        except (TypeError, ValueError):
            return Heard(None, follow)
    english = str(value).strip() if value else None
    if not local:
        return Heard(english, follow)
    shown = str(out.get("value_local") or "").strip()
    if not shown or not script.in_right_script(shown, language):
        shown = english
    return Heard(shown, follow, value_en=english)


def _plain_number(text: str) -> float | None:
    """"22", "22 years", "about 1500 rupees": no model needed."""
    found = re.findall(r"\d+(?:[.,]\d+)?", text.replace(",", ""))
    if len(found) == 1:
        try:
            return float(found[0])
        except ValueError:
            return None
    return None


def extract(system: str, transcript: str) -> dict:
    """One small JSON answer about what she said: Groq, then Gemini."""
    return _extract(system, transcript)


def _extract(system: str, transcript: str) -> dict:
    if groq.available():
        try:
            return groq.json_answer(system, transcript)
        except ProviderUnavailableError as exc:
            log.warning("answer_groq_text_fell_back", error=str(exc)[:200])
    return _gemini_json(system, transcript)


def _gemini_client(timeout_ms: int):
    from google import genai
    from google.genai import types

    from app.core.config import settings

    if not settings.listing_api_key:
        raise ProviderUnavailableError("No Gemini key is set")
    client = genai.Client(
        api_key=settings.listing_api_key, http_options=types.HttpOptions(timeout=timeout_ms)
    )
    return client, types


def _gemini_hear(audio: bytes, mime: str, language: str | None = None) -> str:
    from app.services.ai import gemini_call
    from app.services.ai.kit import FAST_MODELS

    client, types = _gemini_client(20_000)
    try:
        response = gemini_call.generate(
            client,
            models=FAST_MODELS,
            deadline_s=30,
            contents=[
                types.Part.from_bytes(data=audio, mime_type=mime),
                "Write down exactly what is said, word for word, in the language and "
                "script it is spoken in. Nothing else."
                + (
                    f" She speaks {script.name_of(language)}: write it in the "
                    f"{script.name_of(language)} script, never in Latin letters."
                    if script.has_script(language) else ""
                ),
            ],
            config=types.GenerateContentConfig(
                temperature=0, thinking_config=types.ThinkingConfig(thinking_budget=0)
            ),
        )
    except Exception as exc:  # noqa: BLE001
        raise ProviderUnavailableError(f"Could not hear the answer: {exc}") from exc
    return (response.text or "").strip()


def _gemini_json(system: str, transcript: str) -> dict:
    from app.services.ai import gemini_call
    from app.services.ai.kit import FAST_MODELS

    client, types = _gemini_client(15_000)
    try:
        response = gemini_call.generate(
            client,
            models=FAST_MODELS,
            deadline_s=20,
            contents=[system, f"Transcript: {transcript}"],
            config=types.GenerateContentConfig(
                temperature=0,
                response_mime_type="application/json",
                thinking_config=types.ThinkingConfig(thinking_budget=0),
            ),
        )
        return json.loads(response.text or "{}")
    except Exception as exc:  # noqa: BLE001
        raise ProviderUnavailableError(f"Could not read the answer: {exc}") from exc
