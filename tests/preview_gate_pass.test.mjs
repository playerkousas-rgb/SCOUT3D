// SCOUT3D 預覽通行證（ADR-0030）— © SCOUT SYSTEM
// 只驗「注入正確」同「唔會漏入出貨檔」兩件事；白名單判定本身由 tests/whitelist.test.mjs 驗。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { injectPreviewPass, previewPassSnippet, PREVIEW_PASS_MARKER } from '../scripts/preview_gate_pass.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const html = read('../index.html');
const shell = read('../shell/index_v1.0.html');

test('通行證插喺 <meta charset> 之後、gate script 之前（initStoreGate 讀得到）', () => {
  const out = injectPreviewPass(html);
  const charset = out.indexOf('<meta charset="UTF-8"');
  const pass = out.indexOf(`data-${PREVIEW_PASS_MARKER}`);
  const gate = out.indexOf('<script src="/store_gate_v1.0.js"></script>');
  assert.ok(charset > 0, 'charset 仲喺度');
  assert.ok(pass > charset, '通行證唔可以插到 charset 前面（會亂碼）');
  assert.ok(pass > 0 && pass < gate, '通行證要早過閘門 script，先寫得入 sessionStorage');
});

test('重複注入唔會疊（preview 每次請求都跑一次）', () => {
  const once = injectPreviewPass(html);
  assert.equal(injectPreviewPass(once), once);
});

test('注入嘅 script 冇 </script> 之類會截斷 HTML 嘅內容', () => {
  const snippet = previewPassSnippet();
  assert.ok(snippet.startsWith('<script'));
  assert.ok(snippet.endsWith('</script>'));
  assert.equal(snippet.match(/<\/script>/g).length, 1, '只可以有一個收尾 tag');
  assert.ok(!/[\r\n]/.test(snippet), '要單行，唔好改動原檔排版');
  assert.match(snippet, /sessionStorage\.setItem\("scout3d\.store_pass",'1'\)/);
});

test('唔係 HTML（冇 <head>）就原樣返還，唔會搞爛其他回應', () => {
  assert.equal(injectPreviewPass('body{}'), 'body{}');
  assert.equal(injectPreviewPass(''), '');
  assert.equal(injectPreviewPass(null), null);
});

test('出貨檔案（index.html／shell／public）完全冇通行證碼', () => {
  for (const [label, src] of [
    ['index.html', html],
    ['shell/index_v1.0.html', shell],
  ]) {
    assert.ok(!src.includes(PREVIEW_PASS_MARKER), `${label} 唔應該有預覽通行證`);
    assert.ok(!/sessionStorage\.setItem\(\s*['"`]scout3d\.store_pass/.test(src), `${label} 唔應該寫通行證`);
  }
  // dist 有 build 過先驗（CI 未 build 時唔強制）
  const dist = new URL('../dist/index.html', import.meta.url);
  if (existsSync(dist)) {
    const txt = readFileSync(dist, 'utf8');
    assert.ok(!txt.includes(PREVIEW_PASS_MARKER), 'dist/index.html 有預覽通行證 = 出貨閘門被削弱');
  }
});

test('vite.config 有掛 plugin，而且係 apply: serve（build 唔會注入）', () => {
  const cfg = read('../vite.config.js');
  assert.match(cfg, /previewGatePass\(\)/);
  const plugin = read('../scripts/preview_gate_pass.mjs');
  assert.match(plugin, /apply:\s*'serve'/);
  assert.match(plugin, /configurePreviewServer/);
  // 閘門檔本身唔准改（SHA 由 whitelist 測試鎖住，呢度只做提示性檢查）
  const gate = read('../public/store_gate_v1.0.js');
  assert.ok(!gate.includes(PREVIEW_PASS_MARKER), '閘門模板唔可以夾帶預覽後門');
});
