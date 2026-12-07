// 팀원 배정 & 카톡 안내문 — 은길님이 실제로 보내는 형식 그대로 만든다.
//   · 팀원: [{ role: '인도', name: '조은길' }, …] 순서대로 '역할: 이름' 한 줄씩
//   · 안내문 첫 줄: '2026년 12월 6일 별무리 교회 찬양' (제목에 이미 날짜가 있으면 날짜를 겹쳐 쓰지 않는다)
//   · 곡마다 'Key 곡명 : 송폼' 한 줄 + 바로 아래 유튜브 주소(있을 때)
//   · 빈 줄 하나 뒤에 팀원 목록, (원할 때만) 맨 아래 공유 링크
import { normalizeForm } from './songform.js';
import { safeHttpUrl } from './youtube.js';

/** 기본 역할 — 이 순서로 프리셋 버튼이 놓이고, 새 콘티의 기본 줄이 된다 */
export const TEAM_PRESETS = ['인도', 'Key1', 'Key2', '드럼', '어쿠스틱', '일렉', '베이스', '싱어(남)', '싱어(여)'];

/** 저장된 값(배열·JSON 문자열)을 화면에서 쓰는 모양으로 다듬는다 */
export function normalizeTeam(value) {
  let list = value;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((r) => ({
      role: String(r?.role ?? '').trim().slice(0, 24),
      name: String(r?.name ?? '').trim().slice(0, 40),
    }))
    .filter((r) => r.role || r.name);
}

/** 프리셋 이름 다듬기 — 앞뒤 공백을 지우고 40자까지만 */
export function presetName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

/**
 * 자주 쓰는 이름 모음 — 저장한 팀 프리셋과 지난 콘티의 팀원에서 역할별 이름을 모은다.
 * 앞에 온 것이 먼저 나온다(최근 콘티 → 오래된 콘티 → 프리셋).
 * @returns {Map<string, string[]>} 역할(소문자) → 이름 목록
 */
export function collectTeamNames({ presets = [], contis = [] } = {}) {
  const map = new Map();
  const put = (role, name) => {
    const key = String(role ?? '').trim().toLowerCase();
    const value = String(name ?? '').trim();
    if (!key || !value) return;
    const list = map.get(key) ?? [];
    if (!list.includes(value)) list.push(value);
    map.set(key, list);
  };
  for (const conti of contis) for (const row of normalizeTeam(conti?.team_roles)) put(row.role, row.name);
  for (const preset of presets) for (const row of normalizeTeam(preset?.roles)) put(row.role, row.name);
  return map;
}

/** 역할별로 자주 쓰는 이름 (현재 줄에 이미 적힌 이름·다른 줄 이름은 뺀다) */
export function namesForRole(index, role, { exclude = [], limit = 6 } = {}) {
  const key = String(role ?? '').trim().toLowerCase();
  if (!key) return [];
  const skip = new Set(exclude.map((n) => String(n ?? '').trim()).filter(Boolean));
  return (index?.get(key) ?? []).filter((n) => !skip.has(n)).slice(0, limit);
}

/** '인도: 조은길' / 역할 없이 이름만 있으면 이름만 */
export function teamLine(row) {
  const role = String(row?.role ?? '').trim();
  const name = String(row?.name ?? '').trim();
  if (role && name) return `${role}: ${name}`;
  return role || name;
}

/** 이름이 있는 팀원만 안내문에 쓴다 */
export function filledTeam(team) {
  return normalizeTeam(team).filter((r) => r.name);
}

/** '2026-12-13' → '2026년 12월 13일' (값이 없거나 날짜가 아니면 '') */
export function koreanDate(value) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value ?? '').trim());
  if (!m) return '';
  return `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일`;
}

// 제목 안에 이미 날짜가 적혀 있는지 (2026년 12월 13일 · 12월 13일 · 2026-12-13 · 12.13)
const DATE_IN_TITLE = /(\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일)|(\d{1,2}\s*월\s*\d{1,2}\s*일)|(\d{4}\s*[-./]\s*\d{1,2}\s*[-./]\s*\d{1,2})|(\d{1,2}\s*[-./]\s*\d{1,2})/;

/** 안내문 첫 줄 — 날짜 + 콘티 제목 (제목에 날짜가 이미 있으면 제목만) */
export function announcementTitle({ title, service_date }) {
  const t = String(title ?? '').trim();
  const date = koreanDate(service_date);
  if (!t) return date;
  if (date && !DATE_IN_TITLE.test(t)) return `${date} ${t}`;
  return t;
}

/** 곡 한 줄 — 'G 주의 손이 : INTRO - V - C - V - C*2 - PRAY' (송폼이 없으면 'G 주의 손이') */
export function songLine(item) {
  const key = String(item?.song_key ?? '').trim();
  const title = String(item?.title ?? '').trim();
  const form = normalizeForm(item?.song_form);
  const head = [key, title].filter(Boolean).join(' ');
  return form ? `${head} : ${form}` : head;
}

/**
 * 카톡·문자에 붙여넣을 안내문을 만든다.
 * @param {{title?: string, service_date?: string, items?: Array, team?: Array,
 *          share_url?: string, include_share?: boolean}} o
 */
export function buildAnnouncement({ title = '', service_date = '', items = [], team = [], share_url = '', include_share = false } = {}) {
  const lines = [];
  const head = announcementTitle({ title, service_date });
  if (head) lines.push(head);
  for (const it of items) {
    const line = songLine(it);
    if (line) lines.push(line);
    const url = safeHttpUrl(it?.youtube_url);
    if (url) lines.push(url);
  }
  const rows = filledTeam(team).map(teamLine).filter(Boolean);
  if (rows.length) {
    lines.push('');
    lines.push(...rows);
  }
  const share = include_share ? safeHttpUrl(share_url) : null;
  if (share) {
    lines.push('');
    lines.push(share);
  }
  return lines.join('\n');
}

/**
 * 붙여넣은 팀원 목록을 읽는다 — '인도: 조은길' 줄들을 역할·이름으로 나눈다.
 * (카톡에서 받은 지난주 안내문을 그대로 붙여넣어 팀원을 채울 때 쓴다)
 */
export function parseTeamText(text) {
  const out = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^https?:/i.test(line)) continue;
    const m = /^([^:：]{1,24})\s*[:：]\s*(.{1,40})$/.exec(line);
    if (m) out.push({ role: m[1].trim(), name: m[2].trim() });
  }
  return out;
}
