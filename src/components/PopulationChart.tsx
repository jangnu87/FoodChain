"use client";

import { useId, useState } from "react";

export const CHART_COLORS = ["#2f855a", "#b7791f", "#805ad5", "#c53030", "#2b6cb0", "#d53f8c", "#4a5568", "#38a169", "#dd6b20", "#319795"];

export interface ChartLine {
  id: string;
  label: string;
  /** 원래(평형) 개체 수 — 변화율의 기준 */
  base: number;
  values: number[];
}

/** 시기별 개체 수 변화율(%) 꺾은선 그래프. 조작한 생물은 점선으로 그리고, 세로축 범위 계산에서는 제외한다. */
export default function PopulationChart({
  lines,
  targetId,
  period,
  onPeriod,
}: {
  lines: ChartLine[];
  targetId: string;
  period: number;
  onPeriod?: (p: number) => void;
}) {
  const clip = useId();
  const [hover, setHover] = useState<string | null>(null);
  const W = 640;
  const H = 300;
  const P = { l: 46, r: 12, t: 14, b: 34 };
  const pct = Object.fromEntries(lines.map((l) => [l.id, l.values.map((v) => (l.base ? ((v - l.base) / l.base) * 100 : 0))]));
  const n = Math.max(1, ...lines.map((l) => l.values.length - 1));
  const others = lines.filter((l) => l.id !== targetId).flatMap((l) => pct[l.id]);
  const step = (v: number) => Math.max(10, Math.ceil(v / 10) * 10);
  const yMax = step(Math.max(0, ...others));
  const yMin = -step(Math.max(0, ...others.map((v) => -v)));
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => P.t + ((yMax - v) / (yMax - yMin)) * (H - P.t - P.b);
  const ticks = [yMin, yMin / 2, 0, yMax / 2, yMax].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="시기별 개체 수 변화 그래프">
        <defs>
          <clipPath id={clip}>
            <rect x={P.l} y={P.t - 2} width={W - P.l - P.r} height={H - P.t - P.b + 4} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className={t === 0 ? "axis0" : "grid"} />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
              {t > 0 ? "+" : ""}
              {Math.round(t)}%
            </text>
          </g>
        ))}
        {Array.from({ length: n + 1 }, (_, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 12}
            textAnchor="middle"
            className={`tick${onPeriod && i > 0 ? " clickable" : ""}`}
            onClick={onPeriod && i > 0 ? () => onPeriod(i) : undefined}
          >
            {i}
          </text>
        ))}
        <line x1={x(period)} x2={x(period)} y1={P.t} y2={H - P.b} className="period-marker" />
        <g clipPath={`url(#${clip})`}>
          {lines.map((l, k) => (
            <polyline
              key={l.id}
              fill="none"
              stroke={CHART_COLORS[k % CHART_COLORS.length]}
              strokeWidth={hover === l.id ? 3.5 : 2}
              strokeDasharray={l.id === targetId ? "6 5" : undefined}
              opacity={hover && hover !== l.id ? 0.15 : 1}
              points={pct[l.id].map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            />
          ))}
          {lines.map((l, k) =>
            pct[l.id][period] === undefined ? null : (
              <circle
                key={l.id}
                cx={x(period)}
                cy={y(pct[l.id][period])}
                r={3.5}
                fill={CHART_COLORS[k % CHART_COLORS.length]}
                opacity={hover && hover !== l.id ? 0.15 : 1}
              />
            ),
          )}
        </g>
      </svg>
      <div className="chart-legend">
        {lines.map((l, k) => {
          const v = pct[l.id][period] ?? 0;
          return (
            <span key={l.id} onMouseEnter={() => setHover(l.id)} onMouseLeave={() => setHover(null)}>
              <i style={{ background: CHART_COLORS[k % CHART_COLORS.length] }} /> {l.label}
              {l.id === targetId && " (조작)"}{" "}
              <b className={v > 0.5 ? "up" : v < -0.5 ? "down" : ""}>
                {v > 0 ? "+" : ""}
                {v.toFixed(0)}%
              </b>
            </span>
          );
        })}
      </div>
      <p className="muted small">
        가로축: 조작 후 지난 시기, 세로축: 처음 개체 수 대비 변화율. 세로선은 지금 보고 있는 시기이고, 범례의 값은 그 시기의 변화율입니다.
        점선은 조작한 생물(조작한 값으로 유지)입니다.
      </p>
    </div>
  );
}
