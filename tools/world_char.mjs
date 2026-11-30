/**
 * SCOUT3D · © SCOUT SYSTEM
 * Scout World 3D 角色（B 線）— 低面數、可自訂、免費、可重現。
 *
 * 呢個唔係 A（制服驗證）。A 要章位置一毫米準，用 app 本身嘅 src/three/。
 * B 係「成員喺 World 裡面嘅虛擬身份」：要可愛、要認得出、要輕、要可以換零件。
 * 所以：
 *   - 唔理徽章座標
 *   - 比例用 Q 版（大頭、短手腳）
 *   - 全部用 three.js 曲面（capsule / sphere / lathe）→ 有平滑 normals
 *   - 面數控制在遊戲可用範圍（< 20k 三角）
 *
 * 用完可以：
 *   buildCharacter() → THREE.Group（可以塞落任何 three.js 場景）
 *   exportGlb()     → 由 src/lib/export3d.js 出 GLB
 *
 * 用法：
 *   node tools/world_char.mjs [--out tools/out/char.png]
 */
import * as THREE from 'three';

/* ---------------- 調色 ---------------- */
export const PALETTE = {
  skin: '#F2C6A0',
  hair: '#4A2F24',
  shirt: '#D9702C', // 橙（跟 app logo）
  necker: '#8E2F3A', // 棗紅領巾
  shorts: '#2E4A6B', // 深藍短褲
  sock: '#E8E4DC',
  shoe: '#2E3A4A',
  eye: '#1A1410',
  blush: '#E89080',
  mouth: '#8A3A34',
};

/* ---------------- 比例（cm 為單位，之後整體縮放） ---------------- */
const P = {
  headR: 15, // 頭半徑 → 直徑 30
  headSquash: 0.94, // 微微壓扁
  neckR: 3.4,
  neckH: 1.4,
  torsoW: 19.5,
  torsoH: 16,
  torsoD: 12,
  armR: 4.0,
  armL: 18,
  legR: 5.2,
  legL: 14,
  eyeR: 3.1,
  blushR: 2.5,
};

/* ---------------- 小工具 ---------------- */
const mat = (hex, rough = 0.62) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: rough, metalness: 0, flatShading: false });

/** 圓頭：球體壓扁 ＋ 下巴收窄（用 scale 造蛋形，唔會有尖角） */
function headGeo(r) {
  const g = new THREE.SphereGeometry(r, 40, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    // 下半部（下巴）收窄少少，上面飽滿 → 蛋形
    const t = (y / r + 1) / 2; // 0 = 底, 1 = 頂
    const k = 0.82 + 0.18 * Math.sin(Math.PI * t);
    p.setX(i, p.getX(i) * k * 0.98);
    p.setZ(i, p.getZ(i) * k * 1.0);
    p.setY(i, y * P.headSquash);
  }
  g.computeVertexNormals();
  return g;
}

/** 軀幹：用 Lathe 造一個圓潤嘅桶（上窄下闊），再用 scale 壓扁前後 */
function torsoGeo() {
  const w = P.torsoW / 2;
  const d = P.torsoD / 2;
  const h = P.torsoH;
  const pts = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // 衫身：上下略收窄、中段接近直身（唔可以太鼓，否則變球）
    const rr = 0.80 + 0.20 * Math.sin(Math.PI * t);
    pts.push(new THREE.Vector2(rr * w, -h / 2 + h * t));
  }
  const g = new THREE.LatheGeometry(pts, 32);
  g.scale(1, 1, d / w); // 前後壓扁
  g.computeVertexNormals();
  return g;
}

function capsule(r, len, seg = 12) {
  // three r170：CapsuleGeometry(radius, length, capSeg, radialSeg)
  return new THREE.CapsuleGeometry(r, len, 6, seg);
}

/* ---------------- 主角 ---------------- */
export function buildCharacter(opts = {}) {
  const C = { ...PALETTE, ...(opts.palette ?? {}) };
  const S = { ...P, ...(opts.proportions ?? {}) };
  const g = new THREE.Group();
  g.name = 'scout-character';

  const skinM = mat(C.skin, 0.68);
  const hairM = mat(C.hair, 0.55);
  const shirtM = mat(C.shirt, 0.62);
  const shortsM = mat(C.shorts, 0.62);
  const sockM = mat(C.sock, 0.7);
  const shoeM = mat(C.shoe, 0.45);
  const eyeM = mat(C.eye, 0.22);
  const whiteM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.35 });
  const blushM = mat(C.blush, 0.85);
  const mouthM = mat(C.mouth, 0.5);
  const neckerM = mat(C.necker, 0.6);

  /* ---- 腳（由地面起） ---- */
  const legY = S.legL / 2 + 3;
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(capsule(S.legR, S.legL - S.legR * 2), skinM);
    leg.position.set(s * S.legR * 1.05, legY, 0);
    g.add(leg);

    // 鞋：圓頭扁盒（用扁球 + 盒混合太貴，改用球壓扁）
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(S.legR * 1.15, 20, 14), shoeM);
    shoe.scale.set(1, 0.62, 1.5);
    shoe.position.set(s * S.legR * 1.05, S.legR * 0.42, S.legR * 0.35);
    g.add(shoe);

    // 襪：短一截，套住小腿底
    const sock = new THREE.Mesh(capsule(S.legR * 1.04, 3.4), sockM);
    sock.position.set(s * S.legR * 1.05, S.legR * 0.95 + 2.2, 0);
    g.add(sock);
  }

  /* ---- 短褲（一個圓桶，蓋住兩條腿頂） ---- */
  const shortsGeo = new THREE.CylinderGeometry(S.torsoW * 0.5, S.torsoW * 0.56, S.legL * 0.62, 28, 1, false);
  const shorts = new THREE.Mesh(shortsGeo, shortsM);
  shorts.position.set(0, legY + S.legL * 0.5 + S.legL * 0.30, 0);
  shorts.scale.z = S.torsoD / S.torsoW;
  g.add(shorts);

  /* ---- 軀幹 ---- */
  const torsoY = legY + S.legL * 0.5 + S.legL * 0.60 + S.torsoH * 0.5;
  const torso = new THREE.Mesh(torsoGeo(), shirtM);
  torso.position.y = torsoY;
  g.add(torso);

  /* ---- 手臂：貼身上，微微外傾 ---- */
  const armY = torsoY + S.torsoH * 0.22;
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(capsule(S.armR, S.armL - S.armR * 2), shirtM);
    arm.position.set(s * (S.torsoW * 0.5 + S.armR * 0.75), armY, 0);
    arm.rotation.z = s * 0.13;
    g.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(S.armR * 1.02, 16, 12), skinM);
    hand.position.set(s * (S.torsoW * 0.5 + S.armR * 0.9), armY - S.armL * 0.5 + S.armR * 0.4, 0);
    g.add(hand);
  }

  /* ---- 頸 ---- */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(S.neckR, S.neckR * 1.1, S.neckH * 2, 16), skinM);
  neck.position.y = torsoY + S.torsoH * 0.5 + S.neckH * 0.5;
  g.add(neck);

  /* ---- 頭 ---- */
  const headY = neck.position.y + S.neckH + S.headR * 0.86;
  const head = new THREE.Mesh(headGeo(S.headR), skinM);
  head.position.y = headY;
  g.add(head);

  const headG = new THREE.Group();
  headG.position.y = headY;
  g.add(headG);

  /* ---- 眼：大黑球 + 高光（無眼白） ---- */
  const eyeZ = S.headR * 0.90;
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(S.eyeR, 24, 18), eyeM);
    eye.position.set(s * S.headR * 0.34, S.headR * 0.06, eyeZ);
    eye.scale.set(1, 1.14, 0.62);
    headG.add(eye);

    const hi = new THREE.Mesh(new THREE.SphereGeometry(S.eyeR * 0.34, 12, 10), whiteM);
    hi.position.set(s * S.headR * 0.34 - S.eyeR * 0.3, S.headR * 0.06 + S.eyeR * 0.42, eyeZ + S.eyeR * 0.4);
    headG.add(hi);

    // 腮紅
    const bl = new THREE.Mesh(new THREE.SphereGeometry(S.blushR, 16, 12), blushM);
    bl.position.set(s * S.headR * 0.62, -S.headR * 0.24, S.headR * 0.68);
    bl.scale.set(1, 0.62, 0.24);
    headG.add(bl);
  }

  /* ---- 嘴：一個扁橢圓（唔用一排球） ---- */
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(S.headR * 0.075, 18, 12), mouthM);
  mouth.position.set(0, -S.headR * 0.34, S.headR * 0.93);
  mouth.scale.set(2.1, 0.6, 0.35);
  headG.add(mouth);

  /* ---- 頭髮：一個髮帽（比頭略大）+ 額前碎髮 + 後腦幾團 ---- */
  // 髮帽：只覆蓋頭頂 40%（之前 56% 會蓋住眼）
  const capGeo = new THREE.SphereGeometry(S.headR * 1.05, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.40);
  const cap = new THREE.Mesh(capGeo, hairM);
  cap.position.y = headY + S.headR * 0.02;
  cap.rotation.x = -0.10;
  g.add(cap);

  // 後腦髮團
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * 0.32 + (i / 4) * Math.PI * 0.64; // 只放後方 ±58°
    const t = new THREE.Mesh(new THREE.SphereGeometry(S.headR * 0.26, 14, 10), hairM);
    t.position.set(Math.sin(a) * S.headR * 0.74, headY - S.headR * 0.10, -Math.cos(a) * S.headR * 0.80);
    t.scale.set(1, 0.9, 0.9);
    g.add(t);
  }

  // 額前碎髮（elev 高，唔會落眼）
  // 額前碎髮：y 全部 ≥ 0.62（眼喺 0.06，唔會遮住）
  const fringe = [
    [-0.52, 0.62, 0.56],
    [-0.26, 0.78, 0.52],
    [0.02, 0.86, 0.50],
    [0.28, 0.78, 0.52],
    [0.54, 0.62, 0.55],
  ];
  for (const [x, y, z] of fringe) {
    const t = new THREE.Mesh(new THREE.SphereGeometry(S.headR * 0.22, 14, 10), hairM);
    t.position.set(x * S.headR, headY + y * S.headR, z * S.headR);
    t.scale.set(1.2, 0.75, 0.7);
    g.add(t);
  }

  /* ---- 領巾：一圈扁環 + 前方三角 ---- */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(S.neckR * 1.9, S.neckR * 0.55, 10, 28), neckerM);
  ring.position.y = torsoY + S.torsoH * 0.5 + 0.6;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(S.neckR * 1.5, S.neckR * 4.2, 4), neckerM);
  tail.position.set(0, torsoY + S.torsoH * 0.5 - S.neckR * 1.6, S.torsoD * 0.42);
  tail.rotation.set(Math.PI, 0, Math.PI / 4);
  tail.scale.set(1, 1, 0.35);
  g.add(tail);

  /* ---- 量度資料（俾徽章貼面用） ---- */
  // 袖：以膊頭為基準，v = 離膊頭頂幾多 cm（同 app 嘅 badgeLayout 一致）
  // 胸：前面平面 z
  const armX = S.torsoW * 0.5 + S.armR * 0.75;
  g.userData.probe = {
    shoulderY: armY + S.armL * 0.5, // 膊頭頂
    armX, // 袖中軸 x
    armR: S.armR, // 袖半徑（膠囊半徑）
    armLen: S.armL,
    torsoFrontZ: (S.torsoD / 2) * 0.80, // 衫身最前（lathe 半徑 0.80 × 半深）
    torsoY, // 衫身中心 y
    torsoH: S.torsoH,
    torsoW: S.torsoW,
    torsoD: S.torsoD,
  };
  g.userData.triangles = countTris(g);
  g.userData.height = headY + S.headR * 1.05;
  return g;
}

function countTris(obj) {
  let n = 0;
  obj.traverse((o) => {
    if (o.isMesh) {
      const p = o.geometry.attributes.position;
      n += (o.geometry.index ? o.geometry.index.count : p.count) / 3;
    }
  });
  return Math.round(n);
}

export default buildCharacter;

/* ============================================================
 * 實體徽章（唔用貼圖）
 * ============================================================
 * 用戶要求：「放大後清楚，但縮小後唔可以變沒有，因為 3D 公仔係真實
 * 存在嘅」。所以徽章一定係**有厚度嘅實體幾何**，唔可以係 billboard
 * 貼圖。貼圖喺遠處會被 mipmap 糊成一片、或者被 LOD 剔除。
 *
 * 位置規則抄 app 嘅 badgeLayout：
 *   袖章：v = 離膊頭頂幾多 cm（沿袖中軸向下）、u = 沿袖周向前後
 *   胸章：x/y 直接喺衫身正面
 * 但有兩個必要嘅調整（Q 版比例）：
 *   1. 徽章按公仔比例放大 — 真 1:1 喺 70 cm 公仔上係一粒點
 *   2. 袖章貼喺膠囊表面（用球座標計角度）
 */

/** 一個袖章：貼喺袖子（膠囊）外側表面 */
function sleevePatch({ colour, w, h, thickness = 0.22 }) {
  const g = new THREE.BoxGeometry(w, h, thickness, 1, 1, 1);
  // 前面微微圓角感：用 scale 收邊（盒保持平，方便認得係章）
  const m = mat(colour, 0.55);
  return new THREE.Mesh(g, m);
}

/**
 * 喺角色身上加徽章。
 * @param {THREE.Group} char buildCharacter() 出嘅 group
 * @param {Array} items [{ mount:'l'|'r'|'torso', u, v, w, h, x, y, colour, shape }]
 *                （直接用 app 嘅 badgeLayout 輸出，座標系一致）
 * @param {{scale?:number}} opts scale = 徽章放大倍數（預設 1.6）
 */
export function addBadges(char, items, opts = {}) {
  const P2 = char.userData.probe;
  // 徽章尺寸：app 用真 cm（地域章 3.8×5），但角色袖半徑只有 3.3 cm、
  // 衫身半闊 8.5 cm。1:1 會變成「同一條手臂咁闊嘅板」。
  // 0.42 ≈ 章佔袖闊 1/3，放大睇得清、縮細仍然見到。
  const K = opts.scale ?? 0.42;
  const out = [];
  for (const it of items) {
    if (it.mount === 'l' || it.mount === 'r') {
      const s = it.mount === 'r' ? 1 : -1; // app：'r' 喺 +x（佩戴者右 = 畫面左）
      // v = 離膊頭頂落幾多；v 增 → y 減
      // app 嘅 v 係「離膊頭落幾多 cm」，但 app 袖長 22–25 cm、角色袖長 ~17 cm，
      // 所以要按比例壓縮，否則章會跌落袖以外。
      const vk = opts.vScale ?? P2.armLen / 22;
      const y = P2.shoulderY - it.v * vk;
      const w = it.w * K;
      const h = it.h * K;
      // u = 沿袖周向前後；u 增 → 向後（-z）
      const uu = (it.u ?? 0) * (opts.uScale ?? 1);
      // 貼喺膠囊外側面：x = 中軸 + 半徑，z = 沿周
      // 袖章貼喺膠囊外側：x = 中軸 + 半徑，唔好再靠 rotation 轉面
      // （盒本身已經有厚度，唔需要轉 90°；轉咗會變一塊側板）
      // 貼喺膠囊外側表面：半徑 = armR，再加徽章半厚
      const cx = s * (P2.armX + P2.armR + 0.1);
      const patch = sleevePatch({ colour: it.colour ?? '#F0E6D2', w, h });
      patch.position.set(cx, y, -uu);
      patch.rotation.y = s * Math.PI * 0.5; // 面朝外（+x 或 -x）
      char.add(patch);
      out.push(patch);
    } else if (it.mount === 'torso') {
      // 胸章：x 直接對應（app 用 cm，x 正 = 佩戴者左）
      const w = it.w * K;
      const h = it.h * K;
      // app 嘅 x 係 cm（離中線）；角色都係 cm，所以 1:1，但要按 Q 版比例縮
      // 角色衫半闊 = torsoW/2（17/2 = 8.5），app 胸章 x 最多 ±8.6 → 剛好
      const cx = (it.x ?? 0) * (opts.xScale ?? 1);
      // app 嘅 y 係離地 cm（例如 102.5）；角色膊頭喺 shoulderY
      // 用「胸章離膊頭幾多」對應，唔好直接乘
      const APP_TOP = 127; // scout 膊頭離地 127 cm
      const cy = P2.shoulderY - (APP_TOP - (it.y ?? 0)) * (opts.yScale ?? 0.42);
      const patch = sleevePatch({ colour: it.colour ?? '#F0E6D2', w, h });
      patch.position.set(cx, cy, P2.torsoFrontZ + 0.3);
      char.add(patch);
      out.push(patch);
    }
  }
  char.userData.badgeCount = out.length;
  char.userData.triangles = countTris(char);
  return out;
}
