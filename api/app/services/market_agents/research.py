"""One round of market research: ask the agents, check what they say, keep it.

Research is about a kind of piece ("cotton madhubani dupatta"), not about one
maker, so it is shared and reused for a week. That is also what keeps the Lyzr
credits from running out.
"""

from __future__ import annotations

import hashlib
import ipaddress
import re
import socket
import statistics
import threading
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import urljoin, urlsplit

import httpx
from sqlmodel import Session, col, func, select

from app.core.config import settings
from app.core.errors import AppError, ProviderUnavailableError
from app.core.logging import get_logger
from app.db import session as db
from app.models.base import utcnow
from app.models.marketing import Job, JobStatus, MarketingKit, MarketResearch
from app.models.product import Product
from app.services.market_agents import lyzr
from app.services.market_agents.advice import Findings, Note, Piece, Rejected, advise
from app.services.marketing import jobs

log = get_logger(__name__)

JOB = "price_research"
STEPS = ("scouts", "links", "weigh")
FRESH_FOR = timedelta(days=7)
# Together under the five minutes after which a silent job counts as dead.
MANAGER_TIMEOUT = 170
SCOUT_TIMEOUT = 60
# One big shop is not the market.
PER_SHOP = 4
# One person cannot use up everybody's credits.
RUNS_PER_PERSON = 6

# What the thing is. A saree and a stole of the same cloth have different prices.
TYPES = (
    "saree", "sari", "dupatta", "stole", "shawl", "scarf", "kurta", "kurti", "blouse", "jacket",
    "bedsheet", "bedspread", "quilt", "cushion", "curtain", "rug", "carpet", "durrie", "mat",
    "table runner", "tablecloth", "tote", "handbag", "bag", "purse", "wallet", "necklace",
    "earring", "bangle", "bracelet", "ring", "pendant", "anklet", "painting", "wall hanging",
    "mask", "lamp", "vase", "pot", "bowl", "plate", "cup", "mug", "kettle", "tray", "box",
    "basket", "toy", "doll", "statue", "figurine", "idol", "sculpture", "elephant", "horse",
    "diya", "bell", "coaster", "frame", "mirror", "stool", "chair", "fabric", "footwear",
    "jutti", "mojari", "sandal", "notebook", "diary", "pen stand", "key chain", "keychain",
)  # fmt: skip


def describe(product: Product) -> dict[str, str]:
    """What the agents are told. Nothing here says who or where the maker is."""
    title = (product.title_en or "").lower()
    kind = next((t for t in TYPES if re.search(rf"\b{t}(s|es)?\b", title)), None)
    category = (product.category or "").strip().lower()[:60]
    return {
        # An unknown type falls back to its category, never to her title, which
        # could carry her name.
        "product_type": kind or category or "handmade piece",
        "technique": (product.technique or "handmade").strip().lower()[:80],
        "material": (product.material or "").split(",")[0].strip().lower()[:60],
        "category": category,
    }


def key_for(query: dict[str, str]) -> str:
    text = "|".join(query[k] for k in ("product_type", "technique", "material"))
    return hashlib.sha256(text.encode()).hexdigest()[:40]


def latest(session: Session, key: str) -> MarketResearch | None:
    return session.exec(
        select(MarketResearch)
        .where(MarketResearch.key == key)
        .order_by(col(MarketResearch.created_at).desc())
    ).first()


def as_utc(at: datetime) -> datetime:
    """The database hands times back without a zone; they were stored in UTC."""
    return at if at.tzinfo else at.replace(tzinfo=UTC)


def is_fresh(row: MarketResearch | None) -> bool:
    return row is not None and utcnow() - as_utc(row.created_at) < FRESH_FOR


def label(query: dict[str, str]) -> str:
    """ "madhubani dupatta, cotton": what her piece was compared with."""
    name = f"{query.get('technique', '')} {query.get('product_type', '')}".strip()
    return ", ".join(x for x in (name, query.get("material")) if x)


def suggested_price(session: Session, product: Product) -> int | None:
    """The suggestion on her screen, if there is one."""
    if product.price_floor is None:
        return None
    row = latest(session, key_for(describe(product)))
    return advise(product.price_floor, Findings.model_validate(row.findings)).price if row else None


# --- Reading what came back --------------------------------------------------


def _text(value: object, limit: int) -> str:
    return " ".join(value.split())[:limit] if isinstance(value, str) else ""


def _int(value: object) -> int | None:
    if isinstance(value, str):
        value = re.sub(r"(?i)^\s*(₹|rs\.?|inr)|[,\s]", "", value)
    try:
        n = round(float(value))  # type: ignore[arg-type]
    except (TypeError, ValueError, OverflowError):
        return None
    return n if 0 < n < 10_000_000 else None


def _url(value: object) -> str | None:
    if not isinstance(value, str) or len(value) > 600:
        return None
    try:
        parts = urlsplit(value.strip())
    except ValueError:
        return None
    return value.strip() if parts.scheme in ("http", "https") and parts.hostname else None


def _rows(data: dict, key: str) -> list[dict]:
    rows = data.get(key)
    return [r for r in rows if isinstance(r, dict)][:40] if isinstance(rows, list) else []


def read_findings(data: dict) -> Findings:
    """Nothing an agent returns is trusted: each row is rebuilt or dropped."""
    out = Findings()
    seen: set[tuple[str, str]] = set()
    from_shop: Counter[tuple[str, str]] = Counter()
    for row in _rows(data, "pieces"):
        title, price = _text(row.get("title"), 140), _int(row.get("price_inr"))
        url = _url(row.get("url"))
        if not (title and price and url):
            continue
        if row.get("handmade") is False:
            out.rejected.append(
                Rejected(title=title, price=price, url=url, reason="Not made by hand")
            )
            continue
        # Several pieces can share one shop page, so the title counts too.
        same = (url.rstrip("/"), title.lower())
        if same in seen:
            continue
        seen.add(same)
        shop = (urlsplit(url).hostname or "").removeprefix("www.")
        kind: Literal["retail", "bulk"] = "bulk" if row.get("kind") == "bulk" else "retail"
        from_shop[shop, kind] += 1
        if from_shop[shop, kind] > PER_SHOP:
            out.rejected.append(
                Rejected(title=title, price=price, url=url, reason="Enough pieces from this shop")
            )
            continue
        out.pieces.append(
            Piece(
                title=title,
                price=price,
                url=url,
                shop=shop,
                kind=kind,
                min_quantity=_int(row.get("min_quantity")),
            )
        )
    for row in _rows(data, "rejected"):
        title, reason = _text(row.get("title"), 140), _text(row.get("reason"), 160)
        if title and reason:
            out.rejected.append(
                Rejected(
                    title=title,
                    price=_int(row.get("price_inr")),
                    url=_url(row.get("url")),
                    reason=reason,
                )
            )
    for name, notes in (("demand", out.demand), ("materials", out.materials)):
        for row in _rows(data, name)[:2]:
            note, url = _text(row.get("note"), 220), _url(row.get("url"))
            if note and url:
                notes.append(Note(note=note, url=url))
    return out


# --- Checking it -------------------------------------------------------------


def _public(host: str) -> bool:
    """The address came from a model, so never let it point inside our network."""
    try:
        found = {str(a[4][0]).split("%")[0] for a in socket.getaddrinfo(host, None)}
    except (OSError, UnicodeError):
        return False
    return bool(found) and all(ipaddress.ip_address(a).is_global for a in found)


def check_link(url: str, price: int | None = None) -> str:
    """dead, or one of Piece.check. Only a page that is surely gone is dead."""
    try:
        with httpx.Client(timeout=7, headers={"user-agent": "Mozilla/5.0"}) as client:
            for _ in range(4):
                parts = urlsplit(url)
                if parts.scheme not in ("http", "https") or not _public(parts.hostname or ""):
                    return "dead"
                with client.stream("GET", url) as res:
                    if res.is_redirect:
                        url = urljoin(url, res.headers.get("location", ""))
                        continue
                    if res.status_code in (404, 410):
                        return "dead"
                    if res.status_code != 200:
                        return "unchecked"
                    page = b""
                    for chunk in res.iter_bytes():
                        page += chunk
                        if len(page) > 1_500_000:
                            break
                text = page.decode("utf-8", "ignore").replace(",", "")
                found = price and re.search(rf"(?<!\d){price}(?!\d)", text)
                return "price_seen" if found else "opened"
    except (httpx.HTTPError, httpx.InvalidURL, ValueError):
        pass
    return "unchecked"


def check_links(findings: Findings) -> Findings:
    """Drop listings and facts whose page does not exist."""
    notes = [*findings.demand, *findings.materials]
    with ThreadPoolExecutor(max_workers=8) as pool:
        checks = list(pool.map(lambda p: check_link(p.url, p.price), findings.pieces))
        note_checks = list(pool.map(lambda n: check_link(n.url), notes))
    dead = {n.url for n, check in zip(notes, note_checks, strict=True) if check == "dead"}
    kept = []
    for piece, check in zip(findings.pieces, checks, strict=True):
        if check == "dead":
            findings.rejected.append(
                Rejected(title=piece.title, price=piece.price, reason="The page does not open")
            )
        else:
            kept.append(piece.model_copy(update={"check": check}))
    findings.pieces = kept
    findings.demand = [n for n in findings.demand if n.url not in dead]
    findings.materials = [n for n in findings.materials if n.url not in dead]
    return findings


def drop_outliers(findings: Findings) -> Findings:
    """A price four times the middle one is another kind of thing, or a typo."""
    retail = [p.price for p in findings.pieces if p.kind == "retail"]
    if len(retail) < 4:
        return findings
    middle = statistics.median(retail)
    kept = []
    for piece in findings.pieces:
        if piece.kind == "retail" and not middle / 4 <= piece.price <= middle * 4:
            findings.rejected.append(
                Rejected(
                    title=piece.title,
                    price=piece.price,
                    url=piece.url,
                    reason="Price is too far from all the others",
                )
            )
        else:
            kept.append(piece)
    findings.pieces = kept
    return findings


def add_hindi(findings: Findings) -> Findings:
    """The agents write English. Hindi is stored with it; the web translates
    other languages itself. If no translator answers, the English stays."""
    from app.services.i18n.translate import translate_many

    notes = [*findings.demand, *findings.materials]
    lines = [r.reason for r in findings.rejected] + [n.note for n in notes]
    if lines:
        hindi = translate_many(lines, "hi")
        split = len(findings.rejected)
        for row, text in zip(findings.rejected, hindi[:split], strict=True):
            row.reason_hi = text
        for note, text in zip(notes, hindi[split:], strict=True):
            note.note_hi = text
    return findings


# --- Running it --------------------------------------------------------------


def sample_findings() -> Findings:
    """For local development without a key. Labelled, and refused in production."""
    prices = (1450, 1700, 1850, 1990, 2200, 2450, 2800)
    return Findings(
        pieces=[
            *(
                Piece(
                    title=f"[Sample] Similar piece {i}",
                    price=p,
                    url=f"https://shop{i % 5}.example.com/{i}",
                    shop=f"shop{i % 5}.example.com",
                    check="price_seen" if i % 3 else "unchecked",
                )
                for i, p in enumerate(prices, start=1)
            ),
            Piece(
                title="[Sample] Wholesale lot",
                price=1350,
                url="https://bulk.example.com/1",
                shop="bulk.example.com",
                kind="bulk",
                min_quantity=50,
            ),
        ],
        rejected=[
            Rejected(
                title="[Sample] Printed copy",
                price=399,
                url="https://shop9.example.com/9",
                reason="Machine printed, not made by hand",
            )
        ],
        demand=[
            Note(note="[Sample] Gift buying rises before Holi.", url="https://news.example.com/1")
        ],
        sample=True,
    )


def is_available() -> bool:
    return settings.demo_ai or lyzr.is_ready()


def research(query: dict[str, str]) -> Findings:
    """Ask the manager. If its answer is unusable, ask the retail scout alone."""
    message = {**query, "country": "India", "today": utcnow().date().isoformat()}
    try:
        found = read_findings(lyzr.chat("manager", message, MANAGER_TIMEOUT))
        if found.pieces:
            return found
        log.warning("price_manager_empty")
    except ProviderUnavailableError:
        pass  # already logged in lyzr.chat
    return read_findings(lyzr.chat("retail_scout", message, SCOUT_TIMEOUT))


def running(session: Session, kit: MarketingKit) -> Job | None:
    return session.exec(
        select(Job).where(
            Job.kind == JOB,
            Job.result_ref == str(kit.id),
            col(Job.status).in_((JobStatus.QUEUED, JobStatus.RUNNING)),
            col(Job.updated_at) > utcnow() - timedelta(minutes=5),
        )
    ).first()


def _runs_today(session: Session, owner_id: uuid.UUID | None = None) -> int:
    query = select(func.count()).where(
        Job.kind == JOB, col(Job.created_at) > utcnow() - timedelta(days=1)
    )
    if owner_id:
        query = query.where(Job.owner_id == owner_id)
    return session.exec(query).one()


def queue(session: Session, kit: MarketingKit, product: Product, owner_id: uuid.UUID) -> Job | None:
    """A market check ready for run_research_job, or None when there is nothing
    to do: no hours or cost yet, not set up, checked this week, or out of runs.
    The caller commits."""
    if product.hours_of_work is None or product.material_cost is None:
        return None
    if not is_available() or running(session, kit):
        return None
    if is_fresh(latest(session, key_for(describe(product)))):
        return None
    if (
        _runs_today(session) >= settings.LYZR_DAILY_RUNS
        or _runs_today(session, owner_id) >= RUNS_PER_PERSON
    ):
        log.info("price_research_limit_reached")
        return None
    job = jobs.create_job(session, JOB, owner_id, STEPS)
    job.result_ref = str(kit.id)
    session.add(job)
    return job


SORRY = "We could not check the market just now. Please try again later."


def run_research_job(job_id: uuid.UUID, query: dict[str, str]) -> None:
    """Entry point for BackgroundTasks. Owns its own database session."""
    with db.new_session() as session:
        job = session.get(Job, job_id)
        if job is None:
            return
        try:
            demo = not lyzr.is_ready()
            jobs.set_step(session, job, "scouts", jobs.RUNNING)
            findings = sample_findings() if demo else research(query)
            jobs.set_step(session, job, "scouts", jobs.DONE)

            jobs.set_step(session, job, "links", jobs.RUNNING)
            if not demo:
                findings = check_links(findings)
            jobs.set_step(session, job, "links", jobs.DONE)

            jobs.set_step(session, job, "weigh", jobs.RUNNING)
            findings = add_hindi(drop_outliers(findings))
            session.add(
                MarketResearch(
                    key=key_for(query), query=query, findings=findings.model_dump(mode="json")
                )
            )
            jobs.set_step(session, job, "weigh", jobs.DONE)
            jobs.finish(session, job, job.result_ref)
            log.info("price_research_done", pieces=len(findings.pieces))
        except AppError:
            session.rollback()
            jobs.fail(session, job, SORRY)
        except Exception:  # noqa: BLE001 - a job must always end in a state
            log.exception("price_research_crashed")
            session.rollback()
            jobs.fail(session, job, SORRY)


def start(job_id: uuid.UUID, query: dict[str, str]) -> None:
    """Run beside the work already going on, not after it."""
    threading.Thread(target=run_research_job, args=(job_id, query), daemon=True).start()
