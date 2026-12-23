"""Tapping through the stories does not pile up reels."""

from __future__ import annotations

import uuid

from tests.test_kit_recovery import ctx, ready_kit  # noqa: F401


def test_a_story_picked_again_uses_its_own_draft(ctx):  # noqa: F811
    client, auth = ctx["client"], ctx["auth"]("meena")
    kit = ready_kit(ctx)

    def pick(template, sound="mix"):
        body = {"kit_id": kit["id"], "template": template, "audio_mode": sound}
        return client.post("/api/v1/reels", headers=auth, json=body).json()

    first = pick("making_of")
    other = pick("before_after")
    again = pick("making_of", "voice")
    assert again["id"] == first["id"] != other["id"]
    assert again["audio_mode"] == "voice"

    listed = client.get(f"/api/v1/reels?kit_id={kit['id']}", headers=auth).json()
    assert [r["id"] for r in listed] == [first["id"], other["id"]]  # picked last, first


def test_a_reel_already_being_made_is_left_alone(ctx):  # noqa: F811
    from app.db import session as db
    from app.models.marketing import Reel, ReelStatus

    client, auth = ctx["client"], ctx["auth"]("meena")
    kit = ready_kit(ctx)
    first = client.post("/api/v1/reels", headers=auth, json={"kit_id": kit["id"]}).json()
    with db.new_session() as s:
        reel = s.get(Reel, uuid.UUID(first["id"]))
        reel.status = ReelStatus.READY
        s.add(reel)
        s.commit()
    second = client.post("/api/v1/reels", headers=auth, json={"kit_id": kit["id"]}).json()
    assert second["id"] != first["id"]
