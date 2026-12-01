# 真理倉文件索引（本 repo 會引用、但唔會存喺呢度）

> **點解有呢個檔**：`scripts/guard.mjs`、`src/version.js`、`AGENTS.md` 同幾份 ADR 都會引用
> `docs/13-versioning.md`、`docs/44-bilingual-ui.md` 呢類文件 —— 佢哋屬於 **真理倉**
> [`playerkousas-rgb/readme`](https://github.com/playerkousas-rgb/readme)，唔會複製入子 app
> （AGENTS.md：唔好喺本 repo 複製第二份）。以前啲引用只有路徑，跟住做嘅人（或者 agent）
> 喺本 repo 搵唔到檔就卡住；而家全部集中喺呢一張表。
>
> `scripts/guard.mjs` 會驗：程式碼／文件提到嘅 `docs/NN-*.md` 如果本 repo 冇呢個檔，
> 一定要喺呢張表出現。加新引用就順手加一行。

| 文件 | 係乜 | 本 repo 邊度引用 |
|---|---|---|
| [docs/01-slim.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/01-slim.md) | S 瘦身（S1–S12、5MB 額度、孤兒資源） | `scripts/guard.mjs` |
| [docs/03-security.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/03-security.md) | A 安全（A1–A16，Actions 釘 SHA） | `.github/workflows/guard.yml`、`scripts/guard.mjs` |
| [docs/10-checklists.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/10-checklists.md) | 交付前 checklist（含 L1 雙語閘） | `scripts/guard.mjs` |
| [docs/12-copyright-scout-system.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/12-copyright-scout-system.md) | W 版權／水印（W1–W6） | `src/lib/screenshot.js`、`scripts/guard.mjs` |
| [docs/13-versioning.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/13-versioning.md) | V 雙版號五步、部署拷貝同步 | `src/version.js`、`scripts/sync_index_v1.0.mjs`、`scripts/guard.mjs` |
| [docs/14-api-key-injection.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/14-api-key-injection.md) | key 注入／唔可以入 repo | `.env.example`、`scripts/guard.mjs` |
| [docs/33-icon-standard.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/33-icon-standard.md) | G11 圖標 9 檔標準 | `scripts/guard.mjs` |
| [docs/44-bilingual-ui.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/44-bilingual-ui.md) | L1–L6 雙語介面規則 | `src/i18n.jsx`、`scripts/i18n_check_v1.0.mjs` |
| [docs/50-app-store-whitelist-and-shutdown.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/50-app-store-whitelist-and-shutdown.md) | SG1–SG19 準入白名單閘門 | `public/store_gate_v1.0.js`（原封不動由模板抄入）、`docs/whitelist.md` |

> 本 repo 自己加嘅檢查用 `P` 前綴（唔佔用外部模板嘅 S／A／W／V／G／L 編號）：
> **P2** = 徽章圖一律無損 WebP（原始 PNG 留喺 `assets/art/`，`public/badges/` 唔准有 PNG）、引用唔可以指向 `.png`。
> **P1** = 私隱模式安全儲存（localStorage 只經 `src/lib/safeStorage.js`）＋ 列印隱藏 3D 舞台＋偏好 key 前綴。
| [docs/51-whitelist-rollout-list.md](https://github.com/playerkousas-rgb/readme/blob/main/docs/51-whitelist-rollout-list.md) | 邊個 app 落咗閘 | `docs/whitelist.md` |

## 本 repo 自己嘅文件（會存在）

| 文件 | 係乜 |
|---|---|
| [01-rules-review.md](01-rules-review.md) | 徽章位置核對表 |
| [whitelist.md](whitelist.md) | 準入白名單交接同驗收 |
| [adr/](adr/0000-template.md) | 難逆轉決定嘅紀錄 |
| [quickcard.md](quickcard.md) | 一頁紙速查 |

## 其餘會出現嘅編號（一樣屬真理倉 `docs/`）

本 repo 嘅 `AGENTS.md`／`INTAKE.md`／`PREFLIGHT.md`／`SCOPE.md`／`START.md` 同 `scripts/`
會提到下列編號；佢哋全部喺真理倉，唔會複製入嚟。想睇原文：
`https://github.com/playerkousas-rgb/readme/blob/main/docs/<檔名>`。

| 文件 | 係乜 |
|---|---|
| docs/00-quickcard.md | 一頁紙速查（真理倉版） |
| docs/02-foolproof.md | F 防呆（fail closed、白名單、冪等） |
| docs/04-settings-super.md | 設定層唯一入口 |
| docs/05-git.md | Git 流程 |
| docs/06-vercel.md | Vercel 部署 |
| docs/07-apps-script.md | Apps Script |
| docs/08-supabase.md | Supabase（本 repo 唔用） |
| docs/09-gemini-canvas.md | 單一 HTML／Gemini Canvas |
| docs/11-incidents.md | 事故處理（key 外洩第一步） |
| docs/15-resource-index.md | 資源索引 |
| docs/16-canvas-case-scout-comic.md | Canvas 案例 |
| docs/17-final-check-and-tutorial.md | final_check 教學 |
| docs/18-as-built-gap-audit.md | as-built 差距審計 |
| docs/19-ecportal-troop-case.md | 專案案例（R 系列） |
| docs/20-repo-health-audit.md | repo 健康審計 |
| docs/21-fix-plans.md | 修復計劃 |
| docs/22-scout-circulars-agent-handoff.md | Agent 交接 |
| docs/23-design-resources.md | 設計資源 |
| docs/27-repo-starter.md | 起手包 |
| docs/28-repo-taxonomy.md | Repo 分類（P1 三分類） |
| docs/29-reading-map.md | 閱讀地圖 |
| docs/30-repo-health-check.md | 健康檢查 |
| docs/31-system-basics.md | 系統基本功 |
| docs/32-consistency-audit.md | 一致性審計 |
