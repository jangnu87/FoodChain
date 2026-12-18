/**
 * 클라이언트에서도 쓰므로 정답 정보가 있는 scenarios.ts를 import하지 않는다.
 *
 * 학생이 직접 입력할 수 있는 조작 폭(정수 %). 변화 폭이 10% 미만이면 반올림 때문에 반응이 사라질 수 있어 제외한다.
 * 이 범위 전체에서 판별 규칙이 성립하는지 verifyScenario가 검증한다.
 */
export const CUSTOM_CHANGE = { min: -90, max: 200, minAbs: 10 };

export function isAllowedChange(s: { allowedChanges: number[] }, pct: unknown): pct is number {
  if (typeof pct !== "number" || !Number.isInteger(pct)) return false;
  if (s.allowedChanges.includes(pct)) return true;
  return pct >= CUSTOM_CHANGE.min && pct <= CUSTOM_CHANGE.max && Math.abs(pct) >= CUSTOM_CHANGE.minAbs;
}

/** 검증용: 허용되는 모든 조작 폭 */
export function allAllowedChanges(s: { allowedChanges: number[] }): number[] {
  const out = new Set(s.allowedChanges);
  for (let p = CUSTOM_CHANGE.min; p <= CUSTOM_CHANGE.max; p++) if (isAllowedChange(s, p)) out.add(p);
  return [...out].sort((a, b) => a - b);
}
