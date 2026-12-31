// 衫袖曲面（ADR-0035）：只改衫袖 — 圓筒橫切面＋沿袖收窄＋袖口收圓；
// badgeLayout 厘米座標唔變（舊制鎖定測試另外把關），章靠 bend/snapToSurface 跟曲面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smoothBox, partShape, surfaceOf, snapToSurface, profileAt, SLEEVE_PROFILE, SLEEVE_RC_K } from '../src/three/look.js';
import { sculptBox, sculptSurface, profilePart } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const SCOUT = BODIES.scout.boy.sleeve; // w 10 × len 22 × d 14
const sizeOf = (s, len = s.len) => [s.w, len, s.d];

test('partShape sleeve：橫切面係圓筒（rc = 半個袖闊）、有縱向收窄 profile', () => {
  const sh = partShape('sleeve', SCOUT.w, SCOUT.len, SCOUT.d);
  assert.equal(SLEEVE_RC_K, 0.5);
  assert.ok(Math.abs(sh.rc - 0.5 * Math.min(SCOUT.w, SCOUT.d)) < 1e-9, 'rc = 0.5 × min(w,d)：前後變半圓');
  assert.deepEqual(sh.profile, SLEEVE_PROFILE);
  assert.equal(profileAt(SLEEVE_PROFILE, 0), 1, '膊頭最闊');
  assert.ok(profileAt(SLEEVE_PROFILE, 1) <= 0.93, '袖口收窄見曲面');
  assert.ok(profileAt(SLEEVE_PROFILE, 1) >= 0.88, '收得唔好過頭（袖口仲要入到手臂）');
  for (const [t] of SLEEVE_PROFILE) assert.ok(profileAt(SLEEVE_PROFILE, t) <= 1);
});

test('smoothBox 衫袖：前面全曲（冇平臉）、沿袖長收窄、外框唔超出 w×h×d', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const g = smoothBox(w, h, d, { ...partShape('sleeve', w, h, d) });
  const P = g.attributes.position;
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x <= w / 2 + 1e-6 && g.boundingBox.max.z <= d / 2 + 1e-6, '唔可以大過原本方塊外框');
  const near = (y) => {
    const row = [];
    for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < 1.0) row.push([P.getX(i), P.getZ(i)]);
    return row;
  };
  // 中段橫切面：|x| > 3 嘅點，z 已經屈離前面平面（圓筒證據；舊圓角方塊前面中間係平嘅）
  const mid = near(0);
  const frontCurved = mid.filter(([x]) => Math.abs(x) > w * 0.3);
  assert.ok(frontCurved.length > 0);
  assert.ok(Math.max(...frontCurved.map(([, z]) => z)) < d / 2 - 1.0, '前面離開平面 ≥1 cm（真曲面）');
  // 縱向收窄：近袖口嘅半闊細過近膊頭
  const halfAt = (y) => Math.max(...near(y).map(([x]) => Math.abs(x)));
  const shoulderHalf = halfAt(h / 2 - h * 0.25);
  const cuffHalf = halfAt(-h / 2 + h * 0.18);
  assert.ok(cuffHalf < shoulderHalf * 0.97, `袖口半闊 ${cuffHalf.toFixed(2)} 應細過膊頭 ${shoulderHalf.toFixed(2)}`);
});

test('snapToSurface 衫袖：近膊章位唔郁、袖口行跟收窄向入、闊章邊角屈入曲面', () => {
  const [w, h, d] = sizeOf(SCOUT);
  const S = surfaceOf('sleeve', [w, h, d], [0, 0, 0]);
  const eps = 0.12;
  const at = (tFromTop, z = 0) => snapToSurface([w / 2 + eps, h / 2 - tFromTop * h, z], S);
  // 近膊（t=0.15，profile≈1）：外側中央章位同以前一樣
  const top = at(0.15);
  assert.ok(Math.abs(top[0] - (w / 2 + eps)) < 0.05, `近膊 x ${top[0].toFixed(2)} 應≈${(w / 2 + eps).toFixed(2)}`);
  // 袖口行（t=0.92）：跟收窄向入 0.25–0.5 cm，唔會浮喺半空
  const cuff = at(0.92);
  const inw = w / 2 + eps - cuff[0];
  assert.ok(inw > 0.25 && inw < 0.5, `袖口行向入 ${inw.toFixed(2)} cm`);
  // 闊章邊角（沿 z 到 d/4）：屈入曲面，x 細咗、z 收返入
  const corner = at(0.5, d / 4);
  assert.ok(corner[0] < w / 2 + eps - 0.15, `邊角 x ${corner[0].toFixed(2)} 應屈入`);
  assert.ok(corner[2] < d / 4, '邊角 z 跟曲面收返入');
  // 離表面太遠嘅點唔郁（手臂上嘅嘢唔好拉入袖）
  const far = [w / 2 + 6, 0, 0];
  assert.deepEqual(snapToSurface(far, S), far);
});

test('全部支部衫袖尺寸：smoothBox＋snap 冇 NaN、唔爆框', () => {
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
        const q = snapToSurface([B.sleeve.w / 2 + 0.12, 0, 0], S);
        assert.ok(q.every(Number.isFinite), `${sec}/${g} snap 有 NaN`);
      }
    }
  }
});

test('「人物」sculpt 衫袖：rc 近 1（圓筒）、袖口窄過膊頭、幾何同表面共用輪廓', () => {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const p = profilePart('sleeve', Math.min(1, t));
    assert.ok(p.rc >= 0.9, `t=${t.toFixed(2)} rc ${p.rc} 應≥0.9（近圓筒）`);
    assert.ok(p.a <= 1 && p.b <= 1, '唔可以超出外框');
  }
  assert.ok(profilePart('sleeve', 0).a < profilePart('sleeve', 0.82).a, '袖口窄過膊頭');
  const [w, h, d] = sizeOf(SCOUT);
  const g = sculptBox(w, h, d, { part: 'sleeve', segs: 120, rings: 40 });
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x <= w / 2 + 1e-6 && g.boundingBox.max.z <= d / 2 + 1e-6, '唔可以大過外框');
  // 表面 provider 同幾何同一組輪廓：外側中央點 snap 返落該高度嘅半闊
  const S = sculptSurface('sleeve', [w, h, d], [0, 0, 0]);
  const q = S.snapFn([w / 2 + 0.12, 0, 0]);
  const aMid = (w / 2) * profilePart('sleeve', 0.5).a;
  assert.ok(Math.abs(q[0] - aMid) < 0.1, `中段 snap x ${q[0].toFixed(2)} 應≈半闊 ${aMid.toFixed(2)}`);
});

test('接線：喪禮黑布跟衫袖曲面（smoothBox＋SLEEVE_PROFILE 段），Blocky 傳 sleeveLen', () => {
  const badges = src('src/three/Badges.jsx');
  assert.match(badges, /smoothBox\(w, p\.h, d/);
  assert.match(badges, /SLEEVE_PROFILE/);
  assert.match(badges, /sleeveLen/);
  const blocky = src('src/three/Blocky.jsx');
  assert.match(blocky, /sleeveLen=\{sleeveLen\}/);
  // badgeLayout 唔識外觀（厘米座標唔變，舊制鎖定靠 lock_old 測試）
  assert.doesNotMatch(src('src/three/badgeLayout.js'), /SLEEVE_PROFILE|smoothBox|sculpt/);
});
