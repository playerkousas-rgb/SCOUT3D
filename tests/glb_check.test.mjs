// SCOUT3D v1.0 · © SCOUT SYSTEM
// 外來 GLB 接收合約（ADR-0032）：驗證器要準確捉到「接唔上」嘅情況。
//
// 為什麼要測：用戶打算用外部工具（拓竹 MakerWorld／Blender）出模型。
// 如果驗證器太寬鬆，就會收貨之後先發現全部徽章錯位；太嚴格又會誤殺正常檔案。
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGlb, parseGlb, imageSize } from '../tools/glb_check.mjs';

/** 砌一個最小 GLB（JSON chunk + padding） */
function makeGlb(json) {
  const jb = Buffer.from(JSON.stringify(json));
  const pad = (4 - (jb.length % 4)) % 4;
  const jbuf = Buffer.concat([jb, Buffer.alloc(pad, 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jbuf.length, 8);
  const ch = Buffer.alloc(8);
  ch.writeUInt32LE(jbuf.length, 0);
  ch.writeUInt32LE(0x4e4f534a, 4);
  return Buffer.concat([head, ch, jbuf]);
}

/** 一個「合約齊全」嘅標準檔（cm 單位、Y-up、分件、無相機燈光動畫） */
function goodModel(over = {}) {
  return makeGlb({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0, 1, 2] }],
    nodes: [
      { mesh: 0, name: 'shirt' },
      { mesh: 1, name: 'shorts' },
      { mesh: 2, name: 'beret' },
    ],
    meshes: [
      { name: 'shirt', primitives: [{ attributes: { POSITION: 0 } }] },
      { name: 'shorts', primitives: [{ attributes: { POSITION: 1 } }] },
      { name: 'beret', primitives: [{ attributes: { POSITION: 2 } }] },
    ],
    accessors: [
      { type: 'VEC3', componentType: 5126, count: 8, min: [-16, 60, -8], max: [16, 155, 8] },
      { type: 'VEC3', componentType: 5126, count: 8, min: [-14, 0, -8], max: [14, 70, 8] },
      { type: 'VEC3', componentType: 5126, count: 8, min: [-11, 140, -11], max: [11, 155, 11] },
    ],
    ...over,
  });
}

test('合約齊全嘅模型 → pass', () => {
  const r = checkGlb(goodModel());
  assert.equal(r.pass, true, r.problems.join('；'));
  assert.ok(
    r.notes.some((n) => n.includes('厘米')),
    '要認得出係厘米',
  );
});

test('單位係米 → FAIL 並講明要 ×100', () => {
  const r = checkGlb(
    goodModel({
      accessors: [{ type: 'VEC3', componentType: 5126, count: 8, min: [-0.16, 0.6, -0.08], max: [0.16, 1.55, 0.08] }],
    }),
  );
  assert.equal(r.pass, false);
  assert.ok(r.problems.some((p) => p.includes('米') && p.includes('×100')));
});

test('單位係毫米 → FAIL 並講明要 ÷10', () => {
  const r = checkGlb(
    goodModel({
      accessors: [{ type: 'VEC3', componentType: 5126, count: 8, min: [-160, 0, -80], max: [160, 1550, 80] }],
    }),
  );
  assert.equal(r.pass, false);
  assert.ok(r.problems.some((p) => p.includes('毫米')));
});

test('腳底唔喺 y=0、左右唔置中 → FAIL', () => {
  const r = checkGlb(
    goodModel({
      nodes: [
        { mesh: 0, name: 'shirt', translation: [7, -4, 0] },
        { mesh: 1, name: 'shorts' },
        { mesh: 2, name: 'beret' },
      ],
    }),
  );
  assert.equal(r.pass, false);
  assert.ok(r.problems.some((p) => p.includes('腳底') || p.includes('左右中心')));
});

test('全部併成一個 mesh → FAIL（換唔到色）', () => {
  const r = checkGlb(
    makeGlb({
      asset: { version: '2.0' },
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ type: 'VEC3', componentType: 5126, count: 8, min: [-16, 0, -8], max: [16, 155, 8] }],
    }),
  );
  assert.equal(r.pass, false);
  assert.ok(r.problems.some((p) => p.includes('冇改名') || p.includes('併成一個')));
});

test('有相機／燈光／動畫 → FAIL', () => {
  const r = checkGlb(goodModel({ cameras: [{ type: 'perspective' }], animations: [{}] }));
  assert.equal(r.pass, false);
  assert.ok(r.problems.some((p) => p.includes('相機')));
  assert.ok(r.problems.some((p) => p.includes('動畫')));
});

test('Z 太薄 → 提示可能係 Z-up', () => {
  const r = checkGlb(
    goodModel({
      accessors: [{ type: 'VEC3', componentType: 5126, count: 8, min: [-16, 0, -1], max: [16, 155, 1] }],
    }),
  );
  assert.ok(r.problems.some((p) => p.includes('Z-up')));
});

test('唔係 GLB → 清楚報錯，唔會 throw', () => {
  const r = checkGlb(Buffer.from('hello world, not a glb at all'));
  assert.equal(r.pass, false);
  assert.ok(r.problems[0].includes('讀唔到'));
});

test('parseGlb 讀得到 chunk 結構', () => {
  const p = parseGlb(goodModel());
  assert.equal(p.version, 2);
  assert.ok(p.json.meshes.length === 3);
});

test('imageSize 讀 PNG 同 JPEG header（唔需要 decoder）', () => {
  const png = Buffer.alloc(30);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(1024, 16);
  png.writeUInt32BE(2048, 20);
  assert.deepEqual(imageSize(png), { w: 1024, h: 2048, type: 'png' });

  const jpg = Buffer.alloc(40);
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x00, 0x01, 0x00, 0x00]).copy(jpg, 0);
  const s = imageSize(jpg);
  assert.equal(s.w, 256);
  assert.equal(s.h, 512);
});
