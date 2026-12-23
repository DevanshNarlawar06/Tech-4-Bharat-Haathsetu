"""Optional making-of reels. A kit never needs one.

1. GET  /reels/templates          the shot lists she can choose from
2. POST /reels                    {kit_id, template} -> a plan with captions written
3. POST /reels/{id}/render        her clips (and optional photos) -> a job
4. GET  /reels/{id}               status, video and poster
"""

import shutil
import tempfile
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, Form, Query, UploadFile
from pydantic import BaseModel
from sqlmodel import col, select

from app.api.deps import CurrentUser, SessionDep
from app.api.v1.routes.verification import sniff_type
from app.core.errors import AppError, NotFoundError
from app.models.artisan import User
from app.models.base import utcnow
from app.models.marketing import Job, MarketingKit, Reel, ReelStatus
from app.models.product import Product
from app.schemas.marketing import JobOut
from app.services.marketing import audit, jobs, media
from app.services.marketing.acting import resolve_artisan
from app.services.marketing.views import get_profile, job_out
from app.services.reels import render as renderer
from app.services.reels.planner import build_plan
from app.services.reels.runner import REEL_STEPS, run_reel_job
from app.services.reels.templates import AUDIO_MODES, MAX_SHOTS, MIN_VIDEO_SHOTS, TEMPLATES
from app.services.storage import supabase

router = APIRouter(prefix="/reels", tags=["reels"])

MAX_CLIP_BYTES = 40 * 1024 * 1024
STUCK_AFTER = timedelta(minutes=20)
PROCESS_STARTED = utcnow().replace(tzinfo=None)
MAX_ORIGINAL_BYTES = 50 * 1024 * 1024  # the storage plan's limit for one file


class ReelCreate(BaseModel):
    kit_id: uuid.UUID
    template: str = "making_of"
    audio_mode: str = "mix"


class ReelOut(BaseModel):
    id: uuid.UUID
    kit_id: uuid.UUID
    template: str
    status: str
    audio_mode: str
    plan: dict
    video_url: str | None = None
    poster_url: str | None = None
    seconds: float | None = None
    error: str | None = None
    job: JobOut | None = None
    available: bool = True
    # Her clips are stored, so a failed reel can be made again without them.
    can_retry: bool = False


class OriginalFile(BaseModel):
    type: str
    size: int


class OriginalsIn(BaseModel):
    files: list[OriginalFile]


class UploadTarget(BaseModel):
    # None: this file is not kept (too large, or storage is off).
    url: str | None = None


def _give_up_if_stuck(session, reel: Reel) -> None:
    """A restart mid-render leaves a reel "rendering" with nothing working on it."""
    if reel.status != ReelStatus.RENDERING:
        return
    since = reel.updated_at.replace(tzinfo=None)
    # A render that began before this process did died with the last one.
    restarted = since < PROCESS_STARTED
    if not restarted and utcnow().replace(tzinfo=None) - since < STUCK_AFTER:
        return
    reel.status = ReelStatus.FAILED
    reel.error = "Making the reel stopped halfway. Please try again."
    session.add(reel)
    session.commit()
    session.refresh(reel)


def _out(session, reel: Reel) -> ReelOut:
    _give_up_if_stuck(session, reel)
    job = session.get(Job, reel.job_id) if reel.job_id else None
    return ReelOut(
        id=reel.id,
        kit_id=reel.kit_id,
        template=reel.template,
        status=reel.status,
        audio_mode=reel.audio_mode,
        plan=reel.plan or {},
        video_url=reel.video_url,
        poster_url=reel.poster_url,
        seconds=reel.seconds,
        error=reel.error,
        job=job_out(job) if job else None,
        available=renderer.available(),
        can_retry=reel.status == ReelStatus.FAILED and bool((reel.plan or {}).get("clips")),
    )


def _video_type(data: bytes) -> str | None:
    if data[4:8] == b"ftyp":
        brand = data[8:12]
        if brand in (b"heic", b"heix", b"mif1", b"msf1"):
            return None
        return (
            "video/3gpp"
            if brand.startswith(b"3g")
            else ("video/quicktime" if brand == b"qt  " else "video/mp4")
        )
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    return None


@router.get("/templates")
def templates() -> dict:
    return {
        "available": renderer.available(),
        "audio_modes": list(AUDIO_MODES),
        "min_video_shots": MIN_VIDEO_SHOTS,
        "templates": {
            key: {
                "title_hi": spec["title_hi"],
                "title_en": spec["title_en"],
                "shots": [s.__dict__ for s in spec["shots"]],
            }
            for key, spec in TEMPLATES.items()
        },
    }


@router.post("", response_model=ReelOut)
def plan_reel(
    body: ReelCreate,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
) -> ReelOut:
    artisan = resolve_artisan(session, user, artisan_id)
    if body.audio_mode not in AUDIO_MODES:
        raise AppError(f"audio_mode must be one of {', '.join(AUDIO_MODES)}").as_http()
    kit = session.get(MarketingKit, body.kit_id)
    if kit is None or kit.artisan_id != artisan.id:
        raise NotFoundError("No such kit").as_http()
    product = session.get(Product, kit.product_id) if kit.product_id else None
    profile = get_profile(session, artisan.id)
    maker = session.get(User, artisan.id)
    # The listing model names the language ("English"); the app sends a code ("en").
    english = (kit.language or "").lower().startswith("en")
    title = None
    if product:
        title = (english and product.title_en) or product.title_hi or product.title_en
    try:
        plan = build_plan(
            body.template,
            (kit.reel_spec or {}).get("lines") or [],
            maker.name if maker and maker.name not in ("New artisan", "New user") else None,
            ", ".join(
                x
                for x in dict.fromkeys(
                    (
                        (profile.village if profile else None),
                        (profile.district if profile else None),
                    )
                )
                if x
            )
            or None,
            title,
            product.price if product else None,
        )
    except AppError as exc:
        raise exc.as_http() from exc
    # Looking at a story is not a new reel: the draft for it is planned again in
    # place. Its id stays, so the clips kept on her phone still belong to it.
    reel = session.exec(
        select(Reel)
        .where(
            Reel.kit_id == kit.id,
            Reel.artisan_id == artisan.id,
            Reel.template == body.template,
            Reel.status == ReelStatus.PLANNED,
        )
        .order_by(col(Reel.created_at).desc())
    ).first()
    if reel is None:
        reel = Reel(
            kit_id=kit.id, artisan_id=artisan.id, created_by=user.id, template=body.template
        )
    reel.audio_mode = body.audio_mode
    reel.plan = plan.model_dump()
    reel.created_at = utcnow()  # the story picked last is the one she comes back to
    session.add(reel)
    session.commit()
    session.refresh(reel)
    return _out(session, reel)


@router.post("/{reel_id}/render", response_model=ReelOut)
def render_reel(
    reel_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    clips: Annotated[list[UploadFile], File()],
    # One per clip, the plan shot it fills ("hands", "piece"...). Optional;
    # without it clips fill the shots in order.
    shot_keys: Annotated[list[str] | None, Form()] = None,
    audio_mode: Annotated[str | None, Form()] = None,
    artisan_id: Annotated[uuid.UUID | None, Form()] = None,
) -> ReelOut:
    artisan = resolve_artisan(session, user, artisan_id)
    reel = session.get(Reel, reel_id)
    if reel is None or reel.artisan_id != artisan.id:
        raise NotFoundError("No such reel").as_http()
    _give_up_if_stuck(session, reel)
    if reel.status == ReelStatus.RENDERING:
        return _out(session, reel)
    if not renderer.available():
        raise AppError("Reel making is not available on this server right now.").as_http()
    if not clips or len(clips) > MAX_SHOTS:
        raise AppError(f"Send between {MIN_VIDEO_SHOTS} and {MAX_SHOTS} clips").as_http()
    if audio_mode:
        if audio_mode not in AUDIO_MODES:
            raise AppError("Unknown audio mode").as_http()
        reel.audio_mode = audio_mode

    shots = {s["key"]: s for s in (reel.plan or {}).get("shots", [])}
    order = list(shots)
    keys = shot_keys or order[: len(clips)]
    # Clips wait on disk, not in memory: five phone clips can be 200 MB.
    spool = Path(tempfile.mkdtemp(prefix="reel-clips-"))
    try:
        segments = _segments(spool, clips, keys, order, shots)
        job = jobs.create_job(session, "reel", user.id, REEL_STEPS)
        reel.job_id = job.id
        reel.clip_urls = []  # filled by the job, once these clips are stored
        reel.plan = {k: v for k, v in (reel.plan or {}).items() if k != "clips"}
        reel.status = ReelStatus.RENDERING
        reel.error = None
        reel.updated_at = utcnow()
        session.add(reel)
        audit.record(
            session,
            actor_id=user.id,
            artisan_id=artisan.id,
            action="reel.render",
            entity="reel",
            entity_id=reel.id,
            after={"clips": len(segments), "audio": reel.audio_mode},
        )
        session.commit()
    except BaseException:
        shutil.rmtree(spool, ignore_errors=True)
        raise
    background.add_task(run_reel_job, job.id, reel.id, segments, spool)
    session.refresh(reel)
    return _out(session, reel)


def _segments(
    spool: Path,
    clips: list[UploadFile],
    keys: list[str],
    order: list[str],
    shots: dict,
) -> list[renderer.Segment]:
    segments: list[renderer.Segment] = []
    for index, upload in enumerate(clips):
        head = upload.file.read(64)
        if not head:
            continue
        upload.file.seek(0)
        path = spool / f"clip{index}"
        with path.open("wb") as out:
            shutil.copyfileobj(upload.file, out)
        if path.stat().st_size > MAX_CLIP_BYTES:
            raise AppError("A clip is too large. Keep each under 30 seconds.").as_http()
        kind = _video_type(head)
        is_video = kind is not None
        if not is_video:
            kind = sniff_type(head, upload.content_type, upload.filename)
            if kind is None or not kind.startswith("image/"):
                raise AppError("Clips must be videos or photos").as_http()
        key = (
            keys[index]
            if index < len(keys)
            else (order[index] if index < len(order) else f"extra{index}")
        )
        shot = shots.get(key, {})
        segments.append(
            renderer.Segment(
                path, is_video, float(shot.get("seconds", 4.0)), shot.get("caption", "")
            )
        )

    if sum(1 for s in segments if s.is_video) < MIN_VIDEO_SHOTS:
        raise AppError(
            f"A reel needs at least {MIN_VIDEO_SHOTS} video clips. Photos alone make "
            "a good listing, but not a reel."
        ).as_http()

    return segments


@router.post("/{reel_id}/originals", response_model=list[UploadTarget])
def keep_originals(
    reel_id: uuid.UUID,
    body: OriginalsIn,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
) -> list[UploadTarget]:
    """Where to put the clips as she filmed them. The browser uploads them
    straight to storage; the render only ever gets the shrunk copies."""
    artisan = resolve_artisan(session, user, artisan_id)
    reel = session.get(Reel, reel_id)
    if reel is None or reel.artisan_id != artisan.id:
        raise NotFoundError("No such reel").as_http()
    targets, kept = [], []
    for file in body.files[:MAX_SHOTS]:
        url = None
        family = file.type.split("/")[0]
        if family in ("video", "image") and 0 < file.size <= MAX_ORIGINAL_BYTES:
            extension = media.extension_for(file.type, "mp4" if family == "video" else "jpg")
            path = media.kit_path(str(reel.kit_id), "original", extension)
            url = supabase.signed_upload_url(path)
            if url:
                kept.append(supabase.public_url(path))
        targets.append(UploadTarget(url=url))
    if kept:
        reel.plan = {**(reel.plan or {}), "originals": kept}
        session.add(reel)
        session.commit()
    return targets


@router.post("/{reel_id}/retry", response_model=ReelOut)
def retry_reel(
    reel_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    artisan_id: uuid.UUID | None = Query(default=None),
) -> ReelOut:
    """Make a failed reel again from the stored clips, in the lighter quality."""
    artisan = resolve_artisan(session, user, artisan_id)
    reel = session.get(Reel, reel_id)
    if reel is None or reel.artisan_id != artisan.id:
        raise NotFoundError("No such reel").as_http()
    _give_up_if_stuck(session, reel)
    if reel.status == ReelStatus.RENDERING:
        return _out(session, reel)
    clips = (reel.plan or {}).get("clips")
    if reel.status != ReelStatus.FAILED or not clips:
        raise AppError("Please film the clips again.").as_http()

    spool = Path(tempfile.mkdtemp(prefix="reel-clips-"))
    try:
        segments = []
        for index, clip in enumerate(clips):
            path = spool / f"clip{index}"
            path.write_bytes(media.load(clip["url"]))
            segments.append(
                renderer.Segment(path, clip["video"], clip["seconds"], clip["caption"])
            )
        job = jobs.create_job(session, "reel", user.id, REEL_STEPS)
        reel.job_id = job.id
        reel.status = ReelStatus.RENDERING
        reel.error = None
        reel.updated_at = utcnow()
        session.add(reel)
        session.commit()
    except BaseException:
        shutil.rmtree(spool, ignore_errors=True)
        raise
    background.add_task(run_reel_job, job.id, reel.id, segments, spool, True)
    session.refresh(reel)
    return _out(session, reel)


@router.get("", response_model=list[ReelOut])
def list_reels(
    user: CurrentUser,
    session: SessionDep,
    kit_id: uuid.UUID | None = Query(default=None),
    artisan_id: uuid.UUID | None = Query(default=None),
) -> list[ReelOut]:
    artisan = resolve_artisan(session, user, artisan_id)
    query = select(Reel).where(Reel.artisan_id == artisan.id)
    if kit_id:
        query = query.where(Reel.kit_id == kit_id)
    return [
        _out(session, r) for r in session.exec(query.order_by(col(Reel.created_at).desc())).all()
    ]


@router.get("/{reel_id}", response_model=ReelOut)
def get_reel(
    reel_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: uuid.UUID | None = Query(default=None),
) -> ReelOut:
    artisan = resolve_artisan(session, user, artisan_id)
    reel = session.get(Reel, reel_id)
    if reel is None or reel.artisan_id != artisan.id:
        raise NotFoundError("No such reel").as_http()
    return _out(session, reel)
