"""Create or update the market research agents in Lyzr Agent Studio.

    python scripts/lyzr_setup.py              # needs LYZR_API_KEY in api/.env
    python scripts/lyzr_setup.py --dry-run    # print what would be sent
    python scripts/lyzr_setup.py --try        # then run one real research (uses credits)

Safe to run again: agents that exist are updated. Their ids go to
app/services/market_agents/agent_ids.json, which is committed.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.services.market_agents import lyzr  # noqa: E402
from app.services.market_agents.definitions import (  # noqa: E402
    AGENTS,
    MANAGER,
    managed_agents,
    payload,
)


def save(key: str, body: dict, ids: dict[str, str], dry: bool) -> None:
    known = ids.get(key)
    if dry:
        print(f"{'PUT' if known else 'POST'} {key}\n{json.dumps(body, indent=2)}\n")
        ids[key] = known or f"dry-{key}"
        return
    res = httpx.request(
        "PUT" if known else "POST",
        f"{lyzr.BASE_URL}/v3/agents/{known or ''}",
        json=body,
        headers={"x-api-key": settings.LYZR_API_KEY},
        timeout=60,
    )
    if res.is_error:
        sys.exit(f"{key}: Lyzr answered {res.status_code}: {res.text[:400]}")
    if not known:
        ids[key] = res.json()["agent_id"]
        # After each one, so a failure half way does not make duplicates.
        lyzr.IDS_FILE.write_text(json.dumps(ids, indent=2) + "\n", encoding="utf-8")
    print(f"{key}: {'updated' if known else 'created'} {ids[key]}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--try", dest="run", action="store_true")
    args = parser.parse_args()
    if not args.dry_run and not settings.LYZR_API_KEY:
        sys.exit("Put LYZR_API_KEY in api/.env first (studio.lyzr.ai > Account > API Keys).")

    ids = lyzr.agent_ids()
    for key, definition in AGENTS.items():
        save(key, payload(definition), ids, args.dry_run)
    save("manager", payload(MANAGER, managed_agents(ids)), ids, args.dry_run)

    if args.run and not args.dry_run:
        from app.services.market_agents import research
        from app.services.market_agents.advice import advise

        query = {
            "product_type": "dupatta",
            "technique": "madhubani",
            "material": "cotton",
            "category": "textiles",
        }
        print("\nResearching a cotton madhubani dupatta. This can take a few minutes.")
        found = research.drop_outliers(research.check_links(research.research(query)))
        print(found.model_dump_json(indent=2))
        print(advise(1150, found).model_dump_json(indent=2))


if __name__ == "__main__":
    main()
