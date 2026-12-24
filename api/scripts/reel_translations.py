"""Write web/src/i18n/shipped/<language>.json: the reel screen's and Setu's lines, already
translated, so filming and help never wait on (or lose) the live translation service.

Run from api/ after changing a line on the reel screen, in reel-guide.ts, in SETU or in
services/reels/templates.py:

    python scripts/reel_translations.py            # only what is missing
    python scripts/reel_translations.py mr ta      # only these languages
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "api"))

from app.services.i18n import translate  # noqa: E402
from app.services.i18n.languages import LANGUAGES  # noqa: E402
from app.services.reels.templates import TEMPLATES  # noqa: E402

WEB = ROOT / "web" / "src"
OUT = WEB / "i18n" / "shipped"
SCREEN = WEB / "app" / "(katha)" / "studio" / "kit" / "[id]" / "reel" / "page.tsx"
GUIDE = WEB / "components" / "katha" / "film-guide.tsx"
# Setu has to be able to help even when translation is down.
SETU = [WEB / "components" / "katha" / "setu-guide.tsx", WEB / "lib" / "katha" / "help-topics.ts"]
# Shared pieces that this screen shows.
SHARED = [
    "Listen",
    "Stop",
    "Try again",
    "Clips received",
    "Cutting the reel",
    "Adding the sound",
    "Finishing the reel",
    "Can't read this aloud right now. Try again in a minute.",
]
DEVANAGARI = r"[\u0900-\u097f]"


def lines() -> list[str]:
    out = list(SHARED)
    for spec in TEMPLATES.values():
        out += [spec["title_en"], *(s.prompt_en for s in spec["shots"])]
    for path in (SCREEN, GUIDE, WEB / "lib" / "katha" / "reel-guide.ts", *SETU):
        code = path.read_text(encoding="utf-8")
        out += re.findall(r'\ben(?:=|: )"([^"]+)"', code)
        out += re.findall(rf'"[^"]*{DEVANAGARI}[^"]* · ([^"]+)"', code)
        out += re.findall(rf'\bone\("[^"]*{DEVANAGARI}[^"]*", "([^"]+)"\)', code)
        out += re.findall(rf'"([A-Z][^"]+)": "{DEVANAGARI}', code)
    return list(dict.fromkeys(out))


def main() -> None:
    want = lines()
    only = sys.argv[1:]
    OUT.mkdir(parents=True, exist_ok=True)
    for lang in LANGUAGES:
        if lang.code in ("en", "hi") or (only and lang.code not in only):
            continue
        path = OUT / f"{lang.code}.json"
        old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        missing = [t for t in want if t not in old]
        new = dict(zip(missing, translate.translate_many(missing, lang.code), strict=True))
        kept = {k: v for k, v in {**old, **new}.items() if k in want and v != k}
        table = {k: kept[k] for k in want if k in kept}
        path.write_text(
            json.dumps(table, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
        )
        print(lang.code, f"{len(table)}/{len(want)}", flush=True)
        if missing:
            time.sleep(5)  # the free allowance is counted per minute


if __name__ == "__main__":
    main()
