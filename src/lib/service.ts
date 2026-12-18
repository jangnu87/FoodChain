// 서버 전용 비즈니스 로직. API 라우트는 이 모듈을 얇게 감싼다.
import { SCENARIOS, getScenario, publicScenario, revealData, type Scenario } from "./scenarios";
import {
  checkAnswer,
  direction,
  runDiscrimination,
  runLongTerm,
  sanitizeRelations,
  type Direction,
} from "./sim";
import { normalizeStudentName, store, type AiRow, type ExperimentRow, type GroupRow, type MemoRow, type ReportRow } from "./store";
import { impactAt } from "./recovery";
import { DIAGNOSIS_TYPES, isSafeQuestion, ruleBasedTutor, type DiagnosisType, type TutorExperiment } from "./tutor";
import { callLLMJson, llmConfigured } from "./llm";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function requireScenario(id: unknown): Scenario {
  const s = getScenario(typeof id === "string" ? id : null);
  if (!s) throw new ApiError(400, "알 수 없는 시나리오입니다.");
  return s;
}

export async function requireGroup(id: unknown): Promise<GroupRow> {
  if (typeof id !== "string" || !id) throw new ApiError(400, "모둠 정보가 없습니다. 다시 입장해 주세요.");
  const g = await store().getGroup(id);
  if (!g) throw new ApiError(404, "등록되지 않은 모둠입니다. 다시 입장해 주세요.");
  return g;
}

function labels(s: Scenario): Record<string, string> {
  return Object.fromEntries(s.organisms.map((o) => [o.id, s.namesPublic ? o.name : o.label]));
}

function responsesOf(e: ExperimentRow): Record<string, Direction> {
  return Object.fromEntries(
    Object.keys(e.after)
      .filter((id) => id !== e.target)
      .map((id) => [id, direction(e.before[id], e.after[id])]),
  );
}

function toTutorExperiments(rows: ExperimentRow[]): TutorExperiment[] {
  return rows.map((e) => ({ expNo: e.exp_no, target: e.target, changePct: e.change_pct, responses: responsesOf(e) }));
}

// ------------------------------------------------------------------ 실험
export async function simulate(group: GroupRow, s: Scenario, target: unknown, changePct: unknown) {
  if (typeof target !== "string" || typeof changePct !== "number") throw new ApiError(400, "조작 정보가 올바르지 않습니다.");
  let r;
  try {
    r = runDiscrimination(s, target, changePct);
  } catch (e) {
    throw new ApiError(400, (e as Error).message);
  }
  const prev = await store().list("experiments", { group_id: group.id, scenario_id: s.id });
  const row = await store().insert("experiments", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    exp_no: prev.length + 1,
    target,
    change_pct: changePct,
    before: r.before,
    after: r.after,
  });
  return experimentView(row, s);
}

/** 시기별 개체 수는 저장하지 않고 (조작 생물, 조작 폭)으로 매번 다시 계산한다. 계산은 결정적이다. */
export function experimentView(e: ExperimentRow, s: Scenario) {
  let series: Record<string, number[]> | undefined;
  try {
    series = runDiscrimination(s, e.target, e.change_pct).series;
  } catch {
    series = undefined;
  }
  return {
    expNo: e.exp_no,
    target: e.target,
    changePct: e.change_pct,
    before: e.before,
    after: e.after,
    series,
    createdAt: e.created_at,
  };
}

// ------------------------------------------------------------------ 메모
export async function saveMemo(group: GroupRow, s: Scenario, content: unknown, linked: unknown) {
  if (typeof content !== "string") throw new ApiError(400, "메모 내용이 없습니다.");
  const text = content.slice(0, 5000);
  const prev = await store().list("memos", { group_id: group.id, scenario_id: s.id });
  const last = prev[prev.length - 1];
  const links = Array.isArray(linked) ? linked.filter((n): n is number => Number.isInteger(n)).slice(0, 50) : [];
  if (last && last.content === text && JSON.stringify(last.linked_experiments) === JSON.stringify(links)) {
    return memoView(last);
  }
  const row = await store().insert("memos", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    version: prev.length + 1,
    content: text,
    linked_experiments: links,
  });
  return memoView(row);
}

export function memoView(m: MemoRow) {
  return { version: m.version, content: m.content, linkedExperiments: m.linked_experiments, createdAt: m.created_at };
}

// ------------------------------------------------------------------ AI 튜터
const LEVEL_GUIDE: Record<number, string> = {
  1: "1단계(자기 점검): 학생이 스스로 근거·조건·결론을 다시 보게 하는 열린 질문",
  2: "2단계(대안 가설·실험 설계): 다른 가능성이나 추가로 필요한 실험을 떠올리게 하는 질문",
  3: "3단계(구체적 안내): 어떤 생물을 어떻게 조작해 볼지 구체적으로 제안하되 정답 관계는 말하지 않는 질문",
};

function systemPrompt(s: Scenario, level: number) {
  return [
    "너는 고등학교 수학·과학 융합 수업 '미지의 먹이 그물을 찾아라'의 소크라테스식 AI 튜터다.",
    "학생은 단순화된 교육용 모델에서 한 번에 한 생물의 개체 수만 바꾸고 여러 시기의 변화를 관찰한다. 첫 시기 뒤의 변화에는 직접적인 반응만 나타나므로 이를 근거로 먹이 관계를 추론하고, 두 번째 시기부터는 다른 생물을 거친 간접 영향이 섞인다.",
    "관계는 포식·피식, 경쟁, 직접 상호작용 없음 세 가지뿐이며 중첩되지 않는다.",
    s.conservation && s.focus
      ? `탐구의 최종 목표는 먹이 그물 완성이 아니라, 줄어들고 있는 멸종위기종 ${s.focus.id}의 개체 수를 생태계 평형을 해치지 않으면서 회복시킬 방법을 찾는 것이다. 학생이 '어떤 생물을 조작하면 ${s.focus.id}가 늘어나는지, 그때 다른 생물은 어떻게 되는지' 가설을 세우고 실험 결과로 확인하도록 질문한다.`
      : "",
    "규칙:",
    "- 절대 정답 관계, 생물의 실제 이름, 생물의 정체를 말하지 않는다.",
    "- 평서문으로 결론을 알려 주지 말고, 학생이 스스로 생각하도록 질문 1개(2문장 이내, 한국어 존댓말)로 응답한다.",
    "- 학생의 메모가 실험 기록과 어긋나면 mismatch를 true로 한다.",
    `- 진단 유형(type)은 다음 중 하나: ${DIAGNOSIS_TYPES.join(", ")}.`,
    `- 이번 응답의 힌트 단계: ${LEVEL_GUIDE[level]}.`,
    `- 생물은 ${s.namesPublic ? "이름" : `알파벳 라벨(${s.organisms.map((o) => o.label).join(", ")})`}로만 부른다.`,
    '출력은 JSON 하나: {"type": "...", "mismatch": true|false, "question": "..."}',
  ]
    .filter(Boolean)
    .join("\n");
}

function userPrompt(s: Scenario, kind: string, memo: string, message: string, exps: TutorExperiment[]) {
  const L = labels(s);
  const ko = { up: "증가", down: "감소", none: "변화 없음" } as const;
  const expLines = exps.length
    ? exps
        .map(
          (e) =>
            `실험 ${e.expNo}: ${L[e.target]} ${e.changePct > 0 ? "+" : ""}${e.changePct}% → ` +
            Object.entries(e.responses)
              .map(([id, d]) => `${L[id]} ${ko[d]}`)
              .join(", "),
        )
        .join("\n")
    : "(아직 실험 없음)";
  return [
    `요청 종류: ${kind === "help" ? "학생의 도움 요청" : "메모 피드백 요청"}`,
    `실험 기록:\n${expLines}`,
    `학생 메모:\n${memo || "(비어 있음)"}`,
    kind === "help" ? `학생 질문:\n${message || "(없음)"}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function aiTutor(
  group: GroupRow,
  s: Scenario,
  kind: unknown,
  memo: unknown,
  message: unknown,
  wantMore: unknown,
) {
  const k = kind === "help" ? "help" : "feedback";
  const memoText = typeof memo === "string" ? memo.slice(0, 5000) : "";
  const msg = typeof message === "string" ? message.slice(0, 1000) : "";
  const cls = await store().getClass(group.class_code);
  const cap = Math.min(3, Math.max(1, cls.hint_cap)) as 1 | 2 | 3;
  const exps = toTutorExperiments(await store().list("experiments", { group_id: group.id, scenario_id: s.id }));
  const L = labels(s);

  const prevLevel = group.hint_level[s.id] ?? 1;
  const prevFocus = group.last_focus[s.id];
  const probe = ruleBasedTutor({ kind: k, memo: memoText, message: msg, experiments: exps, labels: L, level: 1, focusId: s.conservation ? s.focus?.id : undefined });
  let level = 1;
  if (wantMore === true) level = prevLevel + 1;
  else if (prevFocus && prevFocus === probe.focus) level = prevLevel + 1;
  level = Math.min(cap, Math.max(1, level)) as 1 | 2 | 3;

  const rule = ruleBasedTutor({
    kind: k,
    memo: memoText,
    message: msg,
    experiments: exps,
    labels: L,
    level: level as 1 | 2 | 3,
    focusId: s.conservation ? s.focus?.id : undefined,
  });
  let out: { type: DiagnosisType; mismatch: boolean; question: string } = rule;
  let source: "llm" | "rule" = "rule";
  if (llmConfigured()) {
    const llm = await callLLMJson(systemPrompt(s, level), userPrompt(s, k, memoText, msg, exps));
    const hidden = s.namesPublic ? [] : s.organisms.map((o) => o.name.split("(")[0]);
    if (
      llm &&
      typeof llm.question === "string" &&
      DIAGNOSIS_TYPES.includes(llm.type as DiagnosisType) &&
      isSafeQuestion(llm.question, hidden, L)
    ) {
      out = { type: llm.type as DiagnosisType, mismatch: llm.mismatch === true, question: llm.question.trim() };
      source = "llm";
    }
  }

  const row = await store().insert("ai_interactions", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    kind: k,
    input: k === "help" ? msg : memoText,
    diagnosis: out.type,
    mismatch: out.mismatch,
    hint_level: level,
    focus: rule.focus,
    question: out.question,
    source,
  });
  await store().updateGroup(group.id, {
    hint_level: { ...group.hint_level, [s.id]: level },
    last_focus: { ...group.last_focus, [s.id]: rule.focus },
  });
  return { ...aiView(row), cap };
}

export function aiView(a: AiRow) {
  return {
    kind: a.kind,
    input: a.input,
    diagnosis: a.diagnosis,
    mismatch: a.mismatch,
    level: a.hint_level,
    question: a.question,
    source: a.source,
    createdAt: a.created_at,
  };
}

// ------------------------------------------------------------------ 정답 확인
export async function check(group: GroupRow, s: Scenario, raw: unknown) {
  const rels = sanitizeRelations(s, raw);
  if (!rels.length) throw new ApiError(400, "제출할 관계가 없습니다.");
  const r = checkAnswer(s, rels);
  await store().insert("submissions", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    relations: rels,
    correct_count: r.correctCount,
    wrong_count: r.wrongCount,
    missing_count: r.missingCount,
    is_correct: r.isCorrect,
  });
  if (r.isCorrect && !group.solved[s.id]) {
    await store().updateGroup(group.id, { solved: { ...group.solved, [s.id]: true } });
  }
  return { ...r, reveal: r.isCorrect ? revealData(s) : null };
}

// ------------------------------------------------------------------ 장기 실행 (정답 또는 교사 공개 이후)
/** 장기 실행 옵션 키 → 화면 표시용 이름. 회복 전략 실행은 `custom:<생물>:<조작 폭>` 꼴로 저장한다. */
export function longRunLabel(s: Scenario, key: string): string {
  const preset = s.longRun?.options.find((o) => o.key === key);
  if (preset) return preset.label;
  const m = /^custom:([^:]+):(-?\d+)$/.exec(key);
  if (m) {
    const name = labels(s)[m[1]] ?? m[1];
    const pct = Number(m[2]);
    return `회복 전략: ${name} ${pct > 0 ? "+" : ""}${pct}% 유지`;
  }
  return key;
}

function resolveLongRun(s: Scenario, optionKey: unknown, target: unknown, changePct: unknown) {
  if (optionKey === "custom" && s.conservation) {
    if (typeof target !== "string" || !s.organisms.some((o) => o.id === target))
      throw new ApiError(400, "조작할 생물을 골라 주세요.");
    if (typeof changePct !== "number" || !s.allowedChanges.includes(changePct))
      throw new ApiError(400, "허용된 조작 폭이 아닙니다.");
    return { key: `custom:${target}:${changePct}`, target, changePct };
  }
  const opt = s.longRun!.options.find((o) => o.key === optionKey);
  if (!opt) throw new ApiError(400, "알 수 없는 실행 옵션입니다.");
  return { key: opt.key, target: s.longRun!.targetId, changePct: opt.changePct };
}

export async function longRun(
  group: GroupRow,
  s: Scenario,
  optionKey: unknown,
  prediction: unknown,
  target?: unknown,
  changePct?: unknown,
) {
  if (!s.longRun) throw new ApiError(400, "이 시나리오에는 장기 실행이 없습니다.");
  const cls = await store().getClass(group.class_code);
  if (!group.solved[s.id] && !cls.revealed)
    throw new ApiError(403, "먹이 관계를 모두 밝히거나 선생님이 정체를 공개한 뒤에 실행할 수 있습니다.");
  const opt = resolveLongRun(s, optionKey, target, changePct);
  const pred = typeof prediction === "string" ? prediction.trim().slice(0, 2000) : "";
  if (pred.length < 5) throw new ApiError(400, "실행 전에 예측을 먼저 적어 주세요.");
  const result = runLongTerm(s, opt.target, opt.changePct);
  await store().insert("long_runs", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    option_key: opt.key,
    prediction: pred,
    result,
  });
  return { option: { key: opt.key, label: longRunLabel(s, opt.key) }, prediction: pred, result };
}

// ------------------------------------------------------------------ D 회복 탐구 기록
// reports 테이블에 summary.kind = "recovery"로 저장한다(스키마 변경 없음).
export const RECOVERY_VERDICTS = {
  support: "가설이 맞았다",
  reject: "가설이 틀렸다",
  more: "더 실험이 필요하다",
} as const;
export type RecoveryVerdict = keyof typeof RECOVERY_VERDICTS;

export interface RecoveryLogSummary {
  kind: "recovery";
  hypothesis: string;
  expNo: number;
  target: string;
  changePct: number;
  periods: number;
  focusBefore: number;
  focusAfter: number;
  focusPct: number;
  avgShiftPct: number;
  bigDrops: string[];
  bigRises: string[];
  verdict: RecoveryVerdict;
}

export function isRecoveryReport(r: ReportRow): boolean {
  return (r.summary as { kind?: unknown } | null)?.kind === "recovery";
}

export function recoveryLogView(r: ReportRow) {
  const sum = r.summary as RecoveryLogSummary;
  return { ...sum, verdictText: RECOVERY_VERDICTS[sum.verdict], studentName: r.student_name ?? "", createdAt: r.created_at };
}

export async function saveRecoveryLog(
  group: GroupRow,
  s: Scenario,
  hypothesis: unknown,
  expNo: unknown,
  verdict: unknown,
  studentName?: unknown,
) {
  const focusId = s.focus?.id;
  if (!s.conservation || !focusId) throw new ApiError(400, "이 생태계에는 D 회복 탐구가 없습니다.");
  if (!group.solved[s.id] && !(await classRevealed(group)))
    throw new ApiError(403, "먹이 그물을 완성한 뒤에 D 회복 탐구를 할 수 있어요.");
  const hyp = typeof hypothesis === "string" ? hypothesis.trim().slice(0, 1000) : "";
  if (hyp.length < 5) throw new ApiError(400, "가설을 먼저 적어 주세요.");
  if (typeof verdict !== "string" || !(verdict in RECOVERY_VERDICTS)) throw new ApiError(400, "결론을 골라 주세요.");
  const exps = await store().list("experiments", { group_id: group.id, scenario_id: s.id });
  const e = exps.find((x) => x.exp_no === expNo);
  if (!e) throw new ApiError(400, "가설을 검증한 실험을 골라 주세요.");
  const { series } = runDiscrimination(s, e.target, e.change_pct);
  const periods = (series[focusId]?.length ?? 1) - 1;
  const im = impactAt(series, e.before, e.target, focusId, periods);
  const summary: RecoveryLogSummary = {
    kind: "recovery",
    hypothesis: hyp,
    expNo: e.exp_no,
    target: e.target,
    changePct: e.change_pct,
    periods,
    focusBefore: e.before[focusId],
    focusAfter: series[focusId]?.[periods] ?? e.after[focusId],
    focusPct: im.focusPct,
    avgShiftPct: im.avgShiftPct,
    bigDrops: im.bigDrops,
    bigRises: im.bigRises,
    verdict: verdict as RecoveryVerdict,
  };
  const row = await store().insert("reports", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    summary,
    reflection: "",
    student_name: normalizeStudentName(studentName),
  });
  return recoveryLogView(row);
}

// ------------------------------------------------------------------ 리포트
export async function buildSummary(group: GroupRow, s: Scenario) {
  const f = { group_id: group.id, scenario_id: s.id };
  const [exps, memos, ais, subs, runs] = await Promise.all([
    store().list("experiments", f),
    store().list("memos", f),
    store().list("ai_interactions", f),
    store().list("submissions", f),
    store().list("long_runs", f),
  ]);
  const diagnosisCounts: Record<string, number> = {};
  for (const a of ais) diagnosisCounts[a.diagnosis] = (diagnosisCounts[a.diagnosis] ?? 0) + 1;
  const tested = [...new Set(exps.map((e) => e.target))];
  return {
    scenarioId: s.id,
    groupNo: group.group_no,
    experimentCount: exps.length,
    testedTargets: tested,
    untestedTargets: s.organisms.map((o) => o.id).filter((id) => !tested.includes(id)),
    memoVersions: memos.length,
    latestMemo: memos[memos.length - 1]?.content ?? "",
    aiCount: ais.length,
    helpCount: ais.filter((a) => a.kind === "help").length,
    mismatchCount: ais.filter((a) => a.mismatch).length,
    maxHintLevel: ais.reduce((m, a) => Math.max(m, a.hint_level), 0),
    diagnosisCounts,
    submissionCount: subs.length,
    solved: Boolean(group.solved[s.id]),
    lastSubmission: subs.length
      ? {
          correct: subs[subs.length - 1].correct_count,
          wrong: subs[subs.length - 1].wrong_count,
          missing: subs[subs.length - 1].missing_count,
        }
      : null,
    longRunPredictions: runs.map((r) => ({ option: longRunLabel(s, r.option_key), prediction: r.prediction })),
  };
}

export async function submitReport(
  group: GroupRow,
  s: Scenario,
  reflection: unknown,
  studentName?: unknown,
  discussion?: unknown,
) {
  const text = typeof reflection === "string" ? reflection.trim().slice(0, 3000) : "";
  const disc = typeof discussion === "string" ? discussion.trim().slice(0, 3000) : "";
  if (disc && !s.conservation) throw new ApiError(400, "이 생태계에는 모둠 토의 과제가 없습니다.");
  const name = normalizeStudentName(studentName);
  const summary = { ...(await buildSummary(group, s)), ...(disc ? { discussion: disc } : {}) };
  const row = await store().insert("reports", {
    class_code: group.class_code,
    group_id: group.id,
    scenario_id: s.id,
    summary,
    reflection: text,
    student_name: name,
  });
  return { summary, reflection: text, createdAt: row.created_at };
}

// ------------------------------------------------------------------ 모둠 상태 복원
export async function classRevealed(group: GroupRow) {
  return Boolean((await store().getClass(group.class_code)).revealed);
}

export async function groupState(group: GroupRow) {
  const cls = await store().getClass(group.class_code);
  const classRevealed = Boolean(cls.revealed);
  const scenarios: Record<string, unknown> = {};
  for (const id of Object.keys(SCENARIOS)) {
    const s = getScenario(id)!;
    const f = { group_id: group.id, scenario_id: id };
    const [exps, memos, ais, subs, runs, reports] = await Promise.all([
      store().list("experiments", f),
      store().list("memos", f),
      store().list("ai_interactions", f),
      store().list("submissions", f),
      store().list("long_runs", f),
      store().list("reports", f),
    ]);
    const solved = Boolean(group.solved[id]);
    const open = solved || classRevealed;
    const lastSub = subs[subs.length - 1];
    scenarios[id] = {
      scenario: publicScenario(s),
      experiments: exps.map((e) => experimentView(e, s)),
      memo: memos.length ? memoView(memos[memos.length - 1]) : null,
      memoVersions: memos.map(memoView),
      ai: ais.map(aiView),
      hintLevel: group.hint_level[id] ?? 1,
      submissionCount: subs.length,
      lastSubmission: lastSub
        ? {
            relations: lastSub.relations,
            correctCount: lastSub.correct_count,
            wrongCount: lastSub.wrong_count,
            missingCount: lastSub.missing_count,
            isCorrect: lastSub.is_correct,
          }
        : null,
      solved,
      reveal: open ? revealData(s) : null,
      longRuns: open
        ? runs.map((r) => ({
            option: { key: r.option_key, label: longRunLabel(s, r.option_key) },
            prediction: r.prediction,
            result: r.result,
          }))
        : [],
      discussions: reports
        .map((r) => (r.summary as { discussion?: string } | null)?.discussion)
        .filter((d): d is string => Boolean(d)),
      recoveryLogs: reports.filter(isRecoveryReport).map(recoveryLogView),
    };
  }
  return {
    group: { id: group.id, classCode: group.class_code, groupNo: group.group_no, members: group.members ?? [] },
    hintCap: cls.hint_cap,
    classRevealed,
    aiMode: llmConfigured() ? "llm" : "rule",
    scenarios,
  };
}
