# ADR-0033：用 OpenSCAD 生成可貼入 MakerWorld PMM 嘅人偶

- 狀態：已採納（2026-11-30）
- 取代：無（與 [ADR-0032](0032-glb-ingest-contract.md) 並存）
- 相關：[openscad-pmm](../openscad-pmm.md)、`tools/emit_openscad.mjs`、`tools/scad_lint.mjs`

## 背景

用戶要一個**真正印得出**嘅制服人偶，條件係「你產出程式，我貼上就做」。
Bambu MakerWorld 嘅 **Parametric Model Maker（PMM）** 係雲端 OpenSCAD runner：
貼一段自足 `.scad` → Customizer 出參數 → Generate → 3MF/STL。

即係：**程式就係交付物（deliverable）**。唔需要 API、唔需要用戶建模。

## 決策

1. **新增 `tools/emit_openscad.mjs`**，直接由 `badgeLayout.placeAll()` 同 `body.js`（BODIES）
   嘅**厘米座標**生成 `.scad`。徽章位置唔係重新估，而係同 app 3D 預覽**同一份數據**。
2. **1 unit = 1 cm**。PMM 切片當 mm ⇒ 成品 1:10（155 cm → 155 mm）。想 1:1 就放大 1000%。
3. **徽章按「位置」分組**，唔係按章嘅 id：
   - `placeAll()` 有 151 個章，但只有 **16 個位置**（上身 9、左袖 1、右袖 6）。
   - 同一格一次只戴一個 → 每格一個 dropdown（`0` = 唔戴）。
   - 按 id 分會喺 `profL` 一格疊 111 個章，打印出嚟係一團。
4. **袖章放喺袖外側面**：`v` = 離膊頂（`y = top − v`），`u` = 沿袖面前後（≈ 袖深一半）→ 沿 Z 排。
   唔係疊喺胸口，亦唔係由膊頭數落嚟嘅 y。
5. **只用最保守嘅 OpenSCAD 原語**（`cube`/`sphere`/`cylinder`/`hull`/`linear_extrude`/`polygon`），
   唔用 `include`、唔用 BOSL2、唔用新式 `@param` 語法——因為 PMM 版本冇公開，用舊式 `/* [Group] */`。
6. **程式碼區全部 ASCII**（中文只喺 `//` 註解），避免編碼／解析問題。

## 為什麼唔用 GLB／Image-to-3D 出最終件

見 [ADR-0032](0032-glb-ingest-contract.md)：AI 單一網格冇分件、冇厘米控制、背面靠估、
貼圖印唔出色。GLB 路線保留做「好睇嘅參考／展示」，OpenSCAD 路線負責「**印得出且徽章準**」。

## 代價（老實講）

- 外形係**簡化木人偶**，唔係真人。用戶之前已接受 stylised 可以，並要求「一個人一個 section 慢慢改」。
- 沙盒**冇 openscad binary**（無 root、`Unable to locate package openscad`），
  所以生成嘅 `.scad` **冇本事喺本機 render 過**。防線只有兩層：
  1. `tools/scad_lint.mjs` — 語法／NaN／參數名／include 檢查；
  2. `tools/scad_preview.mjs` — 讀同一組 cm 參數、重用 `proto_body` 光栅化器出 front/side PNG，用眼捉穿崩。
- 最終一定要**用戶貼入 PMM 睇**。喺佢確認之前，唔可以講「已經印得出」。

## 驗證記錄（本機可做嘅部分）

CPU 渲染器捉到並修好嘅穿崩：帽浮空 7 cm、前臂同手斷開 5 cm、腿係空心筒、
襪喺膝頭、膊頭兩塊板、手插褲、領巾側面唔見、徽章 NaN 圓。
每一項都喺 [openscad-pmm](../openscad-pmm.md#5-已修正嘅穿崩貼之前用-cpu-渲染器逐個捉到) 有記錄。

## 後續

- 用戶回報 PMM 真實 render 之後，先決定要唔要改外形細節。
- 女裝版目前同男裝共用大部份幾何，只係 BODIES 數值唔同；髮型未做。
