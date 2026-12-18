// 클라이언트에서 쓰는 응답 타입. (scenarios.ts에서 타입만 가져오므로 정답 데이터는 번들에 포함되지 않는다.)
import type { PublicScenario, RevealData, Relation } from "@/lib/scenarios";

export type { PublicScenario, RevealData, Relation };

export interface Experiment {
  expNo: number;
  target: string;
  changePct: number;
  before: Record<string, number>;
  after: Record<string, number>;
  /** 시기별 개체 수 (0 = 조작 직후, 1 = 한 시기 뒤 …) */
  series?: Record<string, number[]>;
  createdAt?: string;
}

export interface Memo {
  version: number;
  content: string;
  linkedExperiments: number[];
  createdAt?: string;
}

export interface AiMessage {
  kind: "feedback" | "help";
  input: string;
  diagnosis: string;
  mismatch: boolean;
  level: number;
  question: string;
  source: "llm" | "rule";
  createdAt?: string;
}

export interface Submission {
  relations?: unknown;
  correctCount: number;
  wrongCount: number;
  missingCount: number;
  isCorrect: boolean;
}

export interface LongRunResult {
  option: string | { key: string; label: string };
  prediction: string;
  result: { target: string; changePct: number; periods: number; series: Record<string, number[]> };
}

/** D 회복 탐구 기록: 가설 → 검증 실험 → 결과(자동) → 결론 */
export interface RecoveryLog {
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
  verdict: "support" | "reject" | "more";
  verdictText: string;
  studentName?: string;
  createdAt?: string;
}

export interface ScenarioState {
  scenario: PublicScenario;
  experiments: Experiment[];
  memo: Memo | null;
  memoVersions: Memo[];
  ai: AiMessage[];
  hintLevel: number;
  submissionCount: number;
  lastSubmission: Submission | null;
  solved: boolean;
  reveal: RevealData | null;
  longRuns: LongRunResult[];
  /** 제출한 모둠 토의(멸종위기종 회복 방안) 기록 */
  discussions: string[];
  /** D 회복 탐구 기록 (4계층) */
  recoveryLogs: RecoveryLog[];
}

export interface GroupState {
  group: { id: string; classCode: string; groupNo: number; members?: string[] };
  hintCap: number;
  /** 교사가 학급 전체에 생물의 정체를 공개했는지 */
  classRevealed?: boolean;
  aiMode: "llm" | "rule";
  scenarios: Record<string, ScenarioState>;
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "요청을 처리하지 못했습니다.");
  return data as T;
}

export function changeLabel(pct: number) {
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

export function dir(before: number, after: number): "up" | "down" | "none" {
  return after > before ? "up" : after < before ? "down" : "none";
}

export const DIR_SYMBOL = { up: "▲", down: "▼", none: "–" } as const;
export const DIR_TEXT = { up: "증가", down: "감소", none: "변화 없음" } as const;

export const MODEL_ASSUMPTIONS = {
  intro:
    "본 시뮬레이터는 생물 사이의 직접적인 상호작용을 탐구하기 위해 실제 생태계를 단순화한 교육용 수학 모델을 사용한다.",
  lead: "판별 실험에서는 다음 조건을 설정한다.",
  conditions: [
    "모든 생물의 초기 개체 수는 조작하지 않았을 때 일정하게 유지된다.",
    "각 실험은 동일한 초기 상태에서 시작하며, 한 번에 한 생물의 개체 수만 변화시킨다.",
    "조작 후 여러 시기의 변화를 관찰할 수 있다. 단, 첫 번째 시기 뒤의 변화에는 직접적인 상호작용만 나타나고, 두 번째 시기부터는 다른 생물을 매개로 하는 간접적인 영향이 함께 나타난다.",
    "두 생물 사이의 관계는 포식·피식, 경쟁, 직접적인 상호작용 없음으로 제한하며, 관계가 중첩되지 않도록 설정한다.",
  ],
  purpose:
    "이를 통해 자연적인 개체 수 증감을 배제하고, 학생이 첫 번째 시기 뒤의 개체 수 변화 방향을 근거로 먹이 관계를 추론하며, 이후 시기의 그래프로 간접적인 영향이 어떻게 퍼져 나가는지 비교할 수 있도록 한다.",
  teacher: "교사는 수업 전 모든 허용된 조작 범위에서 판별 규칙이 성립하는지 검증한다.",
  caveat:
    "단, 이러한 판별 규칙은 본 교육용 모델의 가정 아래에서 성립하며, 실제 생태계에서도 반드시 성립하는 것은 아니다.",
};

/** 받침 유무에 따라 '이/가' 조사를 붙인다. 한글이 아니면 '이(가)'를 쓴다. */
export function withSubjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}이(가)`;
  return `${word}${code % 28 ? "이" : "가"}`;
}
