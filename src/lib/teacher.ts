// 교사용 대시보드 로직 (서버 전용).
import { timingSafeEqual } from "node:crypto";
import { SCENARIOS, revealData } from "./scenarios";
import { allAllowedChanges } from "./changes";
import { verifyScenario } from "./sim";
import { ApiError, aiView, isRecoveryReport, longRunLabel, memoView, recoveryLogView } from "./service";
import { direction } from "./sim";
import { normalizeClassCode, store, storageMode } from "./store";
import { llmConfigured } from "./llm";

export function checkTeacherPassword(input: unknown) {
  const expected = process.env.TEACHER_PASSWORD || (process.env.NODE_ENV === "production" ? "" : "teacher");
  if (!expected) throw new ApiError(503, "TEACHER_PASSWORD 환경 변수가 설정되지 않았습니다. 배포 환경 변수를 확인해 주세요.");
  const a = Buffer.from(typeof input === "string" ? input : "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ApiError(401, "교사 비밀번호가 올바르지 않습니다.");
}

export async function overview(classCodeRaw: unknown) {
  const classCode = normalizeClassCode(classCodeRaw);
  const cls = await store().getClass(classCode);
  const groups = await store().listGroups(classCode);
  const c = { class_code: classCode };
  const [exps, memos, ais, subs, runs, reports] = await Promise.all([
    store().list("experiments", c),
    store().list("memos", c),
    store().list("ai_interactions", c),
    store().list("submissions", c),
    store().list("long_runs", c),
    store().list("reports", c),
  ]);

  const rows = groups.map((g) => {
    const per: Record<string, unknown> = {};
    for (const sid of Object.keys(SCENARIOS)) {
      const by = <T extends { group_id: string; scenario_id: string }>(arr: T[]) =>
        arr.filter((r) => r.group_id === g.id && r.scenario_id === sid);
      const e = by(exps);
      const m = by(memos);
      const a = by(ais);
      const s = by(subs);
      const wrongSubs = s.filter((x) => !x.is_correct).length;
      const last3 = a.slice(-3);
      const stuck: string[] = [];
      if (last3.length === 3 && last3.every((x) => x.hint_level >= cls.hint_cap)) stuck.push("최근 AI 도움 3회가 모두 최대 힌트 단계");
      if (!g.solved[sid] && wrongSubs >= 3) stuck.push(`오답 제출 ${wrongSubs}회`);
      if (e.length >= 8 && m.length === 0) stuck.push("실험 8회 이상, 메모 없음");
      if (a.filter((x) => x.mismatch).length >= 3) stuck.push("메모-실험 불일치 3회 이상");
      per[sid] = {
        experimentCount: e.length,
        testedTargets: [...new Set(e.map((x) => x.target))],
        experiments: e.map((x) => ({
          expNo: x.exp_no,
          target: x.target,
          changePct: x.change_pct,
          up: Object.keys(x.after).filter((id) => id !== x.target && direction(x.before[id], x.after[id]) === "up"),
          down: Object.keys(x.after).filter((id) => id !== x.target && direction(x.before[id], x.after[id]) === "down"),
          createdAt: x.created_at,
        })),
        memoVersions: m.length,
        latestMemo: m.length ? memoView(m[m.length - 1]) : null,
        aiCount: a.length,
        hintLevel: g.hint_level[sid] ?? 1,
        recentAi: a.slice(-5).map(aiView),
        aiLog: a.map(aiView),
        submissionCount: s.length,
        wrongSubmissions: wrongSubs,
        lastSubmission: s.length
          ? { correct: s[s.length - 1].correct_count, wrong: s[s.length - 1].wrong_count, missing: s[s.length - 1].missing_count }
          : null,
        solved: Boolean(g.solved[sid]),
        longRuns: by(runs).map((r) => ({ option: longRunLabel(SCENARIOS[sid], r.option_key), prediction: r.prediction, createdAt: r.created_at })),
        helpCount: a.filter((x) => x.kind === "help").length,
        mismatchCount: a.filter((x) => x.mismatch).length,
        discussion: (() => {
          if (!SCENARIOS[sid].conservation) return null;
          const d = by(reports)
            .filter((r) => typeof (r.summary as { discussion?: unknown } | null)?.discussion === "string")
            .pop();
          return d
            ? { text: (d.summary as { discussion: string }).discussion, studentName: d.student_name ?? "", updatedAt: d.created_at }
            : null;
        })(),
        recoveryLogs: SCENARIOS[sid].conservation ? by(reports).filter(isRecoveryReport).map(recoveryLogView) : [],
        reports: by(reports)
          .filter((r) => r.reflection && !isRecoveryReport(r))
          .map((r) => ({ reflection: r.reflection, studentName: r.student_name ?? "", createdAt: r.created_at })),
        stuck,
      };
    }
    return { id: g.id, groupNo: g.group_no, members: g.members ?? [], updatedAt: g.updated_at, scenarios: per };
  });

  return {
    classCode,
    hintCap: cls.hint_cap,
    revealed: Boolean(cls.revealed),
    storage: storageMode(),
    aiMode: llmConfigured() ? "llm" : "rule",
    groups: rows,
    verification: Object.values(SCENARIOS).map((s) => ({
      scenarioId: s.id,
      title: s.title,
      checked: s.organisms.length * allAllowedChanges(s).length,
      issues: verifyScenario(s),
    })),
    answerKeys: Object.values(SCENARIOS).map((s) => ({
      scenarioId: s.id,
      title: s.title,
      conservation: Boolean(s.conservation && s.focus),
      ...revealData(s),
    })),
  };
}

export async function setHintCap(classCodeRaw: unknown, cap: unknown) {
  const n = Number(cap);
  if (![1, 2, 3].includes(n)) throw new ApiError(400, "힌트 상한은 1~3 중 하나여야 합니다.");
  await store().setHintCap(normalizeClassCode(classCodeRaw), n);
}

export async function resetClass(classCodeRaw: unknown) {
  await store().deleteClass(normalizeClassCode(classCodeRaw));
}

export async function setRevealed(classCodeRaw: unknown, revealed: unknown) {
  await store().setRevealed(normalizeClassCode(classCodeRaw), revealed === true);
}
