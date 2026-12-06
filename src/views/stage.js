// 현장 모드 — 예배 중 태블릿·폰에서 큰 글씨로 악보·Key·BPM·다음 곡·전환 멘트를 보며 넘긴다
import { S } from '../state.js';
import { esc, ICON, toast, fmtDate } from '../ui.js';
import { getConti, getItems, listSongs, sheetUrl } from '../api.js';
import { formOf } from '../songform.js';
import { keepAwake, releaseAwake, isAwake } from '../pwa.js';

export async function render(app, rawId, seq, alive) {
  const [conti, items] = await Promise.all([getConti(Number(rawId)), getItems(Number(rawId))]);
  if (!S.songs.length) S.songs = await listSongs();
  const songOf = (it) => (it.song_id ? S.songs.find((s) => s.id === it.song_id) ?? null : null);

  let index = 0;
  let mode = 'auto'; // auto | sheet | lyrics
  const sheets = new Map(); // item id → signed url | null

  document.title = `${conti.title} · 현장 모드`;
  app.innerHTML = `
    <div class="stage" id="stage">
      <div class="stage-head">
        <div>
          <div class="where">${esc(conti.worship_type)} · ${esc(fmtDate(conti.service_date))}</div>
          <div class="small">${esc(conti.title)}</div>
        </div>
        <div class="acts">
          <button type="button" class="btn sm" id="st-mode">${ICON.image} 악보</button>
          <button type="button" class="btn sm" id="st-exit">${ICON.close} 나가기</button>
        </div>
      </div>
      <div class="stage-main" id="st-main"></div>
      <div class="stage-nav">
        <button type="button" class="btn" id="st-prev">← 이전</button>
        <span class="where" id="st-pos" aria-live="polite"></span>
        <button type="button" class="btn" id="st-next">다음 곡 →</button>
      </div>
    </div>`;

  const main = document.getElementById('st-main');
  const posEl = document.getElementById('st-pos');
  const prevBtn = document.getElementById('st-prev');
  const nextBtn = document.getElementById('st-next');
  const modeBtn = document.getElementById('st-mode');

  const paint = async () => {
    if (!items.length) {
      main.innerHTML = `<p class="stage-empty">이 콘티에는 아직 곡이 없습니다. 편집 화면에서 곡을 담아 주세요.</p>`;
      posEl.textContent = '0 / 0';
      prevBtn.disabled = nextBtn.disabled = true;
      return;
    }
    const it = items[index];
    const song = songOf(it);
    const next = items[index + 1];
    posEl.textContent = `${index + 1} / ${items.length}`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === items.length - 1;

    let sheetReady = null;
    if (it.sheet_path) {
      if (!sheets.has(it.id)) sheets.set(it.id, await sheetUrl(it.sheet_path, 3600));
      sheetReady = sheets.get(it.id);
    }
    const showSheet = mode === 'sheet' || (mode === 'auto' && Boolean(sheetReady));
    const showLyrics = mode === 'lyrics' || (mode === 'auto' && !sheetReady);
    modeBtn.innerHTML = showSheet ? `${ICON.book} 가사` : `${ICON.image} 악보`;

    main.innerHTML = `
      <h2 class="stage-title">${esc(it.title)}</h2>
      <div class="stage-kv">
        ${it.song_key ? `<span class="stage-key">${esc(it.song_key)}</span>` : ''}
        ${it.bpm ? `<span class="stage-bpm">${it.bpm} BPM</span>` : ''}
        ${song?.artist ? `<span class="where">${esc(song.artist)}</span>` : ''}
      </div>
      ${formOf(it) ? `<div class="stage-form">${esc(formOf(it))}</div>` : ''}
      ${it.transition_note ? `<div class="stage-note">${esc(it.transition_note)}</div>` : ''}
      ${showSheet && sheetReady ? `<img class="stage-sheet" src="${esc(sheetReady)}" alt="${esc(it.title)} 악보">` : ''}
      ${showSheet && !sheetReady ? `<p class="stage-empty">올린 악보가 없습니다.${song?.lyrics || it.transition_note ? '' : ' 가사를 보관함에 넣어 두면 여기에 보입니다.'}</p>` : ''}
      ${showLyrics && song?.lyrics ? `<div class="stage-lyrics">${esc(song.lyrics)}</div>` : ''}
      ${showLyrics && !song?.lyrics ? `<p class="stage-empty">가사·메모가 없습니다. 곡 보관함에서 가사를 넣어 두세요.</p>` : ''}
      <div class="stage-next">${next ? `다음 · ${esc(next.title)}${next.song_key ? ` · ${esc(next.song_key)}` : ''}` : '마지막 곡입니다'}</div>`;
    if (seq !== undefined && typeof alive === 'function' && !alive()) return;
  };

  const step = (d) => {
    const next = index + d;
    if (next < 0 || next >= items.length) return;
    index = next;
    paint();
    main.scrollTop = 0;
  };

  await paint();

  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  modeBtn.addEventListener('click', () => {
    // 악보 → 가사 → 자동 순으로 돈다
    mode = mode === 'auto' ? 'sheet' : mode === 'sheet' ? 'lyrics' : 'auto';
    paint();
  });
  const exit = () => {
    cleanup();
    location.hash = `#/conti/${conti.id}`;
  };
  document.getElementById('st-exit').addEventListener('click', exit);

  let touch = null;
  const onTouchStart = (e) => { touch = e.touches?.[0] ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
  const onTouchEnd = (e) => {
    if (!touch) return;
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
  };
  main.addEventListener('touchstart', onTouchStart, { passive: true });
  main.addEventListener('touchend', onTouchEnd, { passive: true });

  const onKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Escape') exit();
  };
  window.addEventListener('keydown', onKey);

  await keepAwake();
  if (isAwake()) toast('화면이 꺼지지 않도록 설정했습니다. 좌우로 넘겨 곡을 바꿉니다.');

  function cleanup() {
    window.removeEventListener('keydown', onKey);
    main.removeEventListener('touchstart', onTouchStart);
    main.removeEventListener('touchend', onTouchEnd);
    releaseAwake();
    S.stageCleanup = null;
  }
  S.stageCleanup = cleanup;
}
