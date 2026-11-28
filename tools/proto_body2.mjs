#!/usr/bin/env node
// 原型 v2：真人比例曲面（肌肉線條 + 立體帽）。只用嚟出圖對比，唔入 app。
import * as THREE from 'three';
import { C, loft, ellipsoid, tube, render } from './proto_body.mjs';

/** 錐形四肢：由 p0 到 p1，兩端半徑唔同（圓頭） */
export function limb(p0, p1, r0, r1, colour, segs = 24) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const m = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  const out = [];
  const rows = 8;
  const P = (k, t, extra) => {
    const y = -len / 2 + k * len;
    const kk = k;
    const r = r0 + (r1 - r0) * kk;
    const bulge = Math.sin(Math.PI * kk) * extra;
    return new THREE.Vector3((r + bulge) * Math.cos(t), y, (r + bulge) * Math.sin(t)).applyMatrix4(m);
  };
  // 側面用圓，前後略扁（肌肉）
  for (let k = 0; k < rows; k++) {
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
      const k0 = k / rows, k1 = (k + 1) / rows;
      const a1 = P(k0, t0, 0), b1 = P(k0, t1, 0), c1 = P(k1, t0, 0), d1 = P(k1, t1, 0);
      out.push({ tri: [a1, c1, b1], colour }, { tri: [b1, c1, d1], colour });
    }
  }
  // 圓頭
  for (const [end, r] of [[a, r0], [b, r1]]) {
    const centre = end.clone();
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * Math.PI * 2, t1 = ((j + 1) / segs) * Math.PI * 2;
      const u = new THREE.Vector3(Math.cos(t0), 0, Math.sin(t0)).applyQuaternion(quat).multiplyScalar(r).add(centre);
      const v = new THREE.Vector3(Math.cos(t1), 0, Math.sin(t1)).applyQuaternion(quat).multiplyScalar(r).add(centre);
      out.push({ tri: [centre, u, v], colour });
    }
  }
  return out;
}

/** 任意位置嘅超橢圓放樣（可以整份平移到 x0） */
export function loftAt(rings, segs, colour, x0 = 0, z0 = 0) {
  return loft(rings, segs, colour).map(({ tri, colour: c }) => ({
    colour: c,
    tri: tri.map((v) => new THREE.Vector3(v.x + x0, v.y, v.z + z0)),
  }));
}

/** 圓滑鞋（前後收圓嘅扁橢球） */
const shoe = (x, colour) => ellipsoid(x, 3.6, 3.4, 5.2, 3.6, 10.2, colour);

/** 真人比例人物（155 cm 童軍） */
export function realisticFigure() {
  const t = [];
  /* ---- 頭 ---- */
  t.push(...loft([
    { y: 132.0, a: 3.2, b: 3.8, n: 2.0 },   // 下巴
    { y: 134.0, a: 5.2, b: 6.0, n: 2.1 },
    { y: 136.0, a: 6.6, b: 7.4, n: 2.1 },   // 腮
    { y: 139.0, a: 7.8, b: 8.8, n: 2.1 },
    { y: 142.0, a: 8.5, b: 9.4, n: 2.1 },
    { y: 146.0, a: 8.9, b: 9.8, n: 2.1 },
    { y: 150.0, a: 8.7, b: 9.6, n: 2.1 },
    { y: 153.0, a: 7.4, b: 8.2, n: 2.1 },
    { y: 154.6, a: 4.0, b: 4.6, n: 2.1 },
  ], 44, C.skin));
  // 耳
  for (const s2 of [-1, 1]) t.push(...ellipsoid(s2 * 8.6, 143.0, -0.4, 1.1, 2.0, 1.4, C.skin));
  // 鼻
  t.push(...ellipsoid(0, 142.6, 9.4, 1.2, 1.9, 1.3, C.skin));
  // 眼（連上眼線）
  for (const s2 of [-1, 1]) {
    t.push(...ellipsoid(s2 * 3.5, 145.0, 8.9, 1.5, 1.0, 0.7, [1, 1, 1]));
    t.push(...ellipsoid(s2 * 3.5, 145.0, 9.2, 0.85, 0.85, 0.5, C.eye));
    t.push(...ellipsoid(s2 * 3.5, 146.0, 9.0, 1.6, 0.35, 0.5, C.hair));
    t.push(...ellipsoid(s2 * 3.5, 148.0, 8.7, 1.9, 0.45, 0.5, C.hair)); // 眉
  }
  t.push(...ellipsoid(0, 139.2, 8.6, 2.0, 0.5, 0.6, C.mouth));
  /* ---- 頭髮（貼頭殼嘅殼） ---- */
  t.push(...loft([
    { y: 147.5, a: 9.1, b: 10.0, n: 2.1 },
    { y: 150.0, a: 9.3, b: 10.2, n: 2.1 },
    { y: 153.2, a: 8.2, b: 9.0, n: 2.1 },
    { y: 155.0, a: 4.6, b: 5.2, n: 2.1 },
  ], 44, C.hair, { capBot: false, capTop: true }));
  // 前額瀏海（一小片）
  t.push(...loft([
    { y: 149.5, a: 9.0, b: 10.1, n: 2.1 },
    { y: 150.6, a: 9.05, b: 10.15, n: 2.1 },
  ], 44, C.hair, { capBot: false, capTop: false }));
  /* ---- 頸 ---- */
  t.push(...tube(126.4, 133.2, 3.5, 3.0, C.skin));
  /* ---- 上身（恤衫）：肩斜、胸、腰收、衫腳 ---- */
  t.push(...loft([
    { y: 76.0, a: 13.8, b: 8.4, n: 2.7 },
    { y: 88.0, a: 13.4, b: 8.2, n: 2.7 },
    { y: 98.0, a: 14.2, b: 8.8, n: 2.6 },
    { y: 108.0, a: 15.4, b: 9.6, n: 2.5 },
    { y: 118.0, a: 16.6, b: 9.9, n: 2.4 },
    { y: 124.0, a: 17.4, b: 9.7, n: 2.3 },
    { y: 125.0, a: 15.2, b: 9.0, n: 2.2 },
    { y: 127.2, a: 11.6, b: 7.0, n: 2.2 },
  ], 56, C.shirt));
  /* ---- 肩：用兩個圓潤嘅「膊頭蓋」同衫身融合（唔好凸出成肩章） ---- */
  for (const s2 of [-1, 1]) {
    t.push(...loft([
      { y: 118.0, a: 3.6, b: 5.0, n: 2.2 },
      { y: 121.5, a: 4.3, b: 5.6, n: 2.2 },
      { y: 124.2, a: 4.0, b: 5.2, n: 2.2 },
      { y: 125.6, a: 2.8, b: 3.8, n: 2.2 },
    ], 24, C.shirt).map(({ tri, colour }) => ({ colour, tri: tri.map((v) => new THREE.Vector3(v.x + s2 * 15.2, v.y, v.z)) })));
  }
  /* ---- 手：上臂（短袖）→ 肘 → 前臂 → 手 ---- */
  for (const s2 of [-1, 1]) {
    const shoulder = [s2 * 17.6, 122.6, 0];
    const elbow = [s2 * 19.6, 100.0, 1.6];
    const wrist = [s2 * 20.4, 83.0, 2.8];
    t.push(...limb(shoulder, [s2 * 19.0, 107.0, 1.1], 4.9, 4.4, C.shirt)); // 短袖（袖口喺上臂中段）
    t.push(...limb([s2 * 19.1, 107.5, 1.15], elbow, 3.5, 3.1, C.skin));    // 上臂皮膚
    t.push(...limb(elbow, wrist, 3.2, 2.4, C.skin));                        // 前臂
    t.push(...ellipsoid(s2 * 20.6, 79.6, 3.4, 2.1, 3.1, 1.7, C.skin));      // 手掌
    t.push(...ellipsoid(s2 * 19.2, 80.0, 3.6, 0.9, 1.7, 0.9, C.skin));      // 拇指
  }
  /* ---- 短褲 ---- */
  t.push(...loft([
    { y: 56.0, a: 12.6, b: 8.2, n: 2.5 },
    { y: 64.0, a: 14.4, b: 9.2, n: 2.5 },
    { y: 72.0, a: 14.6, b: 9.0, n: 2.6 },
    { y: 78.0, a: 13.9, b: 8.6, n: 2.7 },
  ], 48, C.shorts));
  /* ---- 腿：大腿 → 膝 → 小腿肚 → 腳踝 → 鞋 ---- */
  for (const s2 of [-1, 1]) {
    const hip = [s2 * 7.4, 62.0, 0];
    const hem = [s2 * 7.3, 52.0, 0.4];
    const knee = [s2 * 7.2, 30.0, 0.6];
    const ankle = [s2 * 7.2, 8.0, 0.4];
    t.push(...limb(hip, hem, 5.8, 5.2, C.shorts));                 // 短褲腳（到膝上）
    t.push(...limb(hem, [s2 * 7.2, 33.0, 0.6], 4.4, 4.0, C.skin));  // 大腿下半
    t.push(...limb([s2 * 7.2, 33.0, 0.6], [s2 * 7.2, 25.0, 0.5], 4.0, 4.2, C.skin)); // 膝
    t.push(...limb([s2 * 7.2, 25.0, 0.5], ankle, 4.2, 2.6, C.sock));  // 小腿（長襪）
    t.push(...limb([s2 * 7.2, 24.0, 0.45], [s2 * 7.2, 17.0, 0.3], 4.35, 3.6, C.sock)); // 小腿肚
    t.push(...shoe(s2 * 7.2, C.shoe));
  }
  /* ---- 恤衫領 ---- */
  t.push(...loft([
    { y: 124.6, a: 6.4, b: 5.2, n: 2.2 },
    { y: 127.0, a: 6.0, b: 4.8, n: 2.2 },
  ], 32, C.shirt, { capBot: false, capTop: false }));
  /* ---- 旅巾（圍住頸、前面交叉） ---- */
  t.push(...loft([
    { y: 122.4, a: 6.4, b: 6.8, n: 2.1 },
    { y: 126.6, a: 7.4, b: 7.8, n: 2.1 },
    { y: 129.4, a: 6.2, b: 6.6, n: 2.1 },
  ], 36, C.necker));
  return t;
}

/** 立體軟帽（童軍深綠軟帽）：帽冠蓬起、帽邊黑膠帶、微微側 — 唔再係一塊扁片 */
export function beret({ tilt = true } = {}) {
  const crown = [
    { y: 148.6, a: 10.9, b: 11.5, n: 2.15 },
    { y: 150.2, a: 11.5, b: 12.1, n: 2.15 },
    { y: 152.8, a: 12.2, b: 12.8, n: 2.15 },
    { y: 155.6, a: 11.6, b: 12.2, n: 2.15 },
    { y: 157.8, a: 8.6, b: 9.2, n: 2.15 },
    { y: 159.0, a: 3.6, b: 3.9, n: 2.15 },
  ];
  const out = loft(crown, 52, C.beret, { capBot: false });
  const band = loft([{ y: 147.8, a: 10.6, b: 11.2, n: 2.15 }, { y: 149.0, a: 10.8, b: 11.4, n: 2.15 }], 52, C.band, { capBot: false, capTop: false });
  // 帽章（金色圓片）
  const badge = ellipsoid(0, 152.2, 12.5, 1.5, 1.5, 0.35, [0.85, 0.72, 0.35]);
  const shift = (list, dx, dy) => list.map(({ tri, colour }) => ({ colour, tri: tri.map((v) => new THREE.Vector3(v.x + dx, v.y + dy, v.z)) }));
  // 側向右（-x）同微微前傾
  const rot = (list) => list.map(({ tri, colour }) => ({
    colour,
    tri: tri.map((v) => {
      if (!tilt) return v;
      const pivot = new THREE.Vector3(0, 148.0, 0);
      const p = v.clone().sub(pivot);
      const q = p.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.13).applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.05);
      return q.add(pivot).add(new THREE.Vector3(-1.1, 0, 0));
    }),
  }));
  return [...rot(out), ...rot(band), ...rot(shift(badge, 0, 0))];
}
