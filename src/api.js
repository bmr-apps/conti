// 데이터 접근 — 브라우저는 공개(publishable) 키와 로그인 토큰으로만 conti 스키마를 읽고 쓴다.
// 누가 무엇을 볼지는 RLS(내 것만)가 정한다.
import { supabase, FN_URL } from './supabase.js';

export const BUCKET = 'conti';
export const APP_BASE = new URL(import.meta.env.BASE_URL, location.origin).href;

export async function currentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user ?? null;
}

// ------------------------------------------------------------------ 곡 보관함
export async function listSongs() {
  const { data, error } = await supabase.from('songs').select('*').order('title', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function getSong(id) {
  const { data, error } = await supabase.from('songs').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createSong(song) {
  const { data, error } = await supabase.from('songs').insert(song).select().single();
  if (error) throw error;
  return data;
}

export async function updateSong(id, patch) {
  const { data, error } = await supabase.from('songs').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteSong(id) {
  const { error } = await supabase.from('songs').delete().eq('id', id);
  if (error) throw error;
}

// ------------------------------------------------------ 보관함 ↔ 콘티 악보 연동
/** 이 곡이 담긴 콘티 항목들 (연동 상태·악보 경로를 확인한다) */
export async function itemsOfSong(songId) {
  const { data, error } = await supabase.from('conti_items')
    .select('id, conti_id, song_id, title, sheet_path, sheet_sync')
    .eq('song_id', songId);
  if (error) throw error;
  return data ?? [];
}

/**
 * 곡 보관함 악보가 바뀌면 연동(sheet_sync)된 콘티 항목의 악보도 같은 파일로 맞춘다.
 * 공유 중인 콘티는 공유 화면이 쓸 장기 서명 주소까지 새로 만들어 둔다.
 * @returns {Promise<number>} 함께 바꾼 콘티 항목 수
 */
export async function syncSongSheetToItems(songId, sheet, { exceptItemId = null } = {}) {
  if (!songId || !sheet?.path) return 0;
  const items = (await itemsOfSong(songId))
    .filter((it) => it.sheet_sync !== false && it.id !== exceptItemId && it.sheet_path !== sheet.path);
  if (!items.length) return 0;
  const contis = await listContis().catch(() => []);
  const shared = new Set(contis.filter((c) => c.is_shared).map((c) => c.id));
  let n = 0;
  for (const it of items) {
    const patch = { sheet_path: sheet.path, sheet_mime: sheet.mime ?? null, sheet_share_url: null, sheet_share_exp: null };
    if (shared.has(it.conti_id)) {
      const s = await shareSheetUrl(sheet.path).catch(() => null);
      if (s) { patch.sheet_share_url = s.url; patch.sheet_share_exp = s.exp; }
    }
    try { await updateItem(it.id, patch); n += 1; } catch { /* 하나 실패해도 나머지는 계속 */ }
  }
  return n;
}

// ------------------------------------------------------------ 팀 프리셋
/** 저장해 둔 팀 프리셋 — 최근에 고친 것이 먼저 온다 */
export async function listTeamPresets() {
  const { data, error } = await supabase.from('team_presets').select('*').order('updated_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createTeamPreset({ name, roles }) {
  const { data, error } = await supabase.from('team_presets').insert({ name, roles }).select().single();
  if (error) throw error;
  return data;
}

export async function updateTeamPreset(id, patch) {
  const { data, error } = await supabase.from('team_presets').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteTeamPreset(id) {
  const { error } = await supabase.from('team_presets').delete().eq('id', id);
  if (error) throw error;
}

// ------------------------------------------------------------------ 콘티
export async function listContis() {
  const { data, error } = await supabase.from('contis').select('*').order('service_date', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function contiItemCounts() {
  const { data, error } = await supabase.from('conti_items').select('conti_id');
  if (error) throw error;
  const map = new Map();
  for (const row of data ?? []) map.set(row.conti_id, (map.get(row.conti_id) ?? 0) + 1);
  return map;
}

export async function getConti(id) {
  const { data, error } = await supabase.from('contis').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createConti(fields) {
  const { data, error } = await supabase.from('contis').insert(fields).select().single();
  if (error) throw error;
  return data;
}

export async function updateConti(id, patch) {
  const { data, error } = await supabase.from('contis').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteConti(id) {
  const { error } = await supabase.from('contis').delete().eq('id', id);
  if (error) throw error;
}

export async function getItems(contiId) {
  const { data, error } = await supabase.from('conti_items').select('*').eq('conti_id', contiId).order('position', { ascending: true }).order('id', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function addItem(item) {
  const { data, error } = await supabase.from('conti_items').insert(item).select().single();
  if (error) throw error;
  return data;
}

export async function updateItem(id, patch) {
  const { data, error } = await supabase.from('conti_items').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteItem(id) {
  const { error } = await supabase.from('conti_items').delete().eq('id', id);
  if (error) throw error;
}

/** 순서 바꾸기 — 화면에서 바꾼 순서대로 position(0,1,2…)을 다시 쓴다 */
export async function saveOrder(contiId, items) {
  const rows = items.map((it, i) => ({ id: it.id, conti_id: contiId, position: i }));
  for (const r of rows) {
    const { error } = await supabase.from('conti_items').update({ position: r.position }).eq('id', r.id);
    if (error) throw error;
  }
}

/** 이전 콘티 복제 — 곡·Key·BPM·전환 멘트를 그대로 새 콘티로 */
export async function duplicateConti(id) {
  const conti = await getConti(id);
  const items = await getItems(id);
  const { data: copy, error } = await supabase.from('contis').insert({
    title: `${conti.title} (복제)`,
    service_date: conti.service_date,
    worship_type: conti.worship_type,
    leader: conti.leader,
    theme: conti.theme,
    notes: conti.notes,
    team_roles: Array.isArray(conti.team_roles) ? conti.team_roles : [],
    is_shared: false,
  }).select().single();
  if (error) throw error;
  if (items.length) {
    const { error: e2 } = await supabase.from('conti_items').insert(items.map((it, i) => ({
      conti_id: copy.id,
      song_id: it.song_id,
      position: i,
      title: it.title,
      song_key: it.song_key,
      bpm: it.bpm,
      song_form: it.song_form,
      transition_note: it.transition_note,
      youtube_url: it.youtube_url,
      sheet_path: it.sheet_path,
      sheet_mime: it.sheet_mime,
    })));
    if (e2) throw e2;
  }
  return copy;
}

// ------------------------------------------------------------------ 악보 파일
function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(String(name ?? ''));
  return m ? m[1].toLowerCase() : 'bin';
}
export const SHEET_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const SHEET_MAX = 10 * 1024 * 1024;

export async function uploadSheet(file, user) {
  if (!file) throw new Error('파일을 골라 주세요.');
  if (!SHEET_TYPES.includes(file.type)) throw new Error('PNG·JPG·WebP 이미지나 PDF 만 올릴 수 있습니다.');
  if (file.size > SHEET_MAX) throw new Error('파일은 10MB 까지 올릴 수 있습니다.');
  const ext = extOf(file.name) === 'jpeg' ? 'jpg' : extOf(file.name);
  const path = `${user.id}/songs/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return { path, mime: file.type, name: file.name };
}

export async function deleteSheet(path) {
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
}

const signedCache = new Map();
export async function sheetUrl(path, seconds = 3600) {
  if (!path) return null;
  const hit = signedCache.get(path);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds);
  if (error || !data?.signedUrl) return null;
  signedCache.set(path, { url: data.signedUrl, exp: Date.now() + seconds * 1000 });
  return data.signedUrl;
}

/** 공유 뷰에서 쓸 장기 서명 주소. 저장소가 허용하는 가장 긴 기간부터 차례로 시도한다 */
export async function shareSheetUrl(path) {
  if (!path) return null;
  for (const days of [90, 30, 7]) {
    const sec = days * 86400;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, sec);
    if (!error && data?.signedUrl) {
      return { url: data.signedUrl, exp: new Date(Date.now() + sec * 1000).toISOString() };
    }
  }
  return null;
}

// ------------------------------------------------------------------ 공유 링크
export function shareUrl(token) {
  return `${APP_BASE}#/share/${token}`;
}

export function newShareToken() {
  const bytes = new Uint8Array(10);
  (globalThis.crypto ?? window.crypto).getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function fetchShared(token) {
  const r = await fetch(`${FN_URL}/shared/${encodeURIComponent(token)}`, { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `공유 콘티를 불러오지 못했습니다 (${r.status})`);
  return j;
}

// ------------------------------------------------------------------ AI 초안
export async function aiDraft(payload) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('로그인이 필요합니다.');
  const r = await fetch(`${FN_URL}/ai/draft`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `AI 호출에 실패했습니다 (${r.status})`);
  return j;
}

// ------------------------------------------------------------------ 유튜브 영상 찾기
/** 곡명·아티스트로 유튜브 영상 최대 5건을 서버에서 찾는다. 못 찾으면 items: [] + search_url 이 온다 */
export async function youtubeSearch(payload) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('로그인이 필요합니다.');
  const r = await fetch(`${FN_URL}/youtube/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `유튜브 검색에 실패했습니다 (${r.status})`);
  return j;
}

/** 유튜브 링크 하나를 읽어 곡 정보(제목·아티스트·Key·BPM·태그·가사)를 AI로 정리해 받는다 */
export async function youtubeAnalyze(url) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('로그인이 필요합니다.');
  const r = await fetch(`${FN_URL}/youtube/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ url }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `AI가 곡 정보를 읽지 못했습니다 (${r.status})`);
  return j;
}
