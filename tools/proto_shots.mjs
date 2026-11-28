#!/usr/bin/env node
// 出三張對比圖：① 現時方塊（扁帽）② 方塊 + 立體帽 ③ 真人比例曲面 + 立體帽
import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';
import { C, loft, ellipsoid, tube, render, encodePNG } from './proto_body.mjs';

const OUT = 'tools/out';
mkdirSync(OUT, { recursive: true });

/* ---------- ① 現時：方塊 + 扁帽 ---------- */
function blocky() {
  const t = [];
  const box = (cx, cy, cz, w, h, d, colour) => {
    const g = new THREE.BoxGeometry(w, h, d);
    t.push(...tri(g, colour, cx, cy, cz));
  };
  const tri = (g, colour, cx, cy, cz) => {
    const p = g.attributes.position, out = [];
    for (let i = 0; i < p.count; i += 3) {
      out.push({ tri: [0,1,2].map(k => new THREE.Vector3(p.getX(i+k)+cx, p.getY(i+k)+cy, p.getZ(i+k)+cz)), colour });
    }
    return out;
  };
  // 155 cm 童軍（沿用 body.js 嘅 cm 數字，粗略）
  box(0, 143, 0, 20, 23, 21, C.skin);            // 頭
  box(0, 129, 0, 9.5, 4, 9.5, C.skin);           // 頸
  box(0, 102, 0, 31, 50, 17, C.shirt);           // 上身
  box(-19.5, 89, 0, 8, 26, 8, C.shirt);          // 左上臂（袖）
  box(19.5, 89, 0, 8, 26, 8, C.shirt);
  box(-19.5, 72, 0, 7, 21, 7, C.skin);           // 前臂
  box(19.5, 72, 0, 7, 21, 7, C.skin);
  box(0, 60, 0, 32, 26, 18, C.shorts);           // 短褲
  box(-8.6, 30, 0, 10, 30, 10, C.skin);
  box(8.6, 30, 0, 10, 30, 10, C.skin);
  box(-8.6, 12, 0, 9, 20, 9, C.sock);            // 長襪
  box(8.6, 12, 0, 9, 20, 9, C.sock);
  box(0, 154, 0, 23.5, 3.6, 24, C.beret);        // 扁帽冠（0.8 厚嘅邊就係「扁扁」）
  box(0, 156, 0, 21, 0.8, 24, C.band);           // 帽簷
  box(0, 120, 4, 4, 8, 2, C.necker);
  return t;
}

/* ---------- ② 方塊 + 立體帽（只改帽） ---------- */
function blocky3DHat() {
  const t = blocky().filter((x) => x.colour !== C.beret && x.colour !== C.band);
  t.push(...loft([
    { y: 150.5, a: 10.6, b: 11.2, n: 2.2 },
    { y: 152.0, a: 10.9, b: 11.5, n: 2.2 },
    { y: 154.5, a: 11.4, b: 12.0, n: 2.2 },
    { y: 156.5, a: 11.0, b: 11.6, n: 2.2 },
    { y: 157.6, a: 8.4, b: 8.8, n: 2.2 },
    { y: 158.0, a: 4.2, b: 4.4, n: 2.2 },
  ], 48, C.beret));
  // 軟帽微微側向右（-x）同前低後高，用一個薄嘅黑膠邊代表
  t.push(...loft([{ y: 149.8, a: 10.5, b: 11.0, n: 2.2 }, { y: 150.6, a: 10.6, b: 11.1, n: 2.2 }], 48, C.band));
  return t;
}

/* ---------- ③ 真人比例曲面 ---------- */
function smoothFigure() {
  const t = [];
  // 頭：橢圓（下巴收窄）
  t.push(...loft([
    { y: 131.5, a: 4.0, b: 4.6, n: 2.1 },
    { y: 133.5, a: 6.0, b: 7.0, n: 2.1 },
    { y: 136.5, a: 7.6, b: 8.6, n: 2.1 },
    { y: 140.0, a: 8.6, b: 9.6, n: 2.1 },
    { y: 145.0, a: 9.0, b: 10.0, n: 2.1 },
    { y: 150.0, a: 8.4, b: 9.2, n: 2.1 },
    { y: 153.2, a: 6.3, b: 7.0, n: 2.1 },
    { y: 154.4, a: 3.2, b: 3.6, n: 2.1 },
  ], 48, C.skin));
  // 頸
  t.push(...tube(127.2, 133.0, 3.4, 3.1, C.skin));
  // 上身：肩闊、胸、腰收、衫腳
  t.push(...loft([
    { y: 77.0, a: 15.4, b: 9.2, n: 2.6 },
    { y: 90.0, a: 15.0, b: 9.0, n: 2.5 },
    { y: 104.0, a: 15.6, b: 9.6, n: 2.4 },
    { y: 116.0, a: 16.6, b: 10.2, n: 2.4 },
    { y: 124.5, a: 17.2, b: 10.0, n: 2.3 },
    { y: 127.0, a: 14.0, b: 8.0, n: 2.2 },
  ], 56, C.shirt));
  // 肩頭圓：細細粒喺膊頭內側，唔好凸出成個波
  t.push(...ellipsoid(-14.6, 125.2, 0, 4.6, 4.2, 7.0, C.shirt));
  t.push(...ellipsoid(14.6, 125.2, 0, 4.6, 4.2, 7.0, C.shirt));
  // 手臂：上臂（袖）貼住衫身，前臂（皮膚）微微向外／前
  for (const s2 of [-1, 1]) {
    t.push(...tube(124.0, 101.0, 4.5, 3.9, C.shirt, { cx: s2 * 19.0 }));
    t.push(...loft([
      { y: 101.0, a: 3.5, b: 3.5, n: 2.2 },
      { y: 92.0, a: 3.3, b: 3.3, n: 2.2 },
      { y: 82.0, a: 2.9, b: 2.9, n: 2.2 },
      { y: 77.0, a: 2.7, b: 2.7, n: 2.2 },
    ], 28, C.skin).map(({ tri, colour }) => ({ colour, tri: tri.map((v) => new THREE.Vector3(v.x + s2 * 20.2, v.y, v.z + 0.8)) })));
    t.push(...ellipsoid(s2 * 20.4, 73.4, 1.6, 2.5, 3.4, 1.7, C.skin));
  }
  // 短褲（盆骨）
  t.push(...loft([
    { y: 55.0, a: 13.6, b: 8.6, n: 2.4 },
    { y: 62.0, a: 15.6, b: 9.6, n: 2.4 },
    { y: 72.0, a: 15.8, b: 9.4, n: 2.5 },
    { y: 78.0, a: 15.2, b: 9.2, n: 2.6 },
  ], 48, C.shorts));
  // 雙腿
  for (const s of [-1, 1]) {
    t.push(...loft([
      { y: 52.0, a: 5.2, b: 5.4, n: 2.2 },
      { y: 44.0, a: 5.4, b: 5.6, n: 2.2 },
      { y: 34.0, a: 4.4, b: 4.8, n: 2.2 },
      { y: 26.0, a: 4.0, b: 4.2, n: 2.2 },
    ], 32, C.skin).map(({ tri, colour }) => ({ colour, tri: tri.map((v) => new THREE.Vector3(v.x + s * 7.6, v.y, v.z)) })));
    t.push(...loft([
      { y: 26.5, a: 4.4, b: 4.6, n: 2.2 },
      { y: 18.0, a: 4.5, b: 4.7, n: 2.2 },
      { y: 6.0, a: 3.9, b: 4.1, n: 2.2 },
    ], 32, C.sock).map(({ tri, colour }) => ({ colour, tri: tri.map((v) => new THREE.Vector3(v.x + s * 7.6, v.y, v.z)) })));
    t.push(...ellipsoid(s * 7.6, 3.2, 2.2, 4.4, 3.2, 8.6, C.shoe));
  }
  // 立體軟帽：帽冠有蓬起、帽邊薄黑膠邊；帽尖微微側向右
  t.push(...loft([
    { y: 149.6, a: 10.7, b: 11.3, n: 2.2 },
    { y: 151.0, a: 11.1, b: 11.7, n: 2.2 },
    { y: 153.6, a: 11.8, b: 12.4, n: 2.2 },
    { y: 156.4, a: 11.2, b: 11.8, n: 2.2 },
    { y: 158.2, a: 7.6, b: 8.0, n: 2.2 },
    { y: 159.0, a: 3.0, b: 3.2, n: 2.2 },
  ], 48, C.beret));
  t.push(...loft([{ y: 148.9, a: 10.6, b: 11.2, n: 2.2 }, { y: 149.8, a: 10.7, b: 11.3, n: 2.2 }], 48, C.band));
  // 眼、眉、嘴（簡單球／橢球）
  for (const s of [-1, 1]) {
    t.push(...ellipsoid(s * 3.4, 145.6, 9.2, 1.5, 1.1, 0.7, C.eye));
    t.push(...ellipsoid(s * 3.4, 147.4, 9.1, 1.9, 0.5, 0.5, C.hair));
  }
  t.push(...ellipsoid(0, 140.6, 9.3, 2.2, 0.55, 0.6, C.mouth));
  // 鼻
  t.push(...ellipsoid(0, 144.0, 9.8, 1.1, 1.6, 1.1, C.skin));
  // 旅巾
  t.push(...loft([
    { y: 122.0, a: 6.6, b: 7.2, n: 2.2 },
    { y: 126.0, a: 7.6, b: 8.0, n: 2.2 },
  ], 32, C.necker));
  return t;
}

const W = 520, H = 780;
const shots = [
  ['① 現時：方塊 + 扁帽', blocky()],
  ['② 方塊 + 立體帽', blocky3DHat()],
  ['③ 真人比例曲面 + 立體帽', smoothFigure()],
];
const imgs = shots.map(([name, tris]) => {
  const img = render(tris, W, H, { target: 78 });
  writeFileSync(`${OUT}/${name.replace(/[^\w\u4e00-\u9fff]/g, '')}.png`, encodePNG(img, W, H));
  return { name, img };
});
// 併成一張（三張並排）
const totalW = W * imgs.length;
const comb = new Float32Array(totalW * H * 3).fill(1);
imgs.forEach(({ img }, i) => {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    for (let k = 0; k < 3; k++) comb[(y * totalW + i * W + x) * 3 + k] = img[(y * W + x) * 3 + k];
  }
});
writeFileSync(`${OUT}/compare.png`, encodePNG(comb, totalW, H));
console.log('出圖：', shots.map((s) => s[0]).join(' | '));
console.log('檔案：tools/out/compare.png');
