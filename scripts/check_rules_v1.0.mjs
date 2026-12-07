#!/usr/bin/env node
// SCOUT3D 規則資料檢查 — v1.0 · © SCOUT SYSTEM
// build 前跑：資料唔齊（冇來源／冇頁碼／待確認冇原因／圖案檔唔見咗）就 fail，唔出貨。
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRules } from '../src/data/validate.js';

export const VERSION = 'v1.0';
const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
/** 圖片可能係 .webp（主用）或 .png（舊版／後備）；兩個都查 */
const pub = (file) => {
  const p = fileURLToPath(new URL(`../public${file}`, import.meta.url));
  if (existsSync(p)) return true;
  const alt = p.replace(/\.(webp|png)$/, (m) => (m === '.webp' ? '.png' : '.webp'));
  return existsSync(alt);
};

let failed = 0;
for (const id of SECTIONS) {
  const rules = read(`src/data/${id}_rules_v1.0.json`);
  const errors = validateRules(rules);
  for (const b of rules.badges) {
    for (const a of Array.isArray(b.art) ? b.art : [b.art]) if (!pub(a.file)) errors.push(`${b.id}：圖案 ${a.file} 唔存在`);
    for (const c of b.choices || []) if (c.art && !pub(c.art.file)) errors.push(`${b.id}：選項 ${c.id} 圖案 ${c.art.file} 唔存在`);
  }
  if (errors.length) {
    failed += errors.length;
    console.error(`✗ ${rules.section.zh} 規則資料有 ${errors.length} 個問題：`);
    for (const e of errors) console.error(`  - ${e}`);
    continue;
  }
  const pending = rules.badges.filter((b) => b.status === 'pending').map((b) => b.id);
  console.log(`✓ ${rules.section.zh} 規則資料 ${rules.fileVersion} 通過（${rules.badges.length} 個徽章、${rules.garments.length} 件衣物）`);
  console.log(`  核對狀態：${rules.review.status}；待確認：${pending.join(', ') || '無'}`);
  if (rules.variants?.length) {
    console.log(`  制服款式：${rules.variants.map((v) => `${v.zh.name}（換 ${v.garments.length} 件）`).join('、')}`);
  }
}

/* ---------- 新建議規則（compare/rules-new/，可選） ---------- */
// 2026-12-01 工作小組簡報重建出嚟嘅規則。每份都要：
//  1. 通過 validateRules
//  2. 每個章都有 sources 指返 PPT 頁碼
//  3. 有 proposal.changed（紅字＝新增或移位）
const NEW_DIR = 'compare/rules-new';
for (const id of SECTIONS) {
  const p = `${NEW_DIR}/${id}_rules_v1.0.json`;
  let rules;
  try {
    rules = read(p);
  } catch {
    continue; // 未有新建議就跳過
  }
  const errors = validateRules(rules);
  for (const b of rules.badges) {
    const hasPpt = (b.sources ?? []).some((x) => x.ref === 'PPT' && x.page);
    if (!hasPpt) errors.push(`${b.id}：新建議每章都要有 sources 指返 PPT 頁碼`);
    // 建議／比較係 production fetch 嘅獨立 JSON；漏咗任何候選圖會喺 useTexture
    // 變成 Suspense rejection，最終只會睇到整個 3D 舞台「載入失敗」。
    // 同現行規則一樣，喺 build 前將所有靜態圖逐一擋住。
    for (const a of Array.isArray(b.art) ? b.art : [b.art]) if (a?.file && !pub(a.file)) errors.push(`${b.id}：建議圖案 ${a.file} 唔存在`);
    for (const c of b.choices || []) if (c.art?.file && !pub(c.art.file)) errors.push(`${b.id}：建議選項 ${c.id} 圖案 ${c.art.file} 唔存在`);
  }
  if (!rules.proposal?.changed?.length) errors.push('proposal.changed 係空：簡報嘅紅字（新增或移位）要記錄');
  if (!rules.sources?.PPT) errors.push('sources 缺 PPT（要記低簡報出處）');
  if (errors.length) {
    failed += errors.length;
    console.error(`✗ ${rules.section?.zh ?? id} 新建議規則有 ${errors.length} 個問題：`);
    for (const e of errors.slice(0, 12)) console.error(`  - ${e}`);
    if (errors.length > 12) console.error(`  …仲有 ${errors.length - 12} 個`);
    continue;
  }
  const rows = rules.proposal?.rows?.length ?? 0;
  console.log(`✓ ${rules.section.zh} 新建議 ${rules.fileVersion}（${rules.badges.length} 章、${rows} 行、${rules.proposal.changed.filter((c) => c.red).length} 項紅字）`);
}

// 帽章／帽帶圖案（手冊 P.102）：海童軍帽帶、童軍帽章、深資海童軍帽章
for (const f of ['/badges/sea_scout_cap_tally.webp', '/badges/scout_cap_badge.webp', '/badges/venture_sea_cap_badge.webp']) {
  if (!pub(f)) {
    failed += 1;
    console.error(`✗ 帽章圖案 ${f} 唔存在`);
  }
}

// 地域章、區章：每個圖案都要喺 public/ 入面
const d = read('src/data/districts_v1.0.json');
const missing = [];
let n = 0;
for (const r of d.regions) {
  if (r.badge && !pub(r.badge.file)) missing.push(r.badge.file);
  for (const x of r.districts) {
    n += 1;
    if (!pub(x.file)) missing.push(x.file);
  }
}
if (missing.length) {
  failed += missing.length;
  console.error(`✗ 地域章／區章圖案唔見咗：${missing.join(', ')}`);
} else {
  console.log(`✓ 地域及區 ${d.fileVersion}：${d.regions.length} 個地域、${n} 個區，圖案齊`);
}

// 童軍小隊章：32 隊，每隊都要有圖案同兩個隊色
const pt = read('src/data/patrols_v1.0.json');
const bad = pt.patrols.filter((p) => !pub(p.file) || !Array.isArray(p.hex) || p.hex.length !== 2 || !p.zh || !p.en || !p.colours?.zh || !p.colours?.en);
if (bad.length || pt.patrols.length !== 32) {
  failed += bad.length || 1;
  console.error(`✗ 小隊資料有問題（${pt.patrols.length} 隊）：${bad.map((p) => p.id).join(', ')}`);
} else {
  console.log(`✓ 童軍小隊 ${pt.fileVersion}：${pt.patrols.length} 隊，圖案齊`);
}
/* ---------- 反向檢查：public/badges 入面每個檔都要有人用（S7 減肥＋防改名漏清） ---------- */
// 向前檢查只保證「引用嘅圖存在」；呢度保證「部署嘅圖都有人用」。
// 以前已經有 4 個孤兒（改名／換圖之後留低）靜靜跟住出貨，佔用 5MB 額度。
// 例外：帽章等由 code 直接引用嘅圖（CAP_ART），唔喺 JSON 入面。
export const CAP_ART = [
  '/badges/sea_scout_cap_tally.webp',
  '/badges/scout_cap_badge.webp',
  '/badges/venture_sea_cap_badge.webp',
  '/badges/cub_cap_badge.webp',
  '/badges/leader/sea_leader_cap_badge.webp',
  '/badges/leader/mess_cap_badge.webp',
  '/badges/leader/lapel_fleur.webp',
  '/badges/leader/gilwell_tartan.webp',
];
/** 動態繪製嘅底圖（meritCanvas／troopTape／nameTag 用，唔會逐個 JSON 引用） */
export const RUNTIME_ART = [
  '/badges/meritorious_base_red.webp',
  '/badges/meritorious_base_purple.webp',
  '/badges/meritorious_base_blue.webp',
];

export function referencedArt() {
  const used = new Set([...CAP_ART, ...RUNTIME_ART]);
  const walk = (o) => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'file' && typeof v === 'string' && v.startsWith('/badges/')) used.add(v);
      walk(v);
    }
  };
  for (const id of SECTIONS) walk(read(`src/data/${id}_rules_v1.0.json`));
  for (const f of ['src/data/districts_v1.0.json', 'src/data/patrols_v1.0.json']) walk(read(f));
  // 新建議規則（compare 頁會 render 呢啲圖，所以一樣要當「有人用」）
  for (const id of SECTIONS) {
    const p = `compare/rules-new/${id}_rules_v1.0.json`;
    if (existsSync(new URL(`../${p}`, import.meta.url))) walk(read(p));
  }
  return used;
}

export function orphanArt() {
  const used = referencedArt();
  const dir = fileURLToPath(new URL('../public/badges/', import.meta.url));
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const rel = `/badges/${path.relative(dir, p).split(path.sep).join('/')}`;
      if (!used.has(rel)) out.push({ file: rel, bytes: statSync(p).size });
    }
  };
  walk(dir);
  return out.sort((a, b) => b.bytes - a.bytes);
}

const orphans = orphanArt();
if (orphans.length) {
  failed += orphans.length;
  console.error(`✗ public/badges 有 ${orphans.length} 個冇人引用嘅圖（${(orphans.reduce((s, o) => s + o.bytes, 0) / 1024).toFixed(1)} KB）：`);
  for (const o of orphans) console.error(`  - ${o.file}（${(o.bytes / 1024).toFixed(1)} KB）`);
  console.error('  刪咗佢，或者喺 check_rules_v1.0.mjs 嘅 CAP_ART／RUNTIME_ART 登記（如果係 code 直接引用）。');
} else {
  console.log('✓ public/badges：冇冇人引用嘅圖（反向引用檢查）');
}

if (failed) process.exit(1);
