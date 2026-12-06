# 徽章改革比對頁（舊／新／比較）

用戶 2026-12-06：「先完成舊的，因為這是我們要用的鎖定後再加入新的徽章建議的 3D 公仔」＋「總的來說變成3大分頁 舊 新 比較」。

打開：`npm run dev` → <http://localhost:5173/compare/index.html>（同 app 同一個 dev server，唔會加大 dist）

## 三個分頁

| 分頁 | 而家狀態 | 內容 |
|---|---|---|
| **舊制** | ✅ 完成、**已鎖定** | 6 支部 × 男女、領袖 6 套制服；同一副公仔，徽章位由 `badgeLayout.js` 計 |
| **新建議** | ✅ 6 份齊（2026-12-06） | `compare/rules-new/` 6 份 JSON；可切「全部佩戴（demo）」／「只戴必有」，有 `alternates` 會出釘法掣 |
| **比較** | ✅ 可用 | 左＝舊、右＝新，兩副公仔同步轉角度；下面出逐章差異表（相同／改動／只在舊／只在新） |

### 2026-12-06 最新差異（`compareBadges` 實測）

| 支部 | 相同 | 改動 | 只在舊 | 只在新 | 主要改動 |
|---|---|---|---|---|---|
| 小童軍 | 5 | 5 | 0 | 0 | 尺寸／位置微調 |
| 幼童軍 | 22 | 80 | 0 | 1 | **右袖→左袖 11**（世界＋積極公民）、胸→右袖 2 |
| 童軍 | 24 | 128 | 0 | 10 | **右袖→左袖 9**、新增海空HKYA 3＋世界 4＋積極公民 3 |
| 深資童軍 | 58 | 16 | 0 | 3 | 新增世界 4＋積極公民 7（部分） |
| 樂行童軍 | 66 | 3 | 0 | 3 | 同上 |
| 領袖 | 82 | 12 | 0 | 3 | 左袖五行、左胸袋蓋名牌＋嘉許 |

> 差異表用 `placeAll` 全量口徑（未經 `visible()` 截斷），同「demo」模式一致。

## 「舊制已鎖定」係咩意思

`compare/locked-old.json` 由 `tools/lock_old.js` 由**現有**嘅 `src/three/body.js`、`badgeLayout.js` 同 6 份規則 JSON 抽出：

- 6 支部 × 男女嘅公仔骨架（身高、膊頭、軀幹、衫盒、褲腰、腳、袖、頸、頭）
- **1922 個章位置**（torso 用 x/y/z、袖用 u/v、尺寸 w/h、形狀）

`tests/lock_old.test.mjs` 每次 `npm test` 都會重新計一次再對。任何人改咗 body.js／badgeLayout.js／規則 JSON 而令舊制變咗，測試就會爆，並列出係邊一章、邊個數字變咗。

**要改舊制**（例如你話某個數字錯）：
```bash
node tools/lock_old.js          # 睇差異
node tools/lock_old.js --write  # 你確認之後重新鎖定
```

## 點樣加入新建議

1. 開 `compare/rules-new/`，放 6 份同 app 一樣格式嘅 JSON：
   ```
   compare/rules-new/grasshopper_rules_v1.0.json
   compare/rules-new/cub_rules_v1.0.json
   compare/rules-new/scout_rules_v1.0.json
   compare/rules-new/venture_rules_v1.0.json
   compare/rules-new/rover_rules_v1.0.json
   compare/rules-new/leader_rules_v1.0.json
   ```
2. 格式同 `src/data/*_rules_v1.0.json` **完全一樣**（`badges[].size{shape,wCm,hCm}`、`anchor`、`sources`）。
   每章一樣要有 `sources`（文件＋頁碼）；唔肯定就 `status: "pending"` ＋ `pendingReason`，
   `npm run check` 會照樣攔。
3. 重新載入比對頁 → 「新建議」分頁會列出邊個支部已載入、邊個仲欠；「比較」會出齊左右兩邊同差異表。

## 檔案

| 檔案 | 作用 |
|---|---|
| `index.html` | 3 分頁版面（深色，同 app 一致） |
| `main.js` | UI：分頁、支部／男女／角度／制服掣、出圖、差異表 |
| `render.js` | 幾何：`planFigure`（同 PMM／OpenSCAD 匯出同源）＋ `badgeLayout` 嘅章位，CPU 光柵化 |
| `rulesets.js` | 兩個規則集（舊＝`src/data`、新＝`rules-new/`）、逐章差異 `compareBadges()` |
| `locked-old.json` | 舊制鎖定快照（Generated；`tools/lock_old.js`） |
| `rules-new/` | 新建議（6 份已齊） |
