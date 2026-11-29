// SCOUT3D v1.0 · © SCOUT SYSTEM
// 量「人物」模式（解剖曲面）同「流線」模式（圓角方塊）嘅徽章貼合位移。
// 用法：node tools/measure_figure.mjs
import { snapToSurface, surfaceOf } from '../src/three/look.js';
import { sculptSurface, profilePart } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';

const r2 = (v) => Math.round(v * 100) / 100;

function measure(label, part, size, centre) {
  const oldS = surfaceOf(part, size, centre); // 流線（圓角方塊）
  const newS = sculptSurface(part, size, centre); // 人物（解剖曲面）
  const [w, h, d] = size;
  let maxD = 0,
    sum = 0,
    n = 0,
    over10 = 0;
  const band = {};
  for (let v = 0.02; v <= 0.98; v += 0.02) {
    let rowMax = 0;
    for (let u = 0.05; u <= 0.95; u += 0.05) {
      const x = centre[0] + (u - 0.5) * w;
      const y = centre[1] + (v - 0.5) * h;
      const z = centre[2] + d / 2;
      const a = snapToSurface([x, y, z], oldS, 6);
      const b = snapToSurface([x, y, z], newS, 6);
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      rowMax = Math.max(rowMax, dist);
      maxD = Math.max(maxD, dist);
      sum += dist;
      n++;
      if (dist > 1.0) over10++;
    }
    band[r2(v)] = r2(rowMax);
  }
  const pct = ((over10 / n) * 100).toFixed(0);
  console.log(`${label.padEnd(22)} 最大 ${r2(maxD).toFixed(2)} cm｜平均 ${(sum / n).toFixed(3)} cm｜>1 cm 取樣 ${pct}%`);
  return { maxD, band };
}

console.log('=== 徽章貼合位移：流線（現時）vs 人物（新曲面）===\n');
const rows = [];
for (const section of ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader']) {
  const B = BODIES[section].boy;
  const t = B.torso;
  const centre = [0, t.y + t.h / 2, 0];
  rows.push(measure(`${section} 上身 ${t.w}×${t.h}×${t.d}`, 'torso', [t.w, t.h, t.d], centre));
}

console.log('\n--- 正面徽章帶（v 0.55–0.90 ＝ 胸袋／旅章高度）逐個支部 ---');
for (const section of ['cub', 'scout', 'leader']) {
  const B = BODIES[section].boy,
    t = B.torso;
  const centre = [0, t.y + t.h / 2, 0];
  const oldS = surfaceOf('torso', [t.w, t.h, t.d], centre);
  const newS = sculptSurface('torso', [t.w, t.h, t.d], centre);
  const pts = [];
  for (let y = t.y + t.h * 0.55; y <= t.y + t.h * 0.9; y += 1) {
    const a = snapToSurface([0, y, t.d / 2], oldS, 6);
    const b = snapToSurface([0, y, t.d / 2], newS, 6);
    pts.push(`${(y - t.y).toFixed(0)}cm:${Math.abs(a[2] - b[2]).toFixed(2)}`);
  }
  console.log(`${section}: ${pts.join(' ')}`);
}

const worst = Math.max(...rows.map((r) => r.maxD));
console.log(`\n全支部最大位移 ${r2(worst).toFixed(2)} cm`);
console.log('判讀：≥1.0 cm 要人手核對擺位；0.5–1.0 cm 屬貼合差異；<0.5 cm 唔會察覺');
