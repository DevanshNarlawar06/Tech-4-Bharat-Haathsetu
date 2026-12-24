"""POST /assist: she tells Setu what she needs help with.

Hears the clip and says which help topic fits. Changes nothing and stores
nothing: the screen shows the answer and she taps to go there.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlmodel import select

from app.api.deps import CurrentUser, SessionDep
from app.api.v1.routes.public import _limit
from app.api.v1.routes.voice import read_clip
from app.core.errors import AppError
from app.core.logging import get_logger
from app.models.marketing import KitStatus, MarketingKit
from app.models.product import Product
from app.services.ai import answers, assist
from app.services.marketing.acting import resolve_artisan

log = get_logger(__name__)
router = APIRouter(tags=["assist"])

# Enough to find the one she means, few enough for a small prompt.
MAX_PIECES = 30


class AssistOut(BaseModel):
    transcript: str
    # One of services/ai/assist.py TOPICS, or null when nothing fitted.
    topic: str | None = None
    # The piece she named, for topics about one piece.
    kit_id: uuid.UUID | None = None
    # One short question to ask back. Null once she has answered one.
    follow_up: str | None = None


@router.post("/assist", response_model=AssistOut)
async def ask_setu(
    request: Request,
    user: CurrentUser,
    session: SessionDep,
    audio: Annotated[UploadFile, File()],
    screen: Annotated[str, Form(max_length=40)] = "",
    language: Annotated[str | None, Form(max_length=8)] = None,
    before: Annotated[str, Form(max_length=1000)] = "",
    artisan_id: Annotated[uuid.UUID | None, Form()] = None,
) -> AssistOut:
    artisan = resolve_artisan(session, user, artisan_id)
    _limit(request, f"assist:{user.id}", per_minute=15)
    data, mime = await read_clip(audio)
    rows = session.exec(
        select(MarketingKit.id, Product.title_en, Product.title_hi)
        .join(Product, Product.id == MarketingKit.product_id)  # type: ignore[arg-type]
        .where(MarketingKit.artisan_id == artisan.id, MarketingKit.status == KitStatus.READY)
        .order_by(MarketingKit.created_at.desc())  # type: ignore[attr-defined]
        .limit(MAX_PIECES)
    ).all()
    titles = [" / ".join(t for t in (en, hi) if t) or "untitled" for _, en, hi in rows]
    session.rollback()  # let the database connection go while the models think
    try:
        transcript = await run_in_threadpool(answers.hear, data, mime, language)
    except AppError as exc:
        raise exc.as_http() from exc
    got = await run_in_threadpool(
        assist.understand, transcript, titles, screen, language, before
    )
    # Which problems people have, never what they said.
    log.info("assist", topic=got.topic, screen=screen, asked_back=bool(got.follow_up))
    return AssistOut(
        transcript=transcript,
        topic=got.topic,
        kit_id=rows[got.piece][0] if got.piece is not None else None,
        follow_up=got.follow_up,
    )
