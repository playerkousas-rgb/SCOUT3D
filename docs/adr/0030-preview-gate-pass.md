# ADR 0030 — 本機／預覽用「同分頁通行證」，唔改白名單邏輯

Status: accepted · 2026-11-28

## 背景

[ADR-0026](0026-store-gate-entry-whitelist.md) 用 `entry-gate` 做準入白名單：只放行「由 APP STORE／圖書館撳入」、「已加主畫面 PWA」或者「已有同分頁通行證」。結果係在任何**唔係白名單入口**嘅網址直接開（包括本機 `localhost:5173`、`vite preview` 嘅 4173、同今次嘅沙盒預覽 `https://<port>-<sandbox>.e2b.app`），畫面只會出白名單卡，見唔到 3D 模型。

之前嘅做法係叫用家自己喺 console 打 `sessionStorage.setItem('scout3d.store_pass','1')`（README、[docs/whitelist.md](../whitelist.md) 都咁寫）。但：

1. 沙盒預覽嘅用家未必開得到 console（手機、內嵌 iframe 預覽）；
2. 每次新分頁都要打一次，做 review 好煩；
3. 有人會索性把 `mode` 改成 `'open'` 或者加 `allowedOrigins`——**呢個係真風險**，會令出貨版本嘅閘門被永久削鬆。

## 決定

喺 Vite 加一個 **`apply: 'serve'`** 嘅 plugin（`scripts/preview_gate_pass.mjs`）：

- `dev`：`transformIndexHtml` 喺 HTML 插入一段；
- `preview`：`configurePreviewServer` 前置中間件讀 `dist/index.html`，插入同一段再回傳（`Cache-Control: no-cache`）。

插入嘅內容就係行閘門**自己**嘅路徑：

```html
<script data-scout3d-preview-pass="1">try{sessionStorage.setItem("scout3d.store_pass",'1')}catch(e){}</script>
```

位置喺 `<meta charset>` 之後、`<script src="/store_gate_v1.0.js">` 之前，令 `initStoreGate` 讀得到。結果等同「由 APP STORE 撳入過一次」——`evaluateStoreGate` 回 `reason: 'session-pass'`，其餘判定（Referer 白名單、`standalone`、F4 fail-closed、F5 前綴偽造防禦）**一行都冇改**。

## 點解唔係其他做法

| 做法 | 唔用嘅原因 |
|---|---|
| 改 `public/store_gate_v1.0.js` 加 `allowPreview` | 呢個檔由真理倉 `templates/vercel/store_gate_v1.0.js` 原封不動抄入，SHA-256 由 `tests/whitelist.test.mjs` 鎖住。子 repo 自己改邏輯＝五個 App 嘅閘門開始分叉。 |
| `shell/index_v1.0.html` 改 `mode: 'open'`／加 `allowedOrigins: ['…e2b.app']` | 會連 `dist` 同 Vercel 部署一齊改鬆：任何人都可以直入。而且 `e2b.app` 係共用域名，等於對整個平台開門。 |
| 靠 `allowLocalhost` | 只認 `http:` + `localhost`／`127.0.0.1`；預覽係 `https://*.e2b.app`，唔中。 |
| 用 `VITE_GATE_MODE` 環境變數喺 build 時寫入 HTML | build 產物會因環境而唔同，`dist` 唔再等於「出貨物」，`guard.mjs` S7／P3 會驗唔到真實部署檔。 |
| `entry-gate` 改 `iframe-only` | 已喺 ADR-0026 否決（Safari 儲存隔離、PWA、語言偏好會分家）。 |

## 安全邊界（老實講）

- 呢個 plugin **只喺 serve 存在**。`npm run build` 產生嘅 `dist/index.html` 冇任何通行證碼；Vercel 部署物同改動前一樣。
- 通行證寫 `sessionStorage`（關分頁即失效），冇寫 localStorage／cookie，冇跨 session 殘留。
- 前端閘門本身唔係保安邊界（ADR-0026 已寫明）；呢個決定冇令攻擊面變大——識開 DevTools 嘅人本來就可以自己打同一句。
- **仍然要接受嘅代價**：任何跑起 `npm run preview` 嘅人（包括喺 sandbox 開到 port 嘅人）都見得到 3D 畫面。呢個係刻意嘅：preview 唔係 production，production 走 Vercel 冇呢個 plugin。

## 防回歸

- `guard.mjs` **P3**：① 通行證碼／`data-scout3d-preview-pass` 標記出現喺 `shell/`、`public/`、`src/`、`index.html`、`dist/index.html` → FAIL；② `shell/index_v1.0.html` 嘅閘門設定被改鬆（`mode` 唔係 `entry-gate`、出現 `mode: 'open'`、`allowedOrigins`、寫死 `e2b.app`／`ngrok`／`localhost:4173`）→ FAIL。
- `tests/preview_gate_pass.test.mjs`：插入位置（charset 之後、gate script 之前）、冪等、單行無 `</script>`、非 HTML 原樣返還、出貨檔無通行證。
- 已做變異測試：加 `allowedOrigins`／改 `mode: 'open'`／喺 `src/main.jsx` 寫通行證／喺 `dist/index.html` 塞標記，四種都會令 guard FAIL。

## 後果

- 開發同 review 唔再需要 console 咒語；預覽一開就係 3D 畫面。
- 白名單嘅真實行為要靠真機（iPhone Safari／Android Chrome 由 APP STORE 撳入）驗，本機預覽**唔可以**當成「白名單已驗收」——呢個限制照舊（見 [docs/whitelist.md](../whitelist.md)）。
- 想睇白名單卡本身：用 `npm run preview` 後喺 DevTools 刪 `sessionStorage` 再重整，或者直接 `curl` 對 production 網址。
