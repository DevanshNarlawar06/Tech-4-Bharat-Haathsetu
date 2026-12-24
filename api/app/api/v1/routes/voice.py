"""POST /voice/answer: one spoken answer to one question.

The screens ask one thing at a time (name, then village, then what the piece
is...). Each answer comes here, and she sees what we heard before going on.
Saves nothing: the screen keeps the answers until she finishes.
"""

from typing import Annotated

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from app.api.deps import CurrentUser
from app.api.v1.routes.public import _limit
from app.core.errors import AppError, ForbiddenError
from app.models.artisan import Role
from app.services.ai import answers

router = APIRouter(prefix="/voice", tags=["voice"])

MAX_ANSWER_BYTES = 6 * 1024 * 1024  # about a minute of 16 kHz wav


class VoiceAnswer(BaseModel):
    field: str
    transcript: str
    # What she sees: her own script for name, village, district and craft.
    value: str | float | None = None
    # The English form, stored as the main record ("Devansh" for "देवांश").
    value_en: str | float | None = None
    # The language she answered in, as sent by the screen.
    language: str | None = None
    # One short question to ask back when the answer did not answer. Null
    # when it did, or when this was already the answer to a follow-up.
    follow_up: str | None = None


async def read_clip(audio: UploadFile) -> tuple[bytes, str]:
    """A short spoken answer and its type, refused when empty or too long."""
    data = await audio.read()
    if not data:
        raise AppError("Empty recording").as_http()
    if len(data) > MAX_ANSWER_BYTES:
        raise AppError("That answer is too long. Keep it under a minute.").as_http()
    mime = (audio.content_type or "audio/wav").split(";")[0]
    return data, "audio/wav" if mime == "application/octet-stream" else mime


@router.post("/answer", response_model=VoiceAnswer)
async def voice_answer(
    request: Request,
    user: CurrentUser,
    audio: Annotated[UploadFile, File()],
    field: Annotated[str, Form()],
    language: Annotated[str | None, Form()] = None,
    follow_up_asked: Annotated[bool, Form()] = False,
) -> VoiceAnswer:
    if user.role not in (Role.ARTISAN, Role.HELPER):
        raise ForbiddenError("This is for artisans and their helpers.").as_http()
    if field not in answers.FIELDS:
        raise AppError(f"Unknown field {field!r}").as_http()
    _limit(request, f"voice:{user.id}", per_minute=30)
    data, mime = await read_clip(audio)
    try:
        transcript = await run_in_threadpool(answers.hear, data, mime, language)
        heard = await run_in_threadpool(
            answers.value_of, field, transcript, follow_up_asked, language
        )
    except AppError as exc:
        raise exc.as_http() from exc
    return VoiceAnswer(
        field=field,
        transcript=transcript,
        value=heard.value,
        value_en=heard.value_en,
        language=language,
        follow_up=heard.follow_up,
    )
