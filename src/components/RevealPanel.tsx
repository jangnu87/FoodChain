"use client";

import { useState } from "react";
import FoodWebGraph from "./FoodWebGraph";
import { api, withSubjectParticle, type LongRunResult, type RevealData, type ScenarioState } from "./client";

const COLORS = ["#2f855a", "#b7791f", "#805ad5", "#c53030", "#2b6cb0", "#d53f8c", "#4a5568", "#38a169", "#dd6b20", "#319795"];

function LineChart({ run, reveal, focusId }: { run: LongRunResult; reveal: RevealData; focusId: string }) {
  const W = 640;
  const H = 300;
  const P = { l: 46, r: 12, t: 14, b: 30 };
  const series = run.result.series;
  const ids = reveal.organisms.map((o) => o.id);
  const pct: Record<string, number[]> = Object.fromEntries(
    ids.map((id) => [id, series[id].map((v) => (series[id][0] ? ((v - series[id][0]) / series[id][0]) * 100 : 0))]),
  );
  // 조작한 생물(D)은 첫 시점부터 고정이므로, 처음 값 대신 원래 평형값 기준으로 변화율을 계산한다.
  const target = reveal.organisms.find((o) => o.id === run.result.target);
  if (target) pct[target.id] = series[target.id].map((v) => ((v - target.N) / target.N) * 100);
  const all = Object.values(pct).flat();
  const maxAbs = Math.max(10, ...all.map(Math.abs));
  const yMin = -Math.min(100, Math.ceil(maxAbs / 10) * 10);
  const yMax = Math.ceil(Math.max(10, ...all) / 10) * 10;
  const n = run.result.periods;
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => P.t + ((yMax - v) / (yMax - yMin)) * (H - P.t - P.b);
  const [hover, setHover] = useState<string | null>(null);
  const ticks = [yMin, yMin / 2, 0, yMax / 2, yMax].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="장기 개체 수 변화 그래프">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className={t === 0 ? "axis0" : "grid"} />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
              {Math.round(t)}%
            </text>
          </g>
        ))}
        {[0, 10, 20, 30].filter((t) => t <= n).map((t) => (
          <text key={t} x={x(t)} y={H - 10} textAnchor="middle" className="tick">
            {t}
          </text>
        ))}
        {ids.map((id, k) => (
          <polyline
            key={id}
            fill="none"
            stroke={COLORS[k % COLORS.length]}
            strokeWidth={id === focusId || hover === id ? 3.5 : 1.8}
            opacity={hover && hover !== id ? 0.2 : 1}
            points={pct[id].map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          />
        ))}
      </svg>
      <div className="chart-legend">
        {reveal.organisms.map((o, k) => {
          const last = pct[o.id][pct[o.id].length - 1];
          return (
            <span key={o.id} onMouseEnter={() => setHover(o.id)} onMouseLeave={() => setHover(null)}>
              <i style={{ background: COLORS[k % COLORS.length] }} /> {o.emoji} {o.name.split("(")[0]}{" "}
              <b className={last > 0.5 ? "up" : last < -0.5 ? "down" : ""}>
                {last > 0 ? "+" : ""}
                {last.toFixed(0)}%
              </b>
            </span>
          );
        })}
      </div>
      <p className="muted small">가로축: 시기(조작 후 경과), 세로축: 원래 개체 수 대비 변화율. 장기 실행에는 다른 생물을 거친 간접 효과가 포함됩니다.</p>
    </div>
  );
}

export default function RevealPanel({
  groupId,
  state,
  onLongRun,
}: {
  groupId: string;
  state: ScenarioState;
  onLongRun: (r: LongRunResult) => void;
}) {
  const reveal = state.reveal!;
  const focus = reveal.focus;
  const s = state.scenario;
  const [opt, setOpt] = useState(s.longRunOptions[s.longRunOptions.length - 1]?.key ?? "");
  const [prediction, setPrediction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<number>(state.longRuns.length - 1);
  const run = state.longRuns[shown] ?? state.longRuns[state.longRuns.length - 1];

  async function go() {
    setBusy(true);
    setError("");
    try {
      const r = await api<LongRunResult>("/api/longrun", { groupId, scenarioId: s.id, optionKey: opt, prediction });
      onLongRun(r);
      setShown(state.longRuns.length);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card reveal">
      <header className="card-head">
        <h2>🎉 먹이 그물의 정체가 밝혀졌습니다!</h2>
      </header>
      <p>
        여러분이 실험으로 찾아낸 관계는 실제 {s.namesPublic ? "연습 생태계" : "한국 농촌 습지(논) 생태계"}의 먹이 그물과 같습니다.
        {!s.namesPublic && " 알파벳 뒤에 숨어 있던 생물의 이름을 확인해 보세요."}
      </p>
      <FoodWebGraph
        nodes={reveal.organisms.map((o) => ({ id: o.id, label: o.label, name: o.name, emoji: o.emoji, level: o.level, highlight: o.id === focus?.id }))}
        relations={reveal.relations}
        layered
        showNames
        title="실제 먹이 그물"
      />
      <div className="table-wrap">
        <table className="result-table">
          <thead>
            <tr>
              <th>라벨</th>
              <th>생물</th>
              <th>영양 단계</th>
            </tr>
          </thead>
          <tbody>
            {reveal.organisms.map((o) => (
              <tr key={o.id} className={o.id === focus?.id ? "row-target" : ""}>
                <td>{o.label}</td>
                <td>
                  {o.emoji} {o.name}
                  {o.note && <div className="muted small">{o.note}</div>}
                </td>
                <td>
                  {o.level}단계 · {o.role}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {focus && (
        <div className="endangered">
          <div className="endangered-head">
            <span className="big-emoji">{reveal.organisms.find((o) => o.id === focus.id)?.emoji}</span>
            <div>
              <h3>{focus.title}</h3>
              <span className="pill red">{focus.status}</span>
            </div>
          </div>
          <p>{focus.description}</p>
          <div className="two-col">
            <div>
              <h4>왜 줄어들고 있을까?</h4>
              <ul>
                {focus.threats.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>우리가 할 수 있는 일</h4>
              <ul>
                {focus.actions.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="sdg">
            <span className="sdg-badge">SDG 15</span>
            <span>{focus.sdg}</span>
          </div>
          <p className="muted small">※ {focus.sourceNote}</p>
        </div>
      )}

      {s.longRunOptions.length > 0 && (
        <div className="longrun">
          <h3>🔭 장기 실행: {withSubjectParticle(reveal.organisms.find((o) => o.id === focus?.id)?.name ?? "D")} 사라진다면?</h3>
          <p className="muted">
            관계를 찾을 때는 한 시기 뒤의 직접 효과를 근거로 삼았어요. 장기 실행에서는 조작을 유지한 채 30시기까지 계산하므로, 다른 생물을 거치는 <b>간접 효과</b>가
            끝까지 어떻게 퍼지는지 볼 수 있습니다. 실행 전에 먼저 예측을 적어 보세요.
          </p>
          <div className="chip-row">
            {s.longRunOptions.map((o) => (
              <button key={o.key} className={`chip${opt === o.key ? " selected" : ""}`} onClick={() => setOpt(o.key)}>
                {o.label}
              </button>
            ))}
          </div>
          <textarea
            className="memo"
            rows={3}
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
            placeholder="예측: D가 사라지면 ___은(는) 늘고, ___은(는) 줄어들 것이다. 왜냐하면 …"
          />
          <div className="submit-row">
            <button className="btn primary" disabled={busy || prediction.trim().length < 5} onClick={go}>
              {busy ? "계산 중…" : "예측 저장 후 장기 실행"}
            </button>
            {error && <span className="error">{error}</span>}
          </div>
          {run && (
            <div className="run">
              {state.longRuns.length > 1 && (
                <div className="tabs small">
                  {state.longRuns.map((r, i) => (
                    <button key={i} className={(shown === i || (shown < 0 && i === state.longRuns.length - 1)) ? "active" : ""} onClick={() => setShown(i)}>
                      실행 {i + 1}
                    </button>
                  ))}
                </div>
              )}
              <p className="prediction">
                <b>우리의 예측:</b> {run.prediction}
              </p>
              <LineChart run={run} reveal={reveal} focusId={focus?.id ?? ""} />
              <p className="reflect">
                💬 예측과 실제 결과는 어떻게 달랐나요? 한 시기의 직접 효과와 장기적인 간접 효과는 어떤 점이 다른가요? 이 결과는 교육용 모델의 가정
                아래에서 얻은 것이에요. 실제 생태계라면 무엇이 더 고려되어야 할까요?
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
