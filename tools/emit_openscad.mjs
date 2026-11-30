#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// 由 app 嘅徽章引擎（badgeLayout.js）直接產生 OpenSCAD .scad。
//
// 用途：貼入 MakerWorld「Parametric Model Maker」→ 即刻出可打印嘅制服人偶。
// 定位唔係另外估，而係 app 畫 3D 預覽時用嘅同一套厘米座標。
//
// 用法：
//   node tools/emit_openscad.mjs --section scout --out tools/out/scout.scad
//   node tools/emit_openscad.mjs --section cub --girl
//   node tools/emit_openscad.mjs --section scout            # 印去 stdout
//
// 單位：1 unit = 1 cm。MakerWorld 切片當 mm，所以成品係 1:10（155 cm → 155 mm，可印）。
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { placeAll, sleeveFace } from '../src/three/badgeLayout.js';
import { BODIES } from '../src/three/body.js';

const args = process.argv.slice(2);
const val = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const SECTION = val('--section', 'scout');
const GENDER = args.includes('--girl') ? 'girl' : 'boy';
const OUT = val('--out', '');

const B = BODIES[SECTION]?.[GENDER];
if (!B) {
  console.error(`唔認識支部 "${SECTION}"（可用：${Object.keys(BODIES).join('、')}）`);
  process.exit(2);
}
const rules = JSON.parse(readFileSync(new URL(`../src/data/${SECTION}_rules_v1.0.json`, import.meta.url), 'utf8'));
const badges = placeAll(rules, GENDER);
const face = sleeveFace(GENDER, SECTION);

const h = B.head;
const t = B.torso;
const n = B.neck;
const top = t.y + t.h;
const pocket = B.pocket ?? null;

/** 數字格式化：唔要尾隨零 */
const num = (v) => {
  const r = Math.round(v * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
};
/**
 * 圓角方塊 2D：用 hull() 四個圓。**參數係 OpenSCAD 表達式字串**（例如 'w'、'TORSO_W'），
 * 唔係 JS 數字——因為個 module 會用唔同尺寸叫佢。
 */
const rbox2d = (wExpr, dExpr, rExpr) => {
  const X = (a) => `(${wExpr})/2-(${rExpr})+(${a}) * 0 + 0`; // 只為可讀性，實際用下面
  void X;
  return [
    'hull() {',
    `translate([-((${wExpr})/2-(${rExpr})), -((${dExpr})/2-(${rExpr}))]) circle(r=(${rExpr}));`,
    `translate([ ((${wExpr})/2-(${rExpr})), -((${dExpr})/2-(${rExpr}))]) circle(r=(${rExpr}));`,
    `translate([-((${wExpr})/2-(${rExpr})),  ((${dExpr})/2-(${rExpr}))]) circle(r=(${rExpr}));`,
    `translate([ ((${wExpr})/2-(${rExpr})),  ((${dExpr})/2-(${rExpr}))]) circle(r=(${rExpr}));`,
    '}',
  ].join(' ');
};

const torsoBadges = badges.filter((b) => b.mount === 'torso' && b.x !== undefined);
// mount 用 'l'/'r'；幾何用 ±1，兩者唔可以撈亂（撈亂過一次，袖章靜靜雞變空）
const sleeveOf = (side) => badges.filter((b) => b.mount === side && b.u !== undefined);
const SLEEVE_SIGN = { l: 1, r: -1 };

/**
 * 章嘅「種類」id：一個 id 可能有多個選項（例如 progressAward 有 4 步、serviceStar 有 5 顆）。
 * 同一個 id 喺同一位置互斥（你只會戴最高嗰個），所以選擇器用 id 做單位。
 */
const idOf = (b) => b.id || String(b.key).split('-')[0];
/** 邊啲章係「可以揀」：同一個 id 有多過一個選項 → 出 dropdown；否則係固定章 */
function selectable(list) {
  const byId = new Map();
  for (const b of list) {
    const k = idOf(b);
    if (!byId.has(k)) byId.set(k, []);
    byId.get(k).push(b);
  }
  return { byId, multi: [...byId.entries()].filter(([, v]) => v.length > 1) };
}

/**
 * PMM / OpenSCAD Customizer 參數名只可以用英文字母、數字、底線，而且第一個字要係字母。
 * 所以 `progressAward-pathfinder` 要變成 `badge_progressAward`。
 */
/**
 * dropdown 標籤：`id-choice`（例如 progressAward-chief）。淨用 id 會出現 4 個一樣嘅
 * "progressAward"，喺 Customizer 入面根本分唔到邊個係邊個。
 */
const labelOf = (b) => {
  const choice = b.choice ?? b.step ?? '';
  return choice ? `${b.id}-${choice}` : String(b.id);
};

/* ---------------- 選擇器參數（PMM Customizer） ---------------- */
/**
 * 關鍵發現：app 嘅徽章位置係「格」——26 個上身章只佔 9 個位置、125 個袖章只佔 7 個位置。
 * 即係每一格一次只戴一個（progressAward 有 4 個等級、serviceStar 有 5 顆、profL 有 111 個專業興趣）。
 * 所以選擇器要**按位置**分組——按 id 分會喺同一格疊十幾個章，打印出嚟係一團。
 */
const groupByPosition = (list) => {
  const m = new Map();
  for (const b of list) {
    const k = b.mount === 'torso' ? `t${b.x}_${b.y}` : `${b.mount}${b.u}_${b.v}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(b);
  }
  return m;
};

const selectorLines = [];
const usedNames = new Set();
const slotParam = (side, idx) => {
  const base = side === 'torso' ? `chest_${idx + 1}` : `sleeve_${side}_${idx + 1}`;
  let name = base;
  let k = 2;
  while (usedNames.has(name)) name = `${base}_${k++}`;
  usedNames.add(name);
  return name;
};

const slotPlan = []; // { param, side, group } —— 之後砌章時用

selectorLines.push('/* [Chest badges: one per slot, 0 = none] */'); // 上身徽章
[...groupByPosition(torsoBadges).entries()].forEach(([, group], i) => {
  const param = slotParam('torso', i);
  slotPlan.push({ param, side: 'torso', group });
  const opts = ['0:唔戴', ...group.map((b, j) => `${j + 1}:${labelOf(b)}`)];
  selectorLines.push(`${param} = 0; // [${opts.join(', ')}]`);
});
selectorLines.push('');

for (const side of ['l', 'r']) {
  const groups = groupByPosition(sleeveOf(side));
  if (!groups.size) continue;
  selectorLines.push(`/* [${side === 'l' ? 'Left' : 'Right'} sleeve badges: one per slot, 0 = none] */`); // 袖徽章
  [...groups.entries()].forEach(([, group], i) => {
    const param = slotParam(side, i);
    slotPlan.push({ param, side, group });
    const opts = ['0:唔戴', ...group.map((b, j) => `${j + 1}:${labelOf(b)}`)];
    selectorLines.push(`${param} = 0; // [${opts.join(', ')}]`);
  });
  selectorLines.push('');
}

/** 一個章嘅幾何（假設已經 translate 到位置） */
const oneBadge = (b, indent = '  ') => {
  const z = num(t.d / 2);
  const out = [];
  if (b.shape === 'circle') {
    const d = num(Math.min(b.w, b.h));
    out.push(`${indent}translate([${num(b.x)}, ${num(b.y)}, ${z}]) rotate([90, 0, 0]) cylinder(h = 0.14, d = ${d}, $fn = 32);`);
  } else {
    out.push(
      `${indent}translate([${num(b.x - b.w / 2)}, ${num(b.y - b.h / 2)}, ${z}]) rbox(w = ${num(b.w)}, h = 0.14, d = ${num(b.h)}, r = 0.18);`,
    );
    // 凸字：貼喺章面再 +0.16 cm。字太細嘅章（< 3 cm）唔出字，否則印出嚟一團
    if (Math.min(b.w, b.h) >= 3.0) {
      out.push(
        `${indent}translate([${num(b.x)}, ${num(b.y)}, ${num(z) + 0.14}]) rotate([90, 0, 0]) badge_text(d = ${num(Math.min(b.w, b.h) * 0.78)});`,
      );
    }
  }
  return out.join('\n');
};

/**
 * 一個袖章：u 沿袖面**前後**排、v 係離膊頂。
 * 實測 u 範圍 −4.38…4.95 ≈ 袖深一半 → 袖章貼喺袖嘅**外側面**，沿 Z 排。
 */
const oneSleeveBadge = (b, side, indent = '  ') => {
  const R = (t.w / 2 + B.upperArm.w / 2) * 0.94 + 0.9;
  const halfW = (B.sleeve.w / 2) * 0.94;
  const y = top - b.v;
  return `${indent}translate([${num(side * (R + halfW))}, ${num(y)}, ${num(b.u)}]) rotate([0, ${num(side * 90)}, 0]) cube([${num(b.w)}, ${num(b.h)}, 0.14], center = true);`;
};

/** 按位置計劃砌章：每格一個 dropdown，揀中就出嗰個 */
const badgeBody = (b, indent) => (b.mount === 'torso' ? oneBadge(b, indent) : oneSleeveBadge(b, SLEEVE_SIGN[b.mount], indent));

const slotLines = (want) => {
  const out = [];
  for (const { param, side, group } of slotPlan) {
    if (side !== want) continue;
    const where =
      group[0].mount === 'torso' ? `胸 (${num(group[0].x)}, ${num(group[0].y)})` : `袖 (${num(group[0].u)}, ${num(group[0].v)})`;
    out.push(`  // ${where}：${group.length} 個選擇`);
    group.forEach((g, i) => {
      out.push(`  if (${param} == ${i + 1}) {`);
      out.push(badgeBody(g, '    '));
      out.push('  }');
    });
  }
  return out;
};

const scad = `// ============================================================
// SCOUT3D — 童軍制服人偶（OpenSCAD / Parametric Model Maker）
// 支部：${SECTION}（${GENDER === 'girl' ? '女' : '男'}）· 身高 ${B.height} cm
// 由 tools/emit_openscad.mjs 自動產生；徽章位置同 app 3D 預覽完全一致
// （同一份 badgeLayout.js 厘米座標，唔係另外估）。
//
// 用法：MakerWorld → MakerLab → Parametric Model Maker → 貼入呢段碼 → Generate。
// 單位：1 unit = 1 cm。MakerWorld 切片當 mm，所以成品係 1:10
//       （${B.height} cm → ${B.height} mm 高，可以直接印）。
//       想 1:1 就喺 MakerWorld 放大 1000%（會變 1.55 米高）。
// ============================================================

/* [Display] */
show_badges = true;   // 徽章凸起 0.14 cm
show_base = true;     // 底座（企得穩）
show_hat = true;      // 帽
show_hair = true;     // 頭髮（摘帽時用）
face_cut = false;     // 眼／鼻／口凹槽（唔上色都睇得出樣）

/* [Badge text] */
show_badge_text = true;   // 徽章上出字（唔要字就關）
rank_text = "1ST";        // 徽章文字
rank_sub = "HK";          // 細字（可以留空）

/* [Faces] */
show_eyes = true;     // 眼（凸粒 + 凹瞳孔）
show_brows = true;    // 眉
show_mouth = true;    // 口

/* [Quality] */
SEG = 48;             // 圓嘅段數，大 = 靚但慢

/* [Hidden] */
$fn = SEG;

${selectorLines.join('\n')}

module rbox(w, h, d, r = 0.5) {
  linear_extrude(height = h)
    ${rbox2d('w', 'd', 'r')};
}

// 圓角方塊但上下可以收窄（給恤衫、短褲用）
module taperbox(w, d, h, r = 0.5, k = 1) {
  hull() {
    linear_extrude(height = 0.01) ${rbox2d('w', 'd', 'r')};
    translate([0, 0, h - 0.01]) linear_extrude(height = 0.01) scale([k, k, 1]) ${rbox2d('w', 'd', 'r')};
  }
}

// ---------------- 身體尺寸（cm，同 body.js 一致） ----------------
HEAD_W = ${num(h.w)};
HEAD_H = ${num(h.h)};
HEAD_D = ${num(h.d)};
HEAD_Y = ${num(h.y)};
HEAD_Z = ${num(h.z)};

NECK_W = ${num(n.w)};
NECK_H = ${num(n.h)};
NECK_Y = ${num(n.y)};

TORSO_W = ${num(t.w)};
TORSO_H = ${num(t.h)};
TORSO_D = ${num(t.d)};
TORSO_Y = ${num(t.y)};
TOP_Y = ${num(top)};

UPPER_ARM_W = ${num(B.upperArm.w)};
UPPER_ARM_H = ${num(B.upperArm.h)};
LOWER_ARM_W = ${num(B.lowerArm.w)};
LOWER_ARM_H = ${num(B.lowerArm.h)};
HAND_W = ${num(B.hand.w)};
SLEEVE_LEN = ${num(B.sleeve.len)};
SLEEVE_W = ${num(B.sleeve.w)};
SLEEVE_D = ${num(B.sleeve.d)};

LEG_W = ${num(B.leg.w)};
LEG_D = ${num(B.leg.d)};
LEG_TOP = ${num(B.leg.top)};
LEG_GAP = ${num(B.leg.gap)};

SHOE_W = ${num(B.shoe.w)};
SHOE_H = ${num(B.shoe.h)};
SHOE_D = ${num(B.shoe.d)};
SHOE_Z = ${num(B.shoe.z)};

ARM_X = ${num(t.w / 2 + B.upperArm.w / 2 + 0.3)};

// ---------------- 部件 ----------------
module base_plate() {
  translate([0, -0.5, 0]) cylinder(h = 1, r = ${num(Math.max(B.shoe.w * 1.5, 9))});
}

module shoes() {
  for (side = [-1, 1])
    translate([side * ${num(B.leg.w / 2 + B.leg.gap / 2)}, 0, SHOE_Z])
      rbox(w = SHOE_W, h = SHOE_H, d = SHOE_D, r = 1.6);
}

// 短褲同小腿嘅高度（cm）：短褲由 SHORTS_Y 到 SHORTS_TOP，小腿由 SHOE_H 到 SHORTS_Y
SHORTS_TOP = LEG_TOP;
SHORTS_Y = ${num(Math.max(B.leg.y + B.leg.d * 0.55, B.height * 0.3))};
SOCK_H = ${num(Math.max(4, B.height * 0.17))};

module legs() {
  for (side = [-1, 1])
    translate([side * ${num(B.leg.w / 2 + B.leg.gap / 2)}, 0, 0]) {
      // 小腿（實心，由鞋底窿位升到短褲）
      translate([0, SHOE_H - 1, 0]) cylinder(h = SHORTS_Y - SHOE_H + 2, d = LEG_W * 0.82);
      // 襪（由鞋口升 SOCK_H）
      translate([0, SHOE_H - 0.5, 0]) cylinder(h = SOCK_H, d = LEG_W * 0.84);
      // 短褲（實心，由 SHORTS_Y 到 SHORTS_TOP）
      translate([0, SHORTS_Y, 0]) rbox(w = LEG_W, h = SHORTS_TOP - SHORTS_Y, d = LEG_D, r = 1.5);
    }
}

module shirt() {
  // 恤衫：衫腳窄、膊頭闊（k > 1 = 頂部放大），似真恤衫肩線
  taperbox(w = TORSO_W * 0.93, d = TORSO_D, h = TOP_Y - TORSO_Y, r = TORSO_D * 0.34, k = 1.075);
}

// 手臂：用**絕對 Y**，唔用相對累加（相對累加曾經令前臂同袖口斷開 5 cm）。
SHOULDER_Y = TOP_Y - 1;                    // 膊頭
SLEEVE_BOT = SHOULDER_Y - SLEEVE_LEN;      // 袖口
WRIST_Y = SLEEVE_BOT - LOWER_ARM_H;        // 手腕
HAND_CY = WRIST_Y - HAND_W * 0.55;         // 手掌中心

module arm(side) {
  // A-pose：整條手臂繞膊頭向外轉 12°（手唔會插住褲）
  translate([side * ARM_X, SHOULDER_Y, 0]) rotate([0, 0, side * 12]) translate([0, -SHOULDER_Y, 0]) {
    // 短袖：膊頭 → 袖口。taperbox 令袖口比肩位闊少少（唔會似兩塊板）
    translate([0, SLEEVE_BOT, 0])
      taperbox(w = SLEEVE_W * 0.88, d = SLEEVE_D * 0.86, h = SLEEVE_LEN + 1.5, r = 2.2, k = ${num(1.16)});
    // 前臂：袖口 → 手腕（+1 重疊）
    translate([0, WRIST_Y, 0]) cylinder(h = LOWER_ARM_H + 1, d = LOWER_ARM_W);
    // 手
    translate([0, HAND_CY, 0]) scale([1, 1.35, 0.72]) sphere(d = HAND_W);
  }
}

// 頭：球心 y = HEAD_Y + HEAD_H/2（同 Blocky.jsx 嘅 position 一致）
HEAD_CY = HEAD_Y + HEAD_H / 2;
HEAD_ELLIPSE_H = HEAD_W * 1.1;   // 蛋形：縱向拉長 1.1

// 頭半徑（三個方向）——面部特徵要貼住個蛋形，唔可以當佢係球
HRX = HEAD_W / 2;
HRY = HEAD_W * 0.55;      // 縱向放大 1.1 之後嘅半高
HRZ = HEAD_W * 0.47;      // 前後放大 0.94 之後嘅半深

// 蛋形表面上嘅一點：az 0 = 正前，正值向 +X（戴者左邊）；elev 正值向上；out = 突出幾多
function head_pt(az, elev, out) =
  [HRX * cos(elev) * sin(az) * (1 + out / HRX),
   HRY * sin(elev) * (1 + out / HRY),
   HRZ * cos(elev) * cos(az) * (1 + out / HRZ)];

// 眼：凸嘅眼白 + 凹嘅瞳孔（同一個 module 做 difference，否則瞳孔會埋喺眼白入面）
module eye(sx) {
  difference() {
    translate(head_pt(sx * 20, 9, 0.22)) scale([1, 0.86, 0.52]) sphere(d = 3.9);
    translate(head_pt(sx * 20, 9, 1.02)) sphere(d = 1.75);
  }
}

module head() {
  difference() {
    union() {
      translate([0, HEAD_CY, HEAD_Z]) scale([1, 1.1, 0.94]) sphere(d = HEAD_W);
      translate([0, NECK_Y, 0]) cylinder(h = NECK_H + 2, d = NECK_W);
      // 耳仔
      for (sx = [-1, 1])
        translate([sx * HRX * 0.97, HEAD_CY + 1.5, HEAD_Z]) scale([0.32, 1, 0.62]) sphere(d = 4.4);
    }
    if (face_cut) face_cut_geo();
  }
}

// 頭髮：包住後腦同頭頂，前額留皮膚。摘帽都唔會變光頭蛋
module hair() {
  difference() {
    translate([0, HEAD_CY + 0.9, HEAD_Z]) scale([1.05, 1.14, 0.99]) sphere(d = HEAD_W);
    // 挖走面部（前上方一個球）——令前額同眼區露皮膚
    translate([0, HEAD_CY - 1.6, HEAD_Z + HRZ * 3.4]) sphere(d = HEAD_W * 1.22);
    // 挖走頸以下
    translate([0, HEAD_CY - HRY * 1.45, HEAD_Z]) cube([HEAD_W * 3, HEAD_W * 2, HEAD_W * 3], center = true);
  }
}

// 眼／眉／鼻／口：唔上色都認得係一塊面
module face_features() {
  translate([0, HEAD_CY, HEAD_Z]) {
    if (show_eyes) for (sx = [-1, 1]) eye(sx);
    if (show_brows) for (sx = [-1, 1])
      translate(head_pt(sx * 21, 20, 0.10)) rotate([0, 0, sx * -9])
        rbox(w = 5.2, h = 0.20, d = 1.0, r = 0.42);
    if (show_eyes)
      translate([0, HRY * 0.02, HRZ * 0.99]) rotate([90, 0, 0])
        cylinder(h = 1.6, d1 = 2.2, d2 = 0.85);
    if (show_mouth)
      translate([0, -HRY * 0.32, HRZ * 0.94]) rotate([90, 0, 0])
        scale([1.95, 1, 1]) cylinder(h = 0.55, d = 2.3);
  }
}

// face_cut = true 時，喺頭部挖出眼窩／鼻孔／口縫（打印後填色或者單色都見樣）
module face_cut_geo() {
  translate([0, HEAD_CY, HEAD_Z]) {
    for (sx = [-1, 1])
      translate(head_pt(sx * 20, 8, -0.75)) scale([1, 0.88, 0.62]) sphere(d = 4.0);
    for (sx = [-1, 1])
      translate(head_pt(sx * 21, 20, -0.30)) rotate([0, 0, sx * -9])
        rbox(w = 5.4, h = 0.34, d = 1.1, r = 0.5);
    translate([0, -HRY * 0.32, HRZ * 0.94]) rotate([90, 0, 0])
      scale([1.95, 1, 1]) cylinder(h = 1.4, d = 2.4);
  }
}

// 帽：膠邊坐喺頭骨上（頭頂 HEAD_CY + 頭半高，帽邊低 ~6 cm），唔可以浮喺半空
HAT_TOP = HEAD_Y + HEAD_H;                 // 頭頂
HAT_Y = HAT_TOP - 5.6;                     // 膠邊底
HAT_BAND_D = ${num(h.w * 0.99)};
HAT_CROWN_D1 = ${num(h.w * 1.05)};
HAT_CROWN_D2 = ${num(h.w * 0.66)};

module hat() {
  translate([0, HAT_Y, HEAD_Z]) {
    cylinder(h = 2.2, d = HAT_BAND_D);                                  // 膠邊
    translate([0, 2.2, 0]) scale([1, 1.16, 1])
      cylinder(h = 9, d1 = HAT_CROWN_D1, d2 = HAT_CROWN_D2);            // 帽冠（有高度）
  }
}

module neckerchief() {
  // 領圈：坐喺膊頭上，微微斜
  translate([0, TOP_Y - 0.4, 0]) rotate([-4, 0, 0]) difference() {
    cylinder(h = 2.2, d = NECK_W + 5.2);
    translate([0, -1, 0]) cylinder(h = 5, d = NECK_W);
  }
  // 前面三角巾：恤衫前面本身係 XY 平面，所以三角直接平放喺胸前（唔使轉）。
  // 之前轉 72° 會令巾尾插咗入身，側面完全見唔到。
  translate([0, TOP_Y + 0.6, TORSO_D / 2 + 0.1])
    linear_extrude(height = 0.75)
      polygon(points = [[-7.5, 0], [7.5, 0], [0, -15]]);
}
${
  pocket
    ? `
module pockets() {
  for (side = [-1, 1])
    translate([side * ${num(pocket.x)}, ${num(top - pocket.top - pocket.h)}, ${num(t.d / 2 - 0.1)}])
      rbox(w = ${num(pocket.w)}, h = ${num(pocket.h)}, d = 0.32, r = 0.4);
}
`
    : ''
}
// ---------------- 徽章（${torsoBadges.length} 個上身 + ${sleeveOf('l').length} 左袖 + ${sleeveOf('r').length} 右袖） ----------------
module badges_torso() {
${slotLines('torso').join('\n') || '  // （呢個支部冇正面章）'}
}

module badges_sleeve_left() {
${slotLines('l').join('\n') || '  // （冇左袖章）'}
}

module badges_sleeve_right() {
${slotLines('r').join('\n') || '  // （冇右袖章）'}
}

// 徽章文字（凸字）。字型用 PMM 一定有嘅 Liberation Sans；冇字就唔會出
module badge_text(d) {
  linear_extrude(height = 0.16)
    resize([d, d * 0.52])
      text(rank_text, font = "Liberation Sans:style=Bold", halign = "center", valign = "center");
}

/* [Colours（多色打印：AMS）] */
c_shirt = "#7A7550";  // color
c_shorts = "#2A4A2E"; // color
c_skin = "#E0AC8C";   // color
c_hat = "#1B3D2A";    // color
c_badge = "#C8A94E";  // color
c_shoe = "#191919";   // color
c_sock = "#2A5632";   // color

// ---------------- 組合 ----------------
module figure() {
  color(c_shoe)   shoes();
  color(c_shorts) legs();
  color(c_shirt)  arm(-1);
  color(c_shirt)  arm(1);
  color(c_shirt)  shirt();
  color(c_skin)   head();
  if (show_hair && !show_hat) color(c_hat) hair();
  color(c_hat)    neckerchief();
${pocket ? `  color(c_shirt) pockets();\n` : ''}  if (show_hat) color(c_hat) hat();
  if (show_badges) {
    color(c_badge) {
      badges_torso();
      badges_sleeve_left();
      badges_sleeve_right();
    }
  }
  // 面部特徵：凸出嚟（同皮膚同色，靠陰影見樣）
  color(c_skin) face_features();
}

if (show_base) base_plate();
figure();
`;

if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, scad);
  console.error(`✓ ${OUT}`);
  console.error(`  ${SECTION}/${GENDER}：${torsoBadges.length} 上身章、${sleeveOf('l').length} 左袖、${sleeveOf('r').length} 右袖`);
} else {
  process.stdout.write(scad);
}
