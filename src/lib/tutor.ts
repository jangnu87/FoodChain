// 규칙 기반 소크라테스식 발문 엔진.
// LLM API가 등록되지 않았거나 장애가 났을 때 기본으로 사용되며, LLM 출력이 안전 검사를 통과하지 못했을 때도 대체 발문을 제공한다.

export const DIAGNOSIS_TYPES = [
  "명제 형식 불명확",
  "조건과 결론 혼동",
  "역을 참으로 추론",
  "역·대우 구성 오류",
  "논리적으로 적절한 명제",
  "근거 부족",
  "근거 불일치",
  "정답 요구",
  "탐구 전략",
] as const;
export type DiagnosisType = (typeof DIAGNOSIS_TYPES)[number];

export interface TutorExperiment {
  expNo: number;
  target: string;
  changePct: number;
  /** 다른 생물의 반응 방향 */
  responses: Record<string, "up" | "down" | "none">;
}

export interface TutorInput {
  kind: "feedback" | "help";
  memo: string;
  message?: string;
  experiments: TutorExperiment[];
  labels: Record<string, string>; // id -> 학생에게 보이는 라벨
  level: 1 | 2 | 3;
  /** 보전 대상(멸종위기종) id — 회복 전략 질문에 사용 */
  focusId?: string;
}

export interface TutorOutput {
  type: DiagnosisType;
  /** 같은 쟁점이 반복되는지 판단하기 위한 키 (힌트 단계 상승에 사용) */
  focus: string;
  mismatch: boolean;
  question: string;
}

type Dir = "up" | "down" | "none";

const UP = /(늘|증가|많아|많이|올라|상승|키우|높)/;
const DOWN = /(줄|감소|적어|떨어|하락|낮|없애|제거)/;
const NONE = /(변화\s*(가|는)?\s*없|변하지\s*않|그대로|일정|변동\s*없)/;

function dirOf(text: string): Dir | null {
  if (NONE.test(text)) return "none";
  const u = text.search(UP);
  const d = text.search(DOWN);
  if (u < 0 && d < 0) return null;
  if (u < 0) return "down";
  if (d < 0) return "up";
  return u < d ? "up" : "down";
}

const DIR_KO: Record<Dir, string> = { up: "증가", down: "감소", none: "변화 없음" };

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface Mention {
  id: string;
  index: number;
  end: number;
}

function findMentions(sentence: string, labels: Record<string, string>): Mention[] {
  const out: Mention[] = [];
  for (const [id, label] of Object.entries(labels)) {
    // 한 글자 대문자 라벨(A~J)은 영어 단어 일부와 혼동하지 않도록 앞뒤가 영문자가 아닐 때만 인정한다.
    const re =
      label.length === 1 && /[A-Z]/.test(label)
        ? new RegExp(`(?<![A-Za-z])${escapeRe(label)}(?![A-Za-z])`, "g")
        : new RegExp(escapeRe(label), "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(sentence))) out.push({ id, index: m.index, end: m.index + m[0].length });
  }
  return out.sort((a, b) => a.index - b.index);
}

function splitSentences(text: string): string[] {
  return text
    .split(/[.!?。\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface Observation {
  manip: string;
  manipDir: Dir;
  obs: string;
  obsDir: Dir;
  conditional: boolean;
  sentence: string;
}

interface Claim {
  kind: "eats" | "competes";
  x: string; // 포식자 또는 경쟁 쌍 1
  y: string; // 피식자 또는 경쟁 쌍 2
  sentence: string;
}

function parse(text: string, labels: Record<string, string>) {
  const observations: Observation[] = [];
  const claims: Claim[] = [];
  for (const sentence of splitSentences(text)) {
    const ms = findMentions(sentence, labels);
    if (ms.length < 2) continue;
    const [m1, m2] = ms;
    if (m1.id === m2.id) continue;
    const between = sentence.slice(m1.end, m2.index);
    const after = sentence.slice(m2.end);

    // 관계 주장: "X가 Y를 먹는다", "X는 Y의 포식자/천적", "X는 Y의 먹이", "X와 Y는 경쟁"
    if (/^\s*(가|이|는|은)\s*$/.test(between) && /^\s*(를|을)\s*(잡아\s*)?(먹|포식|사냥)/.test(after)) {
      claims.push({ kind: "eats", x: m1.id, y: m2.id, sentence });
      continue;
    }
    if (/^\s*(가|이|는|은)\s*$/.test(between) && /^\s*의\s*(포식자|천적|소비자)/.test(after)) {
      claims.push({ kind: "eats", x: m1.id, y: m2.id, sentence });
      continue;
    }
    if (/^\s*(가|이|는|은)\s*$/.test(between) && /^\s*의\s*(먹이|피식자)/.test(after)) {
      claims.push({ kind: "eats", x: m2.id, y: m1.id, sentence });
      continue;
    }
    if (/^\s*(와|과|랑|이랑|하고)\s*$/.test(between) && /경쟁/.test(after)) {
      claims.push({ kind: "competes", x: m1.id, y: m2.id, sentence });
      continue;
    }
    if (/^\s*(가|이|는|은)\s*$/.test(between) && /먹/.test(after) && !UP.test(after) && !DOWN.test(after)) {
      // "A가 B 먹음" 같은 축약형
      claims.push({ kind: "eats", x: m1.id, y: m2.id, sentence });
      continue;
    }

    // 관찰 진술: "X를 늘리면(늘렸더니) Y가 줄었다"
    const manipDir = dirOf(between);
    const obsDir = dirOf(after);
    if (manipDir && obsDir) {
      observations.push({
        manip: m1.id,
        manipDir,
        obs: m2.id,
        obsDir,
        conditional: /(면|더니|니까|으니|했을\s*때|할\s*때|경우)/.test(between),
        sentence,
      });
    }
  }
  return { observations, claims };
}

function experimentsOn(exps: TutorExperiment[], target: string) {
  return exps.filter((e) => e.target === target);
}

/** 실험 기록에서 target을 증가(또는 감소)시켰을 때 observed의 반응을 증가 조작 기준으로 환산해 돌려준다. */
function responseWhenIncreased(exps: TutorExperiment[], target: string, observed: string): Dir | null {
  for (const e of experimentsOn(exps, target)) {
    const r = e.responses[observed];
    if (!r) continue;
    if (e.changePct > 0) return r;
    return r === "up" ? "down" : r === "down" ? "up" : "none";
  }
  return null;
}

function flip(d: Dir): Dir {
  return d === "up" ? "down" : d === "down" ? "up" : "none";
}

export function ruleBasedTutor(input: TutorInput): TutorOutput {
  const L = (id: string) => input.labels[id] ?? id;
  const level = input.level;
  const text = [input.message ?? "", input.memo].filter(Boolean).join("\n");
  const exps = input.experiments;
  const tested = new Set(exps.map((e) => e.target));
  const untested = Object.keys(input.labels).filter((id) => !tested.has(id));
  const pick = (qs: [string, string, string]) => qs[level - 1];

  // 0-1. 멸종위기종 회복 방법 질문
  if (input.kind === "help" && input.focusId && /(회복|살리|보전|보호|멸종|늘릴\s*(수|방법)|늘리려면|증가시키)/.test(input.message ?? "")) {
    const F = L(input.focusId);
    const raised = exps.filter((e) => e.target !== input.focusId && e.responses[input.focusId!] === "up");
    return {
      type: "탐구 전략",
      focus: "recovery",
      mismatch: false,
      question: pick([
        `${F}를 늘리려면 ${F}에게 좋은 일이 무엇일지 먼저 가설을 세워 볼까요? ${F}의 먹이가 늘어나는 것과 ${F}를 먹는 생물이 줄어드는 것 중 어느 쪽을 시험해 보고 싶나요?`,
        raised.length
          ? `실험 ${raised.map((e) => e.expNo).join(", ")}에서 ${F}가 늘어났어요. 그때 다른 생물들은 어떻게 변했나요? ${F}만 늘고 다른 생물이 크게 줄었다면 생태계 평형 측면에서 좋은 방법일까요?`
          : `지금까지의 실험 중 ${F}가 늘어난 경우가 있었나요? 없다면 ${F}와 직접 연결될 것 같은 생물을 하나 골라 늘리거나 줄여 보고, 결과를 가설과 비교해 볼까요?`,
        `'🐸 D 회복 작전' 표에서 ${F}를 가장 많이 늘린 조작과 생태계 흔들림이 가장 작은 조작을 각각 찾아볼까요? 둘이 다르다면 어떤 방법을 고르겠고, 그 근거는 무엇인가요?`,
      ]),
    };
  }

  // 0. 정답·생물 이름 요구
  if (input.kind === "help" && input.message) {
    const msg = input.message;
    if (/(정답|답\s*(을|좀)?\s*(알려|가르쳐|말해)|답이\s*뭐|그냥\s*알려)/.test(msg)) {
      return {
        type: "정답 요구",
        focus: "answer-request",
        mismatch: false,
        question: pick([
          "정답을 바로 알려 줄 수는 없어요. 대신 지금까지의 실험 중 가장 확신이 서는 관계 하나를 골라 볼까요? 그 근거는 무엇인가요?",
          "정답 대신 함께 확인해 봐요. 아직 확신이 서지 않는 관계 하나를 고른다면, 그것을 확인하기 위해 어떤 실험이 필요할까요?",
          untested.length
            ? `정답은 알려 줄 수 없지만, 아직 조작해 보지 않은 ${L(untested[0])}의 개체 수를 바꿔 보면 새로운 단서를 얻을 수 있을 거예요. 어떤 생물이 반응할지 먼저 예측해 볼까요?`
            : "정답은 알려 줄 수 없지만, 각 관계마다 '양쪽 방향 실험 결과'가 모두 있는지 표로 정리해 볼까요? 비어 있는 칸이 다음 실험이에요.",
        ]),
      };
    }
    if (/(이름|정체|무슨\s*생물|어떤\s*생물|진짜\s*생물)/.test(msg)) {
      return {
        type: "정답 요구",
        focus: "name-request",
        mismatch: false,
        question:
          "생물의 실제 이름은 먹이 관계를 모두 밝혀내거나 선생님이 공개할 때 확인할 수 있어요. 이름 대신, 지금까지의 실험으로 이 생물이 먹이 그물에서 어느 위치에 있을지 추론해 볼까요?",
      };
    }
  }

  // 1. 명제 형식이 없는 경우
  if (text.replace(/\s/g, "").length < 6) {
    return {
      type: "명제 형식 불명확",
      focus: "empty",
      mismatch: false,
      question: pick([
        "먼저 메모장에 실험 결과를 한 문장으로 적어 볼까요? 어떤 생물을 어떻게 조작했고, 어떤 생물이 어떻게 변했나요?",
        "'(생물)을 늘리면 (생물)이 줄어든다'처럼 조건과 결과가 드러나는 명제로 적어 볼 수 있을까요?",
        exps.length
          ? `가장 최근 실험(실험 ${exps[exps.length - 1].expNo})을 '${L(exps[exps.length - 1].target)}을(를) ${exps[exps.length - 1].changePct > 0 ? "늘리면" : "줄이면"} ○○가 ~한다' 꼴로 써 볼까요?`
          : "먼저 생물 하나를 골라 개체 수를 늘려 보고, 그 결과를 '~하면 ~이다' 꼴로 써 볼까요?",
      ]),
    };
  }

  const { observations, claims } = parse(text, input.labels);

  // 2. 관찰 진술과 실험 기록의 일치 여부 (근거 부족/불일치)
  for (const o of observations) {
    const ran = experimentsOn(exps, o.manip).length > 0;
    const ranReverse = experimentsOn(exps, o.obs).length > 0;
    // 조건과 결론 혼동: 실제로는 '결론' 위치의 생물만 조작했는데 조건처럼 쓴 경우
    if (!ran && ranReverse && o.conditional) {
      return {
        type: "조건과 결론 혼동",
        focus: `confuse:${o.manip}:${o.obs}`,
        mismatch: false,
        question: pick([
          `이 문장에서 여러분이 직접 조작한 생물은 무엇이고, 관찰한 생물은 무엇인가요? 실험 기록과 비교해 볼까요?`,
          `실험 기록에서는 ${L(o.obs)}을(를) 조작했어요. 그렇다면 명제의 조건 부분에는 어떤 생물이 와야 할까요?`,
          `'${L(o.obs)}을(를) 늘리면 ${L(o.manip)}이(가) ~한다'처럼 조작한 생물을 조건에, 관찰한 생물을 결론에 두어 다시 써 볼까요?`,
        ]),
      };
    }
    if (!ran) {
      return {
        type: "근거 부족",
        focus: `nodata:${o.manip}`,
        mismatch: true,
        question: pick([
          `${L(o.manip)}을(를) 조작한 실험 기록이 아직 없어요. 이 문장의 근거는 어디에서 왔나요?`,
          `이 명제가 맞는지 확인하려면 어떤 실험이 필요할까요?`,
          `${L(o.manip)}의 개체 수를 ${o.manipDir === "down" ? "줄여" : "늘려"} 보고, ${L(o.obs)}의 반응을 기록해 볼까요?`,
        ]),
      };
    }
    const resp = responseWhenIncreased(exps, o.manip, o.obs);
    if (resp) {
      const expectedObs = o.manipDir === "down" ? flip(resp) : resp;
      if (expectedObs !== o.obsDir) {
        return {
          type: "근거 불일치",
          focus: `mismatch:${o.manip}:${o.obs}`,
          mismatch: true,
          question: pick([
            `메모에는 ${L(o.obs)}이(가) '${DIR_KO[o.obsDir]}'했다고 적혀 있어요. 실험 기록의 결과와 같은지 다시 확인해 볼까요?`,
            `실험 기록에서 ${L(o.manip)}을(를) 조작했을 때 ${L(o.obs)}의 숫자는 처음보다 커졌나요, 작아졌나요? 메모와 비교하면 어떤가요?`,
            `실험 결과표에서 ${L(o.obs)}의 조작 전·후 숫자를 나란히 적어 보세요. 메모의 '${DIR_KO[o.obsDir]}'와(과) 일치하나요?`,
          ]),
        };
      }
    }
  }

  // 3. 관계 주장 점검 (역을 참으로 추론 / 근거 불일치 / 적절)
  for (const c of claims) {
    const xy = responseWhenIncreased(exps, c.x, c.y); // x 증가 → y
    const yx = responseWhenIncreased(exps, c.y, c.x); // y 증가 → x
    if (!xy && !yx) {
      return {
        type: "근거 부족",
        focus: `claim-nodata:${c.x}:${c.y}`,
        mismatch: true,
        question: pick([
          `${L(c.x)}와(과) ${L(c.y)}의 관계를 판단한 근거가 되는 실험은 무엇인가요?`,
          `이 관계를 확인하려면 둘 중 어떤 생물을 조작해 보면 좋을까요? 한 가지 실험으로 충분할까요?`,
          `${L(c.x)}을(를) 늘려 ${L(c.y)}의 반응을 보고, 이어서 ${L(c.y)}를 늘려 ${L(c.x)}의 반응도 확인해 볼까요?`,
        ]),
      };
    }
    if (!xy || !yx) {
      const done = xy ? c.x : c.y;
      const other = xy ? c.y : c.x;
      return {
        type: "역을 참으로 추론",
        focus: `oneway:${[c.x, c.y].sort().join(":")}`,
        mismatch: false,
        question: pick([
          `${L(done)}을(를) 조작했을 때 ${L(other)}이(가) 변한 이유가 반드시 '${c.kind === "eats" ? "먹고 먹히는 관계" : "경쟁"}' 때문일까요? 같은 결과가 나오는 다른 관계는 없을까요?`,
          `두 가지 가능성을 구분하려면 어떤 실험을 더 해 볼 수 있을까요?`,
          `${L(other)}을(를) 늘려 ${L(done)}의 반응을 확인하고, 이전 실험 결과와 비교해 볼까요?`,
        ]),
      };
    }
    // 양방향 실험이 모두 있는 경우: 주장과 데이터가 맞는지 판단
    const consistent =
      c.kind === "eats" ? xy === "down" && yx === "up" : xy === "down" && yx === "down";
    if (!consistent) {
      return {
        type: "근거 불일치",
        focus: `claim-mismatch:${[c.x, c.y].sort().join(":")}`,
        mismatch: true,
        question: pick([
          `${L(c.x)}을(를) 늘렸을 때와 ${L(c.y)}를 늘렸을 때의 결과를 나란히 놓고 보면, 지금의 결론과 잘 맞나요?`,
          `포식 관계와 경쟁 관계라면 양방향 실험 결과가 각각 어떻게 나와야 할까요? 여러분의 판별 규칙 카드와 비교해 보세요.`,
          `두 실험 결과(${L(c.x)}↑ → ${L(c.y)} ${DIR_KO[xy]}, ${L(c.y)}↑ → ${L(c.x)} ${DIR_KO[yx]})를 판별 규칙 표에 넣으면 어떤 관계가 되나요?`,
        ]),
      };
    }
  }

  // 4. 역·대우 구성 점검: '대우'를 언급했는데 부정 표현이 없는 경우
  const contraIdx = text.indexOf("대우");
  if (contraIdx >= 0) {
    const tail = text.slice(contraIdx);
    if (!/(않|아니|없|안\s|못)/.test(tail)) {
      return {
        type: "역·대우 구성 오류",
        focus: "contrapositive",
        mismatch: false,
        question: pick([
          "대우를 만들 때 조건과 결론에 각각 어떤 변화가 일어나야 할까요? 지금 문장에서 바뀐 부분을 찾아볼까요?",
          "원래 명제 'p이면 q이다'의 역과 대우는 각각 어떻게 쓰나요? 지금 쓴 문장은 둘 중 어느 쪽에 가까운가요?",
          "대우는 조건과 결론의 자리를 바꾸고 둘 다 부정해야 해요. '~하지 않으면 ~하지 않는다' 꼴로 다시 써 볼까요?",
        ]),
      };
    }
  }
  if (/(역은|역이|역도)/.test(text) && /참/.test(text) && !/(반례|거짓)/.test(text)) {
    return {
      type: "역을 참으로 추론",
      focus: "converse",
      mismatch: false,
      question: pick([
        "원래 명제가 참이라고 해서 역도 반드시 참일까요? 역이 거짓이 되는 경우가 있는지 생각해 볼까요?",
        "역이 참인지 확인하려면 어떤 반례를 찾아보면 될까요? 연습 생태계의 경쟁 관계를 떠올려 보세요.",
        "'한 방향으로 감소하면 포식 관계이다'의 반례가 될 수 있는 실험을 직접 찾아볼까요?",
      ]),
    };
  }

  // 5. 관찰 진술은 있으나 조건 형식이 없는 경우
  if (observations.some((o) => !o.conditional) && !observations.some((o) => o.conditional)) {
    return {
      type: "명제 형식 불명확",
      focus: "form",
      mismatch: false,
      question: pick([
        "관찰한 내용을 '~하면 ~이다' 꼴의 명제로 바꾸면 어떻게 쓸 수 있을까요?",
        "이 문장에서 조건(p)과 결론(q)은 각각 무엇인가요?",
        "'(조작한 생물)을 늘리면 (관찰한 생물)이 ~한다'처럼 조건과 결론을 나누어 다시 써 볼까요?",
      ]),
    };
  }

  // 6. 형식과 근거가 모두 적절한 경우 → 근거·반례·적용 범위 재확인
  if (claims.length || observations.length) {
    return {
      type: "논리적으로 적절한 명제",
      focus: "ok",
      mismatch: false,
      question: pick([
        "실험 기록과 잘 맞는 명제예요. 이 결론이 '이 교육용 모델의 가정' 밖에서도 성립한다고 말할 수 있을까요?",
        "이 결론을 뒤집을 수 있는 반례가 있다면 어떤 실험 결과일까요?",
        untested.length
          ? `좋아요. 아직 조작하지 않은 ${untested.map(L).join(", ")} 중 하나를 골라 같은 방법으로 확인해 볼까요?`
          : "좋아요. 모든 관계를 판별 규칙 표로 정리하고, 빠진 관계가 없는지 관계도와 비교해 볼까요?",
      ]),
    };
  }

  // 7. 그 밖의 도움 요청: 탐구 진행 상황에 맞춘 전략 발문
  return {
    type: "탐구 전략",
    focus: `strategy:${tested.size}`,
    mismatch: false,
    question: pick([
      tested.size
        ? `지금까지 ${[...tested].map(L).join(", ")}을(를) 조작해 봤어요. 조작했을 때 반응한 생물과 반응하지 않은 생물은 각각 무엇이었나요?`
        : "어떤 생물부터 조작해 볼지 정했나요? 그 생물을 고른 이유는 무엇인가요?",
      "한 생물을 늘렸을 때 '증가한 생물', '감소한 생물', '변화 없는 생물'로 나누어 보면 어떤 규칙이 보이나요?",
      untested.length
        ? `${L(untested[0])}의 개체 수를 늘려 보고, 어떤 생물이 반응하는지 기록해 볼까요?`
        : "각 쌍마다 '양방향 실험 결과'를 표로 정리하고, 판별 규칙으로 관계를 하나씩 결정해 볼까요?",
    ]),
  };
}

/**
 * LLM 출력 안전 검사: 실제 생물 이름, 정답 단정, 질문이 아닌 출력은 거부한다.
 * 통과하지 못하면 호출한 쪽에서 규칙 기반 발문으로 대체한다.
 */
export function isSafeQuestion(
  question: string,
  hiddenNames: string[],
  labels: Record<string, string>,
): boolean {
  if (!question || question.length > 300) return false;
  if (hiddenNames.some((n) => n && question.includes(n))) return false;
  if (/(정답은|답은|정답:|관계는\s*.*입니다)/.test(question)) return false;
  // 관계 단정("A가 B를 먹는다.", "A와 B는 경쟁 관계이다.")을 평서문으로 말하면 거부
  const labelAlt = Object.values(labels).map(escapeRe).join("|");
  const assertEats = new RegExp(`(${labelAlt})\\s*(가|이|는|은)\\s*(${labelAlt})\\s*(를|을)\\s*(잡아\\s*)?먹(는다|습니다|어요|어\\.|음)`);
  const assertComp = new RegExp(`(${labelAlt})\\s*(와|과)\\s*(${labelAlt})\\s*(는|은)\\s*경쟁\\s*관계(이다|입니다|예요|야)`);
  if (assertEats.test(question) || assertComp.test(question)) return false;
  return /[?？]/.test(question);
}
