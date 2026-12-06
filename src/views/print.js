// 인쇄 / PDF 저장 뷰 (#/conti/<id>/print)
// 은길님이 쓰시는 콘티 PDF 형식 그대로 — 페이지마다 맨 위에 점선 콘티표(제목 + 'Key 곡명 : 송폼'),
// 그 아래에 그 곡 악보가 A4 한 페이지를 채운다. 1곡 = 1페이지.
import { esc, fmtDate, ICON } from '../ui.js';
import { getConti, getItems, listSongs, sheetUrl, shareUrl } from '../api.js';
import { formTableHtml, formOf } from '../songform.js';

export async function render(app, rawId) {
  const id = Number(rawId);
  const [conti, items] = await Promise.all([getConti(id), getItems(id)]);
  const songs = await listSongs().catch(() => []);
  const songById = (sid) => songs.find((s) => s.id === sid) ?? null;
  const view = items.map((it) => ({ ...it, song_key: it.song_key || songById(it.song_id)?.default_key || '' }));
  document.title = `${conti.title} · 인쇄`;

  app.innerHTML = `
    <div class="wrap print-wrap">
      <div class="row no-print print-bar">
        <a class="btn" href="#/conti/${conti.id}">${ICON.list} 편집으로</a>
        <span class="print-info">${esc(fmtDate(conti.service_date))} · ${view.length}곡 · 1곡 = 1페이지</span>
        <span class="grow"></span>
        ${conti.is_shared && conti.share_token ? `<a class="btn" href="#/share/${esc(conti.share_token)}">공유본</a>` : ''}
        <button type="button" class="btn primary" id="do-print">${ICON.print} 인쇄 / PDF 저장</button>
      </div>
      <div class="pp" id="pp"><div class="loading no-print">악보를 준비하는 중…</div></div>
      <p class="small muted no-print print-tip">인쇄 창에서 ‘머리글·바닥글’을 끄고 여백을 ‘기본’으로 두면 A4 한 장에 곡 하나가 딱 맞습니다.</p>
    </div>`;

  document.getElementById('do-print').addEventListener('click', () => window.print());

  // 악보 이미지는 로그인한 내 브라우저에서만 열리는 서명 주소로 받는다
  const urls = new Map();
  for (const it of view) {
    if (it.sheet_path) {
      try { urls.set(it.id, await sheetUrl(it.sheet_path, 3600)); } catch { urls.set(it.id, null); }
    }
  }

  const pages = view.map((it, i) => {
    const song = songById(it.song_id);
    const form = formOf(it);
    const sheet = it.sheet_mime === 'application/pdf' ? null : urls.get(it.id);
    let body;
    if (sheet) {
      body = `<img class="pp-sheet" src="${esc(sheet)}" alt="${esc(it.title)} 악보">`;
    } else if (it.sheet_path && it.sheet_mime === 'application/pdf') {
      const pdf = urls.get(it.id);
      body = `<div class="pp-fallback pp-pdf">
        <div class="pp-pdf-badge">${ICON.file} PDF 악보</div>
        <h2>${esc(it.title)}</h2>
        <div class="pp-meta">${it.song_key ? `<b>${esc(it.song_key)}</b>` : ''}${it.bpm ? `<span>${it.bpm} BPM</span>` : ''}</div>
        ${form ? `<div class="pp-form">${esc(form)}</div>` : ''}
        <p class="small">PDF 악보는 이 페이지에 함께 담기지 않습니다.${pdf ? ` <a href="${esc(pdf)}" target="_blank" rel="noopener">PDF 열어 인쇄</a>` : ''}</p>
      </div>`;
    } else {
      body = `<div class="pp-fallback">
        <h2>${esc(it.title)}</h2>
        <div class="pp-meta">${it.song_key ? `<b>${esc(it.song_key)}</b>` : ''}${it.bpm ? `<span>${it.bpm} BPM</span>` : ''}${song?.artist ? `<span>${esc(song.artist)}</span>` : ''}</div>
        ${form ? `<div class="pp-form">${esc(form)}</div>` : ''}
        ${it.transition_note ? `<div class="pp-note">${esc(it.transition_note)}</div>` : ''}
        ${song?.lyrics ? `<div class="pp-lyrics">${esc(song.lyrics)}</div>` : ''}
        ${!song?.lyrics ? `<p class="pp-empty">올린 악보가 없습니다. 편집 화면에서 이 곡의 ‘악보’를 올리면 여기에 그대로 들어갑니다.</p>` : ''}
      </div>`;
    }
    return `
      <section class="pp-page" data-page="${i + 1}">
        ${formTableHtml({ title: conti.title, items: view, activeIndex: i, goto: false })}
        <div class="pp-body">${body}</div>
        <div class="pp-foot">${esc(conti.title)} · ${i + 1}/${view.length}</div>
      </section>`;
  }).join('');

  const pp = document.getElementById('pp');
  pp.innerHTML = pages || `<div class="card empty no-print"><b>아직 담은 곡이 없습니다</b><p>편집 화면에서 곡을 담으면 곡마다 한 페이지씩 인쇄됩니다.</p></div>`;
  if (conti.notes) {
    pp.insertAdjacentHTML('beforeend', `<p class="small muted no-print">전체 메모: ${esc(conti.notes)}</p>`);
  }
  if (!conti.is_shared) {
    pp.insertAdjacentHTML('beforeend', `<p class="small muted no-print">공유 링크를 켜면 팀원도 같은 모양으로 열어 인쇄할 수 있습니다.${conti.share_token ? ` ${esc(shareUrl(conti.share_token))}` : ''}</p>`);
  }
}
