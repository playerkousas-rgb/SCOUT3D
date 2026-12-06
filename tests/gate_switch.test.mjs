// 準入白名單開關（tools/gate_switch.mjs）— 2026-12-06
// 用戶指示：制服改革期間暫時開放直連，但要留低開關（agent 處理）。呢啲測試鎖住「開關唔可以說謊」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = new URL('..', import.meta.url);
const rd = (p) => readFileSync(new URL(p, ROOT), 'utf8');

const SHELL = rd('shell/index_v1.0.html');
const INDEX = rd('index.html');
const GATE_JS = rd('public/store_gate_v1.0.js');

const modeOf = (s) => (s.match(/mode:\s*'([a-z-]+)'/) ?? [])[1];

test('開關：shell 嘅 mode 只准 entry-gate 或 open', () => {
  const m = modeOf(SHELL);
  assert.ok(['entry-gate', 'open'].includes(m), `mode 唔合法：${m}`);
});

test('開關：根目錄 index.html 同 shell 嘅 mode 一致（sync 冇走漏）', () => {
  assert.equal(modeOf(INDEX), modeOf(SHELL), 'index.html 未 sync：跑 node scripts/sync_index_v1.0.mjs');
});

test('開關：mode 係 open 就要有 gate.state.json，而且兩者一致', () => {
  const m = modeOf(SHELL);
  if (m !== 'open') return; // 正式模式唔需要狀態檔
  const p = new URL('gate.state.json', ROOT);
  assert.ok(existsSync(p), "mode 開咗 open 但冇 gate.state.json（要經 npm run gate open）");
  const st = JSON.parse(readFileSync(p, 'utf8'));
  assert.equal(st.mode, 'open', 'gate.state.json 同 shell 唔一致');
  assert.ok(st.changedAt, 'gate.state.json 要記錄切換時間');
});

test('開關：閘門程式本體冇改過（真理倉模板 SHA-256）', () => {
  // 改咗一個字都要重新由 templates/vercel/store_gate_v1.0.js 同步，唔好喺子 repo 自己改邏輯
  assert.equal(
    createHash('sha256').update(GATE_JS).digest('hex'),
    '5b222329392bc901482688b8a9296a4bf0488a929fe8b481a656cd915b5c6162',
    'public/store_gate_v1.0.js 唔同基準；開關只准改 shell 嘅 mode，唔准改閘門邏輯',
  );
});

test('開關：唔准加 allowedOrigins／寫死預覽網址（開關只改 mode）', () => {
  assert.ok(!/allowedOrigins\s*:/.test(SHELL), 'shell 唔准有 allowedOrigins');
  assert.ok(!/e2b\.app|ngrok|localhost:4173/.test(SHELL), 'shell 唔准寫死預覽網址');
});

test('開關工具：有 npm run gate 而且檔案存在', () => {
  const pkg = JSON.parse(rd('package.json'));
  assert.ok(pkg.scripts.gate, 'package.json 要有 npm run gate');
  assert.ok(existsSync(new URL('tools/gate_switch.mjs', ROOT)), 'tools/gate_switch.mjs 唔見咗');
});
