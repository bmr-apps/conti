import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './style.css';
import { applyAppInfo } from './app-info.js';
import { loginWithGoogle, logout, onUserChange } from './auth.js';
import { S, resetData } from './state.js';
import { esc, ICON, toast } from './ui.js';
import { installPwa } from './pwa.js';
import { listContis, listSongs, contiItemCounts } from './api.js';
import * as listView from './views/list.js';
import * as libraryView from './views/library.js';
import * as editorView from './views/editor.js';
import * as stageView from './views/stage.js';
import * as printView from './views/print.js';
import * as shareView from './views/share.js';

installPwa();
applyAppInfo(' · 별무리학교');

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const account = document.getElementById('account');

// ------------------------------------------------------------------ 첫 화면 (로그인 전)
function renderLogin() {
  document.title = '찬양 콘티 · 별무리학교';
  nav.hidden = true;
  account.innerHTML = '';
  app.innerHTML = `
    <div class="wrap">
      <section class="login-hero">
        <div class="login-copy">
          <span class="eyebrow">별무리학교 예배 · WORSHIP SETLIST</span>
          <h2>찬양 콘티,<br>한 장으로 정리</h2>
          <p class="lead">곡 보관함에서 골라 순서를 짜고, Key·BPM·전환 멘트까지 적어 팀에 링크 하나로 보냅니다.</p>
          <p>예배 중에는 현장 모드로 악보를 크게 띄워 두고, 끝나면 A4 한 장으로 인쇄합니다.</p>
          <div class="row">
            <button type="button" class="btn dark" id="login-btn">${ICON.note} 구글로 시작하기</button>
          </div>
          <p class="small">공유 링크로 받은 콘티는 로그인 없이 볼 수 있습니다.</p>
        </div>
        <div class="login-art" aria-hidden="true">
          <i class="a">${ICON.note}</i><i class="b">${ICON.list}</i><i class="c">${ICON.book}</i>
          <i class="d">${ICON.play}</i><i class="e">${ICON.print}</i><i class="f">${ICON.note}</i>
        </div>
      </section>
      <div class="login-feats">
        <div class="feat"><b>${ICON.book} 곡 보관함</b><span>제목·Key·BPM·태그·가사와 악보(PNG·JPG·PDF)를 한곳에 모읍니다.</span></div>
        <div class="feat"><b>${ICON.spark} 이조 도우미 + AI 초안</b><span>반음 단위로 Key를 옮기고, 예배 주제로 선곡 초안을 받아 한 클릭으로 반영합니다.</span></div>
        <div class="feat"><b>${ICON.play} 현장 모드</b><span>큰 글씨 악보·다음 곡·전환 멘트를 보며 넘기고, 화면이 꺼지지 않습니다.</span></div>
      </div>
    </div>`;
  document.getElementById('login-btn')?.addEventListener('click', async () => {
    const { error } = await loginWithGoogle();
    if (error) toast(`로그인에 실패했습니다: ${error.message}`, 'err');
  });
}

// ------------------------------------------------------------------ 머리글
function renderAccount() {
  if (!S.user) {
    account.innerHTML = '';
    return;
  }
  const label = S.user.email || '로그인됨';
  account.innerHTML = `
    <span class="who" title="${esc(label)}">${esc(label)}</span>
    <button type="button" class="btn sm" id="logout-btn">로그아웃</button>`;
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await logout();
    resetData();
    toast('로그아웃했습니다.');
    location.hash = '';
  });
}

function setNav(active) {
  if (!S.user) { nav.hidden = true; return; }
  nav.hidden = false;
  nav.querySelectorAll('a').forEach((a) => {
    if (a.dataset.nav === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

// ------------------------------------------------------------------ 데이터
let dataLoaded = false;
async function ensureContis(force = false) {
  if (dataLoaded && !force) return;
  const [contis, counts] = await Promise.all([listContis(), contiItemCounts()]);
  S.contis = contis;
  S.counts = counts;
  dataLoaded = true;
}
async function ensureSongs(force = false) {
  if (S.songs.length && !force) return;
  S.songs = await listSongs();
}

// ------------------------------------------------------------------ 경로
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  return raw.split('/').filter(Boolean);
}

let renderSeq = 0;
async function route() {
  const seq = ++renderSeq;
  const parts = parseHash();
  document.body.classList.toggle('is-stage', parts[0] === 'conti' && parts[2] === 'stage');
  if (S.stageCleanup) { S.stageCleanup(); S.stageCleanup = null; }
  renderAccount();

  // 공유 링크는 로그인 없이
  if (parts[0] === 'share') {
    nav.hidden = true;
    document.title = '공유된 콘티 · 별무리학교';
    try { await shareView.render(app, parts[1], seq, () => seq === renderSeq); } catch (e) {
      app.innerHTML = `<div class="wrap"><div class="card empty"><b>공유 콘티를 열 수 없습니다</b><p>${esc(e.message)}</p><a class="btn" href="#/">찬양 콘티로</a></div></div>`;
    }
    return;
  }

  if (!S.user) {
    renderLogin();
    return;
  }

  try {
    if (!parts.length || parts[0] === '') {
      setNav('list');
      document.title = '콘티 목록 · 별무리학교 찬양 콘티';
      await ensureContis(true);
      await listView.render(app);
    } else if (parts[0] === 'library') {
      setNav('library');
      document.title = '곡 보관함 · 별무리학교 찬양 콘티';
      await ensureSongs(true);
      await libraryView.render(app);
    } else if (parts[0] === 'conti' && parts[1] && parts[2] === 'stage') {
      setNav('list');
      await stageView.render(app, parts[1], seq, () => seq === renderSeq);
    } else if (parts[0] === 'conti' && parts[1] && parts[2] === 'print') {
      setNav('list');
      document.title = '인쇄 · 별무리학교 찬양 콘티';
      await printView.render(app, parts[1]);
    } else if (parts[0] === 'conti' && parts[1]) {
      setNav('list');
      document.title = '콘티 편집 · 별무리학교 찬양 콘티';
      await editorView.render(app, parts[1], seq, () => seq === renderSeq);
    } else {
      location.hash = '#/';
    }
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="wrap"><div class="card empty"><b>화면을 열지 못했습니다</b><p>${esc(e.message || '잠시 뒤 다시 시도해 주세요.')}</p><button type="button" class="btn" id="retry">다시 시도</button></div></div>`;
    document.getElementById('retry')?.addEventListener('click', () => route());
  }
  app.focus?.({ preventScroll: true });
}

window.addEventListener('hashchange', route);
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.message) toast(e.reason.message, 'err');
});

// 첫 로그인 상태를 받은 뒤에 첫 화면을 그린다
let first = true;
onUserChange((user) => {
  S.user = user ?? null;
  if (!user) resetData();
  if (first) {
    first = false;
    route();
  } else {
    dataLoaded = false;
    route();
  }
});
