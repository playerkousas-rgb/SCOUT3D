#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 由 planFigure() 嘅部件清單出 PNG 預覽。
//
// 關鍵：同 emit_openscad.mjs 讀**同一份 planFigure()**，所以 .scad 同預覽
// 冇可能唔同步（之前就係各自抄一份，改咗一邊睇唔出）。
//
// 用法：node tools/plan_preview.mjs [--section scout] [--girl] [--style cute|blocky] [--out 前綴]
import { readFileSync } from 'node:fs';
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { planFigure } from './figure_plan.mjs';
import { placeAll } from '../src/three/badgeLayout.js';

const COL = {
  skin: [0.9, 0.72, 0.58],
  shirt: [0.62, 0.58, 0.4],
  shorts: [0.17, 0.31, 0.19],
  sock: [0.16, 0.34, 0.18],
  shoe: [0.09, 0.08, 0.07],
  hat: [0.11, 0.25, 0.17],
  badge: [0.8, 0.68, 0.33],
  base: [0.84, 0.84, 0.86],
  blush: [0.95, 0.6, 0.58],
  white: [0.98, 0.98, 0.98],
  pupil: [0.08, 0.06, 0.04],
  brow: [0.16, 0.11, 0.08],
  mouth: [0.55, 0.22, 0.22],
  hair: [0.27, 0.18, 0.13],
};

const args = process.argv.slice(2);
const val = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const SECTION = val('--section', 'scout');
const GENDER = args.includes('--girl') ? 'girl' : 'boy';
const STYLE = val('--style', 'cute');
const OUT = val('--out', `tools/out/plan-${SECTION}-${GENDER}-${STYLE}`);

const rules = JSON.parse(readFileSync(new URL(`../src/data/${SECTION}_rules_v1.0.json`, import.meta.url), 'utf8'));
const badges = placeAll(rules, GENDER);
const plan = planFigure(SECTION, GENDER, { style: STYLE, badges });

const tris = [];
const M = () => new THREE.Matrix4();

/**
 * rotZ 有兩種意思，一定要分清楚：
 *  - p.pivotY 有定義 → A-pose：繞膊頭（pivotY）轉，成條手臂一齊擺
 *  - 冇 pivotY → 原地自轉（眉毛斜角之類）
 * 之前兩者都用 pivotY ?? 0 → 眉毛繞 y=0 轉，飛到膊頭出面。
 */
function poseMat(p) {
  const base = M();
  if (!p.rotZ) return base;
  if (p.pivotY !== undefined) {
    base.multiply(M().makeTranslation(p.x ?? 0, p.pivotY, p.z ?? 0));
    base.multiply(M().makeRotationZ((p.rotZ * Math.PI) / 180));
    base.multiply(M().makeTranslation(-(p.x ?? 0), -p.pivotY, -(p.z ?? 0)));
  } else {
    // 原地自轉：先移到自己個位、轉、再移返
    base.multiply(M().makeTranslation(p.x ?? 0, p.y ?? 0, p.z ?? 0));
    base.multiply(M().makeRotationZ((p.rotZ * Math.PI) / 180));
    base.multiply(M().makeTranslation(-(p.x ?? 0), -(p.y ?? 0), -(p.z ?? 0)));
  }
  return base;
}

function push(geo, colour, mat) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [];
    for (let k = 0; k < 3; k++) {
      const v = new THREE.Vector3(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      if (mat) v.applyMatrix4(mat);
      tri.push(v);
    }
    tris.push({ tri, colour: COL[colour] ?? [0.7, 0.7, 0.7] });
  }
}

/** 圓角盒：hull(兩個圓角矩形) 嘅近似 —— 用 lathe 式多邊形擠出最準 */
function roundedBoxGeo(w, hh, d, round) {
  const rr = Math.max(0.02, Math.min(Math.min(w, d) / 2 - 0.02, Math.min(w, Math.min(d, hh)) * 0.5 * round));
  const N = 20;
  const shape = new THREE.Shape();
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pts.push(new THREE.Vector2(Math.sign(ca) * (Math.abs(ca) * (w / 2 - rr) + rr), Math.sign(sa) * (Math.abs(sa) * (d / 2 - rr) + rr)));
  }
  shape.setFromPoints(pts);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, hh - 2 * rr),
    bevelEnabled: true,
    bevelThickness: rr,
    bevelSize: rr * 0.9,
    bevelSegments: 3,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, hh - rr, 0);
  return g;
}

function taperBoxGeo(w0, w1, d0, d1, hh, round) {
  // 兩層圓角矩形 + 側面（用 BufferGeometry 砌）
  const N = 22;
  const ring = (w, d, y) => {
    const rr = Math.max(0.02, Math.min(Math.min(w, d) / 2 - 0.02, Math.min(w, d) * 0.5 * round));
    const out = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      out.push(
        new THREE.Vector3(Math.sign(ca) * (Math.abs(ca) * (w / 2 - rr) + rr), y, Math.sign(sa) * (Math.abs(sa) * (d / 2 - rr) + rr)),
      );
    }
    return out;
  };
  const b = ring(w0, d0, 0);
  const t = ring(w1, d1, hh);
  const verts = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    verts.push(b[i], b[j], t[j], b[i], t[j], t[i]);
    verts.push(new THREE.Vector3(0, 0, 0), b[j], b[i]);
    verts.push(new THREE.Vector3(0, hh, 0), t[i], t[j]);
  }
  const geo = new THREE.BufferGeometry();
  const arr = [];
  for (const v of verts) arr.push(v.x, v.y, v.z);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ---------- 砌 ---------- */
for (const p of plan.parts) {
  const mat = poseMat(p);
  const at = (x, y, z) => mat.clone().multiply(M().makeTranslation(x, y, z));
  switch (p.kind) {
    case 'base':
      push(new THREE.CylinderGeometry(p.r, p.r, p.h, 56, 1), p.colour, at(0, p.y + p.h / 2, 0));
      break;
    case 'shoe':
      push(roundedBoxGeo(p.w, p.h, p.d, p.round), p.colour, at(p.x, p.y, 0));
      break;
    case 'cyl': {
      // dTop 有就用上闊下窄（袖子）
      const rTop = (p.dTop ?? p.d) / 2;
      push(new THREE.CylinderGeometry(rTop, p.d / 2, p.h, 36, 1), p.colour, at(p.x, p.y + p.h / 2, 0));
      break;
    }
    case 'taperbox':
      push(taperBoxGeo(p.w0, p.w1, p.d0, p.d1, p.h, p.round), p.colour, at(p.x, p.y, 0));
      break;
    case 'egg': {
      const g = new THREE.SphereGeometry(p.d / 2, 32, 22);
      g.scale(1, p.sy, p.sz);
      push(g, p.colour, at(p.x, p.y, p.z ?? 0));
      break;
    }
    case 'ellip': {
      const g = new THREE.SphereGeometry(p.d / 2, 24, 16);
      g.scale(p.sx, p.sy, p.sz);
      push(g, p.colour, at(p.x, p.y, p.z ?? 0));
      break;
    }
    case 'eye': {
      // 眼白
      const g = new THREE.SphereGeometry(p.d / 2, 24, 16);
      g.scale(1, 0.9, 0.55);
      push(g, 'white', at(p.x, p.y, p.z));
      // 瞳孔（凹入）
      const q = new THREE.SphereGeometry((p.d * 0.48) / 2, 20, 14);
      q.scale(1, 0.9, 0.65);
      push(q, 'pupil', mat.clone().multiply(M().makeTranslation(p.x, p.y, p.z + p.d * 0.22)));
      break;
    }
    case 'logoEye': {
      // 大黑眼珠（唔要眼白）＋ 一點高光
      const g = new THREE.SphereGeometry(p.d / 2, 26, 18);
      g.scale(1, 1.12, 0.62);
      push(g, 'pupil', at(p.x, p.y, p.z));
      const hl = new THREE.SphereGeometry(p.d * 0.2, 12, 10);
      push(hl, [1, 1, 1], mat.clone().multiply(M().makeTranslation(p.x - p.d * 0.16, p.y + p.d * 0.24, p.z + p.d * 0.3)));
      break;
    }
    case 'smile': {
      // logo 嘅微笑係「兩粒小圓 + 中間一小段」組成的淺笑，唔係一條線
      // 微笑：5 粒細球排成「向下彎」嘅弧，互相重疊 → 睇落一段淺笑
      const N = 11;
      for (let i = 0; i < N; i++) {
        const t = (i / (N - 1)) * 2 - 1;
        const sx = t * p.w * 2.0;
        const sy2 = (1 - t * t) * p.w * 0.62;
        push(new THREE.SphereGeometry(p.w * 0.55, 10, 8), 'mouth', mat.clone().multiply(M().makeTranslation(sx, p.y + sy2, p.z)));
      }
      break;
    }
    case 'tuft': {
      const g = new THREE.SphereGeometry(p.d / 2, 18, 14);
      g.scale(1, p.sy, p.sz);
      let m2 = at(p.x, p.y, p.z);
      if (p.tiltZ) m2 = m2.multiply(M().makeRotationZ((p.tiltZ * Math.PI) / 180));
      push(g, p.colour ?? 'hair', m2);
      break;
    }
    case 'hairCap': {
      const g = new THREE.SphereGeometry(p.d / 2, 30, 20);
      g.scale(1, p.sy, p.sz);
      let m2 = at(p.x, p.y, p.z);
      if (p.tilt) m2 = m2.multiply(M().makeRotationX((p.tilt * Math.PI) / 180));
      push(g, p.colour ?? 'hair', m2);
      break;
    }
    case 'brow':
      push(roundedBoxGeo(p.w, p.hh, p.d, 1), 'brow', at(p.x, p.y, p.z));
      break;
    case 'nose':
      push(new THREE.ConeGeometry(1.0, 1.4, 20, 1).rotateX(Math.PI / 2), p.colour ?? 'skin', at(0, p.y, p.z + 0.7));
      break;
    case 'mouth': {
      const g = new THREE.CylinderGeometry(1.0, 1.0, 0.5, 20, 1);
      g.scale(1.7, 1, 1);
      g.rotateX(Math.PI / 2);
      push(g, 'mouth', at(0, p.y, p.z + 0.25));
      break;
    }
    case 'hat':
      push(new THREE.CylinderGeometry(p.bandD / 2, p.bandD / 2, 2.0, 48, 1), p.colour, at(0, p.y + 1.0, p.z));
      push(new THREE.CylinderGeometry(p.crownD2 / 2, p.crownD1 / 2, p.crownH, 48, 1), p.colour, at(0, p.y + 1.9 + p.crownH / 2, p.z));
      break;
    case 'necker':
      // 領圈：環面（簡化成圓柱箍）
      push(new THREE.CylinderGeometry(p.d / 2, p.d / 2, p.h, 48, 1), p.colour, at(0, p.y + p.h / 2, 0));
      break;
    case 'neckerTail': {
      const s = new THREE.Shape();
      s.setFromPoints([new THREE.Vector2(-p.w, 0), new THREE.Vector2(p.w, 0), new THREE.Vector2(0, -p.h)]);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false });
      push(g, p.colour, at(0, p.y, p.z));
      break;
    }
    case 'badgeCircle': {
      const g = new THREE.CylinderGeometry(Math.min(p.w, p.h) / 2, Math.min(p.w, p.h) / 2, 0.16, 28, 1);
      g.rotateX(Math.PI / 2);
      push(g, p.colour, at(p.x, p.y, p.z));
      break;
    }
    case 'badgeRect':
      push(roundedBoxGeo(p.w, 0.16, p.h, 0.5), p.colour, at(p.x, p.y, p.z + 0.08));
      break;
    default:
      break;
  }
}

/* ---------- 出圖 ---------- */
mkdirSync('tools/out', { recursive: true });
let maxY = 0;
for (const { tri } of tris) for (const v of tri) maxY = Math.max(maxY, v.y);

const W = 560;
const H = 860;
const front = render(tris, W, H, { camZ: 420, fov: 0.92, target: maxY * 0.52 });
writeFileSync(`${OUT}-front.png`, encodePNG(front, W, H));

const side = tris.map(({ tri, colour }) => ({
  colour,
  tri: tri.map((v) => new THREE.Vector3(v.x, v.y, v.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)),
}));
writeFileSync(`${OUT}-side.png`, encodePNG(render(side, W, H, { camZ: 420, fov: 0.92, target: maxY * 0.52 }), W, H));

const headTris = tris.filter(({ tri }) => tri.some((v) => v.y > maxY * 0.76));
writeFileSync(`${OUT}-head.png`, encodePNG(render(headTris, 460, 460, { camZ: 130, fov: 0.6, target: maxY * 0.885 }), 460, 460));

console.log(`${OUT}-front.png / -side.png / -head.png（${tris.length} 三角、${plan.height} cm、${STYLE} 風）`);
