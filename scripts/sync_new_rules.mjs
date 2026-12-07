#!/usr/bin/env node
/**
 * 將 `compare/rules-new/*.json` 同步去 `public/rules-new/*.json`（build 前跑）— v3 · © SCOUT SYSTEM
 *
 * 為咩要抄：`compare/` 唔會入 `dist`，但 app 嘅「建議」同「比較」分頁要喺生產環境讀到新建議規則。
 * 為咩唔用 gzip：試過（0.74 MB → 0.15 MB），但要處理 `DecompressionStream` 兼容、
 *   server 自動解壓（Content-Encoding）、舊機 fallback，而 guard 仲會當 `.gz` 係垃圾檔。
 *   為咗省 0.6 MB 換一堆兼容風險唔值 —— 所以直接放 minified JSON（0.74 MB），
 *   dist 上限由 5 MB 調去 6 MB（用戶自己定嘅上限，講明校服改革期間可以加）。
 *   如果將來真要省，先睇 `npm run guard` 嘅 S7 餘裕。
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

/** 讀來源 → minified → gzip（解析失敗照抄原文，唔好靜靜跳過） */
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
    if (!want.has(f)) console.warn(`⚠ public/rules-new/${f} 喺 compare/rules-new 已經冇咗，請刪除`);
  }
}

if (checkOnly) {
  if (bad) process.exit(1);
  // 順便驗證解返做 JSON（唔好出現「抄壞咗但冇人知」）
  for (const f of FILES) {
    const raw = readFileSync(new URL(outName(f), OUT), 'utf8');
    const obj = JSON.parse(raw);
    if (!obj?.badges) {
      console.error(`✗ public/rules-new/${outName(f)} 解壓之後冇 badges`);
      process.exit(1);
    }
  }
  console.log(`✓ public/rules-new/ 同 compare/rules-new/ 一致（${FILES.length} 份）`);
} else {
  console.log(changed ? `✓ 同步咗 ${changed} 份新建議規則 → public/rules-new/` : `✓ public/rules-new/ 已經係最新（${FILES.length} 份）`);
}
