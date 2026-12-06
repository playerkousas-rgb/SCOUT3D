// SCOUT3D 徽章改革比對 — 渲染核心 v1.0 · © SCOUT SYSTEM
//
// 一副公仔，兩個規則集（舊／新）都用同一個渲染器出圖：
//   幾何   ← tools/figure_plan.mjs（同 PMM／OpenSCAD 匯出、同 app 共用 body.js 數字）
//   徽章位 ← src/three/badgeLayout.js placeAll()（同 app 完全一樣嘅 cm 引擎）
//
// 呢個檔案**唔會自己判斷徽章尺寸或位置**——所有數字都嚟自規則 JSON 同 badgeLayout，
// 所以「舊制」頁就係 app 而家嘅結果，鎖定之後新規則可以逐個對。
import * as THREE from 'three';
import { BODIES } from '../three/body.js';
import { placeAll, visible } from '../three/badgeLayout.js';
import { planFigure } from './figurePlan.js';

/* ---------------- 顏色（同 emit_openscad 一致） ---------------- */
const COLOURS = {
  base: [0.78, 0.78, 0.8],
  skin: [0.91, 0.72, 0.59],
  shirt: [0.62, 0.59, 0.44],
  shorts: [0.17, 0.31, 0.19],
  sock: [0.16, 0.34, 0.2],
  shoe: [0.1, 0.1, 0.1],
  hat: [0.11, 0.24, 0.16],
  badge: [0.86, 0.7, 0.24],
  blush: [0.95, 0.63, 0.63],
  white: [0.98, 0.98, 0.98],
  pupil: [0.1, 0.07, 0.05],
  brow: [0.23, 0.16, 0.13],
  mouth: [0.55, 0.22, 0.22],
  hair: [0.29, 0.18, 0.14],
  tights: [0.82, 0.68, 0.6],
};

/** 支部制服主色（同 app 一樣：杏色恤衫、草青褲……） */
export const SECTION_STYLE = {
  grasshopper: { shirt: [0.94, 0.48, 0.11], leg: [0.54, 0.56, 0.6] },
  cub: { shirt: [0.93, 0.79, 0.62], leg: [0.24, 0.42, 0.24] },
  scout: { shirt: [0.93, 0.79, 0.62], leg: [0.17, 0.31, 0.19] },
  venture: { shirt: [0.93, 0.79, 0.62], leg: [0.17, 0.31, 0.19] },
  rover: { shirt: [0.93, 0.79, 0.62], leg: [0.17, 0.31, 0.19] },
  leader: { shirt: [0.93, 0.79, 0.62], leg: [0.17, 0.31, 0.19] },
};

/* ---------------- 幾何：planFigure part → 三角 ---------------- */
const TAU = Math.PI * 2;

function tri(out, colour, a, b, c) {
  out.push({ tri: [a, b, c], colour });
}

/** 「比較」格差異標示色（RGB 0–1）：新增綠／取消紅／移位黃 */
const DIFF_COLOUR = {
  added: [0.30, 0.92, 0.42],
  removed: [0.95, 0.32, 0.32],
  moved: [1.0, 0.80, 0.20],
};

/** 圓柱／圓台（底面 y = p.y，高度 h，中軸 (x, z)） */
function addCyl(out, colour, x, y, z, h, d, dTop = d, segs = 24) {
  const r0 = d / 2,
    r1 = dTop / 2;
  const P = (r, yy, t) => new THREE.Vector3(x + r * Math.cos(t), yy, z + r * Math.sin(t));
  const y1 = y + h;
  for (let j = 0; j < segs; j++) {
    const t0 = (j / segs) * TAU,
      t1 = ((j + 1) / segs) * TAU;
    tri(out, colour, P(r0, y, t0), P(r1, y1, t0), P(r0, y, t1));
    tri(out, colour, P(r0, y, t1), P(r1, y1, t0), P(r1, y1, t1));
  }
  // 頂／底蓋（用扇形）
  for (let j = 0; j < segs; j++) {
    const t0 = (j / segs) * TAU,
      t1 = ((j + 1) / segs) * TAU;
    tri(out, colour, new THREE.Vector3(x, y, z), P(r0, y, t1), P(r0, y, t0));
    tri(out, colour, new THREE.Vector3(x, y1, z), P(r1, y1, t0), P(r1, y1, t1));
  }
}

/** 橢球（中心 (x,y,z)，直徑 d，三軸比例 s） */
function addEllipsoid(out, colour, x, y, z, d, sx = 1, sy = 1, sz = 1, segs = 20, rings = 12) {
  const r = d / 2;
  const P = (i, j) => {
    const th = (i / segs) * TAU;
    const ph = -Math.PI / 2 + (j / rings) * Math.PI;
    return new THREE.Vector3(x + r * sx * Math.cos(ph) * Math.cos(th), y + r * sy * Math.sin(ph), z + r * sz * Math.cos(ph) * Math.sin(th));
  };
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rings; j++) {
      const a = P(i, j),
        b = P(i + 1, j),
        c = P(i + 1, j + 1),
        e = P(i, j + 1);
      tri(out, colour, a, b, c);
      tri(out, colour, a, c, e);
    }
  }
}

/** 圓角盒（上下闊度可以唔同；對應 taperbox／robox2） */
function addTaperBox(out, colour, x, y, w0, w1, d0, d1, h, round = 0.2, taper = 1) {
  // 用「分層」近似：每層一個矩形，層與層之間連面。round 只影響最外層嘅圓角，
  // 喺呢個比例下用多層＋斜面已經夠（徽章貼平面前面，唔可以斜）。
  const N = Math.max(1, Math.min(3, Math.round(h / 18)));
  const layer = (k) => {
    const t = k / N; // 0 底 → 1 頂
    const w = (w0 + (w1 - w0) * t) * taper,
      d = d0 + (d1 - d0) * t;
    const yy = y + h * t;
    return { w: w / 2, d: d / 2, y: yy };
  };
  const quad = (A, B, C, D) => {
    tri(out, colour, A, B, C);
    tri(out, colour, A, C, D);
  };
  // 側面
  for (let k = 0; k < N; k++) {
    const L0 = layer(k),
      L1 = layer(k + 1);
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i],
        [bx, bz] = corners[(i + 1) % 4];
      quad(
        new THREE.Vector3(x + ax * L0.w, L0.y, az * L0.d),
        new THREE.Vector3(x + bx * L0.w, L0.y, bz * L0.d),
        new THREE.Vector3(x + bx * L1.w, L1.y, bz * L1.d),
        new THREE.Vector3(x + ax * L1.w, L1.y, az * L1.d),
      );
    }
  }
  // 頂／底
  const bot = layer(0),
    top = layer(N);
  quad(
    new THREE.Vector3(x - bot.w, bot.y, -bot.d),
    new THREE.Vector3(x + bot.w, bot.y, -bot.d),
    new THREE.Vector3(x + bot.w, bot.y, bot.d),
    new THREE.Vector3(x - bot.w, bot.y, bot.d),
  );
  quad(
    new THREE.Vector3(x - top.w, top.y, -top.d),
    new THREE.Vector3(x + top.w, top.y, top.d),
    new THREE.Vector3(x + top.w, top.y, -top.d),
    new THREE.Vector3(x - top.w, top.y, top.d),
  );
  // 圓角感：四角加幼柱（可選，round 細就唔加）
  const rr = Math.min(round, w0 / 3, d0 / 3);
  if (rr > 0.25) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) addCyl(out, colour, x + sx * (bot.w - rr), bot.y, sz * (bot.d - rr), h, rr * 2, rr * 2, 8);
  }
  void top;
}

/** 一塊貼面（徽章）：面向 +z 嘅薄盒（t = 厚度；加 0.02 避免同恤衫面 z-fighting） */
function addPlate(out, colour, x, y, z, w, h, kind = 'rect', t = 0.34, axis = 'z', faceOut = null) {
  if (axis === 'x') {
    // 面向 ±x（袖章）：喺 y–z 平面，向 +x 凸
    const sg = Math.sign(x) || 1;
    const y0 = y - h / 2,
      y1 = y + h / 2,
      z0 = z - w / 2,
      z1 = z + w / 2;
    const P = (X, Y, Z) => new THREE.Vector3(X, Y, Z);
    tri(out, colour, P(x + sg * t, y0, z0), P(x + sg * t, y0, z1), P(x + sg * t, y1, z1));
    tri(out, colour, P(x + sg * t, y0, z0), P(x + sg * t, y1, z1), P(x + sg * t, y1, z0));
    // 面向 ±x：u 軸 = −z（徽章 u 0 喺近鏡頭側），所以底左 → 底右 = z0 → z1
    // 但要跟 sg：右袖（sg=−1）望 −x，z 方向左右相反
    if (faceOut) {
      const zL = sg > 0 ? z1 : z0;
      const zR = sg > 0 ? z0 : z1;
      faceOut.push({ p: [P(x + sg * t, y0, zL), P(x + sg * t, y0, zR), P(x + sg * t, y1, zR), P(x + sg * t, y1, zL)], kind: 'rect' });
    }
    const side = (p) => {
      tri(out, colour, p[0], p[1], p[2]);
      tri(out, colour, p[0], p[2], p[3]);
    };
    side([P(x, y0, z0), P(x + sg * t, y0, z0), P(x + sg * t, y1, z0), P(x, y1, z0)]);
    side([P(x, y0, z1), P(x + sg * t, y0, z1), P(x + sg * t, y1, z1), P(x, y1, z1)]);
    side([P(x, y0, z0), P(x, y0, z1), P(x + sg * t, y0, z1), P(x + sg * t, y0, z0)]);
    side([P(x, y1, z0), P(x, y1, z1), P(x + sg * t, y1, z1), P(x + sg * t, y1, z0)]);
    return;
  }
  if (kind === 'circle') {
    // 圓形用外接正方形做貼圖框（多邊形之外唔會著色，因為 alpha 測試）
    if (faceOut) {
      const rr = Math.min(w, h) / 2;
      const P = (X, Y) => new THREE.Vector3(X, Y, z + t);
      faceOut.push({
        p: [P(x - rr, y - rr), P(x + rr, y - rr), P(x + rr, y + rr), P(x - rr, y + rr)],
        kind: 'circle',
        c: [x, y, rr],
      });
    }
    const r = Math.min(w, h) / 2;
    const segs = 24;
    for (let j = 0; j < segs; j++) {
      const a0 = (j / segs) * TAU,
        a1 = ((j + 1) / segs) * TAU;
      const p0 = new THREE.Vector3(x + r * Math.cos(a0), y + r * Math.sin(a0), z);
      const p1 = new THREE.Vector3(x + r * Math.cos(a1), y + r * Math.sin(a1), z);
      tri(out, colour, new THREE.Vector3(x, y, z + t), p0.clone().setZ(z + t), p1.clone().setZ(z + t));
      tri(out, colour, new THREE.Vector3(x, y, z), p1, p0);
    }
    return;
  }
  const x0 = x - w / 2,
    x1 = x + w / 2,
    y0 = y - h / 2,
    y1 = y + h / 2;
  const A = (X, Y, Z) => new THREE.Vector3(X, Y, Z);
  // 前面
  tri(out, colour, A(x0, y0, z + t), A(x1, y0, z + t), A(x1, y1, z + t));
  tri(out, colour, A(x0, y0, z + t), A(x1, y1, z + t), A(x0, y1, z + t));
  if (faceOut) faceOut.push({ p: [A(x0, y0, z + t), A(x1, y0, z + t), A(x1, y1, z + t), A(x0, y1, z + t)], kind: 'rect' });
  // 四邊
  const side = (p) => {
    tri(out, colour, p[0], p[1], p[2]);
    tri(out, colour, p[0], p[2], p[3]);
  };
  side([A(x0, y0, z), A(x1, y0, z), A(x1, y0, z + t), A(x0, y0, z + t)]);
  side([A(x0, y1, z), A(x1, y1, z), A(x1, y1, z + t), A(x0, y1, z + t)]);
  side([A(x0, y0, z), A(x0, y1, z), A(x0, y1, z + t), A(x0, y0, z + t)]);
  side([A(x1, y0, z), A(x1, y1, z), A(x1, y1, z + t), A(x1, y1, z + t)]);
}

/**
 * 由 planFigure 部件清單出三角。
 * @param {object} plan planFigure() 結果
 * @param {object} opt { section, sleeveBadges }
 */
export function buildFigure(plan, { section = 'scout', sleeveBadges = [] } = {}) {
  const out = [];
  const faces = [];
  out.faces = faces;
  const st = SECTION_STYLE[section] ?? SECTION_STYLE.scout;
  const C = (k) => {
    if (k === 'shirt') return st.shirt;
    if (k === 'shorts') return st.leg;
    return COLOURS[k] ?? [0.7, 0.2, 0.7];
  };

  for (const p of plan.parts) {
    const col = C(p.colour);
    switch (p.kind) {
      case 'base':
        addCyl(out, C('base'), 0, p.y, 0, p.h, p.r * 2, p.r * 2, 40);
        break;
      case 'shoe':
        addTaperBox(out, col, p.x, p.y, p.w, p.w, p.d, p.d, p.h, 1.2, 1);
        break;
      case 'cyl': {
        // 小腿：planFigure 只出 skin/sock 圓柱；長褲公仔唔應該見到一大截 skin
        addCyl(out, col, p.x, p.y, 0, p.h, p.d, p.dTop ?? p.d, 22);
        break;
      }
      case 'taperbox':
        // d0/d1 係「闊度比例」會令前面凹落去；用返實數（planFigure 已經計好 cm）
        addTaperBox(out, col, p.x, p.y, p.w0, p.w1, Math.max(p.d0, p.d1), Math.max(p.d0, p.d1), p.h, p.round ?? 0.2, 1);
        break;
      case 'egg':
        addEllipsoid(out, col, p.x, p.y, p.z ?? 0, p.d, 1, p.sy ?? 1, p.sz ?? 1);
        break;
      case 'ellip':
        addEllipsoid(out, col, p.x, p.y, p.z ?? 0, p.d, p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
        break;
      case 'hairCap':
        addEllipsoid(out, C('hair'), p.x, p.y, p.z ?? 0, p.d, 1, p.sy ?? 1, p.sz ?? 1);
        break;
      case 'tuft':
        addEllipsoid(out, C('hair'), p.x, p.y, p.z ?? 0, p.d, 1, p.sy ?? 1, p.sz ?? 1, 12, 8);
        break;
      case 'logoEye':
        addEllipsoid(out, C('pupil'), p.x, p.y, p.z ?? 0, p.d, 1, 1.12, 0.62, 16, 10);
        break;
      case 'brow':
        addTaperBox(out, C('brow'), p.x, p.y - p.hh / 2, p.w, p.w, p.d, p.d, p.hh, 0.2, 1);
        break;
      case 'nose':
        addEllipsoid(out, C('skin'), 0, p.y, p.z ?? 0, p.scale * 2.0, 1, 0.8, 1);
        break;
      case 'hat': {
        // 帽邊 + 帽冠（同 emit_openscad 一樣）
        addCyl(out, C('hat'), 0, p.y + 1.0, p.z ?? 0, 2.0, p.bandD, p.bandD, 32);
        addCyl(out, C('hat'), 0, p.y + 1.9, p.z ?? 0, p.crownH, p.crownD1, p.crownD2, 32);
        break;
      }
      case 'necker': {
        // 旅巾：一圈（用圓環盒近似）
        addCyl(out, C('hat'), 0, p.y, 0, p.h, p.d, p.d, 32);
        break;
      }
      case 'neckerTail': {
        // 巾尾：三角薄片，向前傾
        const y0 = p.y,
          z0 = p.z;
        const A = (x, y, z) => new THREE.Vector3(x, y, z);
        const tip = A(0, y0 - p.h, z0 + 1.2);
        const l = A(-p.w, y0, z0),
          r = A(p.w, y0, z0);
        const lt = l.clone().setZ(z0 - 1.6),
          rt = r.clone().setZ(z0 - 1.6),
          tt = tip.clone().setZ(z0 - 0.4);
        tri(out, col, l, r, tip);
        tri(out, col, lt, rt, tt);
        tri(out, col, l, tip, tt);
        tri(out, col, l, tt, lt);
        tri(out, col, tip, r, rt);
        tri(out, col, tip, rt, tt);
        break;
      }
      case 'badgeRect':
      case 'badgeCircle': {
        // planFigure 嘅徽章 y 係**中心**（其他部件 y 係底部）
        const shape = p.kind === 'badgeCircle' ? 'circle' : 'rect';
        const zb = p.z ?? 0;
        // 底層：深色邊（大 6%），令徽章喺米色恤衫上面有輪廓
        addPlate(out, [0.32, 0.25, 0.1], p.x, p.y, zb, p.w * 1.06, p.h * 1.06, shape, 0.2);
        // 面層：徽章色／官方圖案
        const nTorso = out.length;
        addPlate(out, C('badge'), p.x, p.y, zb + 0.2, p.w, p.h, shape, 0.22, 'z', faces);
        if (p.key) for (let i = nTorso; i < out.length; i++) out[i].badgeKey = p.key;
        if (faces.length) {
          faces[faces.length - 1].art = p.art ?? null;
          faces[faces.length - 1].badgeKey = p.key ?? null;
        }
        break;
      }
      default:
        break;
    }
  }

  // 袖章：貼袖外側面（x = ±(袖中心 + 袖半徑)），沿 z 排
  const dims2 = plan.dims;
  const ARM_X = dims2.ARM_X;
  // planFigure 出嘅袖係 cyl，直徑 d = B.sleeve.w * 1.2 → 半徑 = 直徑 / 2
  const sleeveCyl = plan.parts.find((q) => q.colour === 'shirt' && q.kind === 'cyl');
  const SR = (sleeveCyl?.d ?? (dims2.B?.sleeve?.w ?? 10) * 1.2) / 2;
  for (const b of sleeveBadges) {
    if (b.mount !== 'l' && b.mount !== 'r') continue;
    const side = b.mount === 'l' ? 1 : -1;
    const y = dims2.top - b.v;
    const xs = side * (ARM_X + SR);
    addPlate(out, [0.32, 0.25, 0.1], xs, y, b.u, b.w * 1.06, b.h * 1.06, 'rect', 0.2, 'x');
    const nSleeve = out.length;
    addPlate(out, C('badge'), side * (ARM_X + SR + 0.2), y, b.u, b.w, b.h, 'rect', 0.22, 'x', faces);
    if (b.id) for (let i = nSleeve; i < out.length; i++) out[i].badgeKey = b.id;
    if (faces.length) {
      faces[faces.length - 1].art = b.art ?? null;
      faces[faces.length - 1].badgeKey = b.id ?? null;
    }
  }
  return out;
}

/* ---------------- 光柵化 ---------------- */
/**
 * 出圖：正交投影，回傳 RGBA Uint8ClampedArray。
 * @param {Array} tris buildFigure 結果
 * @param {number} W 闊（px）
 * @param {number} H 高（px）
 * @param {object} opt { yaw, height, target, zoom }
 */
export function renderFigure(tris, W, H, { yaw = 0, height = 155, target = null, zoom = 1, atlas = null, tints = null } = {}) {
  const img = new Uint8ClampedArray(W * H * 4);
  img.fill(0);
  const depth = new Float32Array(W * H).fill(-Infinity); // 越大越近
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const tgt = target ?? height * 0.53;
  const viewH = (height * 1.12) / zoom; // 畫面高度對應幾多 cm
  const scale = H / viewH; // px per cm

  // 光源（同 emit 一致嘅方向感）
  const L = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();

  // 相機喺 +z 望落 −z：世界 z 越大 = 越近鏡頭
  const proj = (v) => {
    const x = v.x * cy + v.z * sy;
    const z = -v.x * sy + v.z * cy;
    return [W / 2 + x * scale, H / 2 - (v.y - tgt) * scale, z];
  };

  for (const { tri: t, colour, badgeKey } of tris) {
    const n = new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0]));
    if (n.lengthSq() === 0) continue;
    n.normalize();
    // 確定面向鏡頭
    const m = new THREE.Matrix4().makeRotationY(-yaw);
    const nn = n.clone().applyMatrix4(m);
    if (nn.z < 0) nn.negate();
    if (nn.z < 0.02) continue; // 背面略過（省時）
    const lum = 0.35 + 0.65 * Math.max(0, nn.dot(L));
    const spec = Math.pow(Math.max(0, nn.dot(new THREE.Vector3(-0.3, 0.5, 0.8).normalize())), 22) * 0.22;
    // 「比較」格：按章嘅差異狀態上色（新增綠／取消紅／移位黃），其餘照正常色。
    // 章喺成身比例上好細（≈4cm／155cm），所以差異色要**唔打光**（直接高飽和）先睇得清。
    let col;
    if (tints?.size && badgeKey && tints.has(badgeKey)) {
      const c = DIFF_COLOUR[tints.get(badgeKey)];
      if (c) {
        col = [c[0], c[1], c[2]]; // 唔乘 lum：章會變暗，差異就睇唔出
      }
    }
    if (!col) col = [Math.min(1, colour[0] * lum + spec), Math.min(1, colour[1] * lum + spec), Math.min(1, colour[2] * lum + spec)];
    const p = t.map(proj);
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    if (minX > maxX || minY > maxY) continue;
    const edge = (a, b, px, py) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    const area = edge(p[0], p[1], p[2][0], p[2][1]);
    if (Math.abs(area) < 1e-9) continue;
    const sign = area > 0 ? 1 : -1;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const e0 = edge(p[1], p[2], px, py) * sign;
        const e1 = edge(p[2], p[0], px, py) * sign;
        const e2 = edge(p[0], p[1], px, py) * sign;
        if (e0 < 0 || e1 < 0 || e2 < 0) continue;
        const sum = e0 + e1 + e2;
        const z = (e0 * p[0][2] + e1 * p[1][2] + e2 * p[2][2]) / sum;
        const i = y * W + x;
        if (z > depth[i]) {
          depth[i] = z;
          img[i * 4] = col[0] * 255;
          img[i * 4 + 1] = col[1] * 255;
          img[i * 4 + 2] = col[2] * 255;
          img[i * 4 + 3] = 255;
        }
      }
    }
  }

  /* ---------- 貼圖 pass：徽章面用官方圖案 ---------- */
  if (atlas && Array.isArray(tris.faces)) {
    for (const f of tris.faces) {
      const tex = f.art ? atlas(f.art) : null;
      if (!tex) continue;
      const p = f.p.map(proj);
      // 只用前面四角做仿射映射（正交投影下平面四邊形必然係平行四邊形）
      let [p00, p10, p11] = [p[0], p[1], p[2]]; // 底左、底右、頂右
      let ux = p10[0] - p00[0],
        uy = p10[1] - p00[1];
      let vx = p11[0] - p10[0],
        vy = p11[1] - p10[1];
      let det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-6) continue;
      // 四角次序投影後可能左右翻轉（尤其袖章面向 ±x）。
      // 統一成 det > 0：交換底邊兩端，頂邊用 p[3]（唔可以留 p[2]），
      // 再將 s 鏡像（s → 1−s），否則圖案會左右反。
      let mirror = false;
      if (det < 0) {
        mirror = true;
        p00 = p[1];
        p10 = p[0];
        p11 = p[3];
        ux = p10[0] - p00[0];
        uy = p10[1] - p00[1];
        vx = p11[0] - p10[0];
        vy = p11[1] - p10[1];
        det = ux * vy - uy * vx;
        if (Math.abs(det) < 1e-6) continue;
      }
      const minX = Math.max(0, Math.floor(Math.min(...p.map((q) => q[0]))));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(...p.map((q) => q[0]))));
      const minY = Math.max(0, Math.floor(Math.min(...p.map((q) => q[1]))));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(...p.map((q) => q[1]))));
      const zc = (f.p[0].z + f.p[1].z + f.p[2].z + f.p[3].z) / 4;
      let inCircle = null;
      if (f.kind === 'circle') {
        // 圓形面：用投影後四角嘅中心 + 橢圓半徑（yaw 旋轉下圓會變橢圓）
        const cxp = (minX + maxX) / 2;
        const cyp = (minY + maxY) / 2;
        const rx = Math.max((maxX - minX) / 2, 1e-6);
        const ry = Math.max((maxY - minY) / 2, 1e-6);
        inCircle = (x, y) => ((x - cxp) / rx) ** 2 + ((y - cyp) / ry) ** 2 <= 1;
      }
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (inCircle && !inCircle(x + 0.5, y + 0.5)) continue;
          const dx = x + 0.5 - p00[0],
            dy = y + 0.5 - p00[1];
          const s = (dx * vy - dy * vx) / det;
          const t = (ux * dy - uy * dx) / det;
          if (s < 0 || s > 1 || t < 0 || t > 1) continue;
          const i = y * W + x;
          if (depth[i] === -Infinity) continue;
          // 前面有嘢擋住（離面超過 0.6 cm）→ 唔貼，否則徽章會蓋過恤衫／手臂
          if (depth[i] > zc + 0.6) continue;
          const us = mirror ? 1 - s : s;
          const sx = Math.min(tex.w - 1, Math.max(0, Math.round(us * (tex.w - 1))));
          const sy = Math.min(tex.h - 1, Math.max(0, Math.round((1 - t) * (tex.h - 1))));
          const o = (sy * tex.w + sx) * 4;
          const a = tex.d[o + 3] / 255;
          if (a < 0.06) continue; // 透明底（像素圖章圓外）
          // 光源：同面法線，略暗少少，保留原色
          const k = 0.82;
          img[i * 4] = tex.d[o] * k + img[i * 4] * (1 - k);
          img[i * 4 + 1] = tex.d[o + 1] * k + img[i * 4 + 1] * (1 - k);
          img[i * 4 + 2] = tex.d[o + 2] * k + img[i * 4 + 2] * (1 - k);
        }
      }
    }
  }
  return img;
}

/** 一次過砌好一個「舊制」公仔（俾比對頁重用） */
/**
 * @param {object} o
 * @param {object} [o.picks] 成員「已考獲／揀咗」嘅章（同主 app 一樣嘅 picks 物件）。
 *   唔傳 = 全開（顯示所有可能位置，包括三選一全部選項）——只用嚟睇排法，唔當成一個真成員。
 * @param {boolean} [o.invested=true] 已宣誓
 */
export function figureFor({
  rules,
  section,
  gender = 'boy',
  uniform = null,
  occasion = 'formal',
  style = 'cute',
  picks = null,
  invested = true,
}) {
  const B = BODIES[section]?.[gender];
  if (!B) throw new Error(`唔認識 ${section}/${gender}`);
  let badges = placeAll(rules, gender, { uniform, occasion });
  if (picks) {
    // 只有成員真係有嘅章先戴；三選一／多選一按 picks 揀邊個
    const state = {};
    for (const b of rules.badges) {
      const pid = b.id;
      if (!pid) continue;
      if (b.choices?.length) {
        const want = picks[pid];
        const hit = b.choices.find((c) => c.id === want);
        if (hit) state[pid] = hit.id;
      } else if (picks[pid]) state[pid] = 1;
    }
    for (const [k, v] of Object.entries(picks)) if (typeof v === 'number' || v === true) state[k] = state[k] ?? v;
    const sash = badges.some((p) => p.onSash);
    badges = visible(badges, state, { invested, sash });
  }
  const plan = planFigure(section, gender, { style, badges });
  const torso = badges.filter((b) => b.mount === 'torso' && b.x !== undefined);
  const sleeves = badges.filter((b) => (b.mount === 'l' || b.mount === 'r') && b.u !== undefined);
  return {
    plan,
    badges,
    tris: buildFigure(plan, { section, sleeveBadges: sleeves }),
    counts: { torso: torso.length, sleeve: sleeves.length, total: badges.length },
  };
}
