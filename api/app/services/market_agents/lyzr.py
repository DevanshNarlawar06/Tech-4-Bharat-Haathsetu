"""Talking to Lyzr Agent Studio. https://docs.lyzr.ai/enterprise/api/agents/chat"""

from __future__ import annotations

import json
import re
import uuid
from pathlib import Path

import httpx

from app.core.config import settings
from app.core.errors import ProviderUnavailableError
from app.core.logging import get_logger
from app.services.market_agents.definitions import AGENTS, managed_agents

log = get_logger(__name__)

BASE_URL = "https://agent-prod.studio.lyzr.ai"
# Written by scripts/lyzr_setup.py. Ids are useless without the key, so the
# file is committed and Render needs only LYZR_API_KEY.
IDS_FILE = Path(__file__).with_name("agent_ids.json")


def agent_ids() -> dict[str, str]:
    try:
        return json.loads(IDS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def is_ready() -> bool:
    ids = agent_ids()
    return bool(settings.LYZR_API_KEY) and all(ids.get(k) for k in ("manager", *AGENTS))


def parse_json(text: str) -> dict:
    """The JSON object in a reply, with or without prose or a code fence round it."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("no JSON object in the reply")
    data = json.loads(text[start : end + 1])
    if not isinstance(data, dict):
        raise ValueError("reply is not an object")
    return data


def chat(agent: str, message: dict, timeout: float) -> dict:
    """One run of one agent. `message` must carry nothing about the maker."""
    ids = agent_ids()
    body = {
        "user_id": "haatsetu-api",
        "agent_id": ids[agent],
        # A new session each time: one piece's research must not colour another's.
        "session_id": uuid.uuid4().hex,
        "message": json.dumps(message, ensure_ascii=False),
    }
    if agent == "manager":
        body["managed_agents"] = managed_agents(ids)
    try:
        res = httpx.post(
            f"{BASE_URL}/v3/inference/chat/",
            headers={"x-api-key": settings.LYZR_API_KEY},
            json=body,
            timeout=timeout,
        )
        res.raise_for_status()
        reply = res.json().get("response")
        return reply if isinstance(reply, dict) else parse_json(str(reply or ""))
    except httpx.HTTPStatusError as exc:
        log.warning(
            "lyzr_refused",
            agent=agent,
            status=exc.response.status_code,
            body=re.sub(r"\s+", " ", exc.response.text)[:200],
        )
        raise ProviderUnavailableError(f"Lyzr answered {exc.response.status_code}") from exc
    except (httpx.HTTPError, ValueError, AttributeError) as exc:
        log.warning("lyzr_failed", agent=agent, error=str(exc)[:200])
        raise ProviderUnavailableError("Lyzr gave no usable answer") from exc
