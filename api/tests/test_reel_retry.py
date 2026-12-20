"""A failed reel is made again, lighter, from the clips that were kept."""

from __future__ import annotations

import shutil
import subprocess

import pytest

from app.services.reels import render as renderer
from tests.test_kit_recovery import ctx, ready_kit  # noqa: F401

pytestmark = pytest.mark.skipif(not renderer.available(), reason="ffmpeg is not installed")


def clip(tmp_path) -> bytes:
    path = tmp_path / "clip.mp4"
    subprocess.run(
        [shutil.which("ffmpeg"), "-y", "-loglevel", "error", "-f", "lavfi"]
        + ["-i", "testsrc=size=360x640:rate=30:duration=3", "-pix_fmt", "yuv420p", str(path)],
        check=True,
    )
    return path.read_bytes()


def test_a_failed_render_is_retried_lighter_and_can_be_retried_again(ctx, monkeypatch, tmp_path):  # noqa: F811
    client, auth = ctx["client"], ctx["auth"]("meena")
    kit = ready_kit(ctx)
    reel = client.post("/api/v1/reels", headers=auth, json={"kit_id": kit["id"]}).json()
    real, tries = renderer.render, []

    def fails(segments, **options):
        tries.append(options["lite"])
        raise renderer.ReelError(renderer.FAILED_CLIPS)

    monkeypatch.setattr(renderer, "render", fails)
    data = clip(tmp_path)
    client.post(
        f"/api/v1/reels/{reel['id']}/render",
        headers=auth,
        files=[("clips", (f"{i}.mp4", data, "video/mp4")) for i in range(2)],
    )
    failed = client.get(f"/api/v1/reels/{reel['id']}", headers=auth).json()
    assert tries == [False, True]  # normal, then lighter by itself
    assert failed["status"] == "failed" and failed["can_retry"]
    assert len(failed["plan"]["clips"]) == 2

    monkeypatch.setattr(renderer, "render", real)
    client.post(f"/api/v1/reels/{reel['id']}/retry", headers=auth)
    done = client.get(f"/api/v1/reels/{reel['id']}", headers=auth).json()
    assert done["status"] == "ready", done["error"]
    assert done["video_url"] and not done["can_retry"]
