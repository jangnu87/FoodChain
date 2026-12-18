"use client";

import { useState } from "react";
import FoodWebGraph from "./FoodWebGraph";
import { api, type Relation, type RevealData, type ScenarioState, type Submission } from "./client";

function key(r: Relation) {
  return r.type === "eats" ? `e:${r.predator}>${r.prey}` : `c:${[r.a, r.b].sort().join("~")}`;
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
  const [x, setX] = useState("");
  const [kind, setKind] = useState<"eats" | "competes">("eats");
  const [y, setY] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Submission | null>(state.lastSubmission);
  const label = (id: string) => s.organisms.find((o) => o.id === id)?.label ?? id;

  function add() {
    setMsg("");
    if (!x || !y) return setMsg("두 생물을 모두 고르세요.");
    if (x === y) return setMsg("서로 다른 두 생물을 고르세요.");
    const r: Relation = kind === "eats" ? { type: "eats", predator: x, prey: y } : { type: "competes", a: x, b: y };
    const pair = [x, y].sort().join("~");
    if (relations.some((o) => (o.type === "eats" ? [o.predator, o.prey] : [o.a, o.b]).sort().join("~") === pair)) {
      return setMsg("이미 같은 두 생물 사이의 관계가 있어요. 관계는 중첩되지 않으므로 기존 관계를 지운 뒤 추가하세요.");
    }
    if (relations.some((o) => key(o) === key(r))) return setMsg("이미 추가한 관계입니다.");
    setRelations([...relations, r]);
    setX("");
    setY("");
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

  return (
    <section className="card">
      <header className="card-head">
        <h2>🕸️ 먹이 관계도 만들기</h2>
        <span className="muted">실험 결과를 근거로 관계를 하나씩 추가하세요</span>
      </header>

      <div className="builder">
        <select value={x} onChange={(e) => setX(e.target.value)} aria-label="첫 번째 생물">
          <option value="">생물 선택</option>
          {s.organisms.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value as "eats" | "competes")} aria-label="관계">
          <option value="eats">이(가) 먹는다 →</option>
          <option value="competes">와(과) 경쟁한다 ↔</option>
        </select>
        <select value={y} onChange={(e) => setY(e.target.value)} aria-label="두 번째 생물">
          <option value="">생물 선택</option>
          {s.organisms.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <button className="btn" onClick={add}>
          관계 추가
        </button>
      </div>
      {msg && <p className="error">{msg}</p>}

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
              <button className="x" aria-label="삭제" onClick={() => setRelations(relations.filter((o) => key(o) !== key(r)))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">아직 추가한 관계가 없어요. 관계를 추가하면 아래 관계도에 그려집니다.</p>
      )}

      <FoodWebGraph
        nodes={s.organisms.map((o) => ({ id: o.id, label: o.label, name: o.name, emoji: o.emoji }))}
        relations={relations}
        showNames={s.namesPublic}
        title="우리 모둠이 추론한 먹이 관계도"
      />

      <div className="submit-row">
        <button className="btn primary" disabled={busy || relations.length === 0 || state.solved} onClick={submit}>
          {state.solved ? "모든 관계를 밝혔습니다 🎉" : busy ? "확인 중…" : "관계도 제출하고 확인하기"}
        </button>
        <span className="muted small">제출 {state.submissionCount}회</span>
      </div>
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
