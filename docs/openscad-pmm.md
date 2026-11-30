# 由 app 直接出 OpenSCAD（MakerWorld Parametric Model Maker）

**一句話**：`tools/emit_openscad.mjs` 會用 app 自己嗰套厘米徽章座標，生成一段可以**原段貼入 MakerWorld Parametric Model Maker（PMM）**嘅 `.scad`。PMM 喺雲端跑 OpenSCAD，出 3MF/STL，直接打印。

> 唔需要 API、唔需要你自己建模、唔需要 Blender。**貼上、按 Generate、下載、切片。**

---

## 1. 三個步驟

1. 揀支部／性別，生成檔案：

   ```bash
   node tools/emit_openscad.mjs --section scout --out tools/out/scout3d-scout-boy.scad
   ```

   全部 12 個組合：

   ```bash
   for s in grasshopper cub scout venture rover leader; do
     node tools/emit_openscad.mjs --section $s --out tools/out/scout3d-$s-boy.scad
     node tools/emit_openscad.mjs --section $s --girl --out tools/out/scout3d-$s-girl.scad
   done
   ```

2. 開 MakerWorld → **MakerLab → Parametric Model Maker**，清空預設程式碼，**整段貼入** `.scad` 內容。

3. 喺右邊 **Customizer** 揀徽章（每格一個，見下），按 **Generate**，下載 **3MF/STL**。

---

## 2. 單位同比例（一定要知）

| 項目              | 值                                       |
| ----------------- | ---------------------------------------- |
| OpenSCAD 內部單位 | **1 unit = 1 cm**                        |
| PMM 切片當        | mm                                       |
| 所以成品          | **1:10**（155 cm 童軍 → 155 mm 高）      |
| 想 1:1            | 喺切片軟件放大 **1000%**（會變 1.55 米） |

155 mm 高嘅人偶係「可以印、可以擺」嘅尺寸，唔使拆件。要更大就放大，但記得同時放大徽章凸起（0.14 cm → 0.14 mm，1:10 下用 0.4 mm 噴嘴仍然印得出，因為佢係獨立凸台）。

---

## 2b. 兩種風格（`--style`）

```bash
node tools/emit_openscad.mjs --section scout --style cute   --out out.scad   # 可愛圓潤（預設）
node tools/emit_openscad.mjs --section scout --style blocky --out out.scad   # 方塊（Minecraft 味）
```

| 風格     | 圓角             | 頭部                       | 定位                     |
| -------- | ---------------- | -------------------------- | ------------------------ |
| `cute`   | 0.95（近乎圓筒） | 身高 1/4–1/5（chibi 大頭） | 可愛公仔；眼、腮紅、微笑 |
| `blocky` | 0.06（幾乎尖角） | 同上                       | 方塊風，唔會卡喺中間     |

**為什麼唔可以全套都跟 app 嘅 BODIES 比例**：原本 app 係 1:7.75 頭身比（寫實成人），
出嚟就係你講嘅「太硬綁綁又唔似 Minecraft」。所以可愛風**改咗三件事**：

1. 頭由 23 cm 放大到 33 cm（1:4.7）
2. 恤衫／腿加闊加圓、鞋放大 18%
3. 一切用圓角盒／蛋形，唔用尖角 cube + 正圓 sphere 兩套語言撈埋

## 3. Customizer 參數

| 群組         | 參數                        | 意思                                 |
| ------------ | --------------------------- | ------------------------------------ |
| Display      | `show_badges`               | 出唔出徽章                           |
|              | `show_base`                 | 底座（企得穩）                       |
|              | `show_hat`                  | 出唔出帽                             |
|              | `face_cut`                  | 眼／鼻／口凹槽（打印後上色用）       |
| Quality      | `SEG`                       | 圓嘅段數，48 已經夠；小朋友機慢就 24 |
| Chest badges | `chest_1` … `chest_9`       | **每格一個**，`0` = 唔戴             |
| Left sleeve  | `sleeve_l_1`                | 專業興趣章，111 個選擇               |
| Right sleeve | `sleeve_r_1` … `sleeve_r_5` | 每格一個                             |

### 為什麼是「每格一個」

app 嘅 `placeAll()` 回傳 151 個章，但**只有 16 個位置**：

- 上身 26 個章 → **9 個位置**（`progressAward` 4 個等級、`serviceStar` 5 顆都係同一格）
- 左袖 111 個章 → **1 個位置**（`profL` 專業興趣，一次戴一個）
- 右袖 14 個章 → **6 個位置**（`sleeveR` + troop）

所以 emitter **按位置分組**做 dropdown。如果按章嘅 id 分組，`profL` 會喺同一格疊 111 個章，打印出嚟係一團。呢個係 `tests/emit_openscad.test.mjs` 有守衛嘅規則。

---

## 4. 座標系統（同 app 一致）

| 軸  | 意思                     |
| --- | ------------------------ |
| Y   | 向上，腳底 `y = 0`（cm） |
| +Z  | 向前（胸口方向）         |
| +X  | 戴者嘅**左**手邊         |

- **上身章**：`badgeLayout.placeAll()` 直接俾絕對 `x`、`y`，`z = torso.d / 2`（恤衫前面）。
- **袖章**：只俾 `u`、`v`：
  - `v` = **離膊頂向下**（3.10–18.70 cm）→ `y = top − v`
  - `u` = 沿袖面**前後**方向（−4.38…4.95，約等於袖深 14 cm 嘅一半）→ 放喺袖嘅**外側面**，沿 Z 排，`x = ±(手臂中軸 + 半袖闊)`

> 早期版本把 `u` 當左右、把 `v` 直接當 `y`，結果徽章跑到膝頭、又疊喺胸口。呢兩條都有測試守住。

---

## 5. 已修正嘅穿崩（貼之前用 CPU 渲染器逐個捉到）

因為沙盒**冇 openscad binary**（無 root、`Unable to locate package openscad`），我用 `tools/scad_preview.mjs` 讀同一組 cm 參數、重用 `proto_body` 嘅光栅化器出圖驗證：

| 症狀            | 成因                                        | 修正                                                 |
| --------------- | ------------------------------------------- | ---------------------------------------------------- |
| 帽浮喺頭頂 7 cm | 用 `h.y` 做球心（球心其實係 `h.y + h.h/2`） | `HEAD_CY`，帽邊坐喺 `HEAD_TOP − 6.5`                 |
| 前臂同手斷開    | 相對座標累加，`-upperArm.h` 同袖口差 5 cm   | 全部改**絕對 Y**：`SLEEVE_BOT`、`WRIST_Y`、`HAND_CY` |
| 腿係空心筒      | 短褲只做上半、小腿只做下半                  | 小腿由鞋口升到短褲、短褲由 46.5 cm 到 80 cm          |
| 襪喺膝頭        | `leg.top * 0.34` 由地面計                   | 由鞋口升 `SOCK_H = 身高 × 0.17` ≈ 26 cm              |
| 兩塊板做膊頭    | 袖係等寬方盒                                | `taperbox` 袖口外揚、恤衫肩線比衫腳闊 7.5%           |
| 手插住褲        | 手臂垂直                                    | A-pose 12°（繞膊頭）                                 |
| 領巾側面唔見    | 三角巾轉咗 72°，插咗入身                    | 恤衫前面本身係 XY 平面，三角直接平放胸前             |
| 徽章變 NaN 圓   | `rbox2d` 收 JS 字串做參數                   | 改用 OpenSCAD 表達式字串                             |

---

## 6. 架構：單一幾何來源（唔會再唔同步）

之前出過事：`emit_openscad.mjs` 同 `scad_preview.mjs` **各自抄一份參數**，
改咗 `.scad`、預覽冇改，睇圖以為冇事，貼上 PMM 才穿崩。

而家：

```
tools/figure_plan.mjs   planFigure(section, gender, {style, badges})
      │                    ↓ 部件清單（純數據，cm）
      ├── tools/emit_openscad.mjs   → .scad 文字
      └── tools/plan_preview.mjs    → front / side / head PNG
```

兩邊讀**同一份** plan，冇得唔同步。`tools/scad_preview.mjs`（舊版，自己抄參數）已刪。

## 7. 工具

```bash
# 生成
node tools/emit_openscad.mjs --section scout [--girl] [--style cute|blocky] [--out 檔案]

# 語法檢查（沙盒冇 openscad，呢個係唯一語法防線）
node tools/scad_lint.mjs out.scad

# CPU 預覽（front / side / head PNG，讀同一份 plan）
node tools/plan_preview.mjs --section scout [--style cute]
```

`scad_lint.mjs` 捉：括號唔配對、字串漏收尾、`NaN`/`undefined` 漏入數值、Customizer 參數名唔合法、本地 `include`、`module` 撞內建／重複、空向量。

---

## 8. PMM 嘅已知限制

- **冇 `include` 本地檔案**（BOSL2 等內建庫可以用，但呢個 emitter 一個都唔用，全部自己寫）。
- **唔可以 import STL**。
- 用**舊式 Customizer 語法**（`/* [Group] */` + `// [選項]`），唔係 `@param` 新語法。
- OpenSCAD 版本冇公開，所以只用最保守嘅原語（`cube`/`sphere`/`cylinder`/`hull`/`linear_extrude`/`polygon`）。
- 生成檔 30–90 KB、全部 ASCII 程式碼區（中文只喺註解），一次貼得落。

---

## 9. 「真人」呢個問題（老實答）

呢個生成器**出得幾真，但唔會變真人**。原因係物理，唔係懶：

| 限制       | 為什麼                                                                                                                                                                                                    |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 面數       | 微軟 Face Mesh 級嘅解剖（眼窩、鼻軟骨、唇線、眼皮）要**幾萬到幾十萬三角**；一個 155 mm 嘅 1:10 打印件上，眼白只有 **0.5 mm**，遠低於 0.4 mm 噴嘴解像度。加多幾萬面只會令 OpenSCAD render 好慢，睇唔出分別 |
| 打印解像度 | 你印 1:10，面部特徵實際係 1–2 mm。呢個尺度下「寫實」= 「一坨」                                                                                                                                            |
| PMM 環境   | 冇 `include`、冇 STL import、OpenSCAD 版本未公開 → 唔可以用現成解剖模型，只可以自己用原語砌                                                                                                               |
| 徽章合約   | 徽章位置要同 app 預覽 **cm 級一致**（ADR-0023–0025）。任何改動身體比例嘅「真人化」都會移動徽章 → 唔准                                                                                                     |

**但「唔似真人」唔等於「唔可以可愛」**——你講得對。所以預設已改成可愛 chibi 風，
唔係追求寫實。如果你想要 Minecraft 味就用 `--style blocky`。

所以定位係：**「可愛公仔」而唔係「肖像」**。已經做到嘅係「一眼認得係一個人」：

- 蛋形頭 + 耳仔 + 頸
- 眼白凸 + 凹瞳孔、眉、鼻錐、口
- 頭頂斜帽（有帽冠，唔係帽板）
- 領巾三角、A-pose 手、膝上襪

**如果真要更貼近真人**，唯一實際路線係 GLB／AI 網格（見 [ADR-0032](adr/0032-glb-ingest-contract.md)），但代價係徽章位置一定唔準。兩條路線可以並存：OpenSCAD 出「印得出、徽章準」，GLB 出「好睇、參考用」。

## 10. 同其他路線嘅關係

- **GLB 路線**（[glb-pipeline](glb-pipeline.md)、[ADR-0032](adr/0032-glb-ingest-contract.md)）：如果你想用 AI／Blender 做更靚嘅人，仍然可以用；但 AI 生成嘅單一網格冇分件、冇厘米控制，**徽章一定唔準**。
- **呢條 OpenSCAD 路線**：外形係簡化嘅木人偶，但**徽章位置 100% 同 app 預覽一致**，而且完全參數化。

兩者可並存：OpenSCAD 出「可以印、徽章準」嘅版本，GLB 出「好睇、參考用」嘅版本。
