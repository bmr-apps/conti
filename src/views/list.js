// 콘티 목록 — 날짜·예배 종류로 찾고, 새 콘티를 만들거나 이전 콘티를 복제한다
import { S } from '../state.js';
import { esc, fmtDate, ICON, openModal, closeModal, toast, todayInput, WORSHIP_TYPES } from '../ui.js';
import { createConti, duplicateConti, listContis, contiItemCounts } from '../api.js';

let query = '';
let typeFilter = '전체';

const typeClass = (t) => (t === '채플' ? 'cyan' : t === '주일예배' ? 'yellow' : t === '수요예배' ? 'green' : t === '수련회' ? 'purple' : t === '기도회' ? 'coral' : '');

export async function render(app) {
  app.innerHTML = `
    <div class="wrap">
      <div class="page-head">
        <div>
          <h2 class="page-title">콘티</h2>
          <p class="page-sub">예배별 찬양 순서를 만들고, 팀에 링크로 보냅니다.</p>
        </div>
        <div class="row">
          <a class="btn" href="#/library">${ICON.book} 곡 보관함</a>
          <button type="button" class="btn primary" id="new-conti">${ICON.plus} 새 콘티</button>
        </div>
      </div>
      <div class="toolbar">
        <div class="search"><input class="inp" id="q" type="search" placeholder="제목·주제·인도자로 찾기" value="${esc(query)}" aria-label="콘티 검색"></div>
        <div class="chips" id="type-chips" role="group" aria-label="예배 종류">
          ${['전체', ...WORSHIP_TYPES].map((t) => `<button type="button" data-type="${esc(t)}" aria-pressed="${t === typeFilter}">${esc(t)}</button>`).join('')}
        </div>
      </div>
      <div class="conti-grid" id="grid"></div>
    </div>`;

  const grid = document.getElementById('grid');
  const paint = () => {
    const q = query.trim().toLowerCase();
    const rows = S.contis
      .filter((c) => typeFilter === '전체' || c.worship_type === typeFilter)
      .filter((c) => !q || [c.title, c.theme, c.leader, c.notes].some((v) => String(v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => String(b.service_date ?? '').localeCompare(String(a.service_date ?? '')) || String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
    if (!rows.length) {
      grid.innerHTML = `
        <div class="card empty">
          <b>${S.contis.length ? '조건에 맞는 콘티가 없습니다' : '아직 콘티가 없습니다'}</b>
          <p>${S.contis.length ? '검색어나 예배 종류를 바꿔 보세요.' : '새 콘티를 만들고 곡 보관함에서 곡을 골라 담아 보세요. 작년 콘티가 있다면 복제해서 이번 주 순서만 고치면 됩니다.'}</p>
          <div class="row">
            <button type="button" class="btn primary" data-new>${ICON.plus} 새 콘티</button>
            <a class="btn" href="#/library">${ICON.book} 곡 보관함 열기</a>
          </div>
        </div>`;
      grid.querySelector('[data-new]')?.addEventListener('click', openNew);
      return;
    }
    const today = todayInput();
    grid.innerHTML = rows.map((c) => {
      const count = S.counts.get(c.id) ?? 0;
      const d = c.service_date ? fmtDate(c.service_date) : '날짜 없음';
      const [head, tail] = d.split(' (');
      return `
        <article class="card conti-card">
          <div class="date-box">
            <b>${esc(head)}</b>
            <span>${c.service_date === today ? '오늘' : esc(tail ? tail.replace(')', '') : '')}</span>
          </div>
          <div class="body">
            <div class="row tight">
              <span class="chip ${typeClass(c.worship_type)}">${esc(c.worship_type)}</span>
              ${c.is_shared && c.share_token ? '<span class="chip green">공유 중</span>' : ''}
              <span class="small muted">${count}곡</span>
            </div>
            <a class="title" href="#/conti/${c.id}">${esc(c.title)}</a>
            <div class="meta">
              ${c.leader ? `<span>인도 ${esc(c.leader)}</span>` : ''}
              ${c.theme ? `<span>· ${esc(c.theme)}</span>` : ''}
            </div>
            <div class="acts">
              <a class="btn sm" href="#/conti/${c.id}">열기</a>
              <button type="button" class="btn sm" data-dup="${c.id}">${ICON.copy} 복제</button>
              ${c.is_shared && c.share_token ? `<a class="btn sm" href="#/share/${esc(c.share_token)}" target="_blank" rel="noopener">공유본 보기</a>` : ''}
            </div>
          </div>
        </article>`;
    }).join('');
  };

  paint();

  document.getElementById('q').addEventListener('input', (e) => { query = e.target.value; paint(); });
  document.getElementById('type-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-type]');
    if (!b) return;
    typeFilter = b.dataset.type;
    document.querySelectorAll('#type-chips button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.type === typeFilter)));
    paint();
  });
  document.getElementById('new-conti').addEventListener('click', openNew);
  grid.addEventListener('click', async (e) => {
    const dup = e.target.closest('[data-dup]');
    if (!dup) return;
    dup.disabled = true;
    try {
      const copy = await duplicateConti(Number(dup.dataset.dup));
      toast('이전 콘티를 복제했습니다. 날짜와 순서를 고쳐 주세요.');
      location.hash = `#/conti/${copy.id}`;
    } catch (err) {
      dup.disabled = false;
      toast(`복제하지 못했습니다: ${err.message}`, 'err');
    }
  });
}

function openNew() {
  openModal('새 콘티', `
    <div class="field"><label for="nc-title">콘티 이름</label>
      <input class="inp" id="nc-title" maxlength="120" placeholder="예: 12월 둘째 주 학생 채플"></div>
    <div class="field"><label for="nc-date">예배 날짜</label>
      <input class="inp" id="nc-date" type="date" value="${todayInput()}"></div>
    <div class="field"><label for="nc-type">예배 종류</label>
      <select class="inp" id="nc-type">${WORSHIP_TYPES.map((t) => `<option value="${esc(t)}"${t === '채플' ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="field"><label for="nc-leader">인도자 (선택)</label>
      <input class="inp" id="nc-leader" maxlength="40" placeholder="예: 조은길"></div>
    <div class="field"><label for="nc-theme">주제·본문 말씀 (선택)</label>
      <input class="inp" id="nc-theme" maxlength="160" placeholder="예: 새학기, 감사와 도전 / 신 8:1-10"></div>
  `, {
    footer: `<button type="button" class="btn" data-modal-close>취소</button><button type="button" class="btn primary" id="nc-save">${ICON.plus} 콘티 만들기</button>`,
    onMount(root) {
      const save = root.querySelector('#nc-save');
      const go = async () => {
        const title = root.querySelector('#nc-title').value.trim();
        if (title.length < 2) { root.querySelector('#nc-title').focus(); toast('콘티 이름을 적어 주세요.', 'err'); return; }
        save.disabled = true;
        try {
          const row = await createConti({
            title,
            service_date: root.querySelector('#nc-date').value || null,
            worship_type: root.querySelector('#nc-type').value,
            leader: root.querySelector('#nc-leader').value.trim() || null,
            theme: root.querySelector('#nc-theme').value.trim() || null,
          });
          closeModal();
          S.contis = await listContis();
          S.counts = await contiItemCounts();
          location.hash = `#/conti/${row.id}`;
        } catch (err) {
          save.disabled = false;
          toast(`콘티를 만들지 못했습니다: ${err.message}`, 'err');
        }
      };
      save.addEventListener('click', go);
      root.querySelector('#nc-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    },
  });
}
