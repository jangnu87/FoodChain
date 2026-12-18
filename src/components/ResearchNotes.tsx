"use client";

import { useEffect, useRef, useState } from "react";
import More from "./More";
import { api, changeLabel, type AiMessage, type Experiment, type Memo, type ScenarioState } from "./client";
import { BIG_CHANGE_PCT, fmtPct, impactAt } from "@/lib/recovery";

const LEVEL_NAME: Record<number, string> = { 1: "자기 점검", 2: "대안 가설·실험 설계", 3: "구체적 실험 안내" };

export function MemoPad({
  groupId,
  state,
  draft,
  setDraft,
  linked,
  setLinked,
  onSaved,
}: {
  groupId: string;
  state: ScenarioState;
  draft: string;
  setDraft: (v: string) => void;
  linked: number[];
  setLinked: (v: number[]) => void;
  onSaved: (m: Memo) => void;
}) {
  const s = state.scenario;
  const [status, setStatus] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const saved = state.memo;
  const dirty = (saved?.content ?? "") !== draft || JSON.stringify(saved?.linkedExperiments ?? []) !== JSON.stringify(linked);
  const label = (id: string) => s.organisms.find((o) => o.id === id)?.label ?? id;
  const areaRef = useRef<HTMLTextAreaElement>(null);

  async function save() {
    setStatus("저장 중…");
    try {
      const m = await api<Memo>("/api/memo", { groupId, scenarioId: s.id, content: draft, linkedExperiments: linked });
      onSaved(m);
      setStatus(`버전 ${m.version} 저장됨`);
    } catch (e) {
      setStatus((e as Error).message);
    }
  }

  function insert(text: string) {
    const el = areaRef.current;
    const pos = el ? el.selectionStart : draft.length;
    const next = draft.slice(0, pos) + text + draft.slice(pos);
    setDraft(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos + text.length, pos + text.length);
    });
  }

  const last = state.experiments[state.experiments.length - 1];
  const focusId = s.conservation ? s.focusId : null;
  const F = focusId ? label(focusId) : "";

  function resultLine(e: Experiment) {
    const base = Object.fromEntries(s.organisms.map((o) => [o.id, o.N]));
    const series = e.series ?? Object.fromEntries(s.organisms.map((o) => [o.id, [e.after[o.id], e.after[o.id]]]));
    const end = Object.values(series)[0].length - 1;
    const one = impactAt(series, base, e.target, focusId!, 1);
    const fin = impactAt(series, base, e.target, focusId!, end);
    const drops = fin.bigDrops.map(label).join(", ") || "없음";
    return (
      `[실험 ${e.expNo} 결과] ${label(e.target)} ${changeLabel(e.changePct)} → ${F} 한 시기 뒤 ${fmtPct(one.focusPct)}, ${end}시기 뒤 ${fmtPct(fin.focusPct)}` +
      ` / 생태계 흔들림 ±${Math.round(fin.avgShiftPct)}% (${BIG_CHANGE_PCT}% 이상 감소: ${drops})\n→ 가설과 비교: `
    );
  }

  return (
    <section className="card">
      <header className="card-head">
        <h2>📝 연구 노트</h2>
        <span className="muted small">{saved ? `버전 ${saved.version}` : "저장된 메모 없음"}</span>
      </header>
      <div className="chip-row small">
        <button className="chip" onClick={() => insert("(  )을(를) 늘리면 (  )이(가) ________.\n")}>
          + 명제 틀
        </button>
        {last && (
          <button
            className="chip"
            onClick={() => insert(`[실험 ${last.expNo}] ${label(last.target)}을(를) ${changeLabel(last.changePct)} 바꾸었더니 `)}
          >
            + 최근 실험 인용
          </button>
        )}
        <button className="chip" onClick={() => insert("→ 추론: ")}>
          + 추론
        </button>
        {focusId && (
          <>
            <button className="chip" onClick={() => insert(`[가설] (  )을(를) 늘리면/줄이면 ${F}가 ________ 것이다. 왜냐하면 ________.\n`)}>
              + 가설
            </button>
            {last && (
              <button className="chip" onClick={() => insert(resultLine(last))}>
                + 실험 결과({F}·생태계)
              </button>
            )}
            <button
              className="chip"
              onClick={() => insert(`[${F} 회복 아이디어] (  )을(를) ________하면 ${F}가 늘어날 것이다. 단, 생태계 평형을 위해 ________도 함께 고려해야 한다.\n`)}
            >
              + {F} 회복 아이디어
            </button>
          </>
        )}
      </div>
      <textarea
        ref={areaRef}
        className="memo"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={
          focusId
            ? `예) A를 늘리면 B가 줄어든다. → 추론: …\n[가설] ○를 줄이면 ${F}가 늘어날 것이다. 왜냐하면 …\n[실험 결과] ${F} +○%, 생태계 흔들림 ±○%\n\n먹이 관계를 밝히면서 ${F}를 회복시킬 방법도 가설 → 실험 → 결과 순서로 기록해 보세요.`
            : "예) A를 늘리면 B가 줄어든다.\n예) B를 늘리면 A가 늘어난다.\n→ 추론: 두 실험을 함께 보면 …\n\n실험 결과, 명제, 추론 근거를 자유롭게 적어 보세요."
        }
        rows={7}
      />
      {state.experiments.length > 0 && (
        <div className="link-exps">
          <span className="muted small">근거 실험 연결:</span>
          {state.experiments.map((e) => (
            <label key={e.expNo} className={`mini${linked.includes(e.expNo) ? " on" : ""}`}>
              <input
                type="checkbox"
                checked={linked.includes(e.expNo)}
                onChange={(ev) => setLinked(ev.target.checked ? [...linked, e.expNo].sort((a, b) => a - b) : linked.filter((n) => n !== e.expNo))}
              />
              {e.expNo}
            </label>
          ))}
        </div>
      )}
      <div className="submit-row">
        <button className="btn" onClick={save} disabled={!dirty || !draft.trim()}>
          메모 저장
        </button>
        <span className="muted small">{dirty ? "저장되지 않은 변경 사항이 있어요" : status}</span>
        {state.memoVersions.length > 1 && (
          <button className="link small" onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? "이전 버전 닫기" : `이전 버전 보기 (${state.memoVersions.length})`}
          </button>
        )}
      </div>
      {showHistory && (
        <ol className="history">
          {[...state.memoVersions].reverse().map((m) => (
            <li key={m.version}>
              <div className="muted small">
                버전 {m.version}
                {m.createdAt ? ` · ${new Date(m.createdAt).toLocaleTimeString("ko-KR")}` : ""}
                {m.linkedExperiments.length ? ` · 근거 실험 ${m.linkedExperiments.join(", ")}` : ""}
              </div>
              <pre>{m.content}</pre>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function AiPanel({
  groupId,
  state,
  hintCap,
  aiMode,
  memo,
  onAi,
  ensureMemoSaved,
}: {
  groupId: string;
  state: ScenarioState;
  hintCap: number;
  aiMode: "llm" | "rule";
  memo: string;
  onAi: (m: AiMessage) => void;
  ensureMemoSaved: () => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const msgs = state.ai;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [msgs.length]);

  async function ask(kind: "feedback" | "help", message = "", wantMore = false) {
    setBusy(true);
    setError("");
    try {
      if (kind === "feedback") await ensureMemoSaved();
      const r = await api<AiMessage>("/api/ai", { groupId, scenarioId: state.scenario.id, kind, memo, message, wantMore });
      onAi(r);
      if (kind === "help") setInput("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const lastLevel = msgs.length ? msgs[msgs.length - 1].level : 0;

  return (
    <section className="card ai">
      <header className="card-head">
        <h2>🤖 AI 탐구 도우미</h2>
        <span className={`badge ${aiMode}`} title={aiMode === "llm" ? "외부 AI API 연결됨" : "API 미등록: 규칙 기반 소크라테스식 발문"}>
          {aiMode === "llm" ? "외부 AI" : "데모 모드"}
        </span>
      </header>
      <More label="AI 도우미 안내">
        AI는 정답을 알려 주지 않아요. 질문을 통해 여러분이 스스로 근거를 점검하도록 돕습니다. (힌트 단계 상한: {hintCap}단계)
      </More>
      <div className="chat">
        {msgs.length === 0 && <p className="muted">메모를 쓴 뒤 &lsquo;메모 피드백 받기&rsquo;를 누르거나, 막히는 점을 질문해 보세요.</p>}
        {msgs.map((m, i) => (
          <div key={i} className="turn">
            <div className="bubble me">{m.kind === "feedback" ? "📝 메모 피드백을 요청했어요." : m.input}</div>
            <div className={`bubble bot${m.mismatch ? " warn" : ""}`}>
              <div className="bubble-meta">
                {m.diagnosis} · {m.level}단계 {LEVEL_NAME[m.level]}
                {m.mismatch && " · ⚠ 실험 기록과 확인 필요"}
              </div>
              {m.question}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {error && <p className="error">{error}</p>}
      <div className="chip-row">
        <button className="btn" disabled={busy || !memo.trim()} onClick={() => ask("feedback")}>
          메모 피드백 받기
        </button>
        <button
          className="btn ghost"
          disabled={busy || msgs.length === 0 || lastLevel >= hintCap}
          onClick={() => ask("help", "조금 더 구체적인 도움이 필요해요.", true)}
          title={lastLevel >= hintCap ? "선생님이 정한 최대 힌트 단계에 도달했어요" : ""}
        >
          더 구체적인 도움
        </button>
      </div>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim()) ask("help", input.trim());
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="AI에게 질문하기 (예: 다음에 어떤 실험을 해야 할까?)" maxLength={500} />
        <button className="btn primary" disabled={busy || !input.trim()}>
          {busy ? "…" : "질문"}
        </button>
      </form>
    </section>
  );
}
