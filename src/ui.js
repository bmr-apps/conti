// 화면 공통 도우미 — 글자escape, 알림(toast), 팝업(modal), 날짜, 아이콘
export const WORSHIP_TYPES = ['채플', '수요예배', '주일예배', '수련회', '기도회', '기타'];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** '2026-12-13' → '12. 13 (일)' */
export function fmtDate(value) {
  if (!value) return '날짜 없음';
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00+09:00`);
  if (Number.isNaN(d.getTime())) return String(value);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getMonth() + 1}. ${d.getDate()} (${days[d.getDay()]})`;
}
export function dateInputValue(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}
export function todayInput() {
  const d = new Date();
  const t = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return t.toISOString().slice(0, 10);
}
export function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ 알림
let toastTimer = null;
export function toast(message, kind = 'ok') {
  const root = document.getElementById('toast');
  if (!root) return;
  root.className = `toast show ${kind}`;
  root.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { root.className = 'toast'; }, 3200);
}

// ------------------------------------------------------------------ 팝업
let lastFocus = null;
let modalKeyOff = null;
export function openModal(title, bodyHtml, opts = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return null;
  lastFocus = document.activeElement;
  root.innerHTML = `
    <div class="modal-back" data-modal-close></div>
    <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-modal-close aria-label="닫기">${ICON.close}</button>
      </header>
      <div class="modal-body">${bodyHtml}</div>
      ${opts.footer === false ? '' : `<footer class="modal-foot">${opts.footer ?? `<button type="button" class="btn" data-modal-close>닫기</button>`}</footer>`}
    </div>`;
  root.hidden = false;
  document.body.classList.add('modal-open');
  root.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  // Escape 는 document 에서 받는다 — 버튼을 누른 뒤 포커스가 빠져도 닫히도록
  modalKeyOff?.();
  const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onKey);
  modalKeyOff = () => { document.removeEventListener('keydown', onKey); modalKeyOff = null; };
  if (typeof opts.onMount === 'function') opts.onMount(root.querySelector('.modal'));
  const first = root.querySelector('input, textarea, select, button.btn');
  first?.focus();
  return root.querySelector('.modal');
}
export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  modalKeyOff?.();
  root.hidden = true;
  root.innerHTML = '';
  document.body.classList.remove('modal-open');
  lastFocus?.focus?.();
}

// ------------------------------------------------------------------ 클립보드
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.className = 'sr-only';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

// ------------------------------------------------------------------ 아이콘 (자체 SVG, 외부 아이콘 CDN 없음)
export const ICON = {
  logo: `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square">
    <path d="M12 23V9l12-3v14"/><rect x="5" y="22" width="7" height="6"/><rect x="17" y="19" width="7" height="6"/><path d="M24 6v3"/></svg>`,
  note: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M9 18V5l10-2v13"/><rect x="3" y="17" width="6" height="5"/><rect x="13" y="15" width="6" height="5"/></svg>`,
  list: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"><path d="M12 4v16M4 12h16"/></svg>`,
  up: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`,
  down: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"><path d="M12 5v14M5 12l7 7 7-7"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  print: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><rect x="7" y="13" width="10" height="8"/></svg>`,
  play: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M6 3l14 9-14 9z"/></svg>`,
  share: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M4 14v7h16v-7"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><path d="M5 5l14 14M19 5L5 19"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/></svg>`,
  book: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 4h7v16H4zM13 4h7v16h-7z"/><path d="M11 4v16"/></svg>`,
  image: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><rect x="3" y="4" width="18" height="16"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="8" cy="9" r="1.6"/></svg>`,
  file: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/></svg>`,
  link: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M10 14a4 4 0 0 0 6 .5l2-2a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6-.5l-2 2a4 4 0 0 0 6 6l1-1"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>`,
};
