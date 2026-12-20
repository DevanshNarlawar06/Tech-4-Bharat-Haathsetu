"""Application settings, read once from the environment."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# api/.env, found the same way whichever folder the server is started from.
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    PROJECT_NAME: str = "Haath-Katha API"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: Literal["local", "staging", "production"] = "local"
    LOG_LEVEL: str = "INFO"

    DATABASE_URL: str = "postgresql+psycopg://haatsetu:haatsetu@localhost:5432/haatsetu"

    # Firebase is the identity provider. Only the project id is needed: ID
    # tokens are verified against Google's public certificates, so there is no
    # service account key to store or leak.
    FIREBASE_PROJECT_ID: str = ""

    SECRET_KEY: str = "change_me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7

    # NoDecode matters. Without it pydantic-settings tries to JSON decode any
    # list field read from .env, so a plain comma separated value raises at
    # import time before the validator below ever runs.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(default_factory=list)

    LISTING_PROVIDER: Literal["gemini", "bhashini", "sarvam"] = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash"
    # Tried in order when GEMINI_MODEL is busy (503/429). See services/ai/gemini_call.py.
    # The lite models answer in seconds; 3.8-flash is last because it often hangs.
    GEMINI_FALLBACK_MODELS: str = (
        "gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash"
    )

    # Separate key for the voice to listing call, so it can sit on a project
    # with no billing and stay on the free tier.
    #
    # This is not belt and braces. Enabling billing moves a project to a paid
    # tier wholesale; there is no free allowance running alongside it. The image
    # model has no free tier at all, so the moment billing is switched on for
    # pictures, every description starts billing too. Two keys keeps the voice
    # path genuinely free.
    #
    # Falls back to GEMINI_API_KEY when unset, so nothing breaks if it is not
    # configured.
    GEMINI_LISTING_API_KEY: str = ""

    BHASHINI_USER_ID: str = ""
    BHASHINI_ULCA_API_KEY: str = ""
    BHASHINI_PIPELINE_ID: str = "64392f96daac500b55c543cd"

    # Sarvam hears every voice note first and reads eleven languages aloud. Paid
    # from credits; without a key, or when they run out, Groq and Gemini do it.
    SARVAM_API_KEY: str = ""
    SARVAM_API_KEY_FALLBACK: str = ""

    # Groq hears a voice note (Whisper) when Sarvam cannot, so audio rarely
    # spends the Gemini allowance. Two keys from two Groq accounts: when the first is rate
    # limited or refused, the second is tried, then Gemini as before.
    GROQ_API_KEY: str = ""
    GROQ_API_KEY_FALLBACK: str = ""
    GROQ_STT_MODELS: str = "whisper-large-v3,whisper-large-v3-turbo"
    # Small text step after the transcript (pull out profile fields).
    # Reads a screen aloud when the phone has no voice for the language.
    GEMINI_TTS_MODELS: str = "gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts"
    GROQ_TEXT_MODELS: str = "openai/gpt-oss-120b,openai/gpt-oss-20b"

    # Image studio. The primary path is generative: Gemini redraws the piece on
    # a clean background rather than subtracting the old one. rembg stays as the
    # offline fallback.
    #
    # Never leave REMBG_MODEL unset in code. rembg's default is BRIA RMBG, which
    # requires a paid commercial agreement. isnet-general-use is Apache 2.0.
    GEMINI_IMAGE_MODEL: str = "gemini-3-pro-image"
    IMAGE_ASPECT_RATIO: str = "1:1"
    REMBG_MODEL: str = "isnet-general-use"

    # Profile avatar drawn from her own photo at onboarding, on Cloudflare
    # Workers AI. The Free plan gives 10,000 neurons a day (about 90 avatars)
    # and stops there rather than billing. Blank means no avatar: her photo is
    # still saved.
    CLOUDFLARE_ACCOUNT_ID: str = ""
    CLOUDFLARE_API_TOKEN: str = ""
    AVATAR_MODEL: str = "@cf/black-forest-labs/flux-2-klein-4b"
    REPLICATE_API_TOKEN: str = ""

    # Supabase. Storage uses the service role key, which must never reach the
    # app: it bypasses row level security by design.
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""
    SUPABASE_BUCKET: str = "product-assets"

    # Lyzr runs the agents that research market prices (services/market_agents).
    # No key: no AI suggestion, and the price from her costs still works. The
    # daily cap is for all makers together, because every run spends credits.
    LYZR_API_KEY: str = ""
    LYZR_DAILY_RUNS: int = 25

    PRICE_MODEL_DIR: str = "data/models"
    FAIR_WAGE_PER_HOUR: int = 60

    PASSPORT_PRIVATE_KEY_HEX: str = ""
    PASSPORT_PUBLIC_KEY_HEX: str = ""

    # Haath-Katha. Where the public web app lives, so tracked links and QR
    # codes can point at the maker page and passport page.
    PUBLIC_WEB_URL: str = "http://localhost:3000"
    # This API's own public address, used for media URLs when Supabase is not
    # configured and files are served from MEDIA_DIR instead.
    PUBLIC_API_URL: str = "http://localhost:8000"
    MEDIA_DIR: str = "data/media"
    # Set by Render itself. With KEEP_AWAKE on, the server visits this address
    # every ten minutes so the free plan does not put it to sleep.
    RENDER_EXTERNAL_URL: str = ""
    KEEP_AWAKE: bool = True

    # Reel rendering. ffmpeg must be on PATH (it is in the Docker image). The
    # font must cover Devanagari or captions render as boxes.
    FFMPEG_BIN: str = "ffmpeg"
    REEL_FONT_PATH: str = "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf"
    REEL_MAX_SECONDS: int = 20

    # Local development without an AI key: kit, profile and reply calls return
    # clearly labelled sample content. Refused outside ENVIRONMENT=local, so a
    # sample can never be published under a real artisan's name.
    DEMO_AI: bool = False

    @property
    def demo_ai(self) -> bool:
        return self.DEMO_AI and self.ENVIRONMENT == "local"

    @property
    def listing_api_key(self) -> str:
        """Key for the voice to listing call. Free tier key when there is one."""
        return self.GEMINI_LISTING_API_KEY or self.GEMINI_API_KEY

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @property
    def is_local(self) -> bool:
        return self.ENVIRONMENT == "local"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
