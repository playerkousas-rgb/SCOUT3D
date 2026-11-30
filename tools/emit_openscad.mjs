#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 由 planFigure() 生成可貼入 MakerWorld Parametric Model Maker（PMM）嘅 .scad。
//
// 重要：幾何**唔係喺呢個檔寫死**，而係讀 tools/figure_plan.mjs。
// 預覽圖（plan_preview.mjs）讀同一份 plan，所以 .scad 同預覽冇可能唔同步。
//
// 用法：
//   node tools/emit_openscad.mjs --section scout [--girl] [--style cute|blocky] [--out 檔案]
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { placeAll, sleeveFace } from '../src/three/badgeLayout.js';
import { planFigure, STYLES } from './figure_plan.mjs';
import { BODIES } from '../src/three/body.js';

const args = process.argv.slice(2);
const val = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const SECTION = val('--section', 'scout');
const GENDER = args.includes('--girl') ? 'girl' : 'boy';
const STYLE = val('--style', 'cute');
const OUT = val('--out', '');

const rules = JSON.parse(readFileSync(new URL(`../src/data/${SECTION}_rules_v1.0.json`, import.meta.url), 'utf8'));
const allBadges = placeAll(rules, GENDER);
const plan = planFigure(SECTION, GENDER, { style: STYLE, badges: allBadges });
const D = plan.dims;
const B = D.B;
const top = D.top;
const t = D.t;
const face = sleeveFace(GENDER, SECTION);

const num = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return String(r);
};

/* ============ 1. 顏色 ============ */
const COLOURS = {
  base: '#C8C8CC',
  skin: '#E8B896',
  shirt: '#9E9670',
  shorts: '#2C4F31',
  sock: '#2A5632',
  shoe: '#1A1A1A',
  hat: '#1B3D2A',
  badge: '#C8A94E',
  blush: '#F2A0A0',
  white: '#FAFAFA',
  pupil: '#1A120C',
  brow: '#3A2A20',
  mouth: '#8C3838',
  hair: '#4A2F24',
};

/* ============ 2. 徽章：按位置分組（每格一個 dropdown） ============ */
const groupByPos = (list) => {
  const m = new Map();
  for (const b of list) {
    const k = b.mount === 'torso' ? `t${b.x}_${b.y}` : `${b.mount}${b.u}_${b.v}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(b);
  }
  return m;
};
const labelOf = (b) => (b.choice ? `${b.id}-${b.choice}` : String(b.id));

const torso = allBadges.filter((b) => b.mount === 'torso' && b.x !== undefined);
const sleeve = (s) => allBadges.filter((b) => b.mount === s && b.u !== undefined);

const slotPlan = [];
const sel = [];
const used = new Set();
const pname = (side, i) => {
  const base = side === 'torso' ? `chest_${i + 1}` : `sleeve_${side}_${i + 1}`;
  let n = base,
    k = 2;
  while (used.has(n)) n = `${base}_${k++}`;
  used.add(n);
  return n;
};

sel.push('/* [Chest badges: one per slot, 0 = none] */');
[...groupByPos(torso).entries()].forEach(([, g], i) => {
  const p = pname('torso', i);
  slotPlan.push({ param: p, side: 'torso', group: g });
  sel.push(`${p} = 0; // [${['0:none', ...g.map((b, j) => `${j + 1}:${labelOf(b)}`)].join(', ')}]`);
});
sel.push('');
for (const s of ['l', 'r']) {
  const groups = groupByPos(sleeve(s));
  if (!groups.size) continue;
  sel.push(`/* [${s === 'l' ? 'Left' : 'Right'} sleeve badges: one per slot, 0 = none] */`);
  [...groups.entries()].forEach(([, g], i) => {
    const p = pname(s, i);
    slotPlan.push({ param: p, side: s, group: g });
    sel.push(`${p} = 0; // [${['0:none', ...g.map((b, j) => `${j + 1}:${labelOf(b)}`)].join(', ')}]`);
  });
  sel.push('');
}

/* ============ 3. 部件 → OpenSCAD 幾何 ============ */
const R = STYLES[STYLE].round;

/** 一個部件 */
function partScad(p) {
  const col = COLOURS[p.colour] ?? '#888888';
  const wrap = (body) => `color("${col}") ${body}`;
  const pose = p.rotZ
    ? `translate([${num(p.x ?? 0)}, ${num(p.pivotY ?? p.y)}, ${num(p.z ?? 0)}]) rotate([0, 0, ${num(p.rotZ)}]) translate([${num(-(p.x ?? 0))}, ${num(-(p.pivotY ?? p.y))}, ${num(-(p.z ?? 0))}]) `
    : '';
  const T = (x, y, z) => `translate([${num(x)}, ${num(y)}, ${num(z)}])`;

  switch (p.kind) {
    case 'base':
      return wrap(`${T(0, p.y, 0)} cylinder(h = ${num(p.h)}, r = ${num(p.r)}, $fn = 64);`);

    case 'shoe': {
      const hh = p.h;
      return wrap(`${T(p.x, p.y, 0)} rbox(${num(p.w)}, ${num(hh)}, ${num(p.d)}, ${num(R)});`);
    }
    case 'cyl': {
      const dt = p.dTop ?? p.d;
      const geo =
        Math.abs(dt - p.d) < 0.001
          ? `cylinder(h = ${num(p.h)}, d = ${num(p.d)}, $fn = 40)`
          : `cylinder(h = ${num(p.h)}, d1 = ${num(p.d)}, d2 = ${num(dt)}, $fn = 40)`;
      return wrap(`${pose}${T(p.x, p.y, 0)} ${geo};`);
    }
    case 'taperbox':
      return wrap(`${pose}${T(p.x, p.y, 0)} robox2(${num(p.w0)}, ${num(p.w1)}, ${num(p.d0)}, ${num(p.d1)}, ${num(p.h)}, ${num(p.round)});`);
    case 'egg':
      return wrap(`${pose}${T(p.x, p.y, p.z ?? 0)} scale([1, ${num(p.sy)}, ${num(p.sz)}]) sphere(d = ${num(p.d)}, $fn = 40);`);
    case 'ellip':
      return wrap(`${pose}${T(p.x, p.y, p.z ?? 0)} scale([${num(p.sx)}, ${num(p.sy)}, ${num(p.sz)}]) sphere(d = ${num(p.d)}, $fn = 32);`);
    case 'eye':
      // 眼白凸 + 凹瞳孔：一定要 difference，否則瞳孔埋咗落眼白
      return `${T(p.x, p.y, p.z)} difference() {
    scale([1, 0.9, 0.55]) sphere(d = ${num(p.d)}, $fn = 36);
    translate([0, 0, ${num(p.d * 0.34)}]) sphere(d = ${num(p.d * 0.48)}, $fn = 28);
  }
  color("${COLOURS.white}") ${T(p.x, p.y, p.z)} difference() {
    scale([1, 0.9, 0.55]) sphere(d = ${num(p.d)}, $fn = 36);
    translate([0, 0, ${num(p.d * 0.34)}]) sphere(d = ${num(p.d * 0.48)}, $fn = 28);
  }`;
    case 'logoEye':
      // logo 風：大黑眼珠 + 高光點，冇眼白
      return `${wrap(`${T(p.x, p.y, p.z)} scale([1, 1.12, 0.62]) sphere(d = ${num(p.d)}, $fn = 32);`)}
  color("#FFFFFF") ${T(p.x - p.d * 0.16, p.y + p.d * 0.24, p.z + p.d * 0.3)} sphere(d = ${num(p.d * 0.4)}, $fn = 18);`;
    case 'smile': {
      // 淺笑：三個小球排成弧形（比 torus 更似 logo，亦唔會變一條黑線）
      // 5 粒細球排成向下彎嘅弧（打印時會融合成一段淺笑）
      const balls = [];
      const N = 11;
      for (let i = 0; i < N; i++) {
        const tt = (i / (N - 1)) * 2 - 1;
        balls.push(`${T(tt * p.w * 2.0, p.y + (1 - tt * tt) * p.w * 0.62, p.z)} sphere(d = ${num(p.w * 1.1)}, $fn = 12);`);
      }
      return wrap(balls.join('\n  '));
    }
    case 'tuft':
      return wrap(
        `${T(p.x, p.y, p.z)} rotate([0, 0, ${num(p.tiltZ ?? 0)}]) scale([1, ${num(p.sy)}, ${num(p.sz)}]) sphere(d = ${num(p.d)}, $fn = 20);`,
      );
    case 'hairCap':
      return wrap(
        `${T(p.x, p.y, p.z)} rotate([${num(p.tilt ?? 0)}, 0, 0]) scale([1, ${num(p.sy)}, ${num(p.sz)}]) sphere(d = ${num(p.d)}, $fn = 32);`,
      );
    case 'brow':
      return wrap(`${T(p.x, p.y, p.z)} rotate([0, 0, ${num(p.rotZ ?? 0)}]) cube([${num(p.w)}, ${num(p.hh)}, ${num(p.d)}], center = true);`);
    case 'nose':
      return wrap(`${T(0, p.y, p.z)} rotate([90, 0, 0]) cylinder(h = 1.4, d1 = 2.0, d2 = 0.8, $fn = 24);`);
    case 'mouth':
      return wrap(`${T(0, p.y, p.z)} rotate([90, 0, 0]) scale([1.7, 1, 1]) cylinder(h = 0.5, d = 2.0, $fn = 24);`);
    case 'hat':
      return `${wrap(`${T(0, p.y + 1.0, p.z)} cylinder(h = 2.0, d = ${num(p.bandD)}, $fn = 56);`)}
  ${wrap(`${T(0, p.y + 1.9 + p.crownH / 2, p.z)} cylinder(h = ${num(p.crownH)}, d1 = ${num(p.crownD1)}, d2 = ${num(p.crownD2)}, $fn = 56);`)}`;
    case 'necker':
      return `${wrap(`${T(0, p.y, 0)} difference() {
    cylinder(h = ${num(p.h)}, d = ${num(p.d)}, $fn = 56);
    translate([0, -1, 0]) cylinder(h = ${num(p.h + 2)}, d = ${num(p.hole)}, $fn = 48);
  }`)}`;
    case 'neckerTail':
      return wrap(`${T(0, p.y, p.z)} hull() {
    translate([${num(-p.w)}, 0, 0]) sphere(d = 1.6, $fn = 20);
    translate([${num(p.w)}, 0, 0]) sphere(d = 1.6, $fn = 20);
    translate([0, 0, ${num(-p.h)}]) sphere(d = 2.6, $fn = 20);
    translate([0, 0.5, ${num(-p.h * 0.5)}]) sphere(d = 2.0, $fn = 20);
  }`);
    case 'badgeCircle':
      return wrap(`${T(p.x, p.y, p.z)} rotate([90, 0, 0]) cylinder(h = 0.16, d = ${num(Math.min(p.w, p.h))}, $fn = 32);`);
    case 'badgeRect':
      return wrap(`${T(p.x - p.w / 2, p.y - p.h / 2, p.z)} rbox(${num(p.w)}, 0.16, ${num(p.h)}, 0.18);`);
    default:
      return '';
  }
}

/* ============ 4. 徽章幾何（位置 100% 跟 badgeLayout） ============ */
const ARM_X = D.ARM_X;
// 袖嘅外側面 = ARM_X + SLEEVE_W/2。袖章貼呢個面（figure_plan 用 SLEEVE_W）。
const SLEEVE_W = B.sleeve.w * 1.10;
const SLEEVE_HALF_W = SLEEVE_W / 2;

function torsoBadge(b) {
  const z = num(b.z ?? t.d / 2);
  if (b.shape === 'circle')
    return `    translate([${num(b.x)}, ${num(b.y)}, ${z}]) rotate([90, 0, 0]) cylinder(h = 0.16, d = ${num(Math.min(b.w, b.h))}, $fn = 32);`;
  return `    translate([${num(b.x - b.w / 2)}, ${num(b.y - b.h / 2)}, ${z}]) rbox(${num(b.w)}, 0.16, ${num(b.h)}, 0.18);`;
}
/**
 * 袖章。
 * - 一般章：貼喺袖外側面（x = 中軸 + 袖半闊），沿 Z 前後排。
 * - 環帶（mourningBand）：w 闊過成個袖（10 cm vs 袖 11 cm 深）、v 去到袖口，
 *   即係**繞住個袖一圈嘅帶**，唔係平面章。呢個要砌成環形，否則會變一塊浮喺側面嘅方牌。
 */
function sleeveBadge(b, side) {
  const x = side * (ARM_X + SLEEVE_HALF_W);
  const yTop = top - b.v + b.h / 2; // v 係章中心離膊頂
  const isBand = b.w >= B.sleeve.d * 0.9 && b.h >= B.sleeve.d * 0.9;
  if (isBand) {
    // 環帶：一個略大過袖嘅圓角盒，套住袖（高度 = 章高）
    return `    translate([${num(side * ARM_X)}, ${num(yTop - b.h)}, 0]) robox2(${num(B.sleeve.w * 1.14)}, ${num(B.sleeve.w * 1.16)}, ${num(B.sleeve.d * 1.02)}, ${num(B.sleeve.d * 1.04)}, ${num(b.h)}, 0.25);`;
  }
  return `    translate([${num(x)}, ${num(yTop)}, ${num(b.u)}]) rotate([0, ${num(side * 90)}, 0]) cube([${num(b.w)}, ${num(b.h)}, 0.16], center = true);`;
}

const slotLines = (want) => {
  const out = [];
  for (const { param, side, group } of slotPlan) {
    if (side !== want) continue;
    out.push(`    // ${group.length} choice(s)`);
    group.forEach((g, i) => {
      out.push(`    if (${param} == ${i + 1}) {`);
      out.push(side === 'torso' ? torsoBadge(g) : sleeveBadge(g, side === 'l' ? 1 : -1));
      out.push('    }');
    });
  }
  return out;
};

/* ============ 5. 出檔 ============ */
const bodyParts = plan.parts.map(partScad).filter(Boolean).join('\n  ');

const scad = `// ============================================================
// SCOUT3D — 制服人偶（OpenSCAD / MakerWorld Parametric Model Maker）
// Section: ${SECTION} (${GENDER}) · height ${plan.height} cm · style: ${STYLE}
// Badge positions come from the app's own cm engine (badgeLayout.js),
// so this print matches the in-app 3D preview exactly.
//
// How to use: MakerWorld > MakerLab > Parametric Model Maker,
// paste this whole file, pick badges, press Generate, download 3MF/STL.
// Units: 1 unit = 1 cm. MakerWorld slices as mm, so the print is 1:10
//        (${plan.height} cm -> ${plan.height} mm tall). Scale 1000% for 1:1.
// ============================================================

/* [Display] */
show_badges = true;   // badges raised 0.16 cm
show_base = true;     // stand so it does not fall over
show_hat = true;      // hat
show_necker = true;   // neckerchief

/* [Quality] */
SEG = 40;             // segments; lower = faster on slow machines

/* [Hidden] */
$fn = SEG;

${sel.join('\n')}

// ---- colours (PMM shows a picker for every // color parameter) ----
${Object.entries(COLOURS)
  .map(([k, v]) => `${'c_' + k} = "${v}"; // color`)
  .join('\n')}

// ---- rounded primitives ----
// rbox: rounded box. k = 0 tight corners, 1 fully round.
module rbox(w, h, d, k = 1) {
  r = min(w, min(d, h)) * 0.5 * k;
  hull() {
    for (sx = [-1, 1]) for (sz = [-1, 1])
      translate([sx * (w / 2 - r), 0, sz * (d / 2 - r)])
        cylinder(h = h, r = r, $fn = 24);
  }
}

// robox2: rounded box with different top and bottom width.
module robox2(w0, w1, d0, d1, h, k = 0.9) {
  r0 = min(w0, min(d0, h)) * 0.5 * k;
  r1 = min(w1, min(d1, h)) * 0.5 * k;
  hull() {
    for (sx = [-1, 1]) for (sz = [-1, 1]) {
      translate([sx * (w0 / 2 - r0), 0, sz * (d0 / 2 - r0)]) cylinder(h = 0.01, r = r0, $fn = 24);
      translate([sx * (w1 / 2 - r1), h - 0.01, sz * (d1 / 2 - r1)]) cylinder(h = 0.01, r = r1, $fn = 24);
    }
  }
}

// ---- figure ----
module figure() {
  ${bodyParts}
}

module badges_torso() {
${slotLines('torso').join('\n') || '  // none'}
}
module badges_sleeve_left() {
${slotLines('l').join('\n') || '  // none'}
}
module badges_sleeve_right() {
${slotLines('r').join('\n') || '  // none'}
}

figure();
if (show_badges) {
  color(c_badge) {
    badges_torso();
    badges_sleeve_left();
    badges_sleeve_right();
  }
}
`;

if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, scad);
  console.error(`✓ ${OUT}`);
  console.error(
    `  ${SECTION}/${GENDER}/${STYLE}：${plan.parts.length} 個部件、${torso.length} 胸章、${sleeve('l').length} 左袖、${sleeve('r').length} 右袖`,
  );
} else {
  process.stdout.write(scad);
}
