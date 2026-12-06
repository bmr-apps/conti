// 유튜브 영상 찾기 — 서버에서 곡명(+아티스트)으로 실제 영상 주소와 제목을 찾는다.
//   1순위: 함수 비밀값 CONTI_YOUTUBE_API_KEY 가 있으면 YouTube Data API v3 (search.list)
//   2순위: 키가 없으면 유튜브 검색 결과 페이지(HTML)의 ytInitialData 에서 영상 추출
// 한 번 찾는 데 3초까지만 기다리고, 실패하면 빈 목록을 돌려준다. 부른 쪽(conti-fn)은
// 그때 '검색 결과 주소(youtube_search_url)'로 안내해 화면이 멈추지 않게 한다.
// 같은 검색어는 30분 동안 기억해 두어 AI 초안을 다시 받아도 유튜브를 다시 부르지 않는다.

export type YtVideo = { videoId: string; url: string; title: string; channel: string };
export type YtFound = { videos: YtVideo[]; source: 'api' | 'html' | 'none' };

const TIMEOUT_MS = 3000;
const CACHE_MS = 30 * 60_000;
const CACHE_MAX = 200;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const youtubeSearchUrl = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
export const youtubeWatchUrl = (videoId: string) => `https://www.youtube.com/watch?v=${videoId}`;

/** 곡명 + 아티스트로 검색어를 만든다 (아티스트가 없으면 곡명만) */
export function youtubeQuery(title: unknown, artist?: unknown): string {
  return [title, artist]
    .map((v) => String(v ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);
}

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
const apiKey = () => (Deno.env.get('CONTI_YOUTUBE_API_KEY') ?? '').trim().replace(/^["']+|["']+$/g, '');

const cache = new Map<string, { at: number; found: YtFound }>();

function remember(key: string, found: YtFound) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), found });
}

/** 검색어로 유튜브 영상을 찾는다. 실패해도 예외를 던지지 않고 { videos: [], source: 'none' } 을 돌려준다. */
export async function findYoutubeVideos(query: string, limit = 5): Promise<YtFound> {
  const q = String(query ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const want = Math.min(10, Math.max(1, Math.round(limit)));
  if (!q) return { videos: [], source: 'none' };

  const key = apiKey();
  const ck = `${key ? 'api' : 'html'}:${q}:${want}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.found;

  let found: YtFound = { videos: [], source: 'none' };
  try {
    found = key ? await viaApi(q, key, want) : await viaHtml(q, want);
  } catch (e) {
    console.warn('youtube-find', key ? 'api' : 'html', String((e as Error)?.message ?? e).slice(0, 200));
  }
  // 빈 결과는 5분만 기억한다(잠깐 막혔다가 풀리는 경우가 있다)
  if (found.videos.length) remember(ck, found);
  else if (cache.size < CACHE_MAX) cache.set(ck, { at: Date.now() - CACHE_MS + 5 * 60_000, found });
  return found;
}

// ------------------------------------------------------------------ 1순위: Data API v3
type ApiItem = { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } };

async function viaApi(q: string, key: string, limit: number): Promise<YtFound> {
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  u.searchParams.set('part', 'snippet');
  u.searchParams.set('q', q);
  u.searchParams.set('type', 'video');
  u.searchParams.set('maxResults', String(Math.min(10, Math.max(limit, 5))));
  u.searchParams.set('relevanceLanguage', 'ko');
  u.searchParams.set('safeSearch', 'moderate');
  u.searchParams.set('key', key);
  const r = await fetch(u, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) {
    await r.body?.cancel();
    throw new Error(`YouTube API ${r.status}`);
  }
  const j = await r.json() as { items?: ApiItem[] };
  const videos: YtVideo[] = [];
  for (const it of j.items ?? []) {
    const id = String(it.id?.videoId ?? '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
    videos.push({ videoId: id, url: youtubeWatchUrl(id), title: clean(it.snippet?.title), channel: clean(it.snippet?.channelTitle) });
    if (videos.length >= limit) break;
  }
  return { videos, source: videos.length ? 'api' : 'none' };
}

// ------------------------------------------------------------------ 2순위: 검색 결과 HTML
async function viaHtml(q: string, limit: number): Promise<YtFound> {
  const r = await fetch(youtubeSearchUrl(q), {
    headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.6' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) {
    await r.body?.cancel();
    throw new Error(`YouTube ${r.status}`);
  }
  const html = (await r.text()).slice(0, 3_000_000);
  const videos = parseVideos(html, limit);
  return { videos, source: videos.length ? 'html' : 'none' };
}

// ------------------------------------------------------------------ HTML 해석
type Json = Record<string, unknown>;

/** 유튜브 검색 결과 HTML → 영상 목록. ytInitialData 를 못 읽으면 /watch?v= 주소만이라도 집는다. */
export function parseVideos(html: string, limit = 5): YtVideo[] {
  const out: YtVideo[] = [];
  const data = readInitialData(html);
  if (data) collectVideos(data, out, 0);
  const unique = dedupe(out).slice(0, limit);
  if (unique.length) return unique;

  const seen = new Set<string>();
  for (const m of html.matchAll(/\/watch\?v=([A-Za-z0-9_-]{11})/g)) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ videoId: id, url: youtubeWatchUrl(id), title: '', channel: '' });
    if (seen.size >= limit) break;
  }
  return out;
}

function dedupe(list: YtVideo[]): YtVideo[] {
  const seen = new Set<string>();
  const out: YtVideo[] = [];
  for (const v of list) {
    if (!v.videoId || seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    out.push(v);
  }
  return out;
}

/** `var ytInitialData = {...};` 안의 JSON 객체를 문자열에서 떼어 낸다 (따옴표·중괄호 균형 계산) */
function readInitialData(html: string): unknown | null {
  const m = /ytInitialData"?\]?\s*=\s*\{/.exec(html);
  if (!m) return null;
  const start = html.indexOf('{', m.index);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
    if (i - start > 2_500_000) return null;
  }
  return null;
}

function textOf(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const o = node as Json;
  if (typeof o.simpleText === 'string') return clean(o.simpleText);
  const runs = o.runs;
  if (Array.isArray(runs)) return clean(runs.map((r) => (r && typeof r === 'object' ? (r as Json).text : '')).join(''));
  return '';
}

function collectVideos(node: unknown, out: YtVideo[], depth: number) {
  if (!node || typeof node !== 'object' || depth > 40) return;
  if (Array.isArray(node)) {
    for (const v of node) collectVideos(v, out, depth + 1);
    return;
  }
  const o = node as Json;
  const vr = o.videoRenderer;
  if (vr && typeof vr === 'object') {
    const v = vr as Json;
    const id = String(v.videoId ?? '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
      out.push({
        videoId: id,
        url: youtubeWatchUrl(id),
        title: textOf(v.title),
        channel: textOf(v.ownerText) || textOf(v.longBylineText) || textOf(v.shortBylineText),
      });
    }
  }
  for (const key of Object.keys(o)) {
    if (key === 'videoRenderer') continue;
    collectVideos(o[key], out, depth + 1);
  }
}
