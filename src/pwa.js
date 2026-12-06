// PWA — 홈 화면에 설치, 앱 껍데기 캐시, 현장 모드 화면 꺼짐 방지(Wake Lock)
export function installPwa() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: '/conti/' }).catch(() => {});
    });
  }
  // 설치 안내 배너 (크롬 계열에서만 뜬다)
  let deferred = null;
  const banner = document.getElementById('install-banner');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    banner?.removeAttribute('hidden');
  });
  banner?.addEventListener('click', async () => {
    banner.setAttribute('hidden', '');
    if (!deferred) return;
    deferred.prompt();
    deferred = null;
  });
}

// 현장 모드: 화면이 꺼지지 않게 (지원하지 않는 브라우저는 조용히 넘어감)
let lock = null;
export async function keepAwake() {
  try {
    if ('wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
      document.addEventListener('visibilitychange', reacquire);
    }
  } catch { /* 배터리 부족 등 — 그냥 둔다 */ }
}
async function reacquire() {
  if (document.visibilityState === 'visible' && !lock) await keepAwake();
}
export function releaseAwake() {
  try { lock?.release?.(); } catch { /* noop */ }
  lock = null;
  document.removeEventListener('visibilitychange', reacquire);
}
export function isAwake() {
  return Boolean(lock);
}
