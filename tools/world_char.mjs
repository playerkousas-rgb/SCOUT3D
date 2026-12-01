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
import { smoothBox, partShape } from '../src/three/look.js';
import { sleevePose } from '../src/three/badgeLayout.js';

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
/**
 * 比例：**直接用 app 嘅真 cm**（src/three/body.js SCOUT，boy）。
 *
 * 之前用 Q 版自訂比例（身 19.5 闊、袖 8 闊）→ 徽章貼唔到、要縮放估數。
 * 用戶：「你要是完全和章沒有關係我就做另一個 REPO 了」⇒ 制服同章就係重點。
 * 用返 app 尺寸，徽章就可以 1:1 擺，唔使靠比例猜。
 *
 * 但可愛度靠**頭**：app 頭 20 cm，呢度放大到 26 cm（Q 版大頭），
 * 身體照 app 真實比例 —— 大頭 + 真身 = 認得出係童軍，又有公仔感。
 */
const P = {
  // 頭（Q 版：比 app 20 cm 大 30%）
  headR: 13,
  headSquash: 0.94,
  neckR: 4.75,
  neckH: 2,
  // 衫身：app SCOUT boy 真實尺寸
  torsoW: 31,
  torsoH: 50,
  torsoD: 17,
  // 袖：app sleeve { w:10, d:14, len:22 }，臂喺衫身邊
  sleeveW: 10,
  sleeveD: 14,
  armL: 22,
  upperArmW: 8,
  // 腳：app leg { w:13, d:13 }，襪／鞋
  legW: 13,
  legD: 13,
  legL: 26,
  shoeW: 12.5,
  shoeH: 7,
  shoeD: 22,
  // 五官（跟頭半徑縮放）
  eyeR: 2.9,
  blushR: 2.2,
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

/**
 * 軀幹：**唔可以用球體或圓柱**。
 *
 * 徽章係剛性平面（地域章 3.8 × 5 cm）。球體表面任何位置都係曲面，
 * 章嘅兩角一定浮空 —— 實測：半徑 3.3 cm 嘅圓柱，3.8 cm 闊嘅章
 * 兩角離面 0.60 cm；半徑 4.0 cm 都要 0.48 cm。
 *
 * 所以衫身要用 app 嘅 smoothBox：**前面係真平面**（實測 84 個頂點
 * 喺同一 z），邊緣大圓角。咁樣章貼得 0.00 cm，同時睇落唔方。
 */
function torsoGeo() {
  // taper 1 = 直身（app TORSO_PROFILE 已經做咗上下收窄）
  return smoothBox(P.torsoW, P.torsoH, P.torsoD, { ...partShape('torso', P.torsoW, P.torsoH, P.torsoD) });
}

/** 袖：app 嘅袖係 10 闊 × 14 深 × 22 長嘅圓角盒，唔係圓柱 */
function sleeveGeo() {
  return smoothBox(P.sleeveW, P.armL, P.sleeveD, { ...partShape('sleeve', P.sleeveW, P.armL, P.sleeveD) });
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

  /* ---- 腳（由地面起）：app leg 13 闊、shoe 22 深 ---- */
  const shoeTop = S.shoeH; // 鞋底 0、鞋頂 7
  const legY = shoeTop + S.legL / 2;
  for (const s of [-1, 1]) {
    const lx = s * (S.legW / 2 + 0.5); // app leg gap 1 → 兩腿各偏 7
    const leg = new THREE.Mesh(smoothBox(S.legW, S.legL, S.legD, { ...partShape('limb', S.legW, S.legL, S.legD) }), skinM);
    leg.position.set(lx, legY, 0);
    g.add(leg);

    // 襪：套住小腿底 6 cm
    const sock = new THREE.Mesh(smoothBox(S.legW + 0.4, 6, S.legD + 0.4, { ...partShape('limb', S.legW, 6, S.legD) }), sockM);
    sock.position.set(lx, shoeTop + 3, 0);
    g.add(sock);

    // 鞋：app shoe { w:12.5, h:7, d:22, z:3 }
    const shoe = new THREE.Mesh(smoothBox(S.shoeW, S.shoeH, S.shoeD, { ...partShape('shoe', S.shoeW, S.shoeH, S.shoeD) }), shoeM);
    shoe.position.set(lx, S.shoeH / 2, 3);
    g.add(shoe);
  }

  /* ---- 短褲：app waist 81、leg top 80 ---- */
  const shortsH = 24;
  const shortsY = shoeTop + S.legL - shortsH / 2 + 4;
  for (const s of [-1, 1]) {
    const lx = s * (S.legW / 2 + 0.5);
    const leg2 = new THREE.Mesh(smoothBox(S.legW + 3, shortsH, S.legD + 3, { ...partShape('limb', S.legW, shortsH, S.legD) }), shortsM);
    leg2.position.set(lx, shortsY, 0);
    g.add(leg2);
  }

  /* ---- 軀幹：衫腳 = 短褲頂 ---- */
  const torsoY = shortsY + shortsH / 2 + S.torsoH / 2 - 2;
  const torso = new THREE.Mesh(torsoGeo(), shirtM);
  torso.position.y = torsoY;
  g.add(torso);
  const shoulderY = torsoY + S.torsoH / 2; // app 膊頭 = 127

  /* ---- 手臂：app armX = torso.w/2 + upperArm.w/2 + 0.3 ---- */
  const armX = S.torsoW / 2 + S.upperArmW / 2 + 0.3;
  const armTop = shoulderY; // 袖頂 = 膊頭
  const armCY = armTop - S.armL / 2;
  for (const s of [-1, 1]) {
    // 袖：app 嘅圓角盒（10 × 22 × 14），唔係圓柱、唔係膠囊
    const arm = new THREE.Mesh(sleeveGeo(), shirtM);
    arm.position.set(s * armX, armCY, 0);
    arm.rotation.z = s * 0.06; // app 微微外傾
    g.add(arm);

    // 手：袖下面
    const hand = new THREE.Mesh(smoothBox(S.upperArmW * 0.85, 11, S.upperArmW * 0.62, { ...partShape('hand', S.upperArmW, 11, S.upperArmW) }), skinM);
    hand.position.set(s * armX, armTop - S.armL - 5, 0);
    hand.rotation.z = s * 0.06;
    g.add(hand);
  }

  /* ---- 制服細節（app 有，我第一版漏咗）----
   * 呢啲係「好唔好睇」嘅關鍵：淨色圓角盒永遠似積木，
   * 有袋、有袋蓋、有前襟、有鈕、有袖口縫線，就認得出係童軍恤。
   * 全部用薄板貼喺衫身前面平面（z = torsoFrontZ），唔會影響徽章位置。
   */
  const dk = (hex, k = 0.82) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  // app 嘅袋同前襟係**同色**，只係多條邊界線 —— 唔可以調深，
  // 調深就變補丁（第一版試過 0.86/0.92，好難睇）。
  const placketM = mat(dk(C.shirt, 0.94), 0.66);
  const pocketM = mat(dk(C.shirt, 0.97), 0.7);
  const buttonM = mat('#E8E2D4', 0.5);
  const frontZ = S.torsoD / 2;

  // 前襟（恤衫鈕門條）：一條窄直條，由領口落到衫腳
  const placket = new THREE.Mesh(smoothBox(2.6, S.torsoH - 6, 0.5, { ...partShape(null, 2.6, S.torsoH, 0.5) }), placketM);
  placket.position.set(0, torsoY + 1, frontZ + 0.06);
  g.add(placket);

  // 鈕：5 粒細圓（app 恤衫有鈕）
  for (let i = 0; i < 5; i++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), buttonM);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, torsoY + S.torsoH / 2 - 8 - i * 7.5, frontZ + 0.5);
    g.add(btn);
  }

  // 胸袋 ×2（app pocket：x 8.6、闊 11、高 13.5、袋蓋 4.5、離膊頭 15.5）
  const PK = { x: 8.6, w: 11, h: 13.5, flap: 4.5, top: 15.5 };
  const pkTop = shoulderY - PK.top;
  for (const sg of [-1, 1]) {
    const body = new THREE.Mesh(smoothBox(PK.w, PK.h, 0.55, { ...partShape(null, PK.w, PK.h, 0.55) }), pocketM);
    body.position.set(sg * PK.x, pkTop - PK.h / 2, frontZ + 0.08);
    g.add(body);

    // 袋蓋：橫過袋口，微微闊過袋
    const flap = new THREE.Mesh(smoothBox(PK.w + 0.6, PK.flap, 0.7, { ...partShape(null, PK.w, PK.flap, 0.7) }), pocketM);
    flap.position.set(sg * PK.x, pkTop - PK.flap / 2 + 0.3, frontZ + 0.14);
    g.add(flap);
  }

  // 袖口縫線（app sleeve.band = 2 cm，喺離膊頂 20 cm）
  const bandY = shoulderY - (S.armL - 2);
  for (const sg of [-1, 1]) {
    const band = new THREE.Mesh(
      smoothBox(S.sleeveW + 0.5, 2, S.sleeveD + 0.5, { ...partShape('sleeve', S.sleeveW, 2, S.sleeveD) }),
      placketM,
    );
    band.position.set(sg * armX, bandY, 0);
    g.add(band);
  }

  // 領：兩片向後斜嘅小片（app 恤衫領）
  for (const sg of [-1, 1]) {
    const col = new THREE.Mesh(smoothBox(7, 5, 0.6, { ...partShape(null, 7, 5, 0.6) }), placketM);
    col.position.set(sg * 3.2, shoulderY - 2.5, frontZ - 0.6);
    col.rotation.z = sg * 0.32;
    col.rotation.x = -0.22;
    g.add(col);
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
  g.userData.probe = {
    shoulderY, // 膊頭頂（袖頂）
    armX, // 袖中軸 x
    sleeveW: S.sleeveW, // 袖闊（圓角盒，外側面平）
    sleeveD: S.sleeveD, // 袖深
    armLen: S.armL,
    torsoFrontZ: S.torsoD / 2, // 衫身前面平面 z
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
function sleevePatch({ colour, w, h, thickness = 0.12 }) {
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
  const Pb = char.userData.probe;
  const out = [];

  for (const it of items) {
    const w = it.w * (opts.scale ?? 1);
    const h = it.h * (opts.scale ?? 1);

    if (it.mount === 'l' || it.mount === 'r') {
      /*
       * 袖章位置：**直接用 app 嘅 sleevePose()**（src/three/badgeLayout.js）。
       * 唔可以自己估 —— 之前估錯三次（變側板、飛出體外、同手臂一樣粗）。
       *
       * sleevePose(side, sleeveW, seamY, p) 回傳：
       *   position = [s*(sleeveW/2 + eps), seamY - p.v, -s*p.u]
       *   rotY     = s * π/2
       * 即：x 貼外側面、y 由袖頂（膊頭）向下量 v、z 沿袖周前後。
       */
      const pose = sleevePose(it.mount, Pb.sleeveW, Pb.shoulderY, it);
      const patch = sleevePatch({ colour: it.colour ?? '#EDE2C8', w, h });
      // 手臂 group 本身喺 s * armX（左袖 +x、右袖 −x）。
      // pose.position[0] 係「相對手臂中軸」嘅偏移，所以要加 s * armX，
      // 唔可以淨係加 armX —— 否則袖章會跌落衫身入面（實測 x=14.7 < 衫半闊 15.5）。
      const sgn = it.mount === 'l' ? 1 : -1;
      patch.position.set(sgn * Pb.armX + pose.position[0], pose.position[1], pose.position[2]);
      patch.rotation.y = pose.rotY;
      char.add(patch);
      out.push(patch);
    } else if (it.mount === 'torso') {
      /*
       * 胸章：x/y 直接係 app cm（x 正 = 佩戴者左，即 +x；y 係離地）。
       * 角色用同一比例，所以只要把 app 嘅「離地 cm」換成角色座標：
       *   y_char = app_y - (app 膊頭高度 - 角色膊頭高度)
       * 咁胸章同膊頭嘅相對位置就同 app 完全一樣。
       */
      const APP_SHOULDER = 127; // scout boy 膊頭離地 cm（body.js）
      const cy = Pb.shoulderY - (APP_SHOULDER - (it.y ?? 0));
      const patch = sleevePatch({ colour: it.colour ?? '#F2E8D2', w, h });
      // 貼面：衫前面 z + 章半厚（唔可以加全厚，否則浮空 0.06 cm）
      patch.position.set(it.x ?? 0, cy, Pb.torsoFrontZ + 0.06);
      char.add(patch);
      out.push(patch);
    }
  }

  char.userData.badgeCount = out.length;
  char.userData.triangles = countTris(char);
  return out;
}
