// 저장소 추상화 (서버 전용).
// SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 설정되면 Supabase를, 아니면 메모리 저장소(개발용, 서버 재시작 시 초기화)를 사용한다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const EVENT_TABLES = [
  "experiments",
  "memos",
  "ai_interactions",
  "submissions",
  "long_runs",
  "reports",
] as const;
export type EventTable = (typeof EVENT_TABLES)[number];

/** 이름 목록에 새 이름을 중복 없이 더한다. */
export function addMember(
  members: string[] | null | undefined,
  name: string,
): string[] {
  const list = Array.isArray(members) ? members : [];
  return name && !list.includes(name) ? [...list, name] : list;
}

/** 학생 이름: 앞뒤 공백 제거, 연속 공백 정리, 20자 제한 */
export function normalizeStudentName(raw: unknown): string {
  return typeof raw === "string"
    ? raw.replace(/\s+/g, " ").trim().slice(0, 30)
    : "";
}

/** 학번(예: 10313 = 1학년 3반 13번)을 검사하고, 학년·반으로 학급 코드(예: "1-3")를 만든다. */
export function parseStudentId(
  raw: unknown,
): { id: string; classCode: string } | null {
  const id =
    typeof raw === "string"
      ? raw.replace(/\s/g, "")
      : typeof raw === "number"
        ? String(raw)
        : "";
  const m = /^([1-6])(\d{2})(\d{2})$/.exec(id);
  if (!m || Number(m[2]) < 1 || Number(m[3]) < 1) return null;
  return { id, classCode: `${m[1]}-${Number(m[2])}` };
}

export interface ClassRow {
  code: string;
  hint_cap: number;
  /** 교사가 학급 전체에 생물의 정체를 공개했는지 */
  revealed?: boolean;
  created_at: string;
}

export interface GroupRow {
  id: string;
  class_code: string;
  group_no: number;
  /** 이 조로 입장한 학생 이름 목록 */
  members: string[];
  /** 시나리오별 현재 힌트 단계 */
  hint_level: Record<string, number>;
  /** 시나리오별 직전 AI 발문 쟁점 */
  last_focus: Record<string, string>;
  /** 시나리오별 정답 여부 */
  solved: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface EventBase {
  id?: number;
  class_code: string;
  group_id: string;
  scenario_id: string;
  created_at?: string;
}

export interface ExperimentRow extends EventBase {
  exp_no: number;
  target: string;
  change_pct: number;
  before: Record<string, number>;
  after: Record<string, number>;
}
export interface MemoRow extends EventBase {
  version: number;
  content: string;
  linked_experiments: number[];
}
export interface AiRow extends EventBase {
  kind: "feedback" | "help";
  input: string;
  diagnosis: string;
  mismatch: boolean;
  hint_level: number;
  focus: string;
  question: string;
  source: "llm" | "rule";
}
export interface SubmissionRow extends EventBase {
  relations: unknown;
  correct_count: number;
  wrong_count: number;
  missing_count: number;
  is_correct: boolean;
}
export interface LongRunRow extends EventBase {
  option_key: string;
  prediction: string;
  result: unknown;
}
export interface ReportRow extends EventBase {
  summary: unknown;
  reflection: string;
  /** 리포트를 제출한 학생 이름 */
  student_name?: string;
}

export type RowOf<T extends EventTable> = T extends "experiments"
  ? ExperimentRow
  : T extends "memos"
    ? MemoRow
    : T extends "ai_interactions"
      ? AiRow
      : T extends "submissions"
        ? SubmissionRow
        : T extends "long_runs"
          ? LongRunRow
          : ReportRow;

export const DEFAULT_HINT_CAP = 2;

interface Store {
  getClass(code: string): Promise<ClassRow>;
  setHintCap(code: string, cap: number): Promise<void>;
  setRevealed(code: string, revealed: boolean): Promise<void>;
  joinGroup(
    classCode: string,
    groupNo: number,
    name: string,
  ): Promise<GroupRow>;
  getGroup(id: string): Promise<GroupRow | null>;
  updateGroup(
    id: string,
    patch: Partial<Pick<GroupRow, "hint_level" | "last_focus" | "solved">>,
  ): Promise<void>;
  listGroups(classCode: string): Promise<GroupRow[]>;
  insert<T extends EventTable>(table: T, row: RowOf<T>): Promise<RowOf<T>>;
  list<T extends EventTable>(
    table: T,
    filter: { group_id?: string; class_code?: string; scenario_id?: string },
  ): Promise<RowOf<T>[]>;
  deleteClass(code: string): Promise<void>;
}

const now = () => new Date().toISOString();

// ---------------------------------------------------------------- 메모리 저장소
interface MemoryDb {
  classes: Map<string, ClassRow>;
  groups: Map<string, GroupRow>;
  events: Record<EventTable, (EventBase & Record<string, unknown>)[]>;
  seq: number;
}

const g = globalThis as unknown as { __foodwebMemoryDb?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!g.__foodwebMemoryDb) {
    g.__foodwebMemoryDb = {
      classes: new Map(),
      groups: new Map(),
      events: Object.fromEntries(
        EVENT_TABLES.map((t) => [t, []]),
      ) as unknown as MemoryDb["events"],
      seq: 0,
    };
  }
  return g.__foodwebMemoryDb;
}

const memoryStore: Store = {
  async getClass(code) {
    const db = memoryDb();
    let c = db.classes.get(code);
    if (!c) {
      c = { code, hint_cap: DEFAULT_HINT_CAP, revealed: false, created_at: now() };
      db.classes.set(code, c);
    }
    return { ...c };
  },
  async setHintCap(code, cap) {
    const c = await this.getClass(code);
    memoryDb().classes.set(code, { ...c, hint_cap: cap });
  },
  async setRevealed(code, revealed) {
    const c = await this.getClass(code);
    memoryDb().classes.set(code, { ...c, revealed });
  },
  async joinGroup(classCode, groupNo, name) {
    const db = memoryDb();
    await this.getClass(classCode);
    const id = groupId(classCode, groupNo);
    let row = db.groups.get(id);
    if (!row) {
      row = {
        id,
        class_code: classCode,
        group_no: groupNo,
        members: [],
        hint_level: {},
        last_focus: {},
        solved: {},
        created_at: now(),
        updated_at: now(),
      };
      db.groups.set(id, row);
    }
    row.members = addMember(row.members, name);
    return structuredClone(row);
  },
  async getGroup(id) {
    const row = memoryDb().groups.get(id);
    return row ? structuredClone(row) : null;
  },
  async updateGroup(id, patch) {
    const db = memoryDb();
    const row = db.groups.get(id);
    if (row)
      db.groups.set(id, {
        ...row,
        ...structuredClone(patch),
        updated_at: now(),
      });
  },
  async listGroups(classCode) {
    return [...memoryDb().groups.values()]
      .filter((r) => r.class_code === classCode)
      .sort((a, b) => a.group_no - b.group_no)
      .map((r) => structuredClone(r));
  },
  async insert(table, row) {
    const db = memoryDb();
    const full = { ...structuredClone(row), id: ++db.seq, created_at: now() };
    db.events[table].push(
      full as unknown as EventBase & Record<string, unknown>,
    );
    return structuredClone(full) as typeof row;
  },
  async list(table, filter) {
    return memoryDb()
      .events[table].filter(
        (r) =>
          (!filter.group_id || r.group_id === filter.group_id) &&
          (!filter.class_code || r.class_code === filter.class_code) &&
          (!filter.scenario_id || r.scenario_id === filter.scenario_id),
      )
      .map((r) => structuredClone(r)) as never;
  },
  async deleteClass(code) {
    const db = memoryDb();
    for (const t of EVENT_TABLES)
      db.events[t] = db.events[t].filter((r) => r.class_code !== code);
    for (const [id, r] of db.groups)
      if (r.class_code === code) db.groups.delete(id);
    db.classes.delete(code);
  },
};

// ---------------------------------------------------------------- Supabase 저장소
function supabaseStore(client: SupabaseClient): Store {
  const must = <T>(res: { data: T; error: { message: string } | null }): T => {
    if (res.error) throw new Error(`DB 오류: ${res.error.message}`);
    return res.data;
  };
  return {
    async getClass(code) {
      const found = must(
        await client.from("classes").select("*").eq("code", code).maybeSingle(),
      );
      if (found) return found as ClassRow;
      must(
        await client
          .from("classes")
          .upsert(
            { code, hint_cap: DEFAULT_HINT_CAP },
            { onConflict: "code", ignoreDuplicates: true },
          ),
      );
      return must(
        await client.from("classes").select("*").eq("code", code).single(),
      ) as ClassRow;
    },
    async setHintCap(code, cap) {
      await this.getClass(code);
      must(
        await client.from("classes").update({ hint_cap: cap }).eq("code", code),
      );
    },
    async setRevealed(code, revealed) {
      await this.getClass(code);
      must(
        await client.from("classes").update({ revealed }).eq("code", code),
      );
    },
    async joinGroup(classCode, groupNo, name) {
      await this.getClass(classCode);
      const id = groupId(classCode, groupNo);
      must(
        await client
          .from("groups")
          .upsert(
            { id, class_code: classCode, group_no: groupNo },
            { onConflict: "id", ignoreDuplicates: true },
          ),
      );
      const row = must(
        await client.from("groups").select("*").eq("id", id).single(),
      ) as GroupRow;
      const members = addMember(row.members, name);
      if (members.length !== (row.members ?? []).length) {
        must(await client.from("groups").update({ members }).eq("id", id));
      }
      return { ...row, members };
    },
    async getGroup(id) {
      return must(
        await client.from("groups").select("*").eq("id", id).maybeSingle(),
      ) as GroupRow | null;
    },
    async updateGroup(id, patch) {
      must(
        await client
          .from("groups")
          .update({ ...patch, updated_at: now() })
          .eq("id", id),
      );
    },
    async listGroups(classCode) {
      return must(
        await client
          .from("groups")
          .select("*")
          .eq("class_code", classCode)
          .order("group_no"),
      ) as GroupRow[];
    },
    async insert(table, row) {
      return must(
        await client.from(table).insert(row).select().single(),
      ) as typeof row;
    },
    async list(table, filter) {
      let q = client.from(table).select("*");
      if (filter.group_id) q = q.eq("group_id", filter.group_id);
      if (filter.class_code) q = q.eq("class_code", filter.class_code);
      if (filter.scenario_id) q = q.eq("scenario_id", filter.scenario_id);
      return must(await q.order("id")) as never;
    },
    async deleteClass(code) {
      for (const t of EVENT_TABLES)
        must(await client.from(t).delete().eq("class_code", code));
      must(await client.from("groups").delete().eq("class_code", code));
      must(await client.from("classes").delete().eq("code", code));
    },
  };
}

let cached: Store | null = null;

export function storageMode(): "supabase" | "memory" {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? "supabase"
    : "memory";
}

export function store(): Store {
  if (cached) return cached;
  if (storageMode() === "supabase") {
    cached = supabaseStore(
      createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          auth: { persistSession: false, autoRefreshToken: false },
        },
      ),
    );
  } else {
    cached = memoryStore;
  }
  return cached;
}

export function normalizeClassCode(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  const cleaned = s.replace(/[^0-9A-Za-z가-힣_-]/g, "").slice(0, 20);
  return cleaned || "default";
}

export function groupId(classCode: string, groupNo: number): string {
  return `${classCode}:${groupNo}`;
}
