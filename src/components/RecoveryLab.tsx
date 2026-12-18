"use client";
// 멸종위기종 D 회복 탐구 카드 (4계층). 가설 → 검증 실험 → 결과(자동) → 결론을 기록해 DB에 저장한다.
import { useState } from "react";
import { BIG_CHANGE_PCT, fmtPct, impactAt } from "@/lib/recovery";
import More from "./More";
import { api, changeLabel, type Experiment, type RecoveryLog, type ScenarioState } from "./client";

const VERDICTS = [
  { key: "support", label: "⭕ 가설이 맞았다" },
  { key: "reject", label: "❌ 가설이 틀렸다" },
  { key: "more", label: "🔁 더 실험이 필요하다" },
] as const;

function resultOf(e: Experiment, focusId: string) {
  if (!e.series) return null;
  const periods = (e.series[focusId]?.length ?? 1) - 1;
  const im = impactAt(e.series, e.before, e.target, focusId, periods);
  return { periods, before: e.before[focusId], after: e.series[focusId]?.[periods] ?? e.after[focusId], ...im };
}

export default function RecoveryLab({
  groupId,
  state,
  onSaved,
}: {
  groupId: string;
  state: ScenarioState;
  onSaved: (log: RecoveryLog) => void;
}) {
  const s = state.scenario;
  const focusId = s.focusId!;
  const label = (id: string) => s.organisms.find((o) => o.id === id)?.label ?? id;
  const F = label(focusId);
  const exps = state.experiments.filter((e) => e.target !== focusId);
  const [hypothesis, setHypothesis] = useState("");
  const [expNo, setExpNo] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const picked = exps.find((e) => e.expNo === expNo) ?? null;
  const res = picked ? resultOf(picked, focusId) : null;
  const helpful = new Set(
    exps.filter((e) => (resultOf(e, focusId)?.focusPct ?? 0) > 0.5).map((e) => `${e.target}${e.changePct}`),
  );
  const logs = state.recoveryLogs ?? [];

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const log = await api<RecoveryLog>("/api/recovery", {
        groupId,
        scenarioId: s.id,
        hypothesis,
        expNo,
        verdict,
        studentName: localStorage.getItem("fw:name") ?? "",
      });
      onSaved(log);
      setHypothesis("");
      setExpNo(null);
      setVerdict(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card recovery-lab">
      <header className="card-head">
        <h2>🐸 멸종위기종 {F} 회복 탐구</h2>
        <span className="pill">
          {F}가 늘어난 조작 {helpful.size}개 발견{helpful.size > 0 && " 🌱"} · 기록 {logs.length}개
        </span>
      </header>
      <p className="rl-lead">
        먹이 그물을 밝혀냈어요! 이제 이 관계를 근거로 <b>어떤 생물을 바꾸면 멸종위기종 {F}가 늘어나는지</b> 가설 → 실험 → 결론
        순서로 탐구해 보세요. 실험은 아래 시뮬레이터에서 할 수 있어요. (기록은 선생님께 자동으로 전달돼요)
      </p>

      <div className="rl-form">
        <label className="rl-step">
          <span>① 가설</span>
          <textarea
            rows={2}
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder={`예) ○를 줄이면 ${F}가 늘어날 것이다. 왜냐하면 ○가 ${F}를 먹기 때문이다.`}
          />
        </label>
        <label className="rl-step">
          <span>② 검증한 실험</span>
          {exps.length === 0 ? (
            <span className="muted small">위에서 {F}가 아닌 다른 생물의 개체 수를 바꾸는 실험을 먼저 해 보세요.</span>
          ) : (
            <select value={expNo ?? ""} onChange={(e) => setExpNo(e.target.value ? Number(e.target.value) : null)}>
              <option value="">실험을 고르세요</option>
              {[...exps].reverse().map((e) => (
                <option key={e.expNo} value={e.expNo}>
                  실험 #{e.expNo}: {label(e.target)} {changeLabel(e.changePct)}
                </option>
              ))}
            </select>
          )}
        </label>
        {res && (
          <div className="rl-step">
            <span>③ 결과 (자동)</span>
            <div className={`rl-result ${res.focusPct > 0.5 ? "up" : res.focusPct < -0.5 ? "down" : ""}`}>
              {res.periods}시기 뒤 {F}: {res.before.toLocaleString()} → <b>{res.after.toLocaleString()}마리</b>{" "}
              <b>({fmtPct(res.focusPct)})</b> · 생태계 흔들림 ±{Math.round(res.avgShiftPct)}%
              {res.bigDrops.length > 0 && (
                <> · {BIG_CHANGE_PCT}% 이상 줄어든 생물: {res.bigDrops.map(label).join(", ")}</>
              )}
            </div>
          </div>
        )}
        <div className="rl-step">
          <span>④ 결론</span>
          <div className="chip-row small">
            {VERDICTS.map((v) => (
              <button
                key={v.key}
                type="button"
                className={`chip${verdict === v.key ? " selected" : ""}`}
                onClick={() => setVerdict(v.key)}
              >
                {v.label}
              </button>
            ))}
            <button
              className="btn primary"
              disabled={busy || hypothesis.trim().length < 5 || !expNo || !verdict}
              onClick={() => void save()}
            >
              기록 저장
            </button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
      </div>

      {logs.length > 0 && (
        <ol className="rl-logs">
          {logs.map((l, i) => (
            <li key={i}>
              <div>
                <b>가설</b> {l.hypothesis}
              </div>
              <div className="small">
                실험 #{l.expNo} ({label(l.target)} {changeLabel(l.changePct)}) →{" "}
                <span className={l.focusPct > 0.5 ? "up" : l.focusPct < -0.5 ? "down" : ""}>
                  {F} {fmtPct(l.focusPct)}
                </span>{" "}
                · 흔들림 ±{Math.round(l.avgShiftPct)}% → <b>{l.verdictText}</b>
                {l.studentName ? <span className="muted"> · {l.studentName}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      )}
      <More label="좋은 가설을 세우는 법">
        먹이 관계를 떠올려 보세요. {F}를 먹는 생물이 줄면? {F}의 먹이가 늘면?
        그리고 {F}가 늘어나는 동안 <b>다른 생물이 크게 줄어들지는 않는지</b>(생태계 평형)도 함께 확인해 보세요.
      </More>
    </section>
  );
}
