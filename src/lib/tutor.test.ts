import { test } from "node:test";
import assert from "node:assert/strict";
import { isSafeQuestion, ruleBasedTutor, type TutorExperiment } from "./tutor";

const labels = Object.fromEntries("ABCDEFGHIJ".split("").map((l) => [l, l]));
const base = { labels, level: 1 as const };
// D를 늘렸을 때: A 감소, F 증가
const expD: TutorExperiment = { expNo: 1, target: "D", changePct: 50, responses: { A: "down", F: "up", G: "none" } };
const expA: TutorExperiment = { expNo: 2, target: "A", changePct: 50, responses: { D: "up", I: "down" } };

test("정답을 요구하면 정답 대신 발문을 돌려준다", () => {
  const out = ruleBasedTutor({ ...base, kind: "help", memo: "", message: "정답 알려줘", experiments: [] });
  assert.equal(out.type, "정답 요구");
  assert.match(out.question, /\?/);
});

test("한 방향 실험만으로 포식 관계를 주장하면 '역을 참으로 추론'", () => {
  const out = ruleBasedTutor({ ...base, kind: "feedback", memo: "D가 A를 먹는다.", experiments: [expD] });
  assert.equal(out.type, "역을 참으로 추론");
});

test("양방향 근거가 있으면 '논리적으로 적절한 명제'", () => {
  const out = ruleBasedTutor({ ...base, kind: "feedback", memo: "D가 A를 먹는다.", experiments: [expD, expA] });
  assert.equal(out.type, "논리적으로 적절한 명제");
});

test("메모의 관찰이 실험 기록과 다르면 '근거 불일치'", () => {
  const out = ruleBasedTutor({ ...base, kind: "feedback", memo: "D를 늘리면 A가 증가한다.", experiments: [expD] });
  assert.equal(out.type, "근거 불일치");
  assert.equal(out.mismatch, true);
});

test("실험하지 않은 생물에 대한 진술은 '근거 부족'", () => {
  const out = ruleBasedTutor({ ...base, kind: "feedback", memo: "B를 늘리면 G가 감소한다.", experiments: [expD] });
  assert.equal(out.type, "근거 부족");
});

test("힌트 단계가 올라가면 더 구체적인 발문을 준다", () => {
  const a = ruleBasedTutor({ ...base, kind: "feedback", memo: "D가 A를 먹는다.", experiments: [expD] });
  const c = ruleBasedTutor({ ...base, level: 3, kind: "feedback", memo: "D가 A를 먹는다.", experiments: [expD] });
  assert.equal(a.focus, c.focus);
  assert.notEqual(a.question, c.question);
});

test("isSafeQuestion은 실제 이름·정답 단정·평서문을 거부한다", () => {
  assert.equal(isSafeQuestion("금개구리를 늘려 볼까요?", ["금개구리"], labels), false);
  assert.equal(isSafeQuestion("D가 A를 먹는다. 맞죠?", [], labels), false);
  assert.equal(isSafeQuestion("정답은 D예요?", [], labels), false);
  assert.equal(isSafeQuestion("실험을 더 해 보세요.", [], labels), false);
  assert.equal(isSafeQuestion("D를 늘렸을 때 어떤 생물이 반응했나요?", ["금개구리"], labels), true);
});

test("회복 방법 질문에는 D 회복 탐구 발문을 하고, 이름 요구로 오인하지 않는다", () => {
  const out = ruleBasedTutor({
    kind: "help",
    memo: "",
    message: "D를 늘리려면 어떤 생물을 조절해야 해?",
    experiments: [{ expNo: 3, target: "A", changePct: 50, responses: { D: "up" } }],
    labels: { A: "A", D: "D" },
    level: 2,
    focusId: "D",
  });
  assert.equal(out.focus, "recovery");
  assert.match(out.question, /실험 3/);
  assert.match(out.question, /\?/);
});
