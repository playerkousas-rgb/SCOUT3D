#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 出「多視角正投影圖」：餵給 Image-to-3D 工具（拓竹 MakerLab／Meshy／混元）用。
//
// 為什麼要呢個：單張圖 AI 只能睇到正面，背面（旅巾三角、背章）全部係估。
// 出四張正交視圖（前／後／左／右）＋同一比例，AI 有更多資訊，估得準啲，
// 而且我哋自己人手都可以一眼對照手冊。
//
// 用法：
//   node tools/sheets.mjs [--section scout] [--look figure] [--out tools/out/sheet]
//
// 出：<out>-front.png、-back.png、-left.png、-right.png、-grid.png（2×2 拼版）
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { buildScene } from './render_app_geometry.mjs';

const args = process.argv.slice(2);
const val = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const SECTION = val('--section', 'scout');
const LOOK = val('--look', 'figure');
const OUT = val('--out', 'tools/out/sheet');

const { tris, height } = buildScene(LOOK, SECTION);

/** 正交旋轉（度數，繞 Y）：0 = 正面 */
function rotateTris(list, deg) {
  const a = (deg * Math.PI) / 180;
  const m = new THREE.Matrix4().makeRotationY(a);
  return list.map(({ tri, colour }) => ({ colour, tri: tri.map((v) => v.clone().applyMatrix4(m)) }));
}

const W = 620;
const H = 900;
const CAM = 1000;
const FOV = 0.35;
const TARGET = height / 2;

const views = [
  ['front', 0],
  ['left', 90], // 穿著者左邊（+x 轉向鏡頭）
  ['back', 180],
  ['right', 270],
];

const imgs = {};
for (const [name, deg] of views) {
  const list = deg === 0 ? tris : rotateTris(tris, deg);
  imgs[name] = render(list, W, H, { bg: [1, 1, 1], camZ: CAM, fov: FOV, target: TARGET });
}

mkdirSync('tools/out', { recursive: true });
for (const [name] of views) writeFileSync(`${OUT}-${name}.png`, encodePNG(imgs[name], W, H));

// 2×2 拼版（前／左／後／右），方便一次上載或肉眼對照
const GAP = 8;
const OW = W * 2 + GAP;
const OH = H * 2 + GAP;
const grid = new Float32Array(OW * OH * 3).fill(1);
const order = [
  ['front', 0, 0],
  ['left', W + GAP, 0],
  ['back', 0, H + GAP],
  ['right', W + GAP, H + GAP],
];
for (const [name, ox, oy] of order) {
  const src = imgs[name];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 3;
      const di = ((y + oy) * OW + ox + x) * 3;
      grid[di] = src[si];
      grid[di + 1] = src[si + 1];
      grid[di + 2] = src[si + 2];
    }
  }
}
writeFileSync(`${OUT}-grid.png`, encodePNG(grid, OW, OH));
console.log(`${OUT}-{front,left,back,right}.png 同 ${OUT}-grid.png（${SECTION}／${LOOK}，身高 ${height} cm）`);
console.log('上載建議：先用 -front 試一次；如果背面唔對，再用 -left／-back 逐張試。');
