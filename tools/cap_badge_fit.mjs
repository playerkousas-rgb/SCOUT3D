/**
 * 帽章「貼面」對照：平面 vs 分段貼面
 * 用 app 真正視角（DIST 3.05 m, eye 0.82 m）
 */
import * as THREE from 'three';
import { crownGeometry } from '../src/three/hatShape.js';
import { skullAt } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';
import { renderSmooth, writePNG } from './game_render.mjs';

const B = BODIES.scout.boy, h = B.head;
const browY = h.y + h.h - 7.5, bandY = browY + 3;
const lo = skullAt(h.w, h.d, 0.55), hi = skullAt(h.w, h.d, 0.74);
const band = [((lo.a + hi.a) / 2) * 2.0 * 1.02, 2.2, ((lo.b + hi.b) / 2) * 2.0 * 1.02];
const crown = [h.w + 4.2, 9.5, h.d + 3.4];
const CROWN_BOTTOM = browY + 0.6;
const CROWN = [-2, CROWN_BOTTOM + crown[1] / 2, h.z - 0.5];
const bandTop = bandY + band[1] / 2;
const geo = crownGeometry(crown, 'beret', { squish: 0.55 });
const P = geo.attributes.position;
const localX = h.w / 2 - 5.25 - CROWN[0];
const BW = 2.6, BH = 2.6;
const CROT = [-0.05, 0, 0.14];
const RM = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...CROT));

/** 喺 (x, y) 查帽冠表面 z（局部） */
/** 喺 (x, y) 查帽冠表面 z；先試細半徑，搵唔到就逐步放大（唔可以回 -Infinity → NaN） */
function surfaceZ(x, y, r = 0.7) {
  for (const rad of [r, r * 2, r * 4]) {
    let mz = -Infinity;
    for (let i = 0; i < P.count; i++) {
      if (Math.abs(P.getX(i) - x) > rad) continue;
      if (Math.abs(P.getY(i) - y) > rad) continue;
      mz = Math.max(mz, P.getZ(i));
    }
    if (mz > -Infinity) return mz;
  }
  // 最後防線：整個帽冠嘅最大 z（一定唔會 NaN）
  let mz = -Infinity;
  for (let i = 0; i < P.count; i++) mz = Math.max(mz, P.getZ(i));
  return mz;
}

function build(label, aboveBand, mode, out) {
  const tris = [];
  const push = (g, col, off, mat) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const Q = ng.attributes.position;
    for (let i = 0; i < Q.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(Q.getX(i + k), Q.getY(i + k), Q.getZ(i + k));
        if (mat) v.applyMatrix4(mat);
        return v.add(off ? new THREE.Vector3(...off) : new THREE.Vector3());
      });
      tris.push({ tri, colour: col });
    }
  };
  push(new THREE.BoxGeometry(h.w, h.h, h.d), [0.86, 0.68, 0.54], [0, h.y + h.h / 2, h.z]);
  push(crownGeometry(band, 'beret', { squish: 0 }), [0.06, 0.06, 0.07], [0, bandY, h.z]);
  push(geo, [0.12, 0.29, 0.17], CROWN, RM);

  const badgeBottom = bandTop + aboveBand;
  const ly = badgeBottom - CROWN[1];

  if (mode === 'flat') {
    // 一件平嘅平面：位置 = 章頂嘅帽面 + 0.08
    const zTop = surfaceZ(localX, ly + BH);
    const centre = new THREE.Vector3(localX, ly + BH / 2, zTop - CROWN[2] + 0.08).applyMatrix4(RM).add(new THREE.Vector3(...CROWN));
    push(new THREE.PlaneGeometry(BW, BH), [0.85, 0.83, 0.85], [centre.x, centre.y, centre.z], RM);
  } else {
    // 分段貼面：橫 4 段 × 直 4 段，每格按帽面 z 推出去
    const NX = 4, NY = 4;
    const vAt = (i, j) => {
      const x = localX - BW / 2 + (BW * i) / NX;
      const y = ly + (BH * j) / NY;
      const z = surfaceZ(x, y, 0.9);
      if (!Number.isFinite(z)) throw new Error(`surfaceZ 冇值：x=${x} y=${y}`);
      const v = new THREE.Vector3(x, y, z - CROWN[2] + 0.07);
      return v.applyMatrix4(RM).add(new THREE.Vector3(...CROWN));
    };
    const col = [0.85, 0.83, 0.85];
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NY; j++) {
        const a = vAt(i, j), b = vAt(i + 1, j), c = vAt(i + 1, j + 1), d = vAt(i, j + 1);
        tris.push({ tri: [a, b, c], colour: col });
        tris.push({ tri: [a, c, d], colour: col });
      }
    }
  }
  writePNG(out, renderSmooth(tris, 460, 460, { bg: [0.93, 0.93, 0.93], camZ: 305, fov: 0.30, target: 148, ss: 2, ambient: 0.68 }), 460, 460);
  return label;
}

for (const [lab, ab, mode, out] of [
  ['flat, +2.0 (now)', 2.0, 'flat', '/tmp/fit-flat2.png'],
  ['flat, +0.5', 0.5, 'flat', '/tmp/fit-flat05.png'],
  ['wrapped, +0.5', 0.5, 'wrap', '/tmp/fit-wrap05.png'],
  ['wrapped, +2.0', 2.0, 'wrap', '/tmp/fit-wrap2.png'],
]) build(lab, ab, mode, out);
console.log('done');
