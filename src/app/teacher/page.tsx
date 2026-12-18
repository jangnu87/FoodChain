"use client";
import Link from "next/link";

import { Fragment, useCallback, useEffect, useState } from "react";
import FoodWebGraph from "@/components/FoodWebGraph";
import GroupReport, { type ReportStats } from "@/components/GroupReport";
import { fmtPct } from "@/lib/recovery";
import {
  api,
  type AiMessage,
  type Memo,
  type RevealData,
} from "@/components/client";

interface ScenarioStats extends ReportStats {
  experimentCount: number;
  testedTargets: string[];
  memoVersions: number;
  latestMemo: Memo | null;
  aiCount: number;
  hintLevel: number;
  recentAi: AiMessage[];
  submissionCount: number;
  wrongSubmissions: number;
  lastSubmission: { correct: number; wrong: number; missing: number } | null;
  solved: boolean;
  reports: {
    reflection: string;
    studentName?: string;
    createdAt?: string;
  }[];
}

interface Overview {
  classCode: string;
  hintCap: number;
  revealed?: boolean;
  storage: "supabase" | "memory";
  aiMode: "llm" | "rule";
  groups: {
    id: string;
    groupNo: number;
    members?: string[];
    updatedAt: string;
    scenarios: Record<string, ScenarioStats>;
  }[];
  verification: {
    scenarioId: string;
    title: string;
    checked: number;
    issues: unknown[];
  }[];
  answerKeys: ({ scenarioId: string; title: string; conservation: boolean } & RevealData)[];
}

const SS_PW = "fw:teacher-pw";
const SS_CLASS = "fw:teacher-class";

export default function TeacherPage() {
  const [password, setPassword] = useState("");
  const [classCode, setClassCode] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [sid, setSid] = useState("main3");
  const [open, setOpen] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [reportOf, setReportOf] = useState<string | null>(null);

  const call = useCallback(
    async (
      action: string,
      extra: Record<string, unknown> = {},
      pw = password,
      cc = classCode,
    ) => {
      setError("");
      try {
        const r = await api<Overview>("/api/teacher", {
          password: pw,
          classCode: cc,
          action,
          ...extra,
        });
        setData(r);
        sessionStorage.setItem(SS_PW, pw);
        sessionStorage.setItem(SS_CLASS, cc);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [password, classCode],
  );

  useEffect(() => {
    const pw = sessionStorage.getItem(SS_PW);
    const cc = sessionStorage.getItem(SS_CLASS) ?? "";
    if (!pw) return;
    queueMicrotask(() => {
      setPassword(pw);
      setClassCode(cc);
      void call("overview", {}, pw, cc);
    });
    // 최초 1회만 복원한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!data || !auto) return;
    const t = setInterval(() => void call("overview"), 15000);
    return () => clearInterval(t);
  }, [data, auto, call]);

  if (!data) {
    return (
      <main className="join">
        <form
          className="join-card"
          onSubmit={(e) => {
            e.preventDefault();
            void call("overview");
          }}
        >
          <div className="join-emoji">🧑‍🏫</div>
          <h1>교사용 대시보드</h1>
          <label>
            학급{" "}
            <span className="muted small">
              (학년-반, 학생 학번 앞 세 자리로 정해짐. 예: 10313 → 1-3)
            </span>
            <input
              value={classCode}
              onChange={(e) => setClassCode(e.target.value)}
              placeholder="예: 1-3"
            />
          </label>
          <label>
            교사 비밀번호
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary big">들어가기</button>
          <Link className="muted small" href="/">
            ← 학생 화면
          </Link>
        </form>
      </main>
    );
  }

  const label = (id: string) =>
    data.answerKeys
      .find((k) => k.scenarioId === sid)
      ?.organisms.find((o) => o.id === id)?.label ?? id;
  const key = data.answerKeys.find((k) => k.scenarioId === sid)!;
  const stuckCount = data.groups.filter(
    (g) => g.scenarios[sid]?.stuck.length,
  ).length;
  const conservation = key.conservation;
  const reportGroup = data.groups.find((g) => g.id === reportOf);
  const solvedCount = data.groups.filter(
    (g) => g.scenarios[sid]?.solved,
  ).length;

  return (
    <div className="app teacher">
      <header className="topbar">
        <div className="brand">
          🧑‍🏫 <b>교사용 대시보드</b>
          <span className="pill">
            {data.classCode === "default" ? "기본 학급" : data.classCode}
          </span>
        </div>
        <nav className="tabs">
          {[
            ["main3", "2차시 3계층"],
            ["main", "2차시 4계층"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={sid === id ? "active" : ""}
              onClick={() => setSid(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <label className="small">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
            />{" "}
            15초 자동 새로고침
          </label>
          <button className="link small" onClick={() => void call("overview")}>
            새로고침
          </button>
          <button
            className="link small"
            onClick={() => {
              sessionStorage.removeItem(SS_PW);
              setData(null);
            }}
          >
            로그아웃
          </button>
        </div>
      </header>
      {error && <p className="error center">{error}</p>}

      <section className="stats">
        <div className="stat">
          <b>{data.groups.length}</b>
          <span>입장한 모둠</span>
        </div>
        <div className="stat">
          <b>{solvedCount}</b>
          <span>해결한 모둠</span>
        </div>
        <div className={`stat${stuckCount ? " warn" : ""}`}>
          <b>{stuckCount}</b>
          <span>도움이 필요한 모둠</span>
        </div>
        <div className="stat">
          <span>AI 힌트 상한</span>
          <select
            value={data.hintCap}
            onChange={(e) =>
              void call("setHintCap", { hintCap: Number(e.target.value) })
            }
          >
            <option value={1}>1단계 · 자기 점검까지</option>
            <option value={2}>2단계 · 대안 가설·실험 설계까지</option>
            <option value={3}>3단계 · 구체적 실험 안내까지</option>
          </select>
        </div>
        <div className={`stat${data.revealed ? " warn" : ""}`}>
          <span>생물 정체 공개 (학급 전체)</span>
          <button
            className={`btn${data.revealed ? "" : " primary"}`}
            onClick={() => {
              if (
                data.revealed ||
                confirm(
                  "학급의 모든 모둠에게 생물의 정체와 실제 먹이 그물, 모둠 토의 과제를 공개할까요?\n(학생 화면은 15초 안에 자동으로 바뀝니다)",
                )
              )
                void call("setRevealed", { revealed: !data.revealed });
            }}
          >
            {data.revealed ? "공개됨 · 공개 취소" : "🔓 정체 공개 + 토의 시작"}
          </button>
        </div>
        <div className="stat">
          <span>저장소</span>
          <b className="small">
            {data.storage === "supabase" ? "Supabase" : "메모리(개발용)"}
          </b>
        </div>
        <div className="stat">
          <span>AI</span>
          <b className="small">
            {data.aiMode === "llm" ? "외부 AI API" : "규칙 기반(API 미등록)"}
          </b>
        </div>
      </section>

      <section className="card">
        <header className="card-head">
          <h2>모둠별 진행 상황</h2>
          <span className="muted small">
            행을 누르면 요약, 📄 보기를 누르면 모둠 리포트 전체(인쇄·PDF 저장 가능)를 볼 수 있어요
          </span>
        </header>
        {data.groups.length === 0 ? (
          <p className="muted">아직 입장한 모둠이 없습니다.</p>
        ) : (
          <div className="table-wrap">
            <table className="result-table teacher-table">
              <thead>
                <tr>
                  <th>조</th>
                  <th>실험</th>
                  <th>조작한 생물</th>
                  <th>메모</th>
                  <th>AI</th>
                  <th>힌트</th>
                  <th>제출(오답)</th>
                  <th>최근 제출</th>
                  {conservation && <th>D 탐구</th>}
                  <th>상태</th>
                  <th>리포트</th>
                </tr>
              </thead>
              <tbody>
                {data.groups.map((g) => {
                  const s = g.scenarios[sid];
                  if (!s) return null;
                  const isOpen = open === g.id;
                  return (
                    <Fragment key={g.id}>
                      <tr
                        className={`clickable${s.stuck.length ? " row-warn" : ""}${s.solved ? " row-ok" : ""}`}
                        onClick={() => setOpen(isOpen ? null : g.id)}
                      >
                        <td>
                          <b>{g.groupNo}조</b>
                          {g.members?.length ? (
                            <div className="muted small">
                              {g.members.join(", ")}
                            </div>
                          ) : null}
                        </td>
                        <td>{s.experimentCount}</td>
                        <td className="small">
                          {s.testedTargets.map(label).join(" ") || "-"}
                        </td>
                        <td>{s.memoVersions}</td>
                        <td>{s.aiCount}</td>
                        <td>{s.hintLevel}</td>
                        <td>
                          {s.submissionCount}({s.wrongSubmissions})
                        </td>
                        <td className="small">
                          {s.lastSubmission
                            ? `맞음 ${s.lastSubmission.correct} · 틀림 ${s.lastSubmission.wrong} · 빠짐 ${s.lastSubmission.missing}`
                            : "-"}
                        </td>
                        {conservation && (
                          <td>
                            {s.recoveryLogs.length}
                            {s.recoveryLogs.some((l) => l.focusPct > 0.5) && " 🌱"}
                          </td>
                        )}
                        <td>
                          {s.solved ? (
                            <span className="pill">해결 ✅</span>
                          ) : s.stuck.length ? (
                            <span
                              className="pill red"
                              title={s.stuck.join("\n")}
                            >
                              ⚠ {s.stuck[0]}
                            </span>
                          ) : (
                            <span className="muted small">탐구 중</span>
                          )}
                        </td>
                        <td>
                          <button
                            className="btn small"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReportOf(g.id);
                            }}
                          >
                            📄 보기
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="detail">
                          <td colSpan={conservation ? 11 : 10}>
                            <div className="detail-grid">
                              <div>
                                <h4>
                                  최근 메모{" "}
                                  {s.latestMemo
                                    ? `(버전 ${s.latestMemo.version})`
                                    : ""}
                                </h4>
                                <pre>{s.latestMemo?.content || "(없음)"}</pre>
                                {s.stuck.length > 0 && (
                                  <>
                                    <h4>개입 신호</h4>
                                    <ul>
                                      {s.stuck.map((x) => (
                                        <li key={x}>{x}</li>
                                      ))}
                                    </ul>
                                  </>
                                )}
                              </div>
                              <div>
                                <h4>최근 AI 대화</h4>
                                {s.recentAi.length === 0 && (
                                  <p className="muted small">(없음)</p>
                                )}
                                {s.recentAi.map((a, i) => (
                                  <div key={i} className="ai-log">
                                    <div className="muted small">
                                      {a.kind === "help"
                                        ? `질문: ${a.input}`
                                        : "메모 피드백"}{" "}
                                      · {a.diagnosis} · {a.level}단계
                                      {a.mismatch ? " · ⚠불일치" : ""} ·{" "}
                                      {a.source === "llm" ? "외부 AI" : "규칙"}
                                    </div>
                                    <div>{a.question}</div>
                                  </div>
                                ))}
                              </div>
                              <div>
                                <h4>📊 자동 수집 기록</h4>
                                <p className="small">
                                  실험 {s.experimentCount}회 · 메모 {s.memoVersions}버전 · AI{" "}
                                  {s.aiCount}회(도움 요청 {s.helpCount}) · 메모-실험 불일치{" "}
                                  {s.mismatchCount}회 · 제출 {s.submissionCount}회
                                  {s.solved ? " · 해결 ✅" : ""}
                                </p>
                                {conservation && s.recoveryLogs.length > 0 && (
                                  <>
                                    <h4>🐸 D 회복 탐구 기록</h4>
                                    {s.recoveryLogs.map((l, i) => (
                                      <p key={i} className="small">
                                        {l.hypothesis} → #{l.expNo} {label(l.target)}{" "}
                                        {l.changePct > 0 ? "+" : ""}
                                        {l.changePct}% → D {fmtPct(l.focusPct)} ·{" "}
                                        <b>{l.verdictText}</b>
                                      </p>
                                    ))}
                                  </>
                                )}
                                {s.discussion && (
                                  <div className="ai-log">
                                    <div className="muted small">
                                      {s.discussion.studentName ? (
                                        <b>{s.discussion.studentName} · </b>
                                      ) : null}
                                      {s.discussion.updatedAt
                                        ? new Date(
                                            s.discussion.updatedAt,
                                          ).toLocaleString("ko-KR")
                                        : ""}{" "}
                                      자동 저장
                                    </div>
                                    <div className="discussion-log">
                                      <b>🗣️ 모둠 토의 (D 회복 방안)</b>
                                      <p>{s.discussion.text}</p>
                                    </div>
                                  </div>
                                )}
                                {s.reports.length > 0 && (
                                  <details>
                                    <summary className="small">
                                      이전 버전에서 제출된 소감 ({s.reports.length})
                                    </summary>
                                    {[...s.reports].reverse().map((r, i) => (
                                      <div key={i} className="ai-log small">
                                        {r.studentName ? <b>{r.studentName} · </b> : null}
                                        {r.reflection}
                                      </div>
                                    ))}
                                  </details>
                                )}
                                {s.longRuns.length > 0 && (
                                  <>
                                    <h4>장기 실행 예측</h4>
                                    {s.longRuns.map((r, i) => (
                                      <p key={i} className="small">
                                        [{r.option}] {r.prediction}
                                      </p>
                                    ))}
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reportGroup && reportGroup.scenarios[sid] && (
        <GroupReport
          classCode={data.classCode}
          groupNo={reportGroup.groupNo}
          members={reportGroup.members ?? []}
          scenarioTitle={key.title}
          answerKey={key}
          conservation={conservation}
          s={reportGroup.scenarios[sid]}
          onClose={() => setReportOf(null)}
        />
      )}

      <div className="two-col">
        <section className="card">
          <header className="card-head">
            <h2>✔ 수업 전 판별 규칙 검증</h2>
          </header>
          {data.verification.filter((v) => v.scenarioId !== "practice").map((v) => (
            <p key={v.scenarioId}>
              <b>{v.title}</b>: 모든 생물 × 허용 조작({v.checked}가지)에서{" "}
              {v.issues.length === 0 ? (
                <span className="up">판별 규칙이 모두 성립합니다.</span>
              ) : (
                <span className="down">
                  {v.issues.length}건의 예외가 있습니다. 계수를 확인하세요.
                </span>
              )}
            </p>
          ))}
          <p className="muted small">
            검증 내용: 직접 관계가 있는 쌍은 조작 방향에 따라 예상 방향(포식자
            증가 → 피식자 감소, 피식자 증가 → 포식자 증가, 경쟁자 증가 → 경쟁자
            감소)으로 1마리 이상 변하고, 관계가 없는 쌍은 변하지 않으며, 개체
            수가 0 이하로 떨어지지 않는지 확인합니다.
          </p>
        </section>
        <section className="card">
          <header className="card-head">
            <h2>🔑 정답 먹이 그물 ({key.title})</h2>
          </header>
          <details>
            <summary>학생에게 보이지 않게 주의하세요 · 펼치기</summary>
            <FoodWebGraph
              nodes={key.organisms.map((o) => ({
                id: o.id,
                label: o.label,
                name: o.name,
                emoji: o.emoji,
                level: o.level,
                highlight: o.id === key.focus?.id,
              }))}
              relations={key.relations}
              layered
              showNames
            />
          </details>
        </section>
      </div>

      <section className="card danger-zone">
        <header className="card-head">
          <h2>학급 데이터 초기화</h2>
        </header>
        <p className="muted small">
          이 학급의 모든 모둠·실험·메모·AI 기록·리포트를 삭제합니다. 되돌릴 수
          없습니다.
        </p>
        <button
          className="btn danger"
          onClick={() => {
            if (confirm(`'${data.classCode}' 학급의 모든 기록을 삭제할까요?`))
              void call("resetClass");
          }}
        >
          학급 기록 삭제
        </button>
      </section>
    </div>
  );
}
