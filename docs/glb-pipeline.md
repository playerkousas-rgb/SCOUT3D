# 用外部 3D 模型（GLB）餵入 SCOUT3D — 操作指南

> 對象：想自己出「著住制服嘅 3D 模型」再交俾本工具用嘅人。
> 決定原因同取捨：[ADR-0032](adr/0032-glb-ingest-contract.md)。

## 0. 先睇清楚三條路線（唔好走錯）

| 路線 | 適合 | 唔適合 | 原因 |
|---|---|---|---|
| **A. 自己建模（Blender）出 GLB** | ✅ 制服模型 | — | 完全可控，分件、UV、貼圖都啱 |
| **B. 拓竹 MakerWorld／MakerLab Image-to-3D** | ✅ 實體打印公仔、視覺參考 | ❌ 做 app 模型 | AI mesh 冇分件、冇乾淨 UV、背面靠估、STL 冇色 |
| **C. 網上純人體 GLB + 自己套制服** | ✅ 人體解剖、皮膚貼圖 | ⚠️ 要重做制服去貼合 | 徽章 cm 座標要全部重新對位 |

**B 路線嘅硬限制**（查證過）：MakerLab 係瀏覽器工具 + 帳號，冇公開 API；免費額度約 2 次／帳號；
輸出 STL／3MF／GLB。用佢做「打印一個公仔」冇問題，但**唔可以做 app 嘅制服模型**——
因為會失去「換章、換色、關件、cm 精度」四樣核心功能。

## 1. 如果你用 A 路線（Blender / 自己建模）

照下面七條做，做完跑驗證：

```bash
node tools/glb_check.mjs my-uniform.glb
```

### 七條合約

| # | 要求 | 檢查點 |
|---|---|---|
| 1 | **1 單位 = 1 cm** | 身高應該量到 117–172（唔係 1.7、唔係 1700） |
| 2 | **Y 上、面向 +Z、穿著者左 = +X** | 正面望住鏡頭時，左手邊喺 +X |
| 3 | 腳底 **y = 0**、左右中心 **x = 0** | 唔好整個人浮起或者偏一邊 |
| 4 | 制服**分件並改名**：`shirt`／`shorts`／`trousers`／`skirt`／`beret`／`hat`／`cap`／`neckerchief`／`sock`／`shoe`／`skin` | 名字要包含呢啲字（大小寫不拘） |
| 5 | **冇**相機、燈光、動畫 | glTF 匯出時取消勾選 |
| 6 | 貼圖 **≤ 2048 px**、檔案 **< 3 MB** | 太大要壓 |
| 7 | **冇徽章圖** | 徽章由本工具貼 |

### Blender 匯出設定（照住做）

```
File → Export → glTF 2.0 (.glb)
  Format:            glTF Binary (.glb)
  Include:
    ☑ Selected Objects（只揀制服同身體）
    ☐ Cameras
    ☐ Punctual Lights
  Transform:
    +Y Up             ☑（Blender Z-up → glTF Y-up）
  Data:
    ☑ Apply Modifiers
    ☑ UVs
    ☑ Normals
    ☑ Tangents
    ☐ Animation
  Compression:
    Draco             ☐（本工具未接，開咗會讀唔到）
```

單位：Blender 預設 1 Blender unit = 1 m。**匯出前**要麼將 Scene Unit 設成「None / 1 unit = 1 cm」，
要麼匯出後跑 `node tools/glb_check.mjs` 睇身高對唔對，唔對就 ×100。

## 2. 如果你用 B 路線（拓竹 Image-to-3D）

**用途**：打印實體公仔、攞視覺參考。**唔適合**直接做 app 模型。

### 步驟

1. 準備圖：**用真制服相片或者參考圖**，唔好用本工具 `tools/sheets.mjs` 出嘅純色圖
   （見下面第 4 節「循環問題」）。
2. 上 MakerWorld → MakerLab → Image-to-3D（或「印你」手辦生成器，人臉較準）。
3. 引擎揀 Meshy 或 Hunyuan3D（人物）；生成後**繞去背面睇**——背面通常係估出嚟。
4. 下載 GLB（唔好揀 STL，STL 冇顏色）。
5. 跑驗證：

```bash
node tools/glb_check.mjs ~/Downloads/model.glb
```

預期會見到一堆 FAIL（冇分件、有相機、單位唔對）。呢個唔係你嘅錯——係 AI 生成嘅本質限制。
如果你只想打印，可以無視；如果想入 app，就要喺 Blender 補做分件／重新 UV。

## 3. 多視角出圖工具（輔助用）

```bash
node tools/sheets.mjs --section scout --look figure
# 出 tools/out/sheet-{front,left,back,right}.png 同 sheet-grid.png
```

呢個工具由 app **真正嘅幾何函數**出正投影圖。用途：

- 對照手冊（一眼睇齊前後左右）
- 做簡報／文件插圖
- 餵 AI 時做「構圖參考」（但唔好當佢係完成品，見下）

## 4. 循環問題（老實講）

`tools/sheets.mjs` 出嘅圖係**純色幾何**：
冇徽章、冇胸袋細節、冇旅巾三角花紋、冇布紋。用佢餵 Image-to-3D，
等於用一個粗略草圖叫 AI 猜細節——AI 會補出唔存在嘅嘢。

**如果你已經有一張夠靚嘅圖，你其實唔需要經過 AI 生成。**
所以：餵圖請用**相片**或者**你最初嘅參考圖**。

## 5. 收到模型之後仲有咩要做（未實作）

合約過關之後，下一步係 `raycastSurface()`：由徽章嘅 cm 座標向身體射線，
命中模型表面就係貼章位置。呢個未寫。

現時射線貼合嘅替代品係 `src/three/sculpt.js` 嘅 `PROFILES` 表（解析曲面），
佢已經同 `badgeLayout.js` 嘅 cm 座標對齊，所以**現時三個外觀完全唔受影響**。

## 6. 驗證清單（交付前自己跑）

```bash
node tools/glb_check.mjs my-uniform.glb   # 應該 PASS
npm test                                   # 應該全綠
node scripts/guard.mjs                     # 應該 29 項全綠
```
