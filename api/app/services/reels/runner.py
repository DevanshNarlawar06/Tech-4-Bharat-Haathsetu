"""Background job: clips in, reel out. Owns its own session, like kits."""

from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from sqlmodel import select

from app.core.errors import AppError
from app.core.logging import get_logger
from app.db import session as db
from app.models.base import utcnow
from app.models.marketing import Job, MarketingKit, Reel, ReelStatus
from app.models.passport import CraftPassport
from app.services.marketing import jobs, media
from app.services.passport.public import passport_url, qr_png
from app.services.reels import render as renderer
from app.services.reels.templates import kicker

log = get_logger(__name__)

REEL_STEPS = ("clips", "cut", "sound", "finish")


def run_reel_job(
    job_id: uuid.UUID,
    reel_id: uuid.UUID,
    segments: list[renderer.Segment],
    spool: Path | None = None,
    lite: bool = False,
) -> None:
    try:
        _run_reel_job(job_id, reel_id, segments, lite)
    finally:
        if spool is not None:
            shutil.rmtree(spool, ignore_errors=True)


def _keep_clips(session, reel: Reel, segments: list[renderer.Segment]) -> None:
    """Store what she sent before rendering, so a second try needs no new upload.

    Committed first: if the server dies mid-render the clips are still there.
    """
    session.refresh(reel)
    if (reel.plan or {}).get("clips"):
        return
    kept = []
    try:
        for seg in segments:
            data = seg.data.read_bytes() if isinstance(seg.data, Path) else seg.data
            kind = "video/mp4" if seg.is_video else "image/jpeg"
            path = media.kit_path(str(reel.kit_id), "clip", "mp4" if seg.is_video else "jpg")
            kept.append(
                {
                    "url": media.save(data, path, kind),
                    "video": seg.is_video,
                    "seconds": seg.seconds,
                    "caption": seg.caption,
                }
            )
    except Exception as exc:  # noqa: BLE001 - the reel matters more than the copy
        log.warning("reel_clips_not_kept", reel_id=str(reel.id), error=str(exc)[:200])
        return
    reel.plan = {**(reel.plan or {}), "clips": kept}
    reel.clip_urls = [c["url"] for c in kept]
    session.add(reel)
    session.commit()


def _run_reel_job(
    job_id: uuid.UUID, reel_id: uuid.UUID, segments: list[renderer.Segment], lite: bool
) -> None:
    with db.new_session() as session:
        job = session.get(Job, job_id)
        reel = session.get(Reel, reel_id)
        if job is None or reel is None:
            return
        kit = session.get(MarketingKit, reel.kit_id)
        try:
            _keep_clips(session, reel, segments)
            jobs.set_step(session, job, "clips", jobs.DONE)
            jobs.set_step(session, job, "cut", jobs.RUNNING)

            voice = None
            if kit and kit.audio_url:
                try:
                    voice = media.load(kit.audio_url)
                except Exception:  # noqa: BLE001 - a missing voice note downgrades to ambient
                    log.warning("reel_voice_missing", reel_id=str(reel.id))
            # The title uses the first line of her story, short words for the piece.
            shots = (reel.plan or {}).get("shots") or []
            headline = (shots[0].get("caption") if shots else "") or ""

            qr = None
            if kit and kit.product_id:
                passport = session.exec(
                    select(CraftPassport).where(CraftPassport.product_id == kit.product_id)
                ).first()
                if passport is not None:
                    qr = qr_png(
                        passport_url(
                            kit.product_id, f"{passport.payload_b64}.{passport.signature_b64}"
                        )
                    )

            def make(small: bool):
                return renderer.render(
                    segments,
                    lite=small,
                    audio_mode=reel.audio_mode,
                    title=(kicker(reel.template, headline), headline),
                    voice=voice,
                    end_lines=(reel.plan or {}).get("end_card") or [],
                    qr_png=qr,
                )

            try:
                result = make(lite)
            except renderer.ReelError:
                if lite:
                    raise
                log.warning("reel_retry_lite", reel_id=str(reel.id))
                result = make(True)
            jobs.set_step(session, job, "cut", jobs.DONE)
            jobs.set_step(session, job, "sound", jobs.DONE, "music and voice" if voice else "music")

            jobs.set_step(session, job, "finish", jobs.RUNNING)
            reel.video_url = media.save(
                result.video, media.kit_path(str(reel.kit_id), "reel", "mp4"), "video/mp4"
            )
            if result.poster:
                reel.poster_url = media.save(
                    result.poster, media.kit_path(str(reel.kit_id), "poster", "jpg"), "image/jpeg"
                )
            reel.seconds = result.seconds
            reel.status = ReelStatus.READY
            reel.updated_at = utcnow()
            if kit is not None:
                # The latest finished reel is the one posts share.
                kit.reel_url = reel.video_url
                session.add(kit)
            session.add(reel)
            jobs.set_step(session, job, "finish", jobs.DONE)
            jobs.finish(session, job, str(reel.id))
        except (renderer.ReelError, AppError) as exc:
            message = str(exc) if isinstance(exc, renderer.ReelError) else exc.message
            session.rollback()
            reel = session.get(Reel, reel_id)
            reel.status, reel.error = ReelStatus.FAILED, message
            session.add(reel)
            jobs.fail(session, session.get(Job, job_id), message)
        except Exception as exc:  # noqa: BLE001
            log.exception("reel_job_crashed", reel_id=str(reel_id))
            session.rollback()
            reel = session.get(Reel, reel_id)
            reel.status, reel.error = ReelStatus.FAILED, "Something went wrong making the reel."
            session.add(reel)
            jobs.fail(session, session.get(Job, job_id), str(exc))
