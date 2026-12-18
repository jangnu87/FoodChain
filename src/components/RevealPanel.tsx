"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import FoodWebGraph from "./FoodWebGraph";
import More from "./More";
import { api, changeLabel, withSubjectParticle, type LongRunResult, type RevealData, type ScenarioState } from "./client";
import { BIG_CHANGE_PCT, fmtPct, impactAt } from "@/lib/recovery";

export const DISCUSSION_TASK =
  "탐구 결과를 바탕으로 생태계의 평형을 고려하여 멸종위기종의 개체 수를 회복시킬 수 있는 방법을 조원들과 의논하고, 그 근거를 제시하시오.";

const optionLabel = (o: LongRunResult["option"]) => (typeof o === "string" ? o : o.label);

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

function Discussion({
  groupId,
  state,
  focusName,
  onSubmitted,
}: {
  groupId: string;
  state: ScenarioState;
  focusName: string;
  onSubmitted: (text: string) => void;
}) {
  const [text, setText] = useState(state.discussions[state.discussions.length - 1] ?? "");
  const [status, setStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">(
    state.discussions.length ? "saved" : "idle",
  );
  const [errMsg, setErrMsg] = useState("");
  const savedRef = useRef(text.trim());
  const latest = useRef(text);
  const onSubmittedRef = useRef(onSubmitted);
  useEffect(() => {
    latest.current = text;
    onSubmittedRef.current = onSubmitted;
  });

  const save = useCallback(async () => {
    const t = latest.current.trim();
    if (t.length < 10 || t === savedRef.current) {
      setStatus((st) => (st === "pending" ? (savedRef.current ? "saved" : "idle") : st));
      return;
    }
    setStatus("saving");
    try {
      const studentName = localStorage.getItem("fw:name") ?? "";
      await api("/api/report", { groupId, scenarioId: state.scenario.id, discussion: t, reflection: "", studentName });
      savedRef.current = t;
      onSubmittedRef.current(t);
      setStatus(latest.current.trim() === t ? "saved" : "pending");
    } catch (e) {
      setErrMsg((e as Error).message);
      setStatus("error");
    }
  }, [groupId, state.scenario.id]);

  useEffect(() => {
    if (text.trim() === savedRef.current) return;
    setStatus("pending");
    const t = setTimeout(save, 2500);
    return () => clearTimeout(t);
  }, [text, save]);

  return (
    <div className="discussion">
      <h3>🗣️ 모둠 토의 과제</h3>
      <blockquote>{DISCUSSION_TASK}</blockquote>
      <More label="토의 가이드 (근거 1·2 · 생태계 평형 · 현실 적용)">
      <ul>
        <li>
          <b>근거 1 · 실험:</b> {focusName}를 늘린 조작은 어떤 실험이었나요? (실험 번호와 개체 수 변화를 인용하세요. &lsquo;🐸 회복 작전&rsquo; 표 참고)
        </li>
        <li>
          <b>근거 2 · 먹이 관계:</b> 그 조작이 {focusName}에게 영향을 준 경로를 먹이 그물의 화살표로 설명할 수 있나요?
        </li>
        <li>
          <b>생태계 평형:</b> 그 방법을 쓰면 다른 생물은 어떻게 되나요? {focusName}만 늘리고 다른 생물이 크게 줄어든다면 좋은 방법일까요?
        </li>
        <li>
          <b>현실 적용:</b> 실제 {focusName} 보전 활동(서식지 복원, 농약 줄이기 등)과 연결해 보고, 교육용 모델과 실제 생태계의 차이도 생각해 보세요.
        </li>
      </ul>
      </More>
      <textarea
        className="memo"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        placeholder={`우리 모둠의 ${focusName} 회복 방안: …\n근거(실험·장기 실행 결과): …\n생태계 평형을 위해 함께 고려할 점: …`}
      />
      <p className="muted small autosave">
        {status === "saving"
          ? "💾 저장 중…"
          : status === "pending"
            ? text.trim().length < 10
              ? "✏️ 10자 이상 적으면 자동으로 저장돼요"
              : "✏️ 입력 중… 잠시 후 자동 저장돼요"
            : status === "saved"
              ? "✅ 자동 저장됨 · 선생님이 바로 확인할 수 있어요"
              : status === "error"
                ? `⚠ 저장 실패: ${errMsg}`
                : "적는 내용은 자동으로 저장되어 선생님께 전달돼요."}
      </p>
    </div>
  );
}

export default function RevealPanel({
  groupId,
  state,
  onLongRun,
  onDiscussion,
  recovery,
}: {
  groupId: string;
  state: ScenarioState;
  onLongRun: (r: LongRunResult) => void;
  onDiscussion: (text: string) => void;
  /** 먹이 그물을 밝힌 뒤에 나오는 D 회복 탐구 카드 */
  recovery?: ReactNode;
}) {
  const reveal = state.reveal!;
  const focus = reveal.focus;
  const s = state.scenario;
  const conservation = Boolean(s.conservation && focus);
  const [opt, setOpt] = useState(conservation ? "custom" : (s.longRunOptions[s.longRunOptions.length - 1]?.key ?? ""));
  const others = reveal.organisms.filter((o) => o.id !== focus?.id);
  const [cTarget, setCTarget] = useState(others[0]?.id ?? "");
  const [cPct, setCPct] = useState(s.allowedChanges[0] ?? -50);
  const nameOf = (id: string) => reveal.organisms.find((o) => o.id === id)?.name.split("(")[0] ?? id;
  const focusName = focus ? nameOf(focus.id) : "D";
  const [prediction, setPrediction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<number>(state.longRuns.length - 1);
  const run = state.longRuns[shown] ?? state.longRuns[state.longRuns.length - 1];

  async function go() {
    setBusy(true);
    setError("");
    try {
      const r = await api<LongRunResult>("/api/longrun", {
        groupId,
        scenarioId: s.id,
        optionKey: opt,
        prediction,
        ...(opt === "custom" ? { target: cTarget, changePct: cPct } : {}),
      });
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
        <h2>{state.solved ? "🎉 먹이 그물의 정체가 밝혀졌습니다!" : "🔓 선생님이 생물의 정체를 공개했습니다"}</h2>
      </header>
      <p>
        {state.solved
          ? `여러분이 실험으로 찾아낸 관계는 실제 ${s.namesPublic ? "연습 생태계" : "한국 농촌 습지(논) 생태계"}의 먹이 그물과 같습니다.`
          : `아래가 실제 ${s.namesPublic ? "연습 생태계" : "한국 농촌 습지(논) 생태계"}의 먹이 그물입니다. 여러분이 그린 관계도와 비교해 보세요.`}
        {!s.namesPublic && " 알파벳 뒤에 숨어 있던 생물의 이름을 확인해 보세요."}
        {conservation && " 먹이 그물을 밝힌 것은 끝이 아니라 시작이에요. 이제 이 관계를 근거로 멸종위기종을 지킬 방법을 찾아봅시다."}
      </p>
      <FoodWebGraph
        nodes={reveal.organisms.map((o) => ({ id: o.id, label: o.label, name: o.name, emoji: o.emoji, level: o.level, highlight: o.id === focus?.id }))}
        relations={reveal.relations}
        layered
        showNames
        title="실제 먹이 그물"
      />
      <More label="생물 정체 표 보기 (라벨 · 생물 · 영양 단계)">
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
      </More>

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

      {recovery}

      {s.longRunOptions.length > 0 && (
        <div className="longrun">
          <h3>
            🔭 장기 실행: {conservation && `${focusName} 회복 전략 시험 · `}
            {withSubjectParticle(focusName)} 사라진다면?
          </h3>
          <More label="장기 실행이란?">
            관계를 찾을 때는 한 시기 뒤의 직접 효과를 근거로 삼았어요. 장기 실행에서는 조작을 유지한 채 30시기까지 계산하므로, 다른 생물을 거치는 <b>간접 효과</b>가
            끝까지 어떻게 퍼지는지 볼 수 있습니다.{" "}
            {conservation && (
              <>
                모둠이 생각한 <b>{focusName} 회복 전략</b>을 시험해 보고,{" "}
              </>
            )}
            실행 전에 먼저 예측을 적어 보세요.
          </More>
          <div className="chip-row">
            {conservation && (
              <button className={`chip${opt === "custom" ? " selected" : ""}`} onClick={() => setOpt("custom")}>
                🌱 회복 전략 직접 설계
              </button>
            )}
            {s.longRunOptions.map((o) => (
              <button key={o.key} className={`chip${opt === o.key ? " selected" : ""}`} onClick={() => setOpt(o.key)}>
                {o.label}
              </button>
            ))}
          </div>
          {opt === "custom" && (
            <div className="strategy-row">
              <select value={cTarget} onChange={(e) => setCTarget(e.target.value)} aria-label="조작할 생물">
                {reveal.organisms.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label} · {o.emoji} {nameOf(o.id)}
                  </option>
                ))}
              </select>
              <span>의 개체 수를</span>
              {s.allowedChanges.map((c) => (
                <button key={c} className={`chip${cPct === c ? " selected" : ""} ${c > 0 ? "plus" : "minus"}`} onClick={() => setCPct(c)}>
                  {changeLabel(c)}
                </button>
              ))}
              <span>로 유지한다면?</span>
            </div>
          )}
          <textarea
            className="memo"
            rows={3}
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
            placeholder={
              opt === "custom"
                ? `예측: 이 전략을 쓰면 ${focusName}는 ___하고, ___은(는) 늘고 ___은(는) 줄어들 것이다. 왜냐하면 …`
                : `예측: ${withSubjectParticle(focusName)} 사라지면 ___은(는) 늘고, ___은(는) 줄어들 것이다. 왜냐하면 …`
            }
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
                <b>[{optionLabel(run.option)}] 우리의 예측:</b> {run.prediction}
              </p>
              <LineChart run={run} reveal={reveal} focusId={focus?.id ?? ""} />
              {conservation && focus && (() => {
                const im = impactAt(
                  run.result.series,
                  Object.fromEntries(reveal.organisms.map((o) => [o.id, o.N])),
                  run.result.target,
                  focus.id,
                  run.result.periods,
                );
                return (
                  <div className={`focus-watch ${im.focusPct > 0.5 ? "up" : im.focusPct < -0.5 ? "down" : ""}`}>
                    <b>🐸 {run.result.periods}시기 뒤 결과</b>
                    <div className="focus-watch-row">
                      <span>
                        {focusName}: <b className={im.focusPct > 0.5 ? "up" : im.focusPct < -0.5 ? "down" : ""}>{fmtPct(im.focusPct)}</b>
                      </span>
                      <span>
                        생태계 흔들림: 나머지 생물 평균 <b>±{Math.round(im.avgShiftPct)}%</b>
                      </span>
                      <span>
                        {BIG_CHANGE_PCT}% 이상 감소: <b className={im.bigDrops.length ? "down" : ""}>{im.bigDrops.map(nameOf).join(", ") || "없음"}</b>
                      </span>
                    </div>
                  </div>
                );
              })()}
              <p className="reflect">
                💬 예측과 실제 결과는 어떻게 달랐나요? 한 시기의 직접 효과와 장기적인 간접 효과는 어떤 점이 다른가요? 이 결과는 교육용 모델의 가정
                아래에서 얻은 것이에요. 실제 생태계라면 무엇이 더 고려되어야 할까요?
              </p>
            </div>
          )}
        </div>
      )}

      {conservation && <Discussion groupId={groupId} state={state} focusName={focusName} onSubmitted={onDiscussion} />}
    </section>
  );
}
