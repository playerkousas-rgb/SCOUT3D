// 支部清單（唔含規則 JSON）— v1.0 · © SCOUT SYSTEM
//
// 為咩要分開（第 13 項）：六個支部嘅規則 JSON 加埋 ~700 kB（minified），以前全部係靜態 import，
// 一次過塞入入口 chunk，第一次出畫面之前就要 parse 晒六個支部嘅章表（實測 entry 858 kB 文字）。
// 而家呢個檔案只留「有邊幾個支部、叫咩名、預設邊個」——極細、同步；
// 規則 JSON 就逐個支部變成獨立 chunk，用到先下載（載完 module cache 住，切返去唔會再落）。
//
// 呢度嘅 zh／en 由 scripts/check_rules_v1.0.mjs 同 src/data/*_rules_v1.0.json 核對，
// 所以唔會出現「選單寫 A、資料係 B」。

/** 支部（次序 = 頂部切換掣次序） */
export const SECTION_IDS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

/** 支部名（中／英）：切換掣唔需要等規則 JSON 都畫得出 */
export const SECTION_NAMES = {
  grasshopper: { zh: '小童軍', en: 'Grasshopper Scouts' },
  cub: { zh: '幼童軍', en: 'Cub Scouts' },
  scout: { zh: '童軍', en: 'Scouts' },
  venture: { zh: '深資童軍', en: 'Venture Scouts' },
  rover: { zh: '樂行童軍', en: 'Rover Scouts' },
  leader: { zh: '領袖', en: 'Leaders' },
};

/** 預設支部（第一次載入就要，揀最細嗰份資料：小童軍 30 kB） */
export const DEFAULT_SECTION = 'grasshopper';
