// 인쇄 / PDF 저장 뷰 — A4 한 장에 순서·곡명·Key·BPM·전환 멘트
import { esc, fmtDate, ICON } from '../ui.js';
import { getConti, getItems, shareUrl } from '../api.js';

export async function render(app, rawId) {
  const [conti, items] = await Promise.all([getConti(Number(rawId)), getItems(Number(rawId))]);
  document.title = `${conti.title} · 인쇄`;
  const rows = items.map((it, i) => `
    <tr>
      <td class="n">${i + 1}</td>
      <td>
        <div class="song-title">${esc(it.title)}</div>
        ${it.sheet_path ? `<div class="artist">악보 있음${it.sheet_mime === 'application/pdf' ? ' (PDF)' : ''}</div>` : ''}
      </td>
      <td class="key">${esc(it.song_key ?? '—')}</td>
      <td class="bpm">${it.bpm ?? ''}</td>
      <td class="note">${esc(it.transition_note ?? '')}</td>
    </tr>`).join('');

  app.innerHTML = `
    <div class="wrap">
      <div class="row no-print">
        <a class="btn" href="#/conti/${conti.id}">${ICON.list} 편집으로</a>
        <span class="grow"></span>
        ${conti.is_shared && conti.share_token ? `<a class="btn" href="#/share/${esc(conti.share_token)}">공유본</a>` : ''}
        <button type="button" class="btn primary" id="do-print">${ICON.print} 인쇄 / PDF 저장</button>
      </div>
      <div class="sheet-page">
        <div class="sheet-head">
          <div>
            <div class="eyebrow">별무리학교 · ${esc(conti.worship_type)}</div>
            <h2>${esc(conti.title)}</h2>
            <div class="small muted">${esc(fmtDate(conti.service_date))}${conti.leader ? ` · 인도 ${esc(conti.leader)}` : ''}</div>
          </div>
          <div class="meta">
            ${conti.theme ? `<div>${esc(conti.theme)}</div>` : ''}
            <div>${items.length}곡</div>
          </div>
        </div>
        ${items.length ? `
        <table class="setlist">
          <colgroup><col class="c-n"><col class="c-song"><col class="c-key"><col class="c-bpm"><col></colgroup>
          <thead><tr><th>#</th><th>곡</th><th>Key</th><th>BPM</th><th>전환 멘트 · 지시</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>` : '<p class="muted">아직 담은 곡이 없습니다.</p>'}
        ${conti.notes ? `<div class="sheet-notes">${esc(conti.notes)}</div>` : ''}
        <div class="sheet-foot">
          <span>별무리학교 예배 찬양 콘티</span>
          <span>${conti.is_shared && conti.share_token ? esc(shareUrl(conti.share_token)) : ''}</span>
        </div>
      </div>
    </div>`;
  document.getElementById('do-print').addEventListener('click', () => window.print());
}
