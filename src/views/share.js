// 공유 뷰 (#/share/<token>) — 로그인 없이 conti-fn 의 공개 엔드포인트로 콘티를 연다
import { esc, fmtDate, ICON, toast } from '../ui.js';
import { fetchShared, shareUrl } from '../api.js';

export async function render(app, token, seq, alive) {
  if (!token) throw new Error('공유 주소가 올바르지 않습니다.');
  app.innerHTML = `<div class="wrap"><div class="loading">공유 콘티를 불러오는 중…</div></div>`;
  const data = await fetchShared(token);
  if (typeof alive === 'function' && !alive()) return;
  const c = data.conti ?? {};
  const items = data.items ?? [];
  const missingSheets = items.filter((it) => it.sheet_mime && !it.sheet_url).length;
  document.title = `${c.title ?? '공유 콘티'} · 별무리학교`;

  app.innerHTML = `
    <div class="wrap">
      <div class="share-top">
        <div>
          <div class="eyebrow">별무리학교 · ${esc(c.worship_type ?? '예배')}</div>
          <h2 class="page-title">${esc(c.title ?? '공유된 콘티')}</h2>
          <p class="page-sub">${esc(fmtDate(c.service_date))}${c.leader ? ` · 인도 ${esc(c.leader)}` : ''}${c.theme ? ` · ${esc(c.theme)}` : ''}</p>
        </div>
        <div class="row">
          <button type="button" class="btn" id="sh-print">${ICON.print} 인쇄</button>
        </div>
      </div>
      <div class="share-note no-print">${ICON.link} 링크로 보는 공유본입니다. 로그인 없이 순서·Key·BPM·전환 멘트를 볼 수 있습니다.</div>
      <div class="sheet-page">
        <div class="sheet-head">
          <div>
            <div class="eyebrow">${esc(c.worship_type ?? '예배')} · ${esc(fmtDate(c.service_date))}</div>
            ${c.leader ? `<div class="small muted">인도 ${esc(c.leader)}</div>` : ''}
          </div>
          <div class="meta">
            ${c.theme ? `<div>${esc(c.theme)}</div>` : ''}
            <div>${items.length}곡</div>
          </div>
        </div>

        ${items.length ? items.map((it, i) => `
          <article class="shared-song">
            <div class="head">
              <div class="row tight">
                <span class="chip">${i + 1}</span>
                <span class="t">${esc(it.title)}</span>
              </div>
              <div class="kv">
                ${it.song_key ? `<span class="chip yellow">${esc(it.song_key)}</span>` : ''}
                ${it.bpm ? `<span class="small mono">${it.bpm} BPM</span>` : ''}
              </div>
            </div>
            <div class="body">
              ${it.artist ? `<div class="small muted">${esc(it.artist)}</div>` : ''}
              ${it.transition_note ? `<div class="tr-note">${esc(it.transition_note)}</div>` : ''}
              ${it.sheet_url
                ? `<a href="${esc(it.sheet_url)}" target="_blank" rel="noopener"><img class="sheet" src="${esc(it.sheet_url)}" alt="${esc(it.title)} 악보" loading="lazy"></a>`
                : (it.sheet_mime ? `<p class="small muted">악보 링크가 만료되었습니다. 인도자에게 공유를 다시 켜 달라고 해 주세요.</p>` : '')}
            </div>
          </article>`).join('') : '<p class="muted">아직 담은 곡이 없습니다.</p>'}

        ${c.notes ? `<div class="sheet-notes">${esc(c.notes)}</div>` : ''}
        <div class="sheet-foot">
          <span>별무리학교 예배 찬양 콘티</span>
          <span class="no-print">${esc(shareUrl(token))}</span>
        </div>
      </div>
      ${missingSheets ? `<p class="small muted no-print">악보 ${missingSheets}개는 아직 공유 링크가 없습니다. 인도자 화면에서 '악보 링크 갱신'을 누르면 보입니다.</p>` : ''}
    </div>`;

  const btn = document.getElementById('sh-print');
  btn?.addEventListener('click', () => window.print());
  void toast;
}
