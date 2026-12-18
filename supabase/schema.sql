-- 미지의 먹이 그물을 찾아라 — Supabase 스키마
-- Supabase 대시보드 > SQL Editor에서 한 번 실행하세요.
-- 서버(Next.js API)만 service_role 키로 접근하므로 RLS를 켜고 정책은 만들지 않습니다.
-- (anon 키로는 어떤 테이블도 읽거나 쓸 수 없습니다.)

create table if not exists classes (
  code text primary key,
  hint_cap int not null default 2,
  revealed boolean not null default false,   -- 교사가 학급 전체에 생물의 정체를 공개했는지
  created_at timestamptz not null default now()
);

create table if not exists groups (
  id text primary key,                       -- `${class_code}:${group_no}`
  class_code text not null references classes(code) on delete cascade,
  group_no int not null,
  members jsonb not null default '[]'::jsonb, -- 이 조로 입장한 학생 이름
  hint_level jsonb not null default '{}'::jsonb,
  last_focus jsonb not null default '{}'::jsonb,
  solved jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists groups_class_idx on groups(class_code);

create table if not exists experiments (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  exp_no int not null,
  target text not null,
  change_pct int not null,
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists memos (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  version int not null,
  content text not null,
  linked_experiments int[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists ai_interactions (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  kind text not null,                        -- 'feedback' | 'help'
  input text not null default '',
  diagnosis text not null default '',
  mismatch boolean not null default false,
  hint_level int not null default 0,
  focus text not null default '',
  question text not null default '',
  source text not null default 'rule',       -- 'llm' | 'rule'
  created_at timestamptz not null default now()
);

create table if not exists submissions (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  relations jsonb not null,
  correct_count int not null,
  wrong_count int not null,
  missing_count int not null,
  is_correct boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists long_runs (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  option_key text not null,
  prediction text not null default '',
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists reports (
  id bigserial primary key,
  class_code text not null,
  group_id text not null,
  scenario_id text not null,
  summary jsonb not null,
  reflection text not null default '',
  student_name text not null default '',
  created_at timestamptz not null default now()
);

-- 이전 버전 스키마로 만든 DB를 위한 열 추가
alter table groups add column if not exists members jsonb not null default '[]'::jsonb;
alter table reports add column if not exists student_name text not null default '';

do $$
declare t text;
begin
  foreach t in array array['experiments','memos','ai_interactions','submissions','long_runs','reports'] loop
    execute format('create index if not exists %I on %I (class_code, group_id, scenario_id)', t || '_lookup_idx', t);
  end loop;
  foreach t in array array['classes','groups','experiments','memos','ai_interactions','submissions','long_runs','reports'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- 최근 생성된 Supabase 프로젝트는 service_role에 테이블 권한을 자동으로 주지 않습니다.
-- (anon·authenticated에는 권한을 주지 않습니다.)
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 멸종위기종 회복 탐구 업데이트: 기존 DB에는 아래 한 줄만 추가로 실행하세요.
alter table classes add column if not exists revealed boolean not null default false;
