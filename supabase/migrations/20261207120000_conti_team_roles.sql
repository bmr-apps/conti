-- 별무리 찬양 콘티 · 팀원 배정(team_roles) 컬럼 추가
-- 콘티마다 '인도 · Key1 · Key2 · 드럼 · 어쿠스틱 · 일렉 · 베이스 · 싱어(남) · 싱어(여)' 처럼
-- 역할과 이름을 순서대로 담는다. 예: [{"role":"인도","name":"조은길"},{"role":"Key1","name":"심하영"}]
-- 이 값으로 카톡·문자 안내문의 마지막 팀원 줄을 만든다(편집기의 📋 안내문 복사).
-- 기존 마이그레이션 파일은 고치지 않고 새 파일로만 더한다(푸시하면 Actions 가 자동 반영).

alter table conti.contis
  add column if not exists team_roles jsonb not null default '[]'::jsonb;

comment on column conti.contis.team_roles is '팀원 배정 — [{"role":"인도","name":"조은길"}, …] 순서대로 안내문에 적힌다';
