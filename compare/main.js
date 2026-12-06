// SCOUT3D 徽章改革比對 — UI v1.0 · © SCOUT SYSTEM
//
// 3 個分頁：舊（已鎖定）／新（等用戶提供）／比對（兩者）
// 「舊」頁嘅數字 100% 嚟自現有規則 JSON ＋ badgeLayout，冇自己估任何嘢。
import { renderFigure } from './render.js';
import { SECTIONS, GENDERS, VIEWS, figureOf, compareBadges, loadRulesOf, variantsOf } from './rulesets.js';

const APP_VERSION = 'v1.0';
const LEADER_UNIFORMS = [
  ['u3', '編號 3／4'],
  ['u5', '編號 5 短褲'],
  ['u6', '編號 6 長褲'],
  ['u1', '編號 1 禮服'],
  ['u2', '編號 2 晚禮服'],
];

const state = {
  tab: 'old',
  variant: 'default',
  mode: 'demo', // demo = 示範成員（有考獲嘅章）；all = 全部可能位置
  section: 'scout',
  gender: 'boy',
  view: 'front',
  uniform: 'u3',
  fig: null,
  locked: null,
  newStatus: null,
};

/* ---------------- 載入 ---------------- */
async function loadLocked() {
  if (state.locked) return state.locked;
  try {
    const r = await fetch('./locked-old.json', { cache: 'force-cache' });
    state.locked = r.ok ? await r.json() : null;
  } catch {
    state.locked = null;
  }
  return state.locked;
}

/* ---------------- 出圖 ---------------- */
let raf = 0;
const scheduleDraw = () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(draw);
};

function drawOne(cv, fig, yaw, zoom = 1.06) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(160, Math.round(cv.clientWidth * dpr));
  const h = Math.max(240, Math.round(cv.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, w, h);
  if (!fig) return;
  const img = renderFigure(fig.tris, w, h, { yaw, height: fig.plan.height, zoom });
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  const id = octx.createImageData(w, h);
  id.data.set(img);
  octx.putImageData(id, 0, 0);
  ctx.drawImage(off, 0, 0);
}

function draw() {
  if (state.tab === 'old') {
    const cv = document.getElementById('cv');
    if (!cv) return;
    const yaw = VIEWS.find((v) => v[0] === state.view)[2];
    drawOne(cv, state.fig, yaw);
  } else if (state.tab === 'cmp') {
    for (const [side, cvId] of [
      ['old', 'cv-old'],
      ['new', 'cv-new'],
    ]) {
      const cv = document.getElementById(cvId);
      if (!cv) continue;
      const fig = state[`fig_${side}`];
      drawOne(cv, fig, VIEWS.find((v) => v[0] === state.view)[2]);
    }
  }
}

/* ---------------- UI 小工具 ---------------- */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null) n.setAttribute(k, v);
  }
  for (const kid of kids) if (kid) n.append(kid);
  return n;
}

function segButtons(host, items, current, onPick) {
  host.textContent = '';
  for (const [value, label] of items) {
    host.append(
      el('button', {
        type: 'button',
        'aria-pressed': String(value === current),
        text: label,
        onclick: () => onPick(value),
      }),
    );
  }
}

function syncControls(tab = state.tab) {
  for (const t of ['old', 'new', 'cmp']) {
    const sec = document.getElementById(`ctl-section-${t}`);
    if (!sec) continue;
    segButtons(sec, SECTIONS, state.section, (v) => {
      state.section = v;
      void refresh();
    });
    segButtons(document.getElementById(`ctl-gender-${t}`), GENDERS, state.gender, (v) => {
      state.gender = v;
      void refresh();
    });
    segButtons(
      document.getElementById(`ctl-view-${t}`),
      VIEWS.map(([v, l]) => [v, l]),
      state.view,
      (v) => {
        state.view = v;
        scheduleDraw();
      },
    );
    const mHost = document.getElementById(`ctl-mode-${t}`);
    if (mHost) {
      segButtons(
        mHost,
        [
          ['demo', '示範成員'],
          ['all', '全部位置'],
        ],
        state.mode,
        (v) => {
          state.mode = v;
          void refresh();
        },
      );
    }
    const uHost = document.getElementById(`ctl-uniform-${t}`);
    const row = document.getElementById(`row-uniform-${t}`);
    if (row) row.hidden = state.section !== 'leader';
    if (uHost && state.section === 'leader') {
      segButtons(uHost, LEADER_UNIFORMS, state.uniform, (v) => {
        state.uniform = v;
        void refresh();
      });
    }
  }
  const secName = SECTIONS.find((s) => s[0] === state.section)[1];
  const uniName = state.section === 'leader' ? ` · ${LEADER_UNIFORMS.find((u) => u[0] === state.uniform)[1]}` : '';
  const meta = `${secName} · ${state.gender === 'boy' ? '男' : '女'}${uniName}`;
  for (const id of ['chip-meta', 'chip-meta-cmp']) {
    const n = document.getElementById(id);
    if (n) n.textContent = meta;
  }
  void tab;
}

function renderStats(fig, locked) {
  const host = document.getElementById('stat');
  if (!host) return;
  host.textContent = '';
  const meta = locked?.sections?.[state.section]?.genders?.[state.gender]?.body;
  const rows = [
    ['身高', `${fig.plan.height} cm`],
    ['胸章', `${fig.counts.torso} 個`],
    ['袖章', `${fig.counts.sleeve} 個`],
    ['衫腳高度', meta ? `${meta.shirtBox.y} cm（褲腰）` : '—'],
  ];
  for (const [k, v] of rows) {
    const line = el('div', { class: 'stat' });
    line.append(el('span', { text: `${k}：` }), el('b', { text: v }));
    host.append(line);
  }
}

/**
 * 「示範成員」嘅已考獲清單：三選一揀第一個，其餘全部當有。
 * 目的係出一個「睇落似真人著住」嘅公仔，而唔係將全部可能位置疊埋一齊。
 */
function demoPicks(rules) {
  const out = {};
  for (const b of rules?.badges ?? []) {
    if (!b.id) continue;
    out[b.id] = b.choices?.length ? b.choices[0].id : 1;
  }
  return out;
}

/* ---------------- 新分頁：出圖 ＋ 釘法切換 ---------------- */
async function refreshNew() {
  const canvas = document.getElementById('cv-new-one');
  const chip = document.getElementById('chip-meta-new');
  const status = document.getElementById('new-status');
  const changes = document.getElementById('new-changes');
  const vRow = document.getElementById('row-variant');
  const vHost = document.getElementById('ctl-variant');
  if (!canvas) return;

  const rules = await loadRulesOf('new', state.section);
  // 釘法掣：呢個支部有 alternates 先顯示
  const alts = variantsOf(rules);
  if (vRow) vRow.hidden = alts.length === 0;
  if (vHost && alts.length) {
    const items = [['default', '簡報建議'], ...alts.map((a) => [a.id, a.zh])];
    segButtons(vHost, items, state.variant, (v) => {
      state.variant = v;
      void refresh();
    });
  }

  const uniform = state.section === 'leader' ? state.uniform : null;
  const picks = state.mode === 'demo' ? demoPicks(rules) : null;
  const got = await figureOf('new', state.section, state.gender, { uniform, variant: state.variant, picks });
  if (got.status !== 'ok') {
    if (status) {
      status.textContent = '';
      status.append(el('div', { class: 'empty-note' }, el('b', { text: '等你的新建議' })));
    }
    return;
  }
  state.fig_new = got.fig;
  drawOne(canvas, got.fig, state.view);
  if (chip) chip.textContent = got.label;

  // 摘要：行數、紅字改動、缺件
  if (status) {
    status.textContent = '';
    const rows = rules?.proposal?.rows ?? [];
    const head = el('div', { class: 'empty-note' }, el('b', { text: `${rules?.section?.zh ?? ''} · 新建議` }));
    status.append(head);
    if (rows.length) {
      status.append(el('div', { class: 'stat', text: `左袖 ${rows.length} 行：${rows.map((r) => `${r.zh}${r.max ? `（最多 ${r.max}）` : ''}`).join('、')}` }));
    }
    const v = (rules?.proposal?.changed ?? []).filter((c) => c.red);
    if (v.length) {
      const list = el('div');
      list.append(el('div', { class: 'stat' }, el('b', { text: '紅字（新增或移位）' })));
      for (const c of v) list.append(el('div', { class: 'stat', text: `· ${c.zh}（第 ${(c.pages ?? []).join('、')} 頁）` }));
      status.append(list);
    }
    const miss = rules?.proposal?.missing ?? [];
    if (miss.length) {
      const list = el('div');
      list.append(el('div', { class: 'stat' }, el('b', { text: '未提供（pending）' })));
      for (const m of miss) list.append(el('div', { class: 'stat', text: `· ${m.zh} — ${m.pendingReason?.zh ?? ''}` }));
      status.append(list);
    }
    const sv = rules?.proposal?.stageVariants;
    if (sv) {
      status.append(el('div', { class: 'stat', text: `釘法：${sv.A.zh} ／ ${sv.B.zh}（${sv.whenB.zh}）` }));
    }
  }
  if (changes) changes.textContent = '';
}

/* ---------------- 比對 ---------------- */
async function refreshCompare() {
  const host = document.getElementById('cmp-table');
  const note = document.getElementById('cmp-note');
  if (!host) return;
  host.textContent = '';
  const uniform = state.section === 'leader' ? state.uniform : null;
  // 兩邊用同一個「示範成員」清單，否則舊制 93 個章 vs 新建議 24 個章，比唔到
  const newRules = await loadRulesOf('new', state.section);
  const picks = state.mode === 'demo' && newRules ? demoPicks(newRules) : null;
  const [oldR, newR] = await Promise.all([
    figureOf('old', state.section, state.gender, { uniform, picks }),
    figureOf('new', state.section, state.gender, { uniform, picks }),
  ]);
  state.fig_old = oldR.status === 'ok' ? oldR.fig : null;
  state.fig_new = newR.status === 'ok' ? newR.fig : null;
  document.getElementById('cv-old-wrap').dataset.empty = String(!state.fig_old);
  document.getElementById('cv-new-wrap').dataset.empty = String(!state.fig_new);
  if (note) {
    note.hidden = !!(oldR.status === 'ok' && newR.status === 'ok');
    note.textContent = newR.status === 'ok' ? '' : '新建議未提供 — 只有舊制一邊';
  }
  if (oldR.status === 'ok' && newR.status === 'ok') {
    const d = compareBadges(oldR.fig.badges, newR.fig.badges);
    const table = el('table');
    table.append(
      el(
        'thead',
        {},
        el('tr', {}, el('th', { text: '章' }), el('th', { text: '舊' }), el('th', { text: '新' }), el('th', { text: '差異' })),
      ),
    );
    const body = el('tbody');
    const fmt = (b) => (b ? `${b.w}×${b.h}${b.mount === 'torso' ? ` @(${b.x}, ${b.y})` : ` @(${b.u}, ${b.v})`}` : '—');
    for (const c of d.changed) {
      body.append(
        el(
          'tr',
          { class: 'chg' },
          el('td', { text: c.id }),
          el('td', { text: fmt(oldR.fig.badges.find((b) => (b.key ?? b.id) === c.key)) }),
          el('td', { text: fmt(newR.fig.badges.find((b) => (b.key ?? b.id) === c.key)) }),
          el('td', { text: Object.keys(c.diffs).join('、') }),
        ),
      );
    }
    for (const b of d.onlyOld)
      body.append(
        el(
          'tr',
          { class: 'removed' },
          el('td', { text: b.id }),
          el('td', { text: fmt(b) }),
          el('td', { text: '—' }),
          el('td', { text: '取消' }),
        ),
      );
    for (const b of d.onlyNew)
      body.append(
        el(
          'tr',
          { class: 'added' },
          el('td', { text: b.id }),
          el('td', { text: '—' }),
          el('td', { text: fmt(b) }),
          el('td', { text: '新增' }),
        ),
      );
    table.append(body);
    host.append(
      el('p', {
        class: 'stat',
        text: `未變 ${d.same} 個 · 改動 ${d.changed.length} · 取消 ${d.onlyOld.length} · 新增 ${d.onlyNew.length}`,
      }),
    );
    host.append(table);
  }
  scheduleDraw();
}

/* ---------------- 主流程 ---------------- */
async function refresh() {
  syncControls();
  if (state.tab === 'old') {
    const msg = document.getElementById('msg');
    try {
      if (msg) {
        msg.hidden = false;
        msg.textContent = '載入中…';
      }
      const locked = await loadLocked();
      const uniform = state.section === 'leader' ? state.uniform : null;
      const got = await figureOf('old', state.section, state.gender, { uniform });
      if (got.status !== 'ok') throw new Error(got.label);
      state.fig = got.fig;
      renderStats(got.fig, locked);
      if (msg) msg.hidden = true;
      scheduleDraw();
    } catch (e) {
      if (msg) {
        msg.hidden = false;
        msg.textContent = `出圖失敗：${e.message}`;
      }
    }
  } else if (state.tab === 'new') {
    await refreshNew();
  } else {
    await refreshCompare();
  }
}

function switchTab(name) {
  state.tab = name;
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const p of document.querySelectorAll('.panel')) p.dataset.active = String(p.id === `panel-${name}`);
  syncControls(name);
  void refresh();
}

function boot() {
  for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => switchTab(b.dataset.tab));
  document.getElementById('ver').textContent = `SCOUT3D ${APP_VERSION} · 舊制已鎖定 2026-12-06`;
  void refresh();
  window.addEventListener('resize', scheduleDraw);
}

boot();
