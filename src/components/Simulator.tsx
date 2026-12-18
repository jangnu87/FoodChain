"use client";

import { useState } from "react";
import { api, changeLabel, dir, DIR_SYMBOL, DIR_TEXT, type Experiment, type ScenarioState } from "./client";

export default function Simulator({
  groupId,
  state,
  onExperiment,
}: {
  groupId: string;
  state: ScenarioState;
  onExperiment: (e: Experiment) => void;
}) {
  const s = state.scenario;
  const [target, setTarget] = useState<string | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewNo, setViewNo] = useState<number | null>(null);
  const [tab, setTab] = useState<"result" | "matrix">("result");

  const exps = state.experiments;
  const shown = exps.find((e) => e.expNo === viewNo) ?? exps[exps.length - 1] ?? null;
  const label = (id: string) => s.organisms.find((o) => o.id === id)?.label ?? id;
  const display = (id: string) => {
    const o = s.organisms.find((x) => x.id === id);
    return o?.emoji ? `${o.emoji} ${o.label}` : (o?.label ?? id);
  };

  async function run() {
    if (!target || pct === null) return;
    setBusy(true);
    setError("");
    try {
      const e = await api<Experiment>("/api/simulate", { groupId, scenarioId: s.id, target, changePct: pct });
      onExperiment(e);
      setViewNo(e.expNo);
      setTab("result");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // 생물별 최신 실험만 모은 요약표
  const latestByTarget = new Map<string, Experiment>();
  for (const e of exps) latestByTarget.set(`${e.target}:${e.changePct > 0 ? "+" : "-"}`, e);
  const matrixRows = [...latestByTarget.values()].sort((a, b) => a.expNo - b.expNo);

  return (
    <section className="card">
      <header className="card-head">
        <h2>🔬 개체 수 조절 실험</h2>
        <span className="muted">한 번에 한 생물만 조작 · 매 실험은 같은 초기 상태에서 시작</span>
      </header>

      <div className="step-label">① 조작할 생물을 고르세요</div>
      <div className="org-grid">
        {s.organisms.map((o) => (
          <button
            key={o.id}
            className={`org${target === o.id ? " selected" : ""}`}
            onClick={() => setTarget(o.id)}
            aria-pressed={target === o.id}
          >
            <span className="org-icon">{o.emoji ?? "❔"}</span>
            <span className="org-label">{o.label}</span>
            <span className="org-n">{o.N.toLocaleString()}마리</span>
          </button>
        ))}
      </div>

      <div className="step-label">② 개체 수를 얼마나 바꿀까요?</div>
      <div className="chip-row">
        {s.allowedChanges.map((c) => (
          <button key={c} className={`chip${pct === c ? " selected" : ""} ${c > 0 ? "plus" : "minus"}`} onClick={() => setPct(c)}>
            {changeLabel(c)}
          </button>
        ))}
        <button className="btn primary" disabled={!target || pct === null || busy} onClick={run}>
          {busy ? "계산 중…" : target && pct !== null ? `${label(target)} ${changeLabel(pct)} 실험 실행` : "실험 실행"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      {exps.length > 0 && (
        <>
          <div className="tabs small">
            <button className={tab === "result" ? "active" : ""} onClick={() => setTab("result")}>
              실험 결과
            </button>
            <button className={tab === "matrix" ? "active" : ""} onClick={() => setTab("matrix")}>
              결과 모아 보기
            </button>
          </div>

          {tab === "result" && shown && (
            <div>
              <p className="result-title">
                <b>실험 {String(shown.expNo).padStart(2, "0")}</b> · {display(shown.target)}의 개체 수를{" "}
                <b className={shown.changePct > 0 ? "up" : "down"}>{changeLabel(shown.changePct)}</b> 바꾸고 한 시기 뒤 관찰
              </p>
              <div className="table-wrap">
                <table className="result-table">
                  <thead>
                    <tr>
                      <th>생물</th>
                      <th>처음</th>
                      <th>한 시기 뒤</th>
                      <th>변화량</th>
                      <th>방향</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.organisms.map((o) => {
                      const b = shown.before[o.id];
                      const a = shown.after[o.id];
                      const d = dir(b, a);
                      const isT = o.id === shown.target;
                      return (
                        <tr key={o.id} className={isT ? "row-target" : ""}>
                          <td>
                            {display(o.id)} {isT && <span className="tag">조작</span>}
                          </td>
                          <td>{b.toLocaleString()}</td>
                          <td>{a.toLocaleString()}</td>
                          <td className={d}>{a - b > 0 ? `+${a - b}` : a - b}</td>
                          <td className={d} title={DIR_TEXT[d]}>
                            {DIR_SYMBOL[d]} {DIR_TEXT[d]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "matrix" && (
            <div className="table-wrap">
              <table className="matrix">
                <thead>
                  <tr>
                    <th>조작 ＼ 반응</th>
                    {s.organisms.map((o) => (
                      <th key={o.id}>{o.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((e) => (
                    <tr key={e.expNo}>
                      <th>
                        {label(e.target)} {changeLabel(e.changePct)}
                      </th>
                      {s.organisms.map((o) => {
                        if (o.id === e.target) return <td key={o.id} className="self">■</td>;
                        const d = dir(e.before[o.id], e.after[o.id]);
                        return (
                          <td key={o.id} className={d}>
                            {DIR_SYMBOL[d]}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">생물별·조작 방향별로 가장 최근 실험만 표시합니다. ▲ 증가 ▼ 감소 – 변화 없음</p>
            </div>
          )}

          <details className="log" open>
            <summary>실험 기록 ({exps.length})</summary>
            <ol>
              {[...exps].reverse().map((e) => (
                <li key={e.expNo}>
                  <button className={`link${shown?.expNo === e.expNo && tab === "result" ? " active" : ""}`} onClick={() => { setViewNo(e.expNo); setTab("result"); }}>
                    EXP-{String(e.expNo).padStart(2, "0")} · {label(e.target)} {changeLabel(e.changePct)}
                  </button>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}
