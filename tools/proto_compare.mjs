#!/usr/bin/env node
// 出對比圖：① 現時（方塊＋扁帽）② 只換立體帽 ③ 真人比例曲面＋立體帽
// ＋ ④ 真人曲面嘅近鏡（頭／帽）
import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';
import { C, loft, ellipsoid, render, encodePNG } from './proto_body.mjs';
import { realisticFigure, beret, limb, loftAt } from './proto_body2.mjs';

const OUT = 'tools/out';
mkdirSync(OUT, { recursive: true });

function blocky() {
  const t = [];
  const box = (cx, cy, cz, w, h, d, colour) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      t.push({ colour, tri: [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k) + cx, p.getY(i + k) + cy, p.getZ(i + k) + cz)) });
    }
  };
  box(0, 143, 0, 20, 23, 21, C.skin);
  box(0, 129, 0, 9.5, 4, 9.5, C.skin);
  box(0, 102, 0, 31, 50, 17, C.shirt);
  box(-19.5, 89, 0, 8, 26, 8, C.shirt);
  box(19.5, 89, 0, 8, 26, 8, C.shirt);
  box(-19.5, 72, 0, 7, 21, 7, C.skin);
  box(19.5, 72, 0, 7, 21, 7, C.skin);
  box(0, 60, 0, 32, 26, 18, C.shorts);
  box(-8.6, 30, 0, 10, 30, 10, C.skin);
  box(8.6, 30, 0, 10, 30, 10, C.skin);
  box(-8.6, 12, 0, 9, 20, 9, C.sock);
  box(8.6, 12, 0, 9, 20, 9, C.sock);
  box(0, 154.2, 0, 23.5, 3.6, 24, C.beret);  // 扁帽冠
  box(0, 156.2, 0, 21, 0.8, 24, C.band);     // 帽簷（就係「扁扁」嗰塊）
  box(0, 120, 4, 4, 8, 2, C.necker);
  return t;
}

const W = 520, H = 780, CW = 420, CH = 420;
const a = blocky();
const b = [...blocky().filter((x) => x.colour !== C.beret && x.colour !== C.band), ...beret()];
const c = [...realisticFigure()];
// 近鏡：只取頭／帽（放大 + 裁切）
const head = [...realisticFigure().filter((x) => x.tri.every((v) => v.y > 118)), ...beret()];

const shots = [
  { name: '1-blocky', tris: a, w: W, h: H, opt: { target: 78 } },
  { name: '2-blocky-3dhat', tris: b, w: W, h: H, opt: { target: 78 } },
  { name: '3-realistic', tris: c, w: W, h: H, opt: { target: 78 } },
  { name: '4-head-closeup', tris: head, w: CW, h: CH, opt: { target: 150, camZ: 150 } },
];
const imgs = shots.map(({ name, tris, w, h, opt }) => {
  const img = render(tris, w, h, opt);
  writeFileSync(`${OUT}/${name}.png`, encodePNG(img, w, h));
  return { img, w, h };
});
// 併圖：上面三張身體、下面近鏡
const TW = W * 3 + CW;
const TH = H + CH;
const comb = new Float32Array(TW * TH * 3).fill(1);
const blit = (img, w, h, ox, oy) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) comb[((oy + y) * TW + ox + x) * 3 + k] = img[(y * w + x) * 3 + k];
};
blit(imgs[0].img, W, H, 0, 0);
blit(imgs[1].img, W, H, W, 0);
blit(imgs[2].img, W, H, W * 2, 0);
blit(imgs[3].img, CW, CH, W * 3, 0);
writeFileSync(`${OUT}/compare2.png`, encodePNG(comb, TW, TH));
console.log('tools/out/compare2.png');
