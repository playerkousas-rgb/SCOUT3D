#!/usr/bin/env node
// 原型：方塊人 vs 真人比例曲面（只出圖，唔入 app）— 用嚟回答「會唔會真係似人」
// 寫法：純 three.js 幾何 + 自製 z-buffer 光柵化 → PNG（零新 dependency）
import * as THREE from 'three';
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

/* ---------- 幾何 ---------- */
const C = {
  skin: [0.94, 0.78, 0.64], hair: [0.16, 0.11, 0.09], shirt: [0.72, 0.64, 0.47],
  shorts: [0.15, 0.33, 0.24], sock: [0.18, 0.32, 0.22], shoe: [0.10, 0.09, 0.09],
  beret: [0.10, 0.20, 0.14], band: [0.06, 0.06, 0.06], eye: [0.12, 0.10, 0.09],
  mouth: [0.55, 0.28, 0.25], necker: [0.18, 0.49, 0.31], gray: [0.45, 0.45, 0.45],
};

function meshFrom(geo, colour, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const arr = [];
  for (let i = 0; i < p.count; i += 3) {
    const tri = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    if (matrix) tri.forEach((v) => v.applyMatrix4(matrix));
    arr.push({ tri, colour });
  }
  return arr;
}

/** 超橢圓截面放樣：rings = [{y, a, b, n}]（a=x半闊, b=z半厚, n=超橢圓指數） */
function loft(rings, segs = 48, colour, { capTop = true, capBot = true } = {}) {
  const out = [];
  const P = (r, t) => {
    const c = Math.cos(t), s = Math.sin(t);
    const x = r.a * Math.sign(c) * Math.pow(Math.abs(c), 2 / r.n);
    const z = r.b * Math.sign(s) * Math.pow(Math.abs(s), 2 / r.n);
    return new THREE.Vector3(x, r.y, z);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
      const a = P(rings[i], t0), b = P(rings[i], t1), c = P(rings[i + 1], t0), d = P(rings[i + 1], t1);
      out.push({ tri: [a, c, b], colour }, { tri: [b, c, d], colour });
    }
  }
  const addCap = (r, up) => {
    const centre = new THREE.Vector3(0, r.y, 0);
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
      const a = P(r, t0), b = P(r, t1);
      out.push({ tri: up ? [centre, a, b] : [centre, b, a], colour });
    }
  };
  if (capTop) addCap(rings[rings.length - 1], true);
  if (capBot) addCap(rings[0], false);
  return out;
}

/** 橢球（頭、帽冠） */
function ellipsoid(cx, cy, cz, rx, ry, rz, colour, { t0 = 0, t1 = Math.PI, segs = 40, rings = 24 } = {}) {
  const g = new THREE.SphereGeometry(1, segs, rings, 0, Math.PI * 2, t0, t1 - t0);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion(), new THREE.Vector3(rx, ry, rz));
  return meshFrom(g, colour, m);
}

/** 圓台（頸、四肢、帽邊用） */
function tube(y0, y1, r0, r1, colour, { cz = 0, rx0 = r0, rx1 = r1, segs = 32 } = {}) {
  const out = [];
  const P = (y, rx, rz, t) => new THREE.Vector3(rx * Math.cos(t), y, cz + rz * Math.sin(t));
  for (let j = 0; j < segs; j++) {
    const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
    const a = P(y0, rx0, r0, t0), b = P(y0, rx0, r0, t1), c = P(y1, rx1, r1, t0), d = P(y1, rx1, r1, t1);
    out.push({ tri: [a, c, b], colour }, { tri: [b, c, d], colour });
  }
  const cap = (y, rx, rz, up) => {
    const centre = new THREE.Vector3(0, y, cz);
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
      out.push({ tri: up ? [centre, P(y, rx, rz, t0), P(y, rx, rz, t1)] : [centre, P(y, rx, rz, t1), P(y, rx, rz, t0)], colour });
    }
  };
  cap(y1, rx1, r1, true);
  return out;
}

/* ---------- 光柵化 ---------- */
function render(tris, W, H, { bg = [0.93, 0.94, 0.95], camZ = 340, fov = 1.0, target = 78 } = {}) {
  const img = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) img.set(bg, i * 3);
  const depth = new Float32Array(W * H).fill(Infinity);
  const L = new THREE.Vector3(-0.45, 0.75, 0.5).normalize();
  const focal = H / (2 * Math.tan(fov / 2));
  const proj = (v) => {
    const z = camZ - v.z;
    return [W / 2 + (v.x * focal) / z, H / 2 - ((v.y - target) * focal) / z, z];
  };
  for (const { tri, colour } of tris) {
    const n = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
    if (n.lengthSq() === 0) continue;
    n.normalize();
    const centre = tri[0].clone().add(tri[1]).add(tri[2]).multiplyScalar(1 / 3);
    const view = new THREE.Vector3(0, 0, camZ).sub(centre).normalize();
    if (n.dot(view) < 0) n.negate();
    const lum = 0.42 + 0.58 * Math.max(0, n.dot(L));
    const spec = Math.pow(Math.max(0, n.dot(new THREE.Vector3(-0.3, 0.5, 0.8).normalize())), 24) * 0.25;
    const col = colour.map((c) => Math.min(1, c * lum + spec));
    const p = tri.map(proj);
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    const edge = (a, b, px, py) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    const area = edge(p[0], p[1], p[2][0], p[2][1]);
    if (Math.abs(area) < 1e-9) continue;
    const sign = area > 0 ? 1 : -1;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const e0 = edge(p[1], p[2], px, py) * sign;
        const e1 = edge(p[2], p[0], px, py) * sign;
        const e2 = edge(p[0], p[1], px, py) * sign;
        if (e0 < 0 || e1 < 0 || e2 < 0) continue;
        const sum = e0 + e1 + e2;
        const i = y * W + x;
        const z = (e0 * p[0][2] + e1 * p[1][2] + e2 * p[2][2]) / sum;
        if (z < depth[i]) {
          depth[i] = z;
          img.set(col, i * 3);
        }
      }
    }
  }
  return img;
}

/* ---------- PNG ---------- */
function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function encodePNG(img, W, H) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      for (let k = 0; k < 3; k++) raw[y * (W * 3 + 1) + 1 + x * 3 + k] = Math.round(Math.min(1, Math.max(0, img[(y * W + x) * 3 + k])) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

export { C, loft, ellipsoid, tube, meshFrom, render, encodePNG, crc32, chunk };
