/**
 * 帽頂十字：前後對比圖 —— 用真 UV + 真貼圖規則，只係帽頂一塊唔同
 * 左：hatFaces 舊規則（帽頂畫十字車線）  右：新規則（唔畫）
 */
import * as THREE from 'three';
import { crownGeometry } from '../src/three/hatShape.js';
import { renderSmooth, writePNG } from './game_render.mjs';
import { hatTextures } from './hat_texture_preview.mjs';

function sampleTex(tex, u, v) {
  const x = Math.min(tex.w - 1, Math.max(0, Math.round(u * (tex.w - 1))));
  const y = Math.min(tex.h - 1, Math.max(0, Math.round((1 - v) * (tex.h - 1))));
  const o = (y * tex.w + x) * 3;
  return [tex.d[o] / 255, tex.d[o + 1] / 255, tex.d[o + 2] / 255];
}
function texturedTris(geo, texs) {
  const p = geo.attributes.position, uv = geo.attributes.uv, out = [];
  for (let i = 0; i < p.count; i += 3) {
    const tri = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    const n = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
    const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], m = Math.max(...ax);
    const f = m === ax[0] ? (n.x > 0 ? 0 : 1) : m === ax[1] ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
    out.push({ tri, colour: sampleTex(texs[f], uv.getX(i), uv.getY(i)) });
  }
  return out;
}

const size = [23.2, 9.5, 23.0];
const geo = crownGeometry(size, 'beret', { segs: 40, rings: 28, squish: 0.55 });
const after = hatTextures(size, '#8b2231');
// 舊規則：帽頂加返十字
const before = hatTextures(size, '#8b2231');
{
  const [w, d] = size;
  const dark = [Math.round(0x8b * 0.78), Math.round(0x22 * 0.78), Math.round(0x31 * 0.78)];
  const t = before[2];
  const rect = (x, y, rw, rh) => {
    const PX = 20;
    const x0 = Math.max(0, Math.round(x * PX)), x1 = Math.min(t.w, Math.round((x + rw) * PX));
    const y0 = Math.max(0, Math.round(y * PX)), y1 = Math.min(t.h, Math.round((y + rh) * PX));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) t.d.set(dark, (yy * t.w + xx) * 3);
  };
  rect(w / 2 - 0.25, 0, 0.5, d);
  rect(0, d / 2 - 0.25, w, 0.5);
}
// 由上方斜 50° 睇（用戶回報十字就係呢個角度）—— 用旋轉取代換鏡頭
const rotX = 0.62;
for (const [name, texs] of [['before', before], ['after', after]]) {
  const tris = texturedTris(geo, texs).map((t) => ({
    tri: t.tri.map((v) => new THREE.Vector3(v.x, v.y * Math.cos(rotX) - v.z * Math.sin(rotX), v.y * Math.sin(rotX) + v.z * Math.cos(rotX))),
    colour: t.colour,
  }));
  writePNG(`/tmp/hat-${name}.png`, renderSmooth(tris, 520, 440, { bg: [0.9, 0.9, 0.9], camZ: 62, fov: 0.95, target: 0, ss: 2, ambient: 0.6 }), 520, 440);
}
console.log('寫咗 /tmp/hat-before.png /tmp/hat-after.png');
