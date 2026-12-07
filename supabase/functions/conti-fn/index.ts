// conti-fn — 별무리 찬양 콘티 서버 함수
// main 에 push 하면 '서버 함수 자동 배포'가 켜져 있을 때 검사 뒤 자동 배포된다.
// AI 키는 허브(hub-ai)에만 있고, 이 함수는 이 앱 신분(CONTI_AI_TOKEN)만 증명한다.
//
// 주소: https://psupfmarnyxontorftio.supabase.co/functions/v1/conti-fn/<경로>
//   GET  /health           DB·AI·메일 준비 상태 (허브 운영 현황이 읽는 표준 모양 + 표 준비 여부)
//   GET  /hello            부른 사람(user)과 비밀값 설정 여부
//   GET  /shared/:token    공유 링크(#/share/<token>)용 공개 읽기 — 로그인 없이 콘티 순서·Key·BPM·전환 멘트·악보·참고 영상·팀원
//   POST /ai/draft         (로그인 필요) 예배 주제·분위기·시간으로 콘티 초안 추천 + 곡마다 유튜브 영상 찾기
//   POST /youtube/search   (로그인 필요) 곡명·아티스트로 유튜브 영상 최대 5건 (실패하면 검색 주소 폴백)
//   POST /youtube/analyze  (로그인 필요) 유튜브 링크의 제목·설명을 읽고 AI로 곡 등록 칸(제목·아티스트·Key·BPM·태그·가사)을 채운다
import postgres from 'npm:postgres@3.4.5';
import { askHubAi, checkHubAuth, healthJson, type HubUser } from './lib/hub.ts';
import { findYoutubeVideos, parseYoutubeUrl, readYoutubeMeta, youtubeQuery, youtubeSearchUrl } from './lib/youtube.ts';

const FN = 'conti-fn';
const SCHEMA = 'conti';
const PREFIX = 'CONTI_';
const ORIGINS = ['https://apps.bmrschool.net', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];

const secret = (name: string) => Deno.env.get(PREFIX + name) ?? '';
const DB_URL = secret('DB_URL');
// 서버리스라 연결을 적게: 최대 2개, 20초 쉬면 닫음. 트랜잭션 풀러(6543)라 prepare 끔
const db = DB_URL ? postgres(DB_URL, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} }) : null;

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('Origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '600', Vary: 'Origin',
  };
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

type User = HubUser | null;
const getUser = (req: Request): Promise<User> => checkHubAuth(req);
const bearerOf = (req: Request) => /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]?.trim() ?? '';
const route = (req: Request) => {
  const p = new URL(req.url).pathname; const i = p.indexOf('/' + FN);
  return (i < 0 ? '/' : p.slice(i + FN.length + 1)).replace(/\/+$/, '') || '/';
};
const clip = (v: unknown, max: number) => String(typeof v === 'string' ? v : '').trim().slice(0, max);
// jsonb 팀원 배정([{role,name}, …])을 공유 화면용으로 다듬는다 — 이름이 있는 줄만
const teamOf = (v: unknown) => {
  let list: unknown = v;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list.map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return { role: clip(o.role, 24), name: clip(o.name, 40) };
  }).filter((r) => r.name);
};
const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};
const stripFence = (text: string) => {
  let t = text.trim();
  const m = /^```(?:json|markdown)?\s*\n([\s\S]*?)\n```$/i.exec(t);
  if (m) t = m[1].trim();
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  return a >= 0 && b > a ? t.slice(a, b + 1) : t;
};

// ------------------------------------------------------------------ AI 프롬프트
const AI_SYSTEM = `너는 한국의 작은 기독교 대안학교 '별무리학교'의 예배 찬양 인도자를 돕는 선곡 도우미다.
학생·교사가 함께 부르는 예배라서 음역이 높지 않고 가사가 또렷한 곡을 고른다.

지켜야 할 것
- 인도자가 준 곡 보관함(library)에 어울리는 곡이 있으면 그 곡을 먼저 고른다. 보관함에 없는 곡도 주제에 맞으면 제안해도 된다.
- 순서는 '여는 찬양 → 주제 찬양 → 응답/결단 → 파송'의 흐름을 기본으로 한다.
- Key 는 회중이 부르기 쉬운 범위(C~Bb)에서 제안하고, 보관함 곡은 원키를 그대로 적는다.
- 전환 멘트는 인도자가 실제로 말할 수 있는 한두 문장으로, 곡 사이 연결(조용히 기도, 후렴 반복 등)을 적는다.
- 선곡 이유(reason)는 한 문장으로 짧게 적는다.
- 송폼(song_form)은 그 곡을 실제로 어떻게 진행할지 ' - ' 로 이어 적는다. 순서 표시는 INTRO, V(V1·V2·V3·V4), C, B, VC, (INTER), (BREAK), OUTRO, PRAY 를 쓰고, 같은 부분을 다시 할 때는 *2 처럼 붙인다.
  예) "INTRO - V1 - V2 - C - V3 - C - V4 - C*2 - OUTRO", "INTRO - VC - VC - (INTER) - VC - C(BREAK) - C - OUTRO", "INTRO - V - C - V - C*2 - PRAY"
- 모든 문장은 한국어로 쓴다.

반드시 아래 모양의 JSON 만 답한다.
{"items":[{"title":"곡명","artist":"아티스트(모르면 빈 문자열)","key":"G","bpm":72,"song_form":"INTRO - V - C - V - C*2 - OUTRO","reason":"선곡 이유","transition":"다음 곡으로 넘어가는 멘트"}],"notes":"전체 진행 메모 2~4문장"}`;

function aiPrompt(input: { theme: string; mood: string; minutes: number | null; count: number | null; library: string }) {
  return `예배 정보
- 주제/본문: ${input.theme}
- 분위기: ${input.mood || '차분하고 따뜻하게'}
- 소요 시간: ${input.minutes ? `${input.minutes}분` : '20분 내외'}
- 곡 수: ${input.count ? `${input.count}곡` : '4곡 내외'}

내 곡 보관함 (제목 | 아티스트 | 기본키 | BPM | 태그):
${input.library || '(아직 없음)'}

위 조건에 맞는 콘티 초안을 JSON 으로 만들어 줘.`;
}

// ------------------------------------------------------------------ 유튜브 링크 → 곡 정보
// 앱의 키 목록(src/keys.js)과 같은 값만 받는다
const SONG_KEYS = new Set(['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']);

const SONG_SYSTEM = `너는 유튜브 영상 정보를 보고 찬양 곡의 등록 정보를 정리하는 도우미다.
영상 제목·채널·설명에 실제로 있는 내용만 쓰고, 모르면 비운다. 지어내지 않는다.

반드시 아래 모양의 JSON 만 답한다.
{"title":"곡명","artist":"아티스트/팀(모르면 빈 문자열)","default_key":"G","bpm":72,"tags":["채플"],"lyrics":""}

- title: 곡 제목만. "(Official)", "[MV]", "가사", "찬양", "워십", 채널 이름 같은 꾸밈말은 뺀다.
- default_key: 설명에 코드·키가 분명히 있을 때만 앱 키 목록(C, D, E, F, G, A, B, Db, Eb, Gb, Ab, Bb, C#, Am, Em …) 중 하나. 확실하지 않으면 빈 문자열.
- bpm: 영상 설명에 숫자로 적혀 있을 때만 정수. 모르면 null.
- tags: 예배 용도·주제 낱말 0~4개 (예: 채플, 감사, 결단, 파송, 새학기, 기도).
- lyrics: 설명에 가사가 실제로 있을 때만 그대로 적는다(최대 20줄). 없으면 빈 문자열. 절대 지어내지 않는다.`;

function songPrompt(meta: { title: string; channel: string; description: string }) {
  return `유튜브 영상 정보
- 영상 제목: ${meta.title || '(없음)'}
- 채널: ${meta.channel || '(없음)'}
- 설명: ${meta.description ? meta.description.slice(0, 1800) : '(없음)'}

위 정보로 찬양 곡 등록 칸을 JSON 으로 채워 줘.`;
}

// ------------------------------------------------------------------ 서버
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const o = req.headers.get('Origin');
  if (o && !ORIGINS.includes(o)) return json(req, 403, { error: '허용되지 않은 출처입니다.' });
  const path = route(req);
  try {
    if (path === '/health') {
      if (!db) return json(req, 503, healthJson(false));
      try {
        const [t] = await db`select
          to_regclass('conti.songs') is not null as songs,
          to_regclass('conti.contis') is not null as contis,
          to_regclass('conti.conti_items') is not null as items`;
        const ready = Boolean(t?.songs && t?.contis && t?.items);
        return json(req, ready ? 200 : 503, healthJson(ready, {
          ai_hub: Boolean(secret('AI_TOKEN')),
          tables: ready,
          youtube_api_key: Boolean(secret('YOUTUBE_API_KEY')),
        }));
      } catch {
        return json(req, 503, healthJson(false));
      }
    }

    // 공유 링크: 로그인 없는 팀원도 열람 (읽기 전용)
    // route() 는 '/shared/…' 처럼 앞에 '/' 가 붙은 경로를 돌려준다
    const shared = /^shared\/([A-Za-z0-9_-]{8,40})$/.exec(path.replace(/^\/+/, ''));
    if (shared) {
      if (req.method !== 'GET') return json(req, 405, { error: 'GET 으로 불러 주세요.' });
      if (!db) return json(req, 503, { error: '서버 설정이 아직 끝나지 않았습니다 (DB 연결 정보 없음).' });
      const token = shared[1];
      const [c] = await db`select id, title, service_date, worship_type, leader, theme, notes, team_roles, updated_at
        from ${db(SCHEMA)}.contis where share_token = ${token} and is_shared = true limit 1`;
      if (!c) return json(req, 404, { error: '공유가 끝났거나 없는 콘티입니다.' });
      const rows = await db`select i.position, i.title, i.song_key, i.bpm, i.song_form, i.transition_note,
          i.youtube_url, i.sheet_mime, i.sheet_share_url, i.sheet_share_exp, s.lyrics, s.artist
        from ${db(SCHEMA)}.conti_items i
        left join ${db(SCHEMA)}.songs s on s.id = i.song_id
        where i.conti_id = ${c.id} order by i.position asc, i.id asc`;
      const now = Date.now();
      const items = rows.map((r) => {
        const exp = r.sheet_share_exp ? new Date(r.sheet_share_exp as string).getTime() : 0;
        return {
          position: Number(r.position ?? 0),
          title: String(r.title ?? ''),
          song_key: r.song_key == null ? null : String(r.song_key),
          bpm: r.bpm == null ? null : Number(r.bpm),
          song_form: r.song_form == null ? null : String(r.song_form),
          transition_note: r.transition_note == null ? null : String(r.transition_note),
          youtube_url: r.youtube_url == null ? null : String(r.youtube_url),
          lyrics: r.lyrics == null ? null : String(r.lyrics),
          artist: r.artist == null ? null : String(r.artist),
          sheet_mime: r.sheet_mime == null ? null : String(r.sheet_mime),
          sheet_url: r.sheet_share_url && exp > now ? String(r.sheet_share_url) : null,
        };
      });
      return json(req, 200, {
        ok: true,
        conti: {
          title: c.title, service_date: c.service_date, worship_type: c.worship_type,
          leader: c.leader, theme: c.theme, notes: c.notes, updated_at: c.updated_at,
        },
        team: teamOf(c.team_roles),
        items,
        sheet_count: items.filter((i) => i.sheet_url).length,
      });
    }

    const user = await getUser(req);
    if (path === '/hello') {
      return json(req, 200, {
        app: SCHEMA, user, ai_token_set: Boolean(secret('AI_TOKEN')),
        youtube_api_key: Boolean(secret('YOUTUBE_API_KEY')), time: new Date().toISOString(),
      });
    }

    // 곡명·아티스트로 유튜브 영상 찾기 — AI 초안 카드의 '🔍 유튜브 찾기'가 쓴다
    if (path === '/youtube/search' || path === '/youtube') {
      if (req.method !== 'POST') return json(req, 405, { error: 'POST 로 불러 주세요.' });
      if (!user) return json(req, 401, { error: '로그인이 필요합니다.' });
      const raw = await req.text();
      if (raw.length > 8_000) return json(req, 413, { error: '요청이 너무 큽니다.' });
      let b: Record<string, unknown>;
      try { b = JSON.parse(raw || '{}') as Record<string, unknown>; } catch { return json(req, 400, { error: 'JSON 형식이 아닙니다.' }); }
      const q = youtubeQuery(b.title, b.artist) || clip(b.q, 120);
      if (!q) return json(req, 400, { error: '곡명을 적어 주세요.' });
      const { videos, source } = await findYoutubeVideos(q, 5);
      return json(req, 200, {
        ok: true,
        query: q,
        source,
        search_url: youtubeSearchUrl(q),
        items: videos,
        note: videos.length
          ? undefined
          : '유튜브에서 바로 찾지 못했습니다. 검색 결과를 새 탭에서 열어 골라 주세요.',
      });
    }

    // 유튜브 링크 하나로 곡 등록 칸을 채운다 — 곡 등록/수정 팝업의 '✨ AI로 정보 채우기'
    if (path === '/youtube/analyze') {
      if (req.method !== 'POST') return json(req, 405, { error: 'POST 로 불러 주세요.' });
      if (!user) return json(req, 401, { error: '로그인이 필요합니다.' });
      const raw = await req.text();
      if (raw.length > 8_000) return json(req, 413, { error: '요청이 너무 큽니다.' });
      let b: Record<string, unknown>;
      try { b = JSON.parse(raw || '{}') as Record<string, unknown>; } catch { return json(req, 400, { error: 'JSON 형식이 아닙니다.' }); }
      const videoId = parseYoutubeUrl(b.url);
      if (!videoId) {
        return json(req, 400, { error: '유튜브 주소가 아닙니다. youtube.com/watch?v=… 또는 youtu.be/… 를 넣어 주세요.' });
      }
      if (!secret('AI_TOKEN')) {
        return json(req, 503, {
          error: 'AI 도우미가 아직 준비되지 않았습니다 (CONTI_AI_TOKEN 없음). 허브 → 내 서비스 → 이 앱 → 개발자 셀프서비스 → 🤖 앱 AI 에서 토큰을 발급해 주세요.',
          code: 'ai_token_missing',
        });
      }

      const meta = await readYoutubeMeta(videoId);
      if (!meta.title && !meta.description) {
        return json(req, 502, { error: '유튜브 영상 정보를 읽지 못했습니다. 잠시 뒤 다시 시도하거나 제목을 직접 적어 주세요.' });
      }

      const ask = {
        system: SONG_SYSTEM, prompt: songPrompt(meta), max_tokens: 900, temperature: 0.2,
        response_mime_type: 'application/json',
      } as const;
      const userToken = bearerOf(req);
      const models = ['gemini:gemini-3.8-flash', 'gemini:gemini-3.5-flash'];
      let lastErr: unknown = null;
      let ai: Awaited<ReturnType<typeof askHubAi>> | null = null;
      for (const model of models) {
        try {
          ai = await askHubAi({ ...ask, model });
          break;
        } catch (e) {
          lastErr = e;
          const m = String((e as Error)?.message ?? e);
          if (/AI 토큰|로그인이 필요|401|권한|거절/i.test(m) && userToken) {
            try {
              ai = await askHubAi({ ...ask, model, slug: 'conti' }, { authToken: userToken });
              break;
            } catch (e2) { lastErr = e2; }
          }
          if (!/모델|model|지원|없는|unknown/i.test(m)) break;
        }
      }
      if (!ai) {
        const m = String((lastErr as Error)?.message ?? lastErr ?? '');
        console.error(FN, 'youtube-analyze-ai', m.slice(0, 300));
        return json(req, 502, { error: `AI가 곡 정보를 정리하지 못했습니다: ${m.slice(0, 200)}` });
      }

      let info: unknown = null;
      try { info = JSON.parse(stripFence(ai.text)); } catch { info = null; }
      if (!info || typeof info !== 'object') {
        console.error(FN, 'youtube-analyze-json', ai.text.slice(0, 200));
        return json(req, 502, { error: 'AI 답을 곡 정보로 읽지 못했습니다. 다시 시도해 주세요.' });
      }
      const s = info as Record<string, unknown>;
      const keyRaw = clip(s.default_key, 10);
      const title = clip(s.title, 120) || meta.title || meta.pageTitle;
      const out = {
        title,
        artist: clip(s.artist, 80),
        default_key: SONG_KEYS.has(keyRaw) ? keyRaw : null,
        bpm: int(s.bpm, 20, 300),
        tags: Array.isArray(s.tags) ? s.tags.map((t) => clip(t, 20)).filter(Boolean).slice(0, 6) : [],
        lyrics: clip(s.lyrics, 2000),
      };
      if (!out.title) return json(req, 502, { error: '곡 제목을 알아내지 못했습니다. 제목을 직접 적어 주세요.' });
      return json(req, 200, {
        ok: true,
        video: {
          videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          title: meta.title || meta.pageTitle,
          channel: meta.channel,
        },
        info: out,
        model: ai.model,
        provider: ai.provider,
      });
    }

    if (path === '/ai/draft' || path === '/ai') {
      if (req.method !== 'POST') return json(req, 405, { error: 'POST 로 불러 주세요.' });
      if (!user) return json(req, 401, { error: '로그인이 필요합니다.' });
      const raw = await req.text();
      if (raw.length > 80_000) return json(req, 413, { error: '요청이 너무 큽니다.' });
      let b: Record<string, unknown>;
      try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return json(req, 400, { error: 'JSON 형식이 아닙니다.' }); }

      const theme = clip(b.theme, 300);
      if (theme.length < 2) return json(req, 400, { error: '예배 주제나 본문을 적어 주세요.' });
      const mood = clip(b.mood, 120);
      const minutes = int(b.minutes, 5, 180);
      const count = int(b.count, 1, 12);
      const lib = Array.isArray(b.library) ? b.library.slice(0, 300) : [];
      const library = lib.map((x) => {
        const s = (x ?? {}) as Record<string, unknown>;
        const tags = Array.isArray(s.tags) ? s.tags.map(String).slice(0, 4).join(',') : '';
        return [clip(s.title, 80), clip(s.artist, 60), clip(s.key, 10), s.bpm ? String(int(s.bpm, 20, 300)) : '', tags]
          .join(' | ').replace(/(\s*\|\s*)+$/, '');
      }).join('\n').slice(0, 20_000);

      if (!secret('AI_TOKEN')) {
        return json(req, 503, {
          error: 'AI 도우미가 아직 준비되지 않았습니다 (CONTI_AI_TOKEN 없음). 허브 → 내 서비스 → 이 앱 → 개발자 셀프서비스 → 🤖 앱 AI 에서 토큰을 발급해 주세요.',
          code: 'ai_token_missing',
        });
      }

      const prompt = aiPrompt({ theme, mood, minutes, count, library });
      const ask = {
        system: AI_SYSTEM, prompt, max_tokens: 2600, temperature: 0.7,
        response_mime_type: 'application/json',
      } as const;
      const userToken = bearerOf(req);

      // 기본 모델 gemini:gemini-3.8-flash, 허브가 아직 모르면 gemini:gemini-3.5-flash 로 한 번 더
      const models = ['gemini:gemini-3.8-flash', 'gemini:gemini-3.5-flash'];
      let lastErr: unknown = null;
      let ai: Awaited<ReturnType<typeof askHubAi>> | null = null;
      for (const model of models) {
        try {
          ai = await askHubAi({ ...ask, model });
          break;
        } catch (e) {
          lastErr = e;
          const m = String((e as Error)?.message ?? e);
          // 앱 토큰이 허브에서 인정되지 않으면 부른 교사의 로그인 토큰으로 한 번 더
          if (/AI 토큰|로그인이 필요|401|권한|거절/i.test(m) && userToken) {
            try {
              ai = await askHubAi({ ...ask, model, slug: 'conti' }, { authToken: userToken });
              break;
            } catch (e2) { lastErr = e2; }
          }
          if (!/모델|model|지원|없는|unknown/i.test(m)) break;
        }
      }

      if (!ai) {
        const msg = String((lastErr as Error)?.message ?? lastErr ?? '');
        console.error(FN, 'ai', msg.slice(0, 300));
        const tokenIssue = /토큰|token|발급|allowlist|허용|한도|quota|권한|거절/i.test(msg);
        return json(req, tokenIssue ? 503 : 502, {
          error: tokenIssue
            ? `AI 도우미가 허브에서 거절되었습니다: ${msg.slice(0, 240)}`
            : `AI 도우미 호출에 실패했습니다: ${msg.slice(0, 240)}`,
        });
      }

      const text = stripFence(ai.text);
      let draft: unknown = null;
      try { draft = JSON.parse(text); } catch { draft = null; }
      if (!draft || typeof draft !== 'object' || !Array.isArray((draft as { items?: unknown }).items)) {
        console.error(FN, 'ai-bad-json', text.slice(0, 200));
        return json(req, 502, { error: 'AI 답을 콘티 모양으로 읽지 못했습니다. 다시 시도해 주세요.' });
      }
      const d = draft as { items: unknown[]; notes?: unknown };
      const items = d.items.slice(0, 12).map((x) => {
        const s = (x ?? {}) as Record<string, unknown>;
        return {
          title: clip(s.title, 120),
          artist: clip(s.artist, 80),
          key: clip(s.key, 10),
          bpm: int(s.bpm, 20, 300),
          song_form: clip(s.song_form, 200),
          reason: clip(s.reason, 400),
          transition: clip(s.transition, 400),
        };
      }).filter((x) => x.title);
      if (!items.length) return json(req, 502, { error: 'AI가 곡을 제안하지 못했습니다. 조건을 조금 바꿔 다시 시도해 주세요.' });
      // 추천 곡마다 유튜브 영상을 찾아 함께 보낸다 (영상이 없으면 검색 주소만 — 초안은 그대로 쓸 수 있다)
      // 유튜브에 한꺼번에 너무 많이 묻지 않도록 4곡씩 나눠 찾는다
      const withVideo: Array<(typeof items)[number] & { youtube_url: string | null; youtube_title: string | null; youtube_search_url: string }> = [];
      for (let i = 0; i < items.length; i += 4) {
        const chunk = await Promise.all(items.slice(i, i + 4).map(async (it) => {
          const q = youtubeQuery(it.title, it.artist);
          let url: string | null = null;
          let title: string | null = null;
          try {
            const { videos } = await findYoutubeVideos(q, 1);
            if (videos[0]) { url = videos[0].url; title = videos[0].title || null; }
          } catch { /* 영상 찾기는 실패해도 초안을 막지 않는다 */ }
          return { ...it, youtube_url: url, youtube_title: title, youtube_search_url: youtubeSearchUrl(q) };
        }));
        withVideo.push(...chunk);
      }
      return json(req, 200, { draft: { items: withVideo, notes: clip(d.notes, 1200) }, model: ai.model, provider: ai.provider, tokens: ai.tokens });
    }

    return json(req, 404, { error: '없는 경로입니다.' });
  } catch (e) {
    console.error(FN, (e as { code?: string })?.code ?? '', (e as Error)?.message ?? e);
    return json(req, 500, { error: '서버 오류가 났습니다.', code: (e as { code?: string })?.code });
  }
});
