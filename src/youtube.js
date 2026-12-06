// 유튜브·악보 찾기 도우미 — 주소 규칙, 링크 다듬기, 영상 고르기 팝업, 클립보드 악보 붙여넣기
// 주의: 외부 유튜브 썸네일·iframe 은 쓰지 않는다(CSP). 새 탭으로 여는 글자 링크/버튼만 쓴다.
import { esc, openModal, closeModal, toast } from './ui.js';
import { youtubeSearch } from './api.js';

/** 검색어 — '곡명 아티스트' (없는 값은 뺀다) */
export function ytQuery(title, artist) {
  return [title, artist]
    .map((v) => String(v ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);
}

/** 유튜브 검색 결과 주소 */
export function ytSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(String(query ?? '').slice(0, 120))}`;
}

/** 구글 이미지 검색 — "곡명 Key 악보" */
export function sheetSearchUrl(title, key) {
  const q = [String(title ?? '').trim(), String(key ?? '').trim()].filter(Boolean).join(' ');
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${q} 악보`)}`;
}

/** http(s) 주소만 통과 — 공유 화면에 이상한 주소가 링크로 걸리지 않게 */
export function safeHttpUrl(value) {
  const v = String(value ?? '').trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(v) ? v : null;
}

/** 사용자가 적은 값을 유튜브 주소로 다듬는다 (영상 ID 11자·youtu.be·www.youtube.com 도 받는다) */
export function normalizeYoutubeUrl(value) {
  const v = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!v) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return `https://www.youtube.com/watch?v=${v}`;
  if (/^https?:\/\//i.test(v)) return v;
  if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(v)) return `https://${v}`;
  return v;
}

/** 붙여넣기 이벤트에서 이미지 파일 하나를 꺼낸다 (없으면 null) */
export function clipboardImage(ev) {
  const dt = ev?.clipboardData;
  if (!dt) return null;
  for (const item of dt.items ?? []) {
    if (item.kind === 'file' && /^image\//i.test(item.type)) {
      const f = item.getAsFile?.();
      if (f) return asSheetFile(f);
    }
  }
  for (const f of dt.files ? [...dt.files] : []) {
    if (/^image\//i.test(f.type)) return asSheetFile(f);
  }
  return null;
}

/** 붙여넣은 Blob 을 올릴 수 있는 이미지 File 로 (이름이 없으면 clipboard.png) */
export function asSheetFile(blob) {
  const type = /^image\/(png|jpeg|webp)$/i.test(blob.type) ? blob.type.toLowerCase() : 'image/png';
  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1];
  const name = blob.name && /\.(png|jpe?g|webp)$/i.test(blob.name) ? blob.name : `clipboard-${Date.now()}.${ext}`;
  return new File([blob], name, { type });
}

/**
 * 팝업 안에서 Ctrl+V 로 악보 이미지를 붙여넣게 해 준다.
 * 팝업을 열 때 포커스가 팝업 안으로 가므로, 팝업 요소에 paste 를 걸면 안에서 붙여넣은 것을 받는다.
 * @returns {() => void} 그만 들을 때 부르는 함수
 */
export function mountSheetPaste(root, onImage) {
  if (!root) return () => {};
  const handler = (ev) => {
    const file = clipboardImage(ev);
    if (!file) return; // 글자 붙여넣기는 그대로 둔다
    ev.preventDefault();
    onImage(file);
  };
  root.addEventListener('paste', handler);
  const zone = root.querySelector('[data-paste-zone]');
  zone?.addEventListener('paste', handler);
  return () => {
    root.removeEventListener('paste', handler);
    zone?.removeEventListener('paste', handler);
  };
}

/**
 * 유튜브 영상 고르기 팝업 — 서버(/youtube/search)로 최대 5건을 찾아 하나를 고른다.
 * @param {{title?: string, artist?: string, key?: string, current?: string, onPick: (url: string, video?: object) => void}} o
 */
export function openYoutubePicker({ title = '', artist = '', key = '', current = '', onPick }) {
  const start = ytQuery(title, artist);
  const root = openModal('유튜브 영상 찾기', `
    <div class="yt-pick">
      <p class="small">'<b>${esc(title)}</b>'${key ? ` · ${esc(key)}` : ''}${artist ? ` · ${esc(artist)}` : ''} 로 유튜브에서 찾습니다. 고른 영상은 이 곡의 ‘참고 유튜브 링크’에 들어갑니다.</p>
      <div class="row tight">
        <input class="inp grow" id="yt-q" maxlength="120" value="${esc(start)}" aria-label="유튜브 검색어">
        <button type="button" class="btn sm primary" id="yt-run">🔍 찾기</button>
      </div>
      <div id="yt-out" class="yt-out"><p class="small muted">찾는 중…</p></div>
      <div class="field">
        <label for="yt-manual">직접 링크 붙여넣기</label>
        <div class="row tight">
          <input class="inp grow" id="yt-manual" maxlength="500" value="${esc(current ?? '')}" placeholder="https://www.youtube.com/watch?v=…">
          <button type="button" class="btn sm" id="yt-manual-ok">이 링크 쓰기</button>
        </div>
      </div>
    </div>
  `, {
    footer: `<a class="btn sm" id="yt-open-search" href="${esc(ytSearchUrl(start))}" target="_blank" rel="noopener noreferrer">유튜브에서 직접 열기</a><button type="button" class="btn" data-modal-close>닫기</button>`,
    onMount(el) {
      const qEl = el.querySelector('#yt-q');
      const out = el.querySelector('#yt-out');
      const searchLink = el.querySelector('#yt-open-search');

      const pick = (url, video) => {
        const clean = normalizeYoutubeUrl(url);
        if (!clean || !safeHttpUrl(clean)) { toast('유튜브 주소를 알아보지 못했습니다.', 'err'); return; }
        onPick?.(clean, video);
        closeModal();
        toast('참고 영상 링크를 넣었습니다.');
      };

      const render = (items, searchUrl, note) => {
        if (!items?.length) {
          out.innerHTML = `<p class="small muted">${esc(note || '유튜브에서 바로 찾지 못했습니다.')} <a href="${esc(searchUrl)}" target="_blank" rel="noopener noreferrer">검색 결과 열기</a></p>`;
          return;
        }
        out.innerHTML = items.map((v) => `
          <div class="yt-item">
            <div class="yt-item-main">
              <div class="yt-item-t">${esc(v.title || '제목 없는 영상')}</div>
              <div class="small muted">${esc(v.channel || '')}${v.channel ? ' · ' : ''}${esc(v.url || '')}</div>
            </div>
            <div class="row tight">
              <button type="button" class="btn sm primary" data-take="${esc(v.url)}">넣기</button>
              <a class="btn sm" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">열기</a>
            </div>
          </div>`).join('') + `<a class="small yt-more" href="${esc(searchUrl)}" target="_blank" rel="noopener noreferrer">유튜브에서 더 보기 →</a>`;
      };

      const run = async () => {
        const q = qEl.value.trim();
        if (!q) { qEl.focus(); return; }
        const url = ytSearchUrl(q);
        if (searchLink) searchLink.href = url;
        out.innerHTML = '<p class="small muted">찾는 중… (3초 안에 답이 없으면 검색 결과로 안내합니다)</p>';
        const btn = el.querySelector('#yt-run');
        btn.disabled = true;
        try {
          const res = await youtubeSearch({ title, artist, key, q });
          render(res.items ?? [], res.search_url || url, res.note);
        } catch (e) {
          render([], url, `${e.message} `);
        } finally {
          btn.disabled = false;
        }
      };

      el.querySelector('#yt-run').addEventListener('click', run);
      qEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      out.addEventListener('click', (e) => {
        const b = e.target.closest('[data-take]');
        if (b) pick(b.dataset.take);
      });
      el.querySelector('#yt-manual-ok').addEventListener('click', () => {
        const v = el.querySelector('#yt-manual').value.trim();
        if (!v) { el.querySelector('#yt-manual').focus(); return; }
        pick(v);
      });
      if (start) run();
      else qEl.focus();
    },
  });
  return root;
}

/** 결과 카드에 붙는 '▶ 유튜브' 링크 — 실제 영상을 찾았으면 그 제목, 못 찾았으면 유튜브 검색 */
export function youtubeButtonHtml(item, { label = '유튜브' } = {}) {
  const found = safeHttpUrl(item?.youtube_url);
  const q = ytQuery(item?.title, item?.artist);
  const href = found || item?.youtube_search_url || ytSearchUrl(q);
  const text = found && item?.youtube_title ? item.youtube_title : label;
  return `<a class="btn sm yt-btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(found ? `유튜브 영상 — ${item.youtube_title || href}` : '유튜브에서 검색')}"><span class="yt-ico" aria-hidden="true">▶</span><span class="yt-label">${esc(text)}</span></a>`;
}

/** '🎼 악보 찾기' — 구글 이미지 검색 새 탭 */
export function sheetButtonHtml(title, key, label = '악보 찾기') {
  return `<a class="btn sm" href="${esc(sheetSearchUrl(title, key))}" target="_blank" rel="noopener noreferrer" title="구글 이미지에서 악보 찾기"><span aria-hidden="true">🎼</span> ${esc(label)}</a>`;
}
