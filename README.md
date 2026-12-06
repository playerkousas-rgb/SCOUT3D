# SCOUT3D — 香港童軍制服 3D 預覽（小童軍至領袖）

> **一句話**：一個可以轉嚟轉去嘅 3D 公仔，示範香港童軍總會**小童軍、幼童軍、童軍（海／空）、深資童軍（海／空）、樂行童軍（海／空）、成年成員（領袖，編號 1–6，包括禮服、晚禮服同勳章）**制服點穿、必備徽章應該戴喺邊；撳徽章就見到位置描述、原文摘要同文件頁碼。畀家長、新領袖同團長核對用。
> 類型（P1 三分類）：**工具**（無登入、無狀態；唯一伺服器部分係驗 3D 匯出密碼嘅 `/api/export-pin`） · 技術棧：Vite 6 + React 18 + three.js / React Three Fiber，部署 Vercel（`hkg1`）
> 非官方聲明：**非香港童軍總會官方工具**。位置屬示意；徽章圖案取自香港童軍總會《儀容與制服手冊》、各支部訓練綱要及《小童軍活動指引》（第三版），版權屬香港童軍總會。實際穿著請以所屬童軍組織及單位最新指引為準。

更新日期：2026-11-13 · 負責：SCOUT SYSTEM · 授權：保留所有權利（`UNLICENSED`，見 [LICENSE](LICENSE)） · 版本：**SCOUT3D v1.0**

> ✅ **v1.0 狀態：用戶已逐項核對**（2026-11-13，ADR-0010）。紀錄見 [docs/01-rules-review.md](docs/01-rules-review.md) 同各支部規則 JSON 嘅 `review`。

---

## 5 分鐘

| 我想…                           | 去                                                                                                                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 即刻跑                          | `npm ci --include=dev && npm run dev` → <http://localhost:5173>（**只此一個安裝指令**：three／react 係 dependencies，但鎖檔要 `--include=dev` 才齊）                                                                                               |
| 跑測試                          | `npm test`（= `node --test`；`pretest` 會先驗依賴裝齊，唔齊會直接叫你跑上面嗰句）                                                                                                                                                                  |
| Lint                            | `npm run lint`（ESLint：react-hooks／jsx-a11y／漏 import／漏 key）；改完邊個檔就 `npx prettier --write <該檔>`                                                                                                                                     |
| 出正式版                        | `npm run build`（先驗規則資料，再 `vite build` 去 `dist/`）                                                                                                                                                                                        |
| 改徽章位置／規則                | `src/data/<支部>_rules_v1.0.json`（例：[`rover_rules_v1.0.json`](src/data/rover_rules_v1.0.json)）+ [docs/01-rules-review.md](docs/01-rules-review.md)                                                                                             |
| 加新支部                        | 三個地方：JSON、【[`src/data/rulesMeta.js`](src/data/rulesMeta.js) 清單＋名字】、【[`src/data/rules.js`](src/data/rules.js) 嘅 `LOADERS`】；規則 JSON **唔可以**靜態 import（[ADR-0027](docs/adr/0027-lazy-rule-chunks.md)，`guard.mjs` S12 會擋） |
| 知規矩                          | [AGENTS.md](AGENTS.md) · [SCOPE.md](SCOPE.md) · [GLOSSARY.md](GLOSSARY.md)                                                                                                                                                                         |
| 白名單點入                      | [docs/whitelist.md](docs/whitelist.md)（由 APP STORE 入；直打網址會見提示卡）                                                                                                                                                                      |
| 一頁紙速查                      | [docs/quickcard.md](docs/quickcard.md)                                                                                                                                                                                                             |
| 原本計劃書                      | [docs/PLAN.md](docs/PLAN.md)                                                                                                                                                                                                                       |
| 交付前檢查                      | `node scripts/guard.mjs` + `node scripts/final_check_v1.0.mjs --json`                                                                                                                                                                              |
| 出事                            | [docs/quickcard.md §出事](docs/quickcard.md#出事)                                                                                                                                                                                                  |
| 改版紀錄                        | [CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md)                                                                                                                                                                                  |
| 文件目錄                        | [docs/README.md](docs/README.md)                                                                                                                                                                                                                   |
| 見到 `docs/13-…` 但本 repo 冇？ | [docs/TRUTH-REPO.md](docs/TRUTH-REPO.md)（真理倉文件索引＋連結）                                                                                                                                                                                   |

## 有乜做到（v1.0）

- 頂部揀支部：小童軍、幼童軍、童軍、深資童軍、樂行童軍、領袖；童軍以上可揀陸上／海／空款式。每個支部先做齊必備徽章（深資／樂行童軍肩章有選項；領袖跟單位層級同職級），再加其他章（ADR-0003 至 ADR-0022）；外觀見 ADR-0023。
- 3D 公仔：滑鼠拖曳／手指旋轉，滾輪／雙指縮放（向滑鼠位置放大）；右邊 ▲▼ 同滑桿上下移動，放大後睇唔同高度嘅章；相機唔會入咗公仔，唔會去地底。
- 成年成員：單位層級（旅／區／地域／總部）決定右袖戴旅條定香港肩章、戴邊個地域章／區章／總部章；旅條輸入旅號自動加英文序數（1ST、22ND…）；地域層級直接揀地域。唔適用嘅章唔會列出。
- 成年成員勳章及獎勵（編號 1–6）：英勇、卓越服務（獅／龍／銅狼，掛頸）、功績榮譽（優良／優異服務、功績榮譽獎章、功績榮譽十字章）、長期服務（獎章 + 一至六星）、服務段章（恤衫左袖）、紀念章（包括 110 周年、童心抗疫、同行未來，ADR-0014）、特殊貢獻（包括 110 周年特別貢獻）、嘉許笛繩（由左肩職級肩章下面穿出，前後兩段套住左膊，ADR-0015）、感謝章；按手冊 P.187–193 同第 24/2025 號通告排列，同一獎勵只戴最高級（ADR-0012）。可以揀場合：重要禮儀場合戴勳章；一般場合戴勳條（右胸袋上方，每行三個，ADR-0013）。另有民政及青年事務局局長嘉許（P.198）。
- 深資童軍非基本章（ADR-0017）：章名、圖案跟 2026 年 8 月版《深資童軍支部訓練綱要》（新段章同金帶、深資童軍獎章／榮譽童軍獎章、新急救章等），位置跟手冊 P.170 附圖，再按深資童軍議會最新附圖更新（ADR-0021：和平使者章代替會員章；急救章新圖案只戴左袖；社區參與章左袖 4 cm；右袖世界童軍組織徽章 4 cm 最多四個），金帶跟段章；以前支部嘅服務年星並排（樂行童軍都有）。兩份文件有矛盾以綱要為準。
- 幼童軍非基本章（ADR-0018）：全部跟 2026 年 8 月版《幼童軍支部訓練綱要》P.7 附圖——進度性獎章、童軍先修章、宗教／公教章、紀念章、服務年星、和平使者章、核心範疇章菱形（銅／銀／金邊）、37 個六角形活動徽章（左袖由袖口排起，一行四、一行三）、世界童軍組織／積極公民獎章。
- 童軍專科徽章（ADR-0020，綱要 P.45–147）：興趣、技能、服務、教導四組共 111 個，分組細格仔揀；左袖菱形咬合（一行三、一行二，由袖口排滿成隻袖，最多 18 個），放唔落嘅會講明；專章帶（綠底紅邊，左肩落右腰；揀咗 12 個先戴，ADR-0022）戴頭 16 個，位置固定，第 17 個起戴袖（綱要 P.15–16）。
- 右袖世界童軍組織／積極公民一行：四個固定格位，由前面排起，得一個都唔置中（ADR-0022）。
- 先修章（ADR-0021）：幼童軍、童軍有童軍先修章；童軍、深資有深資童軍先修章；深資、樂行有樂行童軍先修章；全部喺右袋蓋上、最高獎章標誌內側。
- 童軍其他章（ADR-0019，綱要 P.12）：金紫荊獎章標誌、深資童軍先修章（右袋蓋上）、和平使者章（代替會員章）、地球部落同積極公民（右袖一行最多四個）。
- 隊長／副隊長章（ADR-0018，手冊 P.132）：幼童軍、童軍（加團隊長）喺左胸袋會員章下面；團隊長唔戴小隊章。童軍加服務年星。
- 模範童軍肩帶（雞繩，ADR-0017）：童軍、深資、樂行童軍同成年成員；右肩、末端扣喺右胸袋袋蓋左方（手冊 P.158）。
- 其他獎章及徽章（ADR-0016）：樂行童軍非基本章跟《樂行童軍支部訓練綱要》P.12 附圖（獎章、最高支部獎章標誌、宗教／公教章、服務年星、飛行／跳傘章、和平使者章、寰宇童軍章同 WOSM 挑戰章、積極公民、空勤／舵手／急救／拯溺／社區參與、香港青年獎勵計劃、ATAS）；成年成員恤衫制服加榮譽童軍／貝登堡獎章領袖標誌、成年公教章、和平使者章、紀念章、飛行／跳傘章、寰宇童軍章、青年獎勵計劃金章、拯溺布章、ATAS 標誌。同一行自動並排補位。
- 正面、背面、穿著者左、穿著者右四個預設視角 + 重設。
- 外觀（ADR-0023–0025、ADR-0031）：「流線」（預設：圓滑公仔，有立體頭髮、手指、耳仔、鼻，章貼住圓滑表面）、**「人物」（2026-11-28 試作：真人比例曲面——腰窄、胸厚、膊頭斜、頭骨蛋形、四肢有肌腹；上身徽章帶照抄舊曲面，實測位移 0.00 cm）**、「精緻」（圓角方塊、布紋、刺繡章有厚度、金屬章反光、影樓燈）或「簡約」（原本像素方塊）；四個模式章嘅位置一樣。
- 7 種徽章開關：團員章、進步獎章（0–4 步）、小草蜢獎章、旅章、區章、優異旅團章、活動紀念章。撳徽章（3D 或清單）→ 名稱、位置、原文摘要、佩戴條件、尺寸、來源頁碼，可以聚焦。
- 服裝：男孩／女孩、膚色、已宣誓／未宣誓、橙色活動服／單色有領／單色圓領、短袖／長袖、短褲／長褲、短襪／長襪、漁夫帽／鴨咀帽、背心、旅巾（素色＋花邊或 2／3 色斜紋，左右可以唔同顏色，每行有自選色格）、顏色巾圈、學校運動上衣模式。
- 「規定」分頁：各支部同領袖嘅制服、帽、領巾、毛衣、徽章規定，分主題逐點列出。另外有逐件規定、未宣誓規定、唔可以戴嘅嘢同文件之間嘅分別（ADR-0011）。
- 「來源」分頁：只列文件，即《儀容與制服手冊》、《小童軍活動指引》同四份支部訓練綱要，附版本日期同連結。
- 中文／English 一鍵切換（右上角），記住選擇。
- 截圖／匯出：PNG（同螢幕／2×／4×、可透明背景），右下角 `© SCOUT SYSTEM · v1.0`，加隱形水印（`SCOUTSYSTEM|v2|S3D1|<日期>|GRHP`），可以用 [`tools/drawscout_decoder_v1.0.html`](tools/drawscout_decoder_v1.0.html) 驗。3D 模型（GLB／STL）要密碼，見下面「3D 匯出密碼」。

## 3D 匯出密碼（`EXPORT_PIN`）

| 步驟   | 做法                                                                                                                                                                                    |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 設定   | Vercel → Project → Settings → Environment Variables，加 `EXPORT_PIN` = 你自己揀嘅 4 位數字。**唔好加 `VITE_` 前綴**：`VITE_` 開頭嘅變數會打包入前端，人人睇到                           |
| 生效   | 重新 deploy                                                                                                                                                                             |
| 檢查   | 伺服器 function [`api/export-pin.js`](api/export-pin.js)（邏輯喺 [`api/_pin.js`](api/_pin.js)）：GET 只答「有冇設定」，POST 驗密碼；同一個 IP 15 分鐘內錯 5 次就鎖住，錯咗慢 0.6 秒先答 |
| 本機   | `EXPORT_PIN=1234 npm run dev`（或者 `npm run preview`），或者寫入 `.env.local`（已 gitignore）；vite 會模擬同一個 `/api/export-pin`                                                     |
| 唔設定 | 匯出面板只有 PNG，唔顯示 3D 匯出                                                                                                                                                        |

密碼唔會出現喺打包後嘅 JS 入面。不過匯出本身喺瀏覽器做，密碼只係一道門檻：4 位數字始終有限，識寫程式嘅人可以繞過前端。唔好用同其他系統一樣嘅密碼。GLB 有顏色同徽章貼圖；STL 係 1:10 毫米、冇顏色，徽章係薄片，打印前喺切片軟件調整。

## 準入白名單（APP STORE 入口）

> ⚠️ **2026-12-06 臨時開放中**（`mode: 'open'`）：制服改革影響太多人，用戶指示暫停白名單讓公眾直連了解。
> 開關：`npm run gate` 睇狀態、`npm run gate open` 開放、`npm run gate close` 收返。
> 詳情 [docs/gate-switch.md](docs/gate-switch.md)。改革期完結後跑 `npm run gate close`，或者直接刪咗個獨立 Vercel 項目。

| 項目           | 設定                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 點入           | 喺 [SCOUT APP STORE](https://scoutappstore.vercel.app/?app=scout3d) 撳「開啟」；由通告圖書館撳入亦自動放行（唔畫成掣）                                 |
| 直接打網址     | **而家直接入得**（臨時開放）。收返做 `entry-gate` 之後：會出提示卡，得「前往 SCOUT APP STORE」一粒掣（`autoRedirectSeconds: 0`，唔秒彈走）             |
| 模式           | `open`（臨時，經 `npm run gate open` 寫入）／`entry-gate`（正式，頂層跳板，唔用 `iframe-only`）；`allowStandalone: true` 任何時候都唔變                |
| 開關           | `npm run gate`（睇）／`npm run gate open`／`npm run gate close`；只改 `shell` 嘅 `mode` 一行，閘門程式 SHA-256 不變                                  |
| 設定喺邊       | 根目錄 `index.html`／`shell/index_v1.0.html` 嘅 `initStoreGate`；閘門程式 `public/store_gate_v1.0.js` 由真理倉模板原封不動抄入，唔喺本 repo 改邏輯     |
| 主站讚好／收藏 | 頂欄 ❤️ 掣（SG18），用 `ScoutStoreGate.getAppStoreUrl('scout3d')` 開新分頁返 App 詳情卡；唔直連主站資料庫                                              |
| 技術邊界       | 前端閘門只擋一般直入，識改 `Referer` 嘅人仍可繞過；`/api/export-pin` 仍然公開可打，但只驗 4 位 PIN、唔寫資料、唔使外部額度。唔做帳號／後端簽票（SG12） |

**本機同預覽唔會俾白名單卡冚住**：`npm run dev`（`localhost:5173`）同 `npm run preview`（任何 host，包括沙盒預覽網址）都由 `scripts/preview_gate_pass.mjs` 喺 serve 階段自動寫一張同分頁通行證（`sessionStorage`），所以一開就係 3D 畫面；出貨 `dist`／Vercel 冇呢段碼（[ADR-0030](docs/adr/0030-preview-gate-pass.md)，`guard.mjs` P3 會擋回流）。想睇白名單卡本身：開 DevTools 清 `sessionStorage` 再重整。

詳細交接、核實同實測紀錄：[docs/whitelist.md](docs/whitelist.md) · 決定原因：[ADR-0026](docs/adr/0026-store-gate-entry-whitelist.md)。

## 資料來源

| 代號           | 文件                                                                                 | 用咗乜                                                                    |
| -------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| UH             | 香港童軍總會《儀容與制服手冊》（網上版：<https://www.scout.org.hk/uniformhandbook>） | 小童軍服裝 p.23–24、巾圈 p.110、基本徽章 p.26、名牌 p.128、服務年星 p.129 |
| GSG            | 《小童軍活動指引》（第三版，青少年活動署，2026 年 2 月）                             | 服裝 P.8–9、團員章 P.10、進步獎章 P.11–12、小草蜢獎章 P.12                |
| 各支部訓練綱要 | 幼童軍、童軍、深資童軍、樂行童軍支部訓練綱要                                         | 制服表、肩章、小隊章（頁碼見各支部規則 JSON 嘅 `sources`）                |

手冊同指引內容**版權屬香港童軍總會**；本工具只作摘要引用並逐項列明出處；徽章圖案係由手冊／綱要原圖裁出（冇重畫、冇自己設計），每個圖案都寫明來源頁。例外係**銅狼勳章**同 **110 周年／童心抗疫／同行未來獎章**：手冊冇圖案，用用戶提供嘅圖片（後者係總會官方參考圖），資料卡會標明「圖片由用戶提供」（ADR-0012、ADR-0014）。

## 呢個 repo 唔係乜

- 唔係官方規定，亦唔代替團長／領袖指示。
- 唔做帳號、網店、相片變公仔、全套徽章庫（STL 已按 ADR-0010 加入，要密碼）；v1.0 每個支部只做制服頁列明嘅必備徽章（加優異旅團章、童軍小隊章、深資／樂行童軍肩章）。
- 詳細界線同「已拒絕嘅提議」：[SCOPE.md](SCOPE.md) · [`docs/out-of-scope/`](docs/out-of-scope/README.md)

## 目錄

```
README.md            入口
AGENTS.md            Agent 開工順序 / 邊界
SCOPE.md             做乜 / 唔做乜
GLOSSARY.md          共用語言（小童軍術語、穿著者左右）
CONTRIBUTING.md      點提 issue / PR
CHANGELOG.md         改版紀錄
LICENSE              保留所有權利
index.html           由 shell/index_v1.0.html 產生（唔好直接改）
shell/               版本化 HTML 源檔
src/data/            規則資料（JSON + 驗證）—— 同 3D 模型分開
src/three/           3D 公仔、徽章貼花、相機
src/lib/             截圖 + 水印 codec
public/icons/        9 個圖標（docs/33）
public/badges/       徽章圖案（**無損 WebP**；要改圖見下）
assets/art/          徽章原始 PNG（唔部署，改圖／重做用）
docs/                文件（見 docs/README.md）
scripts/             檢查同工具
tests/               node --test（npm test；會先跑 scripts/test_preflight.mjs）
tools/               本機用工具（水印解碼器，唔部署）
.github/workflows/   CI
```

## 改徽章圖／加新圖

`public/badges/` **只可以有 `.webp`**（無損）；原始 PNG 放 `assets/art/` 同一個相對路徑。
`guard.mjs` P2 會擋 PNG 回流、缺原始檔、同 `.png` 引用（[ADR-0029](docs/adr/0029-webp-badge-art.md)）。

想**直接印一個制服人偶**：用 `node tools/emit_openscad.mjs --section scout --out out.scad`，
整段貼入 MakerWorld Parametric Model Maker 即出 3MF/STL（徽章位置同 app 預覽一致）：
見 [docs/openscad-pmm.md](docs/openscad-pmm.md)、[ADR-0033](docs/adr/0033-openscad-pmm.md)。

想用外部 3D 模型（Blender 自建／拓竹 Image-to-3D）餵入本工具：見 [docs/glb-pipeline.md](docs/glb-pipeline.md)（七條合約 + `node tools/glb_check.mjs`）；取捨見 [ADR-0032](docs/adr/0032-glb-ingest-contract.md)。

```bash
python3 -m venv .venv-webp && .venv-webp/bin/pip install pillow
.venv-webp/bin/python scripts/convert_webp_v1.0.py --report   # 先睇會轉幾多
.venv-webp/bin/python scripts/convert_webp_v1.0.py           # 真正轉換（png → webp）
```

新圖流程：把 PNG 放 `assets/art/<同一路徑>.png` → 跑上面腳本（會生成 `public/badges/...webp`）
→ 規則 JSON 寫 `.webp` → `npm test`。

## 驗收（交付前）

```
[x] 五大通用鐵律 S / F / A / W / V（見真理倉 PLAYBOOK）
[x] P1：研發前查過相近產品 + 自己現有方案（docs/02-p1-similar-products.md）
[x] 無真 key、無 .env、無大檔入 Git
[x] node scripts/repo_health_v1.0.mjs . 0 FAIL
[x] 用戶逐項核對徽章位置（docs/01-rules-review.md，2026-11-13）
```

---

© SCOUT SYSTEM · COPYRIGHT SCOUT SYSTEM · SCOUT3D v1.0 · All rights reserved.
