import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENARIOS } from "./scenarios";
import { check, groupState, requireGroup, saveRecoveryLog, simulate } from "./service";
import { store } from "./store";

test("D 회복 탐구 기록: 먹이 그물을 맞힌 뒤에만 저장되고, 실험 결과를 서버에서 계산해 저장하고 모둠 상태에 복원한다", async () => {
  const s = SCENARIOS.main;
  const focusId = s.focus!.id;
  const group = await store().joinGroup("9-9", 1, "홍길동");
  const target = s.organisms.find((o) => o.id !== focusId)!.id;
  const e = await simulate(group, s, target, s.allowedChanges[0]);

  await assert.rejects(saveRecoveryLog(group, s, "먹이 그물을 풀기 전의 가설", e.expNo, "support"), /먹이 그물을 완성한 뒤/);
  await check(group, s, s.relations);
  const solved = await requireGroup(group.id);

  const log = await saveRecoveryLog(solved, s, "이 생물을 바꾸면 D가 늘 것이다", e.expNo, "support", "홍길동");
  assert.equal(log.target, target);
  assert.equal(log.verdictText, "가설이 맞았다");
  assert.equal(log.focusBefore, e.before[focusId]);
  assert.equal(log.focusAfter, e.series![focusId][log.periods]);

  const st = (await groupState(group)).scenarios.main as { recoveryLogs: unknown[]; discussions: string[] };
  assert.equal(st.recoveryLogs.length, 1);
  assert.deepEqual(st.discussions, []);
});

test("D 회복 탐구 기록: 3계층·빈 가설·없는 실험은 거부한다", async () => {
  const group = await store().joinGroup("9-9", 2, "");
  await assert.rejects(saveRecoveryLog(group, SCENARIOS.main3, "가설입니다 가설", 1, "support"));
  await assert.rejects(saveRecoveryLog(group, SCENARIOS.main, "짧", 1, "support"));
  await assert.rejects(saveRecoveryLog(group, SCENARIOS.main, "실험이 없는 가설", 99, "support"));
});
