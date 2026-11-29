// SCOUT3D v1.0 · © SCOUT SYSTEM
// 用 app **真正嘅幾何函數**（src/three/look.js）出圖，唔再自己另砌一套。
//
// 目的：之前嘅原型（tools/proto_body2.mjs）係手寫幾何，同 app 實際 render 脫節，
// 所以「改咗幾多」睇唔出。呢個工具直接 import smoothBox()／partShape()，
// 出嚟嘅圖就係 app 喺「流線」模式真正畫嘅形狀。
//
// 用法：node tools/render_app_geometry.mjs [--look smooth|detailed|simple] [--section cub]
import * as THREE from 'three';
import { smoothBox, partShape, roundedBox, plainBox } from '../src/three/look.js';
import { sculptBox } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';

/** 由 three geometry 抽三角（含世界座標偏移） */
function tris(geo, colour, offset = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const out = [];
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k) + offset[0], p.getY(i + k) + offset[1], p.getZ(i + k) + offset[2]));
    out.push({ tri: t, colour });
  }
  return out;
}

/** 用同一個 Box 邏輯揀幾何（對應 Blocky.jsx 嘅 Box） */
function boxGeo(LOOK, part, [w, h, d], taper = 1) {
  if (LOOK === 'figure') return sculptBox(w, h, d, { part: part ?? 'limb', taper });
  if (LOOK === 'smooth') return smoothBox(w, h, d, { ...partShape(part, w, h, d), taper });
  if (LOOK === 'detailed') return roundedBox(w, h, d, taper, 0.6);
  return plainBox(w, h, d);
}

export function buildScene(LOOK, SECTION) {
  const B = BODIES[SECTION].boy;
  const h = B.head,
    t = B.torso,
    n = B.neck;
  const shirt = [0.62, 0.58, 0.4]; // 杏色
  const skin = [0.86, 0.68, 0.54];
  const shorts = [0.16, 0.3, 0.18]; // 深綠
  const sock = [0.16, 0.34, 0.18];
  const shoe = [0.09, 0.08, 0.07];

  const out = [];
  // 頭
  out.push(...tris(boxGeo(LOOK, 'head', [h.w, h.h, h.d]), skin, [0, h.y + h.h / 2, h.z]));
  // 頸
  out.push(...tris(boxGeo(LOOK, 'neck', [n.w, n.h, n.d]), skin, [0, n.y + n.h / 2, 0]));
  // 上身（t.w 由 body.js 提供？冇就按肩闊估算）
  const tw = t.w;
  out.push(...tris(boxGeo(LOOK, 'torso', [tw, t.h, t.d]), shirt, [0, t.y + t.h / 2, 0]));

  // 手：上臂 + 前臂（Blocky 用 limb）
  const armX = tw / 2 + B.upperArm.w / 2 + 0.3;
  for (const s of [1, -1]) {
    const ua = B.upperArm,
      la = B.lowerArm;
    const shoulder = t.y + t.h - 1;
    out.push(...tris(boxGeo(LOOK, 'limb', [ua.w, ua.h, ua.d]), skin, [s * armX, shoulder - ua.h / 2, 0]));
    out.push(...tris(boxGeo(LOOK, 'limb', [la.w, la.h, la.d]), skin, [s * (armX - 0.1), shoulder - ua.h - la.h / 2, 0]));
  }

  // 腳：大腿 + 小腿 + 鞋
  const leg = B.leg;
  for (const s of [1, -1]) {
    const lx = s * (leg.w / 2 + leg.gap / 2);
      out.push(...tris(boxGeo(LOOK, 'limb', [leg.w, 18, leg.d]), shorts, [lx, leg.top - 9, 0]));
    out.push(...tris(boxGeo(LOOK, 'limb', [leg.w * 0.86, 20, leg.d * 0.86]), skin, [lx, leg.top - 18 - 10, 0]));
    out.push(...tris(boxGeo(LOOK, 'limb', [leg.w * 0.9, 12, leg.d * 0.9]), sock, [lx, 12, 0]));
    out.push(...tris(boxGeo(LOOK, 'shoe', [B.shoe.w, B.shoe.h, B.shoe.d]), shoe, [lx, B.shoe.h / 2, B.shoe.z]));
  }

  return { tris: out, height: B.height };
}
