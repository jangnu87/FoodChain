import type { Relation, Scenario } from "./scenarios";

export type Matrix = Record<string, Record<string, number>>;

/** c[i][j] = 종 j의 상대 변화가 종 i에 주는 직접 효과 계수 */
export function interactionMatrix(s: Scenario): Matrix {
  const c: Matrix = {};
  for (const i of s.organisms) {
    c[i.id] = {};
    for (const j of s.organisms) c[i.id][j.id] = 0;
  }
  for (const r of s.relations) {
    if (r.type === "eats") {
      c[r.prey][r.predator] = s.coefficients.predatorOnPrey;
      c[r.predator][r.prey] = s.coefficients.preyOnPredator;
    } else {
      c[r.a][r.b] = s.coefficients.competition;
      c[r.b][r.a] = s.coefficients.competition;
    }
  }
  return c;
}

export interface ExperimentResult {
  target: string;
  changePct: number;
  /** 초기(평형) 개체 수 */
  before: Record<string, number>;
  /** 조작 직후 개체 수 (조작한 생물만 바뀜) */
  manipulated: Record<string, number>;
  /** 한 시기 뒤 개체 수 */
  after: Record<string, number>;
}

/**
 * 판별 실험: 항상 동일한 초기 평형 상태에서 시작해 한 생물만 조작하고, 한 시기 동안의 직접 반응만 계산한다.
 * Y_i = N_i + Σ_j a_ij (X_j − N_j), a_ij = c_ij · N_i / N_j  (교수설계안 6쪽 식)
 */
export function runDiscrimination(s: Scenario, target: string, changePct: number): ExperimentResult {
  if (!s.organisms.some((o) => o.id === target)) throw new Error("알 수 없는 생물입니다.");
  if (!s.allowedChanges.includes(changePct)) throw new Error("허용되지 않은 조작 폭입니다.");
  const c = interactionMatrix(s);
  const before: Record<string, number> = {};
  const manipulated: Record<string, number> = {};
  const after: Record<string, number> = {};
  const t = s.organisms.find((o) => o.id === target)!;
  const Xt = Math.round(t.N * (1 + changePct / 100));
  for (const o of s.organisms) {
    before[o.id] = o.N;
    manipulated[o.id] = o.id === target ? Xt : o.N;
  }
  for (const o of s.organisms) {
    if (o.id === target) {
      after[o.id] = Xt;
      continue;
    }
    const a = (c[o.id][target] * o.N) / t.N;
    after[o.id] = Math.max(0, Math.round(o.N + a * (Xt - t.N)));
  }
  return { target, changePct, before, manipulated, after };
}

export interface LongRunResult {
  target: string;
  changePct: number;
  periods: number;
  series: Record<string, number[]>;
}

/**
 * 장기 실행: 간접 효과가 포함된다. 조작한 생물은 고정하고, 나머지는 자기 조절(γ)이 있는 선형화 모델로 여러 시기 갱신한다.
 * u_i(t+1) = u_i(t) + η (Σ_j c_ij u_j(t) − γ u_i(t)),  u_i = X_i / N_i − 1
 */
export function runLongTerm(
  s: Scenario,
  target: string,
  changePct: number,
  periods = 30,
  eta = 0.25,
  gamma = 1.2,
): LongRunResult {
  const c = interactionMatrix(s);
  const ids = s.organisms.map((o) => o.id);
  const u: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  u[target] = changePct / 100;
  const series: Record<string, number[]> = Object.fromEntries(ids.map((id) => [id, [] as number[]]));
  const record = () => {
    for (const o of s.organisms) series[o.id].push(Math.max(0, Math.round(o.N * (1 + u[o.id]))));
  };
  record();
  for (let t = 0; t < periods; t++) {
    const next: Record<string, number> = { ...u };
    for (const i of ids) {
      if (i === target) continue;
      let drive = -gamma * u[i];
      for (const j of ids) drive += c[i][j] * u[j];
      next[i] = Math.max(-1, u[i] + eta * drive);
    }
    Object.assign(u, next);
    record();
  }
  return { target, changePct, periods, series };
}

export type Direction = "up" | "down" | "none";

export function direction(before: number, after: number): Direction {
  if (after > before) return "up";
  if (after < before) return "down";
  return "none";
}

/** 교수설계안의 판별 규칙: 양방향 반응 → 관계 */
export function expectedResponse(s: Scenario, observed: string, manipulated: string, changePct: number): Direction {
  const c = interactionMatrix(s);
  const v = c[observed][manipulated] * changePct;
  return v > 0 ? "up" : v < 0 ? "down" : "none";
}

export function relationKey(r: Relation): string {
  if (r.type === "eats") return `eats:${r.predator}>${r.prey}`;
  const [a, b] = [r.a, r.b].sort();
  return `competes:${a}~${b}`;
}

function pairKey(r: Relation): string {
  const [a, b] = r.type === "eats" ? [r.predator, r.prey].sort() : [r.a, r.b].sort();
  return `${a}|${b}`;
}

export interface CheckResult {
  isCorrect: boolean;
  correctCount: number;
  wrongCount: number;
  missingCount: number;
  submittedCount: number;
}

export function sanitizeRelations(s: Scenario, raw: unknown): Relation[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(s.organisms.map((o) => o.id));
  const out: Relation[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    let rel: Relation | null = null;
    if (r.type === "eats" && typeof r.predator === "string" && typeof r.prey === "string") {
      if (ids.has(r.predator) && ids.has(r.prey) && r.predator !== r.prey)
        rel = { type: "eats", predator: r.predator, prey: r.prey };
    } else if (r.type === "competes" && typeof r.a === "string" && typeof r.b === "string") {
      if (ids.has(r.a) && ids.has(r.b) && r.a !== r.b) rel = { type: "competes", a: r.a, b: r.b };
    }
    if (rel && !seen.has(relationKey(rel))) {
      seen.add(relationKey(rel));
      out.push(rel);
    }
  }
  return out;
}

/** 학생이 그린 관계도와 모델의 관계를 비교한다. 어떤 관계가 틀렸는지는 알려주지 않는다. */
export function checkAnswer(s: Scenario, submitted: Relation[]): CheckResult {
  const truth = new Set(s.relations.map(relationKey));
  // 같은 쌍에 서로 다른 관계를 함께 적으면(관계 중첩) 모두 오답 처리한다.
  const pairCount = new Map<string, number>();
  for (const r of submitted) pairCount.set(pairKey(r), (pairCount.get(pairKey(r)) ?? 0) + 1);
  let correct = 0;
  let wrong = 0;
  const matched = new Set<string>();
  for (const r of submitted) {
    const k = relationKey(r);
    if (truth.has(k) && pairCount.get(pairKey(r)) === 1) {
      correct++;
      matched.add(k);
    } else wrong++;
  }
  const missing = truth.size - matched.size;
  return {
    isCorrect: wrong === 0 && missing === 0,
    correctCount: correct,
    wrongCount: wrong,
    missingCount: missing,
    submittedCount: submitted.length,
  };
}

export interface VerificationIssue {
  target: string;
  changePct: number;
  observed: string;
  expected: Direction;
  actual: Direction;
  value: number;
}

/**
 * 교사용 사전 검증: 허용된 모든 조작에서 (1) 무조작 시 평형 유지, (2) 반응 부호가 계수 부호와 일치(반올림·하한 처리로
 * 사라지거나 뒤집히지 않음), (3) 개체 수가 양수로 유지되는지 확인한다.
 */
export function verifyScenario(s: Scenario): VerificationIssue[] {
  const issues: VerificationIssue[] = [];
  for (const t of s.organisms) {
    for (const pct of s.allowedChanges) {
      const res = runDiscrimination(s, t.id, pct);
      for (const o of s.organisms) {
        if (o.id === t.id) continue;
        const expected = expectedResponse(s, o.id, t.id, pct);
        const actual = direction(res.before[o.id], res.after[o.id]);
        if (expected !== actual || res.after[o.id] <= 0)
          issues.push({ target: t.id, changePct: pct, observed: o.id, expected, actual, value: res.after[o.id] });
      }
    }
  }
  return issues;
}
