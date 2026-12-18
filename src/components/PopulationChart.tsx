"use client";

import { useEffect, useState } from "react";

export interface ChartBar {
  id: string;
  label: string;
  /** 처음(평형) 개체 수 */
  base: number;
  /** 시기별 개체 수 (0 = 조작 직후) */
  values: number[];
}

const PLAY_MS = 900;

/** 선택한 시기의 개체 수 막대그래프. 시간 경과 버튼으로 한 시기씩 넘기거나 자동 재생할 수 있다. */
export default function PopulationChart({
  bars,
  targetId,
  period,
  maxPeriod,
  onPeriod,
}: {
  bars: ChartBar[];
  targetId: string;
  period: number;
  maxPeriod: number;
  onPeriod: (p: number) => void;
}) {
  const [playRequested, setPlaying] = useState(false);
  // 마지막 시기에 도달하면 자동으로 멈춘 것으로 본다.
  const playing = playRequested && period < maxPeriod;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (period + 1 >= maxPeriod) setPlaying(false);
      onPeriod(period + 1);
    }, PLAY_MS);
    return () => clearTimeout(t);
  }, [playing, period, maxPeriod, onPeriod]);

  const W = 640;
  const H = 300;
  const P = { l: 52, r: 12, t: 26, b: 34 };
  const peak = Math.max(...bars.flatMap((b) => [b.base, ...b.values]));
  const unit = 10 ** Math.floor(Math.log10(peak));
  const yMax = Math.ceil((peak * 1.08) / (unit / 2)) * (unit / 2);
  const y = (v: number) => P.t + (1 - v / yMax) * (H - P.t - P.b);
  const slot = (W - P.l - P.r) / bars.length;
  const bw = Math.min(56, slot * 0.6);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));
  const timeText = period === 0 ? "조작 직후" : period === 1 ? "한 시기 뒤" : `${period}시기 뒤`;

  return (
    <div>
      <div className="time-controls">
        <button className="btn" onClick={() => { setPlaying(false); onPeriod(0); }} disabled={period === 0}>
          ⏮ 처음으로
        </button>
        <button className="btn primary" onClick={() => { setPlaying(false); onPeriod(Math.min(maxPeriod, period + 1)); }} disabled={period >= maxPeriod}>
          ⏩ 한 시기 경과
        </button>
        <button
          className="btn"
          onClick={() => {
            if (playing) return setPlaying(false);
            if (period >= maxPeriod) onPeriod(0);
            setPlaying(true);
          }}
        >
          {playing ? "⏸ 멈춤" : "▶ 자동 재생"}
        </button>
        <span className="time-now">
          ⏱ <b>{timeText}</b> <span className="muted">/ 최대 {maxPeriod}시기</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${timeText} 개체 수 막대그래프`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className={t === 0 ? "axis0" : "grid"} />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
              {t.toLocaleString()}
            </text>
          </g>
        ))}
        {bars.map((b, k) => {
          const v = b.values[Math.min(period, b.values.length - 1)];
          const cx = P.l + slot * (k + 0.5);
          const cls = b.id === targetId ? "bar-target" : v > b.base ? "bar-up" : v < b.base ? "bar-down" : "bar-same";
          return (
            <g key={b.id}>
              <rect className={`bar ${cls}`} x={cx - bw / 2} y={y(v)} width={bw} height={Math.max(0, y(0) - y(v))} rx={3} />
              <line className="bar-base" x1={cx - bw / 2 - 4} x2={cx + bw / 2 + 4} y1={y(b.base)} y2={y(b.base)} />
              <text x={cx} y={Math.min(y(v), y(b.base)) - 6} textAnchor="middle" className="bar-value">
                {v.toLocaleString()}
              </text>
              <text x={cx} y={H - 12} textAnchor="middle" className="bar-label">
                {b.label}
                {b.id === targetId ? " (조작)" : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="muted small">
        세로축: 개체 수(마리). 막대 위 숫자는 지금 시기의 개체 수이고, 검은 가로선은 처음 개체 수입니다.
        <span className="legend-chip bar-up" /> 처음보다 증가 <span className="legend-chip bar-down" /> 감소 <span className="legend-chip bar-same" /> 변화 없음{" "}
        <span className="legend-chip bar-target" /> 조작한 생물
      </p>
    </div>
  );
}
