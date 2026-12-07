// 콘티 편집기 — 곡 담기·순서·Key 이조·전환 멘트·AI 초안·공유
import { S } from '../state.js';
import { esc, ICON, openModal, closeModal, toast, copyText, fmtTime, dateInputValue, WORSHIP_TYPES } from '../ui.js';
import {
  TEAM_PRESETS, normalizeTeam, filledTeam, teamLine, buildAnnouncement, parseTeamText,
  collectTeamNames, namesForRole, presetName,
} from '../team.js';
import { local } from '../store.js';
import { KEYS, chordSet, keyChangeLabel, stepKey } from '../keys.js';
import { FORM_CHIPS, addToken, removeLast, normalizeForm, formLineHtml, formTableHtml } from '../songform.js';
import {
  safeHttpUrl, normalizeYoutubeUrl, mountSheetPaste, openYoutubePicker, youtubeButtonHtml, sheetButtonHtml,
} from '../youtube.js';
import {
  getConti, getItems, updateConti, deleteConti, duplicateConti, addItem, updateItem, deleteItem, saveOrder,
  createSong, updateSong, listSongs, listContis, sheetUrl, uploadSheet, shareSheetUrl, newShareToken, shareUrl, aiDraft, youtubeAnalyze,
  syncSongSheetToItems,
  listTeamPresets, createTeamPreset, updateTeamPreset, deleteTeamPreset,
} from '../api.js';

const E = { conti: null, items: [], songs: [], seq: 0, folds: new Set() };

export async function render(app, rawId, seq, alive) {
  const id = Number(rawId);
  if (!Number.isFinite(id)) { location.hash = '#/'; return; }
  E.seq = seq;
  const [conti, items] = await Promise.all([getConti(id), getItems(id)]);
  E.conti = conti;
  E.items = items;
  if (!S.songs.length) S.songs = await listSongs();

  app.innerHTML = `
    <div class="wrap">
      <div class="card editor-head">
        <div class="title-row">
          <a class="btn sm" href="#/">${ICON.list} 목록</a>
          <input class="inp title-inp grow" id="c-title" maxlength="120" value="${esc(conti.title)}" aria-label="콘티 이름">
          <span class="save-state" id="save-state">저장됨</span>
        </div>
        <div class="meta-grid">
          <div class="field"><label for="c-date">예배 날짜</label><input class="inp" id="c-date" type="date" value="${dateInputValue(conti.service_date)}"></div>
          <div class="field"><label for="c-type">예배 종류</label>
            <select class="inp" id="c-type">${WORSHIP_TYPES.map((t) => `<option value="${esc(t)}"${t === conti.worship_type ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
          <div class="field"><label for="c-leader">인도자</label><input class="inp" id="c-leader" maxlength="40" value="${esc(conti.leader ?? '')}"></div>
          <div class="field field-wide"><label for="c-theme">주제·본문</label><textarea class="inp theme-inp" id="c-theme" rows="4" maxlength="500" placeholder="예: 시편 23편 · 선한 목자 되신 주">${esc(conti.theme ?? '')}</textarea></div>
        </div>
        <div class="row">
          <button type="button" class="btn primary" id="go-announce">📋 안내문 복사</button>
          <button type="button" class="btn" id="go-print">${ICON.print} 인쇄·PDF</button>
          <button type="button" class="btn dark" id="go-stage">${ICON.play} 현장 모드</button>
          <button type="button" class="btn" id="dup">${ICON.copy} 복제</button>
          <button type="button" class="btn danger" id="del">${ICON.trash} 삭제</button>
        </div>
      </div>

      <div class="card ftab-card">
        <div class="panel-head">
          <h3>${ICON.list} 콘티 요약 표</h3>
          <a class="btn sm" href="#/conti/${id}/print">${ICON.print} 인쇄 모양 보기</a>
        </div>
        <div id="form-table"></div>
        <p class="small muted">이 표가 인쇄·PDF·공유 화면의 맨 위에 그대로 들어갑니다. 곡을 담거나 송폼을 고치면 바로 바뀝니다.</p>
      </div>

      <div class="card team-card" id="team-card">
        <div class="panel-head">
          <h3>${ICON.note} 팀원 배정</h3>
          <button type="button" class="btn sm primary" id="team-copy">📋 안내문 복사</button>
        </div>
        <p class="small muted">역할과 이름을 적으면 안내문 맨 아래에 <b>인도: 조은길</b>처럼 한 줄씩 들어갑니다. 인도 줄은 위 인도자 칸과 함께 바뀌고, 복제하면 팀원도 함께 복사됩니다. 자주 쓰는 팀은 <b>💾 팀 프리셋 저장</b>으로 저장해 두고 다음 콘티에서 불러오세요.</p>
        <div class="team-rows" id="team-rows"></div>
        <datalist id="team-role-list">${TEAM_PRESETS.map((r) => `<option value="${esc(r)}"></option>`).join('')}</datalist>
        <datalist id="team-name-list"></datalist>
        <div class="chips team-presets" id="team-presets" role="group" aria-label="역할 빠른 추가"></div>
        <div class="row tight team-tools">
          <button type="button" class="btn sm" id="team-save-preset">💾 팀 프리셋 저장</button>
          <button type="button" class="btn sm" id="team-load-preset">📂 팀 프리셋 불러오기</button>
          <button type="button" class="btn sm" id="team-add">+ 역할 추가</button>
          <button type="button" class="btn sm" id="team-prev">직전 콘티에서 불러오기</button>
          <button type="button" class="btn sm" id="team-paste">지난 안내문 붙여넣기</button>
          <button type="button" class="btn sm" id="team-clear">비우기</button>
          <span class="small muted" id="team-note" aria-live="polite"></span>
        </div>
      </div>

      <div class="editor-grid">
        <div>
          <div class="row">
            <h3 class="page-title" id="items-title">순서</h3>
            <span class="chip" id="items-count">0곡</span>
          </div>
          <div class="items" id="items"></div>
          <div class="card add-song" id="add-song">
            <div class="panel-head">
              <h3>${ICON.plus} 곡 담기</h3>
              <div class="row tight">
                <input class="inp" id="pick-q" type="search" placeholder="보관함에서 찾기" aria-label="보관함 곡 검색">
                <button type="button" class="btn sm" id="pick-new">새 곡으로 담기</button>
              </div>
            </div>
            <div class="song-pick" id="pick-list"></div>
          </div>
          <div class="card add-song">
            <h3>${ICON.list} 전체 진행 메모</h3>
            <textarea class="inp" id="c-notes" rows="4" maxlength="3000" placeholder="예: 1곡 후 인사, 3곡 전에 기도, 마지막 곡은 다 함께">${esc(conti.notes ?? '')}</textarea>
          </div>
        </div>

        <aside class="side">
          <div class="card" id="share-card"></div>
          <div class="card" id="ai-card"></div>
          <div class="card">
            <details class="fold">
              <summary>${ICON.sun} 이조 도우미 · Ⅰ~ⅵ 코드 <span aria-hidden="true">▾</span></summary>
              <div class="fold-body">
                <p class="small muted">곡마다 − / + 로 반음을 옮기면 원키와 지금 키의 차이를 도수로 보여 줍니다. 아래 코드는 지금 키의 기본 코드입니다.</p>
                <div id="key-help"></div>
              </div>
            </details>
          </div>
        </aside>
      </div>
    </div>`;

  // ---------------------------------------------------------------- 저장
  const stateEl = document.getElementById('save-state');
  const pending = new Map();
  let timer = null;
  const setState = (t) => { if (stateEl) stateEl.textContent = t; };
  const flush = async () => {
    clearTimeout(timer); timer = null;
    if (!pending.size) { setState('저장됨'); return; }
    setState('저장 중…');
    const list = [...pending.entries()];
    pending.clear();
    try {
      for (const [key, job] of list) {
        if (job.kind === 'conti') {
          const row = await updateConti(E.conti.id, job.patch);
          Object.assign(E.conti, row);
        } else {
          const row = await updateItem(job.id, job.patch);
          const it = E.items.find((x) => x.id === job.id);
          if (it) Object.assign(it, row);
        }
        void key;
      }
      setState(`저장됨 ${fmtTime(new Date().toISOString())}`);
    } catch (e) {
      setState('저장 실패');
      toast(`저장하지 못했습니다: ${e.message}`, 'err');
    }
  };
  const queue = (kind, id, patch) => {
    const key = `${kind}:${id}`;
    const prev = pending.get(key) ?? { kind, id, patch: {} };
    prev.patch = { ...prev.patch, ...patch };
    pending.set(key, prev);
    setState('저장 중…');
    clearTimeout(timer);
    timer = setTimeout(flush, 650);
  };
  window.addEventListener('hashchange', () => { if (pending.size) flush(); }, { once: true });

  // ---------------------------------------------------------------- 머리글 저장
  // 여러 줄 입력칸: 쓴 만큼 높아져 본문이 잘리지 않는다(손으로도 늘릴 수 있음 — resize: vertical).
  const autoGrow = (el) => {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + (el.offsetHeight - el.clientHeight)}px`;
  };
  const bindField = (el, key) => {
    el.addEventListener('input', () => {
      const v = el.value;
      if (el.classList.contains('theme-inp')) autoGrow(el);
      queue('conti', E.conti.id, { [key]: v === '' ? null : v });
      // 콘티 제목은 맨 위 요약 표 첫 줄에 바로 반영
      if (key === 'title') { E.conti.title = v; paintFormTable(); }
    });
    el.addEventListener('change', () => flush());
    if (el.classList.contains('theme-inp')) autoGrow(el);
  };
  bindField(document.getElementById('c-title'), 'title');
  bindField(document.getElementById('c-date'), 'service_date');
  bindField(document.getElementById('c-type'), 'worship_type');
  bindField(document.getElementById('c-leader'), 'leader');
  bindField(document.getElementById('c-theme'), 'theme');
  bindField(document.getElementById('c-notes'), 'notes');

  // ---------------------------------------------------------------- 팀원 배정
  const teamRowsEl = document.getElementById('team-rows');
  const teamPresetsEl = document.getElementById('team-presets');
  const teamNoteEl = document.getElementById('team-note');
  const leaderEl = document.getElementById('c-leader');
  let leaderBefore = E.conti.leader ?? '';
  let team = normalizeTeam(E.conti.team_roles);
  // 예전 콘티처럼 팀원이 비어 있으면 인도자 칸의 이름을 '인도' 줄로 보여 준다
  const leaderRow = () => team.findIndex((r) => r.role === '인도');
  if (!team.length && leaderBefore) team.push({ role: '인도', name: leaderBefore });
  else if (leaderRow() >= 0 && !team[leaderRow()].name && leaderBefore) team[leaderRow()].name = leaderBefore;

  // ---------------------------------------------------------------- 팀 프리셋 (DB 에 저장)
  let presets = [];            // 저장해 둔 팀 프리셋 (최근 고친 것 먼저)
  let nameIndex = new Map();   // 역할 → 자주 쓰는 이름 (프리셋 + 지난 콘티)
  const presetById = (id) => presets.find((p) => Number(p.id) === Number(id));
  const teamSummary = (roles) => {
    const rows = filledTeam(roles);
    return rows.length ? rows.map(teamLine).join(' · ') : '이름이 적힌 팀원이 없습니다.';
  };

  const paintTeamPresets = () => {
    const used = new Set(team.map((r) => r.role));
    teamPresetsEl.innerHTML = TEAM_PRESETS
      .filter((r) => !used.has(r))
      .map((r) => `<button type="button" data-team-preset="${esc(r)}">+ ${esc(r)}</button>`).join('');
    const bits = [];
    if (team.length) bits.push(`${filledTeam(team).length}명 적힘`);
    if (presets.length) bits.push(`프리셋 ${presets.length}개`);
    teamNoteEl.textContent = bits.join(' · ');
  };

  const nameListEl = document.getElementById('team-name-list');
  const paintNameList = () => {
    if (!nameListEl) return;
    const all = [...new Set([...nameIndex.values()].flat())].sort((a, b) => a.localeCompare(b, 'ko'));
    nameListEl.innerHTML = all.map((n) => `<option value="${esc(n)}"></option>`).join('');
  };
  /** 역할 칸 아래에 띄우는 ‘자주 쓰는 이름’ — 지금 팀에 적힌 이름은 뺀다 */
  const suggestionsFor = (i) => namesForRole(nameIndex, team[i]?.role, { exclude: team.map((r) => r.name) });
  function paintNameSugg() {
    teamRowsEl.querySelectorAll('[data-name-sugg]').forEach((box) => {
      const i = Number(box.closest('[data-row]')?.dataset.row);
      if (!Number.isFinite(i)) { box.innerHTML = ''; return; }
      const list = suggestionsFor(i);
      box.innerHTML = list.length
        ? `<span class="small muted">자주 쓰는 이름</span>${list.map((n) => `<button type="button" data-name-pick="${esc(n)}">${esc(n)}</button>`).join('')}`
        : '';
    });
  }

  async function loadPresets() {
    try {
      presets = await listTeamPresets();
    } catch {
      presets = []; // 표가 아직 없거나 잠깐 실패해도 팀원 배정은 그대로 쓴다
    }
    // 방금 저장·수정한 프리셋의 이름도 ‘자주 쓰는 이름’ 칩에 바로 반영한다
    for (const [role, names] of collectTeamNames({ presets })) {
      const cur = nameIndex.get(role) ?? [];
      for (const n of names) if (!cur.includes(n)) cur.push(n);
      nameIndex.set(role, cur);
    }
    paintTeamPresets();
    paintNameList();
    paintNameSugg();
    return presets;
  }
  async function loadNameIndex() {
    try {
      const contis = await listContis();
      const recent = contis
        .filter((c) => c.id !== E.conti.id)
        .sort((a, b) => String(b.service_date ?? '').localeCompare(String(a.service_date ?? '')) || b.id - a.id);
      nameIndex = collectTeamNames({ presets, contis: recent });
      paintNameList();
      paintNameSugg();
    } catch { /* 지난 콘티를 못 읽어도 팀원 배정은 그대로 쓴다 */ }
  }
  /** 팀 구성을 통째로 바꿔 저장하고, 인도 이름은 위 인도자 칸에도 맞춘다 */
  const applyTeam = (next) => {
    team = normalizeTeam(next);
    paintTeam();
    saveTeam();
    const lead = team.find((r) => r.role === '인도')?.name;
    if (lead) syncLeaderField(lead);
  };
  const saveTeam = () => {
    // 화면의 빈 줄은 그대로 두고, 저장할 때만 빈 줄을 뺀다(빈 줄에 이름을 적는 도중 사라지지 않게)
    E.conti.team_roles = normalizeTeam(team);
    queue('conti', E.conti.id, { team_roles: E.conti.team_roles });
    paintTeamPresets();
  };
  const syncLeaderField = (name) => {
    if (!leaderEl) return;
    const v = String(name ?? '').trim();
    if (leaderEl.value === v) return;
    leaderEl.value = v;
    leaderBefore = v;
    E.conti.leader = v || null;
    queue('conti', E.conti.id, { leader: v || null });
  };
  function paintTeam() {
    teamRowsEl.innerHTML = team.length
      ? team.map((r, i) => `
        <div class="team-row" data-row="${i}">
          <input class="inp team-role" maxlength="24" value="${esc(r.role)}" placeholder="역할" list="team-role-list" aria-label="${i + 1}번째 역할">
          <input class="inp team-name" maxlength="40" value="${esc(r.name)}" placeholder="이름" list="team-name-list" aria-label="${i + 1}번째 이름">
          <button type="button" class="icon-btn" data-team-del aria-label="${i + 1}번째 팀원 지우기">${ICON.trash}</button>
          <div class="team-name-sugg" data-name-sugg></div>
        </div>`).join('')
      : `<p class="small muted team-empty">아직 팀원이 없습니다. 아래 역할 버튼을 누르거나 ‘지난 안내문 붙여넣기’, <b>📂 팀 프리셋 불러오기</b>로 한 번에 채울 수 있습니다.</p>`;
    paintTeamPresets();
    paintNameSugg();
  }
  paintTeam();

  teamRowsEl.addEventListener('input', (e) => {
    const rowEl = e.target.closest('[data-row]');
    if (!rowEl) return;
    const i = Number(rowEl.dataset.row);
    if (!team[i]) return;
    if (e.target.classList.contains('team-role')) {
      team[i].role = e.target.value;
      saveTeam();
      paintNameSugg();
      return;
    }
    if (e.target.classList.contains('team-name')) {
      team[i].name = e.target.value;
      if (team[i].role === '인도') syncLeaderField(team[i].name);
      saveTeam();
      paintNameSugg();
    }
  });
  teamRowsEl.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-name-pick]');
    if (pick) {
      const rowEl = pick.closest('[data-row]');
      const i = Number(rowEl?.dataset.row);
      if (!team[i]) return;
      team[i].name = pick.dataset.namePick;
      const nameEl = rowEl.querySelector('.team-name');
      if (nameEl) nameEl.value = team[i].name;
      if (team[i].role === '인도') syncLeaderField(team[i].name);
      saveTeam();
      paintNameSugg();
      return;
    }
    const del = e.target.closest('[data-team-del]');
    if (!del) return;
    const rowEl = del.closest('[data-row]');
    team.splice(Number(rowEl.dataset.row), 1);
    paintTeam();
    saveTeam();
  });
  teamPresetsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-team-preset]');
    if (!b) return;
    team.push({ role: b.dataset.teamPreset, name: '' });
    paintTeam();
    saveTeam();
    teamRowsEl.querySelector(`[data-row="${team.length - 1}"] .team-name`)?.focus();
  });
  document.getElementById('team-add').addEventListener('click', () => {
    team.push({ role: '', name: '' });
    paintTeam();
    saveTeam();
    teamRowsEl.querySelector(`[data-row="${team.length - 1}"] .team-role`)?.focus();
  });
  document.getElementById('team-clear').addEventListener('click', () => {
    if (!team.length) return;
    if (!window.confirm('팀원 배정을 모두 지울까요? (안내문의 팀원 줄도 빠집니다)')) return;
    team = [];
    paintTeam();
    saveTeam();
  });
  // 인도자 칸을 고치면 '인도' 줄 이름도 따라 바뀐다 (팀원이 직접 적은 이름은 건드리지 않는다)
  leaderEl?.addEventListener('input', () => {
    const v = leaderEl.value.trim();
    const i = leaderRow();
    if (i >= 0 && (!team[i].name || team[i].name === leaderBefore)) {
      team[i].name = v;
      const nameEl = teamRowsEl.querySelector(`[data-row="${i}"] .team-name`);
      if (nameEl) nameEl.value = v;
      saveTeam();
    }
    leaderBefore = v;
  });
  // 직전 콘티(팀원이 적힌 가장 최근 콘티)에서 팀원을 그대로 불러온다
  document.getElementById('team-prev').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const list = await listContis();
      const prev = list
        .filter((c) => c.id !== E.conti.id && filledTeam(c.team_roles).length)
        .sort((a, b) => String(b.service_date ?? '').localeCompare(String(a.service_date ?? '')) || b.id - a.id)[0];
      if (!prev) { toast('팀원이 적힌 지난 콘티가 없습니다. 지난 안내문을 붙여넣어 채워 보세요.', 'err'); return; }
      team = normalizeTeam(prev.team_roles);
      paintTeam();
      saveTeam();
      toast(`‘${prev.title}’ 팀원 ${filledTeam(team).length}명을 불러왔습니다.`);
    } catch (err) {
      toast(`팀원을 불러오지 못했습니다: ${err.message}`, 'err');
    } finally {
      btn.disabled = false;
    }
  });
  // 카톡으로 보냈던 지난 안내문의 '인도: 조은길' 줄들을 그대로 읽어 채운다
  document.getElementById('team-paste').addEventListener('click', () => {
    openModal('지난 안내문 붙여넣기', `
      <p class="small muted">카톡·문자로 보냈던 안내문을 그대로 붙여넣으세요. ‘인도: 조은길’처럼 ‘역할: 이름’ 줄만 읽어 팀원 배정을 채웁니다.</p>
      <textarea class="inp announce-ta" id="tp-text" rows="12" spellcheck="false" placeholder="인도: 조은길\nKey1: 심하영\n드럼: 박시우"></textarea>
      <p class="small muted" id="tp-note"></p>
    `, {
      footer: `<button type="button" class="btn" data-modal-close>닫기</button><button type="button" class="btn primary" id="tp-apply">팀원 채우기</button>`,
      onMount(root) {
        const ta = root.querySelector('#tp-text');
        const note = root.querySelector('#tp-note');
        const preview = () => {
          const found = parseTeamText(ta.value);
          note.textContent = found.length ? `${found.map((r) => `${r.role}: ${r.name}`).join(' · ')}` : '아직 읽은 팀원 줄이 없습니다.';
        };
        ta.addEventListener('input', preview);
        root.querySelector('#tp-apply').addEventListener('click', () => {
          const found = parseTeamText(ta.value);
          if (!found.length) { ta.focus(); toast('‘역할: 이름’ 줄을 찾지 못했습니다.', 'err'); return; }
          team = found;
          paintTeam();
          saveTeam();
          closeModal();
          toast(`팀원 ${found.length}명을 채웠습니다.`);
        });
        ta.focus();
      },
    });
  });

  // ---------------------------------------------------------------- 팀 프리셋 저장·불러오기
  const presetRowsHtml = (list) => list.map((p) => {
    const rows = filledTeam(p.roles);
    const when = String(p.updated_at ?? '').slice(0, 10);
    return `<div class="preset-row" data-preset="${p.id}">
      <div class="preset-main">
        <b class="preset-name">${esc(p.name)}</b>
        <span class="small muted">${rows.length}명${when ? ` · ${esc(when)}` : ''}</span>
        <span class="small preset-summary">${esc(teamSummary(rows))}</span>
      </div>
      <div class="row tight preset-acts">
        <button type="button" class="btn sm primary" data-load="${p.id}">불러오기</button>
        <button type="button" class="btn sm" data-rename="${p.id}" title="프리셋 이름 바꾸기">이름</button>
        <button type="button" class="btn sm danger" data-del-preset="${p.id}" aria-label="${esc(p.name)} 프리셋 지우기">${ICON.trash}</button>
      </div>
    </div>`;
  }).join('');
  const presetListHtml = (list) => (list.length
    ? presetRowsHtml(list)
    : `<div class="preset-empty empty"><b>아직 저장한 팀 프리셋이 없습니다</b><p>팀원 카드에서 <b>💾 팀 프리셋 저장</b>을 눌러 지금 팀을 저장해 보세요.</p></div>`);

  function openSavePreset() {
    const rows = filledTeam(team);
    if (!rows.length) {
      toast('먼저 팀원 이름을 적어 주세요.', 'err');
      teamRowsEl.querySelector('.team-name')?.focus();
      return;
    }
    const same = presets.find((p) => JSON.stringify(filledTeam(p.roles)) === JSON.stringify(rows));
    openModal('💾 팀 프리셋 저장', `
      <p class="small muted">지금 적힌 팀원 ${rows.length}명을 이름을 붙여 저장합니다. 다음 콘티에서 <b>📂 팀 프리셋 불러오기</b>로 한 번에 채웁니다.</p>
      <div class="field"><label for="tps-name">프리셋 이름</label>
        <input class="inp" id="tps-name" maxlength="40" placeholder="예: 주일 예배 기본팀" value="${esc(same?.name ?? '')}">
      </div>
      <div class="preset-preview" aria-label="저장할 팀원">${rows.map((r) => `<span class="chip">${esc(teamLine(r))}</span>`).join('')}</div>
      <p class="small muted" id="tps-note" aria-live="polite"></p>
      ${presets.length ? `<div class="preset-overwrite">
        <p class="small muted">또는 저장해 둔 프리셋을 지금 팀으로 덮어쓰기:</p>
        ${presets.map((p) => `<div class="preset-overwrite-row">
          <span class="grow"><b>${esc(p.name)}</b> <span class="small muted">${filledTeam(p.roles).length}명</span></span>
          <button type="button" class="btn sm" data-overwrite="${p.id}">덮어쓰기</button>
        </div>`).join('')}
      </div>` : ''}
    `, {
      footer: `<button type="button" class="btn" data-modal-close>닫기</button><button type="button" class="btn primary" id="tps-save">저장</button>`,
      onMount(root) {
        const nameEl = root.querySelector('#tps-name');
        const note = root.querySelector('#tps-note');
        const btn = root.querySelector('#tps-save');
        const check = () => {
          const name = presetName(nameEl.value);
          const dup = presets.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
          note.textContent = !name ? '이름을 적어 주세요.' : dup ? `‘${dup.name}’ 프리셋이 이미 있습니다. 저장하면 덮어씁니다.` : '';
          btn.disabled = !name;
        };
        nameEl.addEventListener('input', check);
        check();
        nameEl.focus();
        nameEl.select?.();
        btn.addEventListener('click', async () => {
          const name = presetName(nameEl.value);
          if (!name) { nameEl.focus(); return; }
          const dup = presets.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
          if (dup && !window.confirm(`‘${dup.name}’ 프리셋이 이미 있습니다. 지금 팀 구성 ${rows.length}명으로 덮어쓸까요?`)) return;
          btn.disabled = true;
          try {
            if (dup) await updateTeamPreset(dup.id, { name, roles: rows });
            else await createTeamPreset({ name, roles: rows });
            await loadPresets();
            closeModal();
            toast(dup ? `‘${name}’ 프리셋을 덮어썼습니다.` : `‘${name}’ 프리셋을 저장했습니다.`);
          } catch (err) {
            btn.disabled = false;
            toast(`저장하지 못했습니다: ${err.message}`, 'err');
          }
        });
        root.querySelectorAll('[data-overwrite]').forEach((b) => b.addEventListener('click', async () => {
          const p = presetById(b.dataset.overwrite);
          if (!p) return;
          if (!window.confirm(`‘${p.name}’ 프리셋을 지금 팀 구성 ${rows.length}명으로 덮어쓸까요?`)) return;
          b.disabled = true;
          try {
            await updateTeamPreset(p.id, { roles: rows });
            await loadPresets();
            closeModal();
            toast(`‘${p.name}’ 프리셋을 지금 팀으로 덮어썼습니다.`);
          } catch (err) {
            b.disabled = false;
            toast(`덮어쓰지 못했습니다: ${err.message}`, 'err');
          }
        }));
      },
    });
  }

  function openLoadPreset() {
    const current = filledTeam(team);
    openModal('📂 팀 프리셋 불러오기', `
      <p class="small muted">저장해 둔 팀 구성을 누르면 지금 콘티의 팀원 배정이 그 구성으로 바뀝니다. 이름을 바꾸거나 지울 수도 있습니다.</p>
      <div class="preset-list" id="tpl-list">${presetListHtml(presets)}</div>
    `, {
      footer: `<button type="button" class="btn" data-modal-close>닫기</button>`,
      onMount(root) {
        const listEl = root.querySelector('#tpl-list');
        const render = () => { listEl.innerHTML = presetListHtml(presets); };
        listEl.addEventListener('click', async (e) => {
          const load = e.target.closest('[data-load]');
          if (load) {
            const p = presetById(load.dataset.load);
            if (!p) return;
            const next = normalizeTeam(p.roles);
            if (!filledTeam(next).length) { toast(`‘${p.name}’ 프리셋에 이름이 없습니다.`, 'err'); return; }
            if (JSON.stringify(filledTeam(next)) === JSON.stringify(current)) {
              closeModal();
              toast(`이미 ‘${p.name}’ 팀입니다.`);
              return;
            }
            if (current.length && !window.confirm(`지금 적힌 팀원 ${current.length}명을 ‘${p.name}’ ${filledTeam(next).length}명으로 바꿀까요?`)) return;
            load.disabled = true;
            applyTeam(next);
            closeModal();
            toast(`‘${p.name}’ 팀 ${filledTeam(next).length}명을 불러왔습니다.`);
            return;
          }

          const rename = e.target.closest('[data-rename]');
          if (rename) {
            const row = rename.closest('[data-preset]');
            const p = presetById(row?.dataset.preset);
            if (!p) return;
            row.innerHTML = `
              <div class="preset-main"><input class="inp" maxlength="40" value="${esc(p.name)}" aria-label="프리셋 이름"></div>
              <div class="row tight preset-acts">
                <button type="button" class="btn sm primary" data-save-name>저장</button>
                <button type="button" class="btn sm" data-cancel-name>취소</button>
              </div>`;
            const input = row.querySelector('input');
            input.focus();
            input.select();
            const save = async () => {
              const name = presetName(input.value);
              if (!name) { input.focus(); return; }
              if (presets.some((x) => Number(x.id) !== Number(p.id) && x.name.trim().toLowerCase() === name.toLowerCase())) {
                toast('같은 이름의 프리셋이 이미 있습니다.', 'err');
                input.focus();
                return;
              }
              const saveBtn = row.querySelector('[data-save-name]');
              saveBtn.disabled = true;
              try {
                await updateTeamPreset(p.id, { name });
                await loadPresets();
                render();
                toast(`이름을 ‘${name}’(으)로 바꿨습니다.`);
              } catch (err) {
                saveBtn.disabled = false;
                toast(`이름을 바꾸지 못했습니다: ${err.message}`, 'err');
              }
            };
            row.querySelector('[data-cancel-name]').addEventListener('click', render);
            row.querySelector('[data-save-name]').addEventListener('click', save);
            input.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') { ev.preventDefault(); void save(); }
              if (ev.key === 'Escape') { ev.stopPropagation(); render(); }
            });
            return;
          }

          const del = e.target.closest('[data-del-preset]');
          if (del) {
            const p = presetById(del.dataset.delPreset);
            if (!p) return;
            if (!window.confirm(`‘${p.name}’ 프리셋을 지울까요? (콘티의 팀원 배정은 그대로입니다)`)) return;
            del.disabled = true;
            try {
              await deleteTeamPreset(p.id);
              await loadPresets();
              render();
              toast(`‘${p.name}’ 프리셋을 지웠습니다.`);
            } catch (err) {
              del.disabled = false;
              toast(`지우지 못했습니다: ${err.message}`, 'err');
            }
          }
        });
      },
    });
  }

  document.getElementById('team-save-preset').addEventListener('click', async () => {
    const btn = document.getElementById('team-save-preset');
    btn.disabled = true;
    try { await loadPresets(); } finally { btn.disabled = false; }
    openSavePreset();
  });
  document.getElementById('team-load-preset').addEventListener('click', async () => {
    const btn = document.getElementById('team-load-preset');
    btn.disabled = true;
    try { await loadPresets(); } finally { btn.disabled = false; }
    openLoadPreset();
  });
  void (async () => { await loadPresets(); await loadNameIndex(); })();

  // ---------------------------------------------------------------- 동작 버튼
  const go = async (hash) => { await flush(); location.hash = hash; };
  document.getElementById('go-print').addEventListener('click', () => go(`#/conti/${id}/print`));
  document.getElementById('go-stage').addEventListener('click', () => go(`#/conti/${id}/stage`));
  document.getElementById('dup').addEventListener('click', async () => {
    await flush();
    try {
      const copy = await duplicateConti(id);
      toast('복제했습니다. 날짜와 순서를 고쳐 주세요.');
      location.hash = `#/conti/${copy.id}`;
    } catch (e) { toast(`복제하지 못했습니다: ${e.message}`, 'err'); }
  });
  document.getElementById('del').addEventListener('click', async () => {
    if (!window.confirm(`'${E.conti.title}' 콘티를 지울까요? 되돌릴 수 없습니다.`)) return;
    try {
      await deleteConti(id);
      toast('콘티를 지웠습니다.');
      S.contis = S.contis.filter((c) => c.id !== id);
      location.hash = '#/';
    } catch (e) { toast(`지우지 못했습니다: ${e.message}`, 'err'); }
  });

  // ---------------------------------------------------------------- 순서·곡
  const itemsEl = document.getElementById('items');
  const countEl = document.getElementById('items-count');
  const formTableEl = document.getElementById('form-table');
  const keyHelp = document.getElementById('key-help');
  const songById = (songId) => S.songs.find((s) => s.id === songId) ?? null;
  // 보관함에 저장된 공유 주소가 지금 악보 파일의 것일 때만 그대로 쓴다(악보를 바꿔 낡은 주소가 남는 것 방지)
  const shareOfSong = (song) => {
    const u = song?.sheet_share_url ? decodeURIComponent(String(song.sheet_share_url)) : '';
    return u && song?.sheet_path && u.includes(song.sheet_path)
      ? { url: song.sheet_share_url, exp: song.sheet_share_exp ?? null }
      : { url: null, exp: null };
  };
  // 화면에 보여 줄 때의 키 (콘티에서 고른 키 → 곡의 기본 키)
  const keyOf = (it) => it.song_key || songById(it.song_id)?.default_key || '';
  const viewItem = (it) => ({ ...it, song_key: keyOf(it) });

  // 맨 위 콘티 요약 표 (제목 + 곡마다 'Key 곡명 : 송폼')
  function paintFormTable() {
    if (!formTableEl) return;
    formTableEl.innerHTML = formTableHtml({ title: E.conti?.title ?? '', items: E.items.map(viewItem) });
  }
  function paintItemLine(card, it) {
    const line = card?.querySelector('[data-form-line]');
    if (line) line.innerHTML = formLineHtml(viewItem(it));
  }

  const paintItems = () => {
    countEl.textContent = `${E.items.length}곡`;
    paintFormTable();
    if (!E.items.length) {
      itemsEl.innerHTML = `<div class="card empty"><b>아직 담은 곡이 없습니다</b><p>아래 '곡 담기'에서 보관함의 곡을 고르거나, 새 곡으로 바로 담아 보세요.</p></div>`;
      renderKeyHelp();
      return;
    }
    itemsEl.innerHTML = E.items.map((it, i) => {
      const song = songById(it.song_id);
      const original = song?.default_key ?? null;
      const key = keyOf(it);
      const diff = original && key ? keyChangeLabel(original, key) : '';
      const chords = key ? chordSet(key) : [];
      const keyOptions = [...new Set([...KEYS, key].filter(Boolean))];
      const open = E.folds.has(it.id) ? ' open' : '';
      return `
        <article class="item card" data-id="${it.id}">
          <div class="no">${i + 1}</div>
          <div class="item-body">
            <div class="item-top">
              <input class="inp title-inp" data-f="title" maxlength="120" value="${esc(it.title)}" aria-label="${i + 1}번 곡 제목">
              <div class="item-acts">
                <button type="button" class="icon-btn" data-move="up" aria-label="위로" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
                <button type="button" class="icon-btn" data-move="down" aria-label="아래로" ${i === E.items.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
                <button type="button" class="icon-btn" data-remove aria-label="빼기">${ICON.trash}</button>
              </div>
            </div>
            <div class="form-line" data-form-line aria-live="polite">${formLineHtml(viewItem(it))}</div>
            <div class="form-builder">
              <div class="field">
                <label for="form-${it.id}">송폼</label>
                <input class="inp form-inp" id="form-${it.id}" data-f="song_form" maxlength="200" autocomplete="off" spellcheck="false" value="${esc(it.song_form ?? '')}" placeholder="예: INTRO - V1 - V2 - C - V3 - C*2 - OUTRO" aria-label="${i + 1}번 곡 송폼">
              </div>
              <div class="chips form-chips" role="group" aria-label="송폼 빠른 버튼">
                ${FORM_CHIPS.map((c) => `<button type="button" data-form-chip="${esc(c)}">${esc(c)}</button>`).join('')}
                <button type="button" class="form-del" data-form-del>← 지우기</button>
                <button type="button" class="form-reset" data-form-reset>초기화</button>
              </div>
              <div class="row tight form-save-row">
                ${it.song_id
                  ? `<button type="button" class="btn sm" data-form-save title="지금 송폼을 곡 보관함의 기본 송폼으로 저장합니다">${ICON.book} 보관함에 송폼 저장</button>`
                  : `<span class="small muted">보관함 곡이 아니라 기본 송폼을 저장할 곳이 없습니다.</span>`}
                <span class="small muted" data-form-saved aria-live="polite">${esc(song?.default_song_form ? `보관함: ${song.default_song_form}` : '')}</span>
              </div>
            </div>
            <div class="ctrl">
              <div class="keybox">
                <button type="button" data-key="-1" aria-label="반음 내리기">−</button>
                <select data-f="song_key" aria-label="이 콘티에서의 키">
                  <option value=""${key ? '' : ' selected'}>키 없음</option>
                  ${keyOptions.map((k) => `<option value="${esc(k)}"${k === key ? ' selected' : ''}>${esc(k)}</option>`).join('')}
                </select>
                <button type="button" data-key="1" aria-label="반음 올리기">+</button>
              </div>
              <span class="key-diff">${esc(diff)}</span>
              <span class="grow"></span>
              <button type="button" class="btn sm" data-sheet>${ICON.image} 악보</button>
            </div>
            <details class="fold item-fold"${open}>
              <summary>이조·메모 <span aria-hidden="true">▾</span></summary>
              <div class="fold-body">
                <div class="ctrl">
                  <label class="small">BPM
                    <input class="inp bpm-inp" type="number" inputmode="numeric" min="20" max="300" data-f="bpm" value="${it.bpm ?? ''}">
                  </label>
                  <span class="small muted">코드를 누르면 전환 멘트에 들어갑니다</span>
                </div>
                ${chords.length ? `<div class="chordline" aria-label="지금 키의 기본 코드 — 누르면 전환 멘트에 들어갑니다">
                  ${chords.map((c) => `<button type="button" data-chord="${esc(c.chord)}" title="전환 멘트에 넣기">${esc(c.deg)} ${esc(c.chord)}</button>`).join('')}
                </div>` : ''}
                <textarea class="inp note-inp" data-f="transition_note" maxlength="1000" placeholder="전환 멘트·연주 지시 (예: 후렴 2번 반복 후 조용히 기도)">${esc(it.transition_note ?? '')}</textarea>
                <div class="yt-box">
                  <label class="small" for="yt-${it.id}">참고 유튜브 링크</label>
                  <div class="row tight">
                    <input class="inp grow" id="yt-${it.id}" data-f="youtube_url" maxlength="500" value="${esc(it.youtube_url ?? '')}" placeholder="https://www.youtube.com/watch?v=…">
                    <button type="button" class="btn sm" data-yt-find>🔍 유튜브 찾기</button>
                    ${sheetButtonHtml(it.title, key)}
                  </div>
                  ${safeHttpUrl(it.youtube_url)
                    ? `<a class="yt-open small" href="${esc(safeHttpUrl(it.youtube_url))}" target="_blank" rel="noopener noreferrer">▶ 참고 영상 열기</a>`
                    : `<span class="small muted">영상을 넣으면 팀원 공유 화면에도 ‘▶ 참고 영상’으로 보입니다.</span>`}
                </div>
                ${it.sheet_path ? `<div class="sheet-row"><span>악보 · ${esc(it.sheet_mime === 'application/pdf' ? 'PDF' : '이미지')}${it.song_id ? ` · ${it.sheet_sync === false ? '이 콘티만' : '보관함 연동'}` : ''}</span><button type="button" class="btn sm" data-sheet-open>미리보기</button>${it.song_id && it.sheet_sync === false && song?.sheet_path ? '<button type="button" class="btn sm" data-sheet-link title="곡 보관함 악보를 이 콘티에도 씁니다">보관함 악보 쓰기</button>' : ''}<button type="button" class="btn sm" data-sheet-clear>빼기</button></div>` : ''}
              </div>
            </details>
          </div>
        </article>`;
    }).join('');
    renderKeyHelp();
  };
  paintItems();

  // ---------------------------------------------------------------- 안내문 복사 (카톡·문자)
  const shareWanted = () => local.get('announce-share', false) === true;
  const canShareNow = () => Boolean(E.conti.is_shared && E.conti.share_token);
  function announcementText(includeShare = shareWanted()) {
    return buildAnnouncement({
      title: document.getElementById('c-title')?.value ?? E.conti.title,
      service_date: document.getElementById('c-date')?.value ?? E.conti.service_date,
      items: E.items.map(viewItem),
      team: filledTeam(team),
      share_url: canShareNow() ? shareUrl(E.conti.share_token) : '',
      include_share: Boolean(includeShare),
    });
  }
  function openAnnouncement() {
    const canShare = canShareNow();
    const withShare = canShare && shareWanted();
    openModal('📋 안내문 복사', `
      <p class="small muted">카톡·문자에 그대로 붙여넣는 안내문입니다. 아래 글은 직접 고칠 수 있고, 고친 그대로 복사됩니다.</p>
      <label class="switch"><input type="checkbox" id="an-share" ${withShare ? 'checked' : ''}${canShare ? '' : ' disabled'}> 공유 링크 포함</label>
      <p class="small muted">${canShare ? '켜면 맨 아래에 팀원 공유 링크가 붙습니다(기억해 둡니다). 켜고 끄면 아래 글이 새로 만들어지니 고친 글은 먼저 복사해 두세요.' : '팀원 공유를 켜면 맨 아래에 공유 링크를 넣을 수 있습니다.'}</p>
      <textarea class="inp announce-ta" id="an-text" rows="14" spellcheck="false" aria-label="안내문 미리보기">${esc(announcementText(withShare))}</textarea>
      <p class="small muted" id="an-note" aria-live="polite"></p>
    `, {
      footer: `<button type="button" class="btn" data-modal-close>닫기</button><button type="button" class="btn primary" id="an-copy">📋 복사</button>`,
      onMount(root) {
        const ta = root.querySelector('#an-text');
        const chk = root.querySelector('#an-share');
        const note = root.querySelector('#an-note');
        const count = () => {
          const text = ta.value;
          note.textContent = text.trim()
            ? `${text.split('\n').length}줄 · ${text.length}자`
            : '곡과 팀원을 먼저 담으면 안내문이 만들어집니다.';
        };
        count();
        ta.addEventListener('input', count);
        chk?.addEventListener('change', () => {
          local.set('announce-share', chk.checked);
          ta.value = announcementText(chk.checked);
          count();
        });
        root.querySelector('#an-copy').addEventListener('click', async () => {
          const ok = await copyText(ta.value);
          if (ok) { toast('안내문을 복사했습니다. 카톡에 붙여넣으세요.'); closeModal(); }
          else { ta.focus(); ta.select(); toast('복사하지 못했습니다. 글을 길게 눌러 직접 복사해 주세요.', 'err'); }
        });
      },
    });
  }
  document.getElementById('go-announce').addEventListener('click', () => { void flush(); openAnnouncement(); });
  document.getElementById('team-copy').addEventListener('click', () => { void flush(); openAnnouncement(); });

  // 접어 둔 '이조·메모'는 다시 그려도 펼친 상태를 기억한다 (toggle 은 버블하지 않아 capture 로 받는다)
  itemsEl.addEventListener('toggle', (e) => {
    const d = e.target.closest?.('details.item-fold');
    if (!d) return;
    const id = Number(d.closest('[data-id]')?.dataset.id);
    if (!Number.isFinite(id)) return;
    if (d.open) E.folds.add(id); else E.folds.delete(id);
  }, true);

  // 콘티 요약 표의 한 줄을 누르면 그 곡으로 이동
  formTableEl?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-goto]');
    if (!b) return;
    const it = E.items[Number(b.dataset.goto)];
    if (!it) return;
    const card = itemsEl.querySelector(`[data-id="${it.id}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('flash');
    setTimeout(() => card.classList.remove('flash'), 1000);
  });

  itemsEl.addEventListener('input', (e) => {
    const el = e.target.closest('[data-f]');
    const card = e.target.closest('[data-id]');
    if (!el || !card) return;
    const it = E.items.find((x) => x.id === Number(card.dataset.id));
    if (!it) return;
    const f = el.dataset.f;
    let v = el.value;
    if (f === 'bpm') v = v === '' ? null : Math.max(20, Math.min(300, Math.round(Number(v))));
    if (f === 'youtube_url') v = normalizeYoutubeUrl(v);
    if (f === 'transition_note' || f === 'title') v = v === '' ? (f === 'title' ? '' : null) : v;
    if (f === 'title' && !v) return;
    if (f === 'song_form') {
      it.song_form = v === '' ? null : v;
      queue('item', it.id, { song_form: it.song_form });
      paintItemLine(card, it);
      paintFormTable();
      return;
    }
    it[f] = v;
    queue('item', it.id, { [f]: v });
    if (f === 'song_key') paintItems();
    if (f === 'title') { paintItemLine(card, it); paintFormTable(); }
    if (f === 'bpm') {
      const diffEl = card.querySelector('.key-diff');
      const song = songById(it.song_id);
      if (diffEl) diffEl.textContent = song?.default_key && it.song_key ? keyChangeLabel(song.default_key, it.song_key) : '';
    }
  });
  itemsEl.addEventListener('change', (e) => {
    const el = e.target.closest('[data-f]');
    if (!el) return;
    // 송폼은 입력을 마칠 때 ' - ' 구분자와 붙임 표기를 다듬는다
    if (el.dataset.f === 'song_form') {
      const card = el.closest('[data-id]');
      const it = E.items.find((x) => x.id === Number(card?.dataset.id));
      const norm = normalizeForm(el.value);
      if (it && norm !== el.value) {
        el.value = norm;
        it.song_form = norm || null;
        queue('item', it.id, { song_form: it.song_form });
        paintItemLine(card, it);
        paintFormTable();
      }
    }
    flush();
  });

  itemsEl.addEventListener('click', async (e) => {
    const card = e.target.closest('[data-id]');
    if (!card) return;
    const it = E.items.find((x) => x.id === Number(card.dataset.id));
    if (!it) return;
    const move = e.target.closest('[data-move]');
    const keyBtn = e.target.closest('[data-key]');
    const remove = e.target.closest('[data-remove]');
    const chord = e.target.closest('[data-chord]');
    const sheetOpen = e.target.closest('[data-sheet-open]');
    const sheetBtn = e.target.closest('[data-sheet]');
    const sheetClear = e.target.closest('[data-sheet-clear]');
    const ytFind = e.target.closest('[data-yt-find]');
    const formChip = e.target.closest('[data-form-chip]');
    const formDel = e.target.closest('[data-form-del]');
    const formReset = e.target.closest('[data-form-reset]');
    const formSave = e.target.closest('[data-form-save]');
    const sheetLink = e.target.closest('[data-sheet-link]');

    if (formSave) {
      // 지금 입력한 송폼을 곡 보관함의 기본 송폼으로 저장 — 다음 콘티에 담을 때 자동으로 들어간다
      const song = songById(it.song_id);
      if (!song) { toast('보관함에 저장된 곡이 아니라 송폼을 저장할 곳이 없습니다.', 'err'); return; }
      const form = normalizeForm(it.song_form);
      formSave.disabled = true;
      try {
        const row = await updateSong(song.id, { default_song_form: form || null });
        const i = S.songs.findIndex((s) => s.id === row.id);
        if (i >= 0) S.songs[i] = row;
        const note = card.querySelector('[data-form-saved]');
        if (note) note.textContent = form ? `보관함: ${form}` : '보관함 송폼을 비웠습니다';
        toast(form ? `'${song.title}' 기본 송폼을 보관함에 저장했습니다.` : `'${song.title}' 보관함 송폼을 비웠습니다.`);
      } catch (err) {
        toast(`송폼을 저장하지 못했습니다: ${err.message}`, 'err');
      } finally {
        formSave.disabled = false;
      }
      return;
    }

    if (formChip || formDel || formReset) {
      const input = card.querySelector('input[data-f="song_form"]');
      const cur = input ? input.value : (it.song_form ?? '');
      const next = formReset ? '' : formDel ? removeLast(cur) : addToken(cur, formChip.dataset.formChip);
      if (input) input.value = next;
      it.song_form = next || null;
      queue('item', it.id, { song_form: it.song_form });
      paintItemLine(card, it);
      paintFormTable();
      return;
    }

    if (move) {
      const dir = move.dataset.move === 'up' ? -1 : 1;
      const i = E.items.indexOf(it);
      const j = i + dir;
      if (j < 0 || j >= E.items.length) return;
      [E.items[i], E.items[j]] = [E.items[j], E.items[i]];
      paintItems();
      try { await saveOrder(E.conti.id, E.items); toast('순서를 바꿨습니다.'); } catch (err) { toast(`순서를 저장하지 못했습니다: ${err.message}`, 'err'); }
    } else if (keyBtn) {
      const next = stepKey(it.song_key || songById(it.song_id)?.default_key || 'C', Number(keyBtn.dataset.key));
      it.song_key = next;
      queue('item', it.id, { song_key: next });
      paintItems();
    } else if (remove) {
      if (!window.confirm(`'${it.title}'을(를) 이 콘티에서 뺄까요?`)) return;
      try {
        await deleteItem(it.id);
        E.items = E.items.filter((x) => x.id !== it.id);
        paintItems();
        toast('콘티에서 뺐습니다.');
      } catch (err) { toast(`빼지 못했습니다: ${err.message}`, 'err'); }
    } else if (chord) {
      // 코드 메모: 누른 코드를 이 곡의 전환 멘트 끝에 붙인다 (저장도 함께)
      const ta = card.querySelector('textarea[data-f="transition_note"]');
      const text = chord.dataset.chord;
      if (ta) {
        const next = (ta.value.trimEnd() ? `${ta.value.trimEnd()} ` : '') + text;
        ta.value = next;
        it.transition_note = next;
        queue('item', it.id, { transition_note: next });
        ta.focus();
        toast(`${text} 를 전환 멘트에 넣었습니다.`);
      } else {
        toast(text);
      }
    } else if (sheetOpen) {
      const url = await sheetUrl(it.sheet_path, 600);
      if (!url) { toast('악보 주소를 만들지 못했습니다.', 'err'); return; }
      if (it.sheet_mime === 'application/pdf') window.open(url, '_blank', 'noopener');
      else openModal(`${it.title} 악보`, `<img src="${esc(url)}" alt="${esc(it.title)} 악보">`);
    } else if (sheetBtn) {
      pickSheet(it);
    } else if (ytFind) {
      const input = card.querySelector('input[data-f="youtube_url"]');
      const song = songById(it.song_id);
      openYoutubePicker({
        title: it.title,
        artist: song?.artist ?? '',
        key: keyOf(it),
        current: it.youtube_url ?? '',
        onPick: (url) => {
          it.youtube_url = url;
          if (input) input.value = url;
          queue('item', it.id, { youtube_url: url });
          paintItems();
        },
      });
    } else if (sheetLink) {
      // 이 콘티만의 악보를 버리고 곡 보관함 악보와 다시 연동한다
      const song = songById(it.song_id);
      if (!song?.sheet_path) return;
      try {
        const patch = {
          sheet_path: song.sheet_path, sheet_mime: song.sheet_mime ?? null, sheet_sync: true,
          sheet_share_url: null, sheet_share_exp: null,
        };
        if (E.conti.is_shared) {
          const s = await shareSheetUrl(song.sheet_path);
          if (s) { patch.sheet_share_url = s.url; patch.sheet_share_exp = s.exp; }
        }
        await updateItem(it.id, patch);
        Object.assign(it, patch);
        paintItems(); renderShare();
        toast('보관함 악보로 맞췄습니다.');
      } catch (err) { toast(err.message, 'err'); }
    } else if (sheetClear) {
      if (!window.confirm('이 콘티에서만 쓰는 악보를 뺄까요? (보관함 악보는 그대로 남습니다)')) return;
      try {
        await updateItem(it.id, { sheet_path: null, sheet_mime: null, sheet_share_url: null, sheet_share_exp: null });
        Object.assign(it, { sheet_path: null, sheet_mime: null, sheet_share_url: null, sheet_share_exp: null });
        paintItems();
      } catch (err) { toast(err.message, 'err'); }
    }
  });

  // ---------------------------------------------------------------- 곡 담기
  const pickQ = document.getElementById('pick-q');
  const pickList = document.getElementById('pick-list');
  const paintPick = () => {
    const q = pickQ.value.trim().toLowerCase();
    const rows = S.songs
      .filter((s) => !q || [s.title, s.artist, (s.tags ?? []).join(' ')].some((v) => String(v ?? '').toLowerCase().includes(q)))
      .slice(0, 40);
    if (!rows.length) {
      pickList.innerHTML = `<p class="small muted">${S.songs.length ? '찾는 곡이 없습니다. \'새 곡으로 담기\'로 바로 넣을 수 있습니다.' : '보관함이 비어 있습니다. \'새 곡으로 담기\'로 첫 곡을 넣어 보세요.'}</p>`;
      return;
    }
    pickList.innerHTML = rows.map((s) => `
      <button type="button" data-add="${s.id}">
        <span class="t">${esc(s.title)}</span>
        <span class="m">${esc(s.default_key ?? '키?')}${s.bpm ? ` · ${s.bpm}` : ''}</span>
        <span class="m">${esc(s.artist ?? '')}${(s.tags ?? []).length ? ` · ${esc((s.tags ?? []).join(', '))}` : ''}</span>
      </button>`).join('');
  };
  paintPick();
  pickQ.addEventListener('input', paintPick);
  pickList.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const song = S.songs.find((s) => String(s.id) === b.dataset.add);
    if (!song) return;
    b.disabled = true;
    try {
      const row = await addItem({
        conti_id: E.conti.id,
        song_id: song.id,
        position: E.items.length,
        title: song.title,
        song_key: song.default_key ?? null,
        bpm: song.bpm ?? null,
        song_form: song.default_song_form ?? null,
        youtube_url: song.youtube_url ?? null,
        sheet_path: song.sheet_path ?? null,
        sheet_mime: song.sheet_mime ?? null,
        sheet_sync: true,
        sheet_share_url: shareOfSong(song).url,
        sheet_share_exp: shareOfSong(song).exp,
      });
      E.items.push(row);
      await attachShareSheet(row);
      paintItems();
      toast(`'${song.title}'을(를) 담았습니다. (${E.items.length}번째)${song.default_song_form ? ' 보관함 송폼도 채웠습니다.' : ''}`);
      b.disabled = false;
      renderShare();
    } catch (err) {
      b.disabled = false;
      toast(`담지 못했습니다: ${err.message}`, 'err');
    }
  });
  document.getElementById('pick-new').addEventListener('click', () => newSongItem());

  function newSongItem() {
    openModal('새 곡으로 담기', `
      <div class="field"><label for="ns-title">곡 제목 *</label><input class="inp" id="ns-title" maxlength="120" placeholder="예: 주의 길을 걸어가리"></div>
      <div class="row">
        <div class="field grow"><label for="ns-artist">아티스트</label><input class="inp" id="ns-artist" maxlength="80"></div>
        <div class="field"><label for="ns-key">키</label><select class="inp" id="ns-key"><option value="">—</option>${KEYS.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></div>
        <div class="field"><label for="ns-bpm">BPM</label><input class="inp" id="ns-bpm" type="number" min="20" max="300"></div>
      </div>
      <div class="field"><label for="ns-form">기본 송폼 <span class="small muted">(선택 — 보관함에도 저장)</span></label>
        <input class="inp form-inp" id="ns-form" maxlength="200" autocomplete="off" spellcheck="false" placeholder="예: INTRO - V1 - V2 - C - V3 - C*2 - OUTRO">
        <div class="chips form-chips" id="ns-form-chips" role="group" aria-label="송폼 빠른 버튼">
          ${FORM_CHIPS.map((c) => `<button type="button" data-ns-chip="${esc(c)}">${esc(c)}</button>`).join('')}
          <button type="button" class="form-del" data-ns-del>← 지우기</button>
          <button type="button" class="form-reset" data-ns-reset>초기화</button>
        </div>
      </div>
      <div class="field"><label for="ns-youtube">참고 유튜브 링크 <span class="small muted">(선택)</span></label>
        <input class="inp" id="ns-youtube" maxlength="500" placeholder="https://www.youtube.com/watch?v=…">
        <div class="row tight">
          <button type="button" class="btn sm primary" id="ns-ai-fill" title="유튜브 링크를 읽어 빈 칸을 채웁니다">✨ AI로 정보 채우기</button>
          <span class="small muted" id="ns-ai-note"></span>
        </div>
      </div>
      <p class="small muted">보관함에도 함께 저장됩니다. 악보는 저장한 뒤 곡 카드의 '악보'에서 올릴 수 있습니다.</p>
    `, {
      footer: `<button type="button" class="btn" data-modal-close>취소</button><button type="button" class="btn primary" id="ns-add">곡 만들고 담기</button>`,
      onMount(root) {
        const titleEl = root.querySelector('#ns-title');
        const artistEl = root.querySelector('#ns-artist');
        const keyEl = root.querySelector('#ns-key');
        const bpmEl = root.querySelector('#ns-bpm');
        const formEl = root.querySelector('#ns-form');
        // 빠른 버튼으로 송폼 조립
        root.querySelector('#ns-form-chips')?.addEventListener('click', (ev) => {
          const chip = ev.target.closest('[data-ns-chip]');
          const del = ev.target.closest('[data-ns-del]');
          const reset = ev.target.closest('[data-ns-reset]');
          if (!chip && !del && !reset) return;
          formEl.value = reset ? '' : del ? removeLast(formEl.value) : addToken(formEl.value, chip.dataset.nsChip);
        });
        formEl?.addEventListener('change', () => { formEl.value = normalizeForm(formEl.value); });
        const ytInput = root.querySelector('#ns-youtube');
        let extra = { tags: [], lyrics: null }; // AI가 찾은 태그·가사는 보관함에 함께 저장한다
        const aiBtn = root.querySelector('#ns-ai-fill');
        aiBtn.addEventListener('click', async () => {
          const url = ytInput.value.trim();
          if (!url) { ytInput.focus(); toast('유튜브 링크를 먼저 붙여넣어 주세요.', 'err'); return; }
          const old = aiBtn.textContent;
          aiBtn.disabled = true;
          aiBtn.textContent = '영상 읽는 중…';
          try {
            const res = await youtubeAnalyze(url);
            const info = res.info ?? {};
            const filled = [];
            if (!titleEl.value.trim() && info.title) { titleEl.value = String(info.title); filled.push('제목'); }
            if (!artistEl.value.trim() && info.artist) { artistEl.value = String(info.artist); filled.push('아티스트'); }
            if (!keyEl.value && info.default_key) { keyEl.value = String(info.default_key); filled.push('키'); }
            if (!bpmEl.value && info.bpm) { bpmEl.value = String(info.bpm); filled.push('BPM'); }
            extra = { tags: Array.isArray(info.tags) ? info.tags : [], lyrics: info.lyrics || null };
            if (extra.tags.length) filled.push('태그');
            if (extra.lyrics) filled.push('가사');
            root.querySelector('#ns-ai-note').textContent = res.video?.title
              ? `읽은 영상: ${res.video.title}${res.video.channel ? ` · ${res.video.channel}` : ''}`
              : '';
            toast(filled.length ? `${filled.join(' · ')} 칸을 채웠습니다.` : '이미 적힌 칸은 그대로 두었습니다.');
          } catch (e) {
            toast(e.message, 'err');
          } finally {
            aiBtn.disabled = false;
            aiBtn.textContent = old;
          }
        });
        const btn = root.querySelector('#ns-add');
        btn.addEventListener('click', async () => {
          const title = titleEl.value.trim();
          if (!title) { titleEl.focus(); return; }
          const ytUrl = normalizeYoutubeUrl(ytInput.value);
          const form = normalizeForm(formEl?.value ?? '');
          btn.disabled = true;
          try {
            const song = await createSong({
              title,
              artist: artistEl.value.trim() || null,
              default_key: keyEl.value || null,
              bpm: bpmEl.value ? Math.round(Number(bpmEl.value)) : null,
              default_song_form: form || null,
              youtube_url: ytUrl && safeHttpUrl(ytUrl) ? ytUrl : null,
              tags: extra.tags,
              lyrics: extra.lyrics,
            });
            S.songs.push(song);
            const row = await addItem({
              conti_id: E.conti.id, song_id: song.id, position: E.items.length, title: song.title,
              song_key: song.default_key, bpm: song.bpm, song_form: form || null, youtube_url: song.youtube_url,
              sheet_sync: true,
            });
            E.items.push(row);
            await attachShareSheet(row);
            closeModal();
            paintItems(); paintPick(); renderShare();
            toast(`'${song.title}'을(를) 새로 만들고 담았습니다.`);
          } catch (err) {
            btn.disabled = false;
            toast(`담지 못했습니다: ${err.message}`, 'err');
          }
        });
      },
    });
  }

  function pickSheet(it) {
    const song = songById(it.song_id);
    const canSync = Boolean(song);
    openModal('악보 올리기', `
      <p class="small">'${esc(it.title)}'에 쓸 악보를 올립니다.${canSync ? ' 아래를 켜 두면 곡 보관함의 기본 악보까지 함께 바뀝니다.' : ''}</p>
      <div class="paste-zone" data-paste-zone tabindex="0" role="button" aria-label="클립보드 이미지 붙여넣기">
        <b>📋 악보 이미지 붙여넣기</b>
        <span class="small">악보를 캡처한 뒤 이 창에서 <b>Ctrl+V</b> — 붙여넣으면 바로 올라갑니다.</span>
        <span class="small muted" id="ps-note">휴대폰에서는 아래 ‘파일 선택’으로 골라 주세요.</span>
      </div>
      <div class="field"><label for="ps-file">이미지(PNG·JPG·WebP) 또는 PDF, 10MB까지</label>
        <input class="inp" id="ps-file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"></div>
      ${canSync ? `<label class="switch" for="ps-sync"><input type="checkbox" id="ps-sync" checked> 곡 보관함 기본 악보에도 함께 저장</label>
        <p class="small muted">이 곡이 담긴 다른 콘티의 연동된 악보도 함께 바뀝니다. 끄면 이 콘티에서만 쓰는 악보가 됩니다.</p>` : ''}
    `, {
      footer: `<button type="button" class="btn" data-modal-close>취소</button><button type="button" class="btn primary" id="ps-save">올리기</button>`,
      onMount(root) {
        const btn = root.querySelector('#ps-save');
        const note = root.querySelector('#ps-note');
        const fileEl = root.querySelector('#ps-file');
        const syncEl = root.querySelector('#ps-sync');
        root.querySelector('[data-paste-zone]')?.addEventListener('click', () => fileEl.click());
        let busy = false;
        const apply = async (file) => {
          if (busy) return;
          busy = true;
          btn.disabled = true;
          if (note) note.textContent = `${file.name} 올리는 중…`;
          try {
            const up = await uploadSheet(file, S.user);
            const syncOn = Boolean(syncEl?.checked && song);
            const patch = {
              sheet_path: up.path, sheet_mime: up.mime, sheet_sync: syncOn,
              sheet_share_url: null, sheet_share_exp: null,
            };
            if (E.conti.is_shared) {
              const s = await shareSheetUrl(up.path);
              if (s) { patch.sheet_share_url = s.url; patch.sheet_share_exp = s.exp; }
            }
            await updateItem(it.id, patch);
            Object.assign(it, patch);
            let others = 0;
            if (syncOn) {
              // 보관함 기본 악보도 바뀐다 → 이 곡이 담긴 다른 콘티의 연동 악보도 맞춘다
              const row = await updateSong(song.id, {
                sheet_path: up.path, sheet_mime: up.mime, sheet_name: up.name,
                sheet_share_url: null, sheet_share_exp: null,
              });
              const i = S.songs.findIndex((s) => s.id === row.id);
              if (i >= 0) S.songs[i] = row;
              others = await syncSongSheetToItems(song.id, { path: up.path, mime: up.mime }, { exceptItemId: it.id });
            }
            closeModal();
            paintItems(); renderShare();
            toast(syncOn
              ? `악보를 올렸습니다. 곡 보관함 기본 악보도 함께 바뀌었습니다.${others ? ` 다른 콘티 ${others}곳도 맞췄습니다.` : ''}`
              : (canSync ? '이 콘티에서만 쓰는 악보로 올렸습니다.' : '악보를 올렸습니다.'));
          } catch (err) {
            busy = false;
            btn.disabled = false;
            if (note) note.textContent = err.message;
            toast(`올리지 못했습니다: ${err.message}`, 'err');
          }
        };
        // 캡처한 악보를 Ctrl+V 로 붙여넣으면 바로 Storage 에 올려 이 곡에 적용한다
        mountSheetPaste(root, (file) => { void apply(file); });
        btn.addEventListener('click', () => {
          const file = fileEl.files?.[0];
          if (!file) { toast('파일을 골라 주세요.', 'err'); return; }
          void apply(file);
        });
      },
    });
  }

  // ---------------------------------------------------------------- 공유
  const shareCard = document.getElementById('share-card');
  async function refreshShareSheets() {
    const needs = E.items.filter((it) => it.sheet_path);
    let ok = 0;
    for (const it of needs) {
      const exp = it.sheet_share_exp ? new Date(it.sheet_share_exp).getTime() : 0;
      const pathChanged = it.sheet_share_url && !String(it.sheet_share_url).includes(encodeURIComponent(it.sheet_path)) && !String(it.sheet_share_url).includes(it.sheet_path);
      if (it.sheet_share_url && exp > Date.now() + 86400_000 && !pathChanged) { ok += 1; continue; }
      const s = await shareSheetUrl(it.sheet_path);
      if (!s) continue;
      try {
        await updateItem(it.id, { sheet_share_url: s.url, sheet_share_exp: s.exp });
        Object.assign(it, { sheet_share_url: s.url, sheet_share_exp: s.exp });
        ok += 1;
      } catch { /* 하나 실패해도 나머지는 계속 */ }
    }
    return { ok, total: needs.length };
  }
  async function attachShareSheet(item) {
    if (!E.conti.is_shared || !item.sheet_path || item.sheet_share_url) return;
    const s = await shareSheetUrl(item.sheet_path);
    if (!s) return;
    try {
      await updateItem(item.id, { sheet_share_url: s.url, sheet_share_exp: s.exp });
      Object.assign(item, { sheet_share_url: s.url, sheet_share_exp: s.exp });
    } catch { /* 공유 주소는 다음 갱신 때 다시 시도한다 */ }
  }
  function renderShare() {
    const c = E.conti;
    const hasSheet = E.items.filter((it) => it.sheet_path).length;
    const visible = E.items.filter((it) => {
      const exp = it.sheet_share_exp ? new Date(it.sheet_share_exp).getTime() : 0;
      return it.sheet_path && it.sheet_share_url && exp > Date.now();
    }).length;
    shareCard.innerHTML = `
      <h3>${ICON.share} 팀원 공유</h3>
      <label class="switch"><input type="checkbox" id="sh-toggle" ${c.is_shared ? 'checked' : ''}> 공유 링크 켜기</label>
      <p class="small muted">링크를 아는 사람은 로그인 없이 순서·Key·BPM·전환 멘트를 봅니다. 끄면 바로 닫힙니다.</p>
      ${c.is_shared && c.share_token ? `
        <div class="share-url" id="sh-url">${esc(shareUrl(c.share_token))}</div>
        <div class="row tight">
          <button type="button" class="btn sm primary" id="sh-copy">${ICON.link} 링크 복사</button>
          <a class="btn sm" href="#/share/${esc(c.share_token)}" target="_blank" rel="noopener">미리 보기</a>
        </div>
        ${hasSheet ? `<div class="row tight">
          <span class="small muted">악보 ${visible}/${hasSheet}개 표시</span>
          <button type="button" class="btn sm" id="sh-refresh">악보 링크 갱신</button>
        </div>` : ''}
      ` : ''}`;
    shareCard.querySelector('#sh-toggle')?.addEventListener('change', async (e) => {
      const on = e.target.checked;
      e.target.disabled = true;
      try {
        const token = on ? newShareToken() : E.conti.share_token;
        const row = await updateConti(E.conti.id, { is_shared: on, share_token: token });
        Object.assign(E.conti, row);
        if (on) {
          toast('공유를 켰습니다. 악보 링크를 준비하는 중…');
          const r = await refreshShareSheets();
          toast(r.total ? `공유 켜짐 · 악보 ${r.ok}/${r.total}개 준비` : '공유를 켰습니다.');
        } else {
          toast('공유를 껐습니다. 링크가 더 이상 열리지 않습니다.');
        }
        renderShare();
      } catch (err) {
        e.target.disabled = false;
        e.target.checked = !on;
        toast(`공유 설정을 바꾸지 못했습니다: ${err.message}`, 'err');
      }
    });
    shareCard.querySelector('#sh-copy')?.addEventListener('click', async () => {
      const url = shareUrl(E.conti.share_token);
      try { await navigator.clipboard.writeText(url); toast('공유 링크를 복사했습니다.'); } catch { toast(url); }
    });
    shareCard.querySelector('#sh-refresh')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const r = await refreshShareSheets();
      e.target.disabled = false;
      toast(`악보 링크 ${r.ok}/${r.total}개를 준비했습니다.`);
      renderShare();
    });
  }
  renderShare();

  // ---------------------------------------------------------------- AI 초안
  const aiCard = document.getElementById('ai-card');
  let lastDraft = null;
  aiCard.innerHTML = `
    <h3>${ICON.spark} AI 선곡 초안</h3>
    <div class="field"><label for="ai-theme">예배 주제·본문 *</label>
      <textarea class="inp ai-theme-inp" id="ai-theme" rows="3" maxlength="600" placeholder="예: 새학기 시작 채플, 감사와 도전">${esc([conti.theme, conti.title].filter(Boolean).join(' · '))}</textarea></div>
    <div class="row">
      <div class="field grow"><label for="ai-mood">분위기</label><input class="inp" id="ai-mood" maxlength="60" placeholder="차분하고 따뜻하게"></div>
      <div class="field"><label for="ai-min">소요(분)</label><input class="inp bpm-inp" id="ai-min" type="number" min="5" max="120" value="20"></div>
      <div class="field"><label for="ai-count">곡 수</label><input class="inp bpm-inp" id="ai-count" type="number" min="1" max="10" value="4"></div>
    </div>
    <button type="button" class="btn primary" id="ai-run">${ICON.spark} 초안 받기</button>
    <div id="ai-out"></div>`;
  const aiThemeEl = aiCard.querySelector('#ai-theme');
  aiThemeEl.addEventListener('input', () => autoGrow(aiThemeEl));
  autoGrow(aiThemeEl);
  const aiOut = aiCard.querySelector('#ai-out');
  aiCard.querySelector('#ai-run').addEventListener('click', async (e) => {
    const theme = aiCard.querySelector('#ai-theme').value.trim();
    if (theme.length < 2) { aiCard.querySelector('#ai-theme').focus(); toast('주제를 적어 주세요.', 'err'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = '초안·영상 찾는 중… (20~40초)';
    aiOut.innerHTML = '';
    try {
      const res = await aiDraft({
        theme,
        mood: aiCard.querySelector('#ai-mood').value.trim(),
        minutes: Number(aiCard.querySelector('#ai-min').value) || null,
        count: Number(aiCard.querySelector('#ai-count').value) || null,
        library: S.songs.slice(0, 200).map((s) => ({ title: s.title, artist: s.artist, key: s.default_key, bpm: s.bpm, tags: s.tags })),
      });
      lastDraft = res.draft;
      aiOut.innerHTML = `
        <div class="ai-result">
          ${res.draft.items.map((it, i) => `
            <div class="ai-item">
              <label><input type="checkbox" checked data-pick="${i}">
                <span><span class="t">${esc(it.title)}</span> <span class="chip yellow">${esc(it.key || '키?')}</span> ${it.bpm ? `<span class="small">${it.bpm} BPM</span>` : ''}
                ${it.artist ? `<span class="small muted">· ${esc(it.artist)}</span>` : ''}</span>
              </label>
              ${it.song_form ? `<div class="ai-form">${esc(it.song_form)}</div>` : ''}
              ${it.reason ? `<div class="why">${esc(it.reason)}</div>` : ''}
              ${it.transition ? `<div class="tr">→ ${esc(it.transition)}</div>` : ''}
              <div class="ai-links">${youtubeButtonHtml(it)}${sheetButtonHtml(it.title, it.key)}</div>
            </div>`).join('')}
          ${res.draft.notes ? `<p class="small muted">${esc(res.draft.notes)}</p>` : ''}
          <button type="button" class="btn ok" id="ai-apply">선택한 곡 콘티에 넣기</button>
          <span class="small muted">${esc(res.model || '')}</span>
        </div>`;
      aiOut.querySelector('#ai-apply').addEventListener('click', applyDraft);
    } catch (err) {
      aiOut.innerHTML = `<p class="small">${esc(err.message)}</p>`;
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });

  async function applyDraft() {
    if (!lastDraft) return;
    const picks = [...aiOut.querySelectorAll('[data-pick]')].filter((x) => x.checked).map((x) => Number(x.dataset.pick));
    if (!picks.length) { toast('넣을 곡을 골라 주세요.', 'err'); return; }
    const btn = aiOut.querySelector('#ai-apply');
    btn.disabled = true;
    let added = 0;
    try {
      for (const i of picks) {
        const d = lastDraft.items[i];
        const match = S.songs.find((s) => s.title.trim().toLowerCase() === String(d.title).trim().toLowerCase());
        const row = await addItem({
          conti_id: E.conti.id,
          song_id: match?.id ?? null,
          position: E.items.length,
          title: match?.title ?? d.title,
          song_key: match?.default_key ?? (d.key || null),
          bpm: match?.bpm ?? d.bpm ?? null,
          song_form: d.song_form ? normalizeForm(d.song_form) : (match?.default_song_form ?? null),
          transition_note: [d.transition, d.reason ? `(선곡 이유: ${d.reason})` : ''].filter(Boolean).join('\n') || null,
          sheet_path: match?.sheet_path ?? null,
          sheet_mime: match?.sheet_mime ?? null,
          sheet_sync: true,
          sheet_share_url: shareOfSong(match).url,
          sheet_share_exp: shareOfSong(match).exp,
          youtube_url: d.youtube_url || match?.youtube_url || null,
        });
        E.items.push(row);
        await attachShareSheet(row);
        added += 1;
      }
      paintItems(); renderShare();
      toast(`${added}곡을 콘티에 넣었습니다. 순서와 Key를 확인해 주세요.`);
      btn.textContent = '콘티에 넣었습니다';
    } catch (err) {
      btn.disabled = false;
      toast(`넣지 못했습니다: ${err.message}`, 'err');
    }
  }

  // ---------------------------------------------------------------- Key 도우미
  function renderKeyHelp() {
    const first = E.items.find((it) => it.song_key);
    const key = first?.song_key || 'G';
    const rows = chordSet(key);
    keyHelp.innerHTML = `
      <p class="small"><b>${esc(key)}</b> 기준 코드</p>
      <div class="chordline">${rows.map((c) => `<button type="button" data-help-chord="${esc(c.chord)}">${esc(c.deg)} ${esc(c.chord)}</button>`).join('')}</div>
      <p class="small muted">곡 카드의 − / + 는 반음씩 옮깁니다. 원키가 있으면 차이를 도수(장2도 등)로 보여 줍니다.</p>`;
    keyHelp.querySelectorAll('[data-help-chord]').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.helpChord); toast(`${b.dataset.helpChord} 복사`); } catch { toast(b.dataset.helpChord); }
    }));
  }
  renderKeyHelp();
}
