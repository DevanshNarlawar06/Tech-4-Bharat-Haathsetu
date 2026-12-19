"""Run the whole API on a laptop with nothing installed but Python and ffmpeg.

    python scripts/dev_local.py            # port 8000
    python scripts/dev_local.py --port 8100

- SQLite file at data/dev.db instead of Postgres (tables created on start).
- Passport keys generated once and kept in data/dev_keys.json.
- Media served from data/media.
- If GEMINI_API_KEY is not set (environment or api/.env), DEMO_AI turns on: AI steps return clearly
  labelled sample content so the web app can be exercised end to end.

Never use this for anything real. Production runs on Postgres via Alembic.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--web", default="http://localhost:3000")
    args = parser.parse_args()

    DATA.mkdir(exist_ok=True)
    keys_file = DATA / "dev_keys.json"
    if not keys_file.exists():
        # Not app.services.passport.generate_keypair: importing the app here
        # would read settings before the environment below is set.
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        from cryptography.hazmat.primitives.serialization import (
            Encoding,
            NoEncryption,
            PrivateFormat,
            PublicFormat,
        )

        key = Ed25519PrivateKey.generate()
        private = key.private_bytes(Encoding.Raw, PrivateFormat.Raw, NoEncryption()).hex()
        public = key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()
        keys_file.write_text(json.dumps({"private": private, "public": public}))
    keys = json.loads(keys_file.read_text())

    # Settings that live in api/.env win over the laptop defaults below:
    # a Supabase DATABASE_URL, its storage keys, real passport keys, AI and
    # Bhashini keys. Addresses are left alone so --port and --web still apply.
    from dotenv import dotenv_values

    for key, value in dotenv_values(ROOT / ".env").items():
        if value and key.startswith(
            ("DATABASE_URL", "PASSPORT_", "SUPABASE_", "BHASHINI_", "GEMINI_", "SARVAM_", "GROQ_", "LYZR_")
        ):
            os.environ.setdefault(key, value)

    os.environ.setdefault("ENVIRONMENT", "local")
    os.environ.setdefault("DATABASE_URL", f"sqlite:///{(DATA / 'dev.db').as_posix()}")
    os.environ.setdefault("PASSPORT_PRIVATE_KEY_HEX", keys["private"])
    os.environ.setdefault("PASSPORT_PUBLIC_KEY_HEX", keys["public"])
    os.environ.setdefault("PUBLIC_API_URL", f"http://localhost:{args.port}")
    os.environ.setdefault("PUBLIC_WEB_URL", args.web)
    config = dict(os.environ)
    if not (config.get("GEMINI_API_KEY") or config.get("GEMINI_LISTING_API_KEY")):
        os.environ.setdefault("DEMO_AI", "true")
    # Supabase storage stays off unless api/.env configures it, so files land in data/media.
    os.environ.setdefault("SUPABASE_URL", "")

    sys.path.insert(0, str(ROOT))
    from sqlmodel import SQLModel

    import app.models  # noqa: F401
    from app.db.session import engine

    SQLModel.metadata.create_all(engine)

    # A console officer for local testing only (sign in with code 123456).
    # Real officers are created with scripts/create_officer.py.
    from sqlmodel import Session, select

    from app.models.artisan import Role, User

    officer_phone = os.environ.get("DEV_OFFICER_PHONE", "+919999900000")
    with Session(engine) as s:
        if s.exec(select(User).where(User.phone == officer_phone)).first() is None:
            s.add(User(phone=officer_phone, name="Local officer", role=Role.OFFICER))
            s.commit()

    import re

    # Never print the database password, even to a local terminal.
    shown_db = re.sub(r"(//[^:/@]+:)[^@]+@", r"\1***@", os.environ["DATABASE_URL"])
    print(f"dev API on http://localhost:{args.port}  db={shown_db}")
    print(f"console officer: {officer_phone} (code 123456)")
    print(f"passport public key: {keys['public']}")
    if os.environ.get("DEMO_AI") == "true":
        print("DEMO_AI is on: AI steps return labelled sample content.")

    import uvicorn

    from app.main import app as api

    uvicorn.run(_allow_private_network(api), host="127.0.0.1", port=args.port, reload=False)


def _allow_private_network(inner):
    """Let the deployed site (https://haathsetu.vercel.app) call this API on localhost.

    Chrome asks a public page for permission before it reaches a local address,
    and sends a preflight with Access-Control-Request-Private-Network. The
    answer has to carry Access-Control-Allow-Private-Network: true or the call
    is dropped. Added here, not in app.main, so only the laptop server says yes.
    """

    async def wrapped(scope, receive, send):
        if scope["type"] != "http":
            await inner(scope, receive, send)
            return

        # Starlette's CORS layer refuses a preflight that asks for private
        # network access unless told otherwise. Take the question out and
        # answer it ourselves below.
        scope = {
            **scope,
            "headers": [
                (k, v) for k, v in scope["headers"] if k != b"access-control-request-private-network"
            ],
        }

        async def send_with_header(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.append((b"access-control-allow-private-network", b"true"))
                message = {**message, "headers": headers}
            await send(message)

        await inner(scope, receive, send_with_header)

    return wrapped


if __name__ == "__main__":
    main()
