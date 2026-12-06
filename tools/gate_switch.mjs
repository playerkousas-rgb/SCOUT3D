#!/usr/bin/env node
/**
 * 準入白名單開關（2026-12-06 用戶指示：「事急從權，暫停白名單讓 APP 直連；但要開關，agent 處理就得」）
 *
 * 背景：`shell/index_v1.0.html` 嘅 `initStoreGate({ mode })` 控制準入白名單（ADR-0026／SG19）。
 *   · `entry-gate` ＝ 正式設定：只准由 APP STORE／圖書館派發入嚟、或已加主畫面
 *   · `open`       ＝ 臨時開放：任何來源直打網址都入得（制服改革期間俾多啲人了解）
 *
 * 點解要開關而唔係直接改死：改革期完結要收返，唔想下次憑記憶改。
 *   呢個工具係**唯一**改 `mode` 嘅地方，狀態寫喺 `gate.state.json`：
 *   `node tools/gate_switch.mjs`        睇現時狀態
 *   `node tools/gate_switch.mjs open`   暫時開放（公眾直連）
 *   `node tools/gate_switch.mjs close`  收返做 entry-gate（正式白名單）
 *
 * 唔會改 `public/store_gate_v1.0.js`：呢個檔係真理倉 `templates/vercel/store_gate_v1.0.js`
 * 原封不動抄入，SHA-256 由 `tests/whitelist.test.mjs` 鎖住。開關只改**設定**（shell）唔改**邏輯**（閘門）。
 *
 * 改完會自動跑 `scripts/sync_index_v1.0.mjs` 重新產生根目錄 `index.html`。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url);
const rd = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const wr = (p, s) => writeFileSync(new URL(p, ROOT), s);
const SHELL = 'shell/index_v1.0.html';
const STATE = 'gate.state.json';
const GATE_JS = 'public/store_gate_v1.0.js';
const MODES = ['open', 'close'];

/** 由 shell 讀返現時 mode */
function currentMode(shell = rd(SHELL)) {
  const m = shell.match(/mode:\s*'([a-z-]+)'/);
  return m ? m[1] : null;
}

/** 由 git 取返 main 上面嘅原有設定（收返做正式時用返原本嘅值，唔靠自己默寫） */
function originalMode() {
  try {
    const raw = execFileSync('git', ['show', 'main:shell/index_v1.0.html'], { cwd: new URL('.', ROOT), encoding: 'utf8' });
    const m = raw.match(/mode:\s*'([a-z-]+)'/);
    return m ? m[1] : 'entry-gate';
  } catch {
    return 'entry-gate';
  }
}

function setMode(next) {
  const shell = rd(SHELL);
  const now = currentMode(shell);
  if (now === next) {
    console.log(`已經係 ${next}，冇改動。`);
    return false;
  }
  // 只換 mode 嗰一行，其餘設定（portalIds／silentPortalIds／allowStandalone…）一個字都唔郁
  const out = shell.replace(/(mode:\s*')([a-z-]+)(')/, `$1${next}$3`);
  if (out === shell) throw new Error('搵唔到 mode 設定行，冇改到（檢查 shell/index_v1.0.html）');
  wr(SHELL, out);
  // 順手更新狀態檔（記錄幾時、由咩改做咩）
  const state = {
    mode: next,
    changedAt: new Date().toISOString(),
    note:
      next === 'open'
        ? '制服改革期間臨時開放：任何來源直打網址都入得。要收返就 node tools/gate_switch.mjs close'
        : '正式設定：只准由 APP STORE／圖書館派發或已加主畫面入嚟。',
  };
  wr(STATE, `${JSON.stringify(state, null, 2)}\n`);
  return true;
}

const arg = process.argv[2];
if (arg && !MODES.includes(arg)) {
  console.error(`唔認識嘅模式：${arg}\n用法：node tools/gate_switch.mjs [open|close]`);
  process.exit(1);
}

if (!arg) {
  const shell = rd(SHELL);
  const cur = currentMode(shell);
  const orig = originalMode();
  const sha = createHash('sha256').update(rd(GATE_JS)).digest('hex');
  console.log('準入白名單現時狀態');
  console.log(`  模式（shell/${SHELL.split('/')[1]}）：${cur}`);
  console.log(`  main 上面嘅正式設定：${orig}`);
  console.log(`  判斷：${cur === orig ? '正式（未開放）' : '⚠️ 臨時開放中 — 公眾可以直接打網址入嚟'}`);
  console.log(`  閘門程式 SHA-256：${sha}`);
  if (existsSync(new URL(STATE, ROOT))) {
    const st = JSON.parse(rd(STATE));
    console.log(`  上次切換：${st.changedAt} → ${st.mode}`);
  }
  console.log('\n  node tools/gate_switch.mjs open    暫時開放（公眾直連）');
  console.log('  node tools/gate_switch.mjs close   收返做 entry-gate（正式白名單）');
  process.exit(0);
}

const next = arg === 'open' ? 'open' : originalMode();
if (!setMode(next)) process.exit(0);
// 重新產生根目錄 index.html（版本化源檔 → 出貨檔）
execFileSync(process.execPath, ['scripts/sync_index_v1.0.mjs'], { cwd: new URL('.', ROOT), stdio: 'inherit' });
console.log(`✓ 已切換做 ${next}${next === 'open' ? '（臨時開放：公眾可以直接打網址）' : '（正式白名單）'}`);
