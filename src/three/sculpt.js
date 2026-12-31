// SCOUT3D v1.0 · © SCOUT SYSTEM
// 解剖曲面（「人物」模式，v29）：真人比例嘅橫切面 + 縱向輪廓。
//
// 設計原則（係之前失敗嘅教訓）：
//   1. **一個輪廓定義，兩個消費者** —— 幾何（sculptBox）同徽章貼合（sculptedSurface）
//      都由同一組 rings 計出嚟。咁換咗曲面，徽章錨點都唔會同幾何分家。
//   2. **外框尺寸唔變** —— 每個部件嘅 w × h × d 同 body.js 一模一樣，
//      所以 badgeLayout.js 嘅厘米座標、胸袋、肩章位一行都唔使改。
//   3. **只改「框裡面嘅形狀」** —— 斜膊、腰身、胸肌、小腿肚、頭骨形。
//
// 同 smoothBox 嘅分別：smoothBox 係「圓角方塊」（同一截面由頭伸到尾），
// sculptBox 係「沿高度換截面」——膊頭闊扁、腰窄、胸圓，呢個就係「人」同「箱」嘅分別。
import * as THREE from 'three';
import { planarUV, registerSculptSurface, partShape, profileAt, sleeveCapWeight, SLEEVE_CAP_POP, SLEEVE_WALL_T, SLEEVE_INNER_UP } from './look.js';

/**
 * 人體部件輪廓：t ∈ [0,1]（0 = 底、1 = 頂）。
 *   a = 橫向半闊比例、b = 前後半厚比例、rc = 圓角半徑比例（相對 min(w,d)/2）
 *
 * 硬約束：上身嘅「徽章帶」（t 0.42–0.95，即胸袋、旅章、區章、專長帶、名牌）
 * a = b = 1、rc = 0.42（同 smoothBox 完全一樣）—— 徽章唔可以因為換曲面而移位。
 * 有人味嘅變化全部放喺徽章帶以外：腰收窄、膊頭前後收、腰位圓角細啲。
 */
const RC_BASE = 0.42; // = TORSO_RC_K，同 look.js 一致
const PROFILES = {
  torso: [
    { t: 0.0, a: 0.95, b: 0.95, rc: 0.5 },
    { t: 0.1, a: 0.965, b: 0.975, rc: 0.46 },
    { t: 0.28, a: 0.99, b: 1.0, rc: 0.43 }, // 腰（最窄）
    { t: 0.42, a: 1.0, b: 1.0, rc: RC_BASE },
    // ↓↓ 徽章帶起點：以下同 smoothBox 一致，唔准改
    { t: 0.45, a: 1.0, b: 1.0, rc: RC_BASE },
    { t: 0.95, a: 1.0, b: 1.0, rc: RC_BASE },
    // ↑↑ 徽章帶終點
    { t: 0.97, a: 0.99, b: 0.93, rc: 0.46 }, // 斜膊（只收前後）
    { t: 1.0, a: 0.97, b: 0.87, rc: 0.5 },
  ],
  head: [
    { t: 0.0, a: 0.3, b: 0.36, rc: 0.55 },
    { t: 0.08, a: 0.55, b: 0.6, rc: 0.52 },
    { t: 0.22, a: 0.78, b: 0.82, rc: 0.5 },
    { t: 0.4, a: 0.94, b: 0.96, rc: 0.48 },
    { t: 0.58, a: 1.0, b: 1.0, rc: 0.46 },
    { t: 0.74, a: 1.0, b: 0.98, rc: 0.46 },
    { t: 0.88, a: 0.94, b: 0.92, rc: 0.48 },
    { t: 0.96, a: 0.78, b: 0.76, rc: 0.5 },
    { t: 1.0, a: 0.52, b: 0.52, rc: 0.52 },
  ],
  neck: [
    { t: 0.0, a: 1.0, b: 1.0, rc: 0.49 },
    { t: 0.5, a: 0.96, b: 0.96, rc: 0.49 },
    { t: 1.0, a: 1.0, b: 1.0, rc: 0.49 },
  ],
  limb: [
    { t: 0.0, a: 0.82, b: 0.82, rc: 0.5 },
    { t: 0.18, a: 0.95, b: 0.95, rc: 0.48 },
    { t: 0.38, a: 1.0, b: 1.0, rc: 0.47 }, // 肌腹
    { t: 0.62, a: 0.96, b: 0.96, rc: 0.47 },
    { t: 0.82, a: 0.88, b: 0.88, rc: 0.48 },
    { t: 1.0, a: 0.84, b: 0.84, rc: 0.5 },
  ],
  // 衫袖曲面（ADR-0035）：rc 以 min(w,d)/2 做分母，1.0 = 前後半圓成條圓筒；
  // a/b 由袖口 0.90 沿袖長放闊到膊頭 1.0、頂收 0.96 做袖cap，同流線 SLEEVE_PROFILE 同一方向
  sleeve: [
    { t: 0.0, a: 0.9, b: 0.9, rc: 0.92 },
    { t: 0.18, a: 0.94, b: 0.94, rc: 0.97 },
    { t: 0.5, a: 0.98, b: 0.98, rc: 1.0 },
    { t: 0.82, a: 1.0, b: 1.0, rc: 1.0 },
    { t: 1.0, a: 0.96, b: 0.96, rc: 0.95 },
  ],
  shoe: [
    { t: 0.0, a: 0.96, b: 0.98, rc: 0.42 },
    { t: 0.45, a: 1.0, b: 1.0, rc: 0.4 },
    { t: 1.0, a: 0.9, b: 0.86, rc: 0.44 },
  ],
};

/** 線性插值取 t 高度嘅截面 */
export function profilePart(part, t) {
  const P = PROFILES[part] ?? PROFILES.limb;
  const tt = Math.min(1, Math.max(0, t));
  for (let i = 1; i < P.length; i++) {
    const p0 = P[i - 1],
      p1 = P[i];
    if (tt <= p1.t) {
      const f = (tt - p0.t) / (p1.t - p0.t || 1);
      return {
        a: p0.a + (p1.a - p0.a) * f,
        b: p0.b + (p1.b - p0.b) * f,
        rc: (p0.rc ?? RC_BASE) + ((p1.rc ?? RC_BASE) - (p0.rc ?? RC_BASE)) * f,
      };
    }
  }
  return P[P.length - 1];
}

/**
 * sculptBox：同 smoothBox 同一個介面（w,h,d,{rc,...}），但沿高度換截面。
 * 回傳 BufferGeometry，6 個 material group、planarUV —— 同 smoothBox 一致，
 * 所以貼圖同材質陣列唔使改。
 * @param {(x,y,z)=>void} onVertex 選填：每個頂點出嚟時回報（量度用）
 */
export function sculptBox(w, h, d, { part = 'limb', segs = 44, rings = 24, taper = 1, tube = false, capShift = 0, capPop = SLEEVE_CAP_POP, wallT = SLEEVE_WALL_T, innerUp = SLEEVE_INNER_UP } = {}) {
  const nPart = part && PROFILES[part] ? part : 'limb';
  // 先砌每環規格（y / 半闊 / 半深 / 圓角 / 中心橫移）；空筒就喺外壁之前加筒入面（由上界落到袖口）
  const specs = [];
  const specAt = (t, inset = 0) => {
    const y = -h / 2 + h * t;
    const { a: ka, b: kb, rc } = profilePart(nPart, t);
    const k = 1 + (taper - 1) * (1 - t);
    const A = Math.max(0.01, (w / 2) * ka * k - inset),
      Bz = Math.max(0.01, (d / 2) * kb * k - inset);
    const r = Math.max(0.01, Math.min(((rc * Math.min(w, d)) / 2) * k - inset, A, Bz));
    const cx = capShift * sleeveCapWeight(1 - t, capPop); // 袖頂向內移（連膊頭，ADR-0036；t=1 頂最大）
    specs.push({ y, A, Bz, r, cx });
  };
  if (tube) {
    const NI = 3;
    for (let i = 0; i <= NI; i++) specAt((innerUp * (1 - i / NI)) / h, wallT); // 筒入面：t 由 innerUp/h 落到 0
  }
  for (let j = 0; j <= rings; j++) specAt(j / rings, 0);
  const pos = [];
  for (const s of specs) {
    // 圓角矩形周邊（同 look.js ringPoints 同一個概念：前面中間開始，向 +x 行一圈）
    const pts = ringXY(s.A, s.Bz, s.r, segs);
    for (const [x, z] of pts) pos.push(x + s.cx, s.y, z);
  }
  const N = segs;
  const R = specs.length;
  const idx = [];
  for (let j = 0; j < R - 1; j++) {
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      const p00 = j * N + i,
        p01 = j * N + i2,
        p10 = (j + 1) * N + i,
        p11 = (j + 1) * N + i2;
      idx.push(p00, p01, p10, p01, p11, p10);
    }
  }
  let botC = -1;
  if (!tube) { botC = pos.length / 3; pos.push(0, -h / 2, 0); }
  const topC = pos.length / 3;
  pos.push(capShift, h / 2, 0);
  const topRow = tube ? R - 1 : R - 2; // 封閉款沿用舊接法（倒數第二環接頂心），空筒接最頂環
  for (let i = 0; i < N; i++) {
    const i2 = (i + 1) % N;
    if (!tube) idx.push(botC, i2, i);
    idx.push(topC, topRow * N + i, topRow * N + i2);
  }
  const g = buildGeometry(pos, idx, w, h, d);
  g.userData.tube = tube;
  g.userData.innerUp = tube ? innerUp : 0;
  return g;
}

/** 圓角矩形上 n 點（由前面中間 [0, +b] 開始，向 +x 方向行一圈） */
function ringXY(a, b, r, n) {
  const fx = Math.max(1e-4, a - r),
    fz = Math.max(1e-4, b - r);
  // 用參數化：沿周邊等分（近似，夠用）
  const segs = [];
  const push = (x, z) => segs.push([x, z]);
  const line = (x0, z0, x1, z1) => {
    const m = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / ((2 * Math.PI * Math.max(a, b)) / n)));
    for (let i = 0; i < m; i++) push(x0 + ((x1 - x0) * i) / m, z0 + ((z1 - z0) * i) / m);
  };
  const arc = (cx, cz, t0) => {
    const m = Math.max(1, Math.round(((Math.PI / 2) * r) / ((2 * Math.PI * Math.max(a, b)) / n)));
    for (let i = 0; i < m; i++) {
      const th = t0 + ((Math.PI / 2) * i) / m;
      push(cx + r * Math.sin(th), cz + r * Math.cos(th));
    }
  };
  line(0, b, fx, b);
  arc(fx, fz, 0);
  line(a, fz, a, 0);
  line(a, 0, a, -fz);
  arc(fx, -fz, Math.PI / 2);
  line(fx, -b, 0, -b);
  line(0, -b, -fx, -b);
  arc(-fx, -fz, Math.PI);
  line(-a, -fz, -a, 0);
  line(-a, 0, -a, fz);
  arc(-fx, fz, (3 * Math.PI) / 2);
  line(-fx, b, 0, b);
  // 重取樣成固定 n 點（等弧長）
  const total = segs.length;
  const out = [];
  for (let i = 0; i < n; i++) out.push(segs[Math.floor((i * total) / n)]);
  return out;
}

/**
 * 同 smoothBox 一樣嘅輸出格式：6 個 material group（+x/-x/+y/-y/+z/-z）、planarUV、平滑法線。
 * 呢個係「貼圖唔使改」嘅關鍵。
 */
function buildGeometry(pos, idx, w, h, d) {
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ig.setIndex(idx);
  ig.computeVertexNormals();
  const P = ig.attributes.position,
    NN = ig.attributes.normal;
  // 每個三角按最大法線分量歸入方塊六面之一（同 smoothBox 完全一樣嘅規則）
  const faceOf = (t) => {
    const v = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(P, idx[t * 3 + q]));
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const m = Math.max(...ax);
    if (m === ax[0]) return n.x > 0 ? 0 : 1;
    if (m === ax[1]) return n.y > 0 ? 2 : 3;
    return n.z > 0 ? 4 : 5;
  };
  const groups = [[], [], [], [], [], []];
  for (let t = 0; t < idx.length / 3; t++) groups[faceOf(t)].push(t);
  const outP = [],
    outN = [],
    outU = [];
  const g = new THREE.BufferGeometry();
  let start = 0;
  groups.forEach((list, f) => {
    for (const t of list) {
      for (let q = 0; q < 3; q++) {
        const vi = idx[t * 3 + q];
        const x = P.getX(vi),
          y = P.getY(vi),
          z = P.getZ(vi);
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

/**
 * 徽章貼合嘅表面 provider —— 同 sculptBox **共用同一組 PROFILES**。
 * 呢個係成個設計嘅關鍵：幾何同徽章用同一個輪廓定義，
 * 所以換咗曲面，徽章都唔會同表面分家（唔會「飄」）。
 *
 * 做法：① 按高度取截面 (a, b, n)；② 求該點喺超橢圓嘅歸一化半徑 r；
 *      ③ 貼返表面（r = 1）再沿法線向外推，推到「同原本離表面一樣遠」。
 * 太遠（例如塊章其實喺手臂）就原樣返還。
 */
export function sculptSurface(part, [w, h, d], [cx, cy, cz]) {
  const nPart = part && PROFILES[part] ? part : 'limb';
  const hh = h / 2;
  // 上身嘅徽章帶：**完全沿用**流線模式嘅公式（連 TORSO_PROFILE 腰身收窄都一樣），
  // 咁徽章位移就係 0，唔係「接受到」。人體變化只放喺帶以外。
  const legacy = part === 'torso' ? { cx, cy, cz, w, h, d, ...partShape('torso', w, h, d) } : null;
  const BAND_LO = 0.42,
    BAND_HI = 0.97;
  const S = { cx, cy, cz, w, h, d, part: nPart };
  S.snapFn = ([x, y, z], maxT = 2.5) => {
    const Y = Math.min(hh, Math.max(-hh, y - cy));
    const t = (Y + hh) / h;
    if (legacy && t >= BAND_LO && t <= BAND_HI) return snapLegacyTorso([x, y, z], legacy, maxT);
    const { a: ka, b: kb, rc } = profilePart(nPart, t);
    const A = Math.max(1e-4, (w / 2) * ka);
    const Bz = Math.max(1e-4, (d / 2) * kb);
    const r = Math.max(0.01, Math.min((rc * Math.min(w, d)) / 2, A, Bz));
    // 袖頂向內移（capShift 由 Blocky 喺 surfaceOf 之後貼上嚟，ADR-0036）：先扣起嗰個高度嘅中心偏移
    const shX = (S.capShift || 0) * sleeveCapWeight(1 - t, S.capPop ?? SLEEVE_CAP_POP);
    const X = x - cx - shX,
      Z = z - cz;
    // 圓角矩形嘅有號距離（外面正數）
    const qx = Math.abs(X) - (A - r),
      qz = Math.abs(Z) - (Bz - r);
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
    const inside = Math.min(Math.max(qx, qz), 0);
    const sd = outside + inside - r; // signed distance（0 = 表面）
    if (Math.abs(sd) > maxT) return [x, y, z];
    if (Math.abs(sd) < 1e-9) return [x, y, z];
    // 沿法線推 sd，令點落返表面
    const sx = Math.sign(X) || 1,
      sz = Math.sign(Z) || 1;
    let nx, nz;
    if (qx > 0 && qz > 0) {
      const l = Math.hypot(qx, qz) || 1;
      nx = (sx * qx) / l;
      nz = (sz * qz) / l;
    } else if (qx > qz) {
      nx = sx;
      nz = 0;
    } else {
      nx = 0;
      nz = sz;
    }
    return [cx + shX + X - nx * sd, y, cz + Z - nz * sd];
  };
  return S;
}

/** 註冊俾 look.js 嘅 surfaceOf(part, size, centre, true) 用 */
registerSculptSurface(sculptSurface);

/**
 * 徽章帶專用：同 look.js snapToSurface 對 torso 嘅行為一致（含 TORSO_PROFILE 腰身收窄、
 * 橫切面圓角、頂底收圓）。用嚟保證「換咗曲面，徽章位移 = 0」。
 */
function snapLegacyTorso([x, y, z], S, maxT = 2.5) {
  const hh = S.h / 2;
  const Y = y - S.cy;
  let X = x - S.cx;
  let Z = z - S.cz;
  const a0 = S.w / 2,
    b0 = S.d / 2,
    r0 = Math.min(S.rc, a0, b0);
  const k = profileAt(S.profile, Math.min(1, Math.max(0, (hh - Y) / S.h)));
  if (k !== 1 && Math.max(Math.abs(X) - a0, Math.abs(Z) - b0) < maxT) {
    const ramp = (q, half) => Math.min(1, Math.max(0, (Math.abs(q) - (half - r0)) / r0));
    const wz = ramp(Z, b0),
      wx = ramp(X, a0);
    Z -= (Math.sign(Z) || 1) * b0 * (1 - k) * wz;
    X -= (Math.sign(X) || 1) * a0 * (1 - k) * wx;
  }
  const a = a0 * k,
    b = b0 * k,
    r = r0 * k;
  const sx = Math.sign(X) || 1,
    sz = Math.sign(Z) || 1;
  const qx = Math.abs(X) - (a - r),
    qz = Math.abs(Z) - (b - r);
  const th = Math.max(Math.abs(X) - a, Math.abs(Z) - b);
  if (qx > 0 && qz > 0 && th > -r && th < maxT) {
    const l = Math.hypot(qx, qz);
    const t2 = Math.max(0, th);
    X = sx * (a - r + (qx / l) * (r + t2));
    Z = sz * (b - r + (qz / l) * (r + t2));
  }
  return [X + S.cx, Y + S.cy, Z + S.cz];
}

/**
 * 頭骨喺某個高度嘅半闊／半厚（帽貼合用）。
 * 帽唔可以窄過頭骨，否則會「浮」喺半空；亦唔可以闊太多，否則似戴個箱。
 * @param {number} w 頭嘅闊度（cm，body.js 嘅 head.w）
 * @param {number} d 頭嘅厚度（cm）
 * @param {number} t 高度比例 0（下巴）– 1（頭頂）
 */
export function skullAt(w, d, t) {
  const p = profilePart('head', t);
  return { a: (w / 2) * p.a, b: (d / 2) * p.b };
}
