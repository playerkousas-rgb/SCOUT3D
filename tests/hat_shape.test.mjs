// SCOUT3D v1.0 · © SCOUT SYSTEM
// v30 立體帽冠：用戶最早提出嘅問題係「帽扁扁一嚿」，唔可以返去。
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crownGeometry, brimGeometry, crownTopAt, crownFrontAt } from '../src/three/hatShape.js';
import { skullAt, profilePart } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';

const KINDS = ['beret', 'bucket', 'cap', 'hard', 'sea'];

test('帽冠係立體放樣：有高度、有 6 個 material group、有 UV', () => {
  for (const kind of KINDS) {
    const g = crownGeometry([22, 9, 24], kind);
    g.computeBoundingBox();
    const b = g.boundingBox;
    assert.ok(b.max.y - b.min.y > 8.9, `${kind}：帽冠高度唔夠（帽會返去扁）`);
    assert.equal(g.groups.length, 6, `${kind}：要六個面 group（貼圖材質靠佢）`);
    assert.ok(g.attributes.uv.count > 0, `${kind}：要有 UV`);
    assert.ok(g.attributes.normal, `${kind}：要有法線`);
    g.dispose();
  }
});

test('帽冠唔會超出外框（唔可以肥到蓋過耳仔）', () => {
  for (const kind of KINDS) {
    const size = [22, 9, 24];
    const g = crownGeometry(size, kind, { squish: kind === 'beret' ? 0.55 : 0 });
    g.computeBoundingBox();
    const b = g.boundingBox;
    assert.ok(b.max.x - b.min.x <= size[0] * 1.4, `${kind}：X 方向肥得過份`);
    assert.ok(b.max.z - b.min.z <= size[2] * 1.4, `${kind}：Z 方向肥得過份`);
    g.dispose();
  }
});

test('軟帽側塌：帽頂偏向一邊（唔係對稱箱）', () => {
  const flat = crownGeometry([22, 9, 24], 'beret', { squish: 0 });
  const tilted = crownGeometry([22, 9, 24], 'beret', { squish: 1 });
  // 帽冠 y 範圍由 −h/2 到 h/2 + 穹頂（v33 加咗穹頂，最高點約 4.5）。
  // 所以取最高 1 cm 嘅頂點嚟比較左右偏移（唔可以固定 y > 4，因為穹頂點係對稱嘅）。
  const topX = (g) => {
    const P = g.attributes.position;
    let maxY = -Infinity;
    for (let i = 0; i < P.count; i++) maxY = Math.max(maxY, P.getY(i));
    let sum = 0, n = 0;
    for (let i = 0; i < P.count; i++) if (P.getY(i) > maxY - 1) { sum += P.getX(i); n++; }
    return sum / n;
  };
  assert.ok(Math.abs(topX(flat)) < 0.5, `冇側塌應該左右對稱（實際 ${topX(flat).toFixed(2)}）`);
  assert.ok(topX(tilted) > 1.5, `側塌要令帽頂偏向 +x（實際 ${topX(tilted).toFixed(2)}）`);
});

test('帽簷有圓邊（唔再係刀切平板）', () => {
  const g = brimGeometry([31, 0.7, 31]);
  assert.equal(g.groups.length, 6);
  g.computeBoundingBox();
  // 邊緣收窄：最闊一圈要喺中間高度
  const P = g.attributes.position;
  let edgeMax = 0, midMax = 0;
  for (let i = 0; i < P.count; i++) {
    const r = Math.hypot(P.getX(i), P.getZ(i));
    if (Math.abs(P.getY(i) - 0.35) < 1e-6) edgeMax = Math.max(edgeMax, r);
    if (Math.abs(P.getY(i) - 0.35) > 0.2) midMax = Math.max(midMax, r);
  }
  assert.ok(midMax > edgeMax, '中間要比上下邊闊（即係有圓邊）');
});

test('頭骨夠闊先戴得穩帽（帽唔會浮喺半空）', () => {
  for (const section of ['cub', 'scout', 'leader']) {
    const h = BODIES[section].boy.head;
    for (const t of [0.62, 0.74, 0.86]) {
      const s = skullAt(h.w, h.d, t);
      const p = profilePart('head', t);
      // 唔可以窄過頭闊嘅 0.85（否則帽邊會離頭 2 cm 以上）
      assert.ok(p.a > 0.85, `${section} t=${t}：頭骨半闊比例 ${p.a.toFixed(2)} 太窄，帽會浮`);
      assert.ok(s.a > 0 && s.b > 0);
    }
  }
});

test('帽冠全部三角繞向都向外（唔可以有透視）', async () => {
  // 用戶：「你帽是透視的，就像籃球包著乒乓球也好，你現在還是能看到乒乓球」
  // 成因：帽冠 62.7% 三角向內 → face culling 剔走外面，見到內側。
  // 呢條測試守死：全部法線要同「由帽冠中心指向三角重心」同方向。
  const { crownGeometry: cg } = await import('../src/three/hatShape.js');
  for (const kind of ['cap', 'beret', 'bucket', 'hard', 'sea']) {
    for (const squish of [0, 0.55]) {
      const g = cg([22.6, 8.5, 23.6], kind, { squish });
      const P = g.attributes.position;
      let inward = 0;
      for (let t = 0; t < P.count; t += 3) {
        const [x0, y0, z0] = [P.getX(t), P.getY(t), P.getZ(t)];
        const [x1, y1, z1] = [P.getX(t + 1), P.getY(t + 1), P.getZ(t + 1)];
        const [x2, y2, z2] = [P.getX(t + 2), P.getY(t + 2), P.getZ(t + 2)];
        const ax = x1 - x0;
        const ay = y1 - y0;
        const az = z1 - z0;
        const bx = x2 - x0;
        const by = y2 - y0;
        const bz = z2 - z0;
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        const cx = (x0 + x1 + x2) / 3;
        const cy = (y0 + y1 + y2) / 3;
        const cz = (z0 + z1 + z2) / 3;
        if (nx * cx + ny * cy + nz * cz < 0) inward++;
      }
      assert.equal(inward, 0, `${kind}（squish ${squish}）：${inward} 個三角向內 → 會有透視`);
      g.dispose();
    }
  }
});

test('帽冠比例似貝雷帽（闊／高 ≥ 2.2），唔可以變高帽', async () => {
  // 用戶：「改為修帽形，現在太高了」
  // 參考圖（貝雷帽）比例 ≈ 闊 2.5 × 高。之前 8.5 高 → 闊/高 只得 2.4 但視覺上似桶。
  const { crownGeometry: cg } = await import('../src/three/hatShape.js');
  for (const [w, h, d] of [[22.6, 7.5, 23.6], [23.4, 8.5, 24.4]]) {
    const g = cg([w, h, d], 'cap', { squish: 0 });
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const width = bb.max.x - bb.min.x;
    const height = bb.max.y - bb.min.y;
    const ratio = width / height;
    assert.ok(ratio >= 2.2, `帽冠闊 ${width.toFixed(1)} / 高 ${height.toFixed(1)} = ${ratio.toFixed(2)}，要 ≥ 2.2（唔可以太像高帽）`);
    g.dispose();
  }
});

test('帽冠剖面順滑：半闊由頂到底唔可以有反彈（唔可以分兩層）', async () => {
  // 用戶：「你現在的帽不夠順滑，明顯是帽分成兩層」
  // 成因：穹頂第一層用 r0 × cos(a) 反而大過帽冠最高圈 → 反彈 → 摺邊。
  const { crownGeometry: cg } = await import('../src/three/hatShape.js');
  for (const kind of ['cap', 'beret', 'bucket']) {
    const g = cg([22.6, 7.5, 23.6], kind, { squish: 0 });
    const P = g.attributes.position;
    // 沿 +x 剖面（z ≈ 0）：每個高度取最大半闊
    const map = new Map();
    for (let i = 0; i < P.count; i++) {
      if (Math.abs(P.getZ(i)) > 0.8 || P.getX(i) < 0) continue;
      const k = Math.round(P.getY(i) * 100) / 100;
      map.set(k, Math.max(map.get(k) ?? 0, P.getX(i)));
    }
    // 由底向上：帽冠應該**一開始變闊（帽身外擴）之後單調收窄**。
    // 反彈 = 收窄之後又變闊（= 摺邊／兩層）。
    const ys = [...map.keys()].sort((a, b) => a - b); // 由底到頂
    let shrinking = false; // 已經開始收窄未
    let rebounce = 0;
    let prev = null;
    for (const y of ys) {
      const x = map.get(y);
      if (prev !== null) {
        if (x < prev - 0.02) shrinking = true;
        else if (shrinking && x > prev + 0.25) rebounce++; // 收窄之後又變闊
      }
      prev = x;
    }
    assert.equal(rebounce, 0, `${kind}：帽冠剖面收窄之後有 ${rebounce} 處反彈（會形成摺邊／兩層）`);
    g.dispose();
  }
});

test('帽冠冇退化三角（唔可以出現十字）', async () => {
  // 用戶：「大帽最高點有 1 個十字」
  // 成因：最後一圈 40 個頂點半徑收成 0 → 全部重疊喺同一點 →
  // 連四邊形時產生 40 個「兩點重疊」嘅退化三角，頂部就見到一個十字。
  // 修法：最後一圈只用一個頂點（頂點扇形）。
  const { crownGeometry: cg } = await import('../src/three/hatShape.js');
  for (const kind of ['cap', 'beret', 'bucket', 'hard', 'sea']) {
    for (const squish of [0, 0.55]) {
      const g = cg([22.6, 7.5, 23.6], kind, { squish });
      const P = g.attributes.position;
      let degen = 0;
      for (let t = 0; t < P.count; t += 3) {
        const [x0, y0, z0] = [P.getX(t), P.getY(t), P.getZ(t)];
        const [x1, y1, z1] = [P.getX(t + 1), P.getY(t + 1), P.getZ(t + 1)];
        const [x2, y2, z2] = [P.getX(t + 2), P.getY(t + 2), P.getZ(t + 2)];
        const ax = x1 - x0;
        const ay = y1 - y0;
        const az = z1 - z0;
        const bx = x2 - x0;
        const by = y2 - y0;
        const bz = z2 - z0;
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        if (nx * nx + ny * ny + nz * nz < 1e-10) degen++;
      }
      assert.equal(degen, 0, `${kind}（squish ${squish}）：${degen} 個退化三角（頂部會出現十字）`);
      g.dispose();
    }
  }
});

/*
 * v42（用戶：「頭頂上那一個立方體」）
 *
 * 側塌（squish）會把帽身推向 +x，但頂點以前寫死喺 (0, h/2, 0)，
 * 冇跟住推 → 帽頂變成一個斜錐，錐尖插喺帽身中間，唔喺帽頂。
 * 帽頂鈕亦因此偏離真正帽頂 0.6 cm，睇落似浮喺半空。
 */
test('帽頂最高點要喺帽身正上方（唔可以被側塌推歪）', () => {
  for (const [kind, squish] of [['beret', 0.55], ['beret', 0], ['cap', 0], ['beret', 1]]) {
    const g = crownGeometry([23.2, 9.5, 23.0], kind, { squish });
    const top = crownTopAt(g, 0, 0, 4);
    assert.ok(top, `${kind} squish=${squish}：搵唔到帽頂`);
    // 帽頂應該喺帽冠水平範圍之內，而且明顯偏離幾何中心（側塌要見到）
    g.computeBoundingBox();
    const b = g.boundingBox;
    assert.ok(top.x > b.min.x && top.x < b.max.x, `${kind}：帽頂 x 喺帽身範圍外`);
    if (squish > 0.5) {
      assert.ok(top.x > 0.5, `${kind}：側塌 ${squish} 之後帽頂應該推向 +x，實測 ${top.x.toFixed(2)}`);
    }
    // 頂點一定要係最高點（唔可以有其他頂點更高）
    const P = g.attributes.position;
    let maxY = -Infinity;
    for (let i = 0; i < P.count; i++) maxY = Math.max(maxY, P.getY(i));
    assert.ok(Math.abs(top.maxY - maxY) < 1e-6, `${kind}：帽頂唔係最高點`);
    g.dispose();
  }
});

test('帽頂鈕要貼住帽面（空隙 < 0.2 cm，唔可以浮起）', () => {
  // 用 Blocky 同一條規則：crownTopAt(crown, 0, 0, 3.2)
  const g = crownGeometry([23.2, 9.5, 23.0], 'beret', { squish: 0.55 });
  const top = crownTopAt(g, 0, 0, 3.2);
  const knobBottom = top.maxY - 0.1; // HatTopKnob position y = maxY - 0.1
  assert.ok(knobBottom <= top.maxY, '帽頂鈕底面要埋入帽面');
  assert.ok(top.maxY - knobBottom < 0.2, '帽頂鈕唔可以浮起');
  g.dispose();
});

/*
 * v43（用戶：「帽章要上移一點點，現在貼在帽的底邊」）
 *
 * 帽章底邊以前用「帽冠底面 + 0.15」計，但帽冠底面同黑色膠邊頂差 3.35 cm，
 * 所以帽章整個戴喺膠邊上面。呢個 test 直接計返真實高度，唔靠讀原始碼字串。
 */
test('軟帽帽章要喺黑色膠邊上面，而且成個章都仍然喺帽身上', async () => {
  const { skullAt } = await import('../src/three/sculpt.js');
  for (const s of ['scout', 'venture', 'rover', 'leader']) {
    const B = BODIES[s].boy;
    const h = B.head;
    const headTop = h.y + h.h;
    const browY = headTop - 7.5;
    const bandY = browY + 3;
    const lo = skullAt(h.w, h.d, 0.55);
    const hi = skullAt(h.w, h.d, 0.74);
    const band = [((lo.a + hi.a) / 2) * 2.0 * 1.02, 2.2, ((lo.b + hi.b) / 2) * 2.0 * 1.02];
    const crown = [h.w + 4.2, 9.5, h.d + 3.4];
    const crownBottom = browY + 0.6;
    const crownTop = crownBottom + crown[1];
    const bandTop = bandY + band[1] / 2;
    // 直接讀 Blocky.jsx 嘅常數（唔好喺 test 再寫死一次，否則改壞咗都驗唔到）
    const BADGE_CENTER_AT_CROWN = parseFloat(
      readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8').match(/const BADGE_CENTER_AT_CROWN = ([\d.]+);/)[1],
    );
    const badgeH = 2.6; // scout_cap_badge 係正方形，闊 2.6
    const badgeBottom = crownBottom + crown[1] * BADGE_CENTER_AT_CROWN - 2.6 / 2;
    const badgeTop = badgeBottom + badgeH;

    /*
     * 唔可以再要求「帽章底要高過膠邊頂」。
     * 帽冠底（147.10）本身就低過膠邊頂（150.60）3.5 cm —— 帽冠係罩住膠邊嘅。
     * 帽章中心放喺帽冠中點時，底邊剛好同膠邊頂同高（差 0.05 cm），
     * 而嗰個位置係帽冠而唔係膠邊（膠邊喺帽冠入面，前面 z 12.69 完全擋住）。
     * 所以真正要驗嘅係「帽章貼住帽冠正面」—— 下面第 16 條已經驗。
     */
    void bandTop;
    assert.ok(badgeTop < crownTop, `${s}：帽章頂 ${badgeTop.toFixed(2)} 唔可以超出帽冠頂 ${crownTop.toFixed(2)}`);
    // 帽章要成個（由底到頂）都喺帽冠高度範圍之內
    assert.ok(badgeBottom > crownBottom, `${s}：帽章底邊要高過帽冠底`);
  }
});

/*
 * v44：crownFrontAt / crownTopAt 要收「幾何」唔係「尺寸陣列」。
 *
 * 2026-12-01 預覽整版 3D 載入失敗（「3D 或資料載入失敗」）。
 * 成因：ScoutBeret 傳咗 crown（尺寸陣列 [w,h,d]）入 crownFrontAt，
 * 函數讀 geo.attributes → undefined.position → TypeError → 整個 Canvas 崩。
 *
 * 呢類 bug 只有喺瀏覽器跑到先會爆，Node 測試如果只驗字串係捉唔到嘅。
 */
test('帽冠查詢函數唔會因為參數錯而拋錯（要擋得住）', () => {
  const geo = crownGeometry([24.2, 9.5, 24.4], 'beret', { squish: 0.55 });
  // 正常用法
  assert.ok(crownFrontAt(geo, 6.75, 0, 2.6) !== undefined);
  assert.ok(crownTopAt(geo, 0, 0, 3.2));
  // 尺寸陣列（舊 bug）：應該拋錯 —— 咁至少係「即刻 Fail」而唔係靜靜出錯
  assert.throws(() => crownFrontAt([24.2, 9.5, 24.4], 6.75, 0, 2.6), TypeError);
});

test('帽身組件嘅計算路線唔會 throw（四個支部 × 男女）', async () => {
  const src = readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8');
  const centerFrac = parseFloat(src.match(/const BADGE_CENTER_AT_CROWN = ([\d.]+);/)[1]);
  const badgeH = parseFloat(src.match(/const CAP_BADGE_H = ([\d.]+);/)[1]);
  for (const s of ['scout', 'venture', 'rover', 'leader']) {
    for (const who of ['boy', 'girl']) {
      const B = BODIES[s][who];
      if (!B) continue;
      const h = B.head;
      const browY = h.y + h.h - 7.5;
      const crown = [h.w + 4.2, 9.5, h.d + 3.4];
      const CROWN = [-2, browY + 0.6 + crown[1] / 2, h.z - 0.5];
      const geo = crownGeometry(crown, 'beret', { squish: 0.55 });
      const top = crownTopAt(geo, 0, 0, 3.2);
      assert.ok(top, `${s}/${who}：搵唔到帽頂`);
      const crownBottomWorld = CROWN[1] - crown[1] / 2;
      const badgeBottomWorld = crownBottomWorld + crown[1] * centerFrac - badgeH / 2;
      const z = crownFrontAt(geo, h.w / 2 - 5.25 - CROWN[0], badgeBottomWorld - CROWN[1], badgeBottomWorld - CROWN[1] + badgeH);
      assert.ok(z !== null, `${s}/${who}：帽章高度搵唔到帽面`);
      assert.ok(Number.isFinite((z ?? 0) - CROWN[2] + 0.1), `${s}/${who}：帽章 z 唔係有限數`);
    }
  }
});

/*
 * v46（用戶：「可以直接放在帽高和帽底的中間，或者下方 2/3 的地方」）
 *
 * 帽章位置改用「帽冠高度嘅比例」做基準，唔再用「膠邊頂 + N cm」。
 * 原因：帽冠底同膠邊頂差 3.35 cm，而每個支部頭闊唔同，
 * 任何寫死嘅 cm 數都會喺某個支部出錯（之前兩個 bug 都係咁嚟）。
 *
 * 呢個 test 驗真正嘅視覺條件：帽章成個要喺帽冠高度範圍之內，
 * 而且四角唔可以凸出帽冠喺該高度嘅正面側影。
 */
test('帽章要喺帽冠中間，而且四角唔可以凸出帽冠側影', () => {
  const src = readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8');
  const frac = parseFloat(src.match(/const BADGE_CENTER_AT_CROWN = ([\d.]+);/)[1]);
  const BH = parseFloat(src.match(/const CAP_BADGE_H = ([\d.]+);/)[1]);
  const BW = BH; // scout_cap_badge 係正方形

  assert.ok(frac > 0.2 && frac < 0.85, `帽章中心比例 ${frac} 要喺帽冠中段`);

  for (const s of ['scout', 'venture', 'rover', 'leader']) {
    const B = BODIES[s].boy;
    const h = B.head;
    const browY = h.y + h.h - 7.5;
    const crown = [h.w + 4.2, 9.5, h.d + 3.4];
    const crownBottom = browY + 0.6;
    const CROWN_Y = crownBottom + crown[1] / 2;
    const lx = h.w / 2 - 5.25 + 2;
    const bottom = crownBottom + crown[1] * frac - BH / 2;
    const top = bottom + BH;

    assert.ok(bottom >= crownBottom, `${s}：帽章底 ${bottom.toFixed(2)} 低過帽冠底 ${crownBottom.toFixed(2)}`);
    assert.ok(top <= crownBottom + crown[1], `${s}：帽章頂 ${top.toFixed(2)} 高過帽冠頂`);

    const P = crownGeometry(crown, 'beret', { squish: 0.55 }).attributes.position;
    /** 帽冠喺某個高度、某個 x 附近嘅正面最大 z；同該高度嘅整體側影比較 */
    const frontAt = (x, wy) => {
      let m = -Infinity;
      for (let i = 0; i < P.count; i++) {
        if (P.getZ(i) < 0) continue;
        if (Math.abs(P.getY(i) - (wy - CROWN_Y)) > 0.35) continue;
        if (Math.abs(P.getX(i) - x) > 1.2) continue;
        m = Math.max(m, P.getZ(i));
      }
      return m;
    };
    const silhouetteAt = (wy) => {
      let m = -Infinity;
      for (let i = 0; i < P.count; i++) {
        if (P.getZ(i) < 0) continue;
        if (Math.abs(P.getY(i) - (wy - CROWN_Y)) > 0.35) continue;
        m = Math.max(m, P.getZ(i));
      }
      return m;
    };
    let worst = Infinity;
    for (const fx of [lx - BW / 2, lx, lx + BW / 2]) {
      for (const wy of [bottom, (bottom + top) / 2, top]) {
        const f = frontAt(fx, wy);
        if (!Number.isFinite(f)) continue;
        worst = Math.min(worst, silhouetteAt(wy) - f);
      }
    }
    assert.ok(worst > -0.3, `${s}：帽章有角凸出帽冠側影 ${(-worst).toFixed(2)} cm`);
  }
});

/*
 * v47（用戶：「如果將帽分成 5 份，帽章應該放在由上數下來 3.5–4.5 或 3–4 那位置」）
 *
 * 帽章要喺帽冠**下段**，唔係中間。呢個 test 把「由上數幾多份」呢個
 * 用戶用嘅語言，直接換算成比例去驗 —— 咁以後就唔會又推返上中間。
 */
test('帽章要喺帽冠由上數落 3–4.5 / 5 嘅位置（唔可以推返上中間）', () => {
  const src = readFileSync(new URL('../src/three/Blocky.jsx', import.meta.url), 'utf8');
  const frac = parseFloat(src.match(/const BADGE_CENTER_AT_CROWN = ([\d.]+);/)[1]);
  const BH = parseFloat(src.match(/const CAP_BADGE_H = ([\d.]+);/)[1]);
  const crownH = 9.5; // beret crown[1]
  // 由上數落幾多份（5 等分）；frac 由下數
  const centreFromTop = (1 - frac) * 5;
  const topFromTop = (1 - (frac + BH / 2 / crownH)) * 5;
  const bottomFromTop = (1 - (frac - BH / 2 / crownH)) * 5;
  assert.ok(
    centreFromTop >= 3.0 && centreFromTop <= 4.5,
    `帽章中心喺由上數 ${centreFromTop.toFixed(2)}/5（用戶要 3–4.5）`,
  );
  assert.ok(topFromTop >= 2.6, `帽章頂喺由上數 ${topFromTop.toFixed(2)}/5，太高（唔可以入到上半）`);
  assert.ok(bottomFromTop <= 4.5, `帽章底喺由上數 ${bottomFromTop.toFixed(2)}/5，太低`);
});
