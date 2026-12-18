// 멸종위기종(D) 회복 탐구용 지표. 클라이언트·서버 모두에서 쓰는 순수 함수(정답 데이터 없음).

/** 생태계 평형이 크게 흔들렸다고 보는 기준(원래 개체 수 대비 변화율, %) */
export const BIG_CHANGE_PCT = 10;

export interface ImpactSummary {
  /** 보전 대상(D)의 원래 개체 수 대비 변화율(%) */
  focusPct: number;
  /** 조작한 생물과 D를 뺀 나머지 생물의 평균 |변화율|(%) — 생태계 평형에서 벗어난 정도 */
  avgShiftPct: number;
  /** 나머지 생물 중 10% 이상 줄어든 생물 */
  bigDrops: string[];
  /** 나머지 생물 중 10% 이상 늘어난 생물 */
  bigRises: string[];
}

const pctOf = (value: number, base: number) => (base ? ((value - base) / base) * 100 : 0);

/**
 * 시기별 개체 수(series)에서 특정 시기의 D 변화와 생태계 전체의 흔들림을 요약한다.
 * base는 조작 전(평형) 개체 수, period는 series의 인덱스(0 = 조작 직후).
 */
export function impactAt(
  series: Record<string, number[]>,
  base: Record<string, number>,
  target: string,
  focusId: string,
  period: number,
): ImpactSummary {
  const at = (id: string) => {
    const s = series[id] ?? [];
    return s[Math.min(period, s.length - 1)] ?? base[id];
  };
  const others = Object.keys(base).filter((id) => id !== target && id !== focusId);
  const changes = others.map((id) => [id, pctOf(at(id), base[id])] as const);
  return {
    focusPct: pctOf(at(focusId), base[focusId]),
    avgShiftPct: changes.length ? changes.reduce((a, [, p]) => a + Math.abs(p), 0) / changes.length : 0,
    bigDrops: changes.filter(([, p]) => p <= -BIG_CHANGE_PCT).map(([id]) => id),
    bigRises: changes.filter(([, p]) => p >= BIG_CHANGE_PCT).map(([id]) => id),
  };
}

export function fmtPct(p: number) {
  const r = Math.round(p);
  return `${r > 0 ? "+" : ""}${r}%`;
}
