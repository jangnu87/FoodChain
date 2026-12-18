"use client";
// 교사용 모둠 리포트: 학생이 따로 제출하지 않아도 DB에 자동 저장된 탐구 기록을 한 장으로 모아 보여 준다.
import { useEffect } from "react";
import type { AiMessage, Memo, RecoveryLog, RevealData } from "./client";
import { changeLabel } from "./client";
import { fmtPct } from "@/lib/recovery";

export interface ReportExperiment {
  expNo: number;
  target: string;
  changePct: number;
  up: string[];
  down: string[];
  createdAt?: string;
}

export interface ReportStats {
  experiments: ReportExperiment[];
  memoVersions: number;
  latestMemo: Memo | null;
  aiCount: number;
  aiLog: AiMessage[];
  helpCount: number;
  mismatchCount: number;
  submissionCount: number;
  wrongSubmissions: number;
  lastSubmission: { correct: number; wrong: number; missing: number } | null;
  solved: boolean;
  longRuns: { option: string; prediction: string; createdAt?: string }[];
  recoveryLogs: RecoveryLog[];
  discussion: { text: string; studentName?: string; updatedAt?: string } | null;
  stuck: string[];
}

const fmtTime = (t?: string) => (t ? new Date(t).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "");

export default function GroupReport({
  classCode,
  groupNo,
  members,
  scenarioTitle,
  answerKey,
  conservation,
  s,
  onClose,
}: {
  classCode: string;
  groupNo: number;
  members: string[];
  scenarioTitle: string;
  answerKey: RevealData;
  conservation: boolean;
  s: ReportStats;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const org = (id: string) => answerKey.organisms.find((o) => o.id === id);
  const nm = (id: string) => {
    const o = org(id);
    return o ? `${o.label}(${o.name})` : id;
  };
  const list = (ids: string[]) => (ids.length ? ids.map(nm).join(", ") : "-");
  const focus = answerKey.focus;
  const F = focus ? nm(focus.id) : "D";
  const fl = focus ? (org(focus.id)?.label ?? "D") : "D";
  const helpful = s.recoveryLogs.filter((l) => l.focusPct > 0.5);

  return (
    <div className="report-overlay" onClick={onClose}>
      <article className="report-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="report-actions no-print">
          <button className="btn" onClick={() => window.print()}>
            🖨️ 인쇄 / PDF 저장
          </button>
          <button className="btn" onClick={onClose}>
            닫기 ✕
          </button>
        </div>

        <header className="report-head">
          <h1>📄 탐구 리포트 · {groupNo}조</h1>
          <p>
            {classCode === "default" ? "기본 학급" : `${classCode}반`} · {scenarioTitle} · 모둠원:{" "}
            <b>{members.length ? members.join(", ") : "(이름 없음)"}</b>
          </p>
          <p className="muted small">생성: {fmtTime(new Date().toISOString())} · 학생 활동 중 자동 저장된 기록으로 만든 리포트입니다.</p>
        </header>

        <section className="report-kpis">
          <div>
            <b>{s.experiments.length}</b>실험
          </div>
          <div>
            <b>{s.memoVersions}</b>메모 버전
          </div>
          <div>
            <b>{s.aiCount}</b>AI 대화
          </div>
          <div>
            <b>
              {s.submissionCount}
              <small>({s.wrongSubmissions})</small>
            </b>
            제출(오답)
          </div>
          {conservation && (
            <div>
              <b>{s.recoveryLogs.length}</b>
              {fl} 탐구 기록
            </div>
          )}
          <div className={s.solved ? "ok" : ""}>
            <b>{s.solved ? "✅" : "…"}</b>
            {s.solved ? "먹이 그물 해결" : "탐구 중"}
          </div>
        </section>

        <h2>1. 실험 기록</h2>
        {s.experiments.length === 0 ? (
          <p className="muted">실험 기록이 없습니다.</p>
        ) : (
          <table className="result-table">
            <thead>
              <tr>
                <th>#</th>
                <th>조작</th>
                <th>증가한 생물 (한 시기 뒤)</th>
                <th>감소한 생물 (한 시기 뒤)</th>
              </tr>
            </thead>
            <tbody>
              {s.experiments.map((e) => (
                <tr key={e.expNo}>
                  <td>{e.expNo}</td>
                  <td>
                    <b>{nm(e.target)}</b> {changeLabel(e.changePct)}
                  </td>
                  <td className="up">{list(e.up)}</td>
                  <td className="down">{list(e.down)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h2>2. 탐구 메모 {s.latestMemo ? `(최종 버전 ${s.latestMemo.version} · ${fmtTime(s.latestMemo.createdAt)})` : ""}</h2>
        <pre className="report-pre">{s.latestMemo?.content || "(메모 없음)"}</pre>

        <h2>3. 먹이 관계도 제출</h2>
        <p>
          제출 {s.submissionCount}회 (오답 {s.wrongSubmissions}회)
          {s.lastSubmission &&
            ` · 마지막 제출: 맞음 ${s.lastSubmission.correct} · 틀림 ${s.lastSubmission.wrong} · 빠짐 ${s.lastSubmission.missing}`}
          {s.solved && " · ✅ 정답"}
        </p>

        {conservation && (
          <>
            <h2>4. 🐸 멸종위기종 {F} 회복 탐구</h2>
            <p className="small">
              가설 검증 중 {F} 증가를 확인한 기록: <b>{helpful.length}개</b>
              {helpful.length > 0 && ` (${[...new Set(helpful.map((l) => `${nm(l.target)} ${changeLabel(l.changePct)}`))].join(", ")})`}
            </p>
            {s.recoveryLogs.length === 0 ? (
              <p className="muted">가설-실험 기록이 없습니다.</p>
            ) : (
              <table className="result-table">
                <thead>
                  <tr>
                    <th>가설</th>
                    <th>검증 실험</th>
                    <th>{fl} 변화</th>
                    <th>생태계 흔들림</th>
                    <th>결론</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recoveryLogs.map((l, i) => (
                    <tr key={i}>
                      <td>
                        {l.hypothesis}
                        {l.studentName && <div className="muted small">— {l.studentName}</div>}
                      </td>
                      <td>
                        #{l.expNo} {nm(l.target)} {changeLabel(l.changePct)}
                      </td>
                      <td className={l.focusPct > 0.5 ? "up" : l.focusPct < -0.5 ? "down" : ""}>
                        {l.focusBefore}→{l.focusAfter} ({fmtPct(l.focusPct)})
                      </td>
                      <td>
                        ±{Math.round(l.avgShiftPct)}%
                        {l.bigDrops.length > 0 && <div className="down small">크게 감소: {list(l.bigDrops)}</div>}
                      </td>
                      <td>{l.verdictText}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <h2>5. 장기 실행 예측</h2>
            {s.longRuns.length === 0 ? (
              <p className="muted">장기 실행 기록이 없습니다.</p>
            ) : (
              <ul>
                {s.longRuns.map((r, i) => (
                  <li key={i}>
                    <b>[{r.option}]</b> {r.prediction}
                  </li>
                ))}
              </ul>
            )}

            <h2>6. 🗣️ 모둠 토의: {F} 회복 방안과 근거</h2>
            {s.discussion ? (
              <div className="report-pre">
                {s.discussion.text}
                <div className="muted small">
                  {s.discussion.studentName} · {fmtTime(s.discussion.updatedAt)} 자동 저장
                </div>
              </div>
            ) : (
              <p className="muted">아직 토의 결과가 없습니다.</p>
            )}
          </>
        )}

        <h2>{conservation ? 7 : 4}. AI 도우미 대화</h2>
        <p className="small muted">
          도움 요청 {s.helpCount}회 · 메모-실험 불일치 {s.mismatchCount}회
        </p>
        {s.aiLog.length === 0 ? (
          <p className="muted">AI 대화가 없습니다.</p>
        ) : (
          <ol className="report-ai">
            {s.aiLog.map((a, i) => (
              <li key={i}>
                <div className="muted small">
                  {a.kind === "help" ? `학생 질문: “${a.input}”` : "메모 피드백"} · {a.diagnosis} · {a.level}단계
                  {a.mismatch ? " · ⚠ 불일치" : ""}
                </div>
                <div>🤖 {a.question}</div>
              </li>
            ))}
          </ol>
        )}

        {s.stuck.length > 0 && (
          <>
            <h2>⚠ 교사 개입 신호</h2>
            <ul>
              {s.stuck.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        )}
      </article>
    </div>
  );
}
