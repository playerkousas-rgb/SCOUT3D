// 衫袖曲面（ADR-0035＋0036）：圓筒橫切面、空筒筒口、袖頂連膊頭向內移；
// badgeLayout 厘米座標唔變（舊制鎖定另外把關），章靠 bend/snapToSurface 跟曲面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smoothBox, partShape, surfaceOf, snapToSurface, bendGeometry, profileAt, SLEEVE_PROFILE, SLEEVE_RC_K, SLEEVE_CAP_POP, SLEEVE_GROW_POP, sleeveCapWeight } from '../src/three/look.js';
import { sculptBox, sculptSurface, profilePart } from '../src/three/sculpt.js';
import * as THREE from 'three';
import { sleevePose } from '../src/three/badgeLayout.js';
import { BODIES } from '../src/three/body.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const SCOUT = BODIES.scout.boy.sleeve; // w 10 × len 22 × d 14
const sizeOf = (s, len = s.len) => [s.w, len, s.d];
const vertsOf = (g) => {
  const P = g.attributes.position;
  const out = [];
  for (let i = 0; i < P.count; i++) out.push([P.getX(i), P.getY(i), P.getZ(i)]);
  return out;
};

test('partShape sleeve：圓筒（rc = 半個袖闊）＋空筒＋喇叭口 profile（袖口放闊）', () => {
  const sh = partShape('sleeve', SCOUT.w, SCOUT.len, SCOUT.d);
  assert.equal(SLEEVE_RC_K, 0.5);
  assert.ok(Math.abs(sh.rc - 0.5 * Math.min(SCOUT.w, SCOUT.d)) < 1e-9, 'rc = 0.5 × min(w,d)：前後變半圓');
  assert.equal(sh.tube, true, '衫袖係空筒（ADR-0036）');
  assert.equal(sh.triSec, true, '流線衫袖截面係三角（ADR-0039 熨骨尖稜）');
  assert.deepEqual(sh.profile, SLEEVE_PROFILE);
  assert.ok(profileAt(SLEEVE_PROFILE, 0) >= 0.94 && profileAt(SLEEVE_PROFILE, 0) < 1, '膊頭貼身少少');
  assert.equal(profileAt(SLEEVE_PROFILE, 1), 1, '袖口放闊到全闊（喇叭口）');
  for (let i = 1; i < SLEEVE_PROFILE.length; i++) assert.ok(SLEEVE_PROFILE[i][1] >= SLEEVE_PROFILE[i - 1][1], 'profile 單調放闊');
});

test('smoothBox 衫袖（空筒）：筒口開、手臂穿出位、筒壁存在、外框唔超、前面全曲', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const g = smoothBox(w, h, d, { ...partShape('sleeve', w, h, d) });
  assert.equal(g.userData.tube, true);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x <= w / 2 + 1e-6 && g.boundingBox.max.z <= d / 2 + 1e-6, '唔可以大過原本外框');
  assert.ok(Math.abs(g.boundingBox.max.y - h / 2) < 1e-6 && Math.abs(g.boundingBox.min.y + h / 2) < 1e-6, '高度一樣');
  assert.equal(g.groups.length, 6);
  const V = vertsOf(g);
  // 筒口開：底面（y = −h/2）附近冇任何近中軸嘅頂點（舊封閉款有底心扇）
  const bottom = V.filter(([, y]) => Math.abs(y + h / 2) < 0.05);
  assert.ok(bottom.length > 0 && bottom.every(([x, , z]) => Math.hypot(x, z) > 3.0), '筒口中央係空（手臂穿出，三角邊中點最近約 3.5）');
  // 筒壁：袖口入面有返上嘅內壁頂點（前壁內側 z ≈ d/2 − 0.35）
  const innerWall = V.some(([x, y, z]) => Math.abs(x) < 0.6 && z > 6.3 && z < 6.9 && y > -h / 2 + 1.2 && y < -h / 2 + 2.0);
  assert.ok(innerWall, '袖口入面有筒壁（內壁前點）');
  // 前面全曲：中段 |x| > 0.3w 嘅點已經離開前面平面 ≥1 cm
  const mid = V.filter(([, y]) => Math.abs(y) < 1.0);
  const frontCurved = mid.filter(([x]) => Math.abs(x) > w * 0.3);
  assert.ok(frontCurved.length > 0 && Math.max(...frontCurved.map(([, , z]) => z)) < d / 2 - 1.0, '前面係弧面，唔係平臉');
  // 喇叭口：袖口半闊（全闊）大過近膊頭半闊
  const halfNear = (y) => Math.max(...V.filter(([, yy]) => Math.abs(yy - y) < 0.6).map(([x]) => Math.abs(x)));
  const reT = 0.32 * Math.min(w, d);
  const cuffHalf = halfNear(-h / 2);
  const shoulderHalf = halfNear(h / 2 - reT);
  assert.ok(cuffHalf > shoulderHalf + 0.05, `袖口 ${cuffHalf.toFixed(2)} 應闊過膊頭 ${shoulderHalf.toFixed(2)}`);
});

test('袖頂向內生長（ADR-0037）：內側伸長、外側唔變、前幅深度唔變；snap 同幾何吻合', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const GROW = 3.0;
  const DIR = -1; // 內側係 −x（模擬一邊袖）
  const g = smoothBox(w, h, d, { ...partShape('sleeve', w, h, d), growInner: GROW, growDir: DIR });
  assert.ok(Math.abs(g.userData.growInner - GROW) < 1e-9);
  const V = vertsOf(g);
  // 膊頭收圓起點一帶（tt≈0.15）：內側邊界伸出全闊以外（包入上身輪廓填罅），外側邊界保留喺全闊
  const reT = 0.32 * Math.min(w, d);
  const topVerts = V.filter(([, y]) => y > h / 2 - reT - 0.8);
  const topMin = Math.min(...topVerts.map(([x]) => x));
  const topMax = Math.max(...topVerts.map(([x]) => x));
  assert.ok(topMin < -w / 2 - 1.5, `頂部內側應伸出（min x ${topMin.toFixed(2)} < ${(-w / 2 - 1.5).toFixed(2)}）`);
  assert.ok(topMax > w / 2 * 0.9, `頂部外側保留全闊（max x ${topMax.toFixed(2)}）`);
  // 袖口（tt 高）：生長權重 = 0，兩邊維持置中全闊
  const cuffVerts = V.filter(([, y]) => Math.abs(y + h / 2) < 0.05);
  const cmax = Math.max(...cuffVerts.map(([x]) => x));
  const cmin = Math.min(...cuffVerts.map(([x]) => x));
  assert.ok(Math.abs(cmax + cmin) < 0.05 && Math.abs(cmax - w / 2) < 0.05, '袖口維持置中全闊');
  // snap：用幾何表面點（+eps 向外）做輸入，snapped 點應貼返生長後表面（唔浮起、唔沉入）
  const S = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
  S.growInner = GROW;
  S.growDir = DIR;
  S.growPop = SLEEVE_GROW_POP;
  const eps = 0.12;
  const tt = 0.15;
  const y = h / 2 - tt * h;
  const aT = (w / 2) * profileAt(SLEEVE_PROFILE, tt);
  const gw = GROW * sleeveCapWeight(tt, SLEEVE_GROW_POP);
  // 內側弧面（z=0）：表面 x = −(aT + gw)
  const qi = snapToSurface([-(aT + gw) - eps, y, 0], S);
  assert.ok(Math.abs(qi[0] - (-(aT + gw) - eps)) < 0.15, `內側 snap x ${qi[0].toFixed(2)} ≈ ${(-(aT + gw) - eps).toFixed(2)}（跟生長表面）`);
  // 外側弧面（z=0）：生長唔郁外側，表面 x = +aT
  const qo = snapToSurface([aT + eps, y, 0], S);
  assert.ok(Math.abs(qo[0] - (aT + eps)) < 0.15, `外側 snap x ${qo[0].toFixed(2)} ≈ ${(aT + eps).toFixed(2)}（外側唔變）`);
  // 前斜面中點（未縮放三角邊界 + 外法線 eps）：snap 後仍貼前斜面外 eps 附近（深度唔放大）
  const gwHalfF = (GROW / 2) * sleeveCapWeight(tt, SLEEVE_GROW_POP);
  const a0gF = w / 2 + gwHalfF;
  const midX = 0, midZ = (d / 2) / 2; // X' 座標：尖 (a0g,0) → 前角 (-a0g, d/2) 中點
  let fnx = d / 2, fnz = 2 * a0gF; // 邊法線（指向形外，朝前+外）
  const fnl = Math.hypot(fnx, fnz); fnx /= fnl; fnz /= fnl;
  const inF = [midX + fnx * eps + DIR * gwHalfF, y, midZ + fnz * eps]; // 轉返原座標 X = X' + gdir*gwHalf（DIR=gdir）
  const qf = snapToSurface(inF, S);
  assert.ok(Math.hypot(qf[0] - inF[0], qf[2] - inF[2]) < 0.2, `前斜面 snap 應貼返表面（${qf.map((v) => v.toFixed(2)).join(',')}）`);
  // 袖口行（tt=0.92）：超出影響範圍，snap 返全闊表面
  const qc = snapToSurface([w / 2 + eps, h / 2 - 0.92 * h, 0], S);
  const expectedCuff = (w / 2) * profileAt(SLEEVE_PROFILE, 0.92) + eps;
  assert.ok(Math.abs(qc[0] - expectedCuff) < 0.13, `袖口 snap x ${qc[0].toFixed(2)} ≈ ${expectedCuff.toFixed(2)}（三角尖稜沿斜面法線推，少少差）`);
  // 闊章邊角：菱形版落最近斜面 + 足跡法線距離（輸入離方塊面 eps 左右，章角唔浮起、收返入斜面）
  const corner = snapToSurface([w / 2 + eps, 0, d / 4], S);
  const kC = profileAt(SLEEVE_PROFILE, 0.5);
  const outD = Math.abs(corner[0] / ((w / 2) * kC) + corner[2] / ((d / 2) * kC) - 1) / Math.hypot(1 / ((w / 2) * kC), 1 / ((d / 2) * kC));
  assert.ok(outD > 0.1 && outD < 0.6, `邊角離斜面 ${outD.toFixed(2)} 應係足跡距離附近（唔浮）`);
  assert.ok(corner[0] < w / 2 && corner[2] < d / 4, '邊角跟曲面收返入');
  // 太遠嘅點唔郁
  const far = [w / 2 + 6, 0, 0];
  assert.deepEqual(snapToSurface(far, S), far);
});

test('袖章貼三角斜面（ADR-0039）：章中心騎尖稜，左右各半；左袖鏡像一致', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const S = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
  S.growInner = 3.0;
  S.growDir = -1;
  S.growPop = SLEEVE_GROW_POP;
  S.growZ = 2.7;
  assert.equal(S.triSec, true, '流線衫袖表面係三角截面');
  // 左袖外側闊章（8.5 cm）：中心喺側面正中（u=0），wrap 按弧長展開，前半入正面
  const p = { v: 8, u: 0, w: 8.5, h: 2.2 };
  const pose = sleevePose('l', w, h / 2, p, 0.12);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pose.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pose.rotY, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const g = new THREE.PlaneGeometry(p.w, p.h, 24, 4);
  bendGeometry(g, m, S);
  const P = g.attributes.position;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < P.count; i++) {
    const vtx = new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m);
    assert.ok(Number.isFinite(vtx.x + vtx.z), 'wrap 唔可以有 NaN');
    minX = Math.min(minX, vtx.x);
    maxX = Math.max(maxX, vtx.x);
  }
  // 旅團章（9 cm）：中心騎尖稜（u=0），點分佈兩邊斜面應各約一半
  const countSides = (side, W2) => {
    const Sx = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
    Sx.growInner = 3.0;
    Sx.growDir = side === 'l' ? -1 : 1;
    Sx.growPop = SLEEVE_GROW_POP;
    Sx.growZ = 2.7;
    const pp = { v: 8, u: 0, w: W2, h: 2.2 };
    const ps = sleevePose(side, w, h / 2, pp, 0.12);
    const mm = new THREE.Matrix4().compose(
      new THREE.Vector3(...ps.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ps.rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const gg = new THREE.PlaneGeometry(W2, 2.2, 36, 2);
    bendGeometry(gg, mm, Sx);
    const PP = gg.attributes.position;
    let f = 0, bk = 0;
    for (let i = 0; i < PP.count; i++) {
      const vtx = new THREE.Vector3().fromBufferAttribute(PP, i).applyMatrix4(mm);
      assert.ok(Number.isFinite(vtx.x + vtx.y + vtx.z), '三角 bend 唔可以有 NaN');
      if (vtx.z > 0.3) f++;
      else if (vtx.z < -0.3) bk++;
    }
    return [f, bk];
  };
  const [fl, bl] = countSides('l', 9);
  const [fr, br] = countSides('r', 9);
  assert.ok(fl > 0 && Math.abs(fl - bl) <= Math.max(2, fl * 0.15), `左袖旅團章兩面應各半 (${fl}/${bl})`);
  assert.ok(fr > 0 && Math.abs(fr - br) <= Math.max(2, fr * 0.15), `右袖旅團章兩面應各半 (${fr}/${br})`);
});

test('全部支部衫袖尺寸：smoothBox（空筒）＋snap 冇 NaN、唔爆框', () => {
  for (const [sec, set] of Object.entries(BODIES)) {
    for (const g of ['boy', 'girl']) {
      const B = set[g];
      if (!B) continue;
      for (const len of [B.sleeve.len, B.sleeve.len + 16]) { // 短袖＋長袖
        const grow = B.sleeve.w * 0.3; // 同 Blocky 流線模式一樣：幾何＋snap 用同一生長量
        const geo = smoothBox(B.sleeve.w, len, B.sleeve.d, { ...partShape('sleeve', B.sleeve.w, len, B.sleeve.d), growInner: grow, growDir: -1 });
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        assert.ok(Number.isFinite(bb.max.x + bb.max.z), `${sec}/${g} 有 NaN`);
        assert.ok(bb.max.x <= B.sleeve.w / 2 + 1e-6 && bb.max.z <= B.sleeve.d / 2 + 1e-6, `${sec}/${g} len${len} 爆框（內側向入伸除外側唔爆）`);
        const S = surfaceOf('sleeve', [B.sleeve.w, len, B.sleeve.d], [0, 0, 0]);
        S.growInner = grow;
        S.growDir = -1;
        S.growPop = SLEEVE_GROW_POP;
        const q = snapToSurface([B.sleeve.w / 2 + 0.12, len * 0.3, 0], S);
        assert.ok(q.every(Number.isFinite), `${sec}/${g} snap 有 NaN`);
      }
    }
  }
});

test('「人物」sculpt 衫袖空筒：筒口開、頂部向內移、共用輪廓、唔爆框', () => {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const p = profilePart('sleeve', Math.min(1, t));
    assert.ok(p.rc >= 0.9, `t=${t.toFixed(2)} rc ${p.rc} 應≥0.9（近圓筒）`);
    assert.ok(p.a <= 1 && p.b <= 1, '唔可以超出外框');
  }
  const [w, h, d] = sizeOf(SCOUT);
  const g = sculptBox(w, h, d, { part: 'sleeve', tube: true, capShift: -1.2, segs: 60, rings: 30 });
  assert.equal(g.userData.tube, true);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x <= w / 2 + 1e-6 && g.boundingBox.max.z <= d / 2 + 1e-6, '唔可以大過外框');
  const V = vertsOf(g);
  const bottom = V.filter(([, y]) => Math.abs(y + h / 2) < 0.05);
  assert.ok(bottom.length > 0 && bottom.every(([x, , z]) => Math.hypot(x, z) > 3), '筒口中央係空');
  const topMax = Math.max(...V.filter(([, y]) => y > h / 2 - 0.8).map(([x]) => x));
  const cuffMax = Math.max(...bottom.map(([x]) => x));
  assert.ok(topMax < cuffMax - 0.7, `頂部外邊 ${topMax.toFixed(2)} 應移向內（袖口 ${cuffMax.toFixed(2)}）`);
  // 中段表面同幾何共用輪廓（capShift 喺中段 = 0）
  const S = sculptSurface('sleeve', [w, h, d], [0, 0, 0]);
  const q = S.snapFn([w / 2 + 0.12, 0, 0]);
  const aMid = (w / 2) * profilePart('sleeve', 0.5).a;
  assert.ok(Math.abs(q[0] - aMid) < 0.1, `中段 snap x ${q[0].toFixed(2)} 應≈半闊 ${aMid.toFixed(2)}`);
  // 貼上 capShift 之後，近頂點 snap 去移咗位嘅表面
  const S2 = sculptSurface('sleeve', [w, h, d], [0, 0, 0]);
  S2.capShift = -1.2;
  S2.capPop = SLEEVE_CAP_POP;
  const ttTop = 0.1; // 由膊頭數落 10% → t = 0.9
  const q2 = S2.snapFn([w / 2 + 0.12, h / 2 - ttTop * h, 0]);
  const expectedTop = (w / 2) * profilePart('sleeve', 1 - ttTop).a + -1.2 * sleeveCapWeight(ttTop);
  assert.ok(Math.abs(q2[0] - expectedTop) < 0.12, `近頂 snap x ${q2[0].toFixed(2)} ≈ 移位表面 ${expectedTop.toFixed(2)}`);
});

test('接線：Blocky 流線袖兩邊各自 growInner（幾何＋表面同數）＋人物模式 capShift、黑布跟 profile、badgeLayout 唔理外觀', () => {
  const b = src('src/three/Blocky.jsx');
  assert.match(b, /capShift=\{capShift\}/);
  assert.match(b, /growInner=\{growInner\}/);
  assert.match(b, /surf\.growInner = grow/);
  assert.match(b, /surf\.growDir = -ss/);
  assert.match(b, /surf\.growPop = SLEEVE_GROW_POP/);
  assert.match(b, /surf\.capShift = -ss \* capIn \* SLEEVE_CAP_K/);
  assert.match(b, /surf=\{sleeveSurfs\[side\]\}/);
  assert.match(b, /tube: true, capShift/);
  assert.match(b, /effPart === 'sleeve' \? \{ growInner, growDir, growZ \}/);
  assert.match(b, /surf\.growZ = Math\.max\(0, \(B\.torso\.d - B\.sleeve\.d\) \/ 2 \+ SLEEVE_GROW_Z_OVER\)/);
  assert.match(b, /growZ=\{growZ\}/);
  const badges = src('src/three/Badges.jsx');
  assert.match(badges, /smoothBox\(w, p\.h, d/);
  assert.match(badges, /triSec: smooth/);
  assert.match(src('src/three/look.js'), /ringPointsTri/);
  assert.match(src('src/three/look.js'), /S\.triSec/);
  assert.match(badges, /SLEEVE_PROFILE/);
  assert.doesNotMatch(src('src/three/badgeLayout.js'), /SLEEVE_PROFILE|smoothBox|sculpt|capShift/);
});
