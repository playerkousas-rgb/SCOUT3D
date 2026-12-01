# CONTRIBUTING — SCOUT3D

> 改嘢之前先讀 [SCOPE.md](SCOPE.md)；所有 issue 都按嗰條 bar 判斷。

## 去邊

| 你有 | 去 |
|---|---|
| Bug | Issue template：`bug`（寫重現步驟） |
| 改現有功能 | Issue template：`idea`（寫清楚現況 vs 預期） |
| 「點用／點解」 | Discussions: Q&A |
| 新功能提議 | Discussions: Ideas，先讀 [SCOPE.md](SCOPE.md) 同 `docs/out-of-scope/` |
| 想直接改 | PR；每個 PR 只做一件事，附檢查輸出 |

## AI 幫手寫 issue 可以，但要

- **一個 issue 一個問題**；同一個 session 搵到 5 個問題就開 5 個。
- **短**；一屏睇唔完就砍。
- **重現行先行**，分析放後面。
- **唔好貼成份 spec／成個改寫檔**；講問題，解法留返畀維護者設計。
- **唔好將自己 project 嘅 spec 貼去人哋 repo**。

## PR 最低要求

```
[ ] npm ci --include=dev   # 唯一安裝指令（漏咗 --include=dev 會裝少 dependencies）
[ ] npm test 全綠         # = node --test；pretest 會驗依賴
[ ] npm run lint 全綠   # ESLint（react-hooks／jsx-a11y／正確性）
[ ] node scripts/guard.mjs 全綠
[ ] node scripts/final_check_v1.0.mjs --json -> ok: true
[ ] CHANGELOG.md 加咗一行
[ ] 難逆轉決定有 ADR（docs/adr/）
[ ] 無真 key / .env / 大檔入 Git
```

## 規則資料唔可以靜態 import（S12）

六個支部嘅規則 JSON 而家係 **接需載入**（`src/data/rules.js` 嘅 `loadRules(id)`，見 [ADR-0027](docs/adr/0027-lazy-rule-chunks.md)）。
加新支部或者改資料時：

- **唔好**喺 `src/data/rules.js` 寫 `import X from './x_rules_v1.0.json'` —— 咁樣會令入口 chunk 一次過食晒所有支部
  （之前就係咁：858 kB）。用 `LOADERS` 入面嘅 `() => import(...)`。
- 新支部要同時加落 `src/data/rulesMeta.js`（`SECTION_IDS` + 中文／英文名），
  名字要同 JSON 嘅 `section.zh`／`section.en` **完全一樣**，`guard.mjs` S12 會對。
- 畫面要規則時，**由 `App` 傳落去**（`rules={RULES}`），唔好喺子組件自己讀 `SECTIONS[section]`（可能未載入）。
- 要跨支部資料（例如來源分頁），自己 `await loadRules(id)`，未到之前顯示「載入中」。

## 格式（Prettier）

`.prettierrc.json` 係新檔嘅格式標準；舊檔逐個搬，**唔好**一次過 `format` 晒全 repo
（有測試會 match 原文空白，一次過重排會無謂地整爆一堆測試）。
改到邊個檔就順手 `npx prettier --write <該檔>`。

## 授權

第三方素材要標來源（W8）。本 repo **保留所有權利**（見 [`LICENSE`](LICENSE)），唔接受未經同意嘅轉載／改作。手冊內容版權屬香港童軍總會，只可摘要並列明出處。

## 改徽章位置

一定要附文件名同頁碼；唔肯定就標 `pending`。由專案負責人（領袖）核對後先可以改做 `verified`。
