// SCOUT3D 徽章改革比對 — 渲染核心（向後相容轉出）
//
// ⚠️ v30（2026-12-06）：實作已經搬去 `src/compare/renderFigure.js`。
//   原因：呢個檔 import `three`（bare specifier）、`../src/…` 同 `../tools/figure_plan.mjs`，
//   但 `compare/` 唔會入 `dist`、`tools/` 喺 `.vercelignore` 被排除
//   → 生產環境（Vercel）根本載入唔到，比對頁只有本機 dev server 先開得。
//   而家 app 內建「三格比較」直接讀 `src/compare/renderFigure.js`，同一個引擎、兩處都用得。
//
// 呢個檔案保留做向後相容：舊有 import 路徑照樣 work（dev server 內）。
export * from '../src/compare/renderFigure.js';
