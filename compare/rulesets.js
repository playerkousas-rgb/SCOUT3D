// SCOUT3D 徽章改革比對 — 兩個規則集 v1.0 · © SCOUT SYSTEM
//
// 一個規則集 = 6 份支部 JSON（同 app 用嘅一模一樣格式）＋ 版本標籤。
//   舊 = src/data/*_rules_v1.0.json（用戶 2026-12-06 鎖定，compare/locked-old.json）
//   新 = compare/rules-new/*_rules_v1.0.json（用戶提供新規則之後才存在）
//
// 呢個檔案唔會「估」新規則：搵唔到檔案就回 { status: 'missing' }，
// UI 會照實講「等你的新建議」，唔會用舊規則扮新規則。
import { figureFor } from './render.js';

export const SECTIONS = [
  ['grasshopper', '小童軍'],
  ['cub', '幼童軍'],
  ['scout', '童軍'],
  ['venture', '深資童軍'],
  ['rover', '樂行童軍'],
  ['leader', '領袖'],
];
export const GENDERS = [
  ['boy', '男'],
  ['girl', '女'],
];
export const VIEWS = [
  ['front', '正面', 0],
  ['side', '側面', Math.PI / 2],
  ['back', '背面', Math.PI],
];

const cache = new Map();

/** 載入一個支部嘅規則；搵唔到就回 null（唔 fallback，唔估） */
export async function loadRulesOf(set, section) {
  const key = `${set}|${section}`;
  if (cache.has(key)) return cache.get(key);
  const url = set === 'old' ? `../src/data/${section}_rules_v1.0.json` : `./rules-new/${section}_rules_v1.0.json`;
  let out = null;
  try {
    // no-cache：每次問伺服器驗證（dev server 會 304／200），確保睇到最新嘅新建議規則。
    // 之前用 force-cache 會令改完 JSON 之後比對頁仍然顯示舊建議（快取唔會失效）。
    const r = await fetch(url, { cache: 'no-cache' });
    if (r.ok) out = await r.json();
  } catch {
    out = null;
  }
  cache.set(key, out);
  return out;
}

/** 新規則包係咪存在（有任何一份就當存在） */
export async function newSetStatus() {
  const files = await Promise.all(SECTIONS.map(([id]) => loadRulesOf('new', id)));
  const have = files.map((f, i) => (f ? SECTIONS[i][0] : null)).filter(Boolean);
  return { present: have.length > 0, sections: have, total: SECTIONS.length };
}

/**
 * 出一隻公仔（同 app 一樣嘅幾何＋徽章位）。
 * @returns {{ status: 'ok'|'missing', fig?, label }}
 */
export async function figureOf(set, section, gender, { uniform = null, variant = 'default', picks = null } = {}) {
  const rules = await loadRulesOf(set, section);
  if (!rules) return { status: 'missing', label: set === 'new' ? '新建議未提供' : '規則檔缺失' };
  const r = variant === 'default' ? rules : applyVariant(rules, variant);
  const fig = figureFor({ rules: r, section, gender, uniform, occasion: 'formal', picks });
  const suffix = variant === 'default' ? '' : `（${variantLabel(rules, variant)}）`;
  return { status: 'ok', fig, label: (set === 'new' ? '新建議' : '舊制（鎖定）') + suffix };
}

/**
 * 換釘法：把 badge.alternates 入面同名嘅 anchor 換上去。
 * 例：深資童軍段章／金帶 2×2 ↔ 1×4（簡報第 25 頁 vs 現行排法）。
 * @param {object} rules
 * @param {string} variant  alternates[].id
 */
export function applyVariant(rules, variant) {
  const out = structuredClone(rules);
  for (const b of out.badges) {
    const alt = (b.alternates ?? []).find((x) => x.id === variant);
    if (alt?.anchor) {
      b.anchor = alt.anchor;
      if (alt.anchor.side) b.side = alt.anchor.side;
    }
  }
  return out;
}

/** 呢個支部有邊啲釘法揀（由 badge.alternates 收集） */
export function variantsOf(rules) {
  const seen = new Map();
  for (const b of rules?.badges ?? []) {
    for (const a of b.alternates ?? []) {
      if (!seen.has(a.id)) seen.set(a.id, { id: a.id, zh: a.zh, en: a.en, when: a.when, count: 0 });
      seen.get(a.id).count += 1;
    }
  }
  return [...seen.values()];
}

export function variantLabel(rules, variant) {
  const v = variantsOf(rules).find((x) => x.id === variant);
  return v?.zh ?? variant;
}

/** 一章一位嘅可比對鍵（同一章可能左右袖都有：用 key） */
export function badgeMap(badges) {
  const m = new Map();
  for (const b of badges) {
    const k = b.key ?? b.id;
    m.set(k, {
      id: b.id,
      key: k,
      mount: b.mount,
      shape: b.shape ?? null,
      w: b.w,
      h: b.h,
      x: b.x,
      y: b.y,
      z: b.z,
      u: b.u,
      v: b.v,
    });
  }
  return m;
}

const r1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);

/**
 * 兩套規則逐章比對。
 * @returns {{onlyOld: [], onlyNew: [], changed: [], same: number}}
 */
export function compareBadges(oldBadges, newBadges) {
  const A = badgeMap(oldBadges);
  const B = badgeMap(newBadges);
  const onlyOld = [];
  const onlyNew = [];
  const changed = [];
  let same = 0;
  for (const [k, a] of A) {
    const b = B.get(k);
    if (!b) {
      onlyOld.push(a);
      continue;
    }
    const diffs = {};
    if (r1(a.w) !== r1(b.w) || r1(a.h) !== r1(b.h))
      diffs.size = [
        [r1(a.w), r1(a.h)],
        [r1(b.w), r1(b.h)],
      ];
    if (a.mount === 'torso' && (r1(a.x) !== r1(b.x) || r1(a.y) !== r1(b.y)))
      diffs.pos = [
        [r1(a.x), r1(a.y)],
        [r1(b.x), r1(b.y)],
      ];
    if ((a.mount === 'l' || a.mount === 'r') && (r1(a.u) !== r1(b.u) || r1(a.v) !== r1(b.v)))
      diffs.pos = [
        [r1(a.u), r1(a.v)],
        [r1(b.u), r1(b.v)],
      ];
    if (a.mount !== b.mount) diffs.mount = [a.mount, b.mount];
    if (a.shape !== b.shape) diffs.shape = [a.shape, b.shape];
    if (Object.keys(diffs).length) changed.push({ key: k, id: a.id, diffs });
    else same++;
  }
  for (const [k, b] of B) if (!A.has(k)) onlyNew.push(b);
  return { onlyOld, onlyNew, changed, same };
}
