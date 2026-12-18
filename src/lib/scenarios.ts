// 시나리오 정의 (서버 전용).
// 실제 생물 이름과 먹이 관계는 학생 브라우저로 보내지 않는다. 학생에게는 publicScenario()의 결과만 전달된다.

export type Relation =
  | { type: "eats"; predator: string; prey: string }
  | { type: "competes"; a: string; b: string };

export interface Organism {
  id: string;
  /** 학생 화면에 처음부터 보이는 이름 (본 탐구: 알파벳, 연습: 실제 이름) */
  label: string;
  /** 실제 생물 이름 (정답 공개 후에만 노출) */
  name: string;
  emoji: string;
  /** 영양 단계: 1 생산자, 2 1차 소비자, 3 2차 소비자, 4 최종 소비자 */
  level: number;
  role: string;
  /** 초기(평형) 개체 수 */
  N: number;
  note?: string;
}

export interface FocusInfo {
  id: string;
  title: string;
  status: string;
  description: string;
  threats: string[];
  actions: string[];
  sdg: string;
  sourceNote: string;
}

export interface Scenario {
  id: string;
  title: string;
  session: string;
  namesPublic: boolean;
  missionTitle: string;
  mission: string[];
  organisms: Organism[];
  relations: Relation[];
  /** 판별 실험에서 허용하는 조작 폭(%) — 모든 값에서 판별 규칙이 성립하는지 src/lib/sim.test.ts에서 검증한다 */
  allowedChanges: number[];
  coefficients: { predatorOnPrey: number; preyOnPredator: number; competition: number };
  longRun?: { targetId: string; options: { key: string; label: string; changePct: number }[] };
  focus?: FocusInfo;
  /** 멸종위기종(focus) 회복 방안 탐구·모둠 토의 활동 포함 여부 (4계층만) */
  conservation?: boolean;
}

const COEFFICIENTS = { predatorOnPrey: -0.4, preyOnPredator: 0.3, competition: -0.3 };
const ALLOWED_CHANGES = [-50, -25, 25, 50, 100];

const GOLDEN_FROG: FocusInfo = {
  id: "D",
  title: "D의 정체는 금개구리입니다",
  status: "멸종위기 야생생물 Ⅱ급 (환경부 지정) · 한국 고유종",
  description:
    "금개구리는 논, 둠벙, 습지 주변에 사는 한국 고유의 개구리입니다. 메뚜기·방아깨비 같은 곤충을 먹으며, 실제 논 생태계에서는 왜가리 같은 새의 먹이가 되기도 하여 먹이 그물의 중요한 고리를 잇습니다.",
  threats: [
    "논·습지의 매립과 개발로 인한 서식지 감소",
    "농약 사용과 수질 오염",
    "농수로의 콘크리트화로 이동 통로 단절",
    "황소개구리 등 외래종에 의한 포식·경쟁",
  ],
  actions: [
    "습지·둠벙 등 서식지 보전과 복원",
    "친환경 농법으로 농약 사용 줄이기",
    "생태 통로가 있는 농수로 설계",
    "외래종 관리와 시민 모니터링 참여",
  ],
  sdg: "SDG 15 육상 생태계 보전 — 육상 생태계를 보호·복원하고 생물다양성 손실을 막는다.",
  sourceNote:
    "보호 등급과 위협 요인은 수업 전 국립생물자원관·환경부 멸종위기종 자료 등 공식 자료로 확인하고 출처를 기록하세요.",
};

export const MAIN_SCENARIO: Scenario = {
  id: "main",
  title: "미지의 먹이 그물을 찾아라 (4계층)",
  session: "3차시 · 본 탐구 4계층",
  namesPublic: false,
  missionTitle: "생물 D가 사라지고 있다!",
  mission: [
    "한 농촌 습지 생태계에서 생물 D의 개체 수가 해마다 줄어들고 있다는 보고가 들어왔습니다. D는 멸종위기에 처한 생물입니다.",
    "우리 연구팀의 최종 목표는 생태계의 평형을 해치지 않으면서 D의 개체 수를 회복시킬 방법을 찾는 것입니다. 그러려면 먼저 D를 둘러싼 보이지 않는 먹이 관계를 밝혀야 합니다.",
    "생물 A~J의 개체 수를 한 번에 하나씩 조절하며 먹이 관계를 밝히고, 어떤 조작이 D를 늘리는지, 그때 생태계 전체는 어떻게 변하는지 연구 노트에 가설과 결과로 기록해 봅시다!",
  ],
  // 라벨은 영양 단계 순서가 드러나지 않도록 섞어서 배정했다.
  organisms: [
    { id: "A", label: "A", name: "메뚜기", emoji: "🦗", level: 2, role: "1차 소비자", N: 400 },
    { id: "B", label: "B", name: "참나무(도토리·낙엽)", emoji: "🌳", level: 1, role: "생산자", N: 120 },
    { id: "C", label: "C", name: "두더지", emoji: "🐀", level: 3, role: "2차 소비자", N: 40 },
    { id: "D", label: "D", name: "금개구리", emoji: "🐸", level: 3, role: "2차 소비자", N: 60, note: "멸종위기 야생생물 Ⅱ급 · 한국 고유종" },
    { id: "E", label: "E", name: "강아지풀", emoji: "🌾", level: 1, role: "생산자", N: 1500 },
    { id: "F", label: "F", name: "왜가리", emoji: "🪶", level: 4, role: "최종 소비자", N: 20 },
    { id: "G", label: "G", name: "지렁이", emoji: "🪱", level: 2, role: "1차 소비자(낙엽을 먹음)", N: 800 },
    { id: "H", label: "H", name: "벼", emoji: "🌱", level: 1, role: "생산자", N: 2000 },
    { id: "I", label: "I", name: "방아깨비", emoji: "🦗", level: 2, role: "1차 소비자", N: 300 },
    { id: "J", label: "J", name: "민들레", emoji: "🌼", level: 1, role: "생산자", N: 1000 },
  ],
  relations: [
    { type: "eats", predator: "F", prey: "D" }, // 왜가리 → 금개구리
    { type: "eats", predator: "F", prey: "C" }, // 왜가리 → 두더지
    { type: "eats", predator: "D", prey: "A" }, // 금개구리 → 메뚜기
    { type: "eats", predator: "D", prey: "I" }, // 금개구리 → 방아깨비
    { type: "eats", predator: "C", prey: "G" }, // 두더지 → 지렁이
    { type: "eats", predator: "A", prey: "H" }, // 메뚜기 → 벼
    { type: "eats", predator: "A", prey: "E" }, // 메뚜기 → 강아지풀
    { type: "eats", predator: "I", prey: "E" }, // 방아깨비 → 강아지풀
    { type: "eats", predator: "I", prey: "J" }, // 방아깨비 → 민들레
    { type: "eats", predator: "G", prey: "B" }, // 지렁이 → 참나무 낙엽
  ],
  allowedChanges: ALLOWED_CHANGES,
  coefficients: COEFFICIENTS,
  longRun: {
    targetId: "D",
    options: [
      { key: "decrease", label: "D를 절반으로 줄인 채 유지", changePct: -50 },
      { key: "remove", label: "D 제거 (개체 수 0)", changePct: -100 },
    ],
  },
  focus: GOLDEN_FROG,
  conservation: true,
};

/** 3계층(생산자 3 - 1차 소비자 2 - 2차 소비자 1) 버전. 4계층 먹이 그물의 일부이며 D(금개구리)를 최상위에 둔다.
 * 정체 공개 시 'D의 정체는 금개구리' 안내와 보전 탐구는 4계층에서만 다루므로 focus를 두지 않는다. */
export const MAIN3_SCENARIO: Scenario = {
  id: "main3",
  title: "미지의 먹이 그물을 찾아라 (3계층)",
  session: "2차시 · 본 탐구 3계층",
  namesPublic: false,
  missionTitle: "생물 D가 사라지고 있다!",
  mission: [
    "한 농촌 논 생태계에서 생물 D의 개체 수가 해마다 줄어들고 있다는 보고가 들어왔습니다. D는 멸종위기에 처한 생물입니다.",
    "D가 사라지면 이 생태계에는 어떤 일이 일어날까요? 그 영향을 예측하려면 먼저 보이지 않는 먹이 관계를 밝혀야 합니다.",
    "여러분은 이제 생태 조사 연구원입니다. 정체를 알 수 없는 생물 A~F의 개체 수를 한 번에 하나씩 조절해 보고, 다른 생물의 반응을 근거로 먹이 관계를 나타내 봅시다!",
  ],
  // 라벨은 영양 단계 순서가 드러나지 않도록 섞어서 배정했다. D는 4계층과 같은 금개구리.
  organisms: [
    { id: "A", label: "A", name: "메뚜기", emoji: "🦗", level: 2, role: "1차 소비자", N: 400 },
    { id: "B", label: "B", name: "민들레", emoji: "🌼", level: 1, role: "생산자", N: 1000 },
    { id: "C", label: "C", name: "방아깨비", emoji: "🦗", level: 2, role: "1차 소비자", N: 300 },
    { id: "D", label: "D", name: "금개구리", emoji: "🐸", level: 3, role: "2차 소비자(최종 소비자)", N: 60, note: "멸종위기 야생생물 Ⅱ급 · 한국 고유종" },
    { id: "E", label: "E", name: "벼", emoji: "🌱", level: 1, role: "생산자", N: 2000 },
    { id: "F", label: "F", name: "강아지풀", emoji: "🌾", level: 1, role: "생산자", N: 1500 },
  ],
  relations: [
    { type: "eats", predator: "D", prey: "A" }, // 금개구리 → 메뚜기
    { type: "eats", predator: "D", prey: "C" }, // 금개구리 → 방아깨비
    { type: "eats", predator: "A", prey: "E" }, // 메뚜기 → 벼
    { type: "eats", predator: "A", prey: "F" }, // 메뚜기 → 강아지풀
    { type: "eats", predator: "C", prey: "F" }, // 방아깨비 → 강아지풀
    { type: "eats", predator: "C", prey: "B" }, // 방아깨비 → 민들레
  ],
  allowedChanges: ALLOWED_CHANGES,
  coefficients: COEFFICIENTS,
  longRun: MAIN_SCENARIO.longRun,
};

export const PRACTICE_SCENARIO: Scenario = {
  id: "practice",
  title: "연습 생태계",
  session: "1차시 · 탐구 방법 발견",
  namesPublic: true,
  missionTitle: "탐구 방법을 먼저 찾아보자",
  mission: [
    "이 연습 생태계에는 풀, 토끼, 고라니, 여우가 삽니다. 생물 이름은 공개되어 있지만 누가 누구와 어떤 관계인지는 실험으로 확인해야 합니다.",
    "한 생물만 늘리거나 줄였을 때 다른 생물이 어떻게 변하는지 관찰하고, 그 결과를 '~하면 ~이다' 꼴의 명제로 기록해 봅시다.",
    "한 방향 실험 결과만으로 포식 관계라고 단정할 수 있을까요? 반례를 찾아보세요.",
  ],
  organisms: [
    { id: "grass", label: "풀", name: "풀", emoji: "🌿", level: 1, role: "생산자", N: 1000 },
    { id: "rabbit", label: "토끼", name: "토끼", emoji: "🐇", level: 2, role: "1차 소비자", N: 200 },
    { id: "deer", label: "고라니", name: "고라니", emoji: "🦌", level: 2, role: "1차 소비자", N: 80 },
    { id: "fox", label: "여우", name: "여우", emoji: "🦊", level: 3, role: "2차 소비자", N: 30 },
  ],
  relations: [
    { type: "eats", predator: "rabbit", prey: "grass" },
    { type: "eats", predator: "deer", prey: "grass" },
    { type: "eats", predator: "fox", prey: "rabbit" },
    { type: "competes", a: "rabbit", b: "deer" },
  ],
  allowedChanges: ALLOWED_CHANGES,
  coefficients: COEFFICIENTS,
};

/** 화면 탭 순서: 1차시 연습(숨김) → 2차시 3계층(기본) → 3차시 4계층(도전) */
export const SCENARIOS: Record<string, Scenario> = {
  [PRACTICE_SCENARIO.id]: PRACTICE_SCENARIO,
  [MAIN3_SCENARIO.id]: MAIN3_SCENARIO,
  [MAIN_SCENARIO.id]: MAIN_SCENARIO,
};

export function getScenario(id: string | null | undefined): Scenario | null {
  if (!id) return null;
  return SCENARIOS[id] ?? null;
}

export interface PublicOrganism {
  id: string;
  label: string;
  N: number;
  name?: string;
  emoji?: string;
}

export interface PublicScenario {
  id: string;
  title: string;
  session: string;
  namesPublic: boolean;
  missionTitle: string;
  mission: string[];
  organisms: PublicOrganism[];
  allowedChanges: number[];
  longRunOptions: { key: string; label: string }[];
  focusId: string | null;
  /** 멸종위기종 회복 방안 탐구·모둠 토의 활동 포함 여부 */
  conservation: boolean;
  /** 관계도 판의 칸(영양 단계) 수 */
  layerCount: number;
  /** 경쟁 관계를 그릴 수 있는지 (연습 시나리오만) */
  allowCompetition: boolean;
}

/** 학생에게 보내도 안전한 정보만 추린다. 관계·계수·실제 이름(비공개 시나리오)은 제외. */
export function publicScenario(s: Scenario): PublicScenario {
  return {
    id: s.id,
    title: s.title,
    session: s.session,
    namesPublic: s.namesPublic,
    missionTitle: s.missionTitle,
    mission: s.mission,
    organisms: s.organisms.map((o) =>
      s.namesPublic
        ? { id: o.id, label: o.label, N: o.N, name: o.name, emoji: o.emoji }
        : { id: o.id, label: o.label, N: o.N },
    ),
    allowedChanges: s.allowedChanges,
    longRunOptions: s.longRun?.options.map(({ key, label }) => ({ key, label })) ?? [],
    focusId: s.focus?.id ?? null,
    conservation: Boolean(s.conservation && s.focus),
    layerCount: Math.max(...s.organisms.map((o) => o.level)),
    allowCompetition: s.relations.some((r) => r.type === "competes"),
  };
}

export interface RevealData {
  organisms: Omit<Organism, never>[];
  relations: Relation[];
  focus: FocusInfo | null;
}

/** 정답을 맞힌 모둠에게만 보내는 공개 자료 */
export function revealData(s: Scenario): RevealData {
  return { organisms: s.organisms, relations: s.relations, focus: s.focus ?? null };
}
