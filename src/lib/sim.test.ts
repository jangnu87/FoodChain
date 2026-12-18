import { test } from "node:test";
import assert from "node:assert/strict";
import { MAIN3_SCENARIO, MAIN_SCENARIO, PRACTICE_SCENARIO, publicScenario } from "./scenarios";
import { MAX_PERIODS, checkAnswer, runDiscrimination, runLongTerm, sanitizeRelations, verifyScenario } from "./sim";

test("판별 규칙이 모든 허용 조작 범위에서 성립한다", () => {
  assert.deepEqual(verifyScenario(MAIN_SCENARIO), []);
  assert.deepEqual(verifyScenario(PRACTICE_SCENARIO), []);
  assert.deepEqual(verifyScenario(MAIN3_SCENARIO), []);
});

test("D(금개구리)를 늘리면 먹이는 감소, 포식자는 증가, 무관한 생물은 변화 없음", () => {
  const r = runDiscrimination(MAIN_SCENARIO, "D", 50);
  const N = Object.fromEntries(MAIN_SCENARIO.organisms.map((o) => [o.id, o.N]));
  assert.ok(r.after.A < N.A && r.after.I < N.I);
  assert.ok(r.after.F > N.F);
  assert.equal(r.after.G, N.G);
});

test("시기별 결과: 1시기는 직접 반응과 같고, 2시기부터 간접 효과가 나타나며 값이 유한하다", () => {
  for (const s of [MAIN_SCENARIO, MAIN3_SCENARIO, PRACTICE_SCENARIO]) {
    for (const o of s.organisms) {
      for (const pct of s.allowedChanges) {
        const r = runDiscrimination(s, o.id, pct);
        for (const id of Object.keys(r.series)) {
          assert.equal(r.series[id].length, MAX_PERIODS + 1);
          assert.equal(r.series[id][0], r.manipulated[id]);
          assert.equal(r.series[id][1], r.after[id]);
          for (const v of r.series[id]) assert.ok(Number.isFinite(v) && v > 0, `${s.id} ${o.id}${pct} ${id}: ${v}`);
        }
      }
    }
  }
  // 3계층: D(금개구리)를 줄이면 한 시기 뒤에는 먹이(A, C)만 변하고, 두 시기 뒤에는 생산자(E)도 간접적으로 감소한다.
  const r = runDiscrimination(MAIN3_SCENARIO, "D", -50);
  assert.equal(r.series.E[1], 2000);
  assert.ok(r.series.E[2] < 2000);
});

test("정답 관계를 그대로 제출하면 정답", () => {
  const res = checkAnswer(MAIN_SCENARIO, MAIN_SCENARIO.relations);
  assert.equal(res.isCorrect, true);
  assert.equal(res.wrongCount, 0);
  assert.equal(res.missingCount, 0);
});

test("방향이 뒤바뀐 관계와 빠진 관계를 센다", () => {
  const rels = sanitizeRelations(MAIN_SCENARIO, [
    { type: "eats", predator: "D", prey: "F" },
    { type: "eats", predator: "D", prey: "A" },
  ]);
  const res = checkAnswer(MAIN_SCENARIO, rels);
  assert.equal(res.isCorrect, false);
  assert.equal(res.correctCount, 1);
  assert.equal(res.wrongCount, 1);
  assert.equal(res.missingCount, MAIN_SCENARIO.relations.length - 1);
});

test("같은 쌍에 관계를 중첩하면 오답 처리", () => {
  const rels = sanitizeRelations(MAIN_SCENARIO, [
    ...MAIN_SCENARIO.relations,
    { type: "competes", a: "F", b: "D" },
  ]);
  const res = checkAnswer(MAIN_SCENARIO, rels);
  assert.equal(res.isCorrect, false);
  assert.equal(res.wrongCount, 2);
});

test("sanitizeRelations는 잘못된 입력과 중복을 걸러낸다", () => {
  const rels = sanitizeRelations(MAIN_SCENARIO, [
    { type: "eats", predator: "Z", prey: "A" },
    { type: "eats", predator: "A", prey: "A" },
    { type: "competes", a: "A", b: "I" },
    { type: "competes", a: "I", b: "A" },
    "junk",
  ]);
  assert.equal(rels.length, 1);
});

test("장기 실행 결과는 유한하고 음수가 아니며 조작 생물은 고정된다", () => {
  for (const pct of [-50, -100]) {
    const r = runLongTerm(MAIN_SCENARIO, "D", pct, 60);
    for (const [id, s] of Object.entries(r.series)) {
      for (const v of s) assert.ok(Number.isFinite(v) && v >= 0, `${id}: ${v}`);
    }
    const d = r.series.D;
    assert.ok(d.every((v) => v === d[0]));
  }
});

test("공개 시나리오에는 실제 이름과 관계가 없다", () => {
  for (const s of [MAIN_SCENARIO, MAIN3_SCENARIO]) {
    const json = JSON.stringify(publicScenario(s));
    for (const o of s.organisms) assert.ok(!json.includes(o.name), o.name);
    assert.ok(!json.includes("predator"));
  }
});

test("직접 입력한 조작 폭: 범위 안의 정수만 허용한다", () => {
  const r = runDiscrimination(MAIN_SCENARIO, "D", 37);
  assert.equal(r.manipulated.D, Math.round(60 * 1.37));
  for (const bad of [0, 5, -9, 201, -91, 12.5]) assert.throws(() => runDiscrimination(MAIN_SCENARIO, "D", bad), String(bad));
});
