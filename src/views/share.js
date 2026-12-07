// 공유 뷰 (#/share/<token>) — 로그인 없이 conti-fn 의 공개 엔드포인트로 콘티를 연다
// 맨 위에 은길님 PDF 형식의 콘티표(제목 + 'Key 곡명 : 송폼'), 누르면 그 곡으로 이동. 아래에 곡별 악보.
// 인쇄/PDF 저장하면 1곡 = 1페이지로, 페이지마다 맨 위에 같은 콘티표가 다시 들어간다.
import { esc, fmtDate, ICON, toast } from '../ui.js';
import { fetchShared, shareUrl } from '../api.js';
import { safeHttpUrl } from '../youtube.js';
import { formTableHtml, formOf } from '../songform.js';

export async function render(app, token, seq, alive) {
  if (!token) throw new Error('공유 주소가 올바르지 않습니다.');
  app.innerHTML = `<div class="wrap"><div class="loading">공유 콘티를 불러오는 중…</div></div>`;
  const data = await fetchShared(token);
  if (typeof alive === 'function' && !alive()) return;
  const c = data.conti ?? {};
  const items = data.items ?? [];
  const team = Array.isArray(data.team) ? data.team.filter((r) => r && r.name) : [];
  const missingSheets = items.filter((it) => it.sheet_mime && !it.sheet_url).length;
  const title = c.title ?? '공유된 콘티';
  document.title = `${title} · 별무리학교`;

  const songs = items.map((it, i) => {
    const form = formOf(it);
    const head = `
      <div class="head">
        <div class="row tight">
          <span class="chip">${i + 1}</span>
          <span class="t">${esc(it.title)}</span>
        </div>
        <div class="kv">
          ${it.song_key ? `<span class="chip yellow">${esc(it.song_key)}</span>` : ''}
          ${it.bpm ? `<span class="small mono">${it.bpm} BPM</span>` : ''}
        </div>
      </div>`;
    const formBig = form
      ? `<div class="form-big">${esc(form)}</div>`
      : `<div class="form-big empty-form">송폼이 아직 없습니다</div>`;
    const sheet = it.sheet_url
      ? (it.sheet_mime === 'application/pdf'
        ? `<a class="btn sm" href="${esc(it.sheet_url)}" target="_blank" rel="noopener">${ICON.file} PDF 악보 열기</a>`
        : `<a href="${esc(it.sheet_url)}" target="_blank" rel="noopener"><img class="sheet" src="${esc(it.sheet_url)}" alt="${esc(it.title)} 악보" loading="lazy"></a>`)
      : (it.sheet_mime ? `<p class="small muted">악보 링크가 만료되었습니다. 인도자에게 공유를 다시 켜 달라고 해 주세요.</p>` : '');
    const video = safeHttpUrl(it.youtube_url)
      ? `<a class="btn sm yt-btn no-print" href="${esc(safeHttpUrl(it.youtube_url))}" target="_blank" rel="noopener noreferrer"><span class="yt-ico" aria-hidden="true">▶</span> 참고 영상</a>`
      : '';
    return `
      <article class="shared-song" id="song-${i}">
        <div class="print-only">${formTableHtml({ title, items, activeIndex: i, goto: false })}</div>
        ${head}
        ${formBig}
        <div class="body">
          ${it.artist ? `<div class="small muted">${esc(it.artist)}</div>` : ''}
          ${it.transition_note ? `<div class="tr-note">${esc(it.transition_note)}</div>` : ''}
          ${video ? `<div class="row tight no-print">${video}</div>` : ''}
          ${sheet}
          ${!it.sheet_url && it.lyrics ? `<div class="shared-lyrics">${esc(it.lyrics)}</div>` : ''}
        </div>
      </article>`;
  }).join('');

  app.innerHTML = `
    <div class="wrap share-wrap">
      <div class="share-top no-print">
        <div>
          <div class="eyebrow">별무리학교 · ${esc(c.worship_type ?? '예배')}</div>
          <h2 class="page-title">${esc(title)}</h2>
          <p class="page-sub">${esc(fmtDate(c.service_date))}${c.leader ? ` · 인도 ${esc(c.leader)}` : ''}${c.theme ? ` · ${esc(c.theme)}` : ''}</p>
        </div>
        <div class="row">
          <button type="button" class="btn primary" id="sh-print">${ICON.print} 인쇄 / PDF 저장</button>
        </div>
      </div>
      <div class="share-note no-print">${ICON.link} 링크로 보는 공유본입니다. 로그인 없이 순서·Key·송폼·악보를 볼 수 있습니다.</div>

      <div class="card ftab-card share-summary no-print">
        ${formTableHtml({ title, items })}
        <p class="small muted">곡 줄을 누르면 그 곡으로 내려갑니다. 인쇄하면 곡마다 한 페이지씩 나옵니다.</p>
      </div>

      ${team.length ? `<div class="card share-team no-print">
        <h3>${ICON.note} 팀원</h3>
        <div class="share-team-rows">${team.map((r) => `<div class="team-line"><b>${esc(r.role ?? '')}</b><span>${esc(r.name)}</span></div>`).join('')}</div>
      </div>` : ''}

      ${items.length ? songs : '<p class="muted">아직 담은 곡이 없습니다.</p>'}

      ${c.notes ? `<div class="sheet-notes">${esc(c.notes)}</div>` : ''}
      <div class="sheet-foot no-print">
        <span>별무리학교 예배 찬양 콘티</span>
        <span>${esc(shareUrl(token))}</span>
      </div>
      ${missingSheets ? `<p class="small muted no-print">악보 ${missingSheets}개는 아직 공유 링크가 없습니다. 인도자 화면에서 '악보 링크 갱신'을 누르면 보입니다.</p>` : ''}
    </div>`;

  document.getElementById('sh-print')?.addEventListener('click', () => window.print());
  document.querySelector('.share-summary')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-goto]');
    if (!b) return;
    document.getElementById(`song-${b.dataset.goto}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  void toast;
}
