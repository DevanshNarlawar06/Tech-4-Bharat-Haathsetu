"""Setu sorts a spoken problem into a topic the app knows, and nothing else."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from app.core.errors import ProviderUnavailableError
from app.services.ai import answers, assist
from tests.test_haath_katha import WAV, ctx, ready_kit  # noqa: F401 - ctx is a fixture

PIECES = ["Blue saree", "Red dupatta"]


def model_says(monkeypatch, **out):
    monkeypatch.setattr(answers, "extract", lambda system, text: out)


def test_topics_match_the_web_app():
    web = Path(__file__).parents[2] / "web" / "src" / "lib" / "katha" / "help-topics.ts"
    if not web.exists():
        pytest.skip("web/ is not here")
    body = web.read_text(encoding="utf-8").split("export const HELP = {")[1].split("} satisfies")[0]
    assert set(re.findall(r"^  (\w+): \{$", body, re.M)) == set(assist.TOPICS)


def test_the_piece_she_names_is_found(monkeypatch):
    model_says(monkeypatch, topic="change_price", piece=2, follow_up=None)
    got = assist.understand("change the price of the red dupatta", PIECES, "home", "en")
    assert (got.topic, got.piece) == ("change_price", 1)


@pytest.mark.parametrize("piece", [0, 3, -1, "2", True, None])
def test_a_piece_that_does_not_exist_is_ignored(monkeypatch, piece):
    model_says(monkeypatch, topic="share", piece=piece)
    assert assist.understand("share it", PIECES, "home", "en").piece is None


def test_an_invented_topic_is_dropped(monkeypatch):
    model_says(monkeypatch, topic="delete_everything", piece=1, follow_up="Which one?")
    got = assist.understand("x", PIECES, "home", "en")
    assert (got.topic, got.piece, got.follow_up) == (None, None, "Which one?")


def test_asks_back_only_once(monkeypatch):
    model_says(monkeypatch, topic=None, follow_up="What happened?")
    assert assist.understand("help", [], "home", "en").follow_up == "What happened?"
    assert assist.understand("help", [], "home", "en", before="help").follow_up is None


def test_no_model_still_answers(monkeypatch):
    def down(*a):
        raise ProviderUnavailableError("down")

    monkeypatch.setattr(answers, "extract", down)
    assert assist.understand("help", [], "home", "en") == assist.Understood(None)


def test_silence_needs_no_model(monkeypatch):
    monkeypatch.setattr(answers, "extract", lambda *a: pytest.fail("no model call for silence"))
    assert assist.understand("  ", [], "home", "en").topic is None


def ask(ctx, who, **data):  # noqa: F811
    return ctx["client"].post(
        "/api/v1/assist",
        headers=ctx["auth"](who) if who else {},
        data=data,
        files={"audio": ("help.wav", WAV, "audio/wav")},
    )


def test_route_only_offers_her_own_pieces(ctx, monkeypatch):  # noqa: F811
    mine = ready_kit(ctx)["id"]
    seen = []

    def model(system, text):
        seen.append(system)
        return {"topic": "change_price", "piece": 1, "follow_up": None}

    monkeypatch.setattr(answers, "hear", lambda *a: "change the price")
    monkeypatch.setattr(answers, "extract", model)

    out = ask(ctx, "meena", screen="home", language="hi").json()
    assert out == {
        "transcript": "change the price",
        "topic": "change_price",
        "kit_id": mine,
        "follow_up": None,
    }
    assert ask(ctx, "other", screen="home").json()["kit_id"] is None
    assert "(none yet)" in seen[-1]
    helper = ask(ctx, "sita", artisan_id=str(ctx["ids"]["meena"]))
    assert helper.json()["kit_id"] == mine
    assert ask(ctx, "sita", artisan_id=str(ctx["ids"]["other"])).status_code == 403


def test_route_needs_sign_in(ctx):  # noqa: F811
    assert ask(ctx, None).status_code == 401
