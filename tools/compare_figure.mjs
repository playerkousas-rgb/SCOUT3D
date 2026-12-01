// SCOUT3D v1.0 · © SCOUT SYSTEM
// 三欄對比：流線（現時 app）｜人物（新曲面）｜純方塊。全部用 app 真正嘅幾何函數。
// 用法：node tools/compare_figure.mjs [cub]
import { writeFileSync, mkdirSync } from 'node:fs';
import { render, encodePNG } from './proto_body.mjs';
import { buildScene } from './render_app_geometry.mjs';

const SECTION = process.argv[2] ?? 'cub';
const ZOOM = process.argv.includes('--head');
const LOOKS = [
  ['smooth', '流線（現時）'],
  ['figure', '人物（新曲面）'],
  ['simple', '簡約（方塊）'],
];

const W = 460,
  H = 760;
const results = LOOKS.map(([look]) => buildScene(look, SECTION));
const height = results[0].height;

// 逐個 render，再橫向併埋
const imgs = results.map(({ tris }) =>
  ZOOM
    ? render(tris, W, H, { camZ: 132, fov: 0.95, target: height - 16 }) // 頭＋帽近鏡
    : render(tris, W, H, { camZ: 330, fov: 0.92, target: height * 0.52 }),
);

const GAP = 10;
const OW = W * imgs.length + GAP * (imgs.length - 1);
const out = new Float32Array(OW * H * 3).fill(1);
for (let k = 0; k < imgs.length; k++) {
  const ox = k * (W + GAP);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 3,
        di = (y * OW + ox + x) * 3;
      out[di] = imgs[k][si];
      out[di + 1] = imgs[k][si + 1];
      out[di + 2] = imgs[k][si + 2];
    }
  }
}
mkdirSync('tools/out', { recursive: true });
const file = `tools/out/compare-${SECTION}.png`;
writeFileSync(file, encodePNG(out, OW, H));
console.log(`${file}  ${OW}×${H}  左→右：${LOOKS.map(([, n]) => n).join(' ｜ ')}`);
