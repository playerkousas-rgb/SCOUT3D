// SCOUT3D v1.0 · © SCOUT SYSTEM
// v30 立體帽冠：用戶最早提出嘅問題係「帽扁扁一嚿」，唔可以返去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { crownGeometry, brimGeometry } from '../src/three/hatShape.js';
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
