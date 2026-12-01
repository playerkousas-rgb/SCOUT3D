// SCOUT3D · © SCOUT SYSTEM — v1.0
// 守門測試：戴帽時頭髮唔可以穿出帽冠（用戶 2026-11-30：「戴帽子頭頂會有頭髮穿出來」）。
//
// 呢個 bug 嘅成因：帽冠底面喺眉上面 0.6 cm，但前額頭髮最低去到眉下面 2 cm，
// 中間 2.6 cm 嘅碎髮就由帽冠下面露咗出嚟。
// 修法：hairDrop() 收 hat 參數，戴帽時把髮腳收短。
//
// 呢條測試同時守住兩個方向：
//   ① 頭髮要藏喺帽冠入面（唔可以穿出）
//   ② 帽冠唔可以降得太低遮住眉／眼
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODY, CUB_BODY, SCOUT_BODY, VENTURE_BODY, ROVER_BODY, LEADER_BODY } from '../src/three/body.js';
import { hairGeometry } from '../src/three/anatomy.js';
import { crownGeometry } from '../src/three/hatShape.js';

const SECTIONS = [
  ['grasshopper', BODY],
  ['cub', CUB_BODY],
  ['scout', SCOUT_BODY],
  ['venture', VENTURE_BODY],
  ['rover', ROVER_BODY],
  ['leader', LEADER_BODY],
];

/** 帽冠幾何（同 Blocky.jsx ScoutBeret 一致：高 9.5、squish 0.55、底 = 眉上 0.6） */
function beretRange(head) {
  const headTop = head.y + head.h;
  const browY = headTop - 7.5;
  const crown = [head.w + 4.2, 9.5, head.d + 3.4];
  const cy = browY + 0.6 + crown[1] / 2;
  const g = crownGeometry(crown, 'beret', { squish: 0.55 });
  const p = g.attributes.position;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  return { bottom: cy + lo, top: cy + hi, browY, headTop };
}

test('戴帽時頭髮完全藏喺帽冠入面（唔可以穿出）', () => {
  for (const [name, body] of SECTIONS) {
    const head = body.boy.head;
    const { bottom } = beretRange(head);
    const g = hairGeometry({ w: head.w, h: head.h, d: head.d }, 'short', true);
    g.translate(0, head.y + head.h / 2, head.z);
    const p = g.attributes.position;
    let lowest = Infinity;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < lowest) lowest = p.getY(i);
    assert.ok(
      lowest > bottom,
      `${name}：頭髮最低 ${lowest.toFixed(2)} 要高過帽冠底 ${bottom.toFixed(2)}（相差 ${(bottom - lowest).toFixed(2)} cm）`,
    );
  }
});

test('帽冠唔可以遮住眉（帽底要高過眉）', () => {
  for (const [name, body] of SECTIONS) {
    const head = body.boy.head;
    const { bottom, browY } = beretRange(head);
    assert.ok(bottom > browY, `${name}：帽冠底 ${bottom.toFixed(2)} 要高過眉 ${browY.toFixed(2)}`);
  }
});

test('帽冠唔可以高過頭頂 6 cm（避免變高帽）', () => {
  for (const [name, body] of SECTIONS) {
    const head = body.boy.head;
    const { top, headTop } = beretRange(head);
    assert.ok(top - headTop < 6, `${name}：帽頂離頭頂 ${(top - headTop).toFixed(2)} cm 要細過 6`);
  }
});

test('冇戴帽時頭髮照樣有正常髮腳（唔可以一刀切平）', () => {
  const head = CUB_BODY.boy.head;
  const bare = hairGeometry({ w: head.w, h: head.h, d: head.d }, 'short', false);
  const hatted = hairGeometry({ w: head.w, h: head.h, d: head.d }, 'short', true);
  const low = (g) => {
    const p = g.attributes.position;
    let m = Infinity;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < m) m = p.getY(i);
    return m;
  };
  assert.ok(low(bare) < low(hatted), '戴帽版髮腳應該比冇帽版高（收短咗）');
});

/* ---------- CubHat（小童軍帽）：之前只測 ScoutBeret，所以漏咗呢個 ---------- */
import { crownGeometry as cg2 } from '../src/three/hatShape.js';

function cubHatRange(head, girl) {
  const headTop = head.y + head.h;
  const crown = girl ? [head.w + 4.4, 9.5, head.d + 4.4] : [head.w + 3.6, 8.5, head.d + 3.6];
  const cy = headTop - 7.0 + crown[1] / 2;
  const g = cg2(crown, girl ? 'bucket' : 'cap', { squish: 0 });
  const p = g.attributes.position;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  return { bottom: cy + lo, top: cy + hi, headTop };
}

test('小童軍帽（CubHat）帽冠要蓋住髮腳，餘量 ≥ 1 cm', () => {
  const head = CUB_BODY.boy.head;
  const hg = hairGeometry({ w: head.w, h: head.h, d: head.d }, 'short', true);
  hg.translate(0, head.y + head.h / 2, head.z);
  const p = hg.attributes.position;
  let lowest = Infinity;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < lowest) lowest = p.getY(i);
  for (const girl of [false, true]) {
    const { bottom } = cubHatRange(head, girl);
    assert.ok(
      lowest - bottom >= 1,
      `${girl ? '女' : '男'}童軍帽：髮最低 ${lowest.toFixed(2)} − 帽冠底 ${bottom.toFixed(2)} 餘量只有 ${(lowest - bottom).toFixed(2)} cm，要大過 1`,
    );
  }
});

test('小童軍帽帽頂唔可以高過頭頂 7 cm', () => {
  const head = CUB_BODY.boy.head;
  for (const girl of [false, true]) {
    const { top, headTop } = cubHatRange(head, girl);
    assert.ok(top - headTop < 7, `${girl ? '女' : '男'}童軍帽：帽頂離頭頂 ${(top - headTop).toFixed(2)} cm 要細過 7`);
  }
});
