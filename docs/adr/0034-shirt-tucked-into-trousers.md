# 0034 — 恤衫摺入褲／裙：公仔上身盒底 = 褲／裙腰

2026-12-06 用戶指出「提提你一件重要的事，衣服是要摺進褲或裙內」。當時 `src/three/body.js` 嘅 `torso` 係一個由膊頭落到 `torso.y` 嘅盒，而 `torso.y` 比褲腰（`leg.top`）低 3 cm，褲盒又只係腳闊（童軍 27 cm vs 恤衫 31 cm）——所以件衫喺腰位**凸出褲頭外面**，睇落似恤衫垂喺褲外面。呢個問題喺三個出口都要修：app 3D（`Blocky.jsx`）、PMM／OpenSCAD（`tools/figure_plan.mjs`）、褲腰高度。

- **Status**: accepted
- **Considered Options**:
  1. 只改貼圖（喺恤衫盒底畫褲色）——盒嘅幾何仍然凸出褲頭，側面／曲面模式照樣穿崩。
  2. 改 `BODIES` 嘅 `torso.y`／`leg.top`（令盒底＝褲腰）——會改動徽章合約（`badgeLayout` 全部用 `torso` 計，408 個測試），風險太大。
  3. （揀咗）**新增 `shirtBox(L)`**：恤衫渲染盒由膊頭落到褲／裙腰（`leg.top`），`BODIES` 一個數都唔改；徽章座標、專章帶、笛繩全部照舊。
- **Consequences**:
  - 恤衫盒矮咗（童軍 50 → 47 cm），盒底 = 褲腰；褲／裙盒頂亦由 `leg.top` 起計，兩個盒喺腰位重叠，由褲腰貼圖遮住重叠段。
  - 幼童軍皮帶畫喺恤衫盒最底 3 cm（`cubTorsoFaces`），仍然喺褲腰線以上。
  - 童軍專章帶最低點（76.1 cm）低過褲腰（80 cm）8 cm，所以嗰陣恤衫盒同褲腰一齊放低包住條帶尾（`shirtBox` 嘅 `keepBottom`）；呢個係實物「帶尾貼住右褲袋口」嘅需要，唔係例外。
  - T 恤（`top: 'tee'`）唔摺入褲，用返原本盒。
  - `tests/tuck.test.mjs` 鎖住：衫腳 = 褲腰、幼童軍皮帶喺盒內、專章帶唔浮空、PMM 盒同褲腰重叠。
  - 匯出（GLB／STL）用同一個 render tree，所以自動跟。
