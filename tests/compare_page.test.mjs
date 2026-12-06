// 徽章改革比對頁（compare/）真 DOM 測試
//
// 用戶 2026-12-06：「總的來說變成3大分頁 舊 新 比較」
// 呢個 test 用 esbuild + jsdom 真係執行 compare/main.js，驗：
//   1. 3 個分頁、預設「舊」
//   2. 6 個支部掣、統計數字（身高／胸章／袖章／衫腳）
//   3. 畫布真係有出圖
//   4. 切去「比對」：舊邊有圖、新邊明確標「未提供」（唔會用舊規則扮新）
//   5. 切去「新」：講明等用戶提供，唔會自己設計
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

// jsdom 係可選測試工具（本機：npm i --no-save jsdom）。CI 冇裝就跳過 DOM 部分，
// 但 rulesets／compareBadges 嘅純邏輯照測（唔會靜靜雞全綠當過）。
let JSDOM = null;
try {
  ({ JSDOM } = await import('jsdom'));
} catch {
  JSDOM = null;
}
const needDom = { skip: JSDOM ? false : '未安裝 jsdom（npm i --no-save jsdom）' };

const ROOT = new URL('..', import.meta.url).pathname;

// 純邏輯測試用：Node 冇相對路徑 fetch，補一個讀本機檔嘅 shim。
// （只喺未有任何 fetch 或者係 Node 預設 fetch 時才覆蓋，唔影響 jsdom window.fetch。）
if (!globalThis.__scoutFetchShim) {
  globalThis.__scoutFetchShim = true;
  globalThis.fetch = async (url) => {
    const s = String(url);
    const p = s.startsWith('../') ? s.slice(3) : s.startsWith('./') ? `compare/${s.slice(2)}` : s;
    try {
      const body = readFileSync(ROOT + p, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(body) };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
}
const CACHE = `${ROOT}.cache/cmp-test.js`;

let bundled = false;
async function bundle() {
  if (bundled) return;
  await build({
    entryPoints: [`${ROOT}compare/main.js`],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    outfile: CACHE,
    logLevel: 'error',
  });
  bundled = true;
}

async function boot() {
  if (!JSDOM) throw new Error('jsdom 未安裝');
  await bundle();
  const html = readFileSync(`${ROOT}compare/index.html`, 'utf8').replace('<script type="module" src="./main.js"></script>', '');
  const dom = new JSDOM(html, { url: 'http://localhost/compare/index.html', pretendToBeVisual: true, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async (url) => {
    const s = String(url);
    const p = s.startsWith('../') ? s.slice(3) : s.startsWith('./') ? `compare/${s.slice(2)}` : s;
    try {
      const body = readFileSync(ROOT + p, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(body) };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
  const ops = [];
  window.HTMLCanvasElement.prototype.getContext = () => ({
    setTransform() {},
    fillRect() {
      ops.push('fill');
    },
    drawImage() {
      ops.push('draw');
    },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  });
  window.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  window.devicePixelRatio = 1;
  Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', { get: () => 400 });
  Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { get: () => 600 });
  window.eval(readFileSync(CACHE, 'utf8'));
  await new Promise((r) => setTimeout(r, 700));
  return { window, doc: window.document, ops };
}

test('比對頁：3 個分頁（舊／新／比較），預設揀「舊」', needDom, async () => {
  const { doc } = await boot();
  const tabs = [...doc.querySelectorAll('nav button')].map((b) => b.dataset.tab);
  assert.deepEqual(tabs, ['old', 'new', 'cmp']);
  assert.equal(doc.querySelector('nav button[aria-selected="true"]').dataset.tab, 'old');
  assert.equal(doc.getElementById('panel-old').dataset.active, 'true');
});

test('比對頁：舊制 6 個支部掣、統計數字真確、畫布有出圖', needDom, async () => {
  const { doc, ops } = await boot();
  assert.equal(doc.querySelectorAll('#ctl-section-old button').length, 6);
  const stat = doc.getElementById('stat').textContent;
  assert.match(stat, /身高：155 cm/);
  assert.match(stat, /衫腳高度：80 cm（褲腰）/);
  assert.ok(ops.includes('draw'), '畫布要真係畫過');
  assert.equal(doc.getElementById('msg').hidden, true, '唔應該卡喺「載入中」');
});

test('比對頁：「新」頁有新建議（2026-12-01 工作小組簡報）', needDom, async () => {
  const { doc } = await boot();
  doc.querySelector('[data-tab="new"]').click();
  await new Promise((r) => setTimeout(r, 1600));
  // 新頁要真係出 3D 圖（唔再係「等提供」靜態字）
  assert.equal(doc.getElementById('cv-new-one-wrap').dataset.empty ?? 'false', 'false', '新頁要有圖');
  const txt = doc.getElementById('new-status').textContent;
  assert.match(txt, /童軍 · 新建議/);
  assert.match(txt, /左袖 6 行/);
  assert.match(txt, /紅字/);
  assert.match(doc.getElementById('chip-meta-new').textContent, /新建議/);
  // 6 個支部全部出得圖（真實 fetch 讀檔）
  const { figureOf: fo } = await import('../compare/rulesets.js');
  for (const sec of ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader']) {
    const r = await fo('new', sec, 'boy');
    assert.equal(r.status, 'ok', `新規則要有 ${sec}`);
  }
});

test('比對頁：深資可以有兩種釘法（1×4 簡報／2×2 現行）', needDom, async () => {
  const { doc } = await boot();
  doc.querySelector('[data-tab="new"]').click();
  await new Promise((r) => setTimeout(r, 1000));
  const { loadRulesOf: lr, variantsOf: vo, applyVariant: av } = await import('../compare/rulesets.js');
  const rules = await lr('new', 'venture');
  const alts = vo(rules);
  assert.equal(alts.length, 1, '深資要有一個替代釘法');
  assert.equal(alts[0].id, 'legacy2x2');
  assert.equal(alts[0].count, 4, '段章×2（項目／服務）＋金帶×2');
  const a = av(rules, 'legacy2x2');
  const st = a.badges.find((b) => b.id === 'stageProject');
  const ol = rules.badges.find((b) => b.id === 'stageProject');
  assert.notEqual(JSON.stringify(st.anchor), JSON.stringify(ol.anchor), '2×2 版本 anchor 要唔同');
});

test('比對頁：「比較」頁新舊兩邊都出圖，並列出差異', needDom, async () => {
  const { doc } = await boot();
  doc.querySelector('[data-tab="cmp"]').click();
  await new Promise((r) => setTimeout(r, 1800));
  assert.equal(doc.getElementById('panel-cmp').dataset.active, 'true');
  assert.equal(doc.getElementById('cv-old-wrap').dataset.empty, 'false', '舊邊要有圖');
  assert.equal(doc.getElementById('cv-new-wrap').dataset.empty, 'false', '新邊要有圖');
  const note = doc.getElementById('cmp-note');
  assert.equal(note.hidden, true, '兩邊都有圖就唔應該顯示「未提供」提示');
  const table = doc.getElementById('cmp-table');
  assert.ok(table, '要有差異表');
  assert.match(table.textContent, /移位|新增|移除|相同/);
});

test('比對頁：舊制每個支部 × 男女都出得圖（12 個組合）', async () => {
  const { figureOf, SECTIONS } = await import('../compare/rulesets.js');
  const origFetch = globalThis.fetch;
  // 只處理「搵到檔」嘅情況；搵唔到會 throw，由 rulesets.js 自己 catch（見 loadRulesOf）
  globalThis.fetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => JSON.parse(readFileSync(ROOT + String(url).replace('../', ''), 'utf8')),
  });
  try {
    for (const [id] of SECTIONS) {
      for (const gender of ['boy', 'girl']) {
        const r = await figureOf('old', id, gender, { uniform: id === 'leader' ? 'u3' : null });
        assert.equal(r.status, 'ok', `${id}/${gender}`);
        assert.ok(r.fig.counts.torso > 0, `${id}/${gender} 要有胸章`);
        assert.ok(r.fig.tris.length > 3000, `${id}/${gender} 幾何`);
      }
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('比較：兩套規則逐章差異（用假新規則驗算，唔靠真新規則）', async () => {
  const { compareBadges } = await import('../compare/rulesets.js');
  const oldB = [
    { id: 'troop', key: 'troop', mount: 'torso', w: 9, h: 2.2, x: 0, y: 120 },
    { id: 'membership', key: 'membership', mount: 'torso', w: 4, h: 4, x: 8.6, y: 102.5 },
    { id: 'patrol', key: 'patrol', mount: 'r', w: 3, h: 3, u: 0, v: 15 },
  ];
  const newB = [
    { id: 'troop', key: 'troop', mount: 'torso', w: 10, h: 2.4, x: 0, y: 118 }, // 改尺寸＋位置
    { id: 'membership', key: 'membership', mount: 'torso', w: 4, h: 4, x: 8.6, y: 102.5 }, // 冇變
    { id: 'newBadge', key: 'newBadge', mount: 'l', w: 3.5, h: 3.5, u: 0, v: 6 }, // 新增
  ];
  const d = compareBadges(oldB, newB);
  assert.equal(d.same, 1, '一個冇變');
  assert.deepEqual(
    d.changed.map((c) => c.id),
    ['troop'],
  );
  assert.ok(d.changed[0].diffs.size && d.changed[0].diffs.pos);
  assert.deepEqual(
    d.onlyOld.map((b) => b.id),
    ['patrol'],
  );
  assert.deepEqual(
    d.onlyNew.map((b) => b.id),
    ['newBadge'],
  );
});
