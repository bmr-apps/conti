// 송폼(Song Form) 도우미 — 곡 진행을 은길님 PDF 형식 그대로 다룬다.
//   · 값 예: "INTRO - V1 - V2 - C - V3 - C - V4 - C*2 - OUTRO"
//   · 빠른 버튼(칩)은 '-' 로 이어 붙이고, *2 · (BREAK) 은 직전 항목 뒤에 바로 붙인다(C*2, C(BREAK)).
//   · '[Key] [곡명] : [송폼]' 한 줄과, 맨 위 콘티표(제목 + 곡 목록)를 만든다.
import { esc } from './ui.js';

export const FORM_CHIPS = ['INTRO', 'V', 'V1', 'V2', 'V3', 'V4', 'C', 'B', 'VC', '(INTER)', '*2', '(BREAK)', 'OUTRO', 'PRAY'];

// 직전 항목 뒤에 공백·구분자 없이 붙는 조각
const SUFFIXES = ['*2', '*3', '(BREAK)'];

/** 입력한 글자를 다듬는다: 'INTRO-V1' → 'INTRO - V1', 'C *2' → 'C*2' */
export function normalizeForm(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+(\*\d+)/g, '$1')
    .replace(/\s+\((BREAK)\)/gi, '($1)')
    .replace(/^\s*-\s*|\s*-\s*$/g, '')
    .trim();
}

/** 'A - B - C*2' → ['A', 'B', 'C*2'] */
export function splitForm(form) {
  const t = normalizeForm(form);
  return t ? t.split(' - ') : [];
}

/** 곡 카드·공유 뷰에서 보여 줄 송폼 (없으면 빈 문자열) */
export function formOf(item) {
  return normalizeForm(item?.song_form);
}

/** 칩 하나를 붙인 새 송폼 */
export function addToken(form, token) {
  const segs = splitForm(form);
  const t = String(token ?? '').trim();
  if (!t) return segs.join(' - ');
  if (SUFFIXES.includes(t) && segs.length) {
    segs[segs.length - 1] = segs[segs.length - 1] + t;
  } else {
    segs.push(t);
  }
  return segs.join(' - ');
}

/** 지우기 — 붙은 조각(*2·(BREAK))이 있으면 그것만 떼고, 없으면 마지막 항목을 뺀다 */
export function removeLast(form) {
  const segs = splitForm(form);
  if (!segs.length) return '';
  const last = segs[segs.length - 1];
  for (const suf of SUFFIXES) {
    if (last.length > suf.length && last.endsWith(suf)) {
      segs[segs.length - 1] = last.slice(0, -suf.length);
      return segs.join(' - ');
    }
  }
  segs.pop();
  return segs.join(' - ');
}

/** 키 표기 — 없으면 '—' */
const keyText = (key) => (key ? String(key) : '—');

/** '[Key] [곡명] : [송폼]' 한 줄 (곡 카드 요약·공유 머리) */
export function formLineHtml(item) {
  const form = formOf(item);
  return `<span class="fl-key">${esc(keyText(item.song_key))}</span>`
    + `<span class="fl-name">${esc(item.title ?? '')}</span>`
    + (form ? `<span class="fl-sep">:</span><span class="fl-form">${esc(form)}</span>` : '');
}

/**
 * 맨 위 콘티표 — 제목 한 줄 + 곡마다 '[Key] [곡명] : [송폼]'
 * @param {{title?: string, items: Array, activeIndex?: number, goto?: boolean}} o
 */
export function formTableHtml({ title = '', items = [], activeIndex = -1, goto = true } = {}) {
  const rows = items.map((it, i) => {
    const tag = goto ? 'button' : 'div';
    const attrs = goto ? ` type="button" data-goto="${i}"` : '';
    const active = i === activeIndex ? ' on' : '';
    return `<${tag} class="ftab-row${active}"${attrs}>${formLineHtml(it)}</${tag}>`;
  }).join('');
  return `<div class="ftable">
    ${title ? `<div class="ftab-title">${esc(title)}</div>` : ''}
    <div class="ftab-rows">${rows || '<div class="ftab-row"><span class="ftab-empty">아직 담은 곡이 없습니다</span></div>'}</div>
  </div>`;
}
