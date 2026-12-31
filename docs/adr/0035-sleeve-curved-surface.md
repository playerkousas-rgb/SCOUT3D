# ADR 0035 — 衫袖改曲面：圓筒橫切面＋縱向收窄（只改袖）

Status: accepted · 2026-12-31（縱向收窄／袖口收圓兩點由 ADR-0036 修訂：改微喇叭口＋空筒）

用戶 2026-12-31：「我可否只是將袖改成曲面，這是最重要的大躍進」。
範圍定死：**只改衫袖**，上身、頭、手腳、帽全部唔郁；`body.js`、`badgeLayout.js`、規則 JSON 一行唔改，
所以舊制鎖定（`compare/locked-old.json`，1922 個章位置）唔使重新鎖定，測試照綠。

## 決定

衫袖之前係「圓角方塊」：`smoothBox` 同一橫切面由頭伸到尾、袖口直切，側面一眼睇得出係箱。今次三處改動全部經現有機制（`partShape`／`PROFILES` 一個定義餵幾何＋徽章表面）：

1. **橫切面變圓筒**：`look.js` `SLEEVE_RC_K` 0.42 → 0.5（圓角 = 半個袖闊，前後面變半圓）。外側中央仲有一條窄平帶（闊 = 袖深 − 袖闊，如童軍 14 − 10 = 4 cm）放徽章中央，所以近膊嘅章位移 ≈ 0；闊章邊角本來就要屈，半徑大咗反而屈得均勻啲。
2. **縱向收窄線**：新增 `SLEEVE_PROFILE` [[0,1],[0.4,0.995],[0.75,0.96],[1,0.92]]（t=0 膊頭 → 1 袖口），`smoothBox` 同 `snapToSurface` 共用（同上身 `TORSO_PROFILE` 同一做法）。袖口行嘅章會跟收窄向入 ≤0.4 cm —— 真衫貼住手臂就係咁，只係「成塊平移」唔會判屈曲（`BEND_MIN` 邏輯照舊）。
3. **袖口收圓**：`reBot` 0.5 → 1.1 cm，袖口邊由直切變捲邊。`reTop`（膊頭收圓 0.32 × 袖闊）唔變，怕肩位出罅。
4. **「人物」模式同步**：`sculpt.js` `PROFILES.sleeve` rc 由 0.43–0.5（以 min/2 做分母，即實際圓角只有 0.21–0.25 × 袖闊，比流線更方角）改為 0.92–1.0，a/b 由袖口 0.90 放闊到膊頭 1.0。
5. **喪禮黑布（`SleeveBand`）跟曲面**：舊嘅係獨立方盒（`boxGeometry`），衫袖變圓後前後角會浮空。改為 `smoothBox` 圓筒殼，profile 取黑布喺整條袖入面嗰一段 `SLEEVE_PROFILE`，每邊大 0.18 cm。簡約／精緻模式維持舊方盒。

## 唔做嘅嘢

- **簡約（simple）模式**：維持像素方塊——嗰個模式嘅定義就係方塊，章位喺平面上最準。
- **比較頁／OpenSCAD（PMM）**：`tools/figure_plan.mjs` 嘅袖本身已經係圓柱（`d = sleeve.w × 1.2`、有 `dTop` 收窄），唔使跟改。
- **上身徽章帶硬約束**（ADR-0031）原封不動；衫袖冇嗰條帶，但外側中央平帶保留咗同一精神。

## 驗證

- `tests/sleeve_curve.test.mjs`（6 條）：圓筒 rc／profile 數值、前面全曲（離平面 ≥1 cm）、縱向收窄、snap 近膊唔郁／袖口行向入 0.25–0.5 cm／邊角屈入、全部支部＋長袖唔爆框無 NaN、sculpt 共用輪廓、黑布接線。
- 全套 476 tests（471 pass / 5 skip / 0 fail）、guard 27 PASS、lint 0。
- 近鏡預覽 `tools/sleeve_preview.mjs`（`docs/ref/sleeve-curve-before.png`／`sleeve-curve-after.png`）：正面弧面、袖口捲邊、外側沿袖收窄，色片章貼住曲面。注意：圖放 `docs/ref/`，唔好入 `public/`——入咗 dist 會推大過 guard S7 嘅 6MB 上限（試過一次）。
