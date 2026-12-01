/**
 * 帽頂俯視預覽 —— 驗「帽頂係唔係由一個連續曲面收成一點」，同埋帽頂鈕有冇浮起
 * 用真 crownGeometry + 同 Blocky 一樣嘅鈕擺位規則（crownTopAt）
 */
import * as THREE from 'three';
import { crownGeometry, crownTopAt } from '../src/three/hatShape.js';
import { renderSmooth, writePNG } from './game_render.mjs';

const size = [23.2, 9.5, 23.0];
const squish = 0.55;
const colour = [0.55, 0.17, 0.19];
const geo = crownGeometry(size, 'beret', { segs: 40, rings: 28, squish });
const top = crownTopAt(geo, 0, 0, 3.2);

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
push(geo, colour, [0, 0, 0]);

// 帽頂鈕：同 HatTopKnob 一樣（球缺，落面 0.1）
const r = 0.55, hgt = 0.55;
const knob = new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
knob.scale(1, hgt / r, 1);
push(knob, [0.47, 0.14, 0.16], [top.x, top.maxY - 0.1, top.z]);

console.log('帽頂最高點：', top.x.toFixed(2), top.maxY.toFixed(2), top.z.toFixed(2));
const rotX = 0.62;
const rot = tris.map((t) => ({
  tri: t.tri.map((v) => new THREE.Vector3(v.x, v.y * Math.cos(rotX) - v.z * Math.sin(rotX), v.y * Math.sin(rotX) + v.z * Math.cos(rotX))),
  colour: t.colour,
}));
writePNG('/tmp/hat-top.png', renderSmooth(rot, 700, 620, { bg: [0.92, 0.92, 0.92], camZ: 52, fov: 0.95, target: 2.5, ss: 3, ambient: 0.62 }), 700, 620);
console.log('寫咗 /tmp/hat-top.png');
