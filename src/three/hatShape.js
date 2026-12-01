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
export function crownGeometry([w, h, d], kind = 'cap', { segs = 32, rings = 18, squish = 0 } = {}) {
  const key = `${w}|${h}|${d}|${kind}|${segs}|${rings}|${squish}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const pos = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const y = -h / 2 + h * t;
    const { a: ka, b: kb, n } = profileAt(kind, t);
    const A = (w / 2) * ka;
    const Bz = (d / 2) * kb;
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const ca = Math.cos(th), sa = Math.sin(th);
      let x = Math.sign(ca) * A * Math.pow(Math.abs(ca), 2 / n);
      const z = Math.sign(sa) * Bz * Math.pow(Math.abs(sa), 2 / n);
      if (squish) {
        // 側向塌：越高越塌，向 +x 一邊倒（軟帽實際戴法）
        const k = squish * Math.pow(t, 0.7);
        x = x * (1 - 0.16 * k) + k * A * 0.34;
      }
      pos.push(x, y, z);
    }
  }
  /*
   * 繞向（winding）：**一定要向外**，否則 face culling 會剔走外面、
   * 你就會見到帽嘅內側 —— 即係「帽係透視，見到入面個頭」。
   * 用戶原話：「你帽是透視的，就像籃球包著乒乓球也好，你現在也還是能看到乒乓球」。
   *
   * 實測（修之前）：1088 個三角入面有 746 個（68.6%）係向內。
   * 三處都反轉咗：側面、底封、穹頂。
   *
   * 向外規則（右手座標、y 向上）：
   *   側面：由內向外睇要逆時針 → (a, a2, b) / (a2, b2, b)
   *   底封：法線向 −y → (centre, i, i2)
   *   穹頂：由下向上睇要逆時針 → (ra+i2, ra+i, rb+i)
   */
  const N = segs;
  const idx = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      const a = j * N + i;
      const a2 = j * N + i2;
      const b = (j + 1) * N + i;
      const b2 = (j + 1) * N + i2;
      idx.push(a, b, a2, a2, b, b2); // 側面向外
    }
  }
  const botC = pos.length / 3;
  pos.push(0, -h / 2, 0);
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(botC, i, i2); // 底封：向 −y
  }

  /*
   * 頂封：**唔可以一片平蓋**。
   *
   * 帽冠最高一圈半徑仍然有 7.09 cm（cap profile t=1 係 a=0.60）。
   * 如果直接由邊緣拉去中心點，就變成一個「大平碟」，
   * 望落係空心漏斗、帽內側透出嚟。
   * 用戶原話（v33）：「帽是高過的但你沒有填滿變成透視了」。
   *
   * 正解：由最高一圈開始，加 CAP_RINGS 層穹頂，
   * 半徑按 cos 由 r0 收到 0、高度按 sin 由 0 升到 domeH。
   */
  const CAP_RINGS = 4;
  const lastRing = rings * N; // 迴圈 0..rings（含），最高一圈 = rings
  /*
   * 接縫問題（v36，用戶：「明顯是帽分成兩層」）：
   *
   * 之前用「最高一圈嘅實際最大半徑」做起點（= 6.22），
   * 但穹頂第一層用 r0 × cos(a)（= 6.45），比 6.22 **更大**
   * → 半闊由 6.22 反彈到 6.45，斜率由 −2.28 跳去 +0.40，
   *   喺 y ≈ 4.3 形成一條明顯摺邊 = 帽分兩層。
   *
   * 修法：用 profile 喺 t=1 嘅**理論**半徑做起點（仍然係 6.22 級別），
   * 而且穹頂第一層直接由 r0 開始（唔乘 cos），之後才收。
   * 咁半闊曲線就單調遞減，冇反彈。
   */
  const prof1 = profileAt(kind, 1);
  const r0 = Math.min((w / 2) * prof1.a, (d / 2) * prof1.b);
  const yTop = h / 2;
  const domeH = Math.min(r0 * 0.55, h * 0.25);
  const ringStart = pos.length / 3;
  // 穹頂都要跟 squish 側塌，否則帽頂會變返正中央（測試會 fail、望落亦唔似軟帽）
  const shift = (k) => (squish ? squish * Math.pow(k, 0.7) * (w / 2) * 0.34 : 0);
  for (let k = 1; k <= CAP_RINGS; k++) {
    /* 由 r0 開始平滑收窄：
     * 用 quarter-circle 參數（sin 上升 / cos 下降），
     * 第一層已經開始收（唔係 k=1 用 r0），否則會出現一段 Δ=0 嘅平台，
     * 望落仍然似「兩層」。
     */
    const a = (k / (CAP_RINGS + 1)) * (Math.PI / 2);
    const rr = r0 * Math.cos(a);
    const yy = yTop + domeH * Math.sin(a);
    const sx = shift((yy + h / 2) / h); // 用實際高度比例計側塌量
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      pos.push(Math.cos(th) * rr + sx, yy, Math.sin(th) * rr);
    }
  }
  const apex = pos.length / 3;
  pos.push(shift(1), yTop + domeH, 0);
  // 穹頂：向外（由下向上睇逆時針）
  const link = (ra, rb) => {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      idx.push(ra + i2, ra + i, rb + i, ra + i2, rb + i, rb + i2);
    }
  };
  // 帽冠最高圈 → 穹頂第一層：呢段係「裙邊」，繞向同穹頂其他層相反
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(lastRing + i, lastRing + i2, ringStart + i, lastRing + i2, ringStart + i2, ringStart + i);
  }
  for (let k = 1; k < CAP_RINGS; k++) link(ringStart + (k - 1) * N, ringStart + k * N);
  const topRing = ringStart + (CAP_RINGS - 1) * N;
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(topRing + i2, topRing + i, apex); // 向外面
  }

  /*
   * 繞向統一修正（v34）—— 唔再靠逐段推理。
   *
   * 用戶：「你帽是透視的，就像籃球包著乒乓球也好，你現在還是能看到乒乓球」
   * 實測：修之前 1088 個三角有 682 個（62.7%）向內 → face culling 剔走外面，
   * 所以見到帽嘅內側。
   *
   * 逐段推導試過四次都錯（側面／底封／穹頂各有自己嘅繞向），
   * 所以改成**生成後統一修正**：
   *   帽冠係星形體（中心喺內部），所以「向外」= 法線同徑向同方向。
   *   向內就交換兩個頂點。
   */
  const cenY = 0; // 帽冠上下大致對稱，中心用 y = 0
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
    const cy = (pos[i0 * 3 + 1] + pos[i1 * 3 + 1] + pos[i2 * 3 + 1]) / 3 - cenY;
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
