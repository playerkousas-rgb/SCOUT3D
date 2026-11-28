# ADR 0027 — 規則 JSON 由「一次過載入」改為「逐個支部接需載入」

Status: accepted · 2026-11-28

## 背景（實測數字，2026-11-28）

`src/data/*_rules_v1.0.json` 六個支部加埋 **~700 kB（minified）**，約 **153 kB（gzip）**。
之前全部係 `src/data/rules.js` 頂部嘅靜態 `import`，所以：

- 入口 chunk `dist/assets/index-*.js` = **858 kB 文字 / 197 kB gzip**；
- 第一次出畫面之前就要 **parse 晒六個支部**嘅章表、衣物、來源頁，
  但任何一個用戶通常只會睇 **一個** 支部（小童軍 30 kB、童軍 392 kB）。

即係話：睇小童軍嘅人，白白下載＋解析咗 670 kB 同自己無關嘅規則資料。

## 決定

1. `src/data/rules.js` 唔再靜態 import 任何規則 JSON，改成
   `LOADERS = { scout: () => import('./scout_rules_v1.0.json'), … }`；
   `loadRules(id)` 回 Promise，**同一個支部只下載一次**（`inflight` 去重 + `loaded` 快取）。
2. 支部清單同名字搬去 `src/data/rulesMeta.js`（冇 JSON、極細、同步），
   頂部切換掣即刻畫得出，唔需要等資料。
3. `SECTIONS` 保留做 **同步 getter（Proxy）**，只回已載入嘅支部；
   未載入 = `undefined`（唔 throw）。所有用 `SECTIONS[id]` 嘅地方都當「可能未有」處理。
4. `App` 分兩層：
   - 外層 `App`：負責 `loadRules(section)`、載入中／失敗（有重試掣），**唔會**用半份資料 render；
   - 內層 `AppBody`：收到已載入嘅 `rules` 才畫畫面，切支部時唔會 unmount（state 保留）。
5. 需要跨支部資料嘅地方自己確保已載入：
   - `SourcesTab`（六份文件）：先用 `documentList()` 睇有冇，冇就 `loadRules` 幾個支部；
   - `Scene` / `Blocky` / `ExportPanel` / `ScoutOutfitTab` / `LeaderOutfitTab`：
     一律由 `App` 傳入 `rules`，唔再靠 `SECTIONS[section]` 碰運氣。

## 點解唔係其他做法

- **只拆 i18n**：試過（`src/i18n.zh.jsx`），靜態 import 令佢照樣留在入口 chunk，bundle 冇細過，
  仲整爆 17 個讀 `i18n.jsx` 原文嘅測試 → 已回退。i18n 係「即刻要」嘅文案，唔適合接需載入。
- **`fetch('/data/xx.json')`**：要處埋 base path、cache header、離線（PWA）同錯誤重試；
  `import()` 由 Vite 直接切 chunk + 帶 hash，cache 同部署最省事。
- **一次過 `loadAllRules()` 再畫**：等於冇改善（仍然要等 153 kB gzip）。
- **`React.lazy` 包住整個畫面**：會令 SSR／測試要處理 Suspense，而且切支部會 unmount 晒
  （衣著、選項全部重設）——而家用「外層守門 + 內層保留」就冇呢個副作用。

## 後果

- 入口 chunk：**858 kB → 201 kB 文字（197 kB → 63 kB gzip）**；
  六個規則 chunk：小童軍 22 kB、幼童軍 117 kB、童軍 301 kB、深資 127 kB、樂行 104 kB、領袖 199 kB。
- 第一次載入要多一個 RTT（規則 chunk）；但睇小童軍嘅人由「download+parse 858 kB」
  變成「201 kB + 22 kB」。切過嘅支部 module cache 住，再切返去唔會再落。
- 新增 `guard.mjs` **S12** 三條約定，防止未來改動令入口再肥返：
  1. `src/data/rules.js` 唔准靜態 import 規則 JSON；
  2. `rulesMeta.js` 嘅支部清單／名字要同 JSON 一致、每個支部要有 loader；
  3. 有 `dist` 時：六個規則 chunk 要齊，入口 `index-*.js` 要 < 700 kB 文字。
- 測試：`tests/render.test.mjs` 會 `loadAllRules()` 之後真 render（同「用戶逐個切過」一樣）；
  `tests/_source.mjs` 集中讀 UI 原文（因為 UI 已拆成幾個檔）。
- **待人手實測**（本機冇瀏覽器，只驗到 HTTP 200 + chunk 切開）：
  1. 慢 3G（DevTools throttling）下切支部，「載入徽章規則中…」嘅觀感同實際秒數；
  2. 離線 PWA：第一次切去一個未下載過嘅支部（應該出「載入唔到徽章規則資料。」+ 重試掣，
     唔好白畫面）；重新上線後撳重試要成功。
  兩項做完喺 [CHANGELOG.md](../../CHANGELOG.md) 嘅「待人手實測」一節刪走。
