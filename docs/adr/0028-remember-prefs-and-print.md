# ADR-0028：記住偏好、私隱模式儲存、列印與跳過 3D 舞台

- 狀態：已接受（2026-11-28）
- 相關：ADR-0027（規則分塊延後載入）、`src/lib/safeStorage.js`、`src/App.jsx`、`src/styles.css`

## 背景

1. 每次開 app 都返去「小童軍」分頁，用開幼童軍／深資嘅領袖每次都要多撳兩下。
2. 填好嘅區、旅號、小隊、職級、名牌，一切支部或者一重新載入就清空，要重填。
3. 「規定」分頁係全 app 最想印出嚟嘅內容（開會、考試帶住睇），但**冇列印掣**；
   就算用瀏覽器列印，`@media print` 只隱藏 4 個 class，`.main` 仍然係兩欄 grid、`.app` 仍然鎖 `100vh`，
   結果會印埋 3D 畫布、而且右邊設定欄會被切斷。
4. `localStorage` 嘅讀寫散落喺 4 個地方，各自 `try/catch`；漏一個就係「某啲客戶端白畫面」。
   `scripts/i18n_check_v1.0.mjs` 嘅 L3 規則會抓「localStorage 附近冇 try/catch」。
5. 鍵盤用家要由頁首 tab 過成個 3D 舞台（十多個掣）才到設定面板。

## 決定

### 1. 只加三個本機偏好，不加任何個人資料到伺服器

| key | 內容 | 為什麼安全 |
| --- | --- | --- |
| `scout3d.section` | 上次睇緊嘅支部 id | 只係 6 個固定 id 之一，讀入時用 `SECTION_IDS.includes()` 驗證 |
| `scout3d.picks` | 區、地域、旅號、小隊、職級、名牌 | 逐個欄位驗型別＋截長度；壞值／舊值一律當冇 |
| `scout3d.look` / `scout3d.lang`（原有） | 外觀、語言 | 不變 |

**不會**儲存：徽章選擇（`badges`）、匯出內容、任何上載。規則是：**可以隨時重做嘅設定才記**；
「今次想試邊個配搭」唔記，免得下次開機見到上次嘅半完成狀態，以為規則咁樣要求。

`readPicks()` 每次都回一個完整物件（缺欄補預設），所以舊版 `scout3d.picks`（少欄）都可以直接升級。

### 2. `src/lib/safeStorage.js` 做唯一入口

```js
safeGet(key)      // 讀唔到 → null
safeSet(key, v)   // 寫唔到 → 靜靜放棄
```

理由：把「私隱模式會 throw」變成**一個已經處理過嘅地方**，而唔係 4 個地方各自記得處理。
呼叫方完全唔需要寫 `try/catch`，亦唔可以寫（L3 檢查會數 `localStorage` 呼叫點）。

### 3. 列印：只印「規定」分頁，靠 CSS 而唔係另開視窗

- 只加一粒 `<button onClick={() => window.print()}>`（`t('rules.print')`），唔建新頁／新視窗：
  新視窗要重新 render 規則、又會同現有 `data-i18n` 機制重複。
- `@media print` 改為：隱藏 `.stage`、`.tabs`、`.sectionswitch`、`.printrow`、`.foot__meta`、`.toast`；
  `.main` 由 grid 變 `display: block`、`.panel` 解除 `overflow`／`max-height`。
- 規定項目 `break-inside: avoid`，避免一條規定被切開兩頁。
- 不支援／被停用 `window.print()` 的環境（部分 in-app webview）按鈕不會壞，只是沒反應。

### 4. Skip link

- `<a class="skiplink" href="#panel-start">` 是 DOM 第一格，`aside` 加 `id="panel-start" tabIndex={-1}`。
- 平時用 `top: -48px` 藏起，`focus-visible` 才滑入；不加 JS、不加 `aria-hidden`。
- 只在 `AppBody` 出（載入／失敗畫面的 skip 目標就是切支部的按鈕組，不需要）。

## 已考慮但不採用

| 方案 | 不採用原因 |
| --- | --- |
| 用 `sessionStorage` 記支部 | 關掉分頁就冇，達不到「下次開返同一個支部」 |
| 用 URL query 記全部狀態（可分享連結） | 連結會帶住名牌／旅號，變成可轉發的個人資料；另需要處理 store gate |
| `IndexedDB` 或雲端同步 | 只為記 8 個短字串，成本和私隱審查都不成比例 |
| 記憶徽章選擇 | 見上：會令人誤會上次的半完成配搭是「規則要求」 |
| 用 `window.open` + 專用列印頁 | 要再載入規則、維護第二套版面 |
| 喺 canvas 截圖再列印 | 文字變圖、不可搜尋、解析度差、檔案大 |

## 後果

- 好處：回訪者少撳幾下；填好資料不會無故消失；規定可以整齊印出；私隱模式不再白畫面（有一條測試專門模擬 throw 的 `localStorage` 並 render 整個 `App`）。
- 代價：多一個 `localStorage` key（`scout3d.picks`）要維護向後兼容；改欄位名時要保留舊 key 的讀取或直接忽略（現行 `readPicks` 已忽略未知欄位）。
- 防反彈：`guard.mjs` 新增 **P1**（repo 本地編號，唔屬外部 S1–S12）：
  ① `src/**` 除 `src/lib/safeStorage.js` 外唔可以出現 `localStorage.`；
  ② `@media print` 一定要隱藏 `.stage`，且 `.main` 要 `display: block`；
  ③ 偏好 key 一定要 `scout3d.` 前綴。三條都做過 mutation test（逐條故意改壞 → 確認 FAIL）。
- 測試：`tests/app_prefs.test.mjs`（5 個）、`tests/render.test.mjs`（列印掣、skip link）。
