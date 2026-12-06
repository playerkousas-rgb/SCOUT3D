// SCOUT3D v1.0 · © SCOUT SYSTEM
// 人偶嘅**唯一**幾何來源。
//
// 之前出過事：`emit_openscad.mjs` 同 `scad_preview.mjs` 各自抄一份參數，
// 改咗 .scad、預覽冇改，睇圖以為冇事。所以而家：
//   planFigure() → 部件清單（純數據，cm 單位）
//        ├─ emitOpenScad()  砌 .scad 文字
//        └─ buildPreview()  砌三角出 PNG
// 兩邊讀同一份清單，冇得唔同步。
//
// 座標約定（同 app 一致，唔可以改）：
//   Y 向上、腳底 y = 0（cm）；+Z 向前（胸口）；+X 戴者左手邊。

import { BODIES, layout, shirtBox } from '../src/three/body.js';

/** 風格：'cute'（圓潤 chibi，預設）| 'blocky'（Minecraft 風，四四方方） */
export const STYLES = {
  cute: {
    label: '可愛圓潤',
    round: 0.95, // 圓角比例：1 = 圓柱
    headBoost: 1.34, // 頭部放大倍數（chibi = 大頭；徽章喺 y 98–120，唔受影響）
    limbRound: 1.0,
  },
  blocky: {
    label: '方塊風',
    round: 0.06, // 幾乎尖角
    headBoost: 1.0,
    limbRound: 0.0,
  },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * 出部件清單。
 * @param {string} section 支部
 * @param {'boy'|'girl'} gender
 * @param {{style?: 'cute'|'blocky'}} opts
 */
export function planFigure(section, gender = 'boy', opts = {}) {
  const B = BODIES[section]?.[gender];
  if (!B) throw new Error(`唔認識 ${section}/${gender}`);
  const S = STYLES[opts.style ?? 'cute'];
  const r = S.round;

  const t = B.torso;
  const top0 = t.y + t.h;
  /* 頭部：chibi 大頭，但有兩個硬限制：
     1. 唔可以食住最高嘅胸章（venture／leader 嘅肩章去 y 140）
     2. 闊度唔可以離譜到超過恤衫 1.2 倍
     徽章座標係合約，唔可以為咗可愛而移。 */
  const torsoBadgeTop = (opts.badges ?? [])
    .filter((b) => b.mount === 'torso' && b.y !== undefined)
    .reduce((m, b) => Math.max(m, b.y + b.h / 2), -Infinity);
  const badgeCeil = Number.isFinite(torsoBadgeTop) ? torsoBadgeTop + 1.6 : top0 - 6;
  const headBottom = Math.min(Math.max(top0 - 6, badgeCeil), B.height - B.height * 0.2);
  const headH = B.height - headBottom;
  const headW = Math.min(headH, t.w * 1.2);
  const h = { ...B.head, h: headH, w: headW, d: headW * 0.92, y: headBottom };
  const n = B.neck;
  const top = t.y + t.h;
  const parts = [];
  const add = (p) => parts.push(p);

  /* ---------- 高度分界 ---------- */
  const SHOE_H = B.shoe.h;
  const SHOE_Z = B.shoe.z;
  // 衫要塞入褲（用戶 2026-12-06）：恤衫盒底 = 褲腰（B.leg.top），由 body.js shirtBox 計（唯一來源）。
  const SHORTS_TOP = B.leg.top;
  const SB = shirtBox(layout(gender, section), { tucked: true });
  // 短褲底：矮過 app 嘅 leg.y + d*0.55（chibi 短褲要短啲、圓啲）
  // logo 風：短褲長到近膝（腿睇落短粗），露出嘅小腿好短
  const SHORTS_Y = Math.max(B.leg.y + B.leg.d * 0.4, B.height * 0.24);
  const SOCK_H = Math.max(4, B.height * 0.135);

  const LEG_X = B.leg.w / 2 + B.leg.gap / 2;
  // 手臂要貼住**加闊後**嘅恤衫（徽章喺 x ±10.8，唔會撞到）
  // logo 手臂短、貼身；短袖長度受袖章限制（v 去到 18.7），唔可以縮
  // 袖內側面要貼住恤衫最闊處：(t.w*1.14)/2。所以中軸 = 恤衫半闊 + 袖半闊
  const SLEEVE_W_PLAN = B.sleeve.w * 1.10;
  const ARM_X = (t.w * 1.14) / 2 + SLEEVE_W_PLAN / 2 - 0.6;
  const SHOULDER_Y = top + 0.5;
  const SLEEVE_BOT = SHOULDER_Y - B.sleeve.len;
  const FOREARM_H = B.lowerArm.h; // 全長：手要垂到大腿中段，唔可以停喺腰
  const WRIST_Y = SLEEVE_BOT - FOREARM_H;
  const HAND_CY = WRIST_Y - B.hand.w * 0.5;
  const ARM_TILT = 12; // A-pose 度數

  const HAT_TOP = h.y + h.h;
  const HAT_Y = HAT_TOP - h.h * 0.24;
  const HEAD_CY = h.y + h.h / 2;
  const HRX = h.w / 2;
  const HRY = h.w * 0.55;
  const HRZ = h.w * 0.47;

  /* ---------- 底座 ---------- */
  add({ kind: 'base', y: -0.6, h: 1.2, r: Math.max(B.shoe.w * 1.7, 10), colour: 'base' });

  /* ---------- 鞋（圓頭）---------- */
  for (const side of [-1, 1]) {
    add({
      kind: 'shoe',
      x: side * LEG_X,
      y: SHOE_Z - SHOE_H * 0.35,
      // chibi：鞋放大 18%（細粒大鞋係可愛嘅關鍵）
      w: B.shoe.w * 1.18,
      h: SHOE_H * 1.06,
      d: B.shoe.d * 1.12,
      round: r,
      colour: 'shoe',
    });
  }

  /* ---------- 腿 ---------- */
  // 短褲每隻腳唔可以闊過兩腿中心距離（LEG_X*2 = 14），否則左右融埋變一條裙。
  // 之前用 1.22 倍 = 15.9 闊 → 直接疊埋，所以下身睇落似裙。
  const SHORT_W = Math.min(B.leg.w * 1.10, LEG_X * 2 * 0.94);
  for (const side of [-1, 1]) {
    const x = side * LEG_X;
    add({ kind: 'cyl', x, y: SHOE_H - 1, h: SHORTS_Y - SHOE_H + 2, d: B.leg.w * 1.02, colour: 'skin' });
    add({ kind: 'cyl', x, y: SHOE_H - 0.6, h: SOCK_H, d: B.leg.w * 1.06, colour: 'sock' });
    add({
      kind: 'taperbox',
      x,
      y: SHORTS_Y,
      w0: SHORT_W,
      w1: SHORT_W,
      d0: B.leg.d * 1.06,
      d1: B.leg.d * 1.10,
      h: SHORTS_TOP - SHORTS_Y,
      round: r,
      colour: 'shorts',
    });
  }

  /* ---------- 手臂 ---------- */
  for (const side of [-1, 1]) {
    const tilt = side * ARM_TILT;
    // 袖：圓柱（上闊下窄少少），圓潤唔會似護甲
    add({
      kind: 'cyl',
      x: side * ARM_X,
      y: SLEEVE_BOT,
      h: B.sleeve.len - 0.5,
      d: B.sleeve.w * 1.2,
      dTop: B.sleeve.w * 1.26,
      rotZ: tilt,
      pivotY: SHOULDER_Y,
      colour: 'shirt',
    });
    // 圓膊頭：填平恤衫頂同袖之間嘅直角，睇落圓潤（唔會似護甲）
    add({
      kind: 'egg',
      x: side * (t.w * 0.52 - 2.0),
      y: top - B.sleeve.w * 0.62,
      d: B.sleeve.w * 1.45,
      sy: 0.95,
      sz: 1.1,
      colour: 'shirt',
    });
    add({
      kind: 'cyl',
      x: side * ARM_X,
      y: WRIST_Y,
      h: FOREARM_H + 1.2,
      d: B.lowerArm.w * 1.18,
      rotZ: tilt,
      pivotY: SHOULDER_Y,
      colour: 'skin',
    });
    add({
      kind: 'egg',
      x: side * ARM_X,
      y: HAND_CY,
      d: B.hand.w * 1.12,
      sy: 1.15,
      sz: 0.9,
      rotZ: tilt,
      pivotY: SHOULDER_Y,
      colour: 'skin',
    });
  }

  /* ---------- 恤衫 ----------
     關鍵：徽章貼喺 z = torso.d / 2，所以恤衫**前面板一定要平**。
     之前用 round: 0.95（近乎圓筒）→ 前面變弧面 → 喺 x = ±11 嗰度
     表面退到 z = 7.5，啲章就浮空 1 cm、側面見到縫。
     所以恤衫用細圓角（0.22）：正面平得嚟，側邊仍然圓潤。 */
  add({
    kind: 'taperbox',
    x: 0,
    y: SB.y,
    w0: t.w * 1.02,
    w1: t.w * 1.14,
    d0: t.d * 0.97,
    d1: t.d,
    h: SB.h,
    // 圓角 = min(風格圓角, 0.22)：cute 要圓潤但前面要平（章貼 z = t.d/2），
    // blocky 保持 0.06 嘅方角感。0.22 係「前面仍然平」嘅上限。
    round: Math.min(r, 0.22),
    colour: 'shirt',
  });

  /* ---------- 頭 + 頸 + 耳 + 腮紅（對住 app logo 個 3D 公仔做） ---------- */
  add({ kind: 'egg', x: 0, y: HEAD_CY, z: h.z, d: h.w, sy: 1.04, sz: 0.97, colour: 'skin' });
  // logo 幾乎冇頸：一小截就夠
  add({ kind: 'cyl', x: 0, y: headBottom - 3, h: 6, d: n.w * 1.04, colour: 'skin' });
  // 耳仔
  for (const side of [-1, 1])
    add({ kind: 'egg', x: side * HRX * 0.96, y: HEAD_CY + 0.5, z: h.z, d: 5.0, sy: 1.05, sz: 0.62, colour: 'skin' });
  // 腮紅：logo 係淡淡嘅橢圓，貼喺面珠
  for (const side of [-1, 1]) {
    const p = headPt(HRX, HRY, HRZ, side * 36, -8, 0.02);
    add({ kind: 'egg', x: p[0], y: HEAD_CY + p[1], z: h.z + p[2], d: 5.4, sy: 0.66, sz: 0.3, colour: 'blush' });
  }

  /* ---------- 面部：logo 係「大黑眼珠 + 微笑」，冇眼白 ---------- */
  for (const side of [-1, 1]) {
    const p = headPt(HRX, HRY, HRZ, side * 21, 4, 0.1);
    add({ kind: 'logoEye', x: p[0], y: HEAD_CY + p[1], z: h.z + p[2], d: h.w * 0.185 });
  }
  // 眉：logo 好淡、貼住眼上
  for (const side of [-1, 1]) {
    const p = headPt(HRX, HRY, HRZ, side * 21, 19, 0.04);
    add({ kind: 'brow', x: p[0], y: HEAD_CY + p[1], z: h.z + p[2], w: h.w * 0.155, hh: h.w * 0.022, d: h.w * 0.03, rotZ: side * 6 });
  }
  add({ kind: 'nose', y: HEAD_CY - HRY * 0.04, z: h.z + HRZ * 0.97, scale: h.w / 20 });
  // logo 個口其實係好細嘅一條線：用單一扁橢圓（唔用一排小球，會變一粒粒）
  add({
    kind: 'ellip',
    x: 0,
    y: HEAD_CY - HRY * 0.34,
    z: h.z + HRZ * 0.925,
    d: h.w * 0.085,
    sx: 2.6,
    sy: 0.62,
    sz: 0.55,
    colour: 'mouth',
  });

  /* ---------- 頭髮：貼住頭骨嘅髮帽 + 額前碎髮（唔可以遮住塊面） ---------- */
  if (opts.hair !== false) {
    // 髮帽：比頭大少少、向上向後移，令前額同眼區露皮膚
    add({
      kind: 'hairCap',
      x: 0,
      y: HEAD_CY + h.h * 0.2,
      z: h.z - h.d * 0.12,
      d: h.w * 1.06,
      sy: 0.94,
      sz: 1.0,
      tilt: 10,
      colour: 'hair',
    });
    // 後腦／兩側幾團，令個形唔會太圓
    for (const [az, elev, sc] of [
      [180, 22, 0.34],
      [140, 18, 0.3],
      [220, 18, 0.3],
      [95, 10, 0.26],
      [265, 10, 0.26],
    ]) {
      const p = headPt(HRX, HRY, HRZ, az, elev, 0.45);
      add({ kind: 'tuft', x: p[0], y: HEAD_CY + p[1], z: h.z + p[2], d: h.w * sc, sy: 1.0, sz: 1.0, colour: 'hair' });
    }
    // 額前碎髮：只喺頭頂前方（elev 高），唔會落眼
    for (const [az, elev, tilt] of [
      [-34, 46, -14],
      [-8, 50, -6],
      [18, 47, 6],
      [40, 43, 16],
    ]) {
      const p = headPt(HRX, HRY, HRZ, az, elev, 0.5);
      add({
        kind: 'tuft',
        x: p[0],
        y: HEAD_CY + p[1],
        z: h.z + p[2],
        d: h.w * 0.19,
        sy: 0.85,
        sz: 1.5,
        tiltZ: tilt,
        colour: 'hair',
      });
    }
  }

  /* ---------- 帽 ---------- */
  // 帽要坐喺髮帽（比頭大 1.06 倍）上面，唔可以穿過頭髮
  add({
    kind: 'hat',
    y: HAT_Y + h.h * 0.06,
    z: h.z - h.d * 0.1,
    bandD: h.w * 1.12,
    crownD1: h.w * 1.16,
    crownD2: h.w * 0.7,
    crownH: h.h * 0.24,
    colour: 'hat',
  });

  /* ---------- 領巾 ---------- */
  add({ kind: 'necker', y: top - 0.6, d: n.w + 5.4, hole: n.w * 1.02, h: 2.0, colour: 'hat' });
  add({ kind: 'neckerTail', y: top + 0.4, z: t.d * 0.47, w: 7.0, h: 14.5, colour: 'hat' });

  /* ---------- 徽章（位置由 badgeLayout 決定，唔可以改）---------- */
  const badges = opts.badges ?? [];
  for (const b of badges) {
    if (b.mount === 'torso' && b.x !== undefined) {
      add({
        kind: b.shape === 'circle' ? 'badgeCircle' : 'badgeRect',
        x: b.x,
        y: b.y,
        z: b.z ?? t.d / 2,
        w: b.w,
        h: b.h,
        colour: 'badge',
        key: b.id,
        art: b.art ?? null,
      });
    }
  }

  return {
    section,
    gender,
    style: opts.style ?? 'cute',
    height: B.height,
    parts,
    dims: {
      top,
      HEAD_CY,
      HRX,
      HRY,
      HRZ,
      h,
      t,
      n,
      SHOE_H,
      SHORTS_Y,
      SHORTS_TOP,
      SB,
      SOCK_H,
      LEG_X,
      ARM_X,
      SHOULDER_Y,
      SLEEVE_BOT,
      WRIST_Y,
      HAND_CY,
      ARM_TILT,
      FOREARM_H,
      HAT_Y,
      HAT_TOP,
      B,
    },
  };
}

/** 蛋形表面上一點（az 0 = 正前，+X = 戴者左，elev 正 = 上） */
export function headPt(HRX, HRY, HRZ, azDeg, elevDeg, out) {
  const az = (azDeg * Math.PI) / 180;
  const el = (elevDeg * Math.PI) / 180;
  return [
    HRX * Math.cos(el) * Math.sin(az) * (1 + out / HRX),
    HRY * Math.sin(el) * (1 + out / HRY),
    HRZ * Math.cos(el) * Math.cos(az) * (1 + out / HRZ),
  ];
}

export { clamp };
