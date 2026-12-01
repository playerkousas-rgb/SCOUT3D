/**
 * 帽章高度：用**app 真正嘅視角**（DIST 3.05 m、eye 0.82 m）出圖
 * 每個候選位置都渲一次，好處係睇到嘅就係用戶睇到嘅。
 */
import * as THREE from 'three';
import { crownGeometry, crownFrontAt } from '../src/three/hatShape.js';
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
const localX = h.w / 2 - 5.25 - CROWN[0];
const BW = 2.6, BH = 2.6;
const hatC = [0.12, 0.29, 0.17], bandC = [0.06, 0.06, 0.07], badgeC = [0.85, 0.83, 0.85];
const skinC = [0.86, 0.68, 0.54];
const CROT = [-0.05, 0, 0.14];
const RM = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...CROT));

function build(aboveBand, outPath, FRAC = 0.3) {
  const tris = [];
  const push = (g, col, off, mat) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const P = ng.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const v = new THREE.Vector3(P.getX(i + k), P.getY(i + k), P.getZ(i + k));
        if (mat) v.applyMatrix4(mat);
        return v.add(off ? new THREE.Vector3(...off) : new THREE.Vector3());
      });
      tris.push({ tri, colour: col });
    }
  };
  // 頭（純色方塊，只為參考位置）
  push(new THREE.BoxGeometry(h.w, h.h, h.d), skinC, [0, h.y + h.h / 2, h.z]);
  // 黑色膠邊
  push(crownGeometry(band, 'beret', { squish: 0 }), bandC, [0, bandY, h.z]);
  // 帽冠
  push(geo, hatC, CROWN, RM);
  // 帽章
  const badgeBottomWorld = CROWN_BOTTOM + crown[1] * FRAC - BH / 2; // 同一條新規則
  const ly = badgeBottomWorld - CROWN[1];
  const z = crownFrontAt(geo, localX, ly, ly + BH, 1.6);
  const centre = new THREE.Vector3(localX, ly + BH / 2, z - CROWN[2] + 0.08).applyMatrix4(RM).add(new THREE.Vector3(...CROWN));
  push(new THREE.PlaneGeometry(BW, BH), badgeC, [centre.x, centre.y, centre.z], RM);
  // app 視角：DIST 3.05 m → 305 cm；eye 0.82 m → 82 cm
  writePNG(outPath, renderSmooth(tris, 460, 460, { bg: [0.93, 0.93, 0.93], camZ: 305, fov: 0.30, target: 148, ss: 2, ambient: 0.68 }), 460, 460);
  return { aboveBand, badgeBottomWorld, z };
}

for (const [ab, fr] of [[0, 0.5], [0, 0.3]]) {
  const r = build(ab, `/tmp/cbfin-${fr}.png`, fr);
  console.log(fr, r.badgeBottomWorld.toFixed(2), 'z', r.z.toFixed(2));
}
