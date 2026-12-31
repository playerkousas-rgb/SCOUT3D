// SCOUT3D v1.0 · © SCOUT SYSTEM
// 衫袖近鏡預覽：用 app 真正嘅幾何函數（look.js smoothBox／sculpt.js sculptBox）
// 砌「上身＋兩隻袖＋手臂」，再將幾塊色片用 SleeveBadge 同一個 bend 路徑
// （sleevePose → bendGeometry → surfaceOf）屈貼上袖面，睇章跟唔跟曲面。
// CPU 光柵化（tools/proto_body.mjs），唔使瀏覽器。
//
// 用法：node tools/sleeve_preview.mjs [out.png] [--section scout]
// 面板（左→右）：流線·正面 ｜ 流線·外側 ｜ 人物·外側 ｜ 流線·四分三
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { render, encodePNG } from './proto_body.mjs';
import { smoothBox, partShape, surfaceOf, bendGeometry, SLEEVE_CAP_K, SLEEVE_CAP_POP, SLEEVE_GROW_K, SLEEVE_GROW_POP, SLEEVE_GROW_Z_OVER } from '../src/three/look.js';
import { sculptBox } from '../src/three/sculpt.js'; // 順手註冊 sculptSurface 工廠
import { layout } from '../src/three/body.js';
import { sleevePose } from '../src/three/badgeLayout.js';

const argv = process.argv.slice(2);
const outFile = argv.find((a) => !a.startsWith('--')) ?? 'tools/out/sleeve-preview.png';
const SECTION = argv.includes('--section') ? argv[argv.indexOf('--section') + 1] : 'scout';

const SHIRT = [0.72, 0.64, 0.47];
const SKIN = [0.86, 0.68, 0.54];
const BADGE_COLOURS = {
  wide: [0.85, 0.62, 0.18], // 金（旅章式闊章）
  midL: [0.72, 0.2, 0.16], // 紅
  midR: [0.2, 0.35, 0.72], // 藍
  cuff: [0.2, 0.6, 0.3], // 綠（袖口格）
};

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

function boxGeo(look, part, [w, h, d], capShift = 0, grow = null) {
  if (look === 'figure') return sculptBox(w, h, d, { part, ...(part === 'sleeve' ? { tube: true, capShift } : {}) });
  return smoothBox(w, h, d, { ...partShape(part, w, h, d), ...(part === 'sleeve' && grow ? { growInner: grow.v, growDir: grow.dir, growZ: grow.z } : {}) });
}

/** 砌一副「上半身＋兩袖＋手臂＋左袖色片章」嘅三角陣列（cm，世界座標） */
function buildScene(look) {
  const L = layout('boy', SECTION);
  const { B, top } = L;
  const figure = look === 'figure';
  const out = [];
  // 上身
  const t = B.torso;
  out.push(...tris(boxGeo(look, 'torso', [t.w, t.h, t.d]), SHIRT, [0, t.y + t.h / 2, 0]));
  // 兩隻手臂
  const seam = top - L.shoulderY; // 肩膊縫線（手臂座標，臂支點起計）
  for (const s of [1, -1]) {
    const ax = s * L.armX;
    const capShift = -s * (L.armX - B.torso.w / 2) * SLEEVE_CAP_K; // 同 Blocky Arm 一樣（人物模式）
    const grow = { v: (L.armX - B.torso.w / 2) * SLEEVE_GROW_K, dir: -s, z: Math.max(0, (B.torso.d - B.sleeve.d) / 2 + SLEEVE_GROW_Z_OVER) }; // 流線模式：袖頂向內生長＋前後包覆（ADR-0037）
    // 衫袖：頂貼膊頭線（top），中心喺 top − len/2；空筒＋袖頂連膊頭（人物 capShift／流線生長）
    out.push(...tris(boxGeo(look, 'sleeve', [B.sleeve.w, B.sleeve.len, B.sleeve.d], capShift, grow), SHIRT, [ax, top - B.sleeve.len / 2, 0]));
    // 上臂（袖入面，露出袖口以下一截）＋前臂＋手
    out.push(...tris(boxGeo(look, 'limb', [B.upperArm.w, B.upperArm.h, B.upperArm.d]), SKIN, [ax, L.shoulderY - B.upperArm.h / 2, 0]));
    out.push(...tris(boxGeo(look, 'limb', [B.lowerArm.w, B.lowerArm.h, B.lowerArm.d]), SKIN, [ax, L.elbowY - B.lowerArm.h / 2, 0]));
    out.push(...tris(boxGeo(look, 'hand', [B.hand.w, B.hand.h, B.hand.d]), SKIN, [ax, L.wristY - B.hand.h / 2, 0]));
  }
  // 左袖色片章：同 app SleeveBadge 一樣行 sleevePose + bendGeometry
  const surf = surfaceOf('sleeve', [B.sleeve.w, B.sleeve.len, B.sleeve.d], [0, seam - B.sleeve.len / 2, 0], figure);
  if (figure) {
    surf.capShift = -(L.armX - B.torso.w / 2) * SLEEVE_CAP_K; // 左袖（s=+1）向內，同 Blocky sleeveSurfs.l 一樣
    surf.capPop = SLEEVE_CAP_POP;
  } else {
    surf.growInner = (L.armX - B.torso.w / 2) * SLEEVE_GROW_K;
    surf.growDir = -1; // 左袖向內（−x），同 Blocky sleeveSurfs.l 一樣
    surf.growPop = SLEEVE_GROW_POP;
    surf.growZ = Math.max(0, (B.torso.d - B.sleeve.d) / 2 + SLEEVE_GROW_Z_OVER);
  }
  const patches = [
    { v: 3.2, u: 0, w: 8.5, h: 2.2, colour: BADGE_COLOURS.wide }, // 闊章（近膊）
    { v: 10, u: -2.9, w: 3.8, h: 5, colour: BADGE_COLOURS.midL },
    { v: 10, u: 2.9, w: 3.8, h: 5, colour: BADGE_COLOURS.midR },
    { v: B.sleeve.len - 2.2, u: -1.1, w: 2, h: 2, colour: BADGE_COLOURS.cuff }, // 袖口格（近底）
    { v: B.sleeve.len - 2.2, u: 1.1, w: 2, h: 2, colour: BADGE_COLOURS.wide },
  ];
  for (const p of patches) {
    const pose = sleevePose('l', B.sleeve.w, seam, p, 0.12);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pose.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pose.rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    // 同 app 一樣：流線模式先 bend 貼曲面；人物模式 SleeveBadge 唔 bend（surf 淨係幾何用）
    const g = new THREE.PlaneGeometry(p.w, p.h, 18, 6);
    if (!figure) bendGeometry(g, m, surf);
    g.applyMatrix4(m); // bendGeometry 寫返局部座標；要套返 pose 先係手臂座標（app 由 group 套）
    // 搬返做世界座標（左臂支點）
    out.push(...tris(g, p.colour, [L.armX, L.shoulderY, 0]));
  }
  return { tris: out, target: top - B.sleeve.len * 0.55, cuff: [L.armX, top - B.sleeve.len, 0] };
}

function rotY(trisArr, ang) {
  const m = new THREE.Matrix4().makeRotationY(ang);
  return trisArr.map(({ tri, colour }) => ({ tri: tri.map((v) => v.clone().applyMatrix4(m)), colour }));
}

const PANELS = [
  ['smooth', 0, '流線·正面', 95, 0.9],
  ['smooth', 0, '流線·正面（遠鏡頭）', 280, 0.45],
  ['smooth', -Math.PI / 2, '流線·外側'],
  ['figure', -Math.PI / 2, '人物·外側'],
  ['smooth', -0.7, '流線·四分三'],
  ['smooth', Math.PI, '流線·背面'],
];

const W = 360,
  H = 520;
const imgs = PANELS.map(([look, ang, , camZ = 95, fov = 0.9]) => {
  const { tris: scene, target } = buildScene(look);
  return render(rotY(scene, ang), W, H, { camZ, fov, target });
});

const GAP = 8;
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
writeFileSync(outFile, encodePNG(out, OW, H));
console.log(`${outFile}  ${OW}×${H}  左→右：${PANELS.map(([, , n]) => n).join(' ｜ ')}`);
