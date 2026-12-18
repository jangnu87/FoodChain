import { test } from "node:test";
import assert from "node:assert/strict";
import { impactAt } from "./recovery";

test("impactAt: 조작 대상·D를 빼고 생태계 흔들림과 큰 감소를 계산한다", () => {
  const base = { A: 100, B: 100, C: 100, D: 100 };
  const series = { A: [150, 150], B: [100, 80], C: [100, 104], D: [100, 120] };
  const r = impactAt(series, base, "A", "D", 1);
  assert.equal(Math.round(r.focusPct), 20);
  assert.equal(Math.round(r.avgShiftPct), 12);
  assert.deepEqual(r.bigDrops, ["B"]);
  assert.deepEqual(r.bigRises, []);
  assert.equal(impactAt(series, base, "A", "D", 9).focusPct, r.focusPct);
});
