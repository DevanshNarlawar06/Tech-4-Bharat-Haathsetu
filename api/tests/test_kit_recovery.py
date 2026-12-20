"""Breaks found by running the whole path: photos, retries, dead jobs."""

from __future__ import annotations

import io
import json
import uuid
from datetime import timedelta

import pytest
from PIL import Image, ImageDraw, ImageStat
from sqlmodel import Session, select

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.models.base import utcnow
from app.models.marketing import Job, JobStatus, KitStatus, MarketingKit, MediaFile
from app.models.product import ProductImage
from app.services.ai import gemini_call, groq
from app.services.ai import kit as kit_ai
from app.services.images import cutout
from app.services.marketing import media
from tests.test_haath_katha import ctx, fake_kit, make_kit, ready_kit  # noqa: F401

REAL_GENERATE = kit_ai.generate_kit_content


def jpeg(img) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=92)
    return out.getvalue()


def pot() -> bytes:
    img = Image.new("RGB", (900, 900), (120, 110, 95))
    draw = ImageDraw.Draw(img)
    draw.ellipse((250, 300, 650, 780), fill=(176, 72, 32))
    draw.rectangle((370, 210, 530, 340), fill=(160, 62, 28))
    return jpeg(img)


# --- the studio photo ---


def test_colourful_cloth_keeps_its_colour():
    purple = jpeg(Image.new("RGB", (400, 300), (90, 30, 150)))
    picture, method = cutout.studio(purple, standalone=False)
    out = Image.open(io.BytesIO(picture))
    r, g, b = ImageStat.Stat(out.convert("RGB")).mean
    assert method == "tidied" and out.size == (400, 300)  # whole frame kept
    assert b > r > g and b - g > 80


def test_an_object_gets_the_warm_ground():
    pytest.importorskip("onnxruntime")
    picture, method = cutout.studio(pot(), standalone=True)
    out = Image.open(io.BytesIO(picture)).convert("RGB")
    assert method == "cutout" and out.width == out.height
    light, deep = out.getpixel((5, 5)), out.getpixel((out.width - 6, out.height - 6))
    for r, g, b in (light, deep):
        assert r > g > b and r > 240  # yellow to orange, never grey or white
    assert deep[2] < light[2] - 25


def test_an_unsure_mask_is_never_used(monkeypatch):
    np = pytest.importorskip("numpy")
    # The fake mask must be seen, so cut out in this process.
    monkeypatch.setattr(cutout, "_cut_out_apart", cutout.cut_out)
    for mask in (np.zeros((320, 320)), np.ones((320, 320)), np.full((320, 320), 0.5)):
        assert not cutout.mask_is_sure(mask)
        monkeypatch.setattr(cutout, "_mask", lambda img, m=mask: m)
        assert cutout.studio(pot(), standalone=True)[1] == "tidied"


def test_photos_are_turned_upright_and_shrunk():
    exif = Image.Exif()
    exif[0x0112] = 6  # phone held upright
    out = io.BytesIO()
    Image.new("RGB", (4000, 3000), "red").save(out, "JPEG", exif=exif)
    assert Image.open(io.BytesIO(cutout.normalise(out.getvalue()))).size == (1200, 1600)


def test_an_unreadable_photo_says_so(ctx):  # noqa: F811
    r = ctx["client"].post(
        "/api/v1/kits",
        headers=ctx["auth"]("meena"),
        data={"client_id": "bad-photo", "answers": json.dumps({"what": "a pot"})},
        files=[("photos", ("p.jpg", b"not a photo", "image/jpeg"))],
    )
    assert r.status_code < 600 and "could not be read" in r.text


# --- photos outlive the disk ---


def test_photos_survive_a_wiped_disk(ctx, monkeypatch, tmp_path):  # noqa: F811
    monkeypatch.setattr(media, "_in_database", lambda: True)
    kit = ready_kit(ctx)
    path = kit["post_image_url"].split("/media/")[1]
    monkeypatch.setattr(settings, "MEDIA_DIR", str(tmp_path / "fresh"))  # a redeploy
    r = ctx["client"].get(f"/media/{path}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/")
    with Session(ctx["engine"]) as s:
        assert s.get(MediaFile, path) is not None


def test_media_never_leaves_its_folder(ctx):  # noqa: F811
    assert media.local_file("../../.env") is None
    assert ctx["client"].get("/media/%2e%2e/%2e%2e/pyproject.toml").status_code == 404


# --- failing, then trying again ---


def test_try_again_after_a_failure_makes_a_new_kit(ctx, monkeypatch):  # noqa: F811
    def down(*a, **k):
        raise ProviderUnavailableError("busy")

    monkeypatch.setattr(kit_ai, "generate_kit_content", down)
    first = make_kit(ctx, client_id="same-piece").json()
    monkeypatch.setattr(kit_ai, "generate_kit_content", fake_kit)
    again = make_kit(ctx, client_id="same-piece").json()
    assert again["reused"] is False and again["kit"]["id"] != first["kit"]["id"]
    with Session(ctx["engine"]) as s:
        assert s.get(MarketingKit, uuid.UUID(again["kit"]["id"])).status == KitStatus.READY


def test_a_job_killed_by_a_restart_ends(ctx):  # noqa: F811
    made = make_kit(ctx).json()
    with Session(ctx["engine"]) as s:
        job = s.get(Job, uuid.UUID(made["job"]["id"]))
        kit = s.exec(select(MarketingKit).where(MarketingKit.job_id == job.id)).one()
        job.status, job.updated_at = JobStatus.RUNNING, utcnow() - timedelta(minutes=6)
        kit.status, kit.story_hi = KitStatus.PROCESSING, ""
        s.add_all([job, kit])
        s.commit()
    url = f"/api/v1/jobs/{made['job']['id']}"
    out = ctx["client"].get(url, headers=ctx["auth"]("meena")).json()
    assert out["status"] == "failed" and "try again" in out["error"]


def test_change_it_works_without_a_recording(ctx, monkeypatch):  # noqa: F811
    r = ctx["client"].post(
        "/api/v1/kits",
        headers=ctx["auth"]("meena"),
        data={"client_id": "by-answers", "answers": json.dumps({"what": "लाल मिट्टी का घड़ा"})},
        files=[("photos", ("p.jpg", pot(), "image/jpeg"))],
    )
    kit_id = r.json()["kit"]["id"]
    seen = {}

    def spy(*a, **k):
        seen.update(k)
        return fake_kit()

    monkeypatch.setattr(kit_ai, "generate_kit_content", spy)
    r = ctx["client"].post(
        f"/api/v1/kits/{kit_id}/revise",
        headers=ctx["auth"]("meena"),
        data={"instruction": "make it shorter"},
    )
    assert r.status_code == 200, r.text
    assert seen["instruction"] == "make it shorter"
    assert seen["answers"] == {"said": "लाल मिट्टी का घड़ा"}


def test_groq_writes_the_kit_when_gemini_is_out(monkeypatch):
    def out_of_quota(*a, **k):
        raise RuntimeError("429 You exceeded your current quota")

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "x")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "y")
    monkeypatch.setattr(type(settings), "demo_ai", property(lambda self: False))
    monkeypatch.setattr(gemini_call, "generate", out_of_quota)
    monkeypatch.setattr(groq, "json_answer", lambda s, u: fake_kit().model_dump())
    kit = REAL_GENERATE(b"", "audio/wav", [], answers={"what": "a dupatta"})
    assert kit.listing.title_en == "Madhubani painted dupatta"


def test_a_key_in_the_url_setting_is_not_storage(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "sb_publishable_x")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_KEY", "y")
    assert not media.supabase.is_configured()


def test_a_tall_piece_is_not_cropped():
    """A surahi lost its lid: the canvas was sized by the shorter side."""
    from app.services.images.enhance import compose_on_canvas

    tall = Image.new("RGBA", (200, 900), (200, 0, 0, 255))
    out = io.BytesIO()
    tall.save(out, "PNG")
    canvas = Image.open(io.BytesIO(compose_on_canvas(out.getvalue())))
    assert canvas.height > 900
    r, g, b = canvas.getpixel((canvas.width // 2, 3))
    assert min(r, g, b) > 200  # ground above the piece, not the red piece itself


def test_scraps_of_background_are_dropped():
    np = pytest.importorskip("numpy")
    m = np.zeros((320, 320))
    m[100:250, 100:250] = 1
    m[20:30, 20:30] = 1
    out = cutout._drop_scraps(m)
    assert out[25, 25] == 0 and out[200, 200] == 1


def test_a_model_that_hangs_is_not_asked_twice(monkeypatch):
    asked = []

    class Models:
        def generate_content(self, model, **k):
            asked.append(model)
            if len(asked) < 3:
                raise RuntimeError(
                    "504 DEADLINE_EXCEEDED"
                    if len(asked) == 1
                    else "429 exceeded your current quota"
                )
            return "ok"

    client = type("C", (), {"models": Models()})()
    assert gemini_call.generate(client, models=["a", "b", "c"]) == "ok"
    assert asked == ["a", "b", "c"]


# --- the studio photo, again ---


def _photos(kit: dict) -> tuple[str, str]:
    return kit["image_urls"][0], kit["post_image_url"]


def test_a_kept_background_says_why(ctx):  # noqa: F811
    assert ready_kit(ctx)["studio"] == {"method": "tidied", "clean": False, "reason": "flat"}


def test_try_again_cuts_the_background_on_a_finished_kit(ctx, monkeypatch):  # noqa: F811
    pytest.importorskip("onnxruntime")
    kit = ready_kit(ctx)
    url, auth = f"/api/v1/kits/{kit['id']}/studio", ctx["auth"]("meena")
    client = ctx["client"]

    # The photo in the fixture is one pixel: still unsure, and nothing changes.
    assert client.post(url, headers=auth).status_code == 200
    again = client.get(f"/api/v1/kits/{kit['id']}", headers=auth).json()
    assert again["studio"]["reason"] == "unsure_again" and _photos(again) == _photos(kit)

    # A clear new photo replaces hers everywhere, and her words stay.
    files = {"photo": ("pot.jpg", pot(), "image/jpeg")}
    assert client.post(url, files=files, headers=auth).status_code == 200
    done = client.get(f"/api/v1/kits/{kit['id']}", headers=auth).json()
    assert done["studio"] == {"method": "cutout", "clean": True, "reason": None}
    assert _photos(done)[0] != _photos(kit)[0] and _photos(done)[1] != _photos(kit)[1]
    assert done["story_hi"] == kit["story_hi"]
    assert done["product"]["price"] == kit["product"]["price"]
    with Session(ctx["engine"]) as s:
        rows = s.exec(
            select(ProductImage).where(ProductImage.product_id == uuid.UUID(kit["product"]["id"]))
        ).all()
        assert (rows[0].original_url, rows[0].enhanced_url) == _photos(done)

    # And she can have her own background back.
    client.post(url, data={"keep_background": "true"}, headers=auth)
    kept = client.get(f"/api/v1/kits/{kit['id']}", headers=auth).json()
    assert kept["studio"] == {"method": "tidied", "clean": False, "reason": "kept"}
    assert kept["post_image_url"] != done["post_image_url"]


def test_only_her_own_photo_can_be_redone(ctx):  # noqa: F811
    kit = ready_kit(ctx)
    url = f"/api/v1/kits/{kit['id']}/studio"
    assert ctx["client"].post(url, headers=ctx["auth"]("other")).status_code == 404


def test_a_lost_photo_fails_kindly_and_keeps_the_listing(ctx, monkeypatch):  # noqa: F811
    kit = ready_kit(ctx)

    def gone(url):
        raise ProviderUnavailableError("This photo is no longer stored. Please add it again.")

    monkeypatch.setattr(media, "load", gone)
    auth = ctx["auth"]("meena")
    job = ctx["client"].post(f"/api/v1/kits/{kit['id']}/studio", headers=auth).json()["job"]
    assert ctx["client"].get(f"/api/v1/jobs/{job['id']}", headers=auth).json()["status"] == "failed"
    after = ctx["client"].get(f"/api/v1/kits/{kit['id']}", headers=auth).json()
    assert after["status"] == "ready" and _photos(after) == _photos(kit)


def test_a_second_look_never_drops_part_of_the_piece(monkeypatch):
    """One look sees the dial, another only the strap: that is not one sure piece."""
    np = pytest.importorskip("numpy")
    dial, strap = np.zeros((320, 320)), np.zeros((320, 320))
    dial[40:160, 100:220] = 1
    strap[160:280, 100:220] = 1
    img = Image.new("RGB", (320, 320))
    whole = np.maximum(dial, strap)
    turns = [lambda m: m, lambda m: m[::-1], lambda m: m[:, ::-1], lambda m: m[::-1, ::-1]]

    def looks(*seen):
        answers = iter(turn(m) for turn, m in zip(turns, seen, strict=True))
        monkeypatch.setattr(cutout, "_mask", lambda i: next(answers))
        return cutout._second_look(img)

    assert looks(dial, strap, dial, dial) is None
    assert (looks(dial, whole, dial, strap) > 0.5).sum() == whole.sum()
