// 規則資料入口（小童軍、幼童軍、童軍、深資童軍、樂行童軍、成年成員）— v1.0 · © SCOUT SYSTEM
//
// **第 13 項（2026-11）**：以前六個支部嘅規則 JSON 全部靜態 import。
// 加埋 ~700 kB（minified），入口 chunk 因此變成 858 kB 文字——第一次出畫面之前就要
// parse 晒六個支部嘅章表，但用戶通常只會睇一個支部。
// 而家：
//   · `loadRules(id)` → 一個 `import()`；Vite 逐個切 chunk，用到先下載（之後 module cache）
//   · `SECTIONS[id]`  → **同步** getter，只回「已載入」嘅支部；未載入 = undefined（唔 throw）
//   · 支部清單／名字喺 ./rulesMeta.js（冇 JSON；切換掣即刻畫得到）
//
// 載入係非同步，所以 App 切支部時會有一個「載入中」狀態（見 App.jsx），
// 但資料本身、驗證、次序全部照舊，冇任何規則內容改動。
import DISTRICTS from './districts_v1.0.json';
import PATROLS from './patrols_v1.0.json';
import { validateRules } from './validate.js';
import { SECTION_IDS, SECTION_NAMES, DEFAULT_SECTION } from './rulesMeta.js';

export { SECTION_IDS, SECTION_NAMES, DEFAULT_SECTION };
export { DISTRICTS, PATROLS };

/**
 * 每個支部一個 loader。用物件字面值（唔係 `import(變數)`），
 * Rollup 先可以靜態分析、逐個切 chunk。
 */
const LOADERS = {
  grasshopper: () => import('./grasshopper_rules_v1.0.json'),
  cub: () => import('./cub_rules_v1.0.json'),
  scout: () => import('./scout_rules_v1.0.json'),
  venture: () => import('./venture_rules_v1.0.json'),
  rover: () => import('./rover_rules_v1.0.json'),
  leader: () => import('./leader_rules_v1.0.json'),
};

/** 已載入嘅支部（id → 規則物件）；未載入唔會出現在呢個 object */
const loaded = {};

/** JSON module 可能被 default 包住（vite 同 esbuild 都係） */
const unwrap = (m) => (m && m.badges ? m : m?.default);

/** 同一個支部被兩個地方同時叫：只落一次 */
const inflight = new Map();

/** 規則資料驗證錯誤（邊個支部載入就先驗邊個；切支部會累加） */
export const RULE_ERRORS = [];

/**
 * 載入某個支部嘅規則。
 * id 唔存在 → reject（唔好靜靜回個空規則，否則會變成「所有章都唔見」更難查嘅症狀）。
 * @param {string} id
 * @returns {Promise<object>}
 */
export function loadRules(id) {
  if (loaded[id]) return Promise.resolve(loaded[id]);
  const load = LOADERS[id];
  if (!load) return Promise.reject(new Error(`未知支部：${id}`));
  if (!inflight.has(id)) {
    inflight.set(
      id,
      load()
        .then(unwrap)
        .then((rules) => {
          const errors = validateRules(rules);
          if (errors.length) {
            console.warn(`[rules] ${id} 資料有問題：${errors.join('；')}`);
            RULE_ERRORS.push(...errors.map((e) => `${rules.section?.zh ?? id}：${e}`));
          }
          loaded[id] = rules;
          return rules;
        })
        .finally(() => inflight.delete(id)),
    );
  }
  return inflight.get(id);
}

/** 載入全部支部（測試、同埋要跨支部對照嘅工具用） */
export const loadAllRules = () => Promise.all(SECTION_IDS.map((id) => loadRules(id)));

/** 同步查詢（未載入 = undefined）。用 Proxy 令 `SECTIONS[id]` 寫法照舊。 */
export const SECTIONS = new Proxy(loaded, {
  get: (target, key) => (typeof key === 'symbol' ? undefined : target[key]),
  has: (target, key) => key in target,
  ownKeys: (target) => Reflect.ownKeys(target),
  getOwnPropertyDescriptor: (target, key) =>
    key in target ? { configurable: true, enumerable: true, value: target[key] } : undefined,
});

/** 同步 getter：`rulesFor('scout')`；未載入回 undefined */
export const rulesFor = (id) => loaded[id];

/**
 * 搵徽章；搵唔到 = **null**（唔 throw）。
 * 為咩：一個過期嘅 selected id（例如改完規則 JSON、或者 state 未同步）以前會喺 render
 * 期間 throw，跟住成個 app 白屏。資料問題應該由 validateRules／build 攔；
 * runtime 只負責「唔好死」——搵唔到就當冇選中（見 src/App.jsx InfoCard）。
 */
export function badgeById(rules, id) {
  return rules?.badges?.find((x) => x.id === id) ?? null;
}

/** 「《儀容與制服手冊》p.24」呢類字串 */
export function sourceLines(rules, lang, list) {
  return (list || []).map((s) => {
    const src = rules?.sources?.[s.ref];
    const name = src ? (lang === 'en' ? src.en || src.zh : src.zh) : s.ref;
    return { ref: s.ref, name, page: s.page, url: src?.url ?? null };
  });
}
