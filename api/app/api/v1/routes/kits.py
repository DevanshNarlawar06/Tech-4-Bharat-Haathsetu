"""Marketing kits: voice note and photos in; listing, story, captions and passport out.

Photo-first: a reel is optional and made separately (see routes/reels.py).

POST /kits answers at once with a job; the Making screen polls /jobs/{id}.
"""

import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, Form, Header, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlmodel import col, select

from app.api.deps import CurrentUser, SessionDep
from app.api.v1.routes.verification import sniff_type
from app.core.errors import AppError, BelowWageFloorError, NotFoundError
from app.core.logging import get_logger
from app.models.base import utcnow
from app.models.marketing import Job, JobStatus, KitStatus, MarketingKit
from app.models.product import Product, ProductStatus
from app.schemas.marketing import KitCreated, KitOut, KitUpdate
from app.services.images.cutout import normalise
from app.services.market_agents.research import suggested_price
from app.services.marketing import audit, jobs, media
from app.services.marketing.acting import resolve_artisan
from app.services.marketing.kits import (
    KIT_STEPS,
    STUDIO_JOB,
    apply_pricing,
    run_kit_job,
    run_studio_job,
)
from app.services.marketing.posts import check_floor
from app.services.marketing.views import job_out, kit_out

router = APIRouter(prefix="/kits", tags=["kits"])
log = get_logger(__name__)

MAX_AUDIO_BYTES = 15 * 1024 * 1024
MAX_PHOTO_BYTES = 20 * 1024 * 1024
MAX_PHOTOS = 3


ANSWER_KEYS = ("what", "how", "how_long", "special", "free")


def _parse_answers(raw: str | None) -> dict[str, str]:
    """{"what": "...", ...} from the form, keeping only known, non-empty answers."""
    if not raw:
        return {}
    import json

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise AppError("answers must be JSON").as_http() from exc
    if not isinstance(data, dict):
        raise AppError("answers must be a JSON object").as_http()
    return {
        k: str(v).strip()[:1500] for k, v in data.items() if k in ANSWER_KEYS and str(v).strip()
    }


def owned_kit(session, kit_id: uuid.UUID, artisan_id: uuid.UUID) -> MarketingKit:
    kit = session.get(MarketingKit, kit_id)
    if kit is None or kit.artisan_id != artisan_id:
        raise NotFoundError("No such kit").as_http()
    return kit


@router.post("", response_model=KitCreated)
async def create_kit(
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    client_id: Annotated[str, Form(min_length=4, max_length=60)],
    photos: Annotated[list[UploadFile], File()],
    audio: Annotated[UploadFile | None, File()] = None,
    # The one-question-at-a-time screens send what she said to each question
    # as JSON ({"what": "...", "how": "..."}) instead of one long voice note.
    answers: Annotated[str | None, Form(max_length=8000)] = None,
    language: Annotated[str | None, Form(max_length=8)] = None,
    hours_of_work: Annotated[float | None, Form(ge=0, le=2000)] = None,
    material_cost: Annotated[int | None, Form(ge=0)] = None,
    artisan_id: Annotated[uuid.UUID | None, Form()] = None,
) -> KitCreated:
    """Start a kit. Safe to retry: the same client_id returns the same kit."""
    artisan = resolve_artisan(session, user, artisan_id)

    existing = session.exec(select(MarketingKit).where(MarketingKit.client_id == client_id)).first()
    if existing is not None and existing.artisan_id != artisan.id:
        raise AppError("This client_id is already used").as_http()
    if existing is not None and existing.status == KitStatus.FAILED:
        # "Try again" after a failure comes with the same id. Handing back the
        # failed kit trapped her there whatever she said, so start afresh.
        retired = f"failed:{existing.id.hex}"
        existing.client_id = retired
        session.add(existing)
        old = session.get(Product, existing.product_id) if existing.product_id else None
        if old is not None:
            old.client_id = retired
            session.add(old)
        session.flush()
        existing = None
    if existing is not None:
        job = session.get(Job, existing.job_id) if existing.job_id else None
        return KitCreated(
            kit=kit_out(session, existing), job=job_out(job) if job else None, reused=True
        )

    if not photos:
        raise AppError("Add at least one photo").as_http()
    if len(photos) > MAX_PHOTOS:
        raise AppError(f"At most {MAX_PHOTOS} photos").as_http()

    said = _parse_answers(answers)
    audio_bytes = await audio.read() if audio is not None else b""
    if not audio_bytes and not said:
        raise AppError("Tell us about the piece first").as_http()
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise AppError("Voice note is too long. Keep it under two minutes.").as_http()
    audio_mime = ((audio.content_type if audio else None) or "audio/wav").split(";")[0]
    if audio_mime == "application/octet-stream":
        audio_mime = "audio/wav"

    images: list[tuple[bytes, str]] = []
    for photo in photos:
        data = await photo.read()
        if not data:
            continue
        if len(data) > MAX_PHOTO_BYTES:
            raise AppError("A photo is too large").as_http()
        # Upright and a sensible size, once, before anything stores or sends it.
        try:
            images.append((await run_in_threadpool(normalise, data), "image/jpeg"))
        except AppError as exc:
            raise exc.as_http() from exc
    if not images:
        raise AppError("Add at least one photo").as_http()

    product = Product(
        client_id=f"kit:{client_id}"[:64],
        artisan_id=artisan.id,
        status=ProductStatus.PROCESSING,
        hours_of_work=hours_of_work,
        material_cost=material_cost,
    )
    session.add(product)
    session.flush()

    kit = MarketingKit(
        client_id=client_id,
        artisan_id=artisan.id,
        created_by=user.id,
        product_id=product.id,
        language=language,
    )
    session.add(kit)
    session.flush()

    if audio_bytes:
        kit.audio_url = await run_in_threadpool(
            media.save,
            audio_bytes,
            media.kit_path(str(kit.id), "voice", media.extension_for(audio_mime, "wav")),
            audio_mime,
        )
    urls = []
    for data, mime in images:
        urls.append(
            await run_in_threadpool(
                media.save,
                data,
                media.kit_path(str(kit.id), "photo", media.extension_for(mime, "jpg")),
                mime,
            )
        )
    kit.image_urls = urls

    job = jobs.create_job(session, "kit", user.id, KIT_STEPS)
    kit.job_id = job.id
    session.add(kit)
    audit.record(
        session,
        actor_id=user.id,
        artisan_id=artisan.id,
        action="kit.created",
        entity="kit",
        entity_id=kit.id,
    )
    session.commit()
    jobs.set_step(session, job, "upload", jobs.DONE)

    background.add_task(
        run_kit_job, job.id, kit.id, audio_bytes, audio_mime, images, None, said or None
    )
    log.info("kit_started", kit_id=str(kit.id), photos=len(images), by_helper=user.id != artisan.id)
    session.refresh(kit)
    return KitCreated(kit=kit_out(session, kit), job=job_out(job))


@router.get("", response_model=list[KitOut])
def list_kits(
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
) -> list[KitOut]:
    artisan = resolve_artisan(session, user, artisan_id)
    kits = session.exec(
        select(MarketingKit)
        .where(MarketingKit.artisan_id == artisan.id)
        .order_by(col(MarketingKit.created_at).desc())
        .limit(limit)
    ).all()
    return [kit_out(session, k) for k in kits]


@router.get("/{kit_id}", response_model=KitOut)
def get_kit(
    kit_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
) -> KitOut:
    artisan = resolve_artisan(session, user, artisan_id)
    return kit_out(session, owned_kit(session, kit_id, artisan.id))


@router.patch("/{kit_id}", response_model=KitOut)
def update_kit(
    kit_id: uuid.UUID,
    body: KitUpdate,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
    x_device: Annotated[str | None, Header()] = None,
) -> KitOut:
    """Edit text and price. The price can never go below her wage floor,
    whoever is editing."""
    artisan = resolve_artisan(session, user, artisan_id)
    kit = owned_kit(session, kit_id, artisan.id)
    product = session.get(Product, kit.product_id) if kit.product_id else None

    data = body.model_dump(exclude_unset=True)
    before = {}
    noted = {}
    if product is not None and data.get("price") is not None:
        # Kept beside her own price: what she was shown when she decided.
        noted["ai_price"] = suggested_price(session, product)
    for field in ("story_en", "story_hi", "story_local"):
        if field in data:
            before[field] = getattr(kit, field)
            setattr(kit, field, data[field])
    if "captions" in data:
        before["captions"] = kit.captions
        merged = dict(kit.captions or {})
        for channel, value in (data["captions"] or {}).items():
            merged[channel] = {**merged.get(channel, {}), **value}
        kit.captions = merged

    if product is not None:
        for field in ("title_en", "title_hi", "hours_of_work", "material_cost", "price"):
            if field in data:
                before[field] = getattr(product, field)
                setattr(product, field, data[field])
        if "hours_of_work" in data or "material_cost" in data:
            apply_pricing(session, product)
            if "price" in data and data["price"] is not None:
                product.price = data["price"]
        if "price" in data:
            try:
                check_floor(session, product)
            except BelowWageFloorError as exc:
                session.rollback()
                raise exc.as_http() from exc
        product.updated_at = utcnow()
        session.add(product)

    kit.updated_at = utcnow()
    session.add(kit)
    audit.record(
        session,
        actor_id=user.id,
        artisan_id=artisan.id,
        action="kit.edited",
        entity="kit",
        entity_id=kit.id,
        before={k: v for k, v in before.items() if not isinstance(v, dict)},
        after={k: v for k, v in {**data, **noted}.items() if not isinstance(v, dict)},
        device=x_device,
    )
    session.commit()
    session.refresh(kit)
    return kit_out(session, kit)


@router.post("/{kit_id}/revise", response_model=KitCreated)
async def revise_kit(
    kit_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    instruction: Annotated[str | None, Form(max_length=500)] = None,
    instruction_audio: Annotated[UploadFile | None, File()] = None,
    artisan_id: Annotated[uuid.UUID | None, Form()] = None,
) -> KitCreated:
    """ "Change it": rewrite the story, captions and reel from a spoken or typed note."""
    artisan = resolve_artisan(session, user, artisan_id)
    kit = owned_kit(session, kit_id, artisan.id)
    if kit.status == KitStatus.PROCESSING:
        raise AppError("This kit is still being made").as_http()
    if not kit.audio_url and not kit.transcript:
        raise AppError("This kit has no voice note to work from").as_http()

    note = (instruction or "").strip()
    if instruction_audio is not None:
        spoken = await instruction_audio.read()
        if spoken:
            from app.services.ai.kit import transcribe

            heard = await run_in_threadpool(
                transcribe, spoken, (instruction_audio.content_type or "audio/wav").split(";")[0]
            )
            note = f"{note} {heard}".strip()
    if not note:
        raise AppError("Say or type what to change").as_http()

    # Work from her words when we have them; the recording only when we do not.
    audio_bytes, said = b"", None
    if kit.transcript:
        said = {"said": kit.transcript}
    else:
        try:
            audio_bytes = await run_in_threadpool(media.load, kit.audio_url)
        except AppError as exc:
            raise exc.as_http() from exc
    images = []
    for url in kit.image_urls or []:
        try:
            data = await run_in_threadpool(media.load, url)
        except AppError:
            log.warning("kit_photo_missing", kit_id=str(kit.id))
            continue
        images.append((data, sniff_type(data, None, url) or "image/jpeg"))

    job = jobs.create_job(session, "kit_revise", user.id, ("story", "price"))
    kit.job_id = job.id
    kit.version += 1
    kit.status = KitStatus.PROCESSING
    session.add(kit)
    audit.record(
        session,
        actor_id=user.id,
        artisan_id=artisan.id,
        action="kit.revised",
        entity="kit",
        entity_id=kit.id,
        after={"instruction": note[:200]},
    )
    session.commit()

    background.add_task(run_kit_job, job.id, kit.id, audio_bytes, "audio/wav", images, note, said)
    session.refresh(kit)
    return KitCreated(kit=kit_out(session, kit), job=job_out(job))


@router.post("/{kit_id}/studio", response_model=KitCreated)
async def redo_studio(
    kit_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    photo: Annotated[UploadFile | None, File()] = None,
    keep_background: Annotated[bool, Form()] = False,
    artisan_id: Annotated[uuid.UUID | None, Form()] = None,
) -> KitCreated:
    """Try the studio photo again, with a new photo, or with her own background.

    Works on a listing that is already live. The kit stays "ready" meanwhile;
    poll the job, then read the kit again.
    """
    artisan = resolve_artisan(session, user, artisan_id)
    kit = owned_kit(session, kit_id, artisan.id)
    if kit.status != KitStatus.READY:
        raise AppError("This piece is not ready yet").as_http()

    fresh = None
    if photo is not None:
        raw = await photo.read()
        if len(raw) > MAX_PHOTO_BYTES:
            raise AppError("A photo is too large").as_http()
        try:
            fresh = await run_in_threadpool(normalise, raw)
        except AppError as exc:
            raise exc.as_http() from exc
    if fresh is None and not kit.image_urls:
        raise AppError("Add a photo first").as_http()

    running = session.exec(
        select(Job).where(
            Job.kind == STUDIO_JOB,
            Job.result_ref == str(kit.id),
            col(Job.status).in_((JobStatus.QUEUED, JobStatus.RUNNING)),
            col(Job.updated_at) > utcnow() - timedelta(minutes=5),
        )
    ).first()
    if running is not None:
        # A second tap: show her the one already going.
        return KitCreated(kit=kit_out(session, kit), job=job_out(running), reused=True)

    job = jobs.create_job(session, STUDIO_JOB, user.id, ("studio",))
    job.result_ref = str(kit.id)
    session.add(job)
    audit.record(
        session,
        actor_id=user.id,
        artisan_id=artisan.id,
        action="kit.photo_redone",
        entity="kit",
        entity_id=kit.id,
        before={"post_image_url": kit.post_image_url},
        after={"new_photo": fresh is not None, "keep_background": keep_background},
    )
    session.commit()
    background.add_task(run_studio_job, job.id, kit.id, fresh, keep_background)
    return KitCreated(kit=kit_out(session, kit), job=job_out(job))
