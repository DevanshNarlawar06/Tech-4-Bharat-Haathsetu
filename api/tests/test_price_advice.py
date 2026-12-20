"""The AI price suggestion: what the agents say is checked, and never outranks her."""

import json
from datetime import timedelta

import httpx
import pytest
from sqlmodel import Session, select

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.models.base import utcnow
from app.models.marketing import AuditLog, Job, MarketResearch
from app.models.product import Product
from app.services.market_agents import lyzr, research
from app.services.market_agents.advice import Findings, Piece, advise, inr
from app.services.market_agents.definitions import AGENTS, MANAGER, managed_agents, payload
from tests.test_haath_katha import ctx, ready_kit  # noqa: F401 - ctx is a fixture

IDS = {k: f"id-{k}" for k in ("manager", *AGENTS)}


def pieces(*prices, check="price_seen"):
    return Findings(
        pieces=[
            Piece(title=f"p{i}", price=p, url=f"https://s{i}.in/x", shop=f"s{i}.in", check=check)
            for i, p in enumerate(prices)
        ]
    )


# --- The arithmetic ---------------------------------------------------------


def test_price_sits_in_the_market_range_and_above_the_floor():
    a = advise(1344, pieces(1700, 1800, 2000, 2100, 2300, 2600, 2400))
    assert a.outcome == "suggested"
    assert max(a.low, a.floor) <= a.price <= a.high
    assert a.above_floor == a.price - 1344
    assert a.confidence == "high"


@pytest.mark.parametrize("floor", [1, 500, 1000, 1550, 1999, 2000, 2399])
def test_no_floor_is_ever_undercut(floor):
    a = advise(floor, pieces(1500, 1600, 2000, 2500))
    assert a.price is None or floor <= a.price <= a.high


def test_market_below_her_wage_gives_no_price():
    a = advise(3000, pieces(900, 1000, 1200, 1300))
    assert a.outcome == "below_floor" and a.price is None


def test_too_little_evidence_gives_no_price():
    assert advise(500, pieces(900, 1000)).outcome == "thin"
    assert advise(500, Findings()).outcome == "thin"


def test_same_price_everywhere_still_works():
    assert advise(500, pieces(900, 900, 900)).price == 900


def test_unchecked_links_mean_low_confidence():
    assert advise(500, pieces(*range(900, 1700, 100), check="unchecked")).confidence == "low"


def test_a_wide_spread_is_called_a_rough_guide():
    a = advise(1150, pieces(1999, 2599, 2900, 4800, 5200, 8800, 8950))
    assert a.outcome == "suggested" and a.confidence == "low"
    assert "rough guide" in a.reasons[-1].en


def test_every_number_in_the_reasons_is_ours():
    a = advise(1344, pieces(1700, 1800, 2000, 2100, 2300))
    text = " ".join(line.en for line in a.reasons)
    for n in (a.low, a.high, a.floor, a.price, a.above_floor):
        assert inr(n) in text


def test_rupees_use_indian_commas():
    assert [inr(n) for n in (5, 999, 1000, 150000, 1234567)] == [
        "₹5",
        "₹999",
        "₹1,000",
        "₹1,50,000",
        "₹12,34,567",
    ]


# --- Reading and checking the agents' answer --------------------------------


def test_bad_rows_are_dropped_and_good_ones_cleaned():
    found = research.read_findings(
        {
            "pieces": [
                {"title": "Good", "price_inr": "₹1,250", "url": "https://www.a.in/1"},
                {"title": "good", "price_inr": 1250, "url": "https://www.a.in/1/"},
                {"title": "No link", "price_inr": 900},
                {"title": "Script", "price_inr": 900, "url": "javascript:alert(1)"},
                {"title": "Free", "price_inr": 0, "url": "https://a.in/2"},
                {"title": "Print", "price_inr": 300, "url": "https://a.in/3", "handmade": False},
                "nonsense",
            ],
            "rejected": "nonsense",
            "demand": [{"note": "Holi is near", "url": "https://n.in"}, {"note": "no link"}],
        }
    )
    assert [(p.title, p.price, p.shop) for p in found.pieces] == [("Good", 1250, "a.in")]
    assert [r.title for r in found.rejected] == ["Print"]
    assert len(found.demand) == 1


def test_one_shop_cannot_set_the_market():
    page = "https://big.in/dupattas"
    rows = [{"title": f"Dupatta {i}", "price_inr": 2900, "url": page} for i in range(9)]
    found = research.read_findings({"pieces": rows})
    assert len(found.pieces) == research.PER_SHOP
    assert len(found.rejected) == 9 - research.PER_SHOP


def test_links_into_our_own_network_are_never_opened(monkeypatch):
    def refuse(*a, **k):
        raise AssertionError("opened a private address")

    monkeypatch.setattr(httpx.Client, "stream", refuse)
    for url in ("http://127.0.0.1/x", "http://169.254.169.254/latest", "http://localhost:8000"):
        assert research.check_link(url, 100) == "dead"


@pytest.mark.parametrize(
    ("status", "body", "expected"),
    [
        (200, "<b>₹1,250</b>", "price_seen"),
        (200, "<b>₹12,500</b>", "opened"),
        (404, "", "dead"),
        (403, "", "unchecked"),
    ],
)
def test_link_check(monkeypatch, status, body, expected):
    monkeypatch.setattr(research, "_public", lambda host: True)
    real = httpx.Client
    transport = httpx.MockTransport(lambda req: httpx.Response(status, text=body))
    monkeypatch.setattr(research.httpx, "Client", lambda **kw: real(transport=transport))
    assert research.check_link("https://a.in/1", 1250) == expected


def test_a_price_far_from_the_rest_is_dropped():
    found = research.drop_outliers(pieces(1000, 1100, 1200, 99, 9000))
    assert [p.price for p in found.pieces] == [1000, 1100, 1200]
    assert len(found.rejected) == 2


def test_agents_are_told_nothing_about_the_maker():
    query = research.describe(
        Product(
            client_id="x",
            artisan_id=None,
            title_en="Dupatta by Meena Devi of Ranti",
            description_en="Meena made this",
            category="Textiles",
            material="Cotton, silk",
            technique="Madhubani",
            state_code="BR",
        )
    )
    assert query == {
        "product_type": "dupatta",
        "technique": "madhubani",
        "material": "cotton",
        "category": "textiles",
    }


def test_an_unknown_type_does_not_send_her_title():
    product = Product(client_id="x", artisan_id=None, title_en="Meena's special", category="Craft")
    assert "meena" not in json.dumps(research.describe(product)).lower()


# --- Lyzr -------------------------------------------------------------------


def test_chat_sends_the_team_and_reads_fenced_json(monkeypatch):
    sent = {}

    def post(url, headers, json, timeout):
        sent.update(json)
        return httpx.Response(
            200,
            json={"response": '```json\n{"pieces": []}\n```'},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(lyzr, "agent_ids", lambda: IDS)
    monkeypatch.setattr(lyzr.httpx, "post", post)
    assert lyzr.chat("manager", {"a": 1}, 5) == {"pieces": []}
    assert {m["id"] for m in sent["managed_agents"]} == {f"id-{k}" for k in AGENTS}


@pytest.mark.parametrize("status,text", [(401, "no"), (200, "not json"), (200, '{"response": ""}')])
def test_chat_failures_are_one_kind_of_error(monkeypatch, status, text):
    monkeypatch.setattr(lyzr, "agent_ids", lambda: IDS)
    monkeypatch.setattr(
        lyzr.httpx,
        "post",
        lambda url, **k: httpx.Response(status, text=text, request=httpx.Request("POST", url)),
    )
    with pytest.raises(ProviderUnavailableError):
        lyzr.chat("manager", {}, 5)


def test_definitions_are_complete():
    for d in AGENTS.values():
        assert {"name", "agent_instructions", "model", "llm_credential_id"} <= payload(d).keys()
        assert "usage" not in payload(d)
    assert len(payload(MANAGER, managed_agents(IDS))["managed_agents"]) == len(AGENTS)


# --- The whole loop ---------------------------------------------------------


@pytest.fixture
def agents(monkeypatch):
    """Lyzr is set up and answers with eight good listings."""
    calls = []

    def chat(agent, message, timeout):
        calls.append(agent)
        return {
            "pieces": [
                {"title": f"Dupatta {i}", "price_inr": 1500 + 100 * i, "url": f"https://s{i}.in/p"}
                for i in range(8)
            ]
        }

    monkeypatch.setattr(lyzr, "is_ready", lambda: True)
    monkeypatch.setattr(lyzr, "chat", chat)
    monkeypatch.setattr(research, "check_link", lambda url, price=None: "price_seen")
    # One in-memory database connection: no second thread on it.
    monkeypatch.setattr(research, "start", research.run_research_job)
    return calls


def quiet_kit(ctx, **kw):  # noqa: F811
    """A piece made while the agents were not set up, so nothing was checked."""
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(research, "is_available", lambda: False)
        return ready_kit(ctx, **kw)


def call(ctx, method, kit, who="meena"):  # noqa: F811
    return ctx["client"].request(
        method, f"/api/v1/kits/{kit['id']}/price-advice", headers=ctx["auth"](who)
    )


def test_asking_gives_advice_and_leaves_her_price_alone(ctx, agents):  # noqa: F811
    kit = quiet_kit(ctx)
    before = call(ctx, "GET", kit).json()
    assert before["available"] is True and before["advice"] is None

    started = call(ctx, "POST", kit)
    assert started.status_code == 200, started.text
    after = call(ctx, "GET", kit).json()
    assert after["advice"]["outcome"] == "suggested"
    assert after["advice"]["price"] >= kit["product"]["price_floor"]
    assert after["fresh"] is True and after["job"] is None
    assert after["compared_with"] == "madhubani dupatta, cotton"

    now = ctx["client"].get(f"/api/v1/kits/{kit['id']}", headers=ctx["auth"]("meena")).json()
    assert now["product"]["price"] == kit["product"]["price"]


def test_the_same_kind_of_piece_is_not_researched_twice_in_a_week(ctx, agents):  # noqa: F811
    call(ctx, "POST", quiet_kit(ctx))
    other = quiet_kit(ctx, who="other")
    assert call(ctx, "POST", other, who="other").json()["advice"]
    assert agents == ["manager"]

    with Session(ctx["engine"]) as s:
        row = s.exec(select(MarketResearch)).one()
        row.created_at = utcnow() - timedelta(days=8)
        s.add(row)
        s.commit()
    stale = call(ctx, "GET", other, who="other").json()
    assert stale["fresh"] is False and stale["advice"]
    call(ctx, "POST", other, who="other")
    assert agents == ["manager", "manager"]


def test_if_the_manager_fails_the_scout_is_asked_alone(ctx, agents, monkeypatch):  # noqa: F811
    good = lyzr.chat

    def chat(agent, message, timeout):
        if agent == "manager":
            raise ProviderUnavailableError("down")
        return good(agent, message, timeout)

    monkeypatch.setattr(lyzr, "chat", chat)
    kit = quiet_kit(ctx)
    call(ctx, "POST", kit)
    assert agents == ["retail_scout"]
    assert call(ctx, "GET", kit).json()["advice"]["outcome"] == "suggested"


def test_lyzr_down_fails_the_job_and_nothing_else(ctx, agents, monkeypatch):  # noqa: F811
    def down(*a):
        raise ProviderUnavailableError("down")

    monkeypatch.setattr(lyzr, "chat", down)
    kit = quiet_kit(ctx)
    job_id = call(ctx, "POST", kit).json()["job"]["id"]
    job = ctx["client"].get(f"/api/v1/jobs/{job_id}", headers=ctx["auth"]("meena")).json()
    assert job["status"] == "failed" and job["error"] == research.SORRY
    assert call(ctx, "GET", kit).json()["advice"] is None


def test_daily_limit_protects_the_credits(ctx, agents, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "LYZR_DAILY_RUNS", 0)
    assert call(ctx, "POST", quiet_kit(ctx)).status_code == 503
    assert agents == []


def test_not_set_up_says_so(ctx, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "DEMO_AI", False)
    kit = quiet_kit(ctx)
    assert call(ctx, "GET", kit).json()["available"] is False
    assert call(ctx, "POST", kit).status_code == 503


def test_another_artisan_cannot_read_or_spend(ctx, agents):  # noqa: F811
    kit = quiet_kit(ctx)
    assert call(ctx, "GET", kit, who="other").status_code == 404
    assert call(ctx, "POST", kit, who="other").status_code == 404


def test_a_second_tap_shows_the_check_already_going(ctx, agents):  # noqa: F811
    kit = quiet_kit(ctx)
    with Session(ctx["engine"]) as s:
        s.add(
            Job(
                kind=research.JOB,
                status="running",
                owner_id=ctx["ids"]["meena"],
                result_ref=kit["id"],
            )
        )
        s.commit()
    assert call(ctx, "POST", kit).json()["job"]["status"] == "running"
    assert agents == []


def test_her_choice_is_remembered_next_to_the_suggestion(ctx, agents):  # noqa: F811
    kit = quiet_kit(ctx)
    call(ctx, "POST", kit)
    advice = call(ctx, "GET", kit).json()["advice"]
    r = ctx["client"].patch(
        f"/api/v1/kits/{kit['id']}",
        headers=ctx["auth"]("meena"),
        json={"price": advice["price"] + 100, "price_reason": "better_work"},
    )
    assert r.status_code == 200 and r.json()["product"]["price"] == advice["price"] + 100
    with Session(ctx["engine"]) as s:
        row = s.exec(select(AuditLog).where(AuditLog.action == "kit.edited")).one()
    assert row.after["price_reason"] == "better_work"
    assert row.after["ai_price"] == advice["price"]


def test_her_price_still_cannot_go_below_the_floor(ctx, agents):  # noqa: F811
    kit = quiet_kit(ctx)
    r = ctx["client"].patch(
        f"/api/v1/kits/{kit['id']}",
        headers=ctx["auth"]("meena"),
        json={"price": kit["product"]["price_floor"] - 1},
    )
    assert r.status_code == 422


def test_adding_a_piece_checks_the_market_by_itself(ctx, agents):  # noqa: F811
    kit = ready_kit(ctx)
    assert kit["status"] == "ready"
    assert agents == ["manager"]
    view = call(ctx, "GET", kit).json()
    assert view["advice"]["outcome"] == "suggested"
    assert kit["product"]["price"] == kit["product"]["price_p50"]  # hers, not the AI's


def test_without_her_costs_it_waits_until_she_gives_them(ctx, agents):  # noqa: F811
    kit = ready_kit(ctx, material=None)
    assert agents == []
    r = ctx["client"].patch(
        f"/api/v1/kits/{kit['id']}",
        headers=ctx["auth"]("meena"),
        json={"hours_of_work": 10, "material_cost": 200},
    )
    assert r.status_code == 200
    assert agents == ["manager"]
    assert call(ctx, "GET", kit).json()["advice"]


def test_lyzr_down_or_broken_never_costs_her_the_piece(ctx, agents, monkeypatch):  # noqa: F811
    def down(*a, **k):
        raise ProviderUnavailableError("down")

    monkeypatch.setattr(lyzr, "chat", down)
    assert ready_kit(ctx)["status"] == "ready"

    def broken(*a, **k):
        raise RuntimeError("bug")

    monkeypatch.setattr(research, "queue", broken)
    assert ready_kit(ctx)["status"] == "ready"


def test_over_the_daily_limit_the_piece_is_still_made(ctx, agents, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "LYZR_DAILY_RUNS", 0)
    assert ready_kit(ctx)["status"] == "ready"
    assert agents == []
