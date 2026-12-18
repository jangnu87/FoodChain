"use client";
import Link from "next/link";

import { useCallback, useEffect, useState } from "react";
import Simulator from "@/components/Simulator";
import RelationBuilder from "@/components/RelationBuilder";
import { AiPanel, MemoPad } from "@/components/ResearchNotes";
import RevealPanel from "@/components/RevealPanel";
import {
  api,
  MODEL_ASSUMPTIONS,
  type GroupState,
  type Memo,
  type Relation,
  type ScenarioState,
} from "@/components/client";

const LS_GROUP = "fw:group";
const LS_NAME = "fw:name";
const relKey = (g: string, s: string) => `fw:rels:${g}:${s}`;

function Assumptions({ compact = false }: { compact?: boolean }) {
  const a = MODEL_ASSUMPTIONS;
  return (
    <div className={`assumptions${compact ? " compact" : ""}`}>
      <p>{a.intro}</p>
      <p>{a.lead}</p>
      <ol>
        {a.conditions.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <p>{a.purpose}</p>
      <p>{a.teacher}</p>
      <p className="caveat">⚠ {a.caveat}</p>
    </div>
  );
}

function JoinScreen({ onJoined }: { onJoined: (g: GroupState) => void }) {
  const [studentId, setStudentId] = useState("");
  const [groupNo, setGroupNo] = useState("");
  const [studentName, setStudentName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const g = await api<GroupState>("/api/join", {
        studentId,
        groupNo: Number(groupNo),
        studentName,
      });
      localStorage.setItem(
        LS_NAME,
        `${studentId} ${studentName.replace(/\s+/g, " ").trim().slice(0, 20)}`,
      );
      onJoined(g);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="join">
      <div className="join-card">
        <div className="join-emoji">🕸️🔍</div>
        <h1>미지의 먹이 그물을 찾아라</h1>
        <p className="muted">
          명제와 증거로 먹이 관계를 추론하는 수학·과학 융합 탐구
        </p>
        <form onSubmit={join}>
          <label>
            학번{" "}
            <span className="muted small">(예: 1학년 3반 13번이면 10313)</span>
            <input
              value={studentId}
              onChange={(e) =>
                setStudentId(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))
              }
              placeholder="예: 10313"
              inputMode="numeric"
              pattern="[1-6][0-9]{4}"
              title="학년(1자리)·반(2자리)·번호(2자리) 다섯 자리 숫자"
              required
              autoFocus
            />
          </label>
          <label>
            조 번호
            <input
              value={groupNo}
              onChange={(e) =>
                setGroupNo(e.target.value.replace(/[^0-9]/g, ""))
              }
              placeholder="예: 3"
              inputMode="numeric"
              required
            />
          </label>
          <label>
            이름
            <input
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="예: 김민지"
              maxLength={20}
              autoComplete="name"
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button
            className="btn primary big"
            disabled={
              busy || studentId.length !== 5 || !groupNo || !studentName.trim()
            }
          >
            {busy ? "입장 중…" : "탐구 시작하기"}
          </button>
        </form>
        <Link className="muted small" href="/teacher">
          교사용 대시보드 →
        </Link>
      </div>
    </main>
  );
}

function Briefing({
  state,
  groupNo,
  studentName,
  onStart,
}: {
  state: ScenarioState;
  groupNo: number;
  studentName: string;
  onStart: (sid: string) => void;
}) {
  const s = state.scenario;
  return (
    <main className="briefing">
      <div className="briefing-card">
        <span className="pill">
          {groupNo}조{studentName ? ` · ${studentName}` : ""} · 2차시 · 본 탐구
        </span>
        <h1 className="mission-title">🚨 {s.missionTitle}</h1>
        {s.mission.slice(0, -1).map((m) => (
          <p key={m} className="mission-text">
            {m}
          </p>
        ))}
        <p className="mission-text">
          여러분은 이제 생태 조사 연구원입니다. 정체를 알 수 없는 생물들의 개체
          수를 한 번에 하나씩 조절해 보고, 다른 생물의 반응을 근거로 먹이 관계를
          나타내 봅시다! 먹이 그물 완성은 끝이 아니라, D를 지키기 위한
          출발점입니다. 아래 세 단계로 탐구합니다.
        </p>
        <ol className="goal-steps brief">
          <li>
            <b>① 먹이 관계 밝히기</b>
            <span>한 번에 한 생물만 조작하고 반응을 근거로 관계도 완성</span>
          </li>
          <li>
            <b>② D 회복 방법 실험</b>
            <span>
              어떤 조작이 D를 늘리는지, 생태계 전체는 어떻게 변하는지 가설 →
              실험 → 결과를 연구 노트에 기록
            </span>
          </li>
          <li>
            <b>③ 정체 공개 · 모둠 토의</b>
            <span>실제 생물을 확인하고 D 보전 방안을 근거와 함께 제시</span>
          </li>
        </ol>
        <h2>📐 이 시뮬레이터의 약속 (모델의 가정)</h2>
        <Assumptions />
        <h2>🧭 탐구할 생태계 고르기</h2>
        <div className="level-choice">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              className={`level-card${l.id === "main3" ? " recommended" : ""}`}
              onClick={() => onStart(l.id)}
            >
              <b>{l.title}</b>
              <span>{l.desc}</span>
            </button>
          ))}
        </div>
        <p className="muted small">
          탐구 중에도 위쪽 탭에서 다른 생태계로 바꿀 수 있어요.
        </p>
      </div>
    </main>
  );
}

const LEVELS = [
  {
    id: "main3",
    title: "🌱 3계층 · 기본",
    desc: "생물 A~F (6종) · 생산자 3 - 1차 소비자 2 - 2차 소비자 1",
  },
  {
    id: "main",
    title: "🌳 4계층 · 도전",
    desc: "생물 A~J (10종) · 최종 소비자까지 이어지는 복잡한 먹이 그물",
  },
];

const TABS = [
  { id: "practice", label: "1차시 연습" },
  { id: "main3", label: "2차시 3계층" },
  { id: "main", label: "2차시 4계층" },
];

interface ReportSummary {
  experimentCount: number;
  memoVersions: number;
  aiCount: number;
  submissionCount: number;
  solved: boolean;
}

function ReportPanel({
  groupId,
  state,
  onSubmitted,
}: {
  groupId: string;
  state: ScenarioState;
  onSubmitted: () => void;
}) {
  const [reflection, setReflection] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ReportSummary | null>(null);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const studentName = localStorage.getItem(LS_NAME) ?? "";
      const r = await api<{ summary: ReportSummary }>("/api/report", {
        groupId,
        scenarioId: state.scenario.id,
        reflection,
        studentName,
      });
      setDone(r.summary);
      onSubmitted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <header className="card-head">
        <h2>📤 선생님께 리포트 제출</h2>
        <span className="muted small">제출 {state.reportCount}회</span>
      </header>
      <p className="muted small">
        실험 기록, 메모 변화, AI와의 대화, 관계도 제출 결과가 자동으로 정리되어
        함께 제출됩니다. 탐구를 돌아보며 한두 문장을 덧붙여 주세요.
      </p>
      <textarea
        className="memo"
        rows={3}
        value={reflection}
        onChange={(e) => setReflection(e.target.value)}
        placeholder="예) 한 방향 실험만으로는 포식 관계와 경쟁 관계를 구분할 수 없다는 것을 알게 되었다. …"
      />
      <div className="submit-row">
        <button className="btn primary" disabled={busy} onClick={submit}>
          {busy ? "제출 중…" : "리포트 제출"}
        </button>
        {error && <span className="error">{error}</span>}
      </div>
      {done && (
        <div className="check ok">
          제출 완료! 실험 {done.experimentCount}회 · 메모 {done.memoVersions}개
          버전 · AI 대화 {done.aiCount}회 · 관계도 제출 {done.submissionCount}회
          · {done.solved ? "먹이 관계 해결 ✅" : "진행 중"}
        </div>
      )}
    </section>
  );
}

function applyMemo(s: ScenarioState, m: Memo): ScenarioState {
  const exists = s.memoVersions.some((v) => v.version === m.version);
  return {
    ...s,
    memo: m,
    memoVersions: exists ? s.memoVersions : [...s.memoVersions, m],
  };
}

export default function Home() {
  const [phase, setPhase] = useState<"loading" | "join" | "brief" | "work">(
    "loading",
  );
  const [gs, setGs] = useState<GroupState | null>(null);
  const [sid, setSid] = useState("main3");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [linked, setLinked] = useState<Record<string, number[]>>({});
  const [rels, setRels] = useState<Record<string, Relation[]>>({});
  const [showRules, setShowRules] = useState(false);
  const [studentName, setStudentName] = useState("");

  const adopt = useCallback((g: GroupState, resumed: boolean) => {
    setGs(g);
    setStudentName(localStorage.getItem(LS_NAME) ?? "");
    localStorage.setItem(LS_GROUP, g.group.id);
    const d: Record<string, string> = {};
    const l: Record<string, number[]> = {};
    const r: Record<string, Relation[]> = {};
    for (const [id, st] of Object.entries(g.scenarios)) {
      d[id] = st.memo?.content ?? "";
      l[id] = st.memo?.linkedExperiments ?? [];
      let saved: Relation[] | null = null;
      try {
        saved = JSON.parse(
          localStorage.getItem(relKey(g.group.id, id)) ?? "null",
        );
      } catch {
        saved = null;
      }
      r[id] =
        saved ??
        (Array.isArray(st.lastSubmission?.relations)
          ? (st.lastSubmission.relations as Relation[])
          : []);
    }
    setDrafts(d);
    setLinked(l);
    setRels(r);
    const anyActivity = Object.values(g.scenarios).some(
      (st) => st.experiments.length > 0,
    );
    if (resumed) {
      const active = ["main", "main3", "practice"].find(
        (id) => (g.scenarios[id]?.experiments.length ?? 0) > 0,
      );
      if (active) setSid(active);
    }
    setPhase(resumed && anyActivity ? "work" : "brief");
  }, []);

  useEffect(() => {
    const id = localStorage.getItem(LS_GROUP);
    const p = id
      ? api<GroupState>(`/api/group?groupId=${encodeURIComponent(id)}`)
      : Promise.reject(new Error("no group"));
    p.then((g) => adopt(g, true)).catch(() => {
      localStorage.removeItem(LS_GROUP);
      setPhase("join");
    });
  }, [adopt]);

  const classRevealed = gs?.classRevealed ?? false;
  const pollGroupId = phase === "work" ? gs?.group.id : undefined;
  useEffect(() => {
    if (!pollGroupId || classRevealed) return;
    const t = setInterval(async () => {
      try {
        const lite = await api<{ classRevealed: boolean }>(
          `/api/group?groupId=${encodeURIComponent(pollGroupId)}&lite=1`,
        );
        if (!lite.classRevealed) return;
        const full = await api<GroupState>(
          `/api/group?groupId=${encodeURIComponent(pollGroupId)}`,
        );
        setGs((g) => {
          if (!g) return g;
          const scenarios = { ...g.scenarios };
          for (const [id, fs] of Object.entries(full.scenarios)) {
            if (!scenarios[id]) continue;
            scenarios[id] = {
              ...scenarios[id],
              reveal: fs.reveal,
              longRuns: fs.longRuns,
              discussions: fs.discussions,
            };
          }
          return { ...g, scenarios, classRevealed: true };
        });
      } catch {
        /* 다음 주기에 다시 시도 */
      }
    }, 15000);
    return () => clearInterval(t);
  }, [pollGroupId, classRevealed]);

  const patch = useCallback(
    (scenarioId: string, fn: (s: ScenarioState) => ScenarioState) =>
      setGs((g) =>
        g
          ? {
              ...g,
              scenarios: {
                ...g.scenarios,
                [scenarioId]: fn(g.scenarios[scenarioId]),
              },
            }
          : g,
      ),
    [],
  );

  if (phase === "loading")
    return <main className="center muted">불러오는 중…</main>;
  if (phase === "join" || !gs)
    return <JoinScreen onJoined={(g) => adopt(g, false)} />;
  if (phase === "brief")
    return (
      <Briefing
        state={gs.scenarios.main3}
        groupNo={gs.group.groupNo}
        studentName={studentName}
        onStart={(id) => {
          setSid(id);
          setPhase("work");
        }}
      />
    );

  const st = gs.scenarios[sid];
  const groupId = gs.group.id;

  const setRelations = (r: Relation[]) => {
    setRels((o) => ({ ...o, [sid]: r }));
    localStorage.setItem(relKey(groupId, sid), JSON.stringify(r));
  };

  const saveMemo = async () => {
    const content = drafts[sid] ?? "";
    if (!content.trim()) return;
    const m = await api<Memo>("/api/memo", {
      groupId,
      scenarioId: sid,
      content,
      linkedExperiments: linked[sid] ?? [],
    });
    patch(sid, (s) => applyMemo(s, m));
  };

  const focusId = st.scenario.focusId;
  const mainSolved = Boolean(focusId) && st.solved;
  const revealed = Boolean(focusId) && Boolean(st.reveal);
  const raisedD =
    !!focusId &&
    st.experiments.some((e) => {
      if (e.target === focusId) return false;
      const ser = e.series?.[focusId];
      const v = ser ? ser[ser.length - 1] : e.after[focusId];
      return v > e.before[focusId] + 0.5;
    });

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          🕸️ <b>미지의 먹이 그물을 찾아라</b>
          <span className="pill">
            {gs.group.classCode !== "default" ? `${gs.group.classCode} · ` : ""}
            {gs.group.groupNo}조{studentName ? ` · ${studentName}` : ""}
          </span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={sid === t.id ? "active" : ""}
              onClick={() => setSid(t.id)}
            >
              {t.label} {gs.scenarios[t.id]?.solved && "✅"}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <button
            className="link small"
            onClick={() => setShowRules(!showRules)}
          >
            모델의 가정
          </button>
          <button
            className="link small"
            onClick={() => {
              localStorage.removeItem(LS_GROUP);
              localStorage.removeItem(LS_NAME);
              setGs(null);
              setPhase("join");
            }}
          >
            나가기
          </button>
        </div>
      </header>

      {showRules && (
        <div className="rules-pop">
          <Assumptions compact />
          <button className="btn" onClick={() => setShowRules(false)}>
            닫기
          </button>
        </div>
      )}

      <section
        className={`mission-banner${mainSolved || revealed ? " solved" : ""}`}
      >
        <b>
          {revealed
            ? "🐸 D의 정체가 공개되었습니다 — 이제 D를 지킬 방법을 찾아요!"
            : `🚨 ${st.scenario.missionTitle}`}
        </b>
        <p>
          {revealed
            ? "아래에서 실제 먹이 그물과 D의 이야기를 확인하세요. 회복 전략을 장기 실행으로 시험한 뒤, 모둠 토의 과제에 근거를 들어 답해 보세요."
            : st.scenario.mission[st.scenario.mission.length - 1]}
        </p>
        {focusId && (
          <ol className="goal-steps">
            <li className={st.solved ? "done" : revealed ? "" : "active"}>
              ① 먹이 관계 밝히기 {st.solved && "✅"}
            </li>
            <li className={raisedD ? "done" : "active"}>
              ② D 회복 방법 실험 {raisedD && "✅"}
            </li>
            <li
              className={
                st.discussions.length > 0 ? "done" : revealed ? "active" : ""
              }
            >
              ③ 정체 공개 · 모둠 토의 {st.discussions.length > 0 && "✅"}
            </li>
          </ol>
        )}
      </section>

      <div className="layout">
        <div className="col-main">
          {st.reveal && (
            <RevealPanel
              key={`reveal-${sid}`}
              groupId={groupId}
              state={st}
              onLongRun={(r) =>
                patch(sid, (s) => ({ ...s, longRuns: [...s.longRuns, r] }))
              }
              onDiscussion={(text) =>
                patch(sid, (s) => ({
                  ...s,
                  discussions: [...s.discussions, text],
                  reportCount: s.reportCount + 1,
                }))
              }
            />
          )}
          <Simulator
            key={`sim-${sid}`}
            groupId={groupId}
            state={st}
            onExperiment={(e) =>
              patch(sid, (s) => ({ ...s, experiments: [...s.experiments, e] }))
            }
          />
          <RelationBuilder
            key={`rel-${sid}`}
            groupId={groupId}
            state={st}
            relations={rels[sid] ?? []}
            setRelations={setRelations}
            onChecked={(r) =>
              patch(sid, (s) => ({
                ...s,
                submissionCount: s.submissionCount + 1,
                lastSubmission: r,
                solved: s.solved || r.isCorrect,
                reveal: r.reveal ?? s.reveal,
              }))
            }
          />
        </div>
        <aside className="col-side">
          <MemoPad
            key={`memo-${sid}`}
            groupId={groupId}
            state={st}
            draft={drafts[sid] ?? ""}
            setDraft={(v) => setDrafts((o) => ({ ...o, [sid]: v }))}
            linked={linked[sid] ?? []}
            setLinked={(v) => setLinked((o) => ({ ...o, [sid]: v }))}
            onSaved={(m) => patch(sid, (s) => applyMemo(s, m))}
          />
          <AiPanel
            key={`ai-${sid}`}
            groupId={groupId}
            state={st}
            hintCap={gs.hintCap}
            aiMode={gs.aiMode}
            memo={drafts[sid] ?? ""}
            onAi={(m) =>
              patch(sid, (s) => ({
                ...s,
                ai: [...s.ai, m],
                hintLevel: m.level,
              }))
            }
            ensureMemoSaved={saveMemo}
          />
          <ReportPanel
            key={`report-${sid}`}
            groupId={groupId}
            state={st}
            onSubmitted={() =>
              patch(sid, (s) => ({ ...s, reportCount: s.reportCount + 1 }))
            }
          />
        </aside>
      </div>
      <footer className="foot muted small">⚠ {MODEL_ASSUMPTIONS.caveat}</footer>
    </div>
  );
}
