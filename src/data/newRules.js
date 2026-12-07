// 新建議規則入口（compare/rules-new 嘅 6 份）— v3 · © SCOUT SYSTEM
//
// 用戶 2026-12-06：「點另一個分頁再選可以看齊建議的」
//
// 舊制喺 `src/data/*.json`（已鎖定，唔准改）；新建議喺 `compare/rules-new/*.json`。
//
// **點解用 fetch 而唔係 `import()`**：
//   規則 JSON 係靜態資產，按支部分開 fetch 更實際：睇邊個先落邊個，瀏覽器 cache 照用。
//   `import()` 會全部入 bundle，第一次載入就要食晒 0.74 MB。
//
// 檔案由 `scripts/sync_new_rules.mjs` 喺 build 前複製去 `public/rules-new/`（唔手動抄，免分叉）。
import { SECTION_IDS } from './rulesMeta.js';

const BASE = 'rules-new';

const loaded = {};
const inflight = new Map();

/**
 * 載入某個支部嘅新建議規則。
 * 搵唔到 → reject（唔好靜靜回空規則，否則會變成「所有章都唔見」更難查嘅症狀）。
 * @param {string} id
 * @returns {Promise<object>}
 */
export function loadNewRules(id) {
  if (loaded[id]) return Promise.resolve(loaded[id]);
  if (!SECTION_IDS.includes(id)) return Promise.reject(new Error(`未知支部（新建議）：${id}`));
  if (inflight.has(id)) return inflight.get(id);

  const url = `${import.meta.env?.BASE_URL ?? '/'}${BASE}/${id}_rules_v1.0.json`;

  const p = fetch(url, { cache: 'no-cache' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((rules) => {
      if (!rules?.badges) throw new Error(`新建議 ${id} 格式唔對（冇 badges）`);
      loaded[id] = rules;
      return rules;
    })
    .catch((e) => {
      console.warn(`[newRules] ${id} 載入失敗（${url}）：`, e);
      throw e;
    })
    .finally(() => inflight.delete(id));

  inflight.set(id, p);
  return p;
}

/** 同步查詢（未載入 = undefined） */
export const newRulesFor = (id) => loaded[id];

/** 6 份有邊幾份已載入 */
export const newSectionsReady = () => SECTION_IDS.filter((id) => !!loaded[id]);
