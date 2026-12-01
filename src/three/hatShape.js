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
  // 鴨舌帽：前高後低、帽冠貼頭
  cap: [
    { t: 0.0, a: 1.0, b: 1.0, n: 2.3 },
    { t: 0.3, a: 1.03, b: 1.02, n: 2.25 },
    { t: 0.62, a: 1.01, b: 0.99, n: 2.25 },
    { t: 0.86, a: 0.9, b: 0.86, n: 2.3 },
    { t: 1.0, a: 0.6, b: 0.56, n: 2.4 },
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

const lerp = (p0, p1, f) => ({
  a: p0.a + (p1.a - p0.a) * f,
  b: p0.b + (p1.b - p0.b) * f,
  n: p0.n + (p1.n - p0.n) * f,
});

function profileAt(kind, t) {
  const P = CROWNS[kind] ?? CROWNS.cap;
  const tt = Math.min(1, Math.max(0, t));
  for (let i = 1; i < P.length; i++) {
    if (tt <= P[i].t) {
      const f = (tt - P[i - 1].t) / (P[i].t - P[i - 1].t || 1);
      return lerp(P[i - 1], P[i], f);
    }
  }
  return P[P.length - 1];
}

const cache = new Map();

/**
 * 帽冠幾何（同 smoothBox 一樣：6 個 material group、planarUV）。
 * @param {[number,number,number]} size 外框 w×h×d（cm）
 * @param {string} kind beret|bucket|cap|hard|sea
 * @param {{segs?:number, rings?:number, squish?:number}} opts
 *   squish = 側向塌陷（0–1），軟帽用；只壓向一側（+x），令帽唔對稱
 */
export function crownGeometry([w, h, d], kind = 'cap', { segs = 32, rings = 12, squish = 0 } = {}) {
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
  const N = segs;
  const idx = [];
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      idx.push(j * N + i, j * N + i2, (j + 1) * N + i, j * N + i2, (j + 1) * N + i2, (j + 1) * N + i);
    }
  }
  const botC = pos.length / 3;
  pos.push(0, -h / 2, 0);
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(botC, i2, i);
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
  let r0 = 0;
  for (let i = 0; i < N; i++) {
    const vi = lastRing + i;
    r0 = Math.max(r0, Math.hypot(pos[vi * 3], pos[vi * 3 + 2]));
  }
  const yTop = h / 2;
  const domeH = Math.min(r0 * 0.55, h * 0.25);
  const ringStart = pos.length / 3;
  // 穹頂都要跟 squish 側塌，否則帽頂會變返正中央（測試會 fail、望落亦唔似軟帽）
  const shift = (k) => (squish ? squish * Math.pow(k, 0.7) * (w / 2) * 0.34 : 0);
  for (let k = 1; k <= CAP_RINGS; k++) {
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
  const link = (ra, rb) => {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      idx.push(ra + i, rb + i, ra + i2, ra + i2, rb + i, rb + i2);
    }
  };
  link(lastRing, ringStart);
  for (let k = 1; k < CAP_RINGS; k++) link(ringStart + (k - 1) * N, ringStart + k * N);
  const topRing = ringStart + (CAP_RINGS - 1) * N;
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    idx.push(topRing + i, apex, topRing + i2);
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
