"""Sarvam hears first and reads eleven languages aloud; the others stand in.

No network: httpx.post is replaced.
"""

import base64
import io
import wave

import httpx
import numpy as np
import pytest
from sqlmodel import Session, SQLModel, create_engine

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.models.marketing import MediaFile
from app.services.ai import ears, groq, sarvam
from app.services.i18n import speech


@pytest.fixture
def calls(monkeypatch):
    """Every request made, and the (status, body) Sarvam answers with."""
    seen: list[dict] = []
    answer = {"status": 200, "body": {"transcript": "माझं नाव सीता"}}

    def post(url, **kwargs):
        seen.append({"url": url, **kwargs})
        return httpx.Response(answer["status"], json=answer["body"])

    monkeypatch.setattr(sarvam.httpx, "post", post)
    monkeypatch.setattr(settings, "SARVAM_API_KEY", "key")
    monkeypatch.setattr(type(settings), "demo_ai", property(lambda self: False))
    return seen, answer


def wav(samples: np.ndarray, rate: int = 16_000) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(rate)
        f.writeframes(samples.astype("<i2").tobytes())
    return out.getvalue()


@pytest.mark.parametrize(
    ("ours", "theirs"),
    [("mr", "mr-IN"), ("or", "od-IN"), ("sat", "sat-IN"), ("en", "unknown"), (None, "unknown")],
)
def test_language_codes(calls, ours, theirs):
    assert sarvam.transcribe(b"x", "audio/webm;codecs=opus", ours) == "माझं नाव सीता"
    assert calls[0][0]["data"]["language_code"] == theirs


def test_a_long_answer_is_cut_at_a_pause_and_loses_nothing(calls):
    rate = 16_000
    loud = np.full(70 * rate, 8_000)
    loud[25 * rate : 26 * rate] = 0  # she takes a breath
    audio = wav(loud)
    parts = sarvam._parts(audio)
    frames = []
    for part in parts:
        with wave.open(io.BytesIO(part)) as f:
            frames.append(f.getnframes())
    assert sum(frames) == len(loud)
    assert max(frames) <= 30 * rate
    assert 25 * rate <= frames[0] <= 26 * rate
    assert sarvam.transcribe(audio, "audio/wav", "mr").count("सीता") == len(parts)


def test_out_of_credits_hands_over_to_groq(calls, monkeypatch):
    calls[1].update(status=402, body={"error": {"code": "insufficient_quota_error"}})
    monkeypatch.setattr(groq, "hears", lambda language: True)
    monkeypatch.setattr(groq, "transcribe", lambda *a: "from groq")
    assert ears.hear(b"x", "audio/wav", "mr") == "from groq"


def test_nobody_heard_it_is_empty_not_an_error(calls, monkeypatch):
    calls[1].update(status=500, body={})
    monkeypatch.setattr(groq, "hears", lambda language: False)
    assert ears.hear(b"x", "audio/wav", "sat") == ""


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    SQLModel.metadata.create_all(engine, tables=[MediaFile.__table__])
    with Session(engine) as s:
        yield s


def test_listen_uses_sarvam_for_its_languages_and_gemini_for_the_rest(calls, session, monkeypatch):
    seen, answer = calls
    answer["body"] = {"audios": [base64.b64encode(b"sarvam").decode()]}
    monkeypatch.setattr(speech, "_gemini", lambda text, language: b"gemini")
    assert speech.speak(session, "తెలుగు", "te") == b"sarvam"
    assert speech.speak(session, "తెలుగు", "te") == b"sarvam"
    assert len(seen) == 1  # the second time it was kept
    assert speech.speak(session, "नेपाली", "ne") == b"gemini"
    assert len(seen) == 1


def test_listen_falls_back_to_gemini_then_says_so(calls, session, monkeypatch):
    calls[1].update(status=402, body={})
    monkeypatch.setattr(speech, "_gemini", lambda text, language: b"gemini")
    assert speech.speak(session, "मराठी", "mr") == b"gemini"

    def down(text, language):
        raise ProviderUnavailableError("busy")

    monkeypatch.setattr(speech, "_gemini", down)
    with pytest.raises(ProviderUnavailableError):
        speech.speak(session, "दुसरं", "mr")


@pytest.mark.parametrize(("status", "tried"), [(402, 2), (429, 2), (403, 2), (500, 1), (400, 1)])
def test_the_second_key_is_tried_only_when_the_first_is_the_problem(
    monkeypatch, calls, status, tried
):
    used: list[str] = []

    def post(url, **kwargs):
        used.append(kwargs["headers"]["api-subscription-key"])
        code = status if used[-1] == "key" else 200
        return httpx.Response(code, json={"transcript": "सीता"})

    monkeypatch.setattr(sarvam.httpx, "post", post)
    monkeypatch.setattr(settings, "SARVAM_API_KEY_FALLBACK", "spare")
    if tried == 2:
        assert sarvam.transcribe(b"x", "audio/webm", "mr") == "सीता"
    else:
        with pytest.raises(ProviderUnavailableError):
            sarvam.transcribe(b"x", "audio/webm", "mr")
    assert used == ["key", "spare"][:tried]
