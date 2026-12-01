#!/usr/bin/env node
/* global console */
/**
 * SCOUT3D · © SCOUT SYSTEM
 * B 版展示圖（Scout World 3D 角色）
 *
 * 四格：
 *   ① 全身正面（現有制服，無章）
 *   ② 全身正面（考到章 → 有實體徽章）
 *   ③ 側面（睇厚度／立體感）
 *   ④ 頭部特寫（睇五官）
 * 加一行小字說明「考到 → 加章」嘅流程。
 *
 * 輸出 public/preview/char-sheet.png（vite 服務 public/，用戶開得到）
 * 用法：node tools/world_char_sheet.mjs
 */
import { writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { buildCharacter, addBadges } from './world_char.mjs';
import { placeFor, visible } from '../src/three/badgeLayout.js';

const W = 420;
const H = 700;

/** 由 app 規則計徽章（位置同 A 同一套） */
function badgesFor(section, on) {
  const r = JSON.parse(readFileSync(`src/data/${section}_rules_v1.0.json`, 'utf8'));
  const all = placeFor(r, { gender: 'boy', vest: false, sweater: false, occasion: 'normal' });
  const state = {};
  for (const b of r.badges) state[b.id] = false;
  for (const k of on) state[k] = true;
  const shown = visible(all, state, { invested: true, school: false, unavailable: [], level: null, sash: false });
  return shown
    .filter((p) => p.mount !== 'torso' || ['membership', 'hongKong'].includes(p.id))
    .map((p) => ({ mount: p.mount, u: p.u, v: p.v, x: p.x, y: p.y, w: p.w, h: p.h, shape: p.shape, colour: '#F2E8D2' }));
}

/** THREE.Group → 三角 */
function collectTris(root, rotY = 0) {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4().makeRotationY(rotY);
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const p = geo.attributes.position;
    const c = o.material.color;
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
        v.applyMatrix4(o.matrixWorld);
        if (rotY) v.applyMatrix4(m);
        return v;
      });
      out.push({ tri, colour: [c.r, c.g, c.b] });
    }
  });
  return out;
}

/* ---- 四格 ---- */
const bare = buildCharacter();
const dressed = buildCharacter();
addBadges(dressed, badgesFor('scout', ['membership', 'hongKong', 'region', 'district', 'troop', 'patrol']));

const Hh = bare.userData.height;

// camZ 要夠遠：角色高 112.8 cm，fov 0.82 時可見高度 ≈ 2 * camZ * tan(0.41)
// → camZ 200 才睇得完（之前 125 個頭被切）。
const panels = [
  { ch: bare, label: '未考到章（對照）', rot: 0, camZ: 200, fov: 0.82, target: Hh * 0.48 },
  { ch: dressed, label: '考到 → 加章（正面）', rot: 0, camZ: 200, fov: 0.82, target: Hh * 0.48 },
  { ch: dressed, label: '轉 40° 見左袖章', rot: Math.PI * 0.22, camZ: 200, fov: 0.82, target: Hh * 0.48 },
  { ch: dressed, label: '頭部特寫', rot: 0.20, camZ: 62, fov: 0.80, target: Hh * 0.92 },
];

const imgs = panels.map((p) =>
  render(collectTris(p.ch, p.rot), W, H, { camZ: p.camZ, fov: p.fov, target: p.target, bg: [0.10, 0.12, 0.16] }),
);

/* ---- 併圖 ---- */
const GAP = 6;
const OW = W * imgs.length + GAP * (imgs.length - 1);
const out = new Float32Array(OW * H * 3).fill(0.06);
imgs.forEach((im, i) => {
  const x0 = i * (W + GAP);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 3;
      const d = (y * OW + x0 + x) * 3;
      out[d] = im[s];
      out[d + 1] = im[s + 1];
      out[d + 2] = im[s + 2];
    }
});

writeFileSync('public/preview/char-sheet.png', encodePNG(out, OW, H));
console.log(`public/preview/char-sheet.png  ${OW}×${H}`);
console.log(`  三角：${collectTris(dressed).length}｜徽章：${dressed.userData.badgeCount} 個｜高 ${Hh.toFixed(1)} cm`);
console.log(`  格：${panels.map((p) => p.label).join(' ｜ ')}`);
