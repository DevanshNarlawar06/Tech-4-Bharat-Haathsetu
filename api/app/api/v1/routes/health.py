from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import settings
from app.db.session import engine
from app.schemas.common import Health
from app.services.pricing.model import PriceBandModel

router = APIRouter(tags=["health"])


@router.get("/health", response_model=Health)
def health() -> Health:
    """Reports what is actually reachable, not just that the process is up."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        database = "ok"
    except Exception as exc:  # noqa: BLE001 - any driver error means unreachable
        # Name the host. Without it, a wrong DATABASE_URL and a network problem
        # look identical from the outside, and both just say "unreachable".
        from urllib.parse import urlsplit

        host = urlsplit(settings.DATABASE_URL).hostname or "unknown"
        database = f"unreachable ({host}): {type(exc).__name__}"

    import shutil

    if settings.demo_ai:
        ai_mode = "demo (sample content, no Gemini key)"
    elif settings.listing_api_key:
        ai_mode = "live"
    else:
        ai_mode = "no key"

    return Health(
        status="ok",
        environment=settings.ENVIRONMENT,
        database=database,
        listing_provider=settings.LISTING_PROVIDER,
        price_model="trained" if PriceBandModel().is_trained else "rules (no training needed)",
        ai_mode=ai_mode,
        ffmpeg="found" if shutil.which(settings.FFMPEG_BIN) else "missing",
        voice=_voice(),
    )


def _voice() -> str:
    """Who hears voice notes. Says which keys are set, never the keys."""
    if settings.demo_ai:
        return "demo"
    spare = {k for k in (settings.SARVAM_API_KEY, settings.SARVAM_API_KEY_FALLBACK) if k}
    ears = [f"sarvam ({len(spare)} key{'s' if len(spare) > 1 else ''})"] if spare else []
    keys = len({k for k in (settings.GROQ_API_KEY, settings.GROQ_API_KEY_FALLBACK) if k})
    if keys:
        ears.append(f"groq ({keys} key{'s' if keys > 1 else ''})")
    if not ears:
        return "gemini (no Sarvam or Groq key)"
    return ", then ".join([*ears, "gemini as fallback"])
