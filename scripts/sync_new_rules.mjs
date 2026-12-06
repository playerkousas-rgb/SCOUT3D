#!/usr/bin/env node
/**
 * 將 `compare/rules-new/*.json` 複製去 `public/rules-new/*.json`（build 前跑）— v30 · © SCOUT SYSTEM
 *
 * 點解要抄：`compare/` 唔會入 `dist`，而 app 嘅「三格比較」要喺生產環境讀得到新建議規則。
 * 點解唔用 `import()` 打包：6 份合計 0.74 MB（minified），打包入 bundle 會令第一次載入變慢，
 *   而且規則係按支部用，睇邊個先 fetch 邊個更實際。放 `public/` 由 fetch 讀，瀏覽器 cache 照用。
 * dist 體積上限已由 5 MB 調去 6.5 MB（2026-12-06 用戶指示「超過 5MB 也可以」），
 *   見 `scripts/guard.mjs` 嘅 `DIST_LIMIT` 同 `docs/01-slim.md`。
 *
 * **`compare/rules-new/` 仍然係唯一真相來源**（`npm run check` 守嗰邊）。
 * 唔准手改 `public/rules-new/`：每次 build 都會被覆蓋。
 *
 * 用法：node scripts/sync_new_rules.mjs [--check]
 *   --check：只檢查兩邊一唔一致（CI／測試用，唔寫檔）
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';


const ROOT = new URL('..', import.meta.url);
const SRC = new URL('compare/rules-new/', ROOT);
const OUT = new URL('public/rules-new/', ROOT);

const FILES = readdirSync(SRC).filter((f) => f.endsWith('.json'));
const outName = (f) => f;
const checkOnly = process.argv.includes('--check');

if (!checkOnly) mkdirSync(OUT, { recursive: true });

/** 讀來源 → minified（解析失敗照抄原文，唔好靜靜跳過） */
function bytesOf(f) {
  const raw = readFileSync(new URL(f, SRC), 'utf8');
  let min;
  try {
    min = Buffer.from(JSON.stringify(JSON.parse(raw)));
  } catch {
    min = Buffer.from(raw);
  }
  return min;
}

let changed = 0;
let bad = 0;
for (const f of FILES) {
  const want = bytesOf(f);
  const outUrl = new URL(outName(f), OUT);
  const have = existsSync(outUrl) ? readFileSync(outUrl) : null;
  if (have && have.equals(want)) continue;
  if (checkOnly) {
    bad += 1;
    console.error(`✗ public/rules-new/${outName(f)} 同 compare/rules-new/${f} 唔一致（跑 node scripts/sync_new_rules.mjs）`);
    continue;
  }
  writeFileSync(outUrl, want);
  changed += 1;
}

// 反向：public/rules-new 有殘留舊檔（來源已經冇咗）→ 報警
if (!checkOnly && existsSync(OUT)) {
  const want = new Set(FILES.map(outName));
  for (const f of readdirSync(OUT)) {
    if ((f.endsWith('.json') || f.endsWith('.json.gz')) && !want.has(f)) {
      console.warn(`⚠ public/rules-new/${f} 喺 compare/rules-new 已經冇咗，請刪除（免得有人誤用）`);
    }
  }
}

if (checkOnly) {
  if (bad) process.exit(1);
  console.log(`✓ public/rules-new/ 同 compare/rules-new/ 一致（${FILES.length} 份）`);
} else {
  console.log(changed ? `✓ 同步咗 ${changed} 份新建議規則 → public/rules-new/` : `✓ public/rules-new/ 已經係最新（${FILES.length} 份）`);
}
