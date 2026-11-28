# ADR-0029：徽章圖案改用無損 WebP，原始 PNG 移去 `assets/art/`（唔部署）

- 狀態：已接受（2026-11-28）
- 相關：ADR-0027（規則分塊）、`scripts/convert_webp_v1.0.py`、`scripts/guard.mjs` P2、`tests/webp_art.test.mjs`

## 背景

`dist` 由 v1.0 起一直貼近 5 MB 上限（`guard.mjs` S7 每次都警告「只剩 ~20–27 KB」）。
徽章圖案佔咗最大一份：**549 個 PNG、2.55 MB**。之後任何改動（新徽章、真人比例模型、更多支部）
都會即刻爆額，而且爆咗係「部署失敗」而唔係「畫面醜」。

同時發現規則資料本身有好多「幾乎全透明」嘅圖（例如 128×158 但只有一種顏色嘅佔位圖），
即係話以 PNG 儲存係用最差嘅格式裝最簡單嘅內容。

## 決定

1. **`public/badges/` 全部改為 `.webp`，用無損（lossless）模式。**
   - 實測：549 個 PNG 2.55 MB → WebP **1.57 MB**（省 1.01 MB，-40%）。
   - 逐像素驗證：549 個全部同原 PNG **完全一樣**（RGB + alpha 都 0 差異）。
2. **原始 PNG 搬去 `assets/art/`，唔入 `public/`**，所以唔會部署，但留在 git 做「可重做」嘅來源。
3. **唔用有損 WebP。** 實測 q92：平均色差只有 1.0 級，但最差一個（`lanyard_model_scout`）平均 14.6 級、
   >8 級像素佔 73%。徽章係細金線／繡線紋，有損會糊；而且規範要求「圖案照官方原圖」，
   引入色差等於改圖，唔可以接受。
4. **`guard.mjs` 新增 P2**（三條）：
   - `public/badges/` 唔可以再有 PNG（會被 Vite 抄入 dist）；
   - 每個 `.webp` 都要有 `assets/art/` 對應原始 PNG；
   - `src/**`（JS 同 JSON）唔可以再引用 `/badges/...png`。
   三條都做過 mutation test（逐條改壞 → 確認 FAIL）。
5. **`scripts/convert_webp_v1.0.py`** 保留做重做工具（新圖加入時跑一次；`--report` 只報告）。

## 已考慮但不採用

| 方案 | 不採用原因 |
| --- | --- |
| 有損 WebP q92 | 省 1.25 MB 但最差個案色差 14.6 級、73% 像素受影響；徽章細節係主要內容 |
| AVIF | 同尺寸壓縮率相近，但編碼慢好多、Safari 16 之前唔支援（學校機未必新） |
| 縮細像素（≤192 px） | 實測反而變大（PNG 4.34 MB！）而且違反「照原圖」 |
| PNG 重壓（optimize） | 只省 280 KB，而且 428 個檔會變大 |
| 留 PNG 喺 `public/` 做後備 | dist 會照抄（+2.55 MB），等於冇做 |
| 刪走原始 PNG | 日後改圖／重新退底就冇來源，違反「可重做」原則 |

## 後果

- `dist` 由 **4.98 MB → 3.99 MB**，S7 警告消失，餘裕 **~1.0 MB**（足夠放一個 meshopt 壓縮人形模型）。
- 瀏覽器支援：WebP 由 2020 年起全部主流瀏覽器（Chrome 32／Firefox 65／Safari 14／Edge 18）支援；
  本 App 已經要求 WebGL + ES2019，所以唔會遇到只支援 PNG 嘅環境。
- 代價：新增 `assets/art/`（3.7 MB 喺 git，唔部署）；改圖要記住跑轉換腳本（P2 會擋）。
- 測試：`tests/webp_art.test.mjs`（4 個）；舊測試嘅 PNG IHDR 讀取統一改經 `tests/_image_size.mjs`
  （同時識 PNG 同 WebP），像素級驗證改讀 `assets/art/` 原始 PNG。
