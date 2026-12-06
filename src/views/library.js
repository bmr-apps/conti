// 곡 보관함 — 자주 부르는 찬양을 Key·BPM·태그·가사·악보와 함께 저장한다
import { S } from '../state.js';
import { esc, ICON, openModal, closeModal, toast } from '../ui.js';
import { createSong, updateSong, deleteSong, uploadSheet, sheetUrl, deleteSheet, SHEET_TYPES } from '../api.js';
import { KEYS } from '../keys.js';

let query = '';
let tagFilter = '전체';

export async function render(app) {
  const tags = new Set();
  for (const s of S.songs) for (const t of s.tags ?? []) tags.add(t);
  const tagList = ['전체', ...[...tags].sort()];

  app.innerHTML = `
    <div class="wrap">
      <div class="page-head">
        <div>
          <h2 class="page-title">곡 보관함</h2>
          <p class="page-sub">${S.songs.length}곡 · 악보는 PNG·JPG·WebP 이미지나 PDF로 올립니다 (10MB까지).</p>
        </div>
        <div class="row">
          <a class="btn" href="#/">${ICON.list} 콘티로</a>
          <button type="button" class="btn primary" id="add-song">${ICON.plus} 곡 추가</button>
        </div>
      </div>
      <div class="toolbar">
        <div class="search"><input class="inp" id="q" type="search" placeholder="제목·아티스트·가사로 찾기" value="${esc(query)}" aria-label="곡 검색"></div>
        <div class="chips" id="tag-chips" role="group" aria-label="태그">
          ${tagList.slice(0, 14).map((t) => `<button type="button" data-tag="${esc(t)}" aria-pressed="${t === tagFilter}">${esc(t)}</button>`).join('')}
        </div>
      </div>
      <div class="lib-grid" id="grid"></div>
    </div>`;

  const grid = document.getElementById('grid');
  const paint = () => {
    const q = query.trim().toLowerCase();
    const rows = S.songs
      .filter((s) => tagFilter === '전체' || (s.tags ?? []).includes(tagFilter))
      .filter((s) => !q || [s.title, s.artist, s.lyrics, (s.tags ?? []).join(' ')].some((v) => String(v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => String(a.title ?? '').localeCompare(String(b.title ?? ''), 'ko'));
    if (!rows.length) {
      grid.innerHTML = `<div class="card empty">
        <b>${S.songs.length ? '조건에 맞는 곡이 없습니다' : '아직 저장한 곡이 없습니다'}</b>
        <p>${S.songs.length ? '검색어나 태그를 바꿔 보세요.' : '자주 부르는 찬양을 먼저 넣어 두면 콘티 만들 때 한 번에 담을 수 있습니다. 악보 사진이 있으면 함께 올려 두세요.'}</p>
        <button type="button" class="btn primary" data-add>${ICON.plus} 첫 곡 추가</button>
      </div>`;
      grid.querySelector('[data-add]')?.addEventListener('click', () => songForm(null));
      return;
    }
    grid.innerHTML = rows.map((s) => {
      const isPdf = s.sheet_mime === 'application/pdf';
      const hasSheet = Boolean(s.sheet_path);
      return `
        <article class="card song-card">
          <div class="thumb-wrap" data-sheet="${esc(s.sheet_path ?? '')}" data-mime="${esc(s.sheet_mime ?? '')}">
            ${hasSheet
              ? (isPdf
                ? `<div class="doc">${ICON.file}<span>PDF 악보</span><span class="small">${esc(s.sheet_name ?? '')}</span></div>`
                : '<span class="small muted">악보 불러오는 중…</span>')
              : `<div class="doc">${ICON.note}<span>악보 없음</span></div>`}
          </div>
          <h3>${esc(s.title)}</h3>
          <div class="meta">
            ${s.default_key ? `<span class="chip yellow">${esc(s.default_key)}</span>` : ''}
            ${s.bpm ? `<span>${s.bpm} BPM</span>` : ''}
            ${s.artist ? `<span>· ${esc(s.artist)}</span>` : ''}
          </div>
          ${(s.tags ?? []).length ? `<div>${(s.tags ?? []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          ${s.lyrics ? `<p class="lyric">${esc(s.lyrics)}</p>` : ''}
          <div class="acts">
            ${hasSheet ? `<button type="button" class="btn sm" data-view="${s.id}">${isPdf ? ICON.file : ICON.image} 악보</button>` : ''}
            <button type="button" class="btn sm" data-edit="${s.id}">편집</button>
            <button type="button" class="btn sm" data-del="${s.id}">삭제</button>
          </div>
        </article>`;
    }).join('');
    hydrateSheets(grid, rows);
  };

  paint();

  document.getElementById('q').addEventListener('input', (e) => { query = e.target.value; paint(); });
  document.getElementById('tag-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tag]');
    if (!b) return;
    tagFilter = b.dataset.tag;
    document.querySelectorAll('#tag-chips button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tag === tagFilter)));
    paint();
  });
  document.getElementById('add-song').addEventListener('click', () => songForm(null));
  grid.addEventListener('click', async (e) => {
    const view = e.target.closest('[data-view]');
    const edit = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    if (view) {
      const s = S.songs.find((x) => String(x.id) === view.dataset.view);
      const url = await sheetUrl(s.sheet_path, 600);
      if (!url) { toast('악보 주소를 만들지 못했습니다.', 'err'); return; }
      window.open(url, '_blank', 'noopener');
    } else if (edit) {
      songForm(S.songs.find((x) => String(x.id) === edit.dataset.edit) ?? null);
    } else if (del) {
      const s = S.songs.find((x) => String(x.id) === del.dataset.del);
      if (!s) return;
      if (!window.confirm(`'${s.title}'을(를) 보관함에서 지울까요?\n이미 만든 콘티의 곡 이름과 순서는 그대로 남습니다.`)) return;
      try {
        await deleteSong(s.id);
        if (s.sheet_path) deleteSheet(s.sheet_path).catch(() => {});
        S.songs = S.songs.filter((x) => x.id !== s.id);
        toast('곡을 지웠습니다.');
        render(document.getElementById('app'));
      } catch (err) { toast(`지우지 못했습니다: ${err.message}`, 'err'); }
    }
  });
}

async function hydrateSheets(grid, rows) {
  for (const s of rows) {
    if (!s.sheet_path || s.sheet_mime === 'application/pdf') continue;
    const box = grid.querySelector(`[data-sheet="${CSS.escape(s.sheet_path)}"]`);
    if (!box) continue;
    const url = await sheetUrl(s.sheet_path, 3600);
    if (!url) continue;
    box.innerHTML = `<img src="${esc(url)}" alt="${esc(s.title)} 악보" loading="lazy">`;
  }
}

function songForm(song) {
  const isEdit = Boolean(song);
  const tagText = (song?.tags ?? []).join(', ');
  openModal(isEdit ? '곡 편집' : '곡 추가', `
    <div class="field"><label for="sf-title">곡 제목 *</label>
      <input class="inp" id="sf-title" maxlength="120" value="${esc(song?.title ?? '')}" placeholder="예: 주의 길을 걸어가리"></div>
    <div class="row">
      <div class="field grow"><label for="sf-artist">아티스트·작곡</label>
        <input class="inp" id="sf-artist" maxlength="80" value="${esc(song?.artist ?? '')}"></div>
      <div class="field"><label for="sf-key">기본 키</label>
        <select class="inp" id="sf-key">
          <option value="">—</option>
          ${KEYS.map((k) => `<option value="${esc(k)}"${song?.default_key === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}
        </select></div>
      <div class="field"><label for="sf-bpm">BPM</label>
        <input class="inp" id="sf-bpm" type="number" inputmode="numeric" min="20" max="300" value="${song?.bpm ?? ''}"></div>
    </div>
    <div class="field"><label for="sf-tags">태그 (쉼표로 구분)</label>
      <input class="inp" id="sf-tags" maxlength="120" value="${esc(tagText)}" placeholder="예: 채플, 감사, 새학기"></div>
    <div class="field"><label for="sf-lyrics">가사·메모</label>
      <textarea class="inp" id="sf-lyrics" rows="4" maxlength="4000" placeholder="가사 첫 소절이나 연주 메모">${esc(song?.lyrics ?? '')}</textarea></div>
    <div class="field"><label for="sf-file">악보 파일 (PNG·JPG·WebP·PDF, 10MB까지)</label>
      <input class="inp" id="sf-file" type="file" accept="${SHEET_TYPES.join(',')}">
      <span class="small muted" id="sf-file-note">${song?.sheet_path ? `지금 악보: ${esc(song.sheet_name ?? song.sheet_path)} — 새 파일을 고르면 바뀝니다.` : '이미지나 PDF를 고르면 저장소에 올라갑니다.'}</span></div>
  `, {
    footer: `<button type="button" class="btn" data-modal-close>취소</button><button type="button" class="btn primary" id="sf-save">${isEdit ? '저장' : '추가'}</button>`,
    onMount(root) {
      const file = root.querySelector('#sf-file');
      file.addEventListener('change', () => {
        const f = file.files?.[0];
        if (f) root.querySelector('#sf-file-note').textContent = `${f.name} (${Math.round(f.size / 1024)}KB)`;
      });
      const save = root.querySelector('#sf-save');
      save.addEventListener('click', async () => {
        const title = root.querySelector('#sf-title').value.trim();
        if (title.length < 1) { root.querySelector('#sf-title').focus(); toast('곡 제목을 적어 주세요.', 'err'); return; }
        const bpmRaw = root.querySelector('#sf-bpm').value;
        const bpm = bpmRaw ? Math.max(20, Math.min(300, Math.round(Number(bpmRaw)))) : null;
        const tags = root.querySelector('#sf-tags').value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
        const patch = {
          title,
          artist: root.querySelector('#sf-artist').value.trim() || null,
          default_key: root.querySelector('#sf-key').value || null,
          bpm,
          tags,
          lyrics: root.querySelector('#sf-lyrics').value.trim() || null,
        };
        save.disabled = true;
        try {
          const picked = file.files?.[0];
          if (picked) {
            const up = await uploadSheet(picked, S.user);
            Object.assign(patch, { sheet_path: up.path, sheet_mime: up.mime, sheet_name: up.name });
          }
          let row;
          if (isEdit) {
            row = await updateSong(song.id, patch);
            if (picked && song.sheet_path && song.sheet_path !== row.sheet_path) deleteSheet(song.sheet_path).catch(() => {});
          } else {
            row = await createSong(patch);
          }
          const i = S.songs.findIndex((x) => x.id === row.id);
          if (i >= 0) S.songs[i] = row; else S.songs.push(row);
          closeModal();
          toast(isEdit ? '곡을 저장했습니다.' : '곡을 보관함에 넣었습니다.');
          render(document.getElementById('app'));
        } catch (err) {
          save.disabled = false;
          toast(`저장하지 못했습니다: ${err.message}`, 'err');
        }
      });
    },
  });
}
