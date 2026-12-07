#!/usr/bin/env node
// SCOUT3D · 舊制（改革前）鎖定快照 — v1.0 · © SCOUT SYSTEM
//
// 用戶 2026-12-06：「先完成舊的，因為這是我們要用的鎖定後再加入新的徽章建議的 3D 公仔」。
// 呢個 script 由**現有**嘅 body.js／badgeLayout.js／6 份規則 JSON 抽出公仔幾何同每章位置，
// 寫成 compare/locked-old.json。之後任何人改咗數字，tests/lock_old.test.mjs 都會爆。
//
// 用法：
//   node tools/lock_old.js          # 檢查（唔寫檔）
//   node tools/lock_old.js --write  # 重新鎖定（只有用戶同意改舊制先好做）
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BODIES, layout, shirtBox } from '../src/three/body.js';
import { placeAll } from '../src/three/badgeLayout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'compare', 'locked-old.json');

export const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];
export const GENDERS = ['boy', 'girl'];
/** 領袖要逐套制服鎖（u1–u6 制服唔同、徽章位置唔同）；其他支部一套 */
export const LEADER_UNIFORMS = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];
const r3 = (v) => Math.round(v * 1000) / 1000;

/** 公仔骨架數字（cm）——只抽會影響外表／徽章位嘅欄位 */
function bodyOf(section, gender) {
  const B = BODIES[section][gender];
  const L = layout(gender, section);
  const SB = shirtBox(L, { tucked: true });
  return {
    height: B.height,
    top: r3(L.top), // 膊頭
    torso: { w: B.torso.w, h: B.torso.h, d: B.torso.d, y: B.torso.y },
    shirtBox: { w: SB.w, h: r3(SB.h), d: SB.d, y: r3(SB.y) }, // 衫腳 = 褲腰（ADR-0034）
    leg: { w: B.leg.w, d: B.leg.d, y: B.leg.y, top: B.leg.top, gap: B.leg.gap },
    shoe: { w: B.shoe.w, h: B.shoe.h, d: B.shoe.d, z: B.shoe.z },
    sleeve: { len: B.sleeve.len, band: B.sleeve.band, w: B.sleeve.w, d: B.sleeve.d },
    neck: { w: B.neck.w, h: B.neck.h, d: B.neck.d },
    head: { w: B.head.w, h: B.head.h, d: B.head.d },
    waist: B.waist ?? null,
    shortsBottom: B.shortsBottom ?? null,
    skirtBottom: B.skirtBottom ?? null,
  };
}

/** 一章一位（cm）：torso 用 x/y；袖用 u/v */
function badgeRow(p) {
  const row = {
    id: p.id,
    mount: p.mount,
    shape: p.shape ?? null,
    w: r3(p.w),
    h: r3(p.h),
  };
  if (p.mount === 'torso') {
    row.x = r3(p.x);
    row.y = r3(p.y);
    row.z = r3(p.z);
  } else {
    row.u = r3(p.u);
    row.v = r3(p.v);
  }
  if (p.choice) row.choice = p.choice;
  return row;
}

export function snapshot() {
  const out = {
    version: 'v1.0',
    lockedAt: '2026-12-06',
    note:
      '舊制（徽章改革前）鎖定：6 支部 × 男女，領袖加 6 套制服。數字全部嚟自 src/three/body.js、' +
      'src/three/badgeLayout.js 同 src/data/*_rules_v1.0.json，唔可以手改。' +
      '2026-12-06 已按用戶明確要求把童軍左袖修正為 5 厘米航空／香港青年獎勵計劃／海上活動優先菱形組、' +
      '8.2 厘米中心的社區參與章，以及不重疊的七個專科位置。' +
      '用 tools/lock_old.js --write 重新產生；tests/lock_old.test.mjs 會擋住任何未經確認嘅改動。',
    sections: {},
  };
  for (const section of SECTIONS) {
    const rules = JSON.parse(readFileSync(path.join(ROOT, 'src/data', `${section}_rules_v1.0.json`), 'utf8'));
    const entry = { name: rules.section?.zh ?? section, genders: {} };
    for (const gender of GENDERS) {
      const uniforms = section === 'leader' ? LEADER_UNIFORMS : [null];
      const g = { body: bodyOf(section, gender), uniforms: {} };
      for (const uniform of uniforms) {
        const key = uniform ?? 'standard';
        const placed = placeAll(rules, gender, { uniform });
        const rows = placed
          .filter((p) => (p.mount === 'torso' && p.x !== undefined) || ((p.mount === 'l' || p.mount === 'r') && p.u !== undefined))
          .map(badgeRow)
          .sort((a, b) => (a.id + a.key).localeCompare(b.id + b.key));
        g.uniforms[key] = { count: rows.length, badges: rows };
      }
      entry.genders[gender] = g;
    }
    out.sections[section] = entry;
  }
  return out;
}

/** 只比對「有冇變」；回傳差異列表（空 = 一致） */
export function diff(locked, fresh) {
  const out = [];
  const walk = (a, b, p) => {
    if (typeof a === 'number' && typeof b === 'number') {
      if (Math.abs(a - b) > 1e-6) out.push(`${p}: ${a} → ${b}`);
      return;
    }
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
      if (a !== b) out.push(`${p}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
      return;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      const A = a ?? [],
        Bv = b ?? [];
      if (A.length !== Bv.length) out.push(`${p}: 數量 ${A.length} → ${Bv.length}`);
      for (let i = 0; i < Math.max(A.length, Bv.length); i++) walk(A[i], Bv[i], `${p}[${i}]`);
      return;
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) walk(a[k], b[k], p ? `${p}.${k}` : k);
  };
  walk(locked, fresh, '');
  return out;
}

/* ---- CLI ---- */
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const write = process.argv.includes('--write');
  const fresh = snapshot();
  if (write || !existsSync(OUT)) {
    writeFileSync(OUT, `${JSON.stringify(fresh)}\n`); // compact：~200 KB
    const n = Object.values(fresh.sections).reduce(
      (m, s) => m + Object.values(s.genders).reduce((q, g) => q + Object.values(g.uniforms).reduce((r, u) => r + u.count, 0), 0),
      0,
    );
    console.log(`✓ 已鎖定：${path.relative(ROOT, OUT)}（6 支部、${n} 個章位置）`);
  } else {
    const locked = JSON.parse(readFileSync(OUT, 'utf8'));
    const d = diff(locked, fresh);
    if (d.length) {
      console.error(`✗ 舊制鎖定已變（${d.length} 處）— 未經確認唔可以改舊制：`);
      for (const line of d.slice(0, 25)) console.error(`   ${line}`);
      process.exitCode = 1;
    } else {
      console.log('✓ 舊制鎖定一致（6 支部 × 男女、領袖 6 套制服）');
    }
  }
}
