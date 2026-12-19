"""Haath-Katha: the marketing loop.

A voice note and three photos become a marketing kit (story, captions, reel,
listing). A kit becomes one post per channel. A post only leaves once the
artisan herself approves it. Buyers who respond become enquiries and orders,
and every open of a link is an event, so the weekly report counts real
behaviour rather than guessed impressions.

JSON columns use the generic JSON type, not JSONB, so the same models run on
SQLite in tests and on Postgres in production.
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import JSON, String
from sqlmodel import Field, SQLModel

from app.models.base import new_id, utcnow

# --- Background jobs -------------------------------------------------------


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class Job(SQLModel, table=True):
    """Long work the phone should not wait on, such as building a kit.

    `steps` is a list of {"key": ..., "state": pending|running|done|skipped|failed}
    so the Making screen can tick each one off as it happens.
    """

    __tablename__ = "jobs"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    kind: str = Field(max_length=40, index=True)
    status: JobStatus = Field(default=JobStatus.QUEUED, index=True, sa_type=String)
    steps: list = Field(default_factory=list, sa_type=JSON)
    owner_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    result_ref: str | None = Field(default=None, max_length=80)
    error: str | None = Field(default=None)

    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)


class MarketResearch(SQLModel, table=True):
    """What the agents found for one kind of piece. Holds nothing about a maker,
    so everyone who makes that kind of piece shares it for a week."""

    __tablename__ = "market_research"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    key: str = Field(max_length=40, index=True)
    query: dict = Field(default_factory=dict, sa_type=JSON)
    findings: dict = Field(default_factory=dict, sa_type=JSON)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)


# --- Accountability --------------------------------------------------------


class AuditLog(SQLModel, table=True):
    """Every state change on something that goes out under her name.

    The app reads this back to her ("Meena made this post on Tuesday, you
    approved it on Wednesday"), so it is written for people, not only for us.
    """

    __tablename__ = "audit_log"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    actor_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    action: str = Field(max_length=60)
    entity: str = Field(max_length=40)
    entity_id: str = Field(max_length=64, index=True)
    before: dict | None = Field(default=None, sa_type=JSON)
    after: dict | None = Field(default=None, sa_type=JSON)
    device: str | None = Field(default=None, max_length=120)
    at: datetime = Field(default_factory=utcnow, nullable=False, index=True)


class HelperLink(SQLModel, table=True):
    """A family member or Sathi who may prepare posts for an artisan.

    A helper can draft. Only the artisan can approve. That is the whole point
    of the link, and it is enforced in services/posts.py, not in the app.
    """

    __tablename__ = "helper_links"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    helper_user_id: uuid.UUID | None = Field(default=None, foreign_key="users.id", index=True)
    relation: str | None = Field(default=None, max_length=40)
    invite_code: str = Field(max_length=12, index=True, unique=True)
    accepted_at: datetime | None = Field(default=None)
    revoked_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)


# --- Kits and posts --------------------------------------------------------


class KitStatus(StrEnum):
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class MarketingKit(SQLModel, table=True):
    __tablename__ = "marketing_kits"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    # Generated on the device, so a retried upload returns the same kit.
    client_id: str = Field(max_length=64, index=True, unique=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    created_by: uuid.UUID = Field(foreign_key="users.id")
    product_id: uuid.UUID | None = Field(default=None, foreign_key="products.id", index=True)
    job_id: uuid.UUID | None = Field(default=None, foreign_key="jobs.id")
    status: KitStatus = Field(default=KitStatus.PROCESSING, index=True, sa_type=String)
    version: int = Field(default=1)

    language: str | None = Field(default=None, max_length=8)
    audio_url: str | None = Field(default=None, max_length=500)
    image_urls: list = Field(default_factory=list, sa_type=JSON)
    post_image_url: str | None = Field(default=None, max_length=500)

    transcript: str | None = Field(default=None)
    story_en: str | None = Field(default=None)
    story_hi: str | None = Field(default=None)
    story_local: str | None = Field(default=None)
    # channel -> {"text": ..., "hashtags": [...]}
    captions: dict = Field(default_factory=dict, sa_type=JSON)
    # {"shots": [{"image": 0, "seconds": 4, "text": "..."}], "voiceover": "...", "end_card": "..."}
    reel_spec: dict = Field(default_factory=dict, sa_type=JSON)
    reel_url: str | None = Field(default=None, max_length=500)
    prompts_covered: list = Field(default_factory=list, sa_type=JSON)

    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)


class Channel(StrEnum):
    PAGE = "page"  # her own maker page, published by us
    WHATSAPP_STATUS = "whatsapp_status"
    WHATSAPP_CHAT = "whatsapp_chat"  # past buyers, sent from her own phone
    INSTAGRAM = "instagram"
    FACEBOOK = "facebook"


class PostState(StrEnum):
    DRAFT = "draft"
    AWAITING_APPROVAL = "awaiting_approval"
    APPROVED = "approved"
    SCHEDULED = "scheduled"
    PUBLISHING = "publishing"  # handed to the phone's share sheet, waiting for her to send
    PUBLISHED = "published"
    FAILED = "failed"
    REJECTED = "rejected"


class Post(SQLModel, table=True):
    __tablename__ = "posts"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    kit_id: uuid.UUID = Field(foreign_key="marketing_kits.id", index=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    channel: Channel = Field(sa_type=String, index=True)
    state: PostState = Field(default=PostState.DRAFT, index=True, sa_type=String)
    caption: str | None = Field(default=None)
    # The tracked link for this post on this channel: /r/<short_code>.
    short_code: str = Field(max_length=12, index=True, unique=True)
    scheduled_for: datetime | None = Field(default=None, index=True)
    published_at: datetime | None = Field(default=None)
    share_payload: dict | None = Field(default=None, sa_type=JSON)
    error: str | None = Field(default=None)

    created_by: uuid.UUID = Field(foreign_key="users.id")
    approved_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    approved_at: datetime | None = Field(default=None)

    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)


# --- Measurement -----------------------------------------------------------


class EventType(StrEnum):
    PAGE_VIEW = "page_view"
    LINK_CLICK = "link_click"
    PASSPORT_SCAN = "passport_scan"
    ENQUIRY = "enquiry"
    ORDER = "order"
    FOLLOW = "follow"


class Event(SQLModel, table=True):
    """Something a buyer actually did. We count opens, never impressions:
    WhatsApp Status and Instagram views are not visible to us in Phase 1."""

    __tablename__ = "events"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    type: EventType = Field(sa_type=String, index=True)
    artisan_id: uuid.UUID | None = Field(default=None, foreign_key="users.id", index=True)
    product_id: uuid.UUID | None = Field(default=None, foreign_key="products.id")
    post_id: uuid.UUID | None = Field(default=None, foreign_key="posts.id")
    channel: str | None = Field(default=None, max_length=24)
    # sha256(ip + SECRET_KEY), truncated. Enough to de-duplicate, not enough to identify.
    ip_hash: str | None = Field(default=None, max_length=32)
    user_agent: str | None = Field(default=None, max_length=300)
    at: datetime = Field(default_factory=utcnow, nullable=False, index=True)


# --- Buyers ----------------------------------------------------------------


class Buyer(SQLModel, table=True):
    __tablename__ = "buyers"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    name: str = Field(max_length=120)
    phone_e164: str | None = Field(default=None, max_length=20, index=True)
    language: str | None = Field(default=None, max_length=8)
    city: str | None = Field(default=None, max_length=80)
    # DPDP Act: a phone number is kept only with a recorded purpose.
    consent_contact: bool = Field(default=False)
    consent_marketing: bool = Field(default=False)
    source: str | None = Field(default=None, max_length=40)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)


class Follow(SQLModel, table=True):
    __tablename__ = "follows"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    buyer_id: uuid.UUID = Field(foreign_key="buyers.id", index=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)


class EnquiryStatus(StrEnum):
    NEW = "new"
    REPLIED = "replied"
    ORDERED = "ordered"
    CLOSED = "closed"


class Enquiry(SQLModel, table=True):
    __tablename__ = "enquiries"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    product_id: uuid.UUID | None = Field(default=None, foreign_key="products.id")
    buyer_id: uuid.UUID = Field(foreign_key="buyers.id", index=True)
    status: EnquiryStatus = Field(default=EnquiryStatus.NEW, index=True, sa_type=String)
    channel: str | None = Field(default=None, max_length=24)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)


class EnquiryMessage(SQLModel, table=True):
    __tablename__ = "enquiry_messages"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    enquiry_id: uuid.UUID = Field(foreign_key="enquiries.id", index=True)
    direction: str = Field(max_length=8)  # "in" from the buyer, "out" from her
    text_original: str
    lang: str | None = Field(default=None, max_length=8)
    text_translated: str | None = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)


class Order(SQLModel, table=True):
    """Phase 1: she taps "Sold". Later, orders arrive from the maker page."""

    __tablename__ = "orders"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    product_id: uuid.UUID | None = Field(default=None, foreign_key="products.id")
    buyer_id: uuid.UUID | None = Field(default=None, foreign_key="buyers.id")
    enquiry_id: uuid.UUID | None = Field(default=None, foreign_key="enquiries.id")
    quantity: int = Field(default=1)
    amount: int  # total, in rupees
    channel: str | None = Field(default=None, max_length=24)
    created_at: datetime = Field(default_factory=utcnow, nullable=False, index=True)


# --- Reels (optional, separate from kits) ----------------------------------


class ReelStatus(StrEnum):
    PLANNED = "planned"
    RENDERING = "rendering"
    READY = "ready"
    FAILED = "failed"


class Reel(SQLModel, table=True):
    """A making-of reel cut from clips she filmed. Optional: a kit is complete
    without one. See services/reels for how and why."""

    __tablename__ = "reels"

    id: uuid.UUID = Field(default_factory=new_id, primary_key=True)
    kit_id: uuid.UUID = Field(foreign_key="marketing_kits.id", index=True)
    artisan_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    created_by: uuid.UUID = Field(foreign_key="users.id")
    job_id: uuid.UUID | None = Field(default=None, foreign_key="jobs.id")
    template: str = Field(max_length=24)
    status: ReelStatus = Field(default=ReelStatus.PLANNED, index=True, sa_type=String)
    audio_mode: str = Field(default="mix", max_length=12)
    plan: dict = Field(default_factory=dict, sa_type=JSON)
    clip_urls: list = Field(default_factory=list, sa_type=JSON)
    video_url: str | None = Field(default=None, max_length=500)
    poster_url: str | None = Field(default=None, max_length=500)
    seconds: float | None = Field(default=None)
    error: str | None = Field(default=None)
    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=utcnow, nullable=False)


class MediaFile(SQLModel, table=True):
    """A photo, voice note or reel, when there is no Supabase Storage key.

    Render's disk is wiped on every restart, so files kept only there vanish.
    See services/marketing/media.py.
    """

    __tablename__ = "media_files"

    path: str = Field(primary_key=True, max_length=300)
    content_type: str = Field(max_length=100)
    data: bytes
    created_at: datetime = Field(default_factory=utcnow, nullable=False)
