"""Public, no sign in: the maker page, the passport page, enquiries, follows,
and the tracked short links.

Nothing here ever returns a phone number or an internal user id beyond the
artisan's public slug.
"""

import time
import uuid
from collections import defaultdict, deque

from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse
from sqlmodel import col, func, select

from app.api.deps import SessionDep
from app.core.config import settings
from app.core.errors import AppError, NotFoundError
from app.models.artisan import ArtisanProfile, User
from app.models.base import utcnow
from app.models.marketing import (
    Buyer,
    Enquiry,
    EnquiryMessage,
    EventType,
    Follow,
    MarketingKit,
    Post,
)
from app.models.passport import CraftPassport, PassportScan
from app.models.product import Product, ProductStatus
from app.schemas.marketing import (
    PublicAck,
    PublicEnquiryIn,
    PublicFollowIn,
    PublicMaker,
    PublicPassport,
)
from app.services.ai import kit as kit_ai
from app.services.marketing import events
from app.services.marketing.posts import maker_item_url
from app.services.marketing.views import public_product
from app.services.passport.signing import decode_payload, verify_passport

router = APIRouter(prefix="/public", tags=["public"])
links = APIRouter(tags=["public"])

# Small in-memory limiter for the two write endpoints. Per process, which is
# enough to stop a form being hammered; a shared store is a Phase 3 concern.
_hits: dict[str, deque] = defaultdict(deque)


def _limit(request: Request, key: str, per_minute: int = 6) -> None:
    ip = request.client.host if request.client else "?"
    bucket = _hits[f"{key}:{ip}"]
    now = time.monotonic()
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= per_minute:
        raise AppError("Too many requests. Please wait a minute.").as_http()
    bucket.append(now)


def _ip_ua(request: Request) -> tuple[str | None, str | None]:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else None)
    return ip, request.headers.get("user-agent")


def _maker(session, slug: str) -> tuple[ArtisanProfile, User]:
    profile = session.exec(select(ArtisanProfile).where(ArtisanProfile.slug == slug)).first()
    user = session.get(User, profile.user_id) if profile else None
    if profile is None or user is None or not user.is_active:
        raise NotFoundError("No such maker").as_http()
    return profile, user


def _visible_products(session, artisan_id: uuid.UUID) -> list[Product]:
    """On her page: what she has published to the page, plus anything already
    published to the buyer catalogue. Demo rows never appear."""
    page_kits = (
        select(MarketingKit.product_id)
        .join(Post, Post.kit_id == MarketingKit.id)
        .where(
            Post.channel == "page", Post.state == "published", MarketingKit.artisan_id == artisan_id
        )
    )
    return list(
        session.exec(
            select(Product)
            .where(
                Product.artisan_id == artisan_id,
                Product.is_demo_data == False,  # noqa: E712
                (Product.status == ProductStatus.PUBLISHED) | col(Product.id).in_(page_kits),
            )
            .order_by(col(Product.updated_at).desc())
            .limit(60)
        ).all()
    )


NO_STATE = {None, "", "XX", "unknown"}


@router.get("/makers/{slug}", response_model=PublicMaker)
def maker_page(
    slug: str, request: Request, session: SessionDep, channel: str | None = None
) -> PublicMaker:
    profile, user = _maker(session, slug)
    ip, ua = _ip_ua(request)
    events.log_event(
        session,
        EventType.PAGE_VIEW,
        artisan_id=user.id,
        channel=channel or "direct",
        ip=ip,
        user_agent=ua,
    )
    session.commit()
    followers = session.exec(
        select(func.count()).select_from(Follow).where(Follow.artisan_id == user.id)
    ).one()
    return PublicMaker(
        slug=profile.slug,
        avatar_url=profile.profile_image_path,
        name=user.name,
        village=profile.village,
        district=profile.district,
        state_code=profile.state_code if profile.state_code != "XX" else None,
        craft=profile.craft,
        years_experience=profile.years_experience,
        story_en=profile.story_en,
        story_hi=profile.story_hi,
        story_local=profile.story_local,
        languages=profile.languages or [],
        is_verified=profile.is_verified,
        gi_craft=profile.gi_craft,
        followers=followers,
        products=[public_product(session, p) for p in _visible_products(session, user.id)],
    )


@router.get("/passports/{product_id}", response_model=PublicPassport)
def passport_page(product_id: uuid.UUID, request: Request, session: SessionDep) -> PublicPassport:
    """Everything the passport page shows. The server verifies the signature
    too, so a buyer without WebCrypto still gets an answer."""
    passport = session.exec(
        select(CraftPassport).where(CraftPassport.product_id == product_id)
    ).first()
    product = session.get(Product, product_id)
    if passport is None or product is None:
        raise NotFoundError("No passport for this piece").as_http()
    user = session.get(User, product.artisan_id)
    profile = session.exec(
        select(ArtisanProfile).where(ArtisanProfile.user_id == product.artisan_id)
    ).first()

    key = settings.PASSPORT_PUBLIC_KEY_HEX or passport.public_key_hex
    verified = bool(key) and verify_passport(passport.payload_b64, passport.signature_b64, key)
    payload = decode_payload(passport.payload_b64) if verified else {}

    passport.scan_count += 1
    passport.last_scanned_at = utcnow()
    session.add(passport)
    session.add(
        PassportScan(
            passport_id=passport.id, verified=verified, referrer=request.headers.get("referer")
        )
    )
    ip, ua = _ip_ua(request)
    events.log_event(
        session,
        EventType.PASSPORT_SCAN,
        artisan_id=product.artisan_id,
        product_id=product.id,
        channel="passport",
        ip=ip,
        user_agent=ua,
    )
    session.commit()

    return PublicPassport(
        product_id=product.id,
        verified=verified,
        issued_at=payload.get("iat"),
        craft=payload.get("craft") or product.technique,
        # "XX" and "unknown" mean she was never asked. Not something to show a buyer.
        state_code=next(
            (c for c in (payload.get("state"), product.state_code) if c not in NO_STATE), None
        ),
        hours_of_work=payload.get("hours") if payload else product.hours_of_work,
        maker_name=user.name if user else "",
        maker_slug=profile.slug if profile else None,
        village=payload.get("vill") or (profile.village if profile else None),
        district=payload.get("dist") or (profile.district if profile else None),
        beneficiary_verified=bool(profile and profile.beneficiary_verified),
        product=public_product(session, product),
        scan_count=passport.scan_count,
        public_key_hex=key or None,
    )


def _buyer(session, name: str, phone: str, language: str | None, city: str | None = None) -> Buyer:
    phone = (
        "+" + "".join(ch for ch in phone if ch.isdigit()).lstrip("0")
        if not phone.startswith("+")
        else "+" + "".join(ch for ch in phone if ch.isdigit())
    )
    if len(phone) == 11:  # 10 Indian digits without the country code
        phone = "+91" + phone[1:]
    buyer = session.exec(select(Buyer).where(Buyer.phone_e164 == phone)).first()
    if buyer is None:
        buyer = Buyer(
            name=name, phone_e164=phone, language=language, city=city, source="maker_page"
        )
        session.add(buyer)
        session.flush()
    return buyer


@router.post("/enquiries", response_model=PublicAck)
def public_enquiry(body: PublicEnquiryIn, request: Request, session: SessionDep) -> PublicAck:
    _limit(request, "enquiry")
    if not body.consent_contact:
        raise AppError("Please allow the maker to contact you about this enquiry.").as_http()
    profile, user = _maker(session, body.slug)
    if body.product_id:
        product = session.get(Product, body.product_id)
        if product is None or product.artisan_id != user.id:
            raise NotFoundError("No such piece").as_http()
    buyer = _buyer(session, body.name, body.phone, body.language, body.city)
    buyer.consent_contact = True
    enquiry = Enquiry(
        artisan_id=user.id, product_id=body.product_id, buyer_id=buyer.id, channel="page"
    )
    session.add(enquiry)
    session.flush()
    translated = kit_ai.translate(body.message, user.preferred_language or "hi")
    session.add(
        EnquiryMessage(
            enquiry_id=enquiry.id,
            direction="in",
            text_original=body.message,
            # What they wrote in, not the language their page was shown in.
            lang=(translated.detected_language or body.language or "")[:8] or None,
            text_translated=translated.text if translated.text != body.message else None,
        )
    )
    ip, ua = _ip_ua(request)
    events.log_event(
        session,
        EventType.ENQUIRY,
        artisan_id=user.id,
        product_id=body.product_id,
        channel="page",
        ip=ip,
        user_agent=ua,
    )
    session.commit()
    first = user.name.split(" ")[0] if user.name else "The maker"
    return PublicAck(ok=True, message=f"{first} will reply on WhatsApp soon.")


@router.post("/follows", response_model=PublicAck)
def public_follow(body: PublicFollowIn, request: Request, session: SessionDep) -> PublicAck:
    _limit(request, "follow")
    if not body.consent_marketing:
        raise AppError("Please allow updates to follow this maker.").as_http()
    profile, user = _maker(session, body.slug)
    buyer = _buyer(session, body.name, body.phone, body.language)
    buyer.consent_marketing = True
    session.add(buyer)
    exists = session.exec(
        select(Follow).where(Follow.buyer_id == buyer.id, Follow.artisan_id == user.id)
    ).first()
    if exists is None:
        session.add(Follow(buyer_id=buyer.id, artisan_id=user.id))
        events.log_event(session, EventType.FOLLOW, artisan_id=user.id, channel="page")
    session.commit()
    return PublicAck(ok=True, message="You will hear when there is new work.")


@links.get("/r/{code}", include_in_schema=True)
def tracked_redirect(code: str, request: Request, session: SessionDep) -> RedirectResponse:
    """A link in a post. Logs one click, then sends the buyer to the piece."""
    post = session.exec(select(Post).where(Post.short_code == code)).first()
    if post is None:
        return RedirectResponse(settings.PUBLIC_WEB_URL, status_code=302)
    kit = session.get(MarketingKit, post.kit_id)
    product = session.get(Product, kit.product_id) if kit and kit.product_id else None
    ip, ua = _ip_ua(request)
    events.log_event(
        session,
        EventType.LINK_CLICK,
        artisan_id=post.artisan_id,
        post_id=post.id,
        product_id=product.id if product else None,
        channel=str(post.channel),
        ip=ip,
        user_agent=ua,
    )
    session.commit()
    target = maker_item_url(session, product) if product else settings.PUBLIC_WEB_URL
    sep = "&" if "?" in target else "?"
    return RedirectResponse(f"{target}{sep}c={str(post.channel)}", status_code=302)
