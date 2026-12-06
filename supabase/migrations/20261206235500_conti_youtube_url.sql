-- 별무리 찬양 콘티 · 유튜브 참고 영상 주소(youtube_url) 컬럼 추가
-- 곡 보관함(conti.songs)과 콘티 안의 곡(conti.conti_items) 모두에 참고 영상 링크를 둔다.
--   · 곡 보관함: 자주 부르는 곡의 '공식/참고 영상'을 한 번 저장해 두면 콘티에 담을 때 함께 온다.
--   · 콘티 안의 곡: 이 콘티에서 쓸 영상(다른 버전·라이브)을 곡마다 바꿔 둘 수 있다. 팀원 공유 화면에 '▶ 참고 영상'으로 보인다.
-- 기존 마이그레이션 파일은 고치지 않고 새 파일로만 더한다(푸시하면 Actions 가 자동 반영).

alter table conti.songs
  add column if not exists youtube_url text;

comment on column conti.songs.youtube_url is '참고 유튜브 영상 주소 (https://www.youtube.com/watch?v=…)';

alter table conti.conti_items
  add column if not exists youtube_url text;

comment on column conti.conti_items.youtube_url is '이 콘티에서 쓰는 참고 유튜브 영상 주소 — 공유 화면의 ▶ 참고 영상';
