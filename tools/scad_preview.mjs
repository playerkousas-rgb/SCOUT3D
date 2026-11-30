#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 用 CPU 渲染器預覽 OpenSCAD 出嚟嘅模型（沙盒冇 openscad，唔可以盲交）。
//
// 做法：唔係完整 OpenSCAD 解釋器——只認 emit_openscad.mjs 會出嘅幾何原語
// （cube / sphere / cylinder / rbox / taperbox / linear_extrude + polygon），
// 用同一組 cm 參數砌三角，再交俾 proto_body 嘅光栅化器出圖。
//
// 目的：貼去 MakerWorld 之前，用自己嘅眼睇下有冇「手腳空心」「袖同身分開」「帽浮起」呢類穿崩。
//
// 用法：node tools/scad_preview.mjs [--section scout] [--look] [--out tools/out/scad]
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { BODIES } from '../src/three/body.js';
import { placeAll, sleeveFace } from '../src/three/badgeLayout.js';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const val = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const SECTION = val('--section', 'scout');
const OUT = val('--out', 'tools/out/scad');

const B = BODIES[SECTION].boy;
const rules = JSON.parse(readFileSync(new URL(`../src/data/${SECTION}_rules_v1.0.json`, import.meta.url), 'utf8'));
const badges = placeAll(rules, 'boy');
const face = sleeveFace('boy', SECTION);

const h = B.head;
const t = B.torso;
const n = B.neck;
const top = t.y + t.h;
const C = {
  skin: [0.86, 0.68, 0.54],
  shirt: [0.62, 0.58, 0.4],
  shorts: [0.16, 0.3, 0.18],
  sock: [0.16, 0.34, 0.18],
  shoe: [0.09, 0.08, 0.07],
  hat: [0.1, 0.24, 0.16],
  band: [0.05, 0.05, 0.06],
  badge: [0.72, 0.62, 0.3],
  gold: [0.85, 0.72, 0.35],
};

const tris = [];
/** 加一組三角（可帶 4x4 變換） */
function push(geo, colour, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const tri = [0, 1, 2].map((k) => {
      const v = new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
      if (matrix) v.applyMatrix4(matrix);
      return v;
    });
    tris.push({ tri, colour });
  }
}
const M = () => new THREE.Matrix4();

/** 圓角方塊（同 rbox 一致：hull 四個圓 → 等於圓角長方體） */
function rbox(w, hh, d, r) {
  const rr = Math.max(0.05, Math.min(r, w / 2 - 0.05, d / 2 - 0.05));
  const geo = new THREE.BoxGeometry(Math.max(0.1, w - 2 * rr), hh, Math.max(0.1, d - 2 * rr), 6, 1, 6);
  // 用 box + 四角圓柱模擬（夠用於目測）
  const out = [geo];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = new THREE.CylinderGeometry(rr, rr, hh, 16, 1);
      c.translate(sx * (w / 2 - rr), 0, sz * (d / 2 - rr));
      out.push(c);
    }
  }
  for (const sx of [-1, 1]) {
    const c = new THREE.CylinderGeometry(rr, rr, hh, 12, 1);
    c.scale(1, 1, 1);
    c.translate(sx * (w / 2 - rr), 0, 0);
    // 側面連通：用 box 已覆蓋，唔加
    void c;
  }
  return out;
}
const pushRbox = (w, hh, d, r, colour, at) => {
  const m = M().makeTranslation(at[0], at[1] + hh / 2, at[2]);
  for (const g of rbox(w, hh, d, r)) push(g, colour, m);
};
/** 上下闊度唔同嘅圓角盒（對應 taperbox） */
const pushTaperRbox = (w0, w1, d0, d1, hh, colour, at) => {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const yn = p.getY(i) + 0.5; // 0 底 1 頂
    const w = w0 + (w1 - w0) * yn;
    const d = d0 + (d1 - d0) * yn;
    p.setXYZ(i, p.getX(i) * w, p.getY(i) * hh, p.getZ(i) * d);
  }
  push(g, colour, M().makeTranslation(at[0], at[1] + hh / 2, at[2]));
};
const pushCyl = (dia, hh, colour, at, segs = 28) => {
  const g = new THREE.CylinderGeometry(dia / 2, dia / 2, hh, segs, 1);
  push(g, colour, M().makeTranslation(at[0], at[1] + hh / 2, at[2]));
};
const pushCone = (d1, d2, hh, colour, at, segs = 32) => {
  const g = new THREE.CylinderGeometry(d2 / 2, d1 / 2, hh, segs, 1);
  push(g, colour, M().makeTranslation(at[0], at[1] + hh / 2, at[2]));
};
const pushSphere = (dia, colour, at, scale = [1, 1, 1]) => {
  const g = new THREE.SphereGeometry(dia / 2, 24, 16);
  const m = M()
    .makeScale(scale[0], scale[1], scale[2])
    .premultiply(M().makeTranslation(at[0], at[1], at[2]));
  push(g, colour, m);
};

/* ---- 對應 emit_openscad.mjs 嘅組合次序 ---- */
// 底座
pushCyl(Math.max(B.shoe.w * 1.5, 9) * 2, 1, [0.8, 0.8, 0.82], [0, -0.5, 0], 48);

// 鞋
for (const side of [-1, 1]) {
  pushRbox(B.shoe.w, B.shoe.h, B.shoe.d, 1.6, C.shoe, [side * (B.leg.w / 2 + B.leg.gap / 2), 0, B.shoe.z]);
}
// 腳（同 .scad 一致）
const SHORTS_Y = Math.max(B.leg.y + B.leg.d * 0.55, B.height * 0.3);
const SOCK_H = Math.max(4, B.height * 0.17);
for (const side of [-1, 1]) {
  const x = side * (B.leg.w / 2 + B.leg.gap / 2);
  pushCyl(B.leg.w * 0.82, SHORTS_Y - B.shoe.h + 2, C.skin, [x, B.shoe.h - 1, 0]);
  pushCyl(B.leg.w * 0.84, SOCK_H, C.sock, [x, B.shoe.h - 0.5, 0]);
  pushRbox(B.leg.w, B.leg.top - SHORTS_Y, B.leg.d, 1.5, C.shorts, [x, SHORTS_Y, 0]);
}
// 手（絕對 Y，同 .scad 一致）
const ARM_X = B.torso.w / 2 + B.upperArm.w / 2 + 0.3;
const SHOULDER_Y = top - 1;
const SLEEVE_BOT = SHOULDER_Y - B.sleeve.len;
const WRIST_Y = SLEEVE_BOT - B.lowerArm.h;
const HAND_CY = WRIST_Y - B.hand.w * 0.55;
const ARM_ROT = (12 * Math.PI) / 180;
for (const side of [-1, 1]) {
  // A-pose 矩陣：以膊頭為軸心。子件座標以膊頭為原點（向下 = -y）。
  const pivot = M()
    .makeTranslation(side * ARM_X, SHOULDER_Y, 0)
    .multiply(M().makeRotationZ(side * ARM_ROT));
  const put = (geo, colour, localY) => push(geo, colour, pivot.clone().multiply(M().makeTranslation(0, localY, 0)));

  const sw = B.sleeve.w * 0.88,
    sd = B.sleeve.d * 0.86;
  const sleeveH = B.sleeve.len + 1.5;
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).toNonIndexed();
  const pp = g.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const yn = pp.getY(i) + 0.5; // 0 底 1 頂
    pp.setXYZ(i, pp.getX(i) * (sw * 1.16 + (sw - sw * 1.16) * yn), pp.getY(i) * sleeveH, pp.getZ(i) * (sd * 1.16 + (sd - sd * 1.16) * yn));
  }
  // 袖：上邊 0（膊頭），下邊 -sleeveH
  put(g, C.shirt, -sleeveH / 2);
  // 前臂
  const foreH = B.lowerArm.h + 1;
  put(new THREE.CylinderGeometry(B.lowerArm.w / 2, B.lowerArm.w / 2, foreH, 20), C.skin, -B.sleeve.len - foreH / 2);
  // 手
  const hg = new THREE.SphereGeometry(B.hand.w / 2, 20, 14);
  hg.scale(1, 1.35, 0.72);
  put(hg, C.skin, HAND_CY - SHOULDER_Y);
}

// 恤衫
pushTaperRbox(t.w * 0.93, t.w * 0.93 * 1.075, t.d, t.d, top - t.y, C.shirt, [0, t.y, 0]);
// 頭 + 頸
const HCY = h.y + h.h / 2;
const HRX = h.w / 2,
  HRY = h.w * 0.55,
  HRZ = h.w * 0.47;
pushSphere(h.w, C.skin, [0, HCY, h.z], [1, 1.1, 0.94]);
pushCyl(n.w, n.h + 2, C.skin, [0, n.y, 0]);
// 耳仔
for (const sx of [-1, 1]) pushSphere(4.4, C.skin, [sx * HRX * 0.97, HCY + 1.5, h.z], [0.32, 1, 0.62]);

// 蛋形表面點
const headPt = (az, elev, out) => [
  HRX * Math.cos(elev) * Math.sin(az) * (1 + out / HRX),
  HRY * Math.sin(elev) * (1 + out / HRY),
  HRZ * Math.cos(elev) * Math.cos(az) * (1 + out / HRZ),
];
const D2R = Math.PI / 180;

// 眼：眼白 + 凹瞳孔（先push眼白，再push深色瞳孔喺表面）
for (const sx of [-1, 1]) {
  const p = headPt(sx * 20 * D2R, 9 * D2R, 0.22);
  pushSphere(3.9, [0.97, 0.97, 0.97], [p[0], HCY + p[1], h.z + p[2]], [1, 0.86, 0.52]);
  const q = headPt(sx * 20 * D2R, 9 * D2R, 1.02);
  pushSphere(1.75, [0.09, 0.06, 0.03], [q[0], HCY + q[1], h.z + q[2]], [1, 0.9, 0.6]);
}
// 眉
for (const sx of [-1, 1]) {
  const p = headPt(sx * 21 * D2R, 20 * D2R, 0.1);
  pushRbox(5.2, 0.2, 1.0, 0.42, [0.16, 0.11, 0.08], [p[0] - 2.6, HCY + p[1] - 0.1, h.z + p[2] - 0.5]);
}
// 鼻
{
  const g = new THREE.CylinderGeometry(0.43, 1.1, 1.6, 16, 1);
  push(
    g,
    C.skin,
    M()
      .makeRotationX(Math.PI / 2)
      .premultiply(M().makeTranslation(0, HCY + HRY * 0.02, h.z + HRZ * 0.99 + 0.8)),
  );
}
// 口
{
  const g = new THREE.CylinderGeometry(1.15, 1.15, 0.55, 16, 1);
  g.scale(1.95, 1, 1);
  push(
    g,
    [0.55, 0.22, 0.22],
    M()
      .makeRotationX(Math.PI / 2)
      .premultiply(M().makeTranslation(0, HCY - HRY * 0.32, h.z + HRZ * 0.94 + 0.28)),
  );
}
// 旅巾
pushCyl(n.w + 5.2, 2.2, C.hat, [0, top - 0.4, 0], 32);
// 前三角巾（向胸口斜落）
{
  const shape = new THREE.Shape([new THREE.Vector2(-7.5, 0), new THREE.Vector2(7.5, 0), new THREE.Vector2(0, -15)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: false });
  // 平放喺胸前：XY 平面、厚度向 +Z
  push(g, C.hat, M().makeTranslation(0, top + 0.6, t.d / 2 + 0.1));
}
// 帽
const HAT_Y = h.y + h.h - 5.6;
pushCyl(h.w * 0.99, 2.2, C.band, [0, HAT_Y, h.z], 32);
pushCone(h.w * 1.05, h.w * 0.66, 7.5, C.hat, [0, HAT_Y + 2.2, h.z], 32);

// 袖章（外側面、沿 Z 排）— 揀第一個 profL 示範
{
  const R = (t.w / 2 + B.upperArm.w / 2) * 0.94 + 0.9 + (B.sleeve.w / 2) * 0.94;
  const sb = badges.filter((x) => x.mount === 'l')[0];
  if (sb) {
    const g = new THREE.BoxGeometry(0.14, sb.h, sb.w);
    push(g, C.gold, M().makeTranslation(R, top - sb.v, sb.u));
  }
}
// 徽章（上身 26 個）
for (const b of badges.filter((x) => x.mount === 'torso' && x.x !== undefined)) {
  pushRbox(b.w, 0.14, b.h, 0.18, C.gold, [b.x - b.w / 2, b.y - b.h / 2, t.d / 2]);
}

/* ---- 出圖 ---- */
const W = 560,
  H = 860;
mkdirSync('tools/out', { recursive: true });
const img = render(tris, W, H, { camZ: 400, fov: 0.92, target: B.height * 0.52 });
writeFileSync(`${OUT}-front.png`, encodePNG(img, W, H));

// 側面（旋轉 90°）
const rot = tris.map(({ tri, colour }) => ({
  colour,
  tri: tri.map((v) => new THREE.Vector3(v.x, v.y, v.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)),
}));
const img2 = render(rot, W, H, { camZ: 400, fov: 0.92, target: B.height * 0.52 });
writeFileSync(`${OUT}-side.png`, encodePNG(img2, W, H));

// 頭部特寫（睇面部有冇穿崩）
const headTris = tris.filter(({ tri }) => tri.some((v) => v.y > B.height * 0.74));
const img3 = render(headTris, 420, 420, { camZ: 120, fov: 0.62, target: B.height * 0.885 });
writeFileSync(`${OUT}-head.png`, encodePNG(img3, 420, 420));

console.log(`${OUT}-head.png、${OUT}-front.png、${OUT}-side.png（${tris.length} 三角、${SECTION} ${B.height} cm）`);
void face;
