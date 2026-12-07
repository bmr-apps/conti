# 별무리 찬양 콘티 (conti)

별무리학교 예배의 **찬양 콘티**를 만들고, 팀에 링크로 보내고, 예배 중에 큰 글씨로 보는 앱입니다.
BMR APPS 앱 주소: **https://apps.bmrschool.net/conti/**

## 화면

| 화면 | 주소 | 하는 일 |
|---|---|---|
| 콘티 목록 | `#/` | 날짜·예배 종류·검색으로 콘티 찾기, 새 콘티, **이전 콘티 복제** |
| 콘티 편집 | `#/conti/<id>` | 곡 담기·순서(▲▼)·**Key 이조(−/+, 원키 대비 도수)**·**송폼(빠른 버튼 + 직접 입력, `Key 곡명 : 송폼` 미리보기)**·BPM·전환 멘트·악보(코드 버튼은 전환 멘트에 기록), **곡마다 참고 유튜브 링크(🔍 유튜브 찾기)·🎼 악보 찾기**, **악보를 올릴 때 곡 보관함 기본 악보에도 함께 저장**, **곡 카드에서 보관함에 송폼 저장**, **팀원 배정(역할 프리셋·직전 콘티/지난 안내문에서 채우기·💾 팀 프리셋 저장/📂 불러오기·역할별 이름 칩)**, **📋 안내문 복사(카톡·문자 형식 미리보기·수정·복사)**, AI 선곡 초안, 팀 공유. 맨 위에 **콘티 요약 표 미리보기** |
| 곡 보관함 | `#/library` | 곡 제목·아티스트·기본 키·BPM·**기본 송폼(빠른 버튼)**·태그·가사·**참고 유튜브 링크**·**악보(PNG·JPG·WebP·PDF)** 저장·검색, **유튜브 링크로 ✨ AI 자동 채우기**, **악보 이미지 클립보드 붙여넣기**. 악보를 바꾸면 연동된 콘티 악보도 함께 바뀝니다 |
| 공유 뷰 | `#/share/<token>` | **로그인 없이** 맨 위 콘티표(제목 + `Key 곡명 : 송폼`, 줄을 누르면 그 곡으로)와 곡별 악보·송폼·**▶ 참고 영상** 열람 (인쇄/PDF 저장) |
| 인쇄 | `#/conti/<id>/print` | **1곡 = 1페이지** — 페이지마다 맨 위 점선 콘티표(현재 곡 강조) + 그 곡 악보. `@media print` 로 A4에 맞춰 인쇄·PDF 저장 |
| 현장 모드 | `#/conti/<id>/stage` | 큰 글씨 악보/가사·Key·BPM·다음 곡·전환 멘트, 좌우 스와이프·키보드, **화면 꺼짐 방지(Wake Lock)** |

### 인쇄·PDF 저장

- 악보 이미지는 페이지 안에서 `object-fit: contain` 으로 잘림 없이 들어가고, 인쇄에서는 페이지마다 **상단 콘티표 폭을 100%로 고정**해 곡에 따라 표 크기가 달라지지 않습니다.
- 인쇄 여백은 `@page { margin: 6mm }`, 페이지 높이는 280mm — 표 아래 남는 공간을 악보가 최대 크기로 채웁니다.
- **PDF 악보는 CSP(`object-src`·`frame-src 'none'`) 때문에 페이지에 직접 넣지 않고**, 같은 자리에 곡 정보와 ‘PDF 열어 인쇄’ 링크를 둡니다(외부 스크립트·iframe 없이 안전하게).
- 인쇄 창에서 머리글·바닥글을 끄고 여백을 ‘기본’으로 두면 A4 한 장에 곡 하나가 맞습니다.

## 데이터 (`conti` 스키마)

- `conti.songs` — 곡 보관함. `owner` 기본값 `bmr.uid()`, 제목·아티스트·`default_key`·`bpm`·**`default_song_form`(기본 송폼)**·`tags[]`·`lyrics`·`youtube_url`·`sheet_path`·`sheet_mime`·`sheet_name`.
- `conti.contis` — 콘티. 제목·`service_date`·`worship_type`(채플/수요예배/주일예배/수련회/기도회/기타)·인도자·주제·메모·**`team_roles`(팀원 배정 — `[{"role":"인도","name":"조은길"}, …]`, 순서대로 안내문에 적힌다)**·`share_token`·`is_shared`.
- `conti.team_presets` — **팀 프리셋**(자주 쓰는 팀원 명단). `name`(예: `주일 예배 기본팀`)·`roles`(`[{"role":"인도","name":"조은길"}, …]`, 콘티의 `team_roles`와 같은 모양)·`owner`(기본값 `bmr.uid()` — 사람마다 자기 프리셋만)·`created_at`·`updated_at`. 같은 사람이 같은 이름을 두 번 저장하지 못하게 `(owner, lower(name))` 고유 인덱스를 둔다.
- `conti.conti_items` — 콘티 안의 곡. `position`, `song_key`(이 콘티에서의 키), `bpm`, **`song_form`(송폼 — 예: `INTRO - V1 - V2 - C - V3 - C*2 - OUTRO`)**, `transition_note`, **`youtube_url`(이 콘티에서 쓰는 참고 영상 — 공유 화면의 ▶ 참고 영상)**, `sheet_path`(콘티 전용 악보 덮어쓰기), **`sheet_sync`(true = 곡 보관함 악보와 연동, false = 이 콘티에서만)**, 공유용 장기 서명 주소 `sheet_share_url`·`sheet_share_exp`.

### 팀 프리셋(팀원 명단 저장·불러오기)

- 콘티 편집기의 `팀원 배정` 카드에서 **`💾 팀 프리셋 저장`** — 지금 적힌 `역할: 이름` 구성을 이름(예: `주일 예배 기본팀`)으로 저장합니다. 같은 이름이 있으면 덮어쓰기로 안내하고, 저장 창에서 다른 프리셋을 골라 `덮어쓰기` 할 수도 있습니다.
- **`📂 팀 프리셋 불러오기`** — 저장한 프리셋 목록(이름·팀원 수·`인도: 조은길 · Key1: 심하영 …` 요약)에서 `불러오기` 한 번으로 지금 콘티의 팀원 배정을 한꺼번에 채웁니다. `이름`으로 프리셋 이름을 바꾸고, 휴지통으로 지울 수 있습니다(콘티의 팀원 배정은 그대로).
- 불러오면 인도자 칸도 프리셋의 `인도` 이름으로 함께 맞춥니다. 프리셋은 저장한 사람 계정에만 보입니다.
- **자주 쓰는 이름 칩** — 저장한 프리셋과 지난 콘티에 나온 이름을 역할별로 모아, 각 역할 줄 아래에 `자주 쓰는 이름` 칩으로 띄웁니다. 한 명만 바뀔 때 칩을 누르면 이름이 바로 들어가고(이름 칸 자동완성도 같은 목록), 지금 팀에 이미 적힌 이름은 칩에서 빠집니다.

### 악보·송폼 연동

- **곡 보관함 악보 ↔ 콘티 악보** — 콘티 곡 카드의 `악보`에서 파일을 올리면 **‘곡 보관함 기본 악보에도 함께 저장’이 기본으로 켜져** 있고, 저장하면 보관함 악보와 이 곡이 담긴 다른 콘티의 연동된 악보까지 같은 파일로 바뀝니다. 끄면 `sheet_sync=false` 가 되어 **이 콘티에서만 쓰는 악보**가 되고, 곡 카드에 `이 콘티만` 으로 표시되며 `보관함 악보 쓰기` 로 다시 연동할 수 있습니다.
- **곡 보관함에서 악보를 바꿔도** 연동된(`sheet_sync=true`) 콘티 항목의 악보가 새 파일로 맞춰지고, 공유 중인 콘티는 공유 화면이 쓸 장기 서명 주소도 새로 만듭니다.
- **기본 송폼** — 곡 보관함의 곡 등록·수정 창에 `기본 송폼` 칸과 빠른 버튼이 있습니다. 콘티에 이 곡을 담으면 그 곡의 송폼 칸이 자동으로 채워지고, 반대로 콘티 곡 카드의 **`보관함에 송폼 저장`** 을 누르면 지금 입력한 송폼이 보관함의 기본 송폼이 됩니다.

### 송폼(Song Form)

- 곡마다 `INTRO - V1 - V2 - C - V3 - C - V4 - C*2 - OUTRO` 처럼 곡 진행을 적습니다. 편집기 곡 카드의 빠른 버튼(`INTRO` `V` `V1` `C` `VC` `(INTER)` `*2` `(BREAK)` `OUTRO` `PRAY` …)으로 조립하거나 직접 입력합니다.
- `*2`·`(BREAK)` 는 직전 항목 뒤에 붙어 `C*2`, `C(BREAK)` 가 되고, 나머지는 ` - ` 로 이어집니다. `← 지우기` 는 붙은 조각을 먼저 떼고, `초기화` 는 비웁니다.
- 이 값이 인쇄·PDF·공유 화면 맨 위 콘티표(`[Key] [곡명] : [송폼]`)와 현장 모드의 큰 송폼 줄로 그대로 쓰입니다. AI 선곡 초안도 `song_form` 을 함께 제안합니다.

### 유튜브·악보 찾기

- **AI 선곡 초안**의 곡마다 `▶ 유튜브`(서버가 찾은 실제 영상 — 제목이 버튼에 보임)와 `🎼 악보 찾기`(구글 이미지 `"곡명 Key 악보"`)가 붙습니다. 영상을 못 찾으면 유튜브 검색 결과로 엽니다. 모두 새 탭(`target="_blank" rel="noopener noreferrer"`)이고, CSP 때문에 썸네일·iframe 은 넣지 않습니다.
- **곡 카드(이조·메모)** 와 **곡 보관함 곡 편집**에 `참고 유튜브 링크` 칸과 `🔍 유튜브 찾기`(결과 최대 5건 중 선택)가 있습니다. 영상 주소는 `youtube.com/watch?v=…`, `youtu.be/…`, 11자 영상 ID 모두 받습니다.
- **곡 등록·수정 팝업**에서 유튜브 링크를 넣고 `✨ AI로 정보 채우기`를 누르면 서버(`POST /youtube/analyze`)가 oEmbed·영상 페이지를 읽고 AI로 **제목·아티스트·기본 키·BPM·태그·가사**를 정리해 빈 칸을 채웁니다. 이미 적은 칸(제목 포함)은 덮어쓰지 않습니다.
- **악보 업로드** 창에서 악보를 캡처해 `Ctrl+V` 로 붙여넣으면 바로 Storage 에 올라가 그 곡 악보가 됩니다(곡 보관함은 저장할 때 업로드).
- 공유 화면에서는 `youtube_url` 이 있는 곡에 `▶ 참고 영상` 버튼이 붙어 팀원이 연습할 때 바로 열 수 있습니다(인쇄에서는 숨김).
- 영상 검색은 서버에서만 합니다. `CONTI_YOUTUBE_API_KEY` 가 있으면 YouTube Data API v3, 없으면 유튜브 검색 페이지에서 첫 영상을 읽습니다(3초 제한, 실패하면 검색 주소로 폴백). 같은 검색어는 30분 기억합니다.

모든 표는 RLS로 **내 것만** 읽고 씁니다(`owner = (select bmr.uid())`, 콘티 안의 곡은 콘티 소유자 확인).

### 악보와 공유

- 악보 파일은 비공개 버킷 `conti` 의 내 폴더(`${user.id}/songs/…`)에 올립니다.
- 공유 링크를 켜면 인도자 브라우저가 악보마다 **장기 서명 주소**(90일 → 30일 → 7일 순으로 시도)를 만들어 `conti_items.sheet_share_url` 에 저장합니다. 공유 뷰는 그 주소만 씁니다(서버 함수는 서명 권한이 없음).
- 링크가 만료되면 편집기의 **악보 링크 갱신**을 누르거나 공유를 껐다 켜면 됩니다. 공유를 끄면 `is_shared=false` 가 되어 함수가 404를 돌려주고, 이미 받은 악보 주소만 만료 때까지 열립니다(민감한 문서는 올리지 마세요).

## 서버 함수 `conti-fn`

| 경로 | 설명 |
|---|---|
| `GET /health` | DB·AI·메일 준비 상태 + 표 3개 준비 여부(`tables`) + 유튜브 API 키 유무(`youtube_api_key`) |
| `GET /shared/:token` | 공유 콘티 공개 읽기 (곡 목록 + 송폼 + 유효한 악보 주소 + `youtube_url` + `team` 팀원 목록) |
| `POST /ai/draft` | 로그인 필요. 예배 주제·분위기·시간·곡 수 + 내 보관함으로 선곡 초안(JSON, 곡마다 `song_form`·`youtube_url`·`youtube_title`·`youtube_search_url` 포함) → 화면에서 골라 한 번에 반영 |
| `POST /youtube/search` | 로그인 필요. `{title, artist, key}` 로 유튜브 영상 최대 5건(`videoId`·`url`·`title`·`channel`) + `search_url` 반환 (실패해도 `items: []` + 검색 주소) |
| `POST /youtube/analyze` | 로그인 필요. `{url}` 유튜브 주소 → oEmbed·영상 페이지를 읽고 AI(hub-ai)로 `title`·`artist`·`default_key`·`bpm`·`tags`·`lyrics` 를 정리해 반환 (모르는 값은 빈 칸, 지어내지 않음) |

- AI는 허브 `hub-ai` 를 씁니다. 모델은 `gemini:gemini-3.8-flash`, 허브가 모르면 `gemini:gemini-3.5-flash` 로 한 번 더 시도합니다. 키는 함수 비밀값 `CONTI_AI_TOKEN` 에만 있습니다.
- `lib/hub.ts` 는 `opts.tokenName` 을 존중하도록 고쳤습니다(`secret(opts.tokenName ?? 'MAIL_TOKEN')`). 이 수정이 없으면 `CONTI_AI_TOKEN` 이 아니라 `MAIL_TOKEN` 을 찾아 AI 호출이 실패합니다.
- 유튜브 검색은 `lib/youtube.ts` 가 맡습니다. `CONTI_YOUTUBE_API_KEY` 가 없으면 Data API 없이 검색 페이지(HTML)의 `ytInitialData` 를 읽어 영상을 뽑습니다. 유튜브가 막거나 느리면 빈 목록 + `search_url` 로 답해 초안이 막히지 않습니다.

## PWA

- `public/manifest.webmanifest`, `public/sw.js`(범위 `/conti/`), `src/pwa.js`.
- 홈 화면 설치, 앱 껍데기 캐시(오프라인에서 열림), 현장 모드에서 `navigator.wakeLock` 으로 화면 꺼짐 방지.

## 개발

```bash
npm install
cp .env.example .env.local     # 공개 키만. DB 비밀번호는 허브에서 받아 DATABASE_URL 에
npm run dev                    # http://localhost:5173/conti/
npm run build                  # dist/
node scripts/bmr-check.mjs     # 공용 주소 점검 (경고 0건)
cd supabase/functions && deno check */index.ts
```

- `main` 에 push 하면 GitHub Actions 가 **DB 마이그레이션(`supabase/migrations/`) → 빌드 → GitHub Pages 배포**, **서버 함수 검사·배포**, **공용 주소 점검**을 실행합니다.
- `vite.config.js` 의 `base: '/conti/'` 와 CSP(`style-src 'self'`)는 그대로 둡니다. 인라인 style 대신 CSS 클래스를 씁니다.
- 브라우저 저장소는 `conti:` 접두어(`src/store.js`), 로그아웃은 `signOut({ scope: 'local' })`.

## 검증 기록

- **v7 (팀 프리셋 저장·불러오기)** — 로컬 빌드 + 모의 세션 E2E **227항목 통과**:
  - `💾 팀 프리셋 저장`: 이름 없이는 저장 꺼짐, 4명 미리보기, DB(`conti.team_presets`)에 `[{role,name}]` 순서 그대로 저장, 팀 카드에 `프리셋 N개` 표시
  - 같은 이름으로 저장하면 새로 만들지 않고 덮어쓰기(확인 창), 저장 창의 `덮어쓰기` 버튼으로 다른 프리셋도 덮어쓰기
  - `📂 팀 프리셋 불러오기`: 목록에 이름·팀원 수·`인도: 조은길 · Key1: 심하영 …` 요약, `불러오기` 한 번으로 4명 채우고 콘티에 자동 저장, 인도자 칸도 함께, 이름 수정(인라인 입력)과 삭제(콘티 팀원은 그대로), 빈 목록 안내
  - 자주 쓰는 이름 칩: 지난 콘티 인도 이름이 칩으로, 누르면 이름 입력 + 인도자 칸 연동, 이미 적힌 이름은 빠짐, 저장한 프리셋의 이름도 칩에 반영
  - 데스크톱·모바일 가로 넘침 0, 콘솔·페이지 오류 0
  - 캡처: `browser/conti-v7-preset-save.png`, `conti-v7-preset-load.png`, `conti-v7-preset-empty.png`, `conti-v7-team-card.png`, `conti-v7-team-mobile.png`
- **실서버(배포본) v7** — `https://apps.bmrschool.net/conti/#/conti/1` 에서 확인:
  - Actions: DB 반영 `20261207153000_conti_team_presets.sql … 1개 적용했습니다`, `GitHub Pages 배포`·`공용 주소 점검` success (서버 함수는 바뀐 것이 없어 실행 없음)
  - 실제 로그인 상태(조은길, `conti/1`): 팀원 카드에 `💾 팀 프리셋 저장`·`📂 팀 프리셋 불러오기`(`9명 적힘 · 프리셋 1개`), 저장 창에 지금 팀 9명(인도 조은길 … 싱어(여) 박은주, 김지현) 칩 미리보기
  - **실제 DB 쓰기·읽기 확인**: 그 9명을 `주일 예배 기본팀`으로 저장 → `‘주일 예배 기본팀’ 프리셋을 저장했습니다` · 불러오기 목록에 `9명 · 2026-12-07`과 역할: 이름 요약이 나오고 `불러오기`는 `이미 ‘주일 예배 기본팀’ 팀입니다`로 응답 — RLS·grant·고유 이름 인덱스가 실서버에서 동작. 콘티 1의 팀원 9명과 곡·악보는 그대로(프리셋만 추가, 언제든 목록에서 지울 수 있음)
  - 배포 번들 + 모의 세션(실제 CSP)으로 데스크톱·모바일(390) **45항목 통과**: 9명 저장(POST)·불러오기(PATCH)·이름 바꾸기(PATCH), 가로 넘침 0, 콘솔 오류 0 — 모의 쪽은 실제 DB에 쓰지 않음(모의 REST)
  - 캡처: `browser/conti-v7-live-team-desktop-*.png`, `conti-v7-live-preset-empty-desktop-*.png`, `conti-v7-live-preset-save-desktop-*.png`, `conti-v7-live-team-mobile.png`, `conti-v7-live-load-desktop.png`, `conti-v7-live-load-mobile.png`, `conti-v7-live-save-desktop.png`, `conti-v7-live-save-mobile.png`
- **v6 (팀원 배정 · 카톡 안내문 복사)** — 로컬 빌드 + 모의 세션 E2E **193항목 통과**:
  - 편집기 `팀원 배정` 카드: 인도자 칸의 이름이 `인도` 줄로 기본 입력, 나머지 역할 프리셋 8개(`Key1`·`Key2`·`드럼`·`어쿠스틱`·`일렉`·`베이스`·`싱어(남)`·`싱어(여)`), 역할 추가·삭제·이름 수정, 자동 저장(`conti.contis.team_roles`), 인도자 칸 ↔ 인도 줄 양방향 연동
  - `직전 콘티에서 불러오기`(팀원이 적힌 가장 최근 콘티), `지난 안내문 붙여넣기`(`역할: 이름` 줄만 읽고 곡 줄·URL 무시), `비우기`
  - `📋 안내문 복사`: 첫 줄 `2026년 12월 20일 12월 셋째 주 채플`(제목에 날짜가 있으면 겹쳐 쓰지 않음), 곡마다 `Key 곡명 : 송폼` + 바로 아래 유튜브 주소, 빈 줄 뒤 `역할: 이름` 팀원 줄, 끝에 빈 줄 없음, 미리보기 글을 고치면 고친 그대로 클립보드 복사
  - `공유 링크 포함` 토글: 공유를 켰을 때만 사용 가능, 맨 아래 공유 링크, 선택은 기억(`conti:announce-share`)
  - 복제한 콘티에 팀원 배정도 함께 복사, 공유 뷰 `#/share/<token>`에 팀원 카드(인쇄에서는 숨김)
  - 데스크톱·모바일 가로 넘침 0, 콘솔·페이지 오류 0
  - 캡처: `browser/conti-v6-team-card.png`, `conti-v6-team-mobile.png`, `conti-v6-announce-desktop.png`, `conti-v6-announce-mobile.png`, `conti-v6-announce-share.png`, `conti-v6-editor-desktop.png`
- **실서버(배포본) v6** — `https://apps.bmrschool.net/conti/#/conti/1` 에서 확인:
  - Actions: DB 반영 `20261207120000_conti_team_roles.sql … 1개 적용했습니다`, `GitHub Pages 배포`·`공용 주소 점검` success, `conti-fn` v8→v9 배포(`/health` 200)
  - 실제 로그인 상태: 머리글과 팀원 카드에 `📋 안내문 복사`, 팀원 카드에 인도자 `조은길`이 `인도` 줄로 기본 표시
  - `📋 안내문 복사` → `별무리 교회 주일 예배 26.12.13.` + 3곡 `A 주 안에서 이기네 : …` + 유튜브 3개 + 빈 줄 + `인도: 조은길` (제목에 `26.12.13.` 날짜가 있어 날짜를 겹쳐 쓰지 않음), 복사 성공 토스트
  - 배포 번들(`index-CGRuv3s7.js`·`index-YIo-suqM.css`) + 모의 세션(실제 CSP)으로 데스크톱·모바일(390) **29항목 통과**: 팀원 Key1 추가·자동 저장 PATCH, 안내문 동일 형식, 클립보드 내용, 가로 넘침 0, 콘솔 오류 0 — 실서버 DB에는 쓰지 않음(모의 REST)
  - 캡처: `browser/conti-v6-live-announce-desktop-*.png`, `conti-v6-live-announce-mobile.png`, `conti-v6-live-team-desktop.png`, `conti-v6-live-team-mobile.png`

- **v4 (악보·송폼 연동 + 인쇄 레이아웃)** — 로컬 빌드 + 모의 세션 E2E **160항목 통과**:
  - 곡 보관함 `기본 송폼` 입력·빠른 버튼·곡 카드 표시, 콘티에 담을 때 송폼 자동 입력, 곡 카드 `보관함에 송폼 저장` → 보관함 반영
  - 콘티 `악보` 창의 `곡 보관함 기본 악보에도 함께 저장` 기본 켜짐 → 보관함·다른 콘티 연동 악보까지 교체, 끄면 `sheet_sync=false`(이 콘티만) → `보관함 악보 쓰기` 로 복귀
  - 보관함에서 악보 교체 → 연동된 콘티 항목 악보 동기화
  - 인쇄: 4페이지 모두 상단 표 폭 동일, 페이지 높이 280mm·넘침 0, 악보가 본문 영역을 최대 크기로 채움, `page.pdf()` A4 **4장**
  - 데스크톱·모바일 가로 넘침 0, 콘솔·페이지 오류 0
- 캡처: `browser/conti-v4-print-desktop.png`, `conti-v4-print.pdf`, `conti-v4-sheet-modal.png`, `conti-v4-library-modal.png`
- **실서버(배포본) v4** — `https://apps.bmrschool.net/conti/#/conti/1` 에서 확인:
  - Actions DB 반영 `20261207080000_conti_song_form_sheet_link.sql … 1개 적용했습니다`
  - 2번 곡 악보를 **bibletoppt 338장 고화질 JPG(1435×2100, 300dpi, G코드)** 로 교체하고 ‘보관함에도 함께 저장’ 켜서 업로드 → 보관함에도 반영, 3번 곡 악보(`draw-me-close-g`)도 보관함에 반영
  - 1·2·3번 곡 송폼을 곡 카드의 `보관함에 송폼 저장` 으로 보관함에 저장, 보관함 카드에 ‘송폼’ 줄 표시, 세 곡 모두 `악보 · 이미지 · 보관함 연동`
  - `#/conti/1/print` 인쇄: Chrome `window.print()` PDF **3장(A4 595×842pt)**, 페이지마다 상단 표 전체 폭 동일, 2번 곡 악보 원본 1435×2100 이 페이지 본문 높이를 꽉 채워 렌더(– 캡처: `browser/conti-v4-live-print-p1~p3.png`, `conti-v4-live-print-*.png`, `downloads/별무리 교회 주일 예배 · 인쇄.pdf`)
  - `conti-fn /health` 200 · `tables: true` (서버 함수는 바뀐 것이 없어 함수 워크플로는 실행되지 않음 — Pages 배포·공용 주소 점검은 success)

- **v5 (주제·본문 여러 줄 입력칸)** — 로컬 빌드 + 모의 세션 E2E **182항목 통과**:
  - 편집기 `주제·본문`이 `<textarea rows=4>`(폭 전체, 글자 수 500)로 바뀌어 160자 본문이 잘리지 않고 5~6줄로 보임, 쓴 만큼 높아지고 `resize: vertical`로 손으로도 늘림
  - 긴 본문 입력·엔터 줄바꿈·자동 저장(DB 반영)·새로고침 유지, AI 선곡 초안의 `예배 주제·본문`도 `<textarea rows=3>`(600자)로 확대, AI 초안 요청에 긴 본문이 그대로 전달
  - 모바일(390) 편집기에서 주제·본문이 카드 폭 전체·3줄 이상, 가로 넘침 0, 콘솔·페이지 오류 0
  - 캡처: `browser/conti-theme-editor-head-desktop.png`, `conti-theme-editor-head-mobile.png`, `conti-theme-ai-panel-desktop.png`, `conti-theme-ai-panel-mobile.png`
- **실서버(배포본) v5** — `https://apps.bmrschool.net/conti/#/conti/1` 에서 확인:
  - Actions(`GitHub Pages 배포`·`공용 주소 점검`) success, 배포 번들 `index-FEOzlFMn.js`·`index-C9Pct25P.css` 에 `theme-inp`·`ai-theme-inp`·`.field-wide` 포함
  - 실제 로그인 상태의 `conti/1`: 주제·본문이 4줄 textarea(118px)로 160자 본문을 안쪽 스크롤 없이 표시, 한 글자 입력 → `저장됨 09:40` → 되돌리기 → 새로고침해도 160자 그대로 유지
  - 실서버 배포 번들 + 모의 세션(실제 CSP)으로 데스크톱·모바일(390) 22항목 통과, 모바일에서 160자 본문이 6줄로 전부 보이고 가로 넘침·콘솔 오류 0
  - 캡처: `browser/conti-theme-real-live-head-desktop-*.png`, `conti-theme-live-mobile-editor-head.png`, `conti-theme-live-mobile-ai-card.png`

- **v1** — 로컬 빌드 + 모의 세션 E2E 41항목: 콘티 생성·곡 담기·순서·Key 이조·자동 저장·AI 초안 반영·공유 링크·곡 추가(악보 업로드)·공유 뷰·인쇄표·현장 모드·모바일 넘침 0.
- **v2 (송폼·콘티표·1곡 1페이지)** — 로컬 빌드 + 모의 세션 E2E **76항목 통과**:
  - 송폼 칩 14개 조립(`*2`·`(BREAK)` 붙임, `← 지우기`가 붙은 조각만 떼기, 직접 입력 정규화), 곡 카드 요약과 편집기 콘티표 실시간 반영, 송폼 자동 저장
  - AI 초안의 `song_form` 표시·반영
  - 인쇄: 1곡 1페이지(4곡 = 4장), 페이지마다 점선 콘티표 + 현재 곡 강조, 이미지 악보 `contain`, PDF 악보 안내 카드, 악보 없는 곡의 제목·Key·송폼 배치, 인쇄 미디어에서 머리글·버튼 숨김
  - `page.pdf()`로 만든 A4 PDF 4장 확인(빈 페이지 없음)
  - 공유: 맨 위 콘티표 2줄·줄 누르면 해당 곡으로 이동·곡별 송폼·인쇄 시 페이지마다 콘티표
  - 현장 모드 송폼 큰 글씨, 데스크톱·모바일(390) 가로 넘침 0, 콘솔·페이지 오류 0
- **실서버(배포본)** — `https://apps.bmrschool.net/conti/` 에서 **36항목 통과**: 로그인 전 화면 데스크톱·모바일 콘솔 오류 0·넘침 0, 배포된 JS/CSS 에 새 코드 포함, 실제 CSP 그대로인 배포 번들로 편집기·인쇄·공유·현장 모드 렌더 확인, 없는 공유 링크 안내.
- 캡처: `browser/conti-v2-editor-desktop.png`, `conti-v2-print-desktop.png`, `conti-v2-share-mobile.png`, `conti-v2-stage-mobile.png` (+ `conti-v2-print.pdf`, `conti-v2-live-*.png`).
- **v3 (유튜브·악보 찾기·AI 자동 채우기)** — 로컬 빌드 + 모의 세션 E2E **129항목 통과**:
  - AI 초안 카드의 ▶ 유튜브(찾은 영상 제목/링크, 못 찾으면 검색)·🎼 악보 찾기(구글 이미지 `곡명 Key 악보`)·새 탭·noopener
  - 반영 시 `conti_items.youtube_url` 저장·새로고침 유지, 보관함 곡의 영상이 함께 담김
  - 곡 카드 `🔍 유튜브 찾기` 결과 5건·선택·자동 저장, 악보 찾기 주소
  - 악보 업로드 창에 캡처 이미지 **Ctrl+V → Storage 업로드·그 곡 악보로 적용**
  - 곡 보관함 곡 등록/수정: 유튜브 링크·✨ AI로 정보 채우기로 제목·아티스트·키·BPM·태그·가사 자동 입력, 이미 적은 제목은 유지·빈 칸만 채움, 악보 붙여넣기 미리보기·저장
  - 공유 화면 ▶ 참고 영상(주소·noopener, 영상 없는 곡은 버튼 없음, 인쇄에서 숨김, iframe·유튜브 썸네일 없음)
  - 데스크톱·모바일 가로 넘침 0, 콘솔·페이지 오류 0
- **실서버(배포본)** — `https://apps.bmrschool.net/conti/` 에서 **38항목 통과**: 실제 CSP·배포 번들로 로그인 전 화면(데스크톱·모바일) 오류 0·넘침 0, 배포 JS/CSS 에 새 기능 코드, 모의 응답으로 AI 카드 버튼·곡 카드 참고 영상·보관함 AI 채우기·공유 ▶ 참고 영상이 그대로 그려짐, 없는 공유 링크 안내.
- **DB·함수 배포** — `20261206235500_conti_youtube_url.sql` 자동 반영(Actions 로그 `1개 적용했습니다`), `conti-fn` v7→v8 배포(`/health` 200, `tables: true`). `GET /health` 에 `youtube_api_key: false` — 현재는 Data API 키 없이 검색 페이지에서 영상을 읽는 경로입니다.
- 캡처: `browser/conti-v3-ai-desktop.png`, `conti-v3-ai-mobile.png`, `conti-v3-item-desktop.png`, `conti-v3-yt-picker.png`, `conti-v3-sheet-modal.png`, `conti-v3-library-modal.png`, `conti-v3-ai-fill.png`, `conti-v3-share-desktop.png` (+ `conti-v3-live-*.png`).

