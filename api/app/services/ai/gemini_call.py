"""One Gemini text/audio call that survives a busy model.

Free-tier models return 503 "high demand" or 429 often enough to break a live
demo. Each busy model gets one short retry, then the next model in
GEMINI_FALLBACK_MODELS is tried; a retired model (404) is skipped at once. Any other
error is raised.
"""

from __future__ import annotations

import time

from app.core.config import settings
from app.core.logging import get_logger

log = get_logger(__name__)

BUSY = ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "overloaded", "high demand", "504", "DEADLINE_EXCEEDED")
# Used up, or hung until the timeout: the same model again costs her another
# minute and gives the same answer. Go to the next one.
NO_RETRY = ("exceeded your current quota", "504", "DEADLINE_EXCEEDED")
# A retired or unknown model: no point retrying it, go straight to the next one.
GONE = ("404", "NOT_FOUND", "no longer available")


def _busy(exc: Exception) -> bool:
    text = str(exc)
    return any(marker in text for marker in BUSY)


def _call(client, model: str, kwargs: dict):
    try:
        return client.models.generate_content(model=model, **kwargs)
    except Exception as exc:  # noqa: BLE001 - upstream raises many types
        config = kwargs.get("config")
        if "INVALID_ARGUMENT" not in str(exc) or getattr(config, "thinking_config", None) is None:
            raise
        # Newer models refuse `thinking_budget=0` with a 400. Without this the
        # fallback model answers nothing just when the first one has run out.
        log.info("gemini_without_thinking_config", model=model)
        plain = config.model_copy(update={"thinking_config": None})
        return client.models.generate_content(model=model, **{**kwargs, "config": plain})


def models_to_try() -> list[str]:
    extra = [m.strip() for m in settings.GEMINI_FALLBACK_MODELS.split(",") if m.strip()]
    return list(dict.fromkeys([settings.GEMINI_MODEL, *extra]))


def generate(client, models: list[str] | None = None, deadline_s: float | None = None, **kwargs):
    """client.models.generate_content(model=..., **kwargs), with fallbacks.

    `models` puts some models ahead of the usual list, for a caller that wants
    a lighter one first (translation does). `deadline_s` caps the whole walk
    down the list: when every model is busy, someone waiting on a phone should
    get the fallback answer, not a spinner for minutes.
    """
    last: Exception | None = None
    start = time.monotonic()
    for model in list(dict.fromkeys([*(models or []), *models_to_try()])):
        for attempt in range(2):
            if deadline_s is not None and time.monotonic() - start > deadline_s:
                raise last or TimeoutError("Gemini deadline passed")
            try:
                return _call(client, model, kwargs)
            except Exception as exc:  # noqa: BLE001 - upstream raises many types
                if any(marker in str(exc) for marker in GONE):
                    last = exc
                    log.warning("gemini_model_unavailable", model=model, error=str(exc)[:160])
                    break
                if not _busy(exc):
                    raise
                last = exc
                log.warning("gemini_busy", model=model, attempt=attempt + 1, error=str(exc)[:160])
                if any(marker in str(exc) for marker in NO_RETRY):
                    break
                if attempt == 0:
                    time.sleep(1.5)
    assert last is not None
    raise last
