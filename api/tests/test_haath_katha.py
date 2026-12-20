"""The Haath-Katha loop, end to end, on an in-memory SQLite database.

The AI calls are replaced with fixed content; everything else (jobs, pricing,
passport signing, the approval gate, tracked links, public pages, reels) is
the real code.
"""

import base64
import shutil
import subprocess
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

import app.models  # noqa: F401 - registers every table
from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.core.security import create_access_token
from app.db import session as db
from app.db.session import get_session
from app.main import app
from app.models.artisan import ArtisanProfile, Role, User
from app.models.base import utcnow
from app.models.marketing import Event, HelperLink, MarketingKit
from app.models.product import Product
from app.services.ai import kit as kit_ai
from app.services.ai.schema import GeneratedListing
from app.services.passport.signing import generate_keypair

# A real 1x1 PNG, so the image sniffing in the routes accepts it.
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="
)
WAV = b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x80>\x00\x00\x00}\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00"  # noqa: E501


def fake_kit(*args, **kwargs) -> kit_ai.KitContent:
    return kit_ai.KitContent(
        listing=GeneratedListing(
            title_en="Madhubani painted dupatta",
            title_hi="मधुबनी चित्रित दुपट्टा",
            description_en="Hand painted with natural colours.",
            description_hi="प्राकृतिक रंगों से हाथ से बनाया।",
            materials=["cotton", "natural colour"],
            technique="madhubani",
            category="textiles",
            estimated_hours=12,
            transcript="यह दुपट्टा मैंने बारह घंटे में बनाया",
            detected_language="hi",
        ),
        story_en="I am Meena. I painted this dupatta over twelve hours.",
        story_hi="मैं मीना हूँ। यह दुपट्टा मैंने बारह घंटे में रंगा।",
        captions=[
            kit_ai.Caption(
                channel="instagram",
                text="Hand painted in Madhubani",
                hashtags=["madhubani", "handmade"],
            ),
            kit_ai.Caption(channel="whatsapp_status", text="नया दुपट्टा तैयार"),
            kit_ai.Caption(channel="page", text="Madhubani dupatta"),
        ],
        reel_lines=["हाथ से रंगा", "बारीक रेखाएँ", "प्राकृतिक रंग", "आज ही मँगाइए"],
        prompts_covered=["what", "how", "how_long"],
    )


@pytest.fixture
def ctx(monkeypatch, tmp_path):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    SQLModel.metadata.create_all(engine)

    def override():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = override
    monkeypatch.setattr(db, "new_session", lambda: Session(engine))
    monkeypatch.setattr(kit_ai, "generate_kit_content", fake_kit)
    monkeypatch.setattr(
        kit_ai, "translate", lambda text, lang: kit_ai.Translation(text=f"[{lang}] {text}")
    )

    def no_studio(*a, **k):
        raise ProviderUnavailableError("no image model in tests")

    from app.services.images import generate

    monkeypatch.setattr(generate, "enhance", no_studio)
    private, public = generate_keypair()
    monkeypatch.setattr(settings, "PASSPORT_PRIVATE_KEY_HEX", private)
    monkeypatch.setattr(settings, "PASSPORT_PUBLIC_KEY_HEX", public)
    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path / "media"))
    monkeypatch.setattr(settings, "SUPABASE_URL", "")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_KEY", "")

    with Session(engine) as s:
        meena = User(name="Meena Devi", phone="+919800000001", role=Role.ARTISAN)
        sita = User(name="Sita (helper)", phone="+919800000002", role=Role.HELPER)
        other = User(name="Other", phone="+919800000003", role=Role.ARTISAN)
        s.add_all([meena, sita, other])
        s.flush()
        s.add(
            ArtisanProfile(user_id=meena.id, state_code="BR", village="Ranti", district="Madhubani")
        )
        s.add(ArtisanProfile(user_id=other.id, state_code="RJ"))
        s.add(
            HelperLink(
                artisan_id=meena.id,
                helper_user_id=sita.id,
                invite_code="SITA01",
                accepted_at=utcnow(),
            )
        )
        s.commit()
        ids = {"meena": meena.id, "sita": sita.id, "other": other.id}

    client = TestClient(app)

    def auth(name):
        role = {"meena": "artisan", "sita": "helper", "other": "artisan"}[name]
        return {"authorization": f"Bearer {create_access_token(str(ids[name]), role)}"}

    yield {"client": client, "engine": engine, "ids": ids, "auth": auth}
    app.dependency_overrides.pop(get_session, None)


def make_kit(ctx, who="meena", client_id=None, hours="12", material="300", extra=None):
    data = {"client_id": client_id or uuid.uuid4().hex, "language": "hi"}
    if hours:
        data["hours_of_work"] = hours
    if material:
        data["material_cost"] = material
    data.update(extra or {})
    return ctx["client"].post(
        "/api/v1/kits",
        headers=ctx["auth"](who),
        data=data,
        files=[("audio", ("v.wav", WAV, "audio/wav")), ("photos", ("p.png", PNG, "image/png"))],
    )


def ready_kit(ctx, who="meena", **kw) -> dict:
    """Create a kit and return it after the background job has run."""
    r = make_kit(ctx, who=who, **kw)
    assert r.status_code == 200, r.text
    kit_id = r.json()["kit"]["id"]
    artisan = kw.get("extra", {}).get("artisan_id")
    query = f"?artisan_id={artisan}" if artisan else ""
    return ctx["client"].get(f"/api/v1/kits/{kit_id}{query}", headers=ctx["auth"](who)).json()


def test_kit_is_built_priced_and_passported(ctx):
    r = make_kit(ctx, client_id="kit-one")
    assert r.status_code == 200, r.text
    kit_id = r.json()["kit"]["id"]
    job_id = r.json()["job"]["id"]

    job = ctx["client"].get(f"/api/v1/jobs/{job_id}", headers=ctx["auth"]("meena")).json()
    assert job["status"] == "done", job
    states = {s["key"]: s["state"] for s in job["steps"]}
    assert states["upload"] == "done" and states["story"] == "done" and states["passport"] == "done"
    assert states["studio"] == "done"  # no image model: her photo is tidied instead
    assert "reel" not in states  # reels are a separate, optional engine

    kit = ctx["client"].get(f"/api/v1/kits/{kit_id}", headers=ctx["auth"]("meena")).json()
    assert kit["status"] == "ready"
    assert kit["has_passport"] is True
    assert kit["product"]["price"] >= kit["product"]["price_floor"] > 0
    assert kit["reel_spec"]["lines"][0] == "हाथ से रंगा"
    assert kit["post_image_url"]


def test_kit_create_is_idempotent_on_client_id(ctx):
    first = make_kit(ctx, client_id="same-id").json()
    again = make_kit(ctx, client_id="same-id").json()
    assert again["reused"] is True
    assert again["kit"]["id"] == first["kit"]["id"]
    with Session(ctx["engine"]) as s:
        assert (
            len(s.exec(select(MarketingKit).where(MarketingKit.client_id == "same-id")).all()) == 1
        )


def test_another_artisan_cannot_read_her_kit(ctx):
    kit_id = make_kit(ctx).json()["kit"]["id"]
    assert (
        ctx["client"].get(f"/api/v1/kits/{kit_id}", headers=ctx["auth"]("other")).status_code == 404
    )


def test_helper_drafts_but_cannot_approve(ctx):
    meena = str(ctx["ids"]["meena"])
    r = make_kit(ctx, who="sita", extra={"artisan_id": meena})
    assert r.status_code == 200, r.text
    kit_id = r.json()["kit"]["id"]

    posts = (
        ctx["client"]
        .post(
            f"/api/v1/posts?artisan_id={meena}",
            headers=ctx["auth"]("sita"),
            json={"kit_id": kit_id, "channels": ["page"], "approve": True},
        )
        .json()
    )
    assert posts[0]["state"] == "awaiting_approval"  # a helper's approve flag is ignored

    denied = ctx["client"].post(
        f"/api/v1/posts/{posts[0]['id']}/approve", headers=ctx["auth"]("sita")
    )
    assert denied.status_code == 403

    ok = ctx["client"].post(f"/api/v1/posts/{posts[0]['id']}/approve", headers=ctx["auth"]("meena"))
    assert ok.status_code == 200 and ok.json()["state"] == "published"

    trail = (
        ctx["client"]
        .get(f"/api/v1/posts/{posts[0]['id']}/audit", headers=ctx["auth"]("meena"))
        .json()
    )
    actions = [row["action"] for row in trail]
    assert "post.awaiting_approval" in actions and actions[-1] == "post.published"
    assert {row["actor_name"] for row in trail} >= {"Sita (helper)", "Meena Devi"}


def test_helper_without_a_link_is_refused(ctx):
    other = str(ctx["ids"]["other"])
    assert make_kit(ctx, who="sita", extra={"artisan_id": other}).status_code == 403


def test_share_channels_return_a_share_payload_with_a_tracked_link(ctx):
    kit_id = make_kit(ctx).json()["kit"]["id"]
    posts = (
        ctx["client"]
        .post(
            "/api/v1/posts",
            headers=ctx["auth"]("meena"),
            json={"kit_id": kit_id, "channels": ["whatsapp_status", "instagram"], "approve": True},
        )
        .json()
    )
    by = {p["channel"]: p for p in posts}
    assert by["whatsapp_status"]["state"] == "publishing"
    assert by["whatsapp_status"]["share_payload"]["intent_url"].startswith("https://wa.me/?text=")
    assert by["instagram"]["share_payload"]["copy_caption_first"] is True
    assert "#madhubani" in by["instagram"]["share_payload"]["text"]

    done = ctx["client"].post(
        f"/api/v1/posts/{by['instagram']['id']}/confirm-shared", headers=ctx["auth"]("meena")
    )
    assert done.json()["state"] == "published"


def test_share_posts_approved_later_return_a_share_payload(ctx):
    """Drafted first, approved in a second call, as the Android app does.

    The post comes back from the database with its channel as a plain string,
    which used to make the share publisher fail with a 500.
    """
    kit_id = make_kit(ctx).json()["kit"]["id"]
    channels = ["whatsapp_status", "whatsapp_chat", "instagram", "facebook"]
    posts = (
        ctx["client"]
        .post(
            "/api/v1/posts",
            headers=ctx["auth"]("meena"),
            json={"kit_id": kit_id, "channels": channels, "approve": False},
        )
        .json()
    )
    assert {p["state"] for p in posts} == {"awaiting_approval"}
    for post in posts:
        r = ctx["client"].post(f"/api/v1/posts/{post['id']}/approve", headers=ctx["auth"]("meena"))
        assert r.status_code == 200, (post["channel"], r.text)
        body = r.json()
        assert body["state"] == "publishing"
        assert body["share_payload"]["channel"] == post["channel"]


def test_price_can_never_go_below_the_floor(ctx):
    kit = ready_kit(ctx)
    floor = kit["product"]["price_floor"]
    r = ctx["client"].patch(
        f"/api/v1/kits/{kit['id']}", headers=ctx["auth"]("meena"), json={"price": floor - 1}
    )
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "below_wage_floor"

    # Even if a low price got into the database some other way, approval refuses it.
    with Session(ctx["engine"]) as s:
        product = s.get(Product, uuid.UUID(kit["product"]["id"]))
        product.price = floor - 1
        s.add(product)
        s.commit()
    posts = (
        ctx["client"]
        .post(
            "/api/v1/posts",
            headers=ctx["auth"]("meena"),
            json={"kit_id": kit["id"], "channels": ["page"]},
        )
        .json()
    )
    r = ctx["client"].post(f"/api/v1/posts/{posts[0]['id']}/approve", headers=ctx["auth"]("meena"))
    assert r.status_code == 422


def test_tracked_link_logs_exactly_one_click_and_redirects(ctx):
    kit_id = make_kit(ctx).json()["kit"]["id"]
    ctx["client"].patch("/api/v1/profile", headers=ctx["auth"]("meena"), json={})
    post = (
        ctx["client"]
        .post(
            "/api/v1/posts",
            headers=ctx["auth"]("meena"),
            json={"kit_id": kit_id, "channels": ["whatsapp_chat"], "approve": True},
        )
        .json()[0]
    )
    r = ctx["client"].get(f"/r/{post['short_code']}", follow_redirects=False)
    assert r.status_code == 302
    assert "/m/" in r.headers["location"] and "c=whatsapp_chat" in r.headers["location"]
    with Session(ctx["engine"]) as s:
        clicks = s.exec(select(Event).where(Event.type == "link_click")).all()
        assert len(clicks) == 1 and clicks[0].ip_hash and len(clicks[0].ip_hash) == 32

    home = ctx["client"].get("/api/v1/home", headers=ctx["auth"]("meena")).json()
    assert home["week"]["opens"] == 1
    assert home["opens_by_channel"] == {"whatsapp_chat": 1}


def test_public_maker_page_and_passport(ctx):
    kit = ready_kit(ctx)
    profile = (
        ctx["client"]
        .patch(
            "/api/v1/profile",
            headers=ctx["auth"]("meena"),
            json={"craft": "Madhubani painting", "years_experience": 22},
        )
        .json()
    )
    assert profile["slug"] == "meena-devi-ranti"
    ctx["client"].post(
        "/api/v1/posts",
        headers=ctx["auth"]("meena"),
        json={"kit_id": kit["id"], "channels": ["page"], "approve": True},
    )

    page = ctx["client"].get(f"/api/v1/public/makers/{profile['slug']}")
    assert page.status_code == 200
    body = page.json()
    assert body["name"] == "Meena Devi" and len(body["products"]) == 1
    assert "+9198" not in page.text  # no phone number ever leaves through a public page
    assert "wage_share" not in body["products"][0]  # buyers see the price only

    passport = ctx["client"].get(f"/api/v1/public/passports/{kit['product']['id']}").json()
    assert passport["verified"] is True
    assert passport["village"] == "Ranti"
    assert "money" not in passport  # no price breakdown for buyers

    qr = ctx["client"].get(f"/api/v1/passports/{kit['product']['id']}/qr.svg")
    assert qr.status_code == 200 and qr.headers["content-type"].startswith("image/svg")


def test_posting_to_her_page_lists_the_piece_on_the_marketplace(ctx):
    kit = ready_kit(ctx)
    client = ctx["client"]
    client.patch("/api/v1/profile", headers=ctx["auth"]("meena"), json={"craft": "Madhubani"})
    assert client.get("/api/v1/catalog/products").json()["total"] == 0  # not before her yes
    client.post(
        "/api/v1/posts",
        headers=ctx["auth"]("meena"),
        json={"kit_id": kit["id"], "channels": ["page"], "approve": True},
    )
    listing = client.get("/api/v1/catalog/products")
    item = listing.json()["items"][0]
    assert item["id"] == kit["product"]["id"]
    assert item["artisan"]["slug"] == "meena-devi-ranti"
    assert item["artisan"]["village"] == "Ranti"
    for hidden in ("price_floor", "price_p50", "material_cost", "wage_share"):
        assert hidden not in item  # buyers see the price only
    assert item["has_passport"] is True
    assert "+9198" not in listing.text
    one = client.get(f"/api/v1/catalog/products/{item['id']}").json()
    assert one["artisan"] == item["artisan"] and one["has_passport"] is True


def test_enquiry_needs_consent_then_reaches_her_translated(ctx):
    slug = (
        ctx["client"].patch("/api/v1/profile", headers=ctx["auth"]("meena"), json={}).json()["slug"]
    )
    body = {
        "slug": slug,
        "name": "Asha",
        "phone": "9876543210",
        "language": "en",
        "message": "Is this available in blue?",
        "consent_contact": False,
    }
    assert ctx["client"].post("/api/v1/public/enquiries", json=body).status_code == 400
    body["consent_contact"] = True
    assert ctx["client"].post("/api/v1/public/enquiries", json=body).status_code == 200

    rows = ctx["client"].get("/api/v1/enquiries", headers=ctx["auth"]("meena")).json()
    assert rows[0]["buyer_name"] == "Asha"
    assert rows[0]["last_message_translated"].startswith("[hi]")

    monkey_draft = kit_ai.ReplyDraft(for_buyer="Yes, in blue too.", for_artisan="हाँ, नीले में भी।")
    import app.api.v1.routes.studio as studio

    original = studio.kit_ai.draft_reply
    studio.kit_ai.draft_reply = lambda *a, **k: monkey_draft
    try:
        draft = (
            ctx["client"]
            .post(
                f"/api/v1/enquiries/{rows[0]['id']}/draft",
                headers=ctx["auth"]("meena"),
                json={"intent": "yes"},
            )
            .json()
        )
    finally:
        studio.kit_ai.draft_reply = original
    assert draft["wa_link"].startswith("https://wa.me/919876543210?text=")


def test_sale_below_floor_is_refused(ctx):
    kit = ready_kit(ctx)
    product_id = kit["product"]["id"]
    floor = kit["product"]["price_floor"]
    low = ctx["client"].post(
        "/api/v1/orders",
        headers=ctx["auth"]("meena"),
        json={"product_id": product_id, "quantity": 2, "amount": floor},
    )
    assert low.status_code == 422
    ok = ctx["client"].post(
        "/api/v1/orders",
        headers=ctx["auth"]("meena"),
        json={"product_id": product_id, "quantity": 1, "amount": floor + 50},
    )
    assert ok.status_code == 200
    assert (
        ctx["client"].get("/api/v1/home", headers=ctx["auth"]("meena")).json()["week"]["sold"] == 1
    )


def test_only_artisan_sets_her_wage(ctx):
    meena = str(ctx["ids"]["meena"])
    r = ctx["client"].patch(
        f"/api/v1/profile?artisan_id={meena}",
        headers=ctx["auth"]("sita"),
        json={"wage_per_hour": 10},
    )
    assert r.status_code == 403


def test_reel_needs_real_video(ctx):
    kit_id = make_kit(ctx).json()["kit"]["id"]
    reel = (
        ctx["client"]
        .post("/api/v1/reels", headers=ctx["auth"]("meena"), json={"kit_id": kit_id})
        .json()
    )
    assert [s["caption"] for s in reel["plan"]["shots"]][:2] == ["हाथ से रंगा", "बारीक रेखाएँ"]
    if not reel["available"]:
        pytest.skip("ffmpeg not installed")
    r = ctx["client"].post(
        f"/api/v1/reels/{reel['id']}/render",
        headers=ctx["auth"]("meena"),
        files=[("clips", ("a.png", PNG, "image/png")), ("clips", ("b.png", PNG, "image/png"))],
    )
    assert r.status_code == 400
    assert "video" in r.json()["detail"]["message"]


@pytest.mark.skipif(shutil.which(settings.FFMPEG_BIN) is None, reason="ffmpeg not installed")
def test_reel_renders_from_clips(ctx, tmp_path):
    clips = []
    for i, src in enumerate(("testsrc2=s=640x360:r=30:d=4", "mandelbrot=s=480x640:r=30")):
        out = tmp_path / f"c{i}.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", src, "-t", "4", str(out)],
            check=True,
        )
        clips.append(("clips", (out.name, out.read_bytes(), "video/mp4")))
    kit_id = make_kit(ctx).json()["kit"]["id"]
    reel = (
        ctx["client"]
        .post(
            "/api/v1/reels",
            headers=ctx["auth"]("meena"),
            json={"kit_id": kit_id, "template": "before_after"},
        )
        .json()
    )
    r = ctx["client"].post(
        f"/api/v1/reels/{reel['id']}/render",
        headers=ctx["auth"]("meena"),
        files=clips,
        data={"audio_mode": "ambient"},
    )
    assert r.status_code == 200, r.text
    done = ctx["client"].get(f"/api/v1/reels/{reel['id']}", headers=ctx["auth"]("meena")).json()
    assert done["status"] == "ready", done
    assert done["video_url"].endswith(".mp4") and 5 < done["seconds"] <= settings.REEL_MAX_SECONDS
    kit = ctx["client"].get(f"/api/v1/kits/{kit_id}", headers=ctx["auth"]("meena")).json()
    assert kit["reel_url"] == done["video_url"]


def test_a_new_artisan_is_onboarded_once(ctx):
    client = ctx["client"]
    phone = "+919800011122"
    client.post("/api/v1/auth/otp/request", json={"phone": phone})
    token = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": "123456"}).json()
    assert token["onboarded"] is False
    h = {"Authorization": f"Bearer {token['access_token']}"}
    assert client.get("/api/v1/auth/me", headers=h).json()["onboarded"] is False

    client.patch("/api/v1/profile", json={"name": "Meena", "preferred_language": "ta"}, headers=h)
    done = client.post("/api/v1/onboarding/done", headers=h)
    assert done.status_code == 200 and done.json()["onboarded"] is True
    assert done.json()["preferred_language"] == "ta"

    again = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": "123456"}).json()
    assert again["onboarded"] is True


def test_languages_lists_all_scheduled_languages(ctx):
    client = ctx["client"]
    body = client.get("/api/v1/i18n/languages").json()
    codes = {x["code"] for x in body["languages"]}
    assert len(codes) == 23 and {"sat", "mni", "ks", "brx", "kok"} <= codes


def test_translate_returns_the_text_when_no_provider_answers(ctx, monkeypatch):
    client = ctx["client"]
    from app.services.i18n import translate as tx

    def off(*a):
        raise tx.ProviderUnavailableError("off")

    monkeypatch.setattr(tx, "_gemini", off)
    r = client.post("/api/v1/i18n/translate", json={"target": "ta", "texts": ["Hello there"]})
    assert r.status_code == 200 and r.json()["texts"] == ["Hello there"]
    bad = client.post("/api/v1/i18n/translate", json={"target": "xx", "texts": ["a"]})
    assert bad.status_code >= 400


def test_a_name_in_her_script_is_stored_in_english_too(ctx, monkeypatch):
    from app.services.ai import answers

    monkeypatch.setattr(answers, "to_latin", lambda text, language=None: "Devansh")
    client = ctx["client"]
    phone = "+919800011133"
    client.post("/api/v1/auth/otp/request", json={"phone": phone})
    token = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": "123456"}).json()
    h = {"Authorization": f"Bearer {token['access_token']}"}

    body = {"name": "देवांश", "spoken_language": "mr"}
    p = client.patch("/api/v1/profile", json=body, headers=h).json()
    assert (p["name"], p["name_local"], p["spoken_language"]) == ("Devansh", "देवांश", "mr")

    # Heard by voice: the screen sends both forms, no model call needed.
    body = {"name": "Lakshmi", "name_local": "లక్ష్మి", "spoken_language": "te"}
    p = client.patch("/api/v1/profile", json=body, headers=h).json()
    assert (p["name"], p["name_local"]) == ("Lakshmi", "లక్ష్మి")


def test_profile_photo_becomes_her_avatar(ctx, monkeypatch, tmp_path):
    from app.services.images import avatar

    monkeypatch.setattr(avatar, "draw", lambda photo: PNG)
    client, headers = ctx["client"], ctx["auth"]("meena")

    def send(who):
        return client.post(
            "/api/v1/profile/photo", headers=who, files={"photo": ("me.png", PNG, "image/png")}
        )

    r = send(headers)
    assert r.status_code == 200, r.text
    assert "/avatar-" in r.json()["avatar_url"]
    assert len(list(tmp_path.glob("media/avatars/*/photo-*.jpg"))) == 1
    assert client.get("/api/v1/profile", headers=headers).json()["avatar_url"]
    assert send(ctx["auth"]("sita")).status_code == 403


def test_changing_her_name_replaces_the_old_script_form(ctx, monkeypatch):
    from app.services.ai import answers

    monkeypatch.setattr(answers, "to_latin", lambda text, language=None: "Kavita")
    client = ctx["client"]
    phone = "+919800011144"
    client.post("/api/v1/auth/otp/request", json={"phone": phone})
    token = client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": "123456"}).json()
    h = {"Authorization": f"Bearer {token['access_token']}"}
    client.patch("/api/v1/profile", json={"name": "Sunita", "name_local": "सुनीता"}, headers=h)

    # The profile page sends the box as it reads, with the old name_local still around.
    body = {"name": "कविता", "name_local": "सुनीता"}
    p = client.patch("/api/v1/profile", json=body, headers=h).json()
    assert (p["name"], p["name_local"]) == ("Kavita", "कविता")
    assert client.get("/api/v1/home", headers=h).json()["name_local"] == "कविता"

    p = client.patch("/api/v1/profile", json={"name": "Meera"}, headers=h).json()
    assert (p["name"], p["name_local"]) == ("Meera", None)
