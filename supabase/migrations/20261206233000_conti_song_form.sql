-- 별무리 찬양 콘티 · 송폼(Song Form) 컬럼 추가
-- 곡마다 'INTRO - V1 - V2 - C - V3 - C - V4 - C*2 - OUTRO' 처럼 진행 순서를 적어 둔다.
-- 인쇄·공유·현장 모드에서 '[Key] [곡명] : [송폼]' 한 줄로 보인다.
-- 기존 20261206140500_conti_core.sql 은 건드리지 않고 새 파일로만 더한다(푸시하면 Actions 가 자동 반영).

alter table conti.conti_items
  add column if not exists song_form text;

comment on column conti.conti_items.song_form is '송폼 — 곡 진행 순서 (예: INTRO - V1 - V2 - C - V3 - C*2 - OUTRO)';
