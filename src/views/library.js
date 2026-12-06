// 곡 보관함 — 자주 부르는 찬양을 Key·BPM·태그·가사·악보와 함께 저장한다
import { S } from '../state.js';
import { esc, ICON, openModal, closeModal, toast } from '../ui.js';
import { createSong, updateSong, deleteSong, uploadSheet, sheetUrl, deleteSheet, SHEET_TYPES, youtubeSearch, youtubeAnalyze, syncSongSheetToItems } from '../api.js';
import { KEYS } from '../keys.js';
import { FORM_CHIPS, addToken, removeLast, normalizeForm } from '../songform.js';
import {
  normalizeYoutubeUrl, safeHttpUrl, mountSheetPaste, sheetSearchUrl, ytSearchUrl,
} from '../youtube.js';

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
          ${s.default_song_form ? `<div class="form-mini"><b>송폼</b> ${esc(s.default_song_form)}</div>` : ''}
          ${(s.tags ?? []).length ? `<div>${(s.tags ?? []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          ${s.lyrics ? `<p class="lyric">${esc(s.lyrics)}</p>` : ''}
          <div class="acts">
            ${hasSheet ? `<button type="button" class="btn sm" data-view="${s.id}">${isPdf ? ICON.file : ICON.image} 악보</button>` : ''}
            ${safeHttpUrl(s.youtube_url) ? `<a class="btn sm yt-btn" href="${esc(safeHttpUrl(s.youtube_url))}" target="_blank" rel="noopener noreferrer" title="유튜브 참고 영상"><span class="yt-ico" aria-hidden="true">▶</span> 영상</a>` : ''}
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
    <div class="field"><label for="sf-form">기본 송폼</label>
      <input class="inp form-inp" id="sf-form" maxlength="200" autocomplete="off" spellcheck="false" value="${esc(song?.default_song_form ?? '')}" placeholder="예: INTRO - V1 - V2 - C - V3 - C*2 - OUTRO">
      <div class="chips form-chips" id="sf-form-chips" role="group" aria-label="송폼 빠른 버튼">
        ${FORM_CHIPS.map((c) => `<button type="button" data-sf-chip="${esc(c)}">${esc(c)}</button>`).join('')}
        <button type="button" class="form-del" data-sf-del>← 지우기</button>
        <button type="button" class="form-reset" data-sf-reset>초기화</button>
      </div>
      <span class="small muted">여기에 적어 둔 송폼은 콘티에 이 곡을 담을 때 송폼 칸에 자동으로 들어갑니다.</span>
    </div>
    <div class="field"><label for="sf-youtube">참고 유튜브 링크</label>
      <input class="inp" id="sf-youtube" maxlength="500" value="${esc(song?.youtube_url ?? '')}" placeholder="https://www.youtube.com/watch?v=…">
      <div class="row tight">
        <button type="button" class="btn sm primary" id="sf-ai-fill" title="유튜브 링크를 읽어 빈 칸을 채웁니다">✨ AI로 정보 채우기</button>
        <button type="button" class="btn sm" id="sf-yt-find">🔍 유튜브 찾기</button>
        <a class="btn sm" id="sf-sheet-find" href="${esc(sheetSearchUrl(song?.title ?? '', song?.default_key ?? ''))}" target="_blank" rel="noopener noreferrer">🎼 악보 찾기</a>
      </div>
      <span class="small muted" id="sf-ai-note"></span>
      <div id="sf-yt-out" class="yt-out" hidden></div>
    </div>
    <div class="field"><label for="sf-lyrics">가사·메모</label>
      <textarea class="inp" id="sf-lyrics" rows="4" maxlength="4000" placeholder="가사 첫 소절이나 연주 메모">${esc(song?.lyrics ?? '')}</textarea></div>
    <div class="field"><label for="sf-file">악보 파일 (PNG·JPG·WebP·PDF, 10MB까지)</label>
      <div class="paste-zone" data-paste-zone tabindex="0" role="button" aria-label="악보 이미지 붙여넣기">
        <b>📋 악보 이미지 붙여넣기</b>
        <span class="small">악보를 캡처한 뒤 이 창에서 <b>Ctrl+V</b> — 저장하면 악보로 올라갑니다.</span>
        <span class="small muted" id="sf-paste-note">휴대폰에서는 아래 파일 선택을 눌러 주세요.</span>
        <img id="sf-preview" class="sheet-mini" alt="붙여넣은 악보 미리보기" hidden>
      </div>
      <input class="inp" id="sf-file" type="file" accept="${SHEET_TYPES.join(',')}">
      <span class="small muted" id="sf-file-note">${song?.sheet_path ? `지금 악보: ${esc(song.sheet_name ?? song.sheet_path)} — 새 파일을 고르면 바뀝니다.` : '이미지나 PDF를 고르면 저장소에 올라갑니다.'}</span></div>
  `, {
    footer: `<button type="button" class="btn" data-modal-close>취소</button><button type="button" class="btn primary" id="sf-save">${isEdit ? '저장' : '추가'}</button>`,
    onMount(root) {
      const file = root.querySelector('#sf-file');
      const note = root.querySelector('#sf-file-note');
      const preview = root.querySelector('#sf-preview');
      const pasteNote = root.querySelector('#sf-paste-note');
      const titleEl = root.querySelector('#sf-title');
      const keyEl = root.querySelector('#sf-key');
      const formEl = root.querySelector('#sf-form');
      const sheetFind = root.querySelector('#sf-sheet-find');
      const ytInput = root.querySelector('#sf-youtube');
      const aiBtn = root.querySelector('#sf-ai-fill');
      const aiNote = root.querySelector('#sf-ai-note');
      let pastedFile = null;

      const refreshSheetHref = () => {
        if (sheetFind) sheetFind.href = sheetSearchUrl(titleEl.value, keyEl.value);
      };
      titleEl.addEventListener('input', refreshSheetHref);
      keyEl.addEventListener('change', refreshSheetHref);

      root.querySelector('[data-paste-zone]')?.addEventListener('click', () => file.click());

      // 송폼 빠른 버튼 — 칩을 누르면 ' - ' 로 이어 붙이고, *2·(BREAK) 는 직전 항목에 붙인다
      root.querySelector('#sf-form-chips')?.addEventListener('click', (ev) => {
        const chip = ev.target.closest('[data-sf-chip]');
        const del = ev.target.closest('[data-sf-del]');
        const reset = ev.target.closest('[data-sf-reset]');
        if (!chip && !del && !reset) return;
        formEl.value = reset ? '' : del ? removeLast(formEl.value) : addToken(formEl.value, chip.dataset.sfChip);
      });
      formEl?.addEventListener('change', () => { formEl.value = normalizeForm(formEl.value); });

      // 유튜브 링크 → AI가 읽은 곡 정보로 빈 칸 채우기 (이미 적은 칸은 그대로)
      aiBtn.addEventListener('click', async () => {
        const url = ytInput.value.trim();
        if (!url) { ytInput.focus(); toast('유튜브 링크를 먼저 붙여넣어 주세요.', 'err'); return; }
        const hadTitle = Boolean(titleEl.value.trim());
        const old = aiBtn.textContent;
        aiBtn.disabled = true;
        aiBtn.textContent = '영상 읽는 중…';
        try {
          const res = await youtubeAnalyze(url);
          const info = res.info ?? {};
          const filled = [];
          const setIfEmpty = (el, value, label) => {
            if (value == null || value === '' || el.value.trim()) return;
            el.value = String(value);
            filled.push(label);
          };
          if (!hadTitle && info.title) { titleEl.value = String(info.title); filled.push('제목'); }
          setIfEmpty(root.querySelector('#sf-artist'), info.artist, '아티스트');
          if (!keyEl.value && info.default_key) { keyEl.value = String(info.default_key); filled.push('기본 키'); }
          setIfEmpty(root.querySelector('#sf-bpm'), info.bpm ?? '', 'BPM');
          setIfEmpty(root.querySelector('#sf-tags'), (info.tags ?? []).join(', '), '태그');
          setIfEmpty(root.querySelector('#sf-lyrics'), info.lyrics, '가사');
          refreshSheetHref();
          if (aiNote) {
            aiNote.textContent = res.video?.title
              ? `읽은 영상: ${res.video.title}${res.video.channel ? ` · ${res.video.channel}` : ''}`
              : '';
          }
          const kept = hadTitle && info.title && info.title !== titleEl.value.trim() ? ' (제목은 그대로 두었습니다)' : '';
          toast(filled.length
            ? `${filled.join(' · ')} 칸을 채웠습니다.${kept}`
            : `이미 적힌 칸은 그대로 두었습니다.${kept}`);
        } catch (e) {
          toast(e.message, 'err');
        } finally {
          aiBtn.disabled = false;
          aiBtn.textContent = old;
        }
      });

      const takePasted = (img) => {
        pastedFile = img;
        file.value = ''; // 붙여넣은 이미지가 우선
        if (preview) { preview.src = URL.createObjectURL(img); preview.hidden = false; }
        if (pasteNote) pasteNote.textContent = `붙여넣은 이미지 ${Math.round(img.size / 1024)}KB — 저장하면 악보로 올라갑니다.`;
        if (note) note.textContent = `${img.name} (${Math.round(img.size / 1024)}KB) — 저장하면 올라갑니다.`;
      };
      mountSheetPaste(root, takePasted);

      file.addEventListener('change', () => {
        const f = file.files?.[0];
        if (!f) return;
        pastedFile = null;
        if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
        if (pasteNote) pasteNote.textContent = '휴대폰에서는 아래 파일 선택을 눌러 주세요.';
        if (note) note.textContent = `${f.name} (${Math.round(f.size / 1024)}KB)`;
      });

      root.querySelector('#sf-yt-find').addEventListener('click', async () => {
        const ytInput = root.querySelector('#sf-youtube');
        const out = root.querySelector('#sf-yt-out');
        const btn = root.querySelector('#sf-yt-find');
        const title = titleEl.value.trim();
        if (!title) { titleEl.focus(); toast('곡 제목을 먼저 적어 주세요.', 'err'); return; }
        out.hidden = false;
        out.innerHTML = '<p class="small muted">유튜브에서 찾는 중…</p>';
        btn.disabled = true;
        try {
          const res = await youtubeSearch({ title, artist: root.querySelector('#sf-artist').value.trim(), key: keyEl.value });
          const items = res.items ?? [];
          if (!items.length) {
            out.innerHTML = `<p class="small muted">${esc(res.note || '유튜브에서 바로 찾지 못했습니다.')} <a href="${esc(res.search_url || ytSearchUrl(title))}" target="_blank" rel="noopener noreferrer">검색 결과 열기</a></p>`;
            return;
          }
          out.innerHTML = items.map((v) => `
            <div class="yt-item">
              <div class="yt-item-main">
                <div class="yt-item-t">${esc(v.title || '제목 없는 영상')}</div>
                <div class="small muted">${esc(v.channel || '')}</div>
              </div>
              <div class="row tight">
                <button type="button" class="btn sm primary" data-take-url="${esc(v.url)}">넣기</button>
                <a class="btn sm" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">열기</a>
              </div>
            </div>`).join('')
            + `<a class="small yt-more" href="${esc(res.search_url || ytSearchUrl(title))}" target="_blank" rel="noopener noreferrer">유튜브에서 더 보기 →</a>`;
          out.querySelectorAll('[data-take-url]').forEach((b) => b.addEventListener('click', () => {
            ytInput.value = b.dataset.takeUrl;
            out.hidden = true;
            out.innerHTML = '';
            toast('참고 영상 링크를 넣었습니다.');
          }));
        } catch (e) {
          out.innerHTML = `<p class="small">${esc(e.message)} <a href="${esc(ytSearchUrl(title))}" target="_blank" rel="noopener noreferrer">유튜브에서 직접 찾기</a></p>`;
        } finally {
          btn.disabled = false;
        }
      });

      const save = root.querySelector('#sf-save');
      save.addEventListener('click', async () => {
        const title = titleEl.value.trim();
        if (title.length < 1) { titleEl.focus(); toast('곡 제목을 적어 주세요.', 'err'); return; }
        const bpmRaw = root.querySelector('#sf-bpm').value;
        const bpm = bpmRaw ? Math.max(20, Math.min(300, Math.round(Number(bpmRaw)))) : null;
        const tags = root.querySelector('#sf-tags').value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
        const youtube_url = normalizeYoutubeUrl(root.querySelector('#sf-youtube').value);
        const patch = {
          title,
          artist: root.querySelector('#sf-artist').value.trim() || null,
          default_key: keyEl.value || null,
          bpm,
          tags,
          default_song_form: normalizeForm(formEl.value) || null,
          youtube_url: youtube_url && safeHttpUrl(youtube_url) ? youtube_url : null,
          lyrics: root.querySelector('#sf-lyrics').value.trim() || null,
        };
        save.disabled = true;
        try {
          const picked = file.files?.[0] ?? pastedFile;
          if (picked) {
            const up = await uploadSheet(picked, S.user);
            Object.assign(patch, { sheet_path: up.path, sheet_mime: up.mime, sheet_name: up.name, sheet_share_url: null, sheet_share_exp: null });
          }
          let row;
          if (isEdit) {
            row = await updateSong(song.id, patch);
            if (picked && song.sheet_path && song.sheet_path !== row.sheet_path) {
              // 이 곡이 담긴 콘티의 연동된 악보도 같은 파일로 맞춘다
              const synced = await syncSongSheetToItems(row.id, { path: row.sheet_path, mime: row.sheet_mime }).catch(() => 0);
              if (synced) toast(`콘티 ${synced}곳의 악보도 함께 바꿨습니다.`);
              deleteSheet(song.sheet_path).catch(() => {});
            }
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
