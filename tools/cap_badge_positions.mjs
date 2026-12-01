/**
 * 帽章高度對照圖：同一頂軟帽，帽章底邊放喺幾個唔同高度，一齊出圖睇
 * 用真 crownGeometry + 真規則（crownFrontAt 貼面）
 */
import * as THREE from 'three';
import { crownGeometry, crownFrontAt } from '../src/three/hatShape.js';
import { skullAt } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';
import { renderSmooth, writePNG } from './game_render.mjs';

const B = BODIES.scout.boy, h = B.head;
const headTop = h.y + h.h, browY = headTop - 7.5, bandY = browY + 3;
const lo = skullAt(h.w, h.d, 0.55), hi = skullAt(h.w, h.d, 0.74);
const band = [((lo.a + hi.a) / 2) * 2.0 * 1.02, 2.2, ((lo.b + hi.b) / 2) * 2.0 * 1.02];
const crown = [h.w + 4.2, 9.5, h.d + 3.4];
const CROWN_BOTTOM = browY + 0.6;
const CROWN = [-2, CROWN_BOTTOM + crown[1] / 2, h.z - 0.5];
const bandTop = bandY + band[1] / 2;
const geo = crownGeometry(crown, 'beret', { squish: 0.55 });
const eyeX = h.w / 2 - 5.25, localX = eyeX - CROWN[0];
const BADGE_W = 2.6, BADGE_H = 2.6;

const hatC = [0.12, 0.29, 0.17], badgeC = [0.80, 0.78, 0.80];

function plate(tris) {
  writePNG('/tmp/pmid.png', renderSmooth(tris, 420, 380, { bg: [0.93, 0.93, 0.93], camZ: 78, fov: 0.62, target: 152, ss: 2, ambient: 0.66 }), 420, 380);
  return '/tmp/pmid.png';
}

// 逐個候選位置出一張圖
const results = [];
for (const [label, aboveBand] of [['Before (on black band)', -3.35], ['After (+2.0 cm)', 2.0]]) {
  const badgeBottom = bandTop + aboveBand;
  const localBottom = badgeBottom - (CROWN[1] + crown[1] / 2);
  const z = crownFrontAt(geo, localX, localBottom, localBottom + BADGE_H, 1.6);
  const localZ = z - CROWN[2] + 0.1;
  const tris = [];
  const push = (g, col, off, rot) => {
    const m = new THREE.Matrix4();
    if (rot) m.makeRotationFromEuler(new THREE.Euler(...rot));
    const ng = g.index ? g.toNonIndexed() : g;
    const P = ng.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(P.getX(i + k), P.getY(i + k), P.getZ(i + k));
        if (rot) v.applyMatrix4(m);
        return v.add(new THREE.Vector3(...off));
      });
      tris.push({ tri, colour: col });
    }
  };
  // 帽冠（本地 → 世界，含 group rotation [-0.05,0,0.14]）
  push(geo, hatC, [CROWN[0], CROWN[1], CROWN[2]], [-0.05, 0, 0.14]);
  // 帽章平面
  const bg = new THREE.PlaneGeometry(BADGE_W, BADGE_H);
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.05, 0, 0.14));
  const off = new THREE.Vector3(localX, localBottom + BADGE_H / 2, localZ).applyMatrix4(m).add(new THREE.Vector3(...CROWN));
  push(bg, badgeC, [off.x, off.y, off.z], [-0.05, 0, 0.14]);
  void plate;
  writePNG(`/tmp/bp-${label.replace(/\W+/g, '_')}.png`, renderSmooth(tris, 420, 380, { bg: [0.93, 0.93, 0.93], camZ: 78, fov: 0.62, target: 152, ss: 2, ambient: 0.66 }), 420, 380);
  results.push({ label, aboveBand, badgeBottom: badgeBottom.toFixed(2), localZ: localZ.toFixed(2) });
}
console.log(results);
