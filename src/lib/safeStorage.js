// 安全讀寫 localStorage — v1.0 · © SCOUT SYSTEM
//
// 為咩要包住：Safari 私隱模式／部分企業政策下，`localStorage` 一存取就 throw
// （QuotaExceededError 或者直接 SecurityError）。以前每個呼叫點各自 try/catch，
// 漏一個就會「成個 app 白畫面」——而呢種 bug 只會喺某啲用戶嘅瀏覽器出現，好難重現。
//
// 所以：全 app 只經呢兩個函數讀寫；讀唔到 = null、寫唔到 = 靜靜當冇事（唔影響今次操作）。
// `scripts/i18n_check_v1.0.mjs` L3 會檢查「localStorage 附近有 try/catch」，呢個檔就係答案。

/** 讀（讀唔到回 null，唔會 throw） */
export function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // 私隱模式／被封鎖：當冇存過
    return null;
  }
}

/** 寫（寫唔入就靜靜放棄，唔會 throw；呼叫方唔需要處理） */
export function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // 私隱模式／額滿：今次操作照做，只係下次開唔返
  }
}
