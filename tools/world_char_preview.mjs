#!/usr/bin/env node
/* global process, console */
/**
 * SCOUT3D · © SCOUT SYSTEM
 * 出 Scout World 3D 角色（tools/world_char.mjs）嘅預覽圖。
 * 沙盒冇瀏覽器，所以用 proto_body 嘅 CPU 光栅化器直接畫三角。
 * 注意：呢張係近似圖，同真 three.js render 有差別（尤其陰影同高光）。
 *
 * 用法：node tools/world_char_preview.mjs [--out tools/out/char.png]
 */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { buildCharacter } from './world_char.mjs';

const argOut = (() => {
  const i = process.argv.indexOf('--out');
  return i > 0 ? process.argv[i + 1] : 'tools/out/char.png';
})();

/** 由 THREE.Group 抽三角（世界座標） */
function collectTris(root) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const p = geo.attributes.position;
    const col = o.material.color;
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
        return v.applyMatrix4(o.matrixWorld);
      });
      out.push({ tri, colour: [col.r, col.g, col.b] });
    }
  });
  return out;
}

const ch = buildCharacter();
const tris = collectTris(ch);
const H = ch.userData.height;
console.log(`角色：${tris.length} 三角、高 ${H.toFixed(1)} cm`);

const W = 520, HH = 760;
const views = [
  { name: 'front', camZ: 240, fov: 0.9 },
  { name: 'side', camZ: 240, fov: 0.9, rot: Math.PI / 2 },
  { name: 'head', camZ: 95, fov: 0.85, target: H * 0.86 },
];
const imgs = views.map((v) => {
  let t = tris;
  if (v.rot) {
    const m = new THREE.Matrix4().makeRotationY(v.rot);
    t = tris.map(({ tri, colour }) => ({ tri: tri.map((p) => p.clone().applyMatrix4(m)), colour }));
  }
  return render(t, W, HH, { camZ: v.camZ, fov: v.fov, target: v.target ?? H * 0.5 });
});

const GAP = 10;
const OW = W * imgs.length + GAP * (imgs.length - 1);
const out = new Float32Array(OW * HH * 3).fill(1);
imgs.forEach((im, i) => {
  const x0 = i * (W + GAP);
  for (let y = 0; y < HH; y++)
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 3, d = (y * OW + x0 + x) * 3;
      out[d] = im[s]; out[d + 1] = im[s + 1]; out[d + 2] = im[s + 2];
    }
});
writeFileSync(argOut, encodePNG(out, OW, HH));
console.log(`${argOut}（正面｜側面｜頭部特寫）`);
