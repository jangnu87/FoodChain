"use client";

import { useState } from "react";
import PopulationChart from "./PopulationChart";
import More from "./More";
import { BIG_CHANGE_PCT, fmtPct, impactAt } from "@/lib/recovery";
import { CUSTOM_CHANGE, isAllowedChange } from "@/lib/changes";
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
  const [customPct, setCustomPct] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewNo, setViewNo] = useState<number | null>(null);
  const [tab, setTab] = useState<"result" | "graph" | "matrix" | "recovery">("result");
  const [period, setPeriod] = useState(1);

  const exps = state.experiments;
  const shown = exps.find((e) => e.expNo === viewNo) ?? exps[exps.length - 1] ?? null;
  const maxPeriod = Math.max(1, ...exps.map((e) => (e.series ? Object.values(e.series)[0].length - 1 : 1)));
  const livePeriod = Math.min(period, maxPeriod);
  const customValid = customPct.trim() !== "" && isAllowedChange(s, Number(customPct));
  const valueAt = (e: Experiment, id: string, p: number) => {
    if (p === 1) return e.after[id];
    if (p === 0) return e.series?.[id]?.[0] ?? (id === e.target ? e.after[id] : e.before[id]);
    return e.series?.[id]?.[p] ?? e.after[id];
  };
  const periodText = (p: number) => (p === 0 ? "조작 직후" : p === 1 ? "한 시기 뒤" : `${p}시기 뒤`);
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
      if (tab === "matrix") setTab("result");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const focusId = s.conservation ? s.focusId : null;
  const base = Object.fromEntries(s.organisms.map((o) => [o.id, o.N]));
  const seriesOf = (e: Experiment) =>
    e.series ??
    Object.fromEntries(s.organisms.map((o) => [o.id, [valueAt(e, o.id, 0), e.after[o.id]]]));
  const impact = (e: Experiment, p: number) => impactAt(seriesOf(e), base, e.target, focusId!, p);
  const names = (ids: string[]) => (ids.length ? ids.map(label).join(", ") : "없음");

  // 생물별 최신 실험만 모은 요약표
  const latestByTarget = new Map<string, Experiment>();
  for (const e of exps) latestByTarget.set(`${e.target}:${e.changePct > 0 ? "+" : "-"}`, e);
  const matrixRows = [...latestByTarget.values()].sort((a, b) => a.expNo - b.expNo);

  return (
    <section className="card">
      <header className="card-head">
        <h2>🔬 개체 수 조절 실험</h2>
        <More label="실험 규칙">한 번에 한 생물만 조작 · 매 실험은 같은 초기 상태에서 시작 · 최대 10시기까지 관찰</More>
      </header>

      <div className="step-label">① 조작할 생물을 고르세요</div>
      <div className="org-grid">
        {s.organisms.map((o) => {
          const now = shown ? valueAt(shown, o.id, livePeriod) : o.N;
          const d = dir(o.N, now);
          const isT = shown?.target === o.id;
          return (
            <button
              key={o.id}
              className={`org${target === o.id ? " selected" : ""}${shown ? ` live ${d}` : ""}`}
              onClick={() => setTarget(o.id)}
              aria-pressed={target === o.id}
            >
              {o.emoji && <span className="org-icon">{o.emoji}</span>}
              <span className="org-label">{o.label}</span>
              <span className="org-n">{now.toLocaleString()}마리</span>
              {shown && (
                <span className={`org-delta ${d}`}>
                  {isT ? "조작" : d === "none" ? "– 변화 없음" : `${DIR_SYMBOL[d]} ${now - o.N > 0 ? "+" : ""}${(now - o.N).toLocaleString()}`}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {shown && (
        <p className="org-live-note muted small">
          상자 속 개체 수 = 실험 {String(shown.expNo).padStart(2, "0")}({label(shown.target)} {changeLabel(shown.changePct)})의{" "}
          <b>{periodText(livePeriod)}</b> 값 · 처음 개체 수 대비 변화
        </p>
      )}

      <div className="step-label">② 개체 수를 얼마나 바꿀까요?</div>
      <div className="chip-row">
        {s.allowedChanges.map((c) => (
          <button
            key={c}
            className={`chip${pct === c && customPct === "" ? " selected" : ""} ${c > 0 ? "plus" : "minus"}`}
            onClick={() => {
              setPct(c);
              setCustomPct("");
            }}
          >
            {changeLabel(c)}
          </button>
        ))}
        <label className={`chip custom-pct${customPct !== "" ? (customValid ? " selected" : " invalid") : ""}`}>
          직접
          <input
            type="number"
            inputMode="numeric"
            step={1}
            min={CUSTOM_CHANGE.min}
            max={CUSTOM_CHANGE.max}
            placeholder="±%"
            value={customPct}
            onChange={(e) => {
              const v = e.target.value;
              setCustomPct(v);
              const n = Number(v);
              setPct(v.trim() !== "" && isAllowedChange(s, n) ? n : null);
            }}
            aria-label="조작 폭 직접 입력 (%)"
          />
          %
        </label>
        <button className="btn primary" disabled={!target || pct === null || busy} onClick={run}>
          {busy ? "계산 중…" : target && pct !== null ? `${label(target)} ${changeLabel(pct)} 실험 실행` : "실험 실행"}
        </button>
      </div>
      {customPct !== "" && !customValid ? (
        <p className="error small">
          {CUSTOM_CHANGE.min}% ~ -{CUSTOM_CHANGE.minAbs}% 또는 +{CUSTOM_CHANGE.minAbs}% ~ +{CUSTOM_CHANGE.max}% 사이의 정수로 입력해 주세요. (예: -30, 80)
        </p>
      ) : (
        <p className="muted small hint-line">
          직접 입력: {CUSTOM_CHANGE.min}% ~ -{CUSTOM_CHANGE.minAbs}%, +{CUSTOM_CHANGE.minAbs}% ~ +{CUSTOM_CHANGE.max}% (정수)
          {target && pct !== null && (() => {
            const N = s.organisms.find((o) => o.id === target)!.N;
            return ` · ${label(target)} ${N.toLocaleString()}마리 → ${Math.round(N * (1 + pct / 100)).toLocaleString()}마리`;
          })()}
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {exps.length > 0 && (
        <>
          <div className="tabs small">
            <button className={tab === "result" ? "active" : ""} onClick={() => setTab("result")}>
              실험 결과
            </button>
            <button className={tab === "graph" ? "active" : ""} onClick={() => setTab("graph")}>
              그래프
            </button>
            <button className={tab === "matrix" ? "active" : ""} onClick={() => setTab("matrix")}>
              결과 모아 보기
            </button>
            {focusId && (
              <button className={tab === "recovery" ? "active" : ""} onClick={() => setTab("recovery")}>
                🐸 {label(focusId)} 회복 작전
              </button>
            )}
          </div>

          <div className="period-row">
            <label htmlFor="period">관찰 시기</label>
            <input
              id="period"
              type="range"
              min={0}
              max={maxPeriod}
              value={Math.min(period, maxPeriod)}
              onChange={(e) => setPeriod(Number(e.target.value))}
            />
            <b>{periodText(Math.min(period, maxPeriod))}</b>
            {period !== 1 && (
              <button className="link" onClick={() => setPeriod(1)}>
                한 시기 뒤로
              </button>
            )}
          </div>
          {period > 1 && (
            <p className="period-note">
              ⚠️ 두 번째 시기부터는 다른 생물을 거친 <b>간접 영향</b>이 섞여 있어요. 두 생물이 직접 관계인지 판별할 때는 <b>한 시기 뒤</b> 결과를
              근거로 삼으세요.
            </p>
          )}

          {focusId && shown && tab !== "matrix" && tab !== "recovery" && (() => {
            const p = Math.min(period, maxPeriod);
            const im = impact(shown, p);
            const fN = base[focusId];
            const fNow = valueAt(shown, focusId, p);
            const selfTarget = shown.target === focusId;
            return (
              <div className={`focus-watch ${im.focusPct > 0.5 ? "up" : im.focusPct < -0.5 ? "down" : ""}`}>
                <div className="focus-watch-row">
                  <span>
                    <b>🐸 {label(focusId)} 관찰</b>{" "}
                    <span className="muted small">(실험 {String(shown.expNo).padStart(2, "0")} · {periodText(p)})</span>
                  </span>
                  <span>
                    {label(focusId)}: {fN.toLocaleString()} → <b>{fNow.toLocaleString()}</b>{" "}
                    <b className={im.focusPct > 0.5 ? "up" : im.focusPct < -0.5 ? "down" : ""}>({fmtPct(im.focusPct)})</b>
                    {selfTarget && <span className="tag">직접 조작</span>}
                  </span>
                  <span>
                    생태계 흔들림: 나머지 생물 평균 <b>±{Math.round(im.avgShiftPct)}%</b>
                  </span>
                  <span>
                    {BIG_CHANGE_PCT}% 이상 감소: <b className={im.bigDrops.length ? "down" : ""}>{names(im.bigDrops)}</b>
                  </span>
                </div>
                <More label="기록 안내">
                  이 조작은 {label(focusId)}의 회복에 도움이 될까요? 다른 생물에게는 어떤 영향을 주나요? 연구 노트에 <b>가설</b>과 <b>실험 결과</b>로 기록해 보세요.
                </More>
              </div>
            );
          })()}

          {tab === "recovery" && focusId && (
            <div>
              <p className="result-title">
                <b>🐸 {label(focusId)} 회복 작전</b> · 지금까지의 실험이 {label(focusId)}와(과) 생태계 전체에 준 영향
              </p>
              <div className="table-wrap">
                <table className="result-table recovery-table">
                  <thead>
                    <tr>
                      <th>실험</th>
                      <th>조작</th>
                      <th>{label(focusId)} · 한 시기 뒤</th>
                      <th>{label(focusId)} · {maxPeriod}시기 뒤</th>
                      <th>생태계 흔들림</th>
                      <th>{BIG_CHANGE_PCT}% 이상 감소</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exps.map((e) => {
                      const one = impact(e, 1);
                      const last = impact(e, maxPeriod);
                      const good = last.focusPct > 0.5;
                      return (
                        <tr key={e.expNo} className={good ? "row-good" : ""}>
                          <td>{String(e.expNo).padStart(2, "0")}</td>
                          <td>
                            {label(e.target)} {changeLabel(e.changePct)}
                            {e.target === focusId && <span className="tag">직접</span>}
                          </td>
                          <td className={one.focusPct > 0.5 ? "up" : one.focusPct < -0.5 ? "down" : "none"}>{fmtPct(one.focusPct)}</td>
                          <td className={good ? "up" : last.focusPct < -0.5 ? "down" : "none"}>
                            {fmtPct(last.focusPct)} {good && "🌱"}
                          </td>
                          <td>±{Math.round(last.avgShiftPct)}%</td>
                          <td className={last.bigDrops.length ? "down" : ""}>{names(last.bigDrops)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <More label="표 읽는 법 · 생각해 볼 질문">
              <p className="muted small">
                🌱 = {maxPeriod}시기 뒤 {label(focusId)}가 늘어난 조작 · 생태계 흔들림 = {label(focusId)}와 조작한 생물을 뺀 나머지 생물의 평균 변화율(원래 개체 수 대비)
              </p>
              <p className="reflect">
                💬 {label(focusId)}를 늘리는 방법은 몇 가지인가요? 그중 다른 생물을 가장 덜 흔드는 방법은 무엇인가요? 한 시기 뒤와 {maxPeriod}시기 뒤의 결과가
                다르다면 그 이유를 먹이 관계로 설명할 수 있나요?
              </p>
              </More>
            </div>
          )}

          {tab === "result" && shown && (
            <div>
              <p className="result-title">
                <b>실험 {String(shown.expNo).padStart(2, "0")}</b> · {display(shown.target)}의 개체 수를{" "}
                <b className={shown.changePct > 0 ? "up" : "down"}>{changeLabel(shown.changePct)}</b> 바꾸고 {periodText(period)} 관찰
              </p>
              <div className="table-wrap">
                <table className="result-table">
                  <thead>
                    <tr>
                      <th>생물</th>
                      <th>처음</th>
                      <th>{periodText(period)}</th>
                      <th>변화량</th>
                      <th>방향</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.organisms.map((o) => {
                      const b = shown.before[o.id];
                      const a = valueAt(shown, o.id, period);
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

          {tab === "graph" && shown && (
            <div>
              <p className="result-title">
                <b>실험 {String(shown.expNo).padStart(2, "0")}</b> · {display(shown.target)}의 개체 수를{" "}
                <b className={shown.changePct > 0 ? "up" : "down"}>{changeLabel(shown.changePct)}</b> 바꾼 뒤 시간에 따른 개체 수
              </p>
              {shown.series ? (
                <PopulationChart
                  bars={s.organisms.map((o) => ({ id: o.id, label: display(o.id), base: o.N, values: shown.series![o.id] }))}
                  targetId={shown.target}
                  period={Math.min(period, maxPeriod)}
                  maxPeriod={maxPeriod}
                  onPeriod={setPeriod}
                />
              ) : (
                <p className="muted">이 실험은 시기별 기록이 없어요. 실험을 다시 실행해 보세요.</p>
              )}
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
                        const d = dir(e.before[o.id], valueAt(e, o.id, period));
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
              <p className="muted small">
                <b>{periodText(period)}</b> 기준 · 생물별·조작 방향별로 가장 최근 실험만 표시합니다. ▲ 증가 ▼ 감소 – 변화 없음
              </p>
            </div>
          )}

          <details className="log" open>
            <summary>실험 기록 ({exps.length})</summary>
            <ol>
              {[...exps].reverse().map((e) => (
                <li key={e.expNo}>
                  <button className={`link${shown?.expNo === e.expNo && tab !== "matrix" && tab !== "recovery" ? " active" : ""}`} onClick={() => { setViewNo(e.expNo); if (tab === "matrix" || tab === "recovery") setTab("result"); }}>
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
