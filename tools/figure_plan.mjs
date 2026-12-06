// SCOUT3D v1.0 · © SCOUT SYSTEM
// ⚠️ v30（2026-12-06）：實作已經搬去 `src/compare/figurePlan.js`。
//   原因：比對頁曾經直接 import 呢個檔（`../tools/figure_plan.mjs`），但 `tools/` 喺
//   `.vercelignore` 被排除、`compare/` 又唔會入 `dist` → 生產環境根本載入唔到，
//   個「比較」頁只有喺本機 dev server 睇得到。
//   而家 app 同（舊）比對頁都讀 `src/compare/figurePlan.js`，單一真相、唔會分叉。
//
// 呢個檔案保留做向後相容：舊有 import 路徑照樣 work。
export * from '../src/compare/figurePlan.js';
