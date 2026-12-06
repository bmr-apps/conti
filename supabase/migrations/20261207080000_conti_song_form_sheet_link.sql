-- 별무리 찬양 콘티 · 곡 보관함 기본 송폼 + 악보 연동 표시
-- 1) conti.songs.default_song_form — 곡마다 기본 송폼을 저장해 두고, 콘티에 담을 때 그 곡의 송폼 칸에 자동으로 들어간다.
-- 2) conti.conti_items.sheet_sync — true 면 곡 보관함 악보와 연동(보관함에서 악보를 바꾸면 이 콘티도 함께 바뀐다),
--    false 면 이 콘티에서만 쓰는 악보(콘티에서 따로 올린 악보)다.
-- 기존 마이그레이션 파일은 고치지 않고 새 파일로만 더한다(푸시하면 Actions 가 자동 반영).

alter table conti.songs
  add column if not exists default_song_form text;

comment on column conti.songs.default_song_form is '기본 송폼 — 이 곡을 콘티에 담을 때 송폼 칸에 자동으로 들어가는 곡 진행 (예: INTRO - V1 - V2 - C - V3 - C*2 - OUTRO)';

alter table conti.conti_items
  add column if not exists sheet_sync boolean not null default true;

comment on column conti.conti_items.sheet_sync is 'true = 곡 보관함 악보와 연동, false = 이 콘티에서만 쓰는 악보';
