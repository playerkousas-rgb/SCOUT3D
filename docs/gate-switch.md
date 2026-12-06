# 準入白名單開關（2026-12-06）

用戶指示：「事急從權先暫停白名單，讓 APP 可以直連，因為這次制服改革影響太多人，讓多點人了解」＋「要開關，但 agent 能處理就可以」。

## 用法

```bash
npm run gate                # 睇現時狀態（模式、判斷、閘門程式 SHA-256、上次切換時間）
npm run gate open           # 臨時開放：任何來源直打網址都入得（公眾直連）
npm run gate close          # 收返做 entry-gate（正式白名單）
```

等價於 `node tools/gate_switch.mjs [open|close]`。

## 開關改咩、唔改咩

| | 檔案 | 改唔改 |
|---|---|---|
| ✅ 改 | `shell/index_v1.0.html` 嘅 `initStoreGate({ mode })` | `'entry-gate'` ⇄ `'open'`（只換呢一行，其餘設定一個字都唔郁） |
| ✅ 自動 | `index.html`（根目錄出貨檔） | 由 `scripts/sync_index_v1.0.mjs` 重新產生 |
| ✅ 記錄 | `gate.state.json` | 寫入模式、時間、說明；`guard` P3 會對（唔一致就 FAIL） |
| ❌ 唔改 | `public/store_gate_v1.0.js` | 真理倉模板原封不動，SHA-256 `5b2223…` 由 `tests/whitelist.test.mjs` 鎖住 |

**原則**：開關只改**設定**（shell），唔改**邏輯**（閘門程式）。所以開放期間閘門本身同正式版一模一樣，只係設定叫佢放行所有人。

## 兩個模式嘅實際分別

| 模式 | 邊個入得 |
|---|---|
| `entry-gate`（正式） | 由 APP STORE／圖書館派發入嚟（有 Referer）、已加主畫面（PWA standalone）、或已有同分頁通行證。**直打網址會見白名單卡。** |
| `open`（臨時開放） | 任何人、任何來源直打網址即入。 |

## 防呆（`guard` P3）

- `mode` 只准 `entry-gate` 或 `open`；其他值 FAIL
- 仍然唔准加 `allowedOrigins`、唔准寫死預覽網址（`e2b.app`／`ngrok`／`localhost:4173`）
- `mode: 'open'` 但**冇** `gate.state.json`，或者兩者唔一致 → FAIL（防止有人手改 shell 扮開放）
- 開放中會喺 guard 輸出明確講「白名單**臨時開放**中」＋還原指令

## 收返

```bash
npm run gate close
git commit -am "收返白名單：mode 回復 entry-gate"
git push
```

用戶 2026-12-06 另加：「唔洗（特別安排還原），因為我開多左個 VERCEL.APP，到時整個 DELETE 就可以」——即改革期完結可以直接刪項目，唔一定要跑 `close`。但留低開關仍然係好習慣（唔使自己記住改咗邊行）。

## 已做嘅驗證

- `npm run gate open` → shell 同 index.html 都係 `mode: 'open'`，`gate.state.json` 寫入
- `npm run gate close` → 回復 `entry-gate`（由 `git show main:shell/index_v1.0.html` 讀返原本值，唔靠自己默寫）
- 閘門程式 SHA-256 兩個方向都係 `5b222329392bc901482688b8a9296a4bf0488a929fe8b481a656cd915b5c6162`（同基準一致）
- `npm run guard` **PASS 27 項全綠**
