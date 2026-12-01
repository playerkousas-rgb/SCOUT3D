/**
 * 帽冠貼圖預覽 —— 用**真 UV** 取樣**真貼圖**（唔係另抄一套幾何）
 *
 * 目的：用戶回報「帽頂有十字」，但十字唔喺幾何（實測退化三角 0），
 * 而係 hatFaces() 喺帽頂畫嘅十字車線，經 planarUV 投影上曲面。
 * 要睇得出分別，就要連貼圖一齊畫 —— 只畫純色幾何係睇唔到嘅。
 *
 * 限制：呢個工具用 CPU 光柵化 + 最近鄰取樣，冇透視貼圖過濾、冇 mipmap，
 * 所以只能驗「有冇十字、順唔順滑」，唔可以當成 app 截圖。
 */
import * as THREE from 'three';
import { crownGeometry } from '../src/three/hatShape.js';
import { renderSmooth, writePNG } from './game_render.mjs';

/** 由 UV 取樣（u,v ∈ 0..1；v 由下向上，同 CanvasTexture 相反） */
function sampleTex(tex, u, v) {
  const x = Math.min(tex.w - 1, Math.max(0, Math.round(u * (tex.w - 1))));
  const y = Math.min(tex.h - 1, Math.max(0, Math.round((1 - v) * (tex.h - 1))));
  const o = (y * tex.w + x) * 3;
  return [tex.d[o] / 255, tex.d[o + 1] / 255, tex.d[o + 2] / 255];
}

/** 由 hatFaces() 同款規則砌一張「帽冠六面」貼圖（純資料，唔用 canvas） */
export function hatTextures([w, h, d], colour, { band = 0 } = {}) {
  // shade(): 同 pixels.js 一樣，乘暗
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const dark = hex(colour).map((v) => Math.round(v * 0.78));
  const base = hex(colour);
  const PX = 20; // 每 cm 像素
  const mk = (wcm, hcm, draw) => {
    const w0 = Math.max(1, Math.round(wcm * PX));
    const h0 = Math.max(1, Math.round(hcm * PX));
    const buf = new Uint8Array(w0 * h0 * 3);
    for (let i = 0; i < w0 * h0; i++) buf.set(base, i * 3);
    const rect = (x, y, rw, rh, c) => {
      const x0 = Math.max(0, Math.round(x * PX)), x1 = Math.min(w0, Math.round((x + rw) * PX));
      const y0 = Math.max(0, Math.round(y * PX)), y1 = Math.min(h0, Math.round((y + rh) * PX));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) buf.set(c, (yy * w0 + xx) * 3);
    };
    draw(rect);
    return { w: w0, h: h0, d: buf };
  };
  const side = (ww) => (r) => { if (band) r(0, h - band, ww, band, dark); };
  // 次序同 boxFaces 一樣：px, nx, py, ny, pz, nz
  return [
    mk(d, h, side(d)), mk(d, h, side(d)),
    mk(w, d, () => {}), // 帽頂：唔畫十字
    mk(w, d, (r) => r(0, 0, w, d, dark)),
    mk(w, h, side(w)), mk(w, h, side(w)),
  ];
}

/** 幾何 + 貼圖 → 帶逐頂點顏色嘅三角（renderSmooth 食嘅格式） */
function texturedTris(geo, texs) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const out = [];
  for (let i = 0; i < p.count; i += 3) {
    // 同一個三角三個頂點一定喺同一面 group；用質心法線揀面（同 build() 一樣）
    const tri = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    const n = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
    const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const m = Math.max(...ax);
    const f = m === ax[0] ? (n.x > 0 ? 0 : 1) : m === ax[1] ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
    const tex = texs[f];
    const cols = [0, 1, 2].map((k) => sampleTex(tex, uv.getX(i + k), uv.getY(i + k)));
    out.push({ tri, colour: cols[0], colours: cols });
  }
  return out;
}

// 直接執行：出兩張圖（有十字 / 冇十字）
if (import.meta.url === `file://${process.argv[1]}`) {
  const size = [23.2, 9.5, 23.0];
  const geo = crownGeometry(size, 'beret', { segs: 40, rings: 28, squish: 0.55 });
  const tris = texturedTris(geo, hatTextures(size, '#8b2231'));
  writePNG('/tmp/hat-preview.png', renderSmooth(tris, 520, 440, { bg: [0.9, 0.9, 0.9], camZ: 62, fov: 0.95, target: 0, ss: 2, ambient: 0.6 }), 520, 440);
  console.log('寫咗 /tmp/hat-preview.png');
}
