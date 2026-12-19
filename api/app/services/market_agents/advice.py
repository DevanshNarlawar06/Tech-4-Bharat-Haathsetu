"""From checked evidence to one suggested price, and why.

Plain arithmetic, on purpose. Within the range similar pieces sell for, we pick
the price with the best (price - her cost and wage) x (chance it sells). The
chance is an estimate read off the spread of those prices, not off real sales,
which we do not have yet; so this is called the best balance, never "the
maximum profit".
"""

from __future__ import annotations

import math
import statistics
from typing import Literal

from pydantic import BaseModel, Field

MIN_PIECES = 3


class Piece(BaseModel):
    title: str
    price: int
    url: str
    shop: str = ""
    kind: Literal["retail", "bulk"] = "retail"
    min_quantity: int | None = None
    # price_seen: we opened the page and found this price on it
    # opened: the page opens, but the price is not in its text
    # unchecked: the shop would not let a program look
    check: Literal["price_seen", "opened", "unchecked"] = "unchecked"


class Rejected(BaseModel):
    title: str
    price: int | None = None
    url: str | None = None
    reason: str
    reason_hi: str = ""


class Note(BaseModel):
    note: str
    note_hi: str = ""
    url: str


class Findings(BaseModel):
    pieces: list[Piece] = Field(default_factory=list)
    rejected: list[Rejected] = Field(default_factory=list)
    demand: list[Note] = Field(default_factory=list)
    materials: list[Note] = Field(default_factory=list)
    sample: bool = False


class Line(BaseModel):
    hi: str
    en: str


class Advice(BaseModel):
    # suggested: here is a price. below_floor: the market pays less than her
    # wage. thin: too few similar pieces to say anything.
    outcome: Literal["suggested", "below_floor", "thin"]
    price: int | None = None
    low: int | None = None
    high: int | None = None
    floor: int
    above_floor: int | None = None
    bulk_low: int | None = None
    bulk_high: int | None = None
    confidence: Literal["low", "medium", "high"] = "low"
    count: int = 0
    reasons: list[Line] = Field(default_factory=list)


def inr(n: int) -> str:
    """1234567 -> ₹12,34,567"""
    s = str(n)
    head, tail = s[:-3], s[-3:]
    groups: list[str] = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return "₹" + ",".join([*groups, tail])


def _sell_chance(price: float, mu: float, sigma: float) -> float:
    """Share of similar pieces priced above this one, smoothed (log-normal)."""
    return 0.5 * math.erfc((math.log(price) - mu) / (sigma * math.sqrt(2)))


def best_price(floor: int, low: int, high: int, prices: list[int]) -> int:
    logs = [math.log(p) for p in prices]
    mu, sigma = statistics.median(logs), max(0.2, statistics.stdev(logs))
    start = max(floor, low)
    # Tens inside the range, plus both ends so a narrow range still has a choice.
    options = {start, high, *range(-(-start // 10) * 10, high + 1, 10)}
    return max(sorted(options), key=lambda p: (p - floor) * _sell_chance(p, mu, sigma))


def _range(prices: list[int]) -> tuple[int, int]:
    """Where most of them sit: the middle 80 percent."""
    tenths = statistics.quantiles(prices, n=10, method="inclusive")
    return round(tenths[0]), round(tenths[8])


def _confidence(pieces: list[Piece], low: int, high: int) -> Literal["low", "medium", "high"]:
    checked = sum(p.check != "unchecked" for p in pieces)
    shops = len({p.shop.lower() for p in pieces})
    if checked >= 6 and shops >= 4 and high <= 2.5 * low:
        return "high"
    if checked >= 3 and shops >= 3 and len(pieces) >= 5:
        return "medium"
    return "low"


def advise(floor: int, findings: Findings) -> Advice:
    retail = [p for p in findings.pieces if p.kind == "retail"]
    bulk = [p.price for p in findings.pieces if p.kind == "bulk"]
    out = Advice(
        outcome="thin",
        floor=floor,
        count=len(retail),
        bulk_low=min(bulk, default=None),
        bulk_high=max(bulk, default=None),
    )
    cost = Line(
        hi=f"आपका सामान, मज़दूरी और घिसाई मिलाकर {inr(floor)} होता है। दाम इससे नीचे कभी नहीं जाएगा।",
        en=f"Your materials, wage and wear come to {inr(floor)}. The price never goes below this.",
    )
    if len(retail) < MIN_PIECES:
        out.reasons = [
            Line(
                hi="बाज़ार में आपकी जैसी चीज़ें बहुत कम मिलीं, इसलिए हम दाम का सुझाव नहीं दे रहे।",
                en="We found too few pieces like yours, so we are not suggesting a price.",
            ),
            cost,
        ]
        return out

    prices = [p.price for p in retail]
    low, high = _range(prices)
    out.low, out.high = low, high
    out.confidence = _confidence(retail, low, high)
    found = Line(
        hi=f"ऐसी {len(retail)} चीज़ें मिलीं। ज़्यादातर का दाम {inr(low)} से {inr(high)} के बीच है।",
        en=f"We found {len(retail)} similar pieces. "
        f"Most are priced from {inr(low)} to {inr(high)}.",
    )
    if floor >= high:
        out.outcome = "below_floor"
        out.reasons = [
            found,
            cost,
            Line(
                hi="बाज़ार का दाम आपकी मेहनत से कम है। सस्ता मत बेचिए। ऐसे ग्राहक ढूँढिए जो हाथ के "
                "काम की क़द्र करें, या घंटे और सामान की लागत फिर से देखिए।",
                en="The market pays less than your work is worth. Do not sell it cheaper. Look for "
                "buyers who value handwork, or check the hours and material cost again.",
            ),
        ]
        return out

    price = best_price(floor, low, high, prices)
    out.outcome, out.price, out.above_floor = "suggested", price, price - floor
    out.reasons = [
        found,
        cost,
        Line(
            hi=f"{inr(price)} पर बेचने से इस लागत के ऊपर {inr(price - floor)} और बचते हैं।",
            en=f"At {inr(price)} you keep {inr(price - floor)} on top of that.",
        ),
        Line(
            hi="दाम ज़्यादा रखें तो हर चीज़ पर कमाई बढ़ती है, पर ख़रीदने वाले घटते हैं। हमारे अंदाज़ से "
            "यह दाम दोनों के बीच सही बैठता है।",
            en="A higher price earns more on each piece, but fewer people buy. "
            "By our estimate this price is the best balance of the two.",
        ),
    ]
    return out
