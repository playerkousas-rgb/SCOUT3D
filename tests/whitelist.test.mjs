// SCOUT3D 準入白名單（store_gate v1.0 / SG1–SG19）— © SCOUT SYSTEM
// 真理倉 playerkousas-rgb/readme docs/50、docs/51；閘門檔由 templates/vercel/store_gate_v1.0.js 原封不動抄入 public/。
import test from 'node:test';
import { uiSource } from './_source.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const gateSrc = read('../public/store_gate_v1.0.js');
const shell = read('../shell/index_v1.0.html');
const generated = read('../index.html');
const app = uiSource();
const i18n = read('../src/i18n.jsx');
const css = read('../src/styles.css');
const manifest = JSON.parse(read('../public/manifest.webmanifest'));

// 真理倉模板 v1.0 嘅 SHA-256；改咗一個字都要重新由模板同步，唔好喺子 repo 自己改邏輯。
const GATE_SHA256 = '5b222329392bc901482688b8a9296a4bf0488a929fe8b481a656cd915b5c6162';

const cjs = { exports: {} };
vm.runInNewContext(gateSrc, { URL, module: cjs, exports: cjs.exports });
const Gate = cjs.exports;

function headConfig(html) {
  const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const charset = head.search(/<meta charset="UTF-8"\s*\/?>/);
  const src = head.indexOf('<script src="/store_gate_v1.0.js"></script>');
  const init = head.indexOf('initStoreGate({');
  const title = head.indexOf('<title>');
  assert.ok(charset >= 0 && charset < src, 'charset 要喺 gate script 前面');
  assert.ok(src > 0 && src < init, '先載入 /store_gate_v1.0.js，再呼叫 initStoreGate');
  assert.ok(init > 0 && init < title, 'initStoreGate 要喺 <title> 之前（唔好等 DOMContentLoaded）');
  const literal = head.match(/initStoreGate\((\{[\s\S]*?\})\);/)?.[1];
  assert.ok(literal, 'head 有 initStoreGate({...}) 設定');
  // vm 出嚟嘅物件屬另一個 realm，deepEqual 要轉返普通物件。
  return { head, options: JSON.parse(vm.runInNewContext(`JSON.stringify(${literal})`)) };
}

const { head, options } = headConfig(shell);
// 2026-12-06 用戶指示：制服改革期間可以暫時開放直連（tools/gate_switch.mjs）。
// 除 mode 之外，其餘設定任何時候都要同 SG19 標準一致 —— 開放唔等於可以亂改閘門。
const EXPECTED_BASE = {
  appKey: 'scout3d',
  portalIds: ['appstore'],
  silentPortalIds: ['library'],
  allowStandalone: true,
  autoRedirectSeconds: 0,
};
const GATE_OPEN = options.mode === 'open';
const EXPECTED = { appKey: 'scout3d', mode: GATE_OPEN ? 'open' : 'entry-gate', ...EXPECTED_BASE };
delete EXPECTED.mode;
Object.assign(EXPECTED, { mode: GATE_OPEN ? 'open' : 'entry-gate' });

test('store_gate_v1.0.js 同真理倉模板一字不差（public/ 係 Vercel 實際發佈根目錄）', () => {
  assert.equal(createHash('sha256').update(gateSrc).digest('hex'), GATE_SHA256);
  assert.equal(Gate.VERSION, 'v1.0');
  assert.ok(!head.includes('scoutappstore.vercel.app'), '唔准喺子 App 寫死主站網址');
  assert.ok(!head.includes('scout-circulars.vercel.app'), '唔准喺子 App 寫死圖書館網址');
});

test('shell 同產生嘅 index.html 都用 SG19 標準設定，兩邊一致', () => {
  // mode 只准 entry-gate（正式）或 open（經開關工具臨時開放）；其餘設定一律唔准改
  assert.ok(['entry-gate', 'open'].includes(options.mode), `mode 唔合法：${options.mode}`);
  assert.deepEqual({ ...options, mode: undefined }, { ...EXPECTED_BASE, mode: undefined });
  const gen = headConfig(generated).options;
  assert.equal(gen.mode, options.mode, 'index.html 未 sync（跑 node scripts/sync_index_v1.0.mjs）');
  assert.deepEqual({ ...gen, mode: undefined }, { ...EXPECTED_BASE, mode: undefined });
  assert.match(generated, /<script src="\/store_gate_v1\.0\.js"><\/script>/);
});

test('開放唔等於開後門：任何模式都唔准加 allowedOrigins／寫死預覽網址', () => {
  assert.ok(!/allowedOrigins\s*:/.test(shell), '唔准加 allowedOrigins');
  assert.ok(!/e2b\.app|ngrok|localhost:4173/.test(shell), '唔准寫死預覽網址');
});

test('由 APP STORE 或圖書館（silent）入 → 放行；直打網址 → 攔截', () => {
  // 開放模式（mode: 'open'）下所有來源都放行，判定原因一律 'open'；
  // 正式模式（entry-gate）就照 SG1–SG19 逐項驗。兩種模式都唔准出現「本應放行但攔咗」。
  const why = (x) => (options.mode === 'open' ? 'open' : x);
  const fromStore = Gate.evaluateStoreGate(options, {
    referrer: 'https://scoutappstore.vercel.app/?app=scout3d',
    selfOrigin: 'https://scout3d-gamma.vercel.app',
  });
  assert.equal(fromStore.allowed, true);
  assert.equal(fromStore.reason, why('referrer-whitelist'));
  if (options.mode !== 'open') {
    assert.equal(fromStore.matchedPortalId, 'appstore');
    assert.equal(fromStore.grantSessionPass, true);
    assert.equal(fromStore.passKey, 'scout3d.store_pass');
  }

  const fromLibrary = Gate.evaluateStoreGate(options, {
    referrer: 'https://scout-circulars.vercel.app/',
    selfOrigin: 'https://scout3d-gamma.vercel.app',
  });
  assert.equal(fromLibrary.allowed, true);
  if (options.mode !== 'open') assert.equal(fromLibrary.matchedPortalId, 'library', '圖書館靜默放行但照報入口');

  const direct = Gate.evaluateStoreGate(options, {
    referrer: '',
    selfOrigin: 'https://scout3d-gamma.vercel.app',
  });
  if (options.mode === 'open') {
    // 臨時開放：直打網址都要放行（呢個就係開放嘅目的 —— 俾多啲人直接睇到）
    assert.equal(direct.allowed, true, 'mode: open 但直打網址仍然攔截');
    assert.equal(direct.reason, 'open');
  } else {
    assert.equal(direct.allowed, false);
    assert.equal(direct.reason, 'missing-whitelist-entry');
  }

  // F5/A9：前綴偽造唔可以當白名單 —— 呢條測嘅係「**唔會靠偽造**取得白名單待遇」。
  // 正式模式下偽造會被攔；開放模式下所有人本來就放行（reason: 'open'），
  // 所以關鍵係：唔准因為偽造而得到 referrer-whitelist 待遇。
  const spoof = Gate.evaluateStoreGate(options, {
    referrer: 'https://scoutappstore.vercel.app.evil.com/',
    selfOrigin: 'https://scout3d-gamma.vercel.app',
  });
  if (options.mode === 'open') {
    assert.equal(spoof.reason, 'open', '開放模式下唔准當偽造係白名單入口');
    assert.notEqual(spoof.matchedPortalId, 'appstore', '偽造前綴唔可以match appstore');
  } else {
    assert.equal(spoof.allowed, false);
  }
});

test('已加主畫面 PWA 同同分頁通行證照樣放行（SG2／SG7）', () => {
  // 開放模式下所有來源都放行，reason 會係 'open'；正式模式就照返原本嘅判定原因
  const why = (x) => (options.mode === 'open' ? 'open' : x);
  const standalone = Gate.evaluateStoreGate(options, { standalone: true, referrer: '' });
  assert.equal(standalone.allowed, true);
  assert.equal(standalone.reason, why('standalone-pwa'));

  const pass = Gate.evaluateStoreGate(options, {
    referrer: '',
    hasSessionPass: true,
    selfOrigin: 'https://scout3d-gamma.vercel.app',
  });
  assert.equal(pass.allowed, true);
  assert.equal(pass.reason, why('session-pass'));
  assert.equal(manifest.display, 'standalone');
});

test('SG18 讚好／收藏掣用 PORTAL_REGISTRY 出網址，雙語同步，唔寫死／唔直連 Supabase', () => {
  assert.match(app, /getAppStoreUrl\('scout3d'\)/);
  assert.match(app, /id="storeSupportTop"/);
  assert.match(app, /target="_blank"/);
  assert.match(app, /rel="noopener"/);
  assert.ok(!/scoutappstore\.vercel\.app|supabase|bump_(hearts|stars)/.test(app));
  for (const key of ['store.support', 'store.supportAria', 'store.supportTitle']) {
    assert.ok(i18n.includes(`'${key}'`), `${key} 要有雙語字串`);
  }
  assert.match(css, /\.support-btn\[hidden\]\s*\{\s*display:\s*none !important/);
  assert.match(css, /@media print\s*\{[^}]*\.support-btn/s);
  assert.equal(Gate.getAppStoreUrl('scout3d'), 'https://scoutappstore.vercel.app/?app=scout3d');
});
