-- 별무리 찬양 콘티 · 팀 프리셋(자주 쓰는 팀원 명단) 표
-- 한 번 적어 둔 팀 구성을 이름(예: '주일 예배 기본팀', '학생 채플팀')으로 저장해 두고,
-- 다음 콘티에서 클릭 한 번으로 팀원 배정 칸에 그대로 채운다.
--   roles: [{"role":"인도","name":"조은길"},{"role":"Key1","name":"심하영"}, …] — 순서 그대로 쓴다.
-- 규칙: 모든 객체는 conti. 스키마 안, 정책에서는 auth.uid() 대신 bmr.uid().
-- 기존 마이그레이션 파일은 고치지 않고 새 파일로만 더한다(푸시하면 Actions 가 자동 반영).

create table if not exists conti.team_presets (
  id         bigint generated always as identity primary key,
  owner      uuid not null default bmr.uid(),
  name       text not null,                  -- 프리셋 이름 (예: 주일 예배 기본팀)
  roles      jsonb not null default '[]'::jsonb,  -- [{"role":"인도","name":"조은길"}, …]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_presets_name_len check (char_length(btrim(name)) between 1 and 40)
);

comment on table conti.team_presets is '팀 프리셋 — 자주 쓰는 팀원 명단을 이름으로 저장해 콘티에서 불러온다';
comment on column conti.team_presets.roles is '[{"role":"인도","name":"조은길"}, …] 역할·이름 순서';

alter table conti.team_presets enable row level security;

create policy "내 팀 프리셋 읽기" on conti.team_presets
  for select to authenticated using (owner = (select bmr.uid()));
create policy "내 팀 프리셋 쓰기" on conti.team_presets
  for insert to authenticated with check (owner = (select bmr.uid()));
create policy "내 팀 프리셋 고치기" on conti.team_presets
  for update to authenticated using (owner = (select bmr.uid())) with check (owner = (select bmr.uid()));
create policy "내 팀 프리셋 지우기" on conti.team_presets
  for delete to authenticated using (owner = (select bmr.uid()));

-- 같은 이름을 두 번 저장하지 않는다(대소문자 무시). 화면에서 같은 이름은 덮어쓰기로 안내한다.
create unique index if not exists team_presets_owner_name_uidx
  on conti.team_presets (owner, lower(btrim(name)));

create index if not exists team_presets_owner_updated_idx
  on conti.team_presets (owner, updated_at desc);

drop trigger if exists team_presets_touch on conti.team_presets;
create trigger team_presets_touch before update on conti.team_presets
  for each row execute function conti.touch_updated_at();

grant select, insert, update, delete on conti.team_presets to authenticated;
grant usage, select on all sequences in schema conti to authenticated;
