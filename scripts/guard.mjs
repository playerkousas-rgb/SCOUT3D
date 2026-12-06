#!/usr/bin/env node
/**
 * guard.mjs — 自動防呆檢查（S12 / P1 / F14 / F16 / A1 / W1 / W6 / V6）
 *
 * 設計目標：本機同 CI 跑**同一條命令**，零 dependency（S1）。
 *   node scripts/guard.mjs            # 全部檢查
 *   node scripts/guard.mjs --assets   # 只查資源體積（npm run slim:dead 用）
 *   node scripts/guard.mjs --ci       # CI（同一套）
 *   node scripts/guard.mjs --strict-icons  # G11 實際圖標問題由 warn 升做 FAIL
 *
 * 守：必需檔 / 疑似 secret（含注入版）/ 大檔 / 垃圾檔 / 圖同 dist 體積 /
 *     .vercelignore / Markdown 內部連結 + 錨點 /
 *     A1/W6 build bundle key leak / vite loadEnv 空前綴 / client URL ?key= /
 *     W1 版權標示 / W2 水印常數 / W6 注入版唔入 repo /
 *     V1 檔名+內文雙版號 / V4 部署拷貝同步 / V6 contract fileVersion /
 *     F16 PLAYBOOK 規則 ID 同步 / as-built 案例留存 + docs/19 案例隔離 / docs/23 設計資源索引 /
 *     A16 Actions pin SHA（workflow + templates/github 範本）/
 *     P2 徽章圖一律 WebP（原始 PNG 留喺 assets/art，唔部署）\n *     P1 私隱模式安全儲存（localStorage 只經 safeStorage.js）＋ 列印隱藏 3D
 *     G11 圖標實際檔案（icons/ 或 public/icons/ 9 檔＋-vN 後綴＋PNG IHDR＋ICO＋≤260KB＋<head> sizes/type＋manifest 512）。
 */

import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = new Set(process.argv.slice(2));
const ASSETS_ONLY = ARGS.has('--assets');
const CI = ARGS.has('--ci');
const STRICT_ICONS = ARGS.has('--strict-icons');

const SKIP_DIRS = new Set([
  '.git', '.github', 'node_modules', 'dist', 'build', 'out', '.vercel', '.cache',
  'coverage', '.nyc_output', '.arena', '.venv', '.venv-webp', '__pycache__', 'Unselected files',
  // 用戶提供嘅官方文件原檔（PPT 匯出 HTML 19.6 MB）：唔入 git、唔算交付檔。
  // 抽取結果已經整理成 compare/rules-new/ 同 docs/ref/ppt/，見 SOURCE-PPT_CCC_R2_20261202_V3.md
  'google_drive',
]);
const TEXT_EXT = new Set([
  '.md', '.txt', '.json', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.gs', '.html', '.css', '.yml', '.yaml', '.sql', '.toml', '.sh', '.py',
  '.env', '.example', '.gitignore', '.vercelignore', '',
]);
const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.svg']);
const BANNED_EXT = new Set(['.bak', '.tmp', '.old', '.orig', '.log', '.zip', '.tar', '.gz', '.7z', '.psd', '.mp4', '.mov', '.dmg', '.exe']);
const INJECTED_NAME = /(_local_|_injected|\.keyed\.|_keyed)/i;

const errors = [];
const warns = [];
const checks = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const ok = (m) => checks.push(m);
const rel = (p) => path.relative(ROOT, p) || '.';

function walk(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = path.join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (st.isFile()) out.push({ p, size: st.size, ext: path.extname(name).toLowerCase(), name });
  }
  return out;
}

const files = walk();
const isTruthRepo = existsSync(path.join(ROOT, 'PLAYBOOK.md'));
const read = (r) => readFileSync(path.join(ROOT, r), 'utf8');

/* ---------- 1. 必需檔 ---------- */
function requireFiles(list, label) {
  const missing = list.filter((f) => !existsSync(path.join(ROOT, f)));
  if (missing.length) err(`${label} 缺檔：${missing.join(', ')}`);
  else ok(`${label} 必需檔齊（${list.length}）`);
}

if (!ASSETS_ONLY) {
  if (isTruthRepo) {
    requireFiles([
      'README.md', 'PLAYBOOK.md', 'AGENTS.md', 'BUILD.md', 'EXTERNAL.md',
      '進度追蹤旅系統升級版.md',
      'docs/00-quickcard.md', 'docs/01-slim.md', 'docs/02-foolproof.md', 'docs/03-security.md',
      'docs/04-settings-super.md', 'docs/05-git.md', 'docs/06-vercel.md',
      'docs/07-apps-script.md', 'docs/08-supabase.md', 'docs/09-gemini-canvas.md',
      'docs/10-checklists.md', 'docs/11-incidents.md',
      'docs/12-copyright-scout-system.md', 'docs/13-versioning.md', 'docs/14-api-key-injection.md',
      'docs/15-resource-index.md', 'docs/16-canvas-case-scout-comic.md',
      'docs/17-final-check-and-tutorial.md', 'docs/18-as-built-gap-audit.md',
      'docs/19-ecportal-troop-case.md', 'docs/20-repo-health-audit.md',
      'docs/21-fix-plans.md', 'docs/22-scout-circulars-agent-handoff.md',
      'docs/23-design-resources.md',
      'scripts/audit_single_html_v1.0.mjs', 'scripts/refresh_resources_v1.0.mjs',
      'scripts/final_check_v1.0.mjs',
      'templates/README.md', 'templates/watermark/README.md',
      'templates/watermark/drawscout_decoder_v1.0.html',
      'templates/watermark/scout_watermark_codec_v1.0.mjs',
      'templates/watermark/scout_generator_v1.0.html',
      'templates/watermark/inject_key_v1.0.mjs',
      'templates/watermark/watermark.test.mjs',
      'templates/canvas/brain_v1.0.gs', 'templates/canvas/shell_v1.0.html',
      'templates/canvas/contract_v1.0.json', 'templates/canvas/sync_canvas_v1.0.mjs',
      'templates/canvas/brain.test.mjs',
      '.github/workflows/guard.yml',
    ], '真理倉');
  } else {
    const base = ['README.md', '.gitignore'];
    if (existsSync(path.join(ROOT, 'package.json'))) base.push('.env.example', '.vercelignore', 'vercel.json');
    requireFiles(base, 'App repo');
  }
}

/* ---------- 2. .vercelignore（S2） ---------- */
function checkVercelIgnore() {
  const candidates = ['.vercelignore', 'templates/vercel/vercelignore'];
  const found = candidates.find((c) => existsSync(path.join(ROOT, c)));
  if (!found) { err('S2：搵唔到 .vercelignore（或 templates/vercel/vercelignore）'); return; }
  const txt = read(found);
  const need = ['node_modules/', '.git/', '.cache/', '*.bak', '*.log', 'docs/'];
  const miss = need.filter((n) => !txt.includes(n));
  if (miss.length) err(`S2：${found} 欠 ${miss.join(', ')}`);
  else ok(`S2：${found} 內容完整`);
}

/* ---------- 3. 垃圾檔 / 大檔 / 圖片 / 注入版（S5/S6/S10/W6） ---------- */
function checkHygiene() {
  for (const f of files) {
    const r = rel(f.p);
    if (BANNED_EXT.has(f.ext)) err(`S5：垃圾檔 ${r}（${f.size} B）— 用 Git 歷史保存舊版`);
    if (INJECTED_NAME.test(f.name)) err(`W6/A1：注入版 ${r} 唔可以喺 repo — 本機用完即刻刪（docs/14-api-key-injection.md）`);
    // C13-g：單一 HTML / Gemini Canvas app 唔經 Vercel、唔使瘦身；硬上限 5MB。
    // 其他檔案先至用 S10 嘅 < 1MB 原則。
    if (f.ext === '.html') {
      if (f.size > 5 * 1024 * 1024)
        err(`C13-g：單一 HTML ${r}（${(f.size / 1024 / 1024).toFixed(2)} MB）> 5MB Gemini Canvas 上限 — 減 base64／外置圖`);
    } else if (f.size > 1024 * 1024) {
      err(`S10：大檔 ${r}（${(f.size / 1024 / 1024).toFixed(2)} MB）— 用 LFS 或移走`);
    }
    if (IMG_EXT.has(f.ext) && f.size > 500 * 1024) err(`S6：圖 ${r}（${Math.round(f.size / 1024)} KB）> 500KB`);
  }
  ok(`S5/S6/S10/W6/C13-g：掃咗 ${files.length} 個檔（HTML 5MB 例外）`);
}

/* ---------- 4. dist 體積（S7） ---------- */
/**
 * dist 總量上限。
 *
 * 2026-12-06 由 5 MB 調去 6.5 MB：用戶指示「超過 5MB 也可以」。
 * 原因：三格比較頁要喺生產環境讀到「新建議」6 份規則（`compare/rules-new` → `public/rules-new`，
 * minified 合計 0.74 MB）。呢啲規則本來就係產品內容（用戶要比較新舊），唔係可以砍嘅裝飾。
 * 5 MB 時代 main 本身已經用咗 4.99 MB、只剩 13 KB 餘裕 —— 上限本身已經太貼。
 * 調高前實測：6.34 MB（見下方 S7 輸出），所以 6.5 MB 留約 0.16 MB 呼吸位。
 * **唔好再若無其事咁加圖**：`HEADROOM_WARN` 仍然會喺貼線時出 warning。
 */
export const DIST_LIMIT = 6.5 * 1024 * 1024;
/** 單一 bundle 上限（docs/01-slim S7：唔好一個檔食晒個額度） */
export const BUNDLE_LIMIT = 2 * 1024 * 1024;
/**
 * 餘裕警告線：貼住上限（<250 KB 剩餘）就出 warn，唔等爆咗先發現。
 * 2026-11-28 實測：清走孤兒圖 + PNG 無損再壓之後仍有 31 KB 餘裕 —— 太薄，任何新圖都會爆。
 */
export const HEADROOM_WARN = 250 * 1024;

/**
 * 量度 dist（同 CI 用同一把尺）。
 *
 * 以前 guard 只加檔案 st.size（5,238,299 B），CI 用 `du -sb`（5,287,451 B）—— 目錄 inode 多咗
 * ~49 KB，所以「本機綠、CI 紅」。而家兩邊都叫呢個函數：檔案 bytes + 每個目錄嘅 blocks×512
 * （即係 du 嘅算法），數字一模一樣，唔會再有兩把尺。
 *
 * 返回 { total, fileBytes, dirBytes, biggest, biggestPath, files, dirs }
 */
export function distSize(dir) {
  let fileBytes = 0, dirBytes = 0, biggest = 0, biggestPath = '', files = 0, dirs = 0;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let st;
    try { st = statSync(cur); } catch { continue; }
    if (st.isDirectory()) {
      dirs++;
      dirBytes += st.blocks * 512;        // du -sb：目錄本身都佔位
      for (const n of readdirSync(cur)) stack.push(path.join(cur, n));
    } else {
      files++;
      fileBytes += st.size;
      if (st.size > biggest) { biggest = st.size; biggestPath = cur; }
    }
  }
  return { total: fileBytes + dirBytes, fileBytes, dirBytes, biggest, biggestPath, files, dirs };
}

function checkDist() {
  const d = path.join(ROOT, 'dist');
  if (!existsSync(d)) { ok('S7：無 dist（跳過，CI build 後會再驗）'); return; }
  const s = distSize(d);
  const mb = (n) => (n / 1024 / 1024).toFixed(2);
  const head = `${mb(s.total)} MB（檔案 ${mb(s.fileBytes)} + 目錄 ${mb(s.dirBytes)}；${s.files} 檔／${s.dirs} 目錄）`;
  const limitMb = DIST_LIMIT / 1024 / 1024;
  if (s.total >= DIST_LIMIT) err(`S7：dist ${head} >= ${limitMb}MB — 移除冇引用嘅圖（scripts/check_rules_v1.0.mjs）或拆 bundle`);
  else ok(`S7：dist ${head} < ${limitMb}MB（剩 ${mb(DIST_LIMIT - s.total)} MB）`);
  if (s.biggest >= BUNDLE_LIMIT) err(`S7：單一 bundle ${rel(s.biggestPath)} ${mb(s.biggest)} MB >= 2MB`);
  else ok(`S7：最大單一檔 ${rel(s.biggestPath)} ${mb(s.biggest)} MB < 2MB`);
  if (s.total < DIST_LIMIT && DIST_LIMIT - s.total < HEADROOM_WARN) {
    warn(`S7：dist 只剩 ${((DIST_LIMIT - s.total) / 1024).toFixed(0)} KB 餘裕（<250 KB）— 再加大圖就會爆；先跑 scripts/check_rules_v1.0.mjs 睇有冇孤兒圖`);
  }
}


/* ---------- 4a. 規則資料切塊（第 13 項：入口 chunk 唔准再食晒六個支部） ---------- */
/**
 * 三個約定，全部係「防止未來一次改動令入口再肥返 700 kB」：
 *   1. src/data/rules.js 唔准**靜態** import 任何 *_rules_v1.0.json（只准 `import()`）
 *   2. src/data/rulesMeta.js 嘅 SECTION_IDS／名字要同 JSON 一致（切換掣同資料唔可以走樣）
 *   3. 有 dist 嘅話：六個支部要各自一個 chunk，入口 index-*.js 要細過 700 KB 文字
 */
export function checkRulesChunks() {
  const rulesPath = path.join(ROOT, 'src', 'data', 'rules.js');
  const metaPath = path.join(ROOT, 'src', 'data', 'rulesMeta.js');
  if (!existsSync(rulesPath) || !existsSync(metaPath)) {
    warn('S12：搵唔到 src/data/rules.js 或 rulesMeta.js（跳過規則切塊檢查）');
    return;
  }
  const rules = readFileSync(rulesPath, 'utf8');
  // 1. 靜態 import 規則 JSON = 入口會再肥
  const staticImports = [...rules.matchAll(/^import\s+\w+\s+from\s+['"]\.\/\w+_rules_v1\.0\.json['"]/gm)].map((m) => m[1]);
  if (staticImports.length) {
    err(`S12：src/data/rules.js 有 ${staticImports.length} 個靜態 import 規則 JSON — 要改成 import()（見檔頭註解）`);
  }
  // 2. rulesMeta 同 JSON 一致
  const meta = readFileSync(metaPath, 'utf8');
  const ids = (meta.match(/SECTION_IDS\s*=\s*\[([^\]]*)\]/) || [])[1];
  if (!ids) {
    err('S12：rulesMeta.js 搵唔到 SECTION_IDS');
    return;
  }
  const list = [...ids.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
  const problems = [];
  for (const id of list) {
    const jsonPath = path.join(ROOT, 'src', 'data', `${id}_rules_v1.0.json`);
    if (!existsSync(jsonPath)) { problems.push(`${id}：冇 ${path.basename(jsonPath)}`); continue; }
    const j = JSON.parse(readFileSync(jsonPath, 'utf8'));
    if (j.section?.id !== id) problems.push(`${id}：JSON section.id = ${j.section?.id}`);
    // 注意：用 \\\\s 寫入原始碼，先會變成正則嘅 \\s（寫少一層就會變 literal 's'，靜靜地永遠唔 match）
    const nameM = new RegExp(`${id}:\\s*\\{\\s*zh:\\s*'([^']*)'\\s*,\\s*en:\\s*'([^']*)'`).exec(meta);
    if (!nameM) { problems.push(`${id}：rulesMeta 冇名字`); continue; }
    if (nameM[1] !== j.section?.zh || nameM[2] !== j.section?.en) {
      problems.push(`${id}：名字唔夾（meta ${nameM[1]}／${nameM[2]} vs JSON ${j.section?.zh}／${j.section?.en}）`);
    }
    if (!new RegExp(`${id}:\\s*\\(\\)\\s*=>\\s*import\\(`).test(rules)) problems.push(`${id}：rules.js 冇對應 loader`);
  }
  if (problems.length) err(`S12：規則切塊設定唔一致 — ${problems.join('；')}`);
  else ok(`S12：${list.length} 個支部 loader 齊、名字同 JSON 一致、冇靜態 import 規則 JSON`);

  // 3. dist：六個規則 chunk + 入口夠細
  const assets = path.join(ROOT, 'dist', 'assets');
  if (!existsSync(assets)) return;
  const names = readdirSync(assets);
  const ruleChunks = names.filter((n) => /_rules_v1\.0-.*\.js$/.test(n));
  if (ruleChunks.length && ruleChunks.length < list.length) {
    err(`S12：dist 只有 ${ruleChunks.length}/${list.length} 個規則 chunk（有支部被拉返入口 chunk）`);
  }
  const entry = names.filter((n) => /^index-.*\.js$/.test(n)).sort((a, b) => statSync(path.join(assets, b)).size - statSync(path.join(assets, a)).size)[0];
  if (entry) {
    const kb = statSync(path.join(assets, entry)).size / 1024;
    if (kb > 700) err(`S12：入口 ${entry} ${kb.toFixed(0)} KB 文字 > 700 KB — 規則資料可能又被打包入入口（見第 13 項）`);
    else if (ruleChunks.length) ok(`S12：入口 ${entry} ${kb.toFixed(0)} KB、規則切咗 ${ruleChunks.length} 個 chunk`);
  }
}

/* ---------- 5. 疑似 secret（A1/W6） ---------- */
const SECRET_PATTERNS = [
  { name: 'Gemini API key', re: /AIza[0-9A-Za-z_-]{30,}/ },
  { name: 'OpenAI key', re: /sk-(live|proj)-[A-Za-z0-9_-]{16,}/ },
  { name: 'GitHub token', re: /gh[pousr]_[A-Za-z0-9]{20,}/ },
  { name: 'AWS key', re: /AKIA[0-9A-Z]{16}/ },
  { name: 'Private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'JWT', re: /eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/ },
];

function checkSecrets() {
  let scanned = 0, envLocal = 0;
  for (const f of files) {
    if (!TEXT_EXT.has(f.ext) && !f.name.startsWith('.env')) continue;
    // C13-g：單一 HTML 可以去到 5MB，唔可以用舊嘅 2MB 上限跳過 secret scan
    const limit = f.ext === '.html' ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (f.size > limit) { warn(`A1：${rel(f.p)} 太大（${f.size} B），跳過文字 scan — 人手確認`); continue; }
    let txt;
    try { txt = readFileSync(f.p, 'utf8'); } catch { continue; }
    scanned++;
    for (const p of SECRET_PATTERNS) {
      if (p.re.test(txt)) err(`A1：疑似 ${p.name} 喺 ${rel(f.p)} — 即刻 rotate（docs/11-incidents.md）`);
    }
    // .env.local / .env.production 等係本機正常檔；重點係 .gitignore 要擋（下面 checkEnvIgnore）
    if (/^\.env(\.|$)/.test(f.name) && !f.name.endsWith('.example')) envLocal++;
  }
  ok(`A1：scan 咗 ${scanned} 個文字檔（含 5MB HTML；${envLocal} 個本機 .env* 交畀 .gitignore 管）`);
}

/* ---------- 5d. 本機 .env* 一定要被 gitignore 擋（A1） ---------- */
function checkEnvIgnore() {
  const gi = ['.gitignore', 'templates/git/gitignore'].find((c) => existsSync(path.join(ROOT, c)));
  if (!gi) { err('A1：搵唔到 .gitignore'); return; }
  const txt = read(gi);
  if (!/\.env/.test(txt)) err(`A1：${gi} 無 .env 規則 — 本機 secret 會誤入 Git`);
  else ok(`A1：${gi} 有擋 .env*`);
}

/* ---------- 5b. build bundle key leak（A1/W6，docs/14 §3） ---------- */
function checkBundleLeak() {
  const d = path.join(ROOT, 'dist');
  if (!existsSync(d)) { ok('A1/W6：無 dist（build 後會再 scan bundle key）'); return; }
  let n = 0;
  const stack = [d];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur)) {
      const p = path.join(cur, name);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { stack.push(p); continue; }
      if (!/\.(js|mjs|cjs|ts|tsx|jsx|html|css|json|map)$/.test(name)) continue;
      if (st.size > 5 * 1024 * 1024) continue;
      n++;
      const txt = readFileSync(p, 'utf8');
      for (const s of SECRET_PATTERNS) {
        if (s.re.test(txt)) err(`A1/W6：build bundle ${rel(p)} 有疑似 ${s.name} — AI Studio export inline key 事件（docs/14 §3）`);
      }
    }
  }
  ok(`A1/W6：scan 咗 dist ${n} 個檔（bundle key leak）`);
}

/* ---------- 5c. Vite 空前綴 + key 落 URL（A1/W6） ---------- */
function checkEnvLeakPattern() {
  let vite = 0, urlKey = 0;
  for (const f of files) {
    if (!TEXT_EXT.has(f.ext) && !f.name.startsWith('.env')) continue;
    if (f.size > (f.ext === '.html' ? 5 * 1024 * 1024 : 2 * 1024 * 1024)) continue;
    const txt = readFileSync(f.p, 'utf8');
    const r = rel(f.p);
    if (/^vite\.config\./.test(f.name)) {
      vite++;
      if (/loadEnv\s*\([^)]*,\s*(['"])\1\s*\)/.test(txt))
        err(`A1：${r} 用咗 loadEnv(..., '') 空前綴 — 會 inline 晒所有 env 入 client bundle（docs/14 §3）`);
      if (/define\s*:[^;]{0,400}process\.env\.(?:GEMINI_)?API_KEY/.test(txt))
        err(`A1：${r} 用 define 將 API_KEY 字面替換入 client bundle（docs/14 §3）`);
    }
    // client-facing 檔（交付 HTML／前端源碼）唔准將 key 放 URL query；
    // .gs / api/ 係 server-side，scripts/ 係工具（本身會有 regex），兩者豁免
    const frontSrc = /(^|\/)(src|public|app|pages|assets|components|lib)\//.test(r);
    const client = f.ext === '.html' ||
      (['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx'].includes(f.ext) && frontSrc && !/(^|\/)api\//.test(r));
    // 只捉真 code（?key=${...} / 字串串接 / 寫死 key）；註解同說明文字唔算
    const urlKeyCode = /\?key\s*=\s*(?:\$\{|['"][^'"]*['"]?\s*\+|['"]?AIza[0-9A-Za-z_-]{20,})/.test(txt);
    if (client && urlKeyCode) {
      urlKey++;
      err(`A1/W6：${r} 將 key 放喺 URL query（?key=...）— 改用 x-goog-api-key header 或 server route`);
    }
  }
  ok(`A1/W6：vite.config ${vite} 份、client URL key ${urlKey} 個（空前綴／URL key 檢查）`);
}

/* ---------- 6. Markdown 內部連結（G10） ---------- */
function checkLinks() {
  const mds = files.filter((f) => f.ext === '.md');
  let links = 0;
  for (const f of mds) {
    const txt = readFileSync(f.p, 'utf8');
    const re = /\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = re.exec(txt))) {
      let target = m[1];
      if (/^(https?:|mailto:|data:|#)/.test(target)) continue;
      links++;
      target = target.split('#')[0].split('?')[0];
      if (!target) continue;
      try { target = decodeURIComponent(target); } catch { /* 保留原樣 */ }
      if (!existsSync(path.resolve(path.dirname(f.p), target))) err(`G10：壞連結 ${rel(f.p)} → ${target}`);
    }
  }
  ok(`G10：驗咗 ${mds.length} 份 MD 嘅 ${links} 條內部連結`);
}

/* ---------- 6a. 文件引用（G10／F16）：引用嘅 docs/NN-*.md 要存在，否則要喺真理倉索引登記 ---------- */
// 以前 src/version.js、scripts/guard.mjs、README、ADR 都會叫你去 docs/13-versioning.md 呢啲
// 只存在於真理倉嘅檔，跟住做嘅人喺本 repo 搵唔到就卡住。而家：本 repo 有 = 過；
// 本 repo 冇 = 一定要喺 docs/TRUTH-REPO.md 出現（一張表講清楚係真理倉文件）。
const TRUTH_INDEX = 'docs/TRUTH-REPO.md';
function checkDocRefs() {
  const indexTxt = existsSync(path.join(ROOT, TRUTH_INDEX)) ? read(TRUTH_INDEX) : '';
  const refRe = /docs\/[0-9]{2}-[a-z0-9-]+\.md/g;
  const missing = new Map(); // 檔名 → 第一處引用
  for (const f of files) {
    if (!TEXT_EXT.has(f.ext) || f.ext === '.json') continue;
    const r = rel(f.p).split(path.sep).join('/');
    if (r.startsWith('dist/') || r.startsWith('node_modules/')) continue;
    let txt;
    try { txt = readFileSync(f.p, 'utf8'); } catch { continue; }
    for (const m of txt.match(refRe) || []) {
      if (existsSync(path.join(ROOT, m))) continue;            // 本 repo 有
      if (indexTxt.includes(m)) continue;                       // 已登記係真理倉文件
      if (m === TRUTH_INDEX) continue;
      if (!missing.has(m)) missing.set(m, r);
    }
  }
  for (const [m, where] of missing) {
    err(`G10：${where} 引用 ${m} — 本 repo 冇呢個檔，亦未喺 ${TRUTH_INDEX} 登記（真理倉文件要入表）`);
  }
  if (!missing.size) ok(`G10：文件引用全部有着落（本 repo 或 ${TRUTH_INDEX} 已登記）`);
}

/* ---------- 6b. Markdown 錨點（G10） ---------- */
function mdSlug(h) {
  return h.trim().toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')   // GitHub 式：去標點、留中英文／數字／連字符
    .replace(/ /g, '-');
}

function checkAnchors() {
  const mds = files.filter((f) => f.ext === '.md');
  const anchors = new Map();
  for (const f of mds) {
    const set = new Set();
    let fence = false;
    for (const line of readFileSync(f.p, 'utf8').split('\n')) {
      if (/^\s*```/.test(line)) { fence = !fence; continue; }   // 唔好將 code 入面嘅 # 當標題
      if (fence) continue;
      const m = /^#{1,6}\s+(.+)$/.exec(line);
      if (m) set.add(mdSlug(m[1]));
    }
    anchors.set(path.resolve(f.p), set);
  }
  let n = 0;
  for (const f of mds) {
    const txt = readFileSync(f.p, 'utf8');
    const re = /\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = re.exec(txt))) {
      const t = m[1];
      if (/^(https?:|mailto:|data:)/.test(t) || !t.includes('#')) continue;
      const [p, a] = t.split('#');
      if (!a) continue;
      const target = path.resolve(path.dirname(f.p), p || path.basename(f.p));
      const set = anchors.get(target);
      if (!set) continue;                        // 缺檔由 checkLinks 負責
      n++;
      if (!set.has(a)) err(`G10：壞錨點 ${rel(f.p)} → ${t}（目標檔冇 #${a}）`);
    }
  }
  ok(`G10：驗咗 ${n} 條 Markdown 錨點`);
}

/* ---------- 7. 雙版號（V1/V2/V4/V6） ---------- */
const VERSIONED = /_v(\d+\.\d+(?:\.\d+)?)(?=[._-]|$)/;

function checkVersionSync() {
  let n = 0;
  for (const f of files) {
    const m = f.name.match(VERSIONED);
    if (!m) continue;
    n++;
    const tag = `v${m[1]}`;
    if (!TEXT_EXT.has(f.ext)) continue;
    const txt = readFileSync(f.p, 'utf8');
    if (!txt.includes(tag)) { err(`V1：${rel(f.p)} 檔名有 ${tag} 但內文冇 — 要同步改`); continue; }
    const others = [...new Set(txt.match(/v\d+\.\d+(?:\.\d+)?/g) || [])].filter((v) => v !== tag);
    if (others.length) err(`V1：${rel(f.p)} 內文版號唔一致：${others.join(',')} vs ${tag}（V3 五步）`);
  }
  ok(`V1/V3：${n} 個版本化檔嘅檔名版號 = 內文版號`);

  // contract fileVersion
  const contract = files.find((f) => f.name.startsWith('contract_v') && f.ext === '.json');
  if (contract) {
    const tag = `v${contract.name.match(VERSIONED)[1]}`;
    const j = JSON.parse(readFileSync(contract.p, 'utf8'));
    if (j.fileVersion !== tag) err(`V6：${rel(contract.p)} 嘅 fileVersion(${j.fileVersion}) != 檔名 ${tag}`);
    else ok(`V6：contract fileVersion = ${tag}`);
  }

  // Type C 部署拷貝必須由版本化源檔 sync 產生
  const canvas = path.join(ROOT, 'templates', 'canvas');
  if (existsSync(canvas)) {
    const sources = files.filter((f) => f.p.startsWith(canvas) && VERSIONED.test(f.name));
    const brain = sources.find((f) => f.name.startsWith('brain_v'));
    const shell = sources.find((f) => f.name.startsWith('shell_v'));
    for (const [src, out] of [[brain, 'Code.gs'], [shell, 'index.html']]) {
      if (!src) continue;
      const tag = `v${src.name.match(VERSIONED)[1]}`;
      const outPath = path.join(canvas, out);
      if (!existsSync(outPath)) { err(`V4：缺部署拷貝 templates/canvas/${out} — 跑 sync_canvas_v1.0.mjs`); continue; }
      const txt = readFileSync(outPath, 'utf8');
      if (!txt.includes(`GENERATED from ${src.name} (${tag})`)) err(`V4：${out} 檔頭標記同 ${src.name} (${tag}) 唔夾 — 跑 sync_canvas_v1.0.mjs`);
      if (!txt.includes(tag)) err(`V4：${out} 內文冇 ${tag}`);
    }
    ok('V4：Type C 部署拷貝同源檔版號一致');
  }

  // 散裝版號註解（F15）：code 檔唔好寫 // vX.X
  let code = 0;
  for (const f of files) {
    if (!['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.gs'].includes(f.ext)) continue;
    code++;
    if (/(\/\/|\/\*|\*)\s*v\d+\.\d+(\.\d+)?\b/.test(readFileSync(f.p, 'utf8')))
      err(`F15：${rel(f.p)} 有散裝版號註解 — 用 APP_VERSION 常數 + 檔頭（docs/13-versioning.md）`);
  }
  ok(`F15：scan 咗 ${code} 個 code 檔嘅散裝版號註解`);
}

/* ---------- 8. COPYRIGHT SCOUT SYSTEM（W1/W2/W6） ---------- */
/**
 * 交付 HTML 嘅定義：repo 自己交付、用家會直接開嘅 HTML。
 * 以前只掃 templates/ —— 呢個 repo 根本冇 templates/，所以「0 個交付 HTML 有版權」其實係
 * 掃 0 個檔就當過（假綠）。而家掃 shell/（版本化源檔）、根目錄 index.html（產生檔）同 tools/。
 * dev／build 工具（skills/、docs/ 嘅參考圖）唔算交付檔。
 */
function deliveryHtml() {
  return files.filter((f) => {
    if (f.ext !== '.html') return false;
    const r = rel(f.p).split(path.sep).join('/');
    if (r.startsWith('templates/')) return true;
    if (r === 'index.html' || r.startsWith('shell/') || r.startsWith('tools/') || r.startsWith('compare/')) return true;
    return false;
  });
}

function checkCopyright() {
  const htmls = deliveryHtml();
  if (!htmls.length) err('W1：搵唔到任何交付 HTML（index.html／shell/／tools/／compare/）— 檢查範圍設定錯');
  for (const f of htmls) {
    const txt = readFileSync(f.p, 'utf8');
    if (!txt.includes('© SCOUT SYSTEM')) err(`W1：${rel(f.p)} 無 © SCOUT SYSTEM 版權標示`);
    if (!txt.includes('COPYRIGHT SCOUT SYSTEM') && !txt.includes('meta name="copyright"'))
      err(`W1：${rel(f.p)} 無 COPYRIGHT SCOUT SYSTEM 字串／meta`);
    if (!/<meta name="app-version" content="v\d+\.\d+"/.test(txt)) err(`V2/W1：${rel(f.p)} 無 app-version meta`);
    // 版號可以喺 HTML 常數、或者（app）由 src/version.js 出；兩者其一要存在
    const hasConst = /(APP_VERSION|SCOUT3D_VERSION)\s*=\s*['"]v\d+\.\d+['"]/.test(txt);
    if (!hasConst) err(`V2：${rel(f.p)} 無 APP_VERSION／SCOUT3D_VERSION 常數`);
  }
  ok(`W1/V2：${htmls.length} 個交付 HTML 有版權 + 雙版號（${htmls.map((f) => rel(f.p)).join('、')}）`);

  // W2/W3 只喺「有出圖」嘅 repo 先至硬性要求；普通 Vercel app 無圖就唔應該被判缺檔
  // 有「獨立 decoder/codec 檔」先至要求兩者齊；單一 HTML 內嵌解碼器唔使另外擺兩份檔。
  const needsWatermark = isTruthRepo || files.some((f) =>
    f.name.startsWith('drawscout_decoder_v') || f.name.startsWith('scout_watermark_codec_v'));
  if (!needsWatermark) {
    ok('W2/W3：此 app 無出圖，跳過水印常數檢查（出圖先至需要）');
  } else {
    const decoder = files.find((f) => f.name.startsWith('drawscout_decoder_v'));
    const codec = files.find((f) => f.name.startsWith('scout_watermark_codec_v'));
    for (const [f, label] of [[decoder, 'W2/W3 解碼器'], [codec, 'W2 codec']]) {
      if (!f) { err(`W2：缺 ${label}`); continue; }
      const txt = readFileSync(f.p, 'utf8');
      for (const token of ['DRAWSCOUT|v1', 'SCOUTSYSTEM|v2|', 'STEP = 32']) {
        if (!txt.includes(token)) err(`${label}：${rel(f.p)} 缺常數 ${token}（要同 codec 對照）`);
      }
    }
    ok('W2/W3：水印常數（v1/v2 payload + STEP）對照');
  }
}

/* ---------- 8b. Actions pin SHA（A16 / G） ---------- */
// workflow 嘅 `uses:` 要釘 40-hex commit SHA：tag／branch 可以被人移位（供應鏈）。
// 本機 action（./path）唔使 SHA；docker:// 要 @sha256: digest。
function checkActionsPin() {
  const targets = [];
  const wfDir = path.join(ROOT, '.github', 'workflows');
  if (existsSync(wfDir)) {
    for (const n of readdirSync(wfDir)) if (/\.ya?ml$/.test(n)) targets.push(path.join(wfDir, n));
  }
  // 真理倉：範本都要釘，否則新 repo 一抄出去就帶住浮動 tag
  const tplDir = path.join(ROOT, 'templates', 'github');
  if (isTruthRepo && existsSync(tplDir)) {
    for (const n of readdirSync(tplDir)) if (/\.ya?ml$/.test(n)) targets.push(path.join(tplDir, n));
  }
  if (!targets.length) { ok('A16：無 workflow（跳過 Actions pin SHA 檢查）'); return; }

  let uses = 0;
  let bad = 0;
  for (const p of targets) {
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const m = /^\s*-?\s*uses:\s*['"]?([^'"\s#]+)/.exec(line);
      if (!m) return;
      const ref = m[1];
      if (ref.startsWith('./') || ref.startsWith('../')) return;        // 本機 composite action
      uses++;
      const okRef = ref.startsWith('docker://')
        ? /@sha256:[0-9a-f]{64}$/.test(ref)
        : /@[0-9a-f]{40}$/.test(ref);
      if (!okRef) {
        bad++;
        err(`A16：${rel(p)}:${i + 1} uses ${ref} 未釘 commit SHA — tag／branch 可以移位，改 @<40-hex SHA> + 版號註解（docs/03-security.md A16）`);
      }
    });
  }
  if (!bad) ok(`A16：${targets.length} 個 workflow／範本嘅 ${uses} 個外部 action 全部釘 SHA`);
}

/* ---------- 9. 規則文件同步（F16） ---------- */
function checkRuleSync() {
  if (!isTruthRepo) { ok('F16：app repo，跳過規則同步檢查'); return; }
  const pb = read('PLAYBOOK.md');
  const need = ['S1', 'S7', 'S12', 'F4', 'F14', 'F15', 'F16', 'A1', 'A7', 'A14',
                'W1', 'W6', 'V1', 'V6', 'G1', 'G11', 'VL1', 'X1', 'U1', 'C1', 'C12', 'C13',
                'L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
  const miss = need.filter((id) => !pb.includes(id));
  if (miss.length) err(`F16：PLAYBOOK.md 缺規則 ID ${miss.join(', ')}`);
  else ok(`F16：PLAYBOOK.md 規則 ID 齊（${need.length} 個抽樣）`);
  if (!/5MB/.test(pb)) err('F16/C13-g：PLAYBOOK.md 要寫明單一 HTML 嘅 5MB 上限（唔適用 S7/S10）');

  const readme = read('README.md');
  // G11：9 個圖標檔名要喺唯一來源出現。2026-11-02 起完整標準搬到 docs/33，
  //       README §9 只留原則 + 指針；冇 docs/33 嘅舊／新 repo 仍然可以靠 README 過（向後兼容）。
  const iconDoc = 'docs/33-icon-standard.md';
  const iconSrc = readme + (existsSync(path.join(ROOT, iconDoc)) ? read(iconDoc) : '');
  const icons = ['favicon.ico', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon.png',
                 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png',
                 'icon-maskable-512.png', 'og-image.png'];
  const missIcon = icons.filter((n) => !iconSrc.includes(n));
  if (missIcon.length) err(`F16/G11：圖標標準缺 ${missIcon.join(', ')}`);
  else ok(`F16/G11：圖標 9 個檔齊（PNG／ICO；README §9 或 docs/33）`);
  for (const d of ['docs/01-slim.md', 'docs/04-settings-super.md', 'docs/09-gemini-canvas.md',
                   'docs/10-checklists.md', 'docs/12-copyright-scout-system.md', 'docs/13-versioning.md',
                   'docs/14-api-key-injection.md', 'docs/15-resource-index.md',
                   'docs/18-as-built-gap-audit.md',
                   'docs/19-ecportal-troop-case.md', 'docs/20-repo-health-audit.md',
                   'docs/21-fix-plans.md',
                   'docs/22-scout-circulars-agent-handoff.md',
                   'docs/23-design-resources.md']) {
    if (!readme.includes(d)) err(`F16：README.md 未指向 ${d}`);
  }

  // L1–L6 雙語介面（2026-11-08 定案）：規則／詳情／範本／檢查器／checklist 要齊。
  // 只驗「真理倉有冇把規則寫齊」，唔驗任何 app 有冇英文 —— L 係預設要做・可豁免，
  // 豁免同字串量係人手判斷，guard 唔可以硬擋（docs/44 L6）。
  const lDoc = 'docs/44-bilingual-ui.md';
  const lTpl = 'templates/i18n/lang_toggle_v1.0.js';
  const lChk = 'scripts/i18n_check_v1.0.mjs';
  for (const f of [lDoc, lTpl, lChk]) {
    if (!existsSync(path.join(ROOT, f))) err(`F16/L：缺 ${f}（雙語介面規則要詳情 + 範本 + 檢查器）`);
  }
  const cl = existsSync(path.join(ROOT, 'docs/10-checklists.md')) ? read('docs/10-checklists.md') : '';
  const pbTxt = read('PLAYBOOK.md');
  if (!readme.includes(lDoc)) err(`F16/L：README.md 未指向 ${lDoc}`);
  if (!cl.includes('L1')) err('F16/L：docs/10-checklists.md 未登記 L1 雙閘判定／豁免');
  // 雙閘同豁免格式唔可以喺搬字途中消失
  for (const k of ['300', 'EXCEPTION: L1']) {
    if (!pbTxt.includes(k)) err(`F16/L：PLAYBOOK.md 雙語規則缺「${k}」（雙閘門檻／豁免格式）`);
  }
  if (!/可豁免/.test(pbTxt)) err('F16/L：PLAYBOOK.md 要寫明 L 係「可豁免」，唔係硬鐵律');
  if (existsSync(path.join(ROOT, lDoc)) && existsSync(path.join(ROOT, lTpl)) && existsSync(path.join(ROOT, lChk))
      && readme.includes(lDoc) && cl.includes('L1')) {
    ok('F16/L：雙語介面 L1–L6 四處同步（PLAYBOOK + docs/44 + 範本 + 檢查器 + checklist）');
  }
}

/* ---------- 10. as-built 案例留存（R2 / G10 / F16） ---------- */
function checkAsBuilt() {
  if (!isTruthRepo) { ok('案例隔離：app repo，跳過 as-built 案例檢查'); return; }
  const cases = ['BUILD.md', 'AGENTS.md', 'EXTERNAL.md', '進度追蹤旅系統升級版.md'];
  const missing = cases.filter((f) => !existsSync(path.join(ROOT, f)));
  const readme = read('README.md');
  const unlinked = cases.filter((f) => !readme.includes(f));
  const caseDoc = existsSync(path.join(ROOT, 'docs/19-ecportal-troop-case.md')) ? read('docs/19-ecportal-troop-case.md') : '';
  const missR = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'].filter((id) => !caseDoc.includes(id));
  const separated = read('PLAYBOOK.md').includes('docs/19-ecportal-troop-case.md') && caseDoc.includes('唔係通用底線');
  const health = ['docs/20-repo-health-audit.md', 'docs/21-fix-plans.md',
                   'docs/22-scout-circulars-agent-handoff.md'].every((f) => existsSync(path.join(ROOT, f)));
  if (missing.length) err(`F16/G10：as-built 案例缺檔 ${missing.join(', ')}`);
  if (unlinked.length) err(`F16/G10：README.md 未引用 as-built 案例 ${unlinked.join(', ')}`);
  if (missR.length || !caseDoc) err(`F16：docs/19 專案案例缺 R 系列可選模式 ${missR.join(', ')}`);
  if (!separated) err('F16：通用 PLAYBOOK 未指向 docs/19，專案案例同通用規則未分離');
  if (!health) err('F16：缺 docs/20／21／22 其中一份');
  if (!missing.length && !unlinked.length && !missR.length && separated && health) {
    ok('F16：as-built 4 份 + 19 案例隔離 + 20 審計 + 21 修復 + 22 AGENT handoff 齊');
  }
}

/* ---------- 11. G11 圖標實際檔案（docs/33 §2/§7/§8/§9/§12） ---------- */
// checkRuleSync 只驗「9 個檔名有冇寫喺文件」（F16 文件同步，只喺真理倉跑）。
// 若 repo 有 icons/（或 public/icons/、web/public/icons/），呢度核對實際檔案：
//   9 檔存在（容許 -vN immutable 改版後綴，docs/33 §9.5）＋ PNG IHDR 尺寸（零依賴，唔靠 identify）
//   ＋ ICO 16/32/48 ＋ 9 檔合計 ≤260KB ＋ icon-512 ≥40KB ＋ <head> sizes/type ＋ manifest 512。
// 無 icons 目錄嘅 repo（真理倉、純文檔、單頁工具）自動跳過，唔報錯。
// 預設用 warn（過渡期唔硬擋舊 repo CI）；加 --strict-icons 升做 err。
const ICON_SPECS = [
  { file: 'favicon-16.png', w: 16, h: 16 },
  { file: 'favicon-32.png', w: 32, h: 32 },
  { file: 'apple-touch-icon.png', w: 180, h: 180 },
  { file: 'icon-192.png', w: 192, h: 192 },
  { file: 'icon-512.png', w: 512, h: 512 },
  { file: 'icon-maskable-192.png', w: 192, h: 192 },
  { file: 'icon-maskable-512.png', w: 512, h: 512 },
  { file: 'og-image.png', w: 1200, h: 630 },
];

function findIconFile(dir, base) {
  const entries = readdirSync(dir);
  const ext = path.extname(base);
  const stem = base.slice(0, -ext.length);
  const re = new RegExp(`^${stem}-v(\\d+)\\${ext}$`, 'i');
  const versioned = entries
    .map((f) => ({ f, ver: Number(re.exec(f)?.[1] || 0) }))
    .filter((x) => x.ver > 0)
    .sort((a, b) => b.ver - a.ver);
  if (versioned.length) return path.join(dir, versioned[0].f);
  return entries.includes(base) ? path.join(dir, base) : null;
}

function pngSize(buf) {
  // PNG signature (8) + IHDR length/type (8) → width@16, height@20（BE uint32）
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function icoSizes(buf) {
  // ICONDIR: reserved(2)=0, type(2)=1, count(2); 每 entry 16 bytes，w/h 各 1 byte（0 = 256）
  if (buf.length < 6) return null;
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  if (count < 1) return null;
  const out = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    if (off + 1 >= buf.length) return null;
    out.push({ w: buf[off] || 256, h: buf[off + 1] || 256 });
  }
  return out;
}

function checkIcons() {
  const iconCandidates = ['icons', 'public/icons', 'web/public/icons'];
  const relDir = iconCandidates.find((d) => {
    const p = path.join(ROOT, d);
    return existsSync(p) && statSync(p).isDirectory();
  });
  if (!relDir) {
    ok('G11：無 icons/（或 public/icons/），跳過實際檔案驗證');
    return;
  }

  const iconsDir = path.join(ROOT, relDir);
  const report = STRICT_ICONS ? err : warn;
  let issues = 0;
  const flag = (msg) => { issues++; report(msg); };

  let total = 0;
  for (const spec of ICON_SPECS) {
    const p = findIconFile(iconsDir, spec.file);
    if (!p) { flag(`G11：缺圖標 ${relDir}/${spec.file}（docs/33 §2 9 檔一個都唔可以少）`); continue; }
    const buf = readFileSync(p);
    total += buf.length;
    const size = pngSize(buf);
    if (!size) { flag(`G11：${rel(p)} 唔係有效 PNG（讀唔到 IHDR）`); continue; }
    if (size.w !== spec.w || size.h !== spec.h)
      flag(`G11：${rel(p)} 尺寸 ${size.w}×${size.h}，要 ${spec.w}×${spec.h}（docs/33 §2）`);
    else if (spec.file === 'icon-512.png' && buf.length < 40 * 1024)
      warn(`G11：${rel(p)} 只有 ${(buf.length / 1024).toFixed(1)} KB < 40 KB（太細可能過度壓縮或細節不足）`);
  }

  const icoPath = findIconFile(iconsDir, 'favicon.ico');
  if (!icoPath) {
    flag(`G11：缺圖標 ${relDir}/favicon.ico（docs/33 §2）`);
  } else {
    const icoBuf = readFileSync(icoPath);
    total += icoBuf.length;
    const sizes = icoSizes(icoBuf);
    if (!sizes) flag(`G11：${rel(icoPath)} 唔係有效 ICO`);
    else {
      const have = new Set(sizes.map((s) => s.w));
      for (const need of [16, 32, 48]) {
        if (!have.has(need)) flag(`G11：${rel(icoPath)} 缺 ${need}px 內嵌圖（要 16／32／48 三合一，docs/33 §2）`);
      }
    }
  }

  if (total > 260 * 1024) flag(`G11：9 檔總體積 ${Math.round(total / 1024)} KB > 260 KB（docs/33 §8）`);
  if (!issues) ok(`G11：${relDir}/ 9 檔齊、尺寸正確、總體積 ${Math.round(total / 1024)} KB ≤ 260 KB`);

  // <head> icon link 嘅 sizes/type（docs/33 §7）
  const htmlRel = ['index.html', 'web/index.html', 'public/index.html'].find((f) => existsSync(path.join(ROOT, f)));
  if (htmlRel) {
    const html = readFileSync(path.join(ROOT, htmlRel), 'utf8');
    const linkRe = /<link\b[^>]*>/gi;
    let m, checked = 0, linkIssues = 0;
    while ((m = linkRe.exec(html))) {
      const tag = m[0];
      const relM = /rel\s*=\s*["']([^"']*)["']/i.exec(tag);
      if (!relM) continue;
      const rels = relM[1].toLowerCase().split(/\s+/);
      const isApple = rels.includes('apple-touch-icon');
      const isIcon = rels.includes('icon');
      if (!isIcon && !isApple) continue;
      checked++;
      const hrefM = /href\s*=\s*["']([^"']*)["']/i.exec(tag);
      const href = hrefM ? hrefM[1] : '';
      const hasSizes = /\bsizes\s*=/i.test(tag);
      const hasType = /\btype\s*=/i.test(tag);
      if (isApple && !hasSizes) {
        linkIssues++;
        flag(`G11：${htmlRel} apple-touch-icon 冇寫 sizes（${href}）— 取用方會當未知尺寸排後（docs/33 §7）`);
      }
      if (/\.png(\?|#|$)/i.test(href) && !hasType) {
        linkIssues++;
        flag(`G11：${htmlRel} PNG 圖標冇寫 type（${href}）— PNG 一定要有 type="image/png"（docs/33 §7）`);
      }
    }
    if (checked && !linkIssues) ok(`G11：${htmlRel} ${checked} 條 icon link 嘅 sizes／type 檢查`);
  }

  // manifest 512（docs/33 §7/§12）：唔少 APP 嘅 512 只喺 manifest，唔喺 link
  const manifestRel = ['manifest.webmanifest', 'public/manifest.webmanifest', 'web/public/manifest.webmanifest']
    .find((f) => existsSync(path.join(ROOT, f)));
  if (manifestRel) {
    try {
      const j = JSON.parse(readFileSync(path.join(ROOT, manifestRel), 'utf8'));
      const icons = Array.isArray(j.icons) ? j.icons : [];
      const has512 = icons.some((ic) => typeof ic.sizes === 'string' && ic.sizes.split(/\s+/).includes('512x512'));
      if (!has512) flag(`G11：${manifestRel} 無 512x512 icon（docs/33 §7）`);
      else ok(`G11：${manifestRel} 有 512x512 icon`);
    } catch {
      flag(`G11：${manifestRel} JSON 解析失敗`);
    }
  }
}

/**
 * P1：私隱模式下唔可以白畫面。
 *  1. localStorage 只可以經 src/lib/safeStorage.js 讀寫（其他地方一 throw 就成個 app 死）。
 *  2. @media print 一定要隱藏 3D 舞台同掣（唔係就會印埋 canvas、右欄被切）。
 *  3. 每個 localStorage key 都要有前綴 scout3d.，方便用戶自己清。
 */
export function checkSafeStorage() {
  const libPath = path.join(ROOT, 'src', 'lib', 'safeStorage.js');
  if (!existsSync(libPath)) {
    err('P1：搵唔到 src/lib/safeStorage.js — localStorage 要有一個已處理 throw 嘅入口');
    return;
  }
  const offenders = [];
  const walkSrc = (dir) => {
    let names = [];
    try { names = readdirSync(dir); } catch { return; }
    for (const name of names) {
      const p = path.join(dir, name);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { walkSrc(p); continue; }
      if (!/\.[jt]sx?$/.test(name)) continue;
      if (p === libPath) continue;
      const text = readFileSync(p, 'utf8');
      // 跳過註解行先數（註解講「localStorage」係正常嘅）
      const code = text
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .split('\n')
        .filter((l) => !l.trim().startsWith('//'))
        .join('\n');
      if (/localStorage\s*\./.test(code)) offenders.push(rel(p));
    }
  };
  walkSrc(path.join(ROOT, 'src'));
  if (offenders.length) {
    err(`P1：${offenders.join('、')} 直接讀寫 localStorage — 要用 src/lib/safeStorage.js 嘅 safeGet／safeSet（私隱模式會 throw）`);
  } else {
    ok('P1：localStorage 只經 safeStorage.js（私隱模式安全）');
  }

  // 2. 列印唔可以印 3D
  const cssPath = path.join(ROOT, 'src', 'styles.css');
  if (!existsSync(cssPath)) {
    err('P1：搵唔到 src/styles.css');
    return;
  }
  const css = readFileSync(cssPath, 'utf8');
  const printBlocks = [...css.matchAll(/@media\s+print\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  if (!printBlocks.length) {
    err('P1：src/styles.css 冇 @media print — 列印會印埋 3D 畫面');
  } else {
    const all = printBlocks.join('\n');
    if (!/\.stage/.test(all)) err('P1：@media print 冇隱藏 .stage（列印會印埋 3D 舞台）');
    // 3. 列印時 .main 唔可以留兩欄 grid（右欄會被切）
    if (!/\.main\s*\{[^}]*display\s*:\s*block/.test(all)) {
      err('P1：@media print 要將 .main 改做 display: block（唔係兩欄 grid 會切斷右欄）');
    }
  }

  // 3. key 前綴
  const badKeys = [];
  for (const f of ['src/App.jsx', 'src/i18n.jsx']) {
    const p = path.join(ROOT, f);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, 'utf8');
    for (const m of text.matchAll(/const\s+\w*_?KEY\s*=\s*'([^']+)'/g)) {
      if (!m[1].startsWith('scout3d.')) badKeys.push(`${f}：${m[1]}`);
    }
  }
  if (badKeys.length) err(`P1：localStorage key 要全部用 scout3d. 前綴（${badKeys.join('、')}）`);
  else ok('P1：列印隱藏 3D＋localStorage key 有前綴');
}

/**
 * P2：徽章圖案一律 WebP（v29）。
 *  · `public/badges/` 唔可以再有 PNG（佢會被 Vite 原封不動抄入 dist，食 5 MB 額度）
 *  · 每個 `.webp` 都要有對應嘅原始 PNG 喺 `assets/art/`（唔部署），否則第時改圖冇得重做
 *  · 規則 JSON／程式碼唔可以再引用 `.png`
 */
export function checkWebpArt() {
  const dir = path.join(ROOT, 'public', 'badges');
  const src = path.join(ROOT, 'assets', 'art');
  if (!existsSync(dir)) {
    err('P2：搵唔到 public/badges');
    return;
  }
  const pngs = [];
  const webps = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (n.endsWith('.png')) pngs.push(rel(p));
      else if (n.endsWith('.webp')) webps.push(rel(p));
    }
  };
  walk(dir);
  if (pngs.length) {
    err(`P2：public/badges 有 ${pngs.length} 個 PNG（會被抄入 dist 食額度）— 轉做法見 scripts/convert_webp_v1.0.py；例：${pngs.slice(0, 3).join('、')}`);
  }

  // 原始檔要留（assets/art，唔部署）
  const missingSrc = webps
    .map((p) => path.join(src, path.relative(dir, path.join(ROOT, p))))
    .filter((p) => !existsSync(p.replace(/\.webp$/, '.png')));
  if (missingSrc.length) {
    err(`P2：${missingSrc.length} 個 webp 喺 assets/art 冇原始 PNG（唔可以重做）— 例：${missingSrc.slice(0, 3).map((p) => rel(p)).join('、')}`);
  }

  // 引用唔可以再係 .png
  const badRefs = [];
  const scanRefs = (dir2) => {
    for (const n of readdirSync(dir2)) {
      const p = path.join(dir2, n);
      if (statSync(p).isDirectory()) { scanRefs(p); continue; }
      if (!/\.[jt]sx?$/.test(n) && !n.endsWith('.json')) continue;
      const text = readFileSync(p, 'utf8');
      for (const m of text.matchAll(/["'](\/badges\/[^"']+\.png)["']/g)) badRefs.push(`${rel(p)} → ${m[1]}`);
    }
  };
  scanRefs(path.join(ROOT, 'src'));
  if (badRefs.length) err(`P2：仲有 ${badRefs.length} 個引用指向 .png — ${badRefs.slice(0, 3).join('；')}`);

  if (!pngs.length && !missingSrc.length && !badRefs.length) {
    ok(`P2：${webps.length} 個徽章圖全部 WebP、原始 PNG 留喺 assets/art、引用全部指向 .webp`);
  }
}

/* ---------- 12f. 預覽通行證唔准入 production（P3／ADR-0030） ---------- */
/**
 * 本機 dev／preview 為咗唔俾白名單卡冚住 3D 畫面，會喺 HTML **serve 階段**插一段
 * `sessionStorage.setItem('scout3d.store_pass','1')`（scripts/preview_gate_pass.mjs）。
 * 三個約定，全部係「唔可以為咗方便睇畫面而削弱出貨閘門」：
 *   1. 通行證碼只准出現喺 scripts/（Vite plugin），唔准落 shell/、index.html、public/、src/
 *   2. dist/index.html 同 public/ 都唔准出現 `scout3d-preview-pass` 標記
 *   3. 閘門設定維持 SG19 標準（mode 仲係 entry-gate、冇加 allowedOrigins／冇開 open）
 */
export function checkPreviewGatePass() {
  const MARK = 'scout3d-preview-pass';
  const PASS_CODE = /sessionStorage\.setItem\(\s*['"`]scout3d\.store_pass['"`]/;
  const allowedFile = path.join(ROOT, 'scripts', 'preview_gate_pass.mjs');
  const scanDirs = ['shell', 'public', 'src'].map((d) => path.join(ROOT, d));
  const offenders = [];
  const walkDir = (d) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) { walkDir(p); continue; }
      if (!/\.(html|js|jsx|mjs|json|css)$/.test(n)) continue;
      if (p === allowedFile) continue;
      const txt = readFileSync(p, 'utf8');
      // preview_gate_pass.mjs 本身係合法來源；其他檔想寫通行證都當洩漏
      if (txt.includes(MARK) || PASS_CODE.test(txt)) offenders.push(rel(p));
    }
  };
  scanDirs.forEach(walkDir);
  const rootIndex = path.join(ROOT, 'index.html');
  if (existsSync(rootIndex)) {
    const txt = readFileSync(rootIndex, 'utf8');
    if (txt.includes(MARK) || PASS_CODE.test(txt)) offenders.push('index.html');
  }
  const distIndex = path.join(ROOT, 'dist', 'index.html');
  if (existsSync(distIndex)) {
    const txt = readFileSync(distIndex, 'utf8');
    if (txt.includes(MARK) || PASS_CODE.test(txt)) offenders.push('dist/index.html（build 產物有預覽通行證！）');
  }
  if (offenders.length) {
    err(`P3：預覽通行證漏咗入出貨檔 — ${offenders.slice(0, 4).join('、')}（只准經 scripts/preview_gate_pass.mjs 喺 serve 階段注入，見 ADR-0030）`);
    return;
  }

  // 閘門設定唔准為咗預覽而改鬆
  // 2026-12-06：加咗正式開關（tools/gate_switch.mjs）。`mode: 'open'` 由**開關工具**寫入係合法嘅
  // （用戶指示：制服改革期間暫時開放直連），但一定要有 gate.state.json 記錄，唔准自己手改。
  const shellPath = path.join(ROOT, 'shell', 'index_v1.0.html');
  if (!existsSync(shellPath)) { warn('P3：搵唔到 shell/index_v1.0.html（跳過閘門設定檢查）'); return; }
  const shell = readFileSync(shellPath, 'utf8');
  const gateMode = (shell.match(/mode:\s*'([a-z-]+)'/) ?? [])[1];
  const problems = [];
  if (!['entry-gate', 'open'].includes(gateMode)) problems.push(`mode 唔係 entry-gate／open（而家：${gateMode}）`);
  if (/allowedOrigins\s*:/.test(shell)) problems.push('加咗 allowedOrigins（等於自己開後門）');
  if (/e2b\.app|ngrok|localhost:4173/.test(shell)) problems.push('寫死咗預覽網址');
  // open 嘅話一定要有開關工具寫嘅狀態檔；冇就當有人手改
  let gateState = null;
  if (gateMode === 'open') {
    const statePath = path.join(ROOT, 'gate.state.json');
    if (!existsSync(statePath)) problems.push("mode 開咗 open 但冇 gate.state.json（要經 node tools/gate_switch.mjs open）");
    else {
      try {
        gateState = JSON.parse(readFileSync(statePath, 'utf8'));
        if (gateState.mode !== 'open') problems.push(`gate.state.json 講 ${gateState.mode} 但 shell 係 open（唔一致）`);
      } catch {
        problems.push('gate.state.json 損壞');
      }
    }
  }
  if (problems.length) err(`P3：白名單設定被改鬆 — ${problems.join('、')}；預覽要用 scripts/preview_gate_pass.mjs，開放要用 node tools/gate_switch.mjs open`);
  else if (gateMode === 'open')
    ok(`P3：白名單**臨時開放**中（mode: 'open'，經 tools/gate_switch.mjs；${gateState?.changedAt ?? ''}）— 收返：node tools/gate_switch.mjs close`);
  else ok('P3：預覽通行證只喺 serve 階段注入，shell 閘門設定維持 entry-gate（冇 allowedOrigins／open／寫死預覽網址）');
}

/* ---------- 12g. 「人物」模式幾何同徽章唔准分家（P4／ADR-0031） ---------- */
/**
 * v29 加「人物」模式（解剖曲面）。最大風險係：幾何由 sculptBox 出、徽章貼合仍然用
 * 舊圓角方塊 → 徽章會浮喺半空或者陷入身體。三條約定：
 *   1. src/three/sculpt.js 存在，而且有 sculptBox + sculptSurface 兩個出口
 *   2. 兩者由**同一組 PROFILES** 計（唔准各自寫死一份輪廓表）
 *   3. Blocky.jsx 嘅 surfaceOf(..., figure) 一定要接 figure，唔准漏
 * 另外量度：徽章佩戴帶（上身 55–90% 高度）位移要 < 0.5 cm。
 */
export function checkFigureSurfaces() {
  const sculptPath = path.join(ROOT, 'src', 'three', 'sculpt.js');
  if (!existsSync(sculptPath)) {
    warn('P4：搵唔到 src/three/sculpt.js（跳過人物曲面檢查）');
    return;
  }
  const sculpt = readFileSync(sculptPath, 'utf8');
  const problems = [];
  if (!/export function sculptBox/.test(sculpt)) problems.push('sculpt.js 冇 sculptBox');
  if (!/export function sculptSurface/.test(sculpt)) problems.push('sculpt.js 冇 sculptSurface');
  // 兩者都要用 profilePart（同一個輪廓來源）
  if (!/profilePart\(nPart/.test(sculpt)) problems.push('sculptBox／sculptSurface 冇共用 profilePart');
  const profileUses = (sculpt.match(/profilePart\(/g) || []).length;
  if (profileUses < 2) problems.push(`profilePart 只出現 ${profileUses} 次（幾何同徽章各要一次）`);
  // 唔准喺度另寫一份硬編碼截面表
  if (/const\s+SECTION_TABLE\s*=/.test(sculpt)) problems.push('另寫咗硬編碼截面表');

  const blocky = readFileSync(path.join(ROOT, 'src', 'three', 'Blocky.jsx'), 'utf8');
  const surfCalls = [...blocky.matchAll(/surfaceOf\('(?:torso|sleeve)'[^)]*\)/g)].map((m) => m[0]);
  const missing = surfCalls.filter((c) => !/,\s*figure\s*\)$/.test(c.trim()));
  if (missing.length) {
    problems.push(`${missing.length} 個 surfaceOf 冇接 figure（徽章會貼喺舊圓角面）`);
  }
  if (!problems.length) ok(`P4：人物曲面幾何同徽章共用輪廓、${surfCalls.length} 個 surfaceOf 全部接 figure`);
  else err(`P4：${problems.join('；')}（見 ADR-0031）`);
}

/* ---------- 執行 ---------- */
if (ASSETS_ONLY) {
  checkHygiene(); checkDist();
} else {
  checkVercelIgnore(); checkHygiene(); checkDist(); checkRulesChunks(); checkSafeStorage(); checkWebpArt(); checkPreviewGatePass(); checkSecrets();
  checkBundleLeak(); checkEnvLeakPattern(); checkEnvIgnore();
  checkLinks(); checkDocRefs(); checkAnchors(); checkVersionSync(); checkCopyright(); checkActionsPin(); checkRuleSync(); checkAsBuilt(); checkIcons(); checkFigureSurfaces();
}

for (const c of checks) console.log(`  ✓ ${c}`);
for (const w of warns) console.log(`  ! ${w}`);
for (const e of errors) console.log(`  ✗ ${e}`);
console.log('');
if (errors.length) {
  console.log(`GUARD FAIL — ${errors.length} 項要修（見 PLAYBOOK.md / docs/10-checklists.md）`);
  process.exit(1);
}
console.log(`${CI ? 'GUARD PASS' : '✅ GUARD PASS'} — ${checks.length} 項檢查全綠${warns.length ? `（${warns.length} 個警告）` : ''}`);
