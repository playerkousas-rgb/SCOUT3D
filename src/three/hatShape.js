// SCOUT3D v1.0 · © SCOUT SYSTEM
// 立體帽冠（v30）：用放樣（loft）取代方塊，令帽唔再「扁扁一嚿」。
//
// 背景：現時 Hat／CubHat／ScoutBeret／HardHat／SeaCap 全部用 Box 砌，
// 軟帽帽冠只有 3.6 cm 高（頭高 21–23 cm 嘅 16%），帽簷係 0.8 cm 平板。
// 用戶最早提出嘅問題就係「帽扁扁」——呢個檔解決佢，而且唔影響徽章（帽冇章喺 surface 上，
// 帽章係獨立 plane，位置唔變）。
//
// 做法：每個高度一個橫切面（a = 半闊、b = 半厚、n = 超橢圓指數），
// 用同一套 superellipse 生成頂點，6 個 material group + planarUV（同 smoothBox 一致），
// 所以 hatFaces()／cubCapFaces() 嘅貼圖照用。
import * as THREE from 'three';
import { planarUV } from './look.js';

/** 帽冠輪廓：t ∈ [0,1]（0 = 帽口、1 = 帽頂） */
const CROWNS = {
  // 軟帽（貝雷）：帽口貼頭、腰位最闊、頂收細，而且要「塌」一邊
  beret: [
    { t: 0.0, a: 1.0, b: 1.0, n: 2.3 },
    { t: 0.18, a: 1.055, b: 1.06, n: 2.2 },
    { t: 0.42, a: 1.075, b: 1.09, n: 2.15 }, // 最闊
    { t: 0.68, a: 1.04, b: 1.05, n: 2.2 },
    { t: 0.88, a: 0.92, b: 0.92, n: 2.35 },
    { t: 1.0, a: 0.62, b: 0.62, n: 2.5 }, // 頂收（但唔收成尖）
  ],
  // 漁夫帽／圓邊帽：帽冠圓拱、帽簷下垂
  bucket: [
    { t: 0.0, a: 1.0, b: 1.0, n: 2.2 },
    { t: 0.35, a: 1.02, b: 1.02, n: 2.15 },
    { t: 0.7, a: 1.0, b: 1.0, n: 2.2 },
    { t: 0.9, a: 0.9, b: 0.9, n: 2.3 },
    { t: 1.0, a: 0.62, b: 0.62, n: 2.4 },
  ],
  // 貝雷帽（v35）：矮而闊 —— 參考圖係「闊 ≈ 高 × 2.5」。
  // 之前 cap profile 由 t=0.3 就開始收，令帽冠變成一個高桶（高 10.75 vs 闊 24.6）。
  // 改法：中段（t 0.15–0.55）保持最闊，之後急速收頂 → 扁圓盤形。
  cap: [
    { t: 0.0, a: 0.94, b: 0.94, n: 2.5 },
    { t: 0.15, a: 1.0, b: 1.0, n: 2.35 },
    { t: 0.4, a: 1.02, b: 1.02, n: 2.3 }, // 最闊
    { t: 0.62, a: 0.96, b: 0.96, n: 2.35 },
    { t: 0.82, a: 0.82, b: 0.82, n: 2.4 },
    { t: 1.0, a: 0.55, b: 0.55, n: 2.45 },
  ],
  // 硬帽（金邊）：帽筒直上、頂平
  hard: [
    { t: 0.0, a: 1.0, b: 1.0, n: 2.5 },
    { t: 0.55, a: 1.01, b: 1.01, n: 2.45 },
    { t: 0.88, a: 1.0, b: 1.0, n: 2.5 },
    { t: 1.0, a: 0.94, b: 0.94, n: 2.6 },
  ],
  // 海童軍白頂帽：帽帶直、白頂平而闊
  sea: [
    { t: 0.0, a: 1.0, b: 1.0, n: 2.4 },
    { t: 0.6, a: 1.02, b: 1.02, n: 2.4 },
    { t: 0.95, a: 1.04, b: 1.04, n: 2.45 },
    { t: 1.0, a: 1.0, b: 1.0, n: 2.5 },
  ],
};

/**
 * 帽冠剖面插值 —— 用 **Catmull-Rom** 平滑，唔用線性。
 *
 * 原因（v36，用戶：「你現在的帽不夠順滑，明顯是帽分成兩層」）：
 * 線性插值會令剖面喺每個控制點轉折（斜率突變），
 * 加上 rings 只有 12 圈，轉折位就變成肉眼可見嘅摺邊，
 * 望落似「帽分兩層」。
 * Catmull-Rom 係 C1 連續（斜率都連續），曲面就順滑。
 */
function profileAt(kind, t) {
  const P = CROWNS[kind] ?? CROWNS.cap;
  const tt = Math.min(1, Math.max(0, t));
  let i = 1;
  while (i < P.length - 1 && tt > P[i].t) i++;
  const p0 = P[Math.max(0, i - 2)];
  const p1 = P[i - 1];
  const p2 = P[i];
  const p3 = P[Math.min(P.length - 1, i + 1)];
  const span = p2.t - p1.t || 1;
  const f = (tt - p1.t) / span;
  const cr = (a, b, c, d) => {
    // Catmull-Rom（張力 0.5）
    const t2 = f * f;
    const t3 = t2 * f;
    return 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  };
  return {
    a: cr(p0.a, p1.a, p2.a, p3.a),
    b: cr(p0.b, p1.b, p2.b, p3.b),
    n: cr(p0.n, p1.n, p2.n, p3.n),
  };
}

const cache = new Map();

/**
 * 帽冠幾何（同 smoothBox 一樣：6 個 material group、planarUV）。
 * @param {[number,number,number]} size 外框 w×h×d（cm）
 * @param {string} kind beret|bucket|cap|hard|sea
 * @param {{segs?:number, rings?:number, squish?:number}} opts
 *   squish = 側向塌陷（0–1），軟帽用；只壓向一側（+x），令帽唔對稱
 */
export function crownGeometry([w, h, d], kind = 'cap', { segs = 40, rings = 28, squish = 0 } = {}) {
  const key = `${w}|${h}|${d}|${kind}|${segs}|${rings}|${squish}`;
  const hit = cache.get(key);
  if (hit) return hit;

  /*
   * 帽冠 = **單一條連續曲線掃掠**（v39 重寫）
   *
   * 用戶三次回報：
   *   「帽中間還是不平」→「明顯是帽分成兩層」→
   *   「大帽最高點有 1 個十字，同時帽頂也是分成了兩層圓環」
   *
   * 根因：之前分兩段生成（側面 profile + 獨立穹頂），
   * 接縫位半徑同法線都會突變（實測法線 dot 0.80–0.96），
   * 就係見到嘅「兩層圓環」同「十字」。
   *
   * 而家：一條 R(u)、Y(u) 曲線（u: 0 = 帽口, 1 = 頂點），
   *   R(u) = 側面 profile(a) × 頂部收圓(cos)
   *   Y(u) = 由 −h/2 線性升到 +h/2，但頂部用 sin 加速
   * 全程 C1 連續，冇分段、冇接縫。
   */
  const N = segs;
  const ROWS = rings;
  // 頂部收圓開始位置（u 超過呢個值就開始用 cos 收）
  const DOME_START = 0.62; // 更早開始收頂 → 收窄更緩，法線更連續

  const profAt = (u) => {
    // 側面 profile 用 Catmull-Rom（C1 連續）
    if (u <= DOME_START) return profileAt(kind, u) ?? { a: 1, b: 1, n: 2.3 };
    /*
     * 頂部收圓（v40）
     *
     * 之前用 cos，u=1 時 cos(π/2) = 0，最後一圈半徑 = 0，
     * 但倒數第二圈（u = 1 − 1/rings）仍然有半徑 2.11 →
     * 同頂點圈之間形成 38 個「退化三角」（兩個頂點重疊），
     * 就係用戶見到嘅「最高點有 1 個十字」。
     *
     * 修法：用 (1−f²) 而唔用 cos —— 曲面喺 f=1 時斜率仍然係負（唔會變 0），
     * 令 R 平滑穿過 0，冇平台、冇重疊圈。
     * 同時 rings 加多幾圈，令頂部夠密。
     */
    const p0 = profileAt(kind, DOME_START);
    const f = (u - DOME_START) / (1 - DOME_START);
    const k = 1 - f * f; // 1 → 0，斜率連續（唔會喺尾段變平）
    return { a: p0.a * k, b: p0.b * k, n: p0.n };
  };

  const pos = [];
  for (let j = 0; j <= ROWS; j++) {
    const u = j / ROWS;
    // Y：下部線性、頂部用 sin 加速（令頂點附近唔會太扁）
    let y;
    if (u <= DOME_START) y = -h / 2 + h * u * 1.02;
    else {
      const f = (u - DOME_START) / (1 - DOME_START);
      const yAtStart = -h / 2 + h * DOME_START * 1.02;
      y = yAtStart + (h / 2 - yAtStart) * Math.sin((f * Math.PI) / 2);
    }
    const { a: ka, b: kb, n } = profAt(u);
    const A = (w / 2) * ka;
    const Bz = (d / 2) * kb;
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      // 超橢圓截面（|cos|^(2/n)）
      let x = Math.sign(ca) * A * Math.pow(Math.abs(ca), 2 / n);
      const z = Math.sign(sa) * Bz * Math.pow(Math.abs(sa), 2 / n);
      if (squish) {
        /*
         * 側塌：越高越塌，向 +x 一邊倒。
         * 頂部（A → 0）時，偏移量唔可以跟 A 縮到 0，
         * 否則帽頂會變返正中央（測試會 fail、望落亦唔似軟帽）。
         * 所以偏移用「帽冠最大半寬」做基準，唔用當前半寬 A。
         */
        const kk = squish * Math.pow(u, 0.7);
        x = x * (1 - 0.16 * kk) + kk * (w / 2) * 0.34;
      }
      pos.push(x, y, z);
    }
  }

  const idx = [];
  /*
   * 最後一圈（j = ROWS）半徑 = 0，40 個頂點全部重疊喺同一點。
   * 如果照樣連四邊形，會產生 40 個「退化三角」（兩點重疊）——
   * 就係用戶見到嘅「最高點有 1 個十字」。
   * 所以最後一圈只用一個頂點（頂點扇形），唔用 40 個重疊點。
   */
  for (let j = 0; j < ROWS - 1; j++) {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      const a = j * N + i;
      const a2 = j * N + i2;
      const b = (j + 1) * N + i;
      const b2 = (j + 1) * N + i2;
      idx.push(a, b, a2, a2, b, b2);
    }
  }
  /*
   * 倒數第二圈 → 頂點扇形（v42）
   *
   * 頂點唔可以放喺 (0, h/2, 0)。原因：側塌（squish）會把**所有** x 推去
   * +x 一邊，但呢個寫死嘅 (0, ·, 0) 冇跟住推 →
   *   · 貝雷帽（squish 0.55）真帽頂喺 x = +7.48，但「頂點」留喺 x = 0
   *   · 個頂就變成一個斜錐，錐尖插喺帽身中間，唔喺帽頂
   * 實測：帽頂最高點 4.750 喺 x=0，但頂部一圈其實延伸到 x=8.83
   *   → 帽頂被削平，帽頂鈕（同帽章）睇落都好似浮喺半空
   *
   * 修法：頂點跟最後一圈嘅重心。
   */
  const lastRow = (ROWS - 1) * N;
  const apex = pos.length / 3;
  {
    let cx = 0, cz = 0;
    for (let i = 0; i < N; i++) {
      cx += pos[(lastRow + i) * 3];
      cz += pos[(lastRow + i) * 3 + 2];
    }
    pos.push(cx / N, h / 2, cz / N);
  }
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(lastRow + i, apex, lastRow + i2);
  }
  const botC = pos.length / 3;
  pos.push(0, -h / 2, 0);
  for (let i = 0; i < N; i++) idx.push(botC, i, (i + 1) % N);

  // 繞向統一修正：全部向外（帽冠係星形體，中心喺內部）
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t];
    const i1 = idx[t + 1];
    const i2 = idx[t + 2];
    const ax = pos[i1 * 3] - pos[i0 * 3];
    const ay = pos[i1 * 3 + 1] - pos[i0 * 3 + 1];
    const az = pos[i1 * 3 + 2] - pos[i0 * 3 + 2];
    const bx = pos[i2 * 3] - pos[i0 * 3];
    const by = pos[i2 * 3 + 1] - pos[i0 * 3 + 1];
    const bz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const cx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) / 3;
    const cy = (pos[i0 * 3 + 1] + pos[i1 * 3 + 1] + pos[i2 * 3 + 1]) / 3;
    const cz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) / 3;
    if (nx * cx + ny * cy + nz * cz < 0) {
      idx[t + 1] = i2;
      idx[t + 2] = i1;
    }
  }


  const g = build(pos, idx, w, h, d);
  cache.set(key, g);
  return g;
}

/**
 * 帽冠「頂蓋」表面高度：喺 (x, z) 呢個位置，帽冠表面最高 y 係幾多。
 *
 * 點解要呢個函數（v42，用戶：「頭頂上那一個立方體」）：
 *   帽頂鈕同帽章一樣，唔可以用「中心 + 半高」估算位置 ——
 *   帽冠係曲面，帽頂鈕擺喺 x=1.5 時，帽冠喺嗰度嘅高度同最高點差 0，
 *   但一旦側塌（squish）令帽頂移去 x=2.11，鈕就會偏離帽頂。
 *   唯一可靠做法 = 查帽冠**實際頂點**。
 *
 * 回傳：{ maxY, x, z } —— maxY = 該範圍內最高 y；x/z = 最高點位置。
 * 冇任何頂點喺範圍內就回傳 null。
 */
export function crownTopAt(geo, x = 0, z = 0, radius = 2.2) {
  const P = geo.attributes.position;
  let maxY = -Infinity;
  let bx = 0;
  let bz = 0;
  const r2 = radius * radius;
  for (let i = 0; i < P.count; i++) {
    const dx = P.getX(i) - x;
    const dz = P.getZ(i) - z;
    if (dx * dx + dz * dz > r2) continue;
    const y = P.getY(i);
    if (y > maxY) {
      maxY = y;
      bx = P.getX(i);
      bz = P.getZ(i);
    }
  }
  return Number.isFinite(maxY) ? { maxY, x: bx, z: bz } : null;
}

/**
 * 帽冠「正面」深度：喺 (x, y) 呢個位置，帽冠表面最出嘅 z 係幾多（本地座標）。
 *
 * 用途：帽章貼帽面。唔可以用 crown[j]/2（帽冠**最大**半深）——
 * 帽冠係超橢圓截面，喺帽章嘅高度同左右位置，實際深度細過最大值，
 * 用最大值就會令帽章浮喺帽面前面（實測浮 0.34 cm）。
 *
 * yFrom / yTo = 帽章嘅高度範圍（本地 y），一齊掃，取最出嗰點，
 * 保證帽章成個高度都唔會陷入帽冠。
 */
export function crownFrontAt(geo, x, yFrom, yTo, radius = 1.6) {
  const P = geo.attributes.position;
  let best = -Infinity;
  for (let i = 0; i < P.count; i++) {
    if (Math.abs(P.getX(i) - x) > radius) continue;
    const y = P.getY(i);
    if (y < yFrom || y > yTo) continue;
    best = Math.max(best, P.getZ(i));
  }
  return Number.isFinite(best) ? best : null;
}

/** 帽簷／帽舌：一片薄板，但邊緣唔係刀切（有 0.25 cm 圓邊），斜度用 rotation 做 */
export function brimGeometry([w, h, d], { segs = 40 } = {}) {
  const key = `brim|${w}|${h}|${d}|${segs}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pos = [];
  const rings = [
    [-h / 2, 0.94],
    [-h / 2 + h * 0.18, 1.0],
    [h / 2 - h * 0.18, 1.0],
    [h / 2, 0.94],
  ];
  for (const [y, k] of rings) {
    const A = (w / 2) * k, Bz = (d / 2) * k;
    const r = Math.min(A, Bz) * 0.9;
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      // 圓角矩形（帽簷唔會係橢圓）
      const ca = Math.cos(th), sa = Math.sin(th);
      const n = 5.5;
      pos.push(Math.sign(ca) * A * Math.pow(Math.abs(ca), 2 / n), y, Math.sign(sa) * Bz * Math.pow(Math.abs(sa), 2 / n));
      void r;
    }
  }
  const N = segs;
  const idx = [];
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      idx.push(j * N + i, j * N + i2, (j + 1) * N + i, j * N + i2, (j + 1) * N + i2, (j + 1) * N + i);
    }
  }
  const botC = pos.length / 3;
  pos.push(0, -h / 2, 0);
  const topC = botC + 1;
  pos.push(0, h / 2, 0);
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(botC, i2, i);
    idx.push(topC, (rings.length - 1) * N + i, (rings.length - 1) * N + i2);
  }
  const g = build(pos, idx, w, h, d);
  cache.set(key, g);
  return g;
}

/** 同 smoothBox 一樣嘅輸出：6 個 group、planarUV、平滑法線 */
function build(pos, idx, w, h, d) {
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ig.setIndex(idx);
  ig.computeVertexNormals();
  const P = ig.attributes.position, NN = ig.attributes.normal;
  const faceOf = (t) => {
    const v = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(P, idx[t * 3 + q]));
    const nrm = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const ax = [Math.abs(nrm.x), Math.abs(nrm.y), Math.abs(nrm.z)];
    const m = Math.max(...ax);
    if (m === ax[0]) return nrm.x > 0 ? 0 : 1;
    if (m === ax[1]) return nrm.y > 0 ? 2 : 3;
    return nrm.z > 0 ? 4 : 5;
  };
  const groups = [[], [], [], [], [], []];
  for (let t = 0; t < idx.length / 3; t++) groups[faceOf(t)].push(t);
  const outP = [], outN = [], outU = [];
  const g = new THREE.BufferGeometry();
  let start = 0;
  groups.forEach((list, f) => {
    for (const t of list) {
      for (let q = 0; q < 3; q++) {
        const vi = idx[t * 3 + q];
        const x = P.getX(vi), y = P.getY(vi), z = P.getZ(vi);
        outP.push(x, y, z);
        outN.push(NN.getX(vi), NN.getY(vi), NN.getZ(vi));
        outU.push(...planarUV(f, x, y, z, w, h, d));
      }
    }
    g.addGroup(start, list.length * 3, f);
    start += list.length * 3;
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(outN, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(outU, 2));
  ig.dispose();
  return g;
}
