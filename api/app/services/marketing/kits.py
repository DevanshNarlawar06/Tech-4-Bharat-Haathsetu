"""Build a marketing kit in the background, one visible step at a time.

Steps, in the order the Making screen shows them:
  upload   her voice note and photos are stored
  studio   the best photo is redrawn on a clean background (Gemini), others kept
  story    one call writes listing, story, captions and the reel's shot list
  price    the product row is filled and priced; the wage floor always wins
  passport the signed origin passport is issued (skipped if no key is set)

Uploads happen in the request (they must, the bytes are only there), so the
`upload` step is already done when the job starts.
"""

from __future__ import annotations

import uuid

from sqlmodel import Session, col, select

from app.core.errors import AppError
from app.core.logging import get_logger
from app.db import session as db
from app.models.artisan import ArtisanProfile, User
from app.models.base import utcnow
from app.models.marketing import Job, JobStatus, KitStatus, MarketingKit
from app.models.passport import CraftPassport
from app.models.product import Product, ProductImage, ProductStatus
from app.services.ai import kit as kit_ai
from app.services.market_agents import research
from app.services.marketing import jobs, media
from app.services.pricing import PriceInput, suggest_price

log = get_logger(__name__)

# The story comes first: the same call looks at the photo and tells the studio
# whether its background may be cut away.
KIT_STEPS = ("upload", "story", "studio", "price", "passport")
# Methods that took her background away. Anything else left it in.
CLEAN = ("generative", "cutout")
STUDIO_JOB = "kit_studio"


def profile_context(session: Session, artisan_id: uuid.UUID) -> dict:
    user = session.get(User, artisan_id)
    profile = session.exec(
        select(ArtisanProfile).where(ArtisanProfile.user_id == artisan_id)
    ).first()
    return {
        "name": user.name if user and user.name not in ("New artisan", "New user") else "",
        "village": profile.village if profile else "",
        "district": profile.district if profile else "",
        "craft": profile.craft if profile else "",
        "years": profile.years_experience if profile else None,
    }


def _studio(
    kit: MarketingKit, images: list[tuple[bytes, str]], standalone: bool
) -> tuple[str | None, str]:
    """Her first photo, ready to sell with. Returns (url, method).

    The generative studio when the Gemini key is billed, else our own cutout
    for a standalone object, else the same photo with better light and colour.
    """
    from app.services.images import cutout, generate

    if not images:
        return None, "none"
    data, mime = images[0]
    try:
        picture = generate.enhance(data, label=kit.story_en or "", mime_type=mime)
        ext, kind, method = "png", "image/png", "generative"
    except AppError as exc:
        log.info("kit_studio_not_generative", kit_id=str(kit.id), reason=exc.message[:120])
        try:
            picture, method = cutout.studio(data, standalone)
            ext, kind = "jpg", "image/jpeg"
        except Exception as exc2:  # noqa: BLE001 - her own photo always works
            log.warning("kit_studio_skipped", kit_id=str(kit.id), reason=str(exc2)[:120])
            return None, "original"
    return media.save(picture, media.kit_path(str(kit.id), "studio", ext), kind), method


def studio_state(session: Session, kit: MarketingKit) -> dict | None:
    """How the studio photo came out, and why the background is still there.

    Read from the last finished job that had a studio step. `reason` is one of:
      unsure        the piece could not be told from what is around it
      unsure_again  the same, after she asked for another try
      flat          cloth, a painting or a close-up: cutting those does damage
      kept          she asked for her own background back
      unknown       made before reasons were recorded, or the studio failed
    """
    finished = session.exec(
        select(Job)
        .where(
            Job.result_ref == str(kit.id),
            Job.status == JobStatus.DONE,
            col(Job.kind).in_(("kit", STUDIO_JOB)),
        )
        .order_by(col(Job.updated_at).desc())
    ).all()
    for job in finished:
        for step in job.steps:
            if step["key"] != "studio":
                continue
            method = step.get("note") or "original"
            clean = method in CLEAN
            reason = None if clean else step.get("reason") or "unknown"
            return {"method": method, "clean": clean, "reason": reason}
    return None


def _show_photo(session: Session, kit: MarketingKit, url: str) -> None:
    """Put this studio photo on the kit and on the listing buyers see."""
    kit.post_image_url = url
    kit.updated_at = utcnow()
    session.add(kit)
    if kit.product_id is None:
        return
    first = session.exec(
        select(ProductImage)
        .where(ProductImage.product_id == kit.product_id)
        .order_by(col(ProductImage.position))
    ).first()
    original = kit.image_urls[0]
    if first is None:
        first = ProductImage(product_id=kit.product_id, original_url=original, position=0)
    first.original_url = original
    first.enhanced_url = url
    session.add(first)


def run_studio_job(
    job_id: uuid.UUID,
    kit_id: uuid.UUID,
    photo: bytes | None = None,
    keep_background: bool = False,
) -> None:
    """Redo only the studio photo of a finished kit. Her words, price and
    passport are not touched, and the photo she has now stays until a better
    one is ready."""
    from app.services.images import cutout, generate

    with db.new_session() as session:
        job = session.get(Job, job_id)
        kit = session.get(MarketingKit, kit_id)
        if job is None or kit is None:
            log.error("studio_job_missing", job_id=str(job_id), kit_id=str(kit_id))
            return
        try:
            jobs.set_step(session, job, "studio", jobs.RUNNING)
            try:
                data = photo or media.load(kit.image_urls[0])
            except AppError as exc:
                raise AppError("This photo is no longer stored. Please add it again.") from exc
            if keep_background:
                picture = cutout.tidy(data)
                path = media.kit_path(str(kit.id), "studio", "jpg")
                url, method, reason = media.save(picture, path, "image/jpeg"), "tidied", "kept"
            else:
                # She asked for it, so try even what looked like cloth. The
                # cutout still refuses when it is unsure.
                generate.forget_quota()
                url, method = _studio(kit, [(data, "image/jpeg")], standalone=True)
                reason = None if method in CLEAN else "unsure" if photo else "unsure_again"
            if photo:
                new = media.save(photo, media.kit_path(str(kit.id), "photo", "jpg"), "image/jpeg")
                kit.image_urls = [new, *(kit.image_urls or [])[1:]]
                url = url or new
            # The same photo, still unsure: what she has now is just as good.
            if url and (photo or keep_background or method in CLEAN):
                _show_photo(session, kit, url)
            state = jobs.DONE if url else jobs.SKIPPED
            jobs.set_step(session, job, "studio", state, method, reason)
            jobs.finish(session, job, str(kit.id))
            log.info("studio_redone", kit_id=str(kit.id), method=method, new_photo=bool(photo))
        except AppError as exc:
            session.rollback()
            jobs.fail(session, session.get(Job, job_id), exc.message)
        except Exception:  # noqa: BLE001 - a job must always end in a state
            log.exception("studio_job_crashed", kit_id=str(kit_id))
            session.rollback()
            jobs.fail(
                session,
                session.get(Job, job_id),
                "Something went wrong on our side. Your listing is safe. Please try again.",
            )


def _apply_content(kit: MarketingKit, product: Product, content: kit_ai.KitContent) -> None:
    listing = content.listing
    if not (listing.title_en or listing.title_hi):
        raise AppError(
            "We could not hear a description of the piece. Please record again, "
            "a little closer to the phone."
        )
    kit.transcript = listing.transcript
    kit.language = (listing.detected_language or kit.language or "")[:8] or None
    kit.story_en = content.story_en
    kit.story_hi = content.story_hi
    kit.story_local = content.story_local or content.story_hi
    kit.captions = content.caption_map()
    # Kept on the kit so the reel engine can caption her clips later.
    kit.reel_spec = {"lines": content.reel_lines}
    kit.prompts_covered = list(content.prompts_covered)

    product.title_en = listing.title_en
    product.title_hi = listing.title_hi
    product.description_en = listing.description_en
    product.description_hi = listing.description_hi
    product.category = listing.category
    product.material = ", ".join(listing.materials) or product.material
    product.technique = listing.technique or product.technique
    if listing.estimated_hours and product.hours_of_work is None:
        product.hours_of_work = listing.estimated_hours


def apply_pricing(session: Session, product: Product) -> bool:
    """Fill floor and band, and default the price to the middle of the band.

    Returns False when the inputs are missing; she is then asked on the price
    screen. The floor is recomputed with her own wage if she set one.
    """
    if product.hours_of_work is None or product.material_cost is None:
        return False
    profile = session.exec(
        select(ArtisanProfile).where(ArtisanProfile.user_id == product.artisan_id)
    ).first()
    suggestion = suggest_price(
        PriceInput(
            category=product.category or "other",
            material=product.material or "unknown",
            technique=product.technique or "unknown",
            state_code=product.state_code or "unknown",
            hours_of_work=product.hours_of_work,
            material_cost=product.material_cost,
            title=product.title_en or "",
            description=product.description_en or "",
        ),
        wage_per_hour=profile.wage_per_hour if profile else None,
    )
    product.price_floor = suggestion.floor
    product.price_p10 = suggestion.p10
    product.price_p50 = suggestion.p50
    product.price_p90 = suggestion.p90
    if product.price is None:
        product.price = suggestion.p50
    product.price = max(product.price, suggestion.floor)
    return True


def _maker_name(session: Session, artisan_id: uuid.UUID) -> str | None:
    user = session.get(User, artisan_id)
    if user is None or user.name in ("New artisan", "New user", ""):
        return None
    return user.name


def _passport(session: Session, product: Product) -> bool:
    from app.services.passport.signing import sign_passport

    profile = session.exec(
        select(ArtisanProfile).where(ArtisanProfile.user_id == product.artisan_id)
    ).first()
    try:
        signed = sign_passport(
            product_id=str(product.id),
            artisan_id=str(product.artisan_id),
            beneficiary_id=profile.beneficiary_id if profile else None,
            craft=product.technique or product.category or "handicraft",
            state_code=product.state_code or (profile.state_code if profile else "unknown"),
            hours_of_work=product.hours_of_work,
            title=product.title_en or product.title_hi,
            materials=product.material,
            maker=_maker_name(session, product.artisan_id),
            village=profile.village if profile else None,
            district=profile.district if profile else None,
            gi_craft=profile.gi_craft if profile else None,
        )
    except AppError as exc:
        log.warning("kit_passport_skipped", reason=exc.message[:120])
        return False
    existing = session.exec(
        select(CraftPassport).where(CraftPassport.product_id == product.id)
    ).first()
    passport = existing or CraftPassport(product_id=product.id, artisan_id=product.artisan_id)
    passport.payload_b64 = signed.payload_b64
    passport.signature_b64 = signed.signature_b64
    passport.public_key_hex = signed.public_key_hex
    session.add(passport)
    return True


def _queue_market_check(
    session: Session, kit: MarketingKit, product: Product, owner_id: uuid.UUID
) -> tuple[uuid.UUID, dict[str, str]] | None:
    """Line up the AI's look at the market. Extra help: it can never cost her the kit."""
    try:
        with session.begin_nested():
            job = research.queue(session, kit, product, owner_id)
            return (job.id, research.describe(product)) if job else None
    except Exception:  # noqa: BLE001
        log.exception("market_check_not_queued", kit_id=str(kit.id))
        return None


def run_kit_job(
    job_id: uuid.UUID,
    kit_id: uuid.UUID,
    audio: bytes,
    audio_mime: str,
    images: list[tuple[bytes, str]],
    instruction: str | None = None,
    answers: dict[str, str] | None = None,
) -> None:
    """Entry point for BackgroundTasks. Owns its own database session."""
    with db.new_session() as session:
        job = session.get(Job, job_id)
        kit = session.get(MarketingKit, kit_id)
        if job is None or kit is None:
            log.error("kit_job_missing", job_id=str(job_id), kit_id=str(kit_id))
            return
        product = session.get(Product, kit.product_id) if kit.product_id else None
        if product is None:
            jobs.fail(session, job, "Kit has no product")
            return

        try:
            revising = instruction is not None
            jobs.set_step(session, job, "story", jobs.RUNNING)
            previous = None
            if revising:
                previous = {
                    "story_hi": kit.story_hi,
                    "captions": kit.captions,
                    "title": product.title_hi,
                }
            content = kit_ai.generate_kit_content(
                audio,
                audio_mime,
                images,
                profile=profile_context(session, kit.artisan_id),
                language_hint=kit.language,
                instruction=instruction,
                previous=previous,
                answers=answers,
            )
            _apply_content(kit, product, content)
            if answers:
                # Her own words, not the model's copy of them. "Change it"
                # later works from this.
                kit.transcript = "\n".join(answers.values())
            session.add(kit)
            session.add(product)
            market = None if revising else _queue_market_check(session, kit, product, job.owner_id)
            jobs.set_step(session, job, "story", jobs.DONE)
            if market:
                # We know what the piece is. Look at the market while her photo
                # is being prepared, so the price step has less to wait for.
                research.start(*market)

            if not revising:
                jobs.set_step(session, job, "studio", jobs.RUNNING)
                is_object = content.photo_shows == "object"
                url, method = _studio(kit, images, is_object)
                reason = None if method in CLEAN else "unsure" if is_object else "flat"
                if url:
                    kit.post_image_url = url
                    session.add(
                        ProductImage(
                            product_id=product.id,
                            original_url=kit.image_urls[0],
                            enhanced_url=url,
                            position=0,
                        )
                    )
                    for position, original in enumerate(kit.image_urls[1:], start=1):
                        session.add(
                            ProductImage(
                                product_id=product.id, original_url=original, position=position
                            )
                        )
                else:
                    kit.post_image_url = kit.image_urls[0] if kit.image_urls else None
                    for position, original in enumerate(kit.image_urls):
                        session.add(
                            ProductImage(
                                product_id=product.id, original_url=original, position=position
                            )
                        )
                state = jobs.DONE if url else jobs.SKIPPED
                jobs.set_step(session, job, "studio", state, method, reason)

            jobs.set_step(session, job, "price", jobs.RUNNING)
            priced = apply_pricing(session, product)
            session.add(product)
            jobs.set_step(
                session,
                job,
                "price",
                jobs.DONE if priced else jobs.SKIPPED,
                None if priced else "needs hours and material cost",
            )

            if not revising:
                jobs.set_step(session, job, "passport", jobs.RUNNING)
                issued = _passport(session, product)
                jobs.set_step(session, job, "passport", jobs.DONE if issued else jobs.SKIPPED)

            kit.status = KitStatus.READY
            kit.updated_at = utcnow()
            if product.status in (
                ProductStatus.DRAFT,
                ProductStatus.PROCESSING,
                ProductStatus.QUEUED,
            ):
                product.status = ProductStatus.READY
            session.add(kit)
            session.add(product)
            jobs.finish(session, job, str(kit.id))
            log.info("kit_ready", kit_id=str(kit.id))
        except AppError as exc:
            session.rollback()
            kit = session.get(MarketingKit, kit_id)
            job = session.get(Job, job_id)
            if kit is not None:
                kit.status = KitStatus.FAILED if not kit.story_hi else KitStatus.READY
                session.add(kit)
            jobs.fail(session, job, exc.message)
        except Exception:  # noqa: BLE001 - a job must always end in a state
            log.exception("kit_job_crashed", kit_id=str(kit_id))
            session.rollback()
            kit = session.get(MarketingKit, kit_id)
            job = session.get(Job, job_id)
            if kit is not None:
                kit.status = KitStatus.FAILED if not kit.story_hi else KitStatus.READY
                session.add(kit)
            jobs.fail(session, job, "Something went wrong on our side. Please try again.")
