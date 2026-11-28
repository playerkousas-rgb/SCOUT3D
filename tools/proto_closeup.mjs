#!/usr/bin/env node
// 近鏡對比：方塊 + 扁帽（左）vs 真人曲面 + 立體帽（右）— 同一個取景
import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';
import { C, loft, ellipsoid, tube, render, encodePNG } from './proto_body.mjs';
import { realisticFigure, beret } from './proto_body2.mjs';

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
  box(0, 110, 0, 31, 38, 17, C.shirt);
  box(-17, 106, 0, 8, 20, 8, C.shirt);
  box(17, 106, 0, 8, 20, 8, C.shirt);
  box(0, 154.2, 0, 23.5, 3.6, 24, C.beret);
  box(0, 156.2, 0, 21, 0.8, 24, C.band);
  box(-6.5, 150, 8, 4, 8, 2, C.necker);
  box(0, 120, 8.6, 4, 8, 1.2, C.necker);
  return t;
}

const W = 620, H = 620;
const cur = blocky();
const real = realisticFigure().filter((x) => x.tri.some((v) => v.y > 95));
const realWithHat = [...real, ...beret()];

const frame = { target: 132, camZ: 96, fov: 1.0 };
const a = render(cur, W, H, frame);
const b = render(realWithHat, W, H, frame);
writeFileSync(`${OUT}/closeup-current.png`, encodePNG(a, W, H));
writeFileSync(`${OUT}/closeup-realistic.png`, encodePNG(b, W, H));

const TW = W * 2;
const comb = new Float32Array(TW * H * 3).fill(1);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) {
  comb[(y * TW + x) * 3 + k] = a[(y * W + x) * 3 + k];
  comb[(y * TW + W + x) * 3 + k] = b[(y * W + x) * 3 + k];
}
writeFileSync(`${OUT}/closeup-compare.png`, encodePNG(comb, TW, H));
console.log('tools/out/closeup-compare.png');
