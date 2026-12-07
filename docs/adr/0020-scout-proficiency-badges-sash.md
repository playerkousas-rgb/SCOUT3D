# 0020 — 童軍專科徽章（四組 111 個）、左袖菱形咬合、專章帶

SCOUT3D v1.0 · © SCOUT SYSTEM

- Status: superseded for the **current Scout left sleeve** by the source-backed Figure 4 repair (2026-12-06); retained as historical context for the proficiency catalogue and sash.

> **Current-layout correction:** the source diagram reserves seven visible 5 cm specialty positions in a 2 / 3 / 2 field around the Scout Community Involvement Badge, plus the three 5 cm Air / HKAYP / Sea priority badges above it. The former 18-position full-sleeve field is no longer valid for the current Scout layout because it collides with those source-defined badges. The V3 proposal uses its separate ten-position 2 / 3 / 2 / 3 sleeve field and photo-clustered red-edged sash.

用戶 v24「做最麻煩的童軍」：
1. 全部專科徽章，用分組細格仔揀（同幼童軍活動徽章一樣）；
2. 做埋專章帶；
3. 左袖只顯示放得落嘅，其餘講明未能顯示。

## 章名、組別、圖案

| 組 | 數目 | 綱要頁 | 底色 |
|---|---|---|---|
| 興趣組 Interest | 33 | P.45–47 | 深綠 |
| 技能組 Pursuit | 35 | P.84–86 | 藍 |
| 服務組 Service | 17 | P.124–125 | 紅 |
| 教導組 Instructor | 26 | P.146–147 | 原組別底色加金邊 |

- 圖案用 pymupdf 由《童軍支部訓練綱要》（2026 年 6 月 6 日版）逐頁按圖框裁出（300 dpi），以圖下面嘅中英文名對位；冇透明底嘅由四邊 flood-fill 白色變透明；縮到 112 px、48 色 PNG（`public/badges/scout_prof/{組}_{英文名}.png`，111 個檔共約 210 KB，dist 仍然 < 5 MB）。
- id：`prof` + 組 + 英文名（例：`profInterestAngler`、`profInstructorLifesaver`）。同名章（射箭、獨木舟、步操、氣象、風帆）興趣組同技能組各一個。
- 教導章（例：釣魚教導章）同原組別章分開開關；考教導章要先有原組別章，但模型唔強制。
- 尺寸：綱要冇寫；用菱形對角 5 cm（附圖（一）專章帶 13 cm 闊排兩行，每個章約佔三分一）。

## 左袖（綱要 P.12 附圖、手冊 P.169 附圖）

- 新 slot `profL`：`honeycomb { rows: [3, 2], pitch: 0.5, topFirst: true, aboveCuffSeamCm: 0.4 }`，最多 8 個（三行：3／2／3）。
- `pitch` 係新參數：菱形咬合時行距 = ½ 章高（六角形係 ¾，舊預設）；`topFirst`：格位由袖口排起，但排序較前嘅章放最上面一行（近前面先）。
- 排序（rank）= 教導 → 服務 → 技能 → 興趣（同專章帶一樣，綱要 P.15 §5.2），同組跟綱要目錄次序。附圖都係教導／服務喺上、興趣喺下。
- 一行三個 5 cm 放唔落 14 cm 袖面 → 跟舊 honeycomb 一樣按比例縮（約 4.3 cm）。
- 放唔落嘅章：開關照樣記住；格仔上面紅色提示「仲有 N 個…未能顯示」（`profOverflow`），撳個別章嘅原因係 `slotFull`。
- 上面約 11 cm（膊下 0–11 cm）留返俾香港青年獎勵計劃章、航空／海上活動章同社區參與章（呢版未加）。

## 專章帶（綱要 P.15–16；手冊 P.160–161）

- 開關喺「童軍專科徽章」一組（`outfit.sash`）；只限整齊制服：著制服毛衣唔戴（§4.2，`sashActive`）。
- 資格（12 個專章＋童軍標準獎章，§4.1）只係提示，唔限制（童軍進度性獎章呢版未加）。
- 幾何（`body.js sashLayout / sashMesh`）：綠底紅邊、全寬 13 cm、紅邊各 0.75 cm；由左肩斜落右腰（中線喺離地 88 cm 去到右側），前、後各一條斜帶，右側一塊、膊頂一塊。膊頭位置得約 10 cm 闊（衣領至膊頂），帶喺膊頂收窄（實物肩帶穿過布耳，摺埋），10 cm 之內放返 13 cm。
- 旅巾喺帶外面（§6.4）：帶同章嘅 z 低過旅巾。上面兩組章會俾旅巾遮住一部分——附圖寫「每組間的距離可按個人身高及旅巾位置而作適當調整」，模型冇再移。
- 章位：頭 16 個（同左袖一樣嘅排序）戴喺帶前面；每四個一組（2 × 2），組內次序跟附圖（一）：1 左下、2 右下、3 左上、4 右上；組與組之間多 0.6 cm。唔夠四個嘅組自然同上一組合排（§5.2）。第 17 個起先戴喺左袖（仍然最多 8 個）。
- 方向：附圖（一）帶直放時章頂指向左上（45°）、附圖（二）箭咀＝章頂沿帶方向；所以章轉 45° − θ（θ = 帶斜度，約 34°）。
- 唔戴喺專章帶（§5.3）：香港青年獎勵計劃章、世界童軍組織徽章、「積極公民」獎章、社區參與章、海上／航空活動章——呢啲章喺另外嘅 slot，唔會入 `profL`。

## 文件矛盾

- 童軍社區參與章：手冊 P.151 寫右袖地域／區章下面；綱要 P.12 附圖畫喺左袖青年獎勵計劃章下面。跟較新嘅綱要（用戶 v22b 規則），之後加呢個章時放左袖、專章上面。

## 後果

- `validate.js`：`art.file` 准許 `scout_prof/`；驗 `honeycomb.pitch`（0–1）、`topFirst`（boolean）、`sash.max`（正整數）。
- `visible(…, { sash })`：有 `sash` 嘅 slot 頭 N 個轉做上身章（`onSash`、`rot`），其餘照舊 `arrangeSlot`。
- 測試 249 個（`tests/v24.test.mjs`：數目／頁碼／圖檔、左袖 3／2／3 唔疊（菱形距離）、排序、未能顯示數目、專章帶 16 個次序／幾何／唔壓紅邊／唔出上身、mesh、毛衣、海／空款式一樣、介面中英）。
