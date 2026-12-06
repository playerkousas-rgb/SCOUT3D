#!/usr/bin/env node
// SCOUT3D · 衫腳對照圖（用戶 2026-12-06：「衣服是要摺進褲或裙內」）
//
// 同一份 planFigure() 幾何，左邊 = 改之前（恤衫盒 = 全個 torso，垂到皮帶下面 3 cm），
// 右邊 = 而家（恤衫盒底 = 褲腰，件衫摺入褲）。用 CPU 光柵化，唔使瀏覽器。
//
// 用法：node tools/tuck_preview.mjs [--section scout] [--gender boy] [--out tools/out/tuck]
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { planFigure } from './figure_plan.mjs';
import { BODIES } from '../src/three/body.js';

const args = process.argv.slice(2);
const val = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const SECTION = val('--section', 'scout');
const GENDER = val('--gender', 'boy');
const OUT = val('--out', 'tools/out/tuck');

const plan = planFigure(SECTION, GENDER, { style: 'cute' });
const B = BODIES[SECTION][GENDER];
const t = B.torso;

/** 部件 → 三角（只支援 planFigure 會出嘅種類） */
function trisOf(parts, { oldShirt = false } = {}) {
  const out = [];
  const push = (geo, colour, matrix) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
        if (matrix) v.applyMatrix4(matrix);
        return v;
      });
      out.push({ tri, colour });
    }
  };
  const M = () => new THREE.Matrix4();
  for (const q of parts) {
    if (q.colour === 'shirt' && q.kind !== 'taperbox' && q.kind !== 'cyl' && q.kind !== 'egg') continue;
    if (q.kind === 'taperbox') {
      // 改之前：恤衫盒用返全個 torso（由 t.y 起）
      const y0 = oldShirt && q.colour === 'shirt' ? t.y : q.y;
      const hh = oldShirt && q.colour === 'shirt' ? t.h : q.h;
      const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const yn = p.getY(i) + 0.5;
        const w = q.w0 + (q.w1 - q.w0) * yn;
        const d = q.d0 + (q.d1 - q.d0) * yn;
        p.setXYZ(i, p.getX(i) * w, p.getY(i) * hh, p.getZ(i) * d);
      }
      push(g, q.colour, M().makeTranslation(q.x, y0 + hh / 2, 0));
    } else if (q.kind === 'cyl') {
      const g = new THREE.CylinderGeometry(q.d * 0.5, q.d * 0.5 * ((q.dTop ?? q.d) / q.d), q.h, 20);
      const m = M().makeTranslation(q.x, q.y, 0);
      if (q.rotZ) m.multiply(M().makeRotationZ((q.rotZ * Math.PI) / 180));
      push(g, q.colour, m);
    } else if (q.kind === 'egg') {
      const g = new THREE.SphereGeometry(q.d / 2, 20, 14);
      g.scale(1, q.sy ?? 1, q.sz ?? 1);
      push(g, q.colour, M().makeTranslation(q.x, q.y, 0));
    }
  }
  return out;
}

const COLOUR = {
  shirt: [0.62, 0.58, 0.4],
  shorts: [0.16, 0.3, 0.18],
  skin: [0.86, 0.68, 0.54],
  sock: [0.16, 0.34, 0.18],
  shoe: [0.09, 0.08, 0.07],
};

const W = 520,
  H = 760;
const camZ = 360;
const view = (tris) => tris.map(({ tri, colour }) => ({ tri, colour: COLOUR[colour] ?? [0.7, 0.2, 0.7] }));

const ALL = ['cub', 'scout', 'venture', 'rover', 'leader'];
void ALL;
const left = trisOf(plan.parts, { oldShirt: true });
const right = trisOf(plan.parts, { oldShirt: false });
const waistY = plan.dims.SHORTS_TOP;

mkdirSync('tools/out', { recursive: true });
const imgL = render(view(left), W, H, { camZ, fov: 0.9, target: B.height * 0.52 });
const imgR = render(view(right), W, H, { camZ, fov: 0.9, target: B.height * 0.52 });

// 併埋一齊（左右各一）＋ 腰線（紅色虛線）
const out = new Float32Array(W * 2 * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    out.set(imgL.subarray((y * W + x) * 3, (y * W + x) * 3 + 3), (y * W * 2 + x) * 3);
    out.set(imgR.subarray((y * W + x) * 3, (y * W + x) * 3 + 3), (y * W * 2 + W + x) * 3);
  }
}
const focal = H / (2 * Math.tan(0.9 / 2));
const waistPx = Math.round(H / 2 - ((waistY - B.height * 0.52) * focal) / camZ);
for (const base of [0, W]) {
  for (let x = 0; x < W; x++) {
    for (let k = 0; k < 2; k++) {
      const y = waistPx + k;
      if (y < 0 || y >= H) continue;
      const i = (y * W * 2 + base + x) * 3;
      if (x % 8 < 4) out.set([0.85, 0.2, 0.2], i);
    }
  }
}
writeFileSync(`${OUT}-${SECTION}-${GENDER}.png`, encodePNG(out, W * 2, H));
console.log(`${OUT}-${SECTION}-${GENDER}.png（左＝改前、右＝衫腳摺入褲；腰線離地 ${waistY} cm）`);
