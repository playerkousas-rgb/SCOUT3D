# ADR 0038 — 衫袖截面改橢圓＋袖章弧長 wrap（正面見半個章）

Status: accepted · 2026-12-31 · 補充 ADR-0036/0037（空筒、袖頂生長＋包覆決定不變）· 橢圓截面＋bias 條目由 ADR-0039 取代（菱形熨骨截面）

用戶糾正重點：「我目的係想正面應該只係見到半個袖既章，背面都係，只有側面見到全袖」——
重點唔係袖頂外觀，係**袖章嘅可見範圍**：章貼手臂外側正中，正面淨見前半、背面淨見後半、
側面先見全個。5173 版正面完全見唔到章。之前幾輪圍繞袖頂連膊頭打轉，方向搞錯。

## 量度根源

- 袖橫切面用圓角矩形（w=10, d=14, rc=5）：側面有 4 cm 平面帶（d−2r），章中心部分貼平面唔展開。
- `bendGeometry` 用法線投影（snapToSurface）將平面章點推去弧面，弧長被壓縮：
  8.5 cm 闊章前半投影 x 跌幅得 0.21 cm——正面望過去係一條線，完全見唔到。

## 決定（只改流線模式衫袖）

- **截面改橢圓**：`smoothBox` 加 `ellipse` 路徑（`ringPointsEllipse`，48 點同序、兼容
  ADR-0037 嘅非對稱半軸 growInner/growZ）；`partShape('sleeve')` 開 `ellipse: true`。
  側面中間變弧面，章沿弧面展開。`SleeveBand` 喺流線模式跟橢圓（`ellipse: smooth`）。
- **snap 橢圓分支**：`snapToSurface` 用同方向徑向邊界點；t 用未縮放橢圓計
  （輸入係方塊座標，離表面 eps 先係真 t），邊界點用 profile 縮放後橢圓，
  同舊 ramp 保持等距語意一致；頂／底收圓沿用同一套 sd 迴圈。
- **章弧長 wrap**：`bendGeometry` 喺 `S.ellipse` 時按弧長展開——章中心角度
  （由 pose 中心相對袖軸計）+ 沿切線弧長 - 橢圓弧長積分二分反查角度增量 -
  表面點 + 法線乘 off（off = 點離章平面距離，保留 eps）。半軸跟高度走（含收圓段 inset，
  同 `smoothBox` rings 同一條公式）。
- **章中心偏向正面約 16°**（`SLEEVE_WRAP_BIAS`）：用戶例子——右袖正面要見到成個地域章（3.8 cm）＋半條旅團章（9 cm）。wrap 嘅章中心角度偏離正側面向正面 π/2 方向 16°，細章成個落入正面可見區（量度 0/75 頂點喺背面側）、闊章正面見約 72%。淨係 bend 呈現偏置，`sleevePose` 平面座標唔郁（鎖定安全）。
- **唔郁**：`badgeLayout.js` 章位厘米座標（舊制鎖定）、`body.js` 外框、「人物」模式
  （`sculptBox` 維持圓角矩形；用戶驗收版係流線）。

## 驗證（童軍 boy，量度＋測試）

- 8.5 cm 章 wrap 後前半 x 跌幅 0.95 cm（約 36 度，舊法線投影 0.21 cm）、13 cm 章（maxW）2.31 cm（約 57 度）；
  4 cm 細章 0.21 cm——正面可見量同章闊度掛鉤，物理正確（真衫細章喺正側面、正面見唔到）。
- `tests/sleeve_curve.test.mjs` 新增 wrap 測試鎖住跌幅 >=0.7 cm；全套 477 tests、guard P4、lint 0、build 成功。
- CPU 預覽工具出圖多次誤判（側面鋸齒係 render artifact，量度證實頂點等高平滑）；
  最終驗收以 app live preview 三視圖（正/背只半個、側面全個）為準。
