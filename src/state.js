// 화면끼리 함께 쓰는 상태 — 로그인 사용자, 곡 보관함, 콘티 목록
export const S = {
  user: null,
  songs: [],
  contis: [],
  counts: new Map(),
  stageCleanup: null,
  printTitle: '',
};

export function resetData() {
  S.songs = [];
  S.contis = [];
  S.counts = new Map();
}
