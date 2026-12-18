"use client";

import { useState } from "react";
import FoodWebBoard, { type BoardLayout, type DrawMode } from "./FoodWebBoard";
import More from "./More";
import { api, type Relation, type RevealData, type ScenarioState, type Submission } from "./client";

function key(r: Relation) {
  return r.type === "eats" ? `e:${r.predator}>${r.prey}` : `c:${[r.a, r.b].sort().join("~")}`;
}

const endA = (r: Relation) => (r.type === "eats" ? r.predator : r.a);
const endB = (r: Relation) => (r.type === "eats" ? r.prey : r.b);

const layoutKey = (g: string, s: string) => `fw:layout:${g}:${s}`;
const DEMO_PW = "fw:demo-pw";

function loadLayout(groupId: string, scenarioId: string, count: number, ids: string[]): BoardLayout {
  const empty: BoardLayout = Array.from({ length: count }, () => []);
  if (typeof window === "undefined") return empty;
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey(groupId, scenarioId)) ?? "null");
    if (!Array.isArray(saved) || saved.length !== count) return empty;
    const seen = new Set<string>();
    return saved.map((row: unknown) =>
      (Array.isArray(row) ? row : []).filter((id): id is string => typeof id === "string" && ids.includes(id) && !seen.has(id) && !!seen.add(id)),
    );
  } catch {
    return empty;
  }
}

export default function RelationBuilder({
  groupId,
  state,
  relations,
  setRelations,
  onChecked,
}: {
  groupId: string;
  state: ScenarioState;
  relations: Relation[];
  setRelations: (r: Relation[]) => void;
  onChecked: (r: Submission & { reveal: RevealData | null }) => void;
}) {
  const s = state.scenario;
  const layerCount = s.layerCount ?? 3;
  const [layers, setLayersState] = useState<BoardLayout>(() =>
    loadLayout(groupId, s.id, layerCount, s.organisms.map((o) => o.id)),
  );
  const [mode, setMode] = useState<DrawMode>("off");
  const [picked, setPicked] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoPw, setDemoPw] = useState("");
  const [demoErr, setDemoErr] = useState("");
  const [result, setResult] = useState<Submission | null>(state.lastSubmission);
  const label = (id: string) => s.organisms.find((o) => o.id === id)?.label ?? id;
  const placed = new Set(layers.flat());

  function setLayers(l: BoardLayout) {
    setLayersState(l);
    localStorage.setItem(layoutKey(groupId, s.id), JSON.stringify(l));
  }

  function toggleMode(m: DrawMode) {
    setMsg("");
    setPicked(null);
    setMode(mode === m ? "off" : m);
  }

  function add(x: string, y: string, kind: "eats" | "competes") {
    const r: Relation = kind === "eats" ? { type: "eats", predator: x, prey: y } : { type: "competes", a: x, b: y };
    const pair = [x, y].sort().join("~");
    if (relations.some((o) => (o.type === "eats" ? [o.predator, o.prey] : [o.a, o.b]).sort().join("~") === pair)) {
      return setMsg("이미 같은 두 생물 사이의 관계가 있어요. 관계는 중첩되지 않으므로 기존 관계를 지운 뒤 다시 그리세요.");
    }
    setRelations([...relations, r]);
  }

  function pick(id: string) {
    if (mode === "off") return;
    setMsg("");
    if (!placed.has(id)) return setMsg("먼저 생물을 관계도 판 안으로 끌어다 놓은 뒤 화살표를 그리세요.");
    if (!picked) return setPicked(id);
    if (picked === id) return setPicked(null);
    add(picked, id, mode);
    setPicked(null);
  }

  async function submit() {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<Submission & { reveal: RevealData | null }>("/api/check", { groupId, scenarioId: s.id, relations });
      setResult(r);
      onChecked(r);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** 시연 발표용: 교사 비밀번호(탭당 한 번)를 확인한 뒤 정답 관계도를 채우고 다음 단계로 넘어간다. */
  // window.prompt는 일부 브라우저(앱 내장 브라우저 등)에서 막혀 있어 화면 안 입력칸을 쓴다.
  async function demoSolve(input?: string) {
    const pw = (input ?? sessionStorage.getItem(DEMO_PW) ?? "").trim();
    if (!pw) {
      setDemoOpen(true);
      setDemoErr("");
      return;
    }
    setBusy(true);
    setMsg("");
    setDemoErr("");
    try {
      const r = await api<Submission & { reveal: RevealData | null; relations: Relation[] }>("/api/demo-solve", {
        groupId,
        scenarioId: s.id,
        password: pw,
      });
      sessionStorage.setItem(DEMO_PW, pw);
      setDemoOpen(false);
      setDemoPw("");
      setMode("off");
      setPicked(null);
      if (r.reveal) {
        const orgs = r.reveal.organisms;
        setLayers(Array.from({ length: layerCount }, (_, i) => orgs.filter((o) => Math.min(o.level, layerCount) === i + 1).map((o) => o.id)));
      }
      setRelations(r.relations);
      setResult(r);
      onChecked(r);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      sessionStorage.removeItem(DEMO_PW);
      setDemoOpen(true);
      setDemoPw("");
      setDemoErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <header className="card-head">
        <h2>🕸️ 먹이 관계도 만들기</h2>
        <More label="사용 방법">
          생물을 영양 단계별로 배치하고 화살표로 관계를 그리세요.
          <br />
          생물을 끌어서 판 안에 놓으세요. 같은 높이에 놓은 생물은 같은 영양 단계로 정렬됩니다.
          <br />
          <span className="legend-eats">→ 화살표: 먹이 → 포식자 (에너지가 이동하는 방향)</span>
          {s.allowCompetition && <span className="legend-competes"> · - - 점선: 경쟁 관계</span>}
        </More>
      </header>

      <div className="builder">
        <button className={`btn${mode === "eats" ? " primary" : ""}`} onClick={() => toggleMode("eats")} disabled={state.solved}>
          {mode === "eats" ? "✔ 그리기 끝내기" : "✏️ 관계도 그리기"}
        </button>
        {s.allowCompetition && (
          <button className={`btn${mode === "competes" ? " primary" : ""}`} onClick={() => toggleMode("competes")} disabled={state.solved}>
            {mode === "competes" ? "✔ 그리기 끝내기" : "↔ 경쟁 관계 그리기"}
          </button>
        )}
        <span className="muted small">
          {mode === "off"
            ? "생물을 판 안으로 끌어다 놓으세요."
            : mode === "eats"
              ? picked
                ? `${label(picked)}이(가) 먹는 생물(먹이)을 클릭하세요. (같은 생물을 다시 누르면 취소)`
                : "먹는 생물(포식자)을 먼저 클릭하고, 그다음 먹히는 생물(먹이)을 클릭하세요."
              : picked
                ? `${label(picked)}와(과) 경쟁하는 생물을 클릭하세요.`
                : "경쟁 관계인 두 생물을 차례로 클릭하세요."}
        </span>
      </div>
      {msg && <p className="error">{msg}</p>}

      <FoodWebBoard
        nodes={s.organisms.map((o) => ({ id: o.id, label: o.label, emoji: s.namesPublic ? o.emoji : undefined }))}
        layers={layers}
        setLayers={setLayers}
        relations={relations}
        mode={mode}
        picked={picked}
        onPick={pick}
        disabled={state.solved}
      />
      {relations.length > 0 ? (
        <ul className="rel-list">
          {relations.map((r) => (
            <li key={key(r)}>
              {r.type === "eats" ? (
                <>
                  <b>{label(r.predator)}</b>이(가) <b>{label(r.prey)}</b>을(를) 먹는다
                </>
              ) : (
                <>
                  <b>{label(r.a)}</b>와(과) <b>{label(r.b)}</b>은(는) 경쟁한다
                </>
              )}
              {(!placed.has(endA(r)) || !placed.has(endB(r))) && <span className="muted small">(판 밖)</span>}
              <button className="x" aria-label="삭제" onClick={() => setRelations(relations.filter((o) => key(o) !== key(r)))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">아직 그린 관계가 없어요. (→ 화살표: 먹이 → 포식자)</p>
      )}

      <div className="submit-row">
        <button className="btn primary" disabled={busy || relations.length === 0 || state.solved} onClick={submit}>
          {state.solved ? "모든 관계를 밝혔습니다 🎉" : busy ? "확인 중…" : "관계도 제출하고 확인하기"}
        </button>
        <span className="muted small">제출 {state.submissionCount}회</span>
        {!state.solved && (
          <button className="link small demo-btn" disabled={busy} onClick={() => demoSolve()} title="시연 발표용 · 교사 비밀번호 필요">
            🎬 정답 보기 (시연용)
          </button>
        )}
      </div>
      {demoOpen && !state.solved && (
        <div className="demo-form">
          <span className="small">🎬 시연용 정답 보기 · 교사 비밀번호</span>
          <input
            type="password"
            autoFocus
            value={demoPw}
            onChange={(e) => setDemoPw(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && demoPw.trim() && !busy) demoSolve(demoPw);
            }}
            placeholder="교사 비밀번호"
            aria-label="교사 비밀번호"
          />
          <button className="btn primary" type="button" disabled={busy || !demoPw.trim()} onClick={() => demoSolve(demoPw)}>
            {busy ? "확인 중…" : "정답 보기"}
          </button>
          <button className="link small" type="button" onClick={() => setDemoOpen(false)}>
            취소
          </button>
          {demoErr && <span className="error small">{demoErr}</span>}
        </div>
      )}
      {result && !state.solved && (
        <div className={`check ${result.isCorrect ? "ok" : "no"}`}>
          {result.isCorrect ? (
            <b>모든 먹이 관계를 정확히 밝혀냈습니다!</b>
          ) : (
            <>
              <b>아직 완성되지 않았어요.</b> 맞은 관계 {result.correctCount}개 · 틀린 관계 {result.wrongCount}개 · 빠진 관계{" "}
              {result.missingCount}개
              <div className="muted small">어떤 관계가 틀렸는지는 알려 주지 않아요. 실험 기록을 근거로 다시 점검해 보세요.</div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
