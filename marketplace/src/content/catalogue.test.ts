import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { DEMO_MAKERS, DEMO_MATERIAL_COST, DEMO_PIECES, WAGE_PER_HOUR } from "./catalogue.ts";

test("every demo piece has a maker, photos and a unique id", () => {
  assert.equal(new Set(DEMO_PIECES.map((p) => p.id)).size, DEMO_PIECES.length);
  for (const p of DEMO_PIECES) {
    assert.ok(p.maker, p.id);
    for (const src of [p.thumb, ...p.images]) assert.ok(existsSync(`public${src}`), `${p.id}: ${src}`);
  }
  for (const m of DEMO_MAKERS) assert.ok(DEMO_PIECES.some((p) => p.maker === m), m.slug);
});

test("no demo piece is priced below the maker's wage floor", () => {
  for (const p of DEMO_PIECES) {
    const floor = Math.round((DEMO_MATERIAL_COST.get(p.id)! + p.hours! * WAGE_PER_HOUR) * 1.12);
    assert.ok(p.price >= floor, `${p.id}: ${p.price} is below ${floor}`);
  }
});
