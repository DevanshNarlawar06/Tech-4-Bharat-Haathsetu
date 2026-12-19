"""Request and response shapes for the Haath-Katha endpoints."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.marketing import Channel, PostState
from app.services.market_agents.advice import Advice, Findings


class JobOut(BaseModel):
    id: uuid.UUID
    kind: str
    status: str
    steps: list[dict]
    result_ref: str | None = None
    error: str | None = None
    updated_at: datetime


class ProfileOut(BaseModel):
    user_id: uuid.UUID
    name: str
    name_local: str | None = None
    phone: str | None = None
    preferred_language: str
    spoken_language: str | None = None
    slug: str | None = None
    village: str | None = None
    district: str | None = None
    state_code: str | None = None
    craft: str | None = None
    years_experience: int | None = None
    story_en: str | None = None
    story_hi: str | None = None
    story_local: str | None = None
    languages: list[str] = Field(default_factory=list)
    wage_per_hour: int | None = None
    is_verified: bool = False
    page_url: str | None = None
    onboarded: bool = True
    avatar_url: str | None = None


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    name_local: str | None = Field(default=None, max_length=120)
    spoken_language: str | None = Field(default=None, max_length=8)
    preferred_language: str | None = Field(default=None, max_length=8)
    village: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    state_code: str | None = Field(default=None, max_length=4)
    craft: str | None = Field(default=None, max_length=80)
    years_experience: int | None = Field(default=None, ge=0, le=90)
    story_en: str | None = None
    story_hi: str | None = None
    story_local: str | None = None
    languages: list[str] | None = None
    wage_per_hour: int | None = Field(default=None, ge=1, le=10000)
    slug: str | None = Field(default=None, min_length=3, max_length=60, pattern=r"^[a-z0-9-]+$")


class VoiceProfileOut(BaseModel):
    name: str = ""
    village: str = ""
    district: str = ""
    craft: str = ""
    years_experience: int | None = None
    languages: list[str] = Field(default_factory=list)
    transcript: str = ""


class ProductBrief(BaseModel):
    id: uuid.UUID
    title_en: str | None = None
    title_hi: str | None = None
    description_en: str | None = None
    description_hi: str | None = None
    category: str | None = None
    material: str | None = None
    technique: str | None = None
    hours_of_work: float | None = None
    material_cost: int | None = None
    price: int | None = None
    price_floor: int | None = None
    price_p10: int | None = None
    price_p50: int | None = None
    price_p90: int | None = None
    status: str


class KitOut(BaseModel):
    id: uuid.UUID
    client_id: str
    status: str
    version: int
    job_id: uuid.UUID | None = None
    language: str | None = None
    audio_url: str | None = None
    image_urls: list[str]
    post_image_url: str | None = None
    reel_url: str | None = None
    transcript: str | None = None
    story_en: str | None = None
    story_hi: str | None = None
    story_local: str | None = None
    captions: dict
    reel_spec: dict
    prompts_covered: list[str]
    product: ProductBrief | None = None
    has_passport: bool = False
    # {"method", "clean", "reason"}: is the background gone, and if not, why.
    studio: dict | None = None
    created_at: datetime
    updated_at: datetime


class KitCreated(BaseModel):
    kit: KitOut
    job: JobOut | None = None
    reused: bool = False


class KitUpdate(BaseModel):
    """Edits she or a helper makes on the review and price screens."""

    title_en: str | None = Field(default=None, max_length=160)
    title_hi: str | None = Field(default=None, max_length=160)
    story_en: str | None = None
    story_hi: str | None = None
    story_local: str | None = None
    captions: dict[str, dict] | None = None
    price: int | None = Field(default=None, ge=1)
    hours_of_work: float | None = Field(default=None, ge=0, le=2000)
    material_cost: int | None = Field(default=None, ge=0)
    # Why she chose this price, when she says. Kept in the audit log, where it
    # can one day train a price model on real decisions.
    price_reason: Literal["ai", "better_work", "sell_fast", "usual", "buyer_asked"] | None = None


class PriceAdviceOut(BaseModel):
    """The AI suggestion and everything behind it. Never her price."""

    available: bool
    job: JobOut | None = None
    advice: Advice | None = None
    findings: Findings | None = None
    compared_with: str | None = None
    checked_at: datetime | None = None
    fresh: bool = False


class PostCreate(BaseModel):
    kit_id: uuid.UUID
    channels: list[Channel] = Field(min_length=1)
    scheduled_for: datetime | None = None
    # When true and the caller is the artisan herself, approve in the same call
    # (the "Yes, post it" button). A helper's posts always wait for her.
    approve: bool = False


class PostOut(BaseModel):
    id: uuid.UUID
    kit_id: uuid.UUID
    channel: Channel
    state: PostState
    caption: str | None = None
    short_code: str
    link: str
    scheduled_for: datetime | None = None
    published_at: datetime | None = None
    share_payload: dict | None = None
    error: str | None = None
    created_by: uuid.UUID
    approved_by: uuid.UUID | None = None
    created_at: datetime


class AuditOut(BaseModel):
    actor_id: uuid.UUID
    actor_name: str | None = None
    action: str
    at: datetime


class HomeOut(BaseModel):
    name: str
    # Her name in her own script, for the greeting when her screen is not in English.
    name_local: str | None = None
    slug: str | None = None
    week: dict[str, int]
    opens_by_channel: dict[str, int]
    pending_approvals: list[PostOut]
    kits: list[KitOut]
    new_enquiries: int
    next_festival: dict | None = None
    avatar_url: str | None = None


class HelperInviteOut(BaseModel):
    id: uuid.UUID
    invite_code: str
    relation: str | None = None
    helper_user_id: uuid.UUID | None = None
    helper_name: str | None = None
    accepted_at: datetime | None = None


class HelperAccept(BaseModel):
    invite_code: str = Field(min_length=4, max_length=12)


class HelperArtisanOut(BaseModel):
    artisan_id: uuid.UUID
    name: str
    village: str | None = None
    craft: str | None = None


class MessageOut(BaseModel):
    direction: str
    text_original: str
    lang: str | None = None
    text_translated: str | None = None
    created_at: datetime


class EnquiryOut(BaseModel):
    id: uuid.UUID
    status: str
    channel: str | None = None
    buyer_name: str
    buyer_language: str | None = None
    buyer_city: str | None = None
    product_id: uuid.UUID | None = None
    product_title: str | None = None
    last_message: str | None = None
    last_message_translated: str | None = None
    created_at: datetime
    messages: list[MessageOut] = Field(default_factory=list)


class DraftRequest(BaseModel):
    # "yes", "no", or her own short answer in her words.
    intent: str = Field(min_length=1, max_length=500)


class DraftOut(BaseModel):
    for_buyer: str
    for_artisan: str
    wa_link: str | None = None


class SentRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    lang: str | None = Field(default=None, max_length=8)


class OrderCreate(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(default=1, ge=1, le=10000)
    amount: int = Field(ge=1)  # total rupees
    channel: str | None = Field(default=None, max_length=24)
    enquiry_id: uuid.UUID | None = None


class OrderOut(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID | None
    quantity: int
    amount: int
    channel: str | None
    created_at: datetime


# --- Public (no sign in) ---------------------------------------------------


class PublicProduct(BaseModel):
    id: uuid.UUID
    title_en: str | None = None
    title_hi: str | None = None
    description_en: str | None = None
    description_hi: str | None = None
    category: str | None = None
    material: str | None = None
    hours_of_work: float | None = None
    price: int | None = None
    image_url: str | None = None
    images: list[str] = Field(default_factory=list)
    reel_url: str | None = None
    story: str | None = None
    has_passport: bool = False
    # Of the price, how much is her wage: the "where your money goes" line.
    wage_share: int | None = None


class PublicMaker(BaseModel):
    slug: str
    avatar_url: str | None = None
    name: str
    village: str | None = None
    district: str | None = None
    state_code: str | None = None
    craft: str | None = None
    years_experience: int | None = None
    story_en: str | None = None
    story_hi: str | None = None
    story_local: str | None = None
    languages: list[str] = Field(default_factory=list)
    is_verified: bool = False
    gi_craft: bool = False
    followers: int = 0
    products: list[PublicProduct] = Field(default_factory=list)


class PublicPassport(BaseModel):
    product_id: uuid.UUID
    verified: bool
    issued_at: str | None = None
    craft: str | None = None
    state_code: str | None = None
    hours_of_work: float | None = None
    maker_name: str
    maker_slug: str | None = None
    village: str | None = None
    district: str | None = None
    beneficiary_verified: bool = False
    product: PublicProduct
    money: dict | None = None
    scan_count: int = 0
    public_key_hex: str | None = None


class PublicEnquiryIn(BaseModel):
    slug: str
    product_id: uuid.UUID | None = None
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    language: str | None = Field(default="en", max_length=8)
    city: str | None = Field(default=None, max_length=80)
    message: str = Field(min_length=1, max_length=1000)
    # Must be true: we only keep a phone number with a stated purpose.
    consent_contact: bool


class PublicFollowIn(BaseModel):
    slug: str
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    language: str | None = Field(default="en", max_length=8)
    consent_marketing: bool


class PublicAck(BaseModel):
    ok: bool
    message: str
