"""The AI price suggestion for one piece.

GET  reads it. POST asks the agents to check the market, unless somebody's
piece of the same kind was checked this week. Neither changes her price: only
PATCH /kits/{id}, which she taps herself, does that.
"""

import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Query
from sqlmodel import Session, col, func, select

from app.api.deps import CurrentUser, SessionDep
from app.api.v1.routes.kits import owned_kit
from app.core.config import settings
from app.core.errors import AppError, ProviderUnavailableError
from app.models.base import utcnow
from app.models.marketing import Job, JobStatus, MarketingKit
from app.models.product import Product
from app.schemas.marketing import PriceAdviceOut
from app.services.market_agents import research
from app.services.market_agents.advice import Findings, advise
from app.services.marketing import jobs
from app.services.marketing.acting import resolve_artisan
from app.services.marketing.views import job_out

router = APIRouter(prefix="/kits", tags=["price advice"])

# One person cannot use up everybody's credits.
RUNS_PER_PERSON = 6


def _runs_today(session: Session, owner_id: uuid.UUID | None = None) -> int:
    query = select(func.count()).where(
        Job.kind == research.JOB, col(Job.created_at) > utcnow() - timedelta(days=1)
    )
    if owner_id:
        query = query.where(Job.owner_id == owner_id)
    return session.exec(query).one()


def _running(session: Session, kit: MarketingKit) -> Job | None:
    return session.exec(
        select(Job).where(
            Job.kind == research.JOB,
            Job.result_ref == str(kit.id),
            col(Job.status).in_((JobStatus.QUEUED, JobStatus.RUNNING)),
            col(Job.updated_at) > utcnow() - timedelta(minutes=5),
        )
    ).first()


def _view(session: Session, kit: MarketingKit, product: Product | None) -> PriceAdviceOut:
    running = _running(session, kit)
    out = PriceAdviceOut(
        available=research.is_available(), job=job_out(running) if running else None
    )
    if product is None or product.price_floor is None:
        return out
    row = research.latest(session, research.key_for(research.describe(product)))
    if row is None:
        return out
    findings = Findings.model_validate(row.findings)
    # Worked out on every read, so a change to her hours or costs shows at once.
    out.advice = advise(product.price_floor, findings)
    out.findings = findings
    out.compared_with = research.label(row.query)
    out.checked_at = research.as_utc(row.created_at)
    out.fresh = research.is_fresh(row)
    return out


@router.get("/{kit_id}/price-advice", response_model=PriceAdviceOut)
def get_price_advice(
    kit_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    artisan_id: Annotated[uuid.UUID | None, Query()] = None,
) -> PriceAdviceOut:
    artisan = resolve_artisan(session, user, artisan_id)
    kit = owned_kit(session, kit_id, artisan.id)
    return _view(session, kit, session.get(Product, kit.product_id) if kit.product_id else None)


@router.post("/{kit_id}/price-advice", response_model=PriceAdviceOut)
def ask_price_advice(
    kit_id: uuid.UUID,
    user: CurrentUser,
    session: SessionDep,
    background: BackgroundTasks,
    artisan_id: Annotated[uuid.UUID | None, Query()] = None,
) -> PriceAdviceOut:
    """Start a market check. Poll the job, then GET the advice."""
    artisan = resolve_artisan(session, user, artisan_id)
    kit = owned_kit(session, kit_id, artisan.id)
    product = session.get(Product, kit.product_id) if kit.product_id else None
    if product is None or product.price_floor is None:
        raise AppError("Add the hours and material cost first").as_http()

    view = _view(session, kit, product)
    if view.fresh or view.job:
        return view
    if not view.available:
        raise ProviderUnavailableError("The market check is not set up yet").as_http()
    if (
        _runs_today(session) >= settings.LYZR_DAILY_RUNS
        or _runs_today(session, user.id) >= RUNS_PER_PERSON
    ):
        raise ProviderUnavailableError("No more market checks today. Try again tomorrow.").as_http()

    job = jobs.create_job(session, research.JOB, user.id, research.STEPS)
    job.result_ref = str(kit.id)
    session.add(job)
    session.commit()
    background.add_task(research.run_research_job, job.id, research.describe(product))
    view.job = job_out(job)
    return view
