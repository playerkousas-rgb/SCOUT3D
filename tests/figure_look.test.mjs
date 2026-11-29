// SCOUT3D v1.0 · © SCOUT SYSTEM
// 「人物」模式（v29／ADR-0031）：徽章精度唔可以因為換曲面而失守。
//
// 用戶 2026-11-28 要求：「先試作 1 個看看是否能接受的誤差，不然我們可以只保留現在的
// 方塊（流線＋章精準版本），再加 1 個我想要的人靚版本」。
// 所以呢批測試係「出貨條件」：徽章佩戴帶位移超標就唔准入。
import test from 'node:test';
import assert from 'node:assert/strict';
import { snapToSurface, surfaceOf, LOOKS, DEFAULT_LOOK, useFigure } from '../src/three/look.js';
import { sculptBox, sculptSurface, profilePart } from '../src/three/sculpt.js';
import { BODIES } from '../src/three/body.js';

const SECTIONS = ['grasshopper', 'cub', 'scout', 'venture', 'rover', 'leader'];

test('外觀有「人物」但預設仍然係流線（試作階段唔搶預設）', () => {
  assert.ok(LOOKS.includes('figure'));
  assert.equal(DEFAULT_LOOK, 'smooth');
  assert.equal(typeof useFigure, 'function');
});

test('sculptBox 出嘅幾何：6 個 material group、有 UV、外框唔超 w×h×d', () => {
  const g = sculptBox(27, 44, 15, { part: 'torso' });
  assert.equal(g.groups.length, 6, '六個面 group（貼圖／材質陣列靠佢）');
  assert.ok(g.attributes.uv && g.attributes.uv.count > 0, '要有 UV');
  assert.ok(g.attributes.normal, '要有法線');
  g.computeBoundingBox();
  const box = g.boundingBox;
  const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  assert.ok(size[0] <= 27.001 && size[1] <= 44.001 && size[2] <= 15.001, `唔可以超出外框（${size.map((v) => v.toFixed(2))}）`);
  g.dispose();
});

test('sculptBox 同 sculptSurface 用同一組輪廓（幾何同徽章唔會分家）', () => {
  // 喺幾個高度，幾何最大半闊要等於表面 provider 嘅 a
  const w = 27,
    h = 44,
    d = 15;
  const g = sculptBox(w, h, d, { part: 'torso', segs: 240, rings: 44 });
  const P = g.attributes.position;
  const S = sculptSurface('torso', [w, h, d], [0, 0, 0]);
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    const y = -h / 2 + h * t;
    let geoMax = 0;
    for (let i = 0; i < P.count; i++) {
      if (Math.abs(P.getY(i) - y) < h / 44 / 2) geoMax = Math.max(geoMax, Math.abs(P.getX(i)));
    }
    const { a } = profilePart('torso', t);
    assert.ok(Math.abs(geoMax - (w / 2) * a) < 0.2, `t=${t}：幾何半闊 ${geoMax.toFixed(2)} vs 表面 ${((w / 2) * a).toFixed(2)}`);
  }
  g.dispose();
  assert.equal(typeof S.snapFn, 'function');
});

test('徽章佩戴帶（上身 55–90% 高度，即胸袋／旅章位）位移 < 0.5 cm', () => {
  for (const section of SECTIONS) {
    const t = BODIES[section].boy.torso;
    const centre = [0, t.y + t.h / 2, 0];
    const oldS = surfaceOf('torso', [t.w, t.h, t.d], centre);
    const newS = surfaceOf('torso', [t.w, t.h, t.d], centre, true);
    let worst = 0;
    for (let v = 0.55; v <= 0.9; v += 0.01) {
      for (let u = 0.15; u <= 0.85; u += 0.05) {
        const x = centre[0] + (u - 0.5) * t.w;
        const y = centre[1] + (v - 0.5) * t.h;
        const z = centre[2] + t.d / 2;
        const a = snapToSurface([x, y, z], oldS, 6);
        const b = snapToSurface([x, y, z], newS, 6);
        worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      }
    }
    assert.ok(worst < 0.5, `${section}：佩戴帶位移 ${worst.toFixed(2)} cm ≥ 0.5 cm（徽章會睇得出移咗位）`);
  }
});

test('徽章帶照抄現時曲面（水平位置唔會被曲面拉歪）', () => {
  // 注意：現時 app 自己都有 TORSO_PROFILE 腰身收窄（側面會縮 ~0.5 cm），
  // 所以基準係「同流線曲面一致」，唔係「完全唔郁」。
  for (const section of ['cub', 'scout', 'leader']) {
    const t = BODIES[section].boy.torso;
    const centre = [0, t.y + t.h / 2, 0];
    const oldS = surfaceOf('torso', [t.w, t.h, t.d], centre);
    const S = sculptSurface('torso', [t.w, t.h, t.d], centre);
    for (const v of [0.5, 0.62, 0.75, 0.88]) {
      const y = centre[1] + (v - 0.5) * t.h;
      for (const pt of [
        [0, centre[2] + t.d / 2],
        [t.w / 2, centre[2]],
        [t.w / 4, centre[2] + t.d / 3],
      ]) {
        const a = snapToSurface([pt[0], y, pt[1]], oldS, 6);
        const b = S.snapFn([pt[0], y, pt[1]], 6);
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        assert.ok(d < 0.05, `${section} t=${v} (${pt})：同流線曲面差 ${d.toFixed(3)} cm（應該 ≤ 0.05）`);
      }
    }
  }
});

test('離表面太遠嘅點（例如章其實喺手臂）唔會被強行拉入身體', () => {
  const t = BODIES.cub.boy.torso;
  const centre = [0, t.y + t.h / 2, 0];
  const S = sculptSurface('torso', [t.w, t.h, t.d], centre);
  const far = [centre[0] + t.w, centre[1], centre[2] + t.d];
  assert.deepEqual(S.snapFn(far, 2.5), far, '太遠就原樣返還');
});
