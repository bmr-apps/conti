-- 별무리 찬양 콘티 · 핵심 표 3개 (곡 보관함 · 콘티 · 콘티 안의 곡 순서)
-- 규칙: 모든 객체는 conti. 스키마 안, 정책에서는 auth.uid() 대신 bmr.uid().
-- 푸시하면 GitHub Actions(deploy.yml)가 npm run db:migrate 로 자동 반영한다.

-- 0) updated_at 자동 갱신 ---------------------------------------------------
create or replace function conti.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1) 곡 보관함 -------------------------------------------------------------
create table if not exists conti.songs (
  id            bigint generated always as identity primary key,
  owner         uuid not null default bmr.uid(),
  title         text not null,
  artist        text,                         -- 아티스트 / 작곡
  default_key   text,                         -- 기본 키 (예: G, Bb, Am)
  bpm           int,
  duration_sec  int,                          -- 곡 길이(초, 선택)
  tags          text[] not null default '{}', -- 예: {채플,감사,새학기}
  lyrics        text,                         -- 가사 / 메모
  sheet_path    text,                         -- Storage conti 버킷 경로 (<내 아이디>/songs/…)
  sheet_mime    text,                         -- image/png, image/jpeg, image/webp, application/pdf
  sheet_name    text,                         -- 올린 파일 이름
  sheet_share_url   text,                     -- 공유 뷰용 장기 서명 URL (인도자 브라우저가 만든다)
  sheet_share_exp   timestamptz,              -- 위 URL 만료 시각
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table conti.songs enable row level security;

create policy "내 곡 읽기" on conti.songs
  for select to authenticated using (owner = (select bmr.uid()));
create policy "내 곡 쓰기" on conti.songs
  for insert to authenticated with check (owner = (select bmr.uid()));
create policy "내 곡 고치기" on conti.songs
  for update to authenticated using (owner = (select bmr.uid())) with check (owner = (select bmr.uid()));
create policy "내 곡 지우기" on conti.songs
  for delete to authenticated using (owner = (select bmr.uid()));

create index if not exists songs_owner_title_idx on conti.songs (owner, title);

drop trigger if exists songs_touch on conti.songs;
create trigger songs_touch before update on conti.songs
  for each row execute function conti.touch_updated_at();

-- 2) 콘티 ------------------------------------------------------------------
create table if not exists conti.contis (
  id            bigint generated always as identity primary key,
  owner         uuid not null default bmr.uid(),
  title         text not null,                -- 예배/채플명 (예: 12월 둘째 주 학생 채플)
  service_date  date,
  worship_type  text not null default '채플'
                check (worship_type in ('채플', '수요예배', '주일예배', '수련회', '기도회', '기타')),
  leader        text,                         -- 인도자
  theme         text,                         -- 주제 / 본문 말씀
  notes         text,                         -- 전체 진행 메모
  share_token   text unique,                  -- 팀원 공유 링크 토큰
  is_shared     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table conti.contis enable row level security;

create policy "내 콘티 읽기" on conti.contis
  for select to authenticated using (owner = (select bmr.uid()));
create policy "내 콘티 쓰기" on conti.contis
  for insert to authenticated with check (owner = (select bmr.uid()));
create policy "내 콘티 고치기" on conti.contis
  for update to authenticated using (owner = (select bmr.uid())) with check (owner = (select bmr.uid()));
create policy "내 콘티 지우기" on conti.contis
  for delete to authenticated using (owner = (select bmr.uid()));

create index if not exists contis_owner_date_idx on conti.contis (owner, service_date desc nulls last);
create index if not exists contis_share_idx on conti.contis (share_token) where share_token is not null;

drop trigger if exists contis_touch on conti.contis;
create trigger contis_touch before update on conti.contis
  for each row execute function conti.touch_updated_at();

-- 3) 콘티 안의 곡 순서 -----------------------------------------------------
create table if not exists conti.conti_items (
  id              bigint generated always as identity primary key,
  conti_id        bigint not null references conti.contis(id) on delete cascade,
  song_id         bigint references conti.songs(id) on delete set null,
  position        int not null default 0,
  title           text not null,              -- 콘티에서 보이는 곡 이름 (곡이 지워져도 남는다)
  song_key        text,                       -- 이 콘티에서의 조/Key (이조한 값)
  bpm             int,
  transition_note text,                       -- 전환 멘트 · 인도자 메모 · 파트 지시
  sheet_path      text,                       -- 콘티 전용 악보 (보관함 악보를 덮어쓸 때)
  sheet_mime      text,
  sheet_share_url text,                       -- 공유 뷰용 장기 서명 URL
  sheet_share_exp timestamptz,
  created_at      timestamptz not null default now()
);

alter table conti.conti_items enable row level security;

create policy "내 콘티 곡 읽기" on conti.conti_items
  for select to authenticated using (
    exists (select 1 from conti.contis c where c.id = conti_id and c.owner = (select bmr.uid()))
  );
create policy "내 콘티 곡 쓰기" on conti.conti_items
  for insert to authenticated with check (
    exists (select 1 from conti.contis c where c.id = conti_id and c.owner = (select bmr.uid()))
    and (song_id is null or exists (select 1 from conti.songs s where s.id = song_id and s.owner = (select bmr.uid())))
  );
create policy "내 콘티 곡 고치기" on conti.conti_items
  for update to authenticated using (
    exists (select 1 from conti.contis c where c.id = conti_id and c.owner = (select bmr.uid()))
  ) with check (
    exists (select 1 from conti.contis c where c.id = conti_id and c.owner = (select bmr.uid()))
  );
create policy "내 콘티 곡 지우기" on conti.conti_items
  for delete to authenticated using (
    exists (select 1 from conti.contis c where c.id = conti_id and c.owner = (select bmr.uid()))
  );

create index if not exists conti_items_conti_idx on conti.conti_items (conti_id, position);

-- 4) 권한 (기본은 읽기만 주어지므로 쓰기를 직접 준다) ----------------------
grant select, insert, update, delete on conti.songs to authenticated;
grant select, insert, update, delete on conti.contis to authenticated;
grant select, insert, update, delete on conti.conti_items to authenticated;
grant usage, select on all sequences in schema conti to authenticated;
