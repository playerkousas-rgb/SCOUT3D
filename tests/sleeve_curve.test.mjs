// 衫袖曲面（ADR-0035＋0036）：圓筒橫切面、空筒筒口、袖頂連膊頭向內移；
// badgeLayout 厘米座標唔變（舊制鎖定另外把關），章靠 bend/snapToSurface 跟曲面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smoothBox, partShape, surfaceOf, snapToSurface, profileAt, SLEEVE_PROFILE, SLEEVE_RC_K, SLEEVE_CAP_POP, sleeveCapWeight } from '../src/three/look.js';
import { sculptBox, sculptSurface, profilePart } from '../src/three/sculpt.js';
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
  assert.ok(bottom.length > 0 && bottom.every(([x, , z]) => Math.hypot(x, z) > 3.5), '筒口中央係空（手臂穿出）');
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

test('袖頂向內移（capShift）：頂部筒中心移向內、袖口唔移；snap 跟移位（唔浮起）', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const CAP = -1.2; // 左袖向內（−x）
  const g = smoothBox(w, h, d, { ...partShape('sleeve', w, h, d), capShift: CAP });
  const V = vertsOf(g);
  const topVerts = V.filter(([, y]) => y > h / 2 - 0.6);
  assert.ok(Math.max(...topVerts.map(([x]) => x)) < w / 2 - 2.0, '近頂部嘅外邊已移向內');
  const cuffVerts = V.filter(([, y]) => Math.abs(y + h / 2) < 0.05);
  const cmax = Math.max(...cuffVerts.map(([x]) => x));
  const cmin = Math.min(...cuffVerts.map(([x]) => x));
  assert.ok(Math.abs(cmax + cmin) < 0.05 && Math.abs(cmax - w / 2) < 0.05, '袖口維持置中全闊');
  // snap：近膊點跟移位入，同時保留離表面嘅 eps
  const S0 = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
  const S = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
  S.capShift = CAP;
  S.capPop = SLEEVE_CAP_POP;
  const eps = 0.12;
  const tt = 0.15;
  const y = h / 2 - tt * h;
  const q0 = snapToSurface([w / 2 + eps, y, 0], S0);
  const q = snapToSurface([w / 2 + eps, y, 0], S);
  const expected0 = (w / 2) * profileAt(SLEEVE_PROFILE, tt) + eps;
  assert.ok(Math.abs(q0[0] - expected0) < 0.06, `冇移位時 snap x ${q0[0].toFixed(2)} ≈ ${expected0.toFixed(2)}`);
  const expected = expected0 + CAP * sleeveCapWeight(tt);
  assert.ok(Math.abs(q[0] - expected) < 0.06, `跟移位 snap x ${q[0].toFixed(2)} ≈ ${expected.toFixed(2)}（唔會浮起）`);
  // 袖口行（tt=0.92）：超出移位範圍，snap 返全闊表面
  const qc = snapToSurface([w / 2 + eps, h / 2 - 0.92 * h, 0], S);
  const expectedCuff = (w / 2) * profileAt(SLEEVE_PROFILE, 0.92) + eps;
  assert.ok(Math.abs(qc[0] - expectedCuff) < 0.06, `袖口 snap x ${qc[0].toFixed(2)} ≈ ${expectedCuff.toFixed(2)}`);
  // 闊章邊角屈入曲面
  const corner = snapToSurface([w / 2 + eps, 0, d / 4], S);
  assert.ok(corner[0] < w / 2 + eps - 0.1 && corner[2] < d / 4, '邊角跟曲面收返入');
  // 太遠嘅點唔郁
  const far = [w / 2 + 6, 0, 0];
  assert.deepEqual(snapToSurface(far, S), far);
});

test('全部支部衫袖尺寸：smoothBox（空筒）＋snap 冇 NaN、唔爆框', () => {
  for (const [sec, set] of Object.entries(BODIES)) {
    for (const g of ['boy', 'girl']) {
      const B = set[g];
      if (!B) continue;
      for (const len of [B.sleeve.len, B.sleeve.len + 16]) { // 短袖＋長袖
        const geo = smoothBox(B.sleeve.w, len, B.sleeve.d, { ...partShape('sleeve', B.sleeve.w, len, B.sleeve.d) });
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        assert.ok(Number.isFinite(bb.max.x + bb.max.z), `${sec}/${g} 有 NaN`);
        assert.ok(bb.max.x <= B.sleeve.w / 2 + 1e-6 && bb.max.z <= B.sleeve.d / 2 + 1e-6, `${sec}/${g} len${len} 爆框`);
        const S = surfaceOf('sleeve', [B.sleeve.w, len, B.sleeve.d], [0, 0, 0]);
        S.capShift = -(B.upperArm.w / 2 + 0.3) * 0.28;
        S.capPop = SLEEVE_CAP_POP;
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

test('接線：Blocky 兩邊袖各自 capShift（幾何＋表面同數）、黑布跟 profile、badgeLayout 唔理外觀', () => {
  const b = src('src/three/Blocky.jsx');
  assert.match(b, /capShift=\{capShift\}/);
  assert.match(b, /surf\.capShift = -ss \* capIn \* SLEEVE_CAP_K/);
  assert.match(b, /surf=\{sleeveSurfs\[side\]\}/);
  assert.match(b, /tube: true, capShift/);
  const badges = src('src/three/Badges.jsx');
  assert.match(badges, /smoothBox\(w, p\.h, d/);
  assert.match(badges, /SLEEVE_PROFILE/);
  assert.doesNotMatch(src('src/three/badgeLayout.js'), /SLEEVE_PROFILE|smoothBox|sculpt|capShift/);
});
