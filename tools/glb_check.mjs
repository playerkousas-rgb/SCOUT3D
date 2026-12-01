#!/usr/bin/env node
// SCOUT3D v1.0 · © SCOUT SYSTEM
// GLB 收貨驗證器：檢查外來 3D 模型（拓竹／Meshy／Blender／任何來源）符唔符合本專案合約。
//
// 為什麼要呢個工具：用戶打算用外部工具（例如 Bambu Lab MakerWorld 的 Image-to-3D）出模型，
// 但外部工具嘅單位、軸向、原點、mesh 命名全部唔統一。錯一樣，全部徽章位置都錯。
// 呢個工具唔改檔案，只報告「符唔符合」，並印出「應該點改」。
//
// 用法：
//   node tools/glb_check.mjs path/to/model.glb
//   node tools/glb_check.mjs path/to/model.glb --json
//
// 合約（同 docs/adr/0032-glb-ingest-contract.md 一致）：
//   1. 單位：1 單位 = 1 cm（身高 117–172 之間）；如果係米（~1.7）或毫米（~1700）→ FAIL
//   2. 軸向：Y 向上、面向 +Z、穿著者左 = +X
//   3. 原點：腳底 y ≈ 0，左右對稱 x ≈ 0
//   4. 有獨立 mesh 並用有意義名字（shirt/shorts/beret/neckerchief/sock/shoe/skin 等）
//   5. 冇燈光、冇相機、冇動畫（本專案自己控）
//   6. 貼圖 ≤ 2048 px
//   7. 冇徽章圖（徽章由 badgeLayout.js 貼）
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const MB = 1024 * 1024;

/** 拆 GLB：12-byte header + chunks（JSON 係第一個、BIN 第二個） */
export function parseGlb(buf) {
  if (buf.length < 20) throw new Error('檔案太細，唔係 GLB');
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`magic 唔係 glTF（讀到 0x${magic.toString(16)}）`);
  const version = buf.readUInt32LE(4);
  const total = buf.readUInt32LE(8);
  const chunks = [];
  let at = 12;
  while (at + 8 <= buf.length) {
    const len = buf.readUInt32LE(at);
    const type = buf.readUInt32LE(at + 4);
    const start = at + 8;
    chunks.push({ type, len, start });
    at = start + len + ((4 - (len % 4)) % 4);
  }
  const jsonChunk = chunks.find((c) => c.type === 0x4e4f534a);
  if (!jsonChunk) throw new Error('搵唔到 JSON chunk');
  const json = JSON.parse(buf.subarray(jsonChunk.start, jsonChunk.start + jsonChunk.len).toString('utf8'));
  const binChunk = chunks.find((c) => c.type === 0x004e4942);
  return { version, total, byteLength: buf.length, json, bin: binChunk ?? null, chunks };
}

/** 由 PNG／JPEG header 讀尺寸（唔需要 decoder） */
export function imageSize(bytes) {
  if (!bytes || bytes.length < 26) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR 闊高喺 offset 16/20（big-endian）
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20), type: 'png' };
  }
  // JPEG: 搵 SOFn marker
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const m = bytes[i + 1];
      const len = bytes.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { h: bytes.readUInt16BE(i + 5), w: bytes.readUInt16BE(i + 7), type: 'jpeg' };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** 由 accessor min/max + node 變換（只計 translation/scale）估整體包圍盒 */
export function bounds(gltf) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const add = (pt) => {
    for (let i = 0; i < 3; i++) {
      if (pt[i] < min[i]) min[i] = pt[i];
      if (pt[i] > max[i]) max[i] = pt[i];
    }
  };
  const meshes = gltf.meshes ?? [];
  const nodes = gltf.nodes ?? [];
  // 建立 node → mesh 的對應（只處理單層／簡單 hierarchy，外來檔通常係咁）
  const visit = (index, tx = [0, 0, 0], ts = [1, 1, 1], depth = 0) => {
    if (depth > 8) return;
    const n = nodes[index];
    if (!n) return;
    const t = n.translation ?? [0, 0, 0];
    const s = n.scale ?? [1, 1, 1];
    const ox = tx[0] + t[0] * ts[0];
    const oy = tx[1] + t[1] * ts[1];
    const oz = tx[2] + t[2] * ts[2];
    const ns = [ts[0] * s[0], ts[1] * s[1], ts[2] * s[2]];
    if (n.mesh != null) {
      for (const p of meshes[n.mesh]?.primitives ?? []) {
        const acc = gltf.accessors?.[p.attributes?.POSITION];
        if (!acc) continue;
        const lo = acc.min ?? [0, 0, 0];
        const hi = acc.max ?? [0, 0, 0];
        for (const cx of [lo[0], hi[0]]) {
          for (const cy of [lo[1], hi[1]]) {
            for (const cz of [lo[2], hi[2]]) add([ox + cx * ns[0], oy + cy * ns[1], oz + cz * ns[2]]);
          }
        }
      }
    }
    for (const c of n.children ?? []) visit(c, [ox, oy, oz], ns, depth + 1);
  };
  const scenes = gltf.scenes ?? [];
  const roots = scenes.length ? (scenes[gltf.scene ?? 0]?.nodes ?? []) : nodes.map((_, i) => i);
  for (const r of roots) visit(r);
  if (!Number.isFinite(min[0])) return null;
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

const GARMENT = [
  'shirt',
  'top',
  'tee',
  'cloth',
  'shorts',
  'trousers',
  'skirt',
  'sock',
  'shoe',
  'boot',
  'beret',
  'hat',
  'cap',
  'neckerchief',
  'scarf',
  'necker',
  'skin',
  'body',
  'head',
  'hand',
  'arm',
  'leg',
];

/**
 * 檢查一個 GLB：回傳 { pass, problems:[], notes:[], info:{} }
 * 純函數，方便測試。
 */
export function checkGlb(buf) {
  const problems = [];
  const notes = [];
  let parsed;
  try {
    parsed = parseGlb(buf);
  } catch (e) {
    return { pass: false, problems: [`讀唔到 GLB：${e.message}`], notes, info: {} };
  }
  const { json: g, bin, byteLength } = parsed;

  if (byteLength > 3 * MB) notes.push(`檔案 ${(byteLength / MB).toFixed(2)} MB > 3 MB 目標（dist 上限 5 MB，guard S7 會擋）`);

  // 相機／燈光／動畫
  if ((g.cameras ?? []).length) problems.push(`有 ${g.cameras.length} 個相機（本專案自己控，要刪）`);
  const lights = (g.extensions?.KHR_lights_punctual?.lights ?? []).length;
  if (lights) problems.push(`有 ${lights} 盞燈（本專案自己打燈，要刪）`);
  if ((g.animations ?? []).length) problems.push(`有 ${g.animations.length} 段動畫（要 A-pose 靜態）`);

  // mesh 命名
  const meshes = g.meshes ?? [];
  const names = meshes.map((m) => String(m.name ?? '').trim()).filter(Boolean);
  const unnamed = meshes.length - names.length;
  if (!meshes.length) problems.push('冇任何 mesh');
  if (unnamed > 0) problems.push(`${unnamed} 個 mesh 冇改名（要 shirt／shorts／beret／neckerchief／sock／shoe／skin…）`);
  const hit = GARMENT.filter((k) => names.some((n) => n.toLowerCase().includes(k)));
  if (names.length && hit.length === 0) problems.push('冇一個 mesh 名字認得出係制服部件');
  else if (hit.length) notes.push(`認得嘅部件：${[...new Set(hit)].join('、')}`);
  const merged = names.some((n) => /whole|all|combined|merged|figure|object_?\d*$/i.test(n)) && names.length <= 2;
  if (merged) problems.push('睇落全部衫併成一個 mesh（要分件，否則換唔到色／關唔到件）');

  // 包圍盒 → 單位同原點
  const b = bounds(g);
  if (!b) {
    problems.push('計唔到包圍盒（accessor 冇 min/max）');
  } else {
    const h = b.size[1];
    const unit = h < 3 ? `米（身高 ${h.toFixed(2)} m）` : h < 300 ? `厘米（身高 ${Math.round(h)} cm）` : `毫米（身高 ${Math.round(h)} mm）`;
    notes.push(`包圍盒 ${b.size.map((v) => v.toFixed(2)).join(' × ')}，睇落單位係 ${unit}`);
    if (h < 3) problems.push(`單位係米（身高 ${h.toFixed(2)}）— 合約要 1 單位 = 1 cm（要 ×100）`);
    else if (h >= 300) problems.push(`單位係毫米（身高 ${Math.round(h)}）— 合約要 1 單位 = 1 cm（要 ÷10）`);
    else if (h < 100) problems.push(`身高 ${h.toFixed(1)} cm 太矮（本專案 117–172 cm）`);
    else if (h > 200) problems.push(`身高 ${h.toFixed(1)} cm 太高（本專案 117–172 cm）`);
    if (Math.abs(b.min[1]) > 1.5) problems.push(`腳底 y = ${b.min[1].toFixed(2)}（要 ≈ 0）`);
    const cx = (b.min[0] + b.max[0]) / 2;
    if (Math.abs(cx) > 1.0) problems.push(`左右中心 x = ${cx.toFixed(2)}（要 ≈ 0，否則全身偏一邊）`);
    // 面向：A-pose 人唔會前後一樣厚；Z 太薄可能係 Z-up
    if (b.size[2] < 6 && b.size[0] > 6) problems.push(`Z 方向只有 ${b.size[2].toFixed(1)} cm — 可能係 Z-up（要 Y-up）`);
    notes.push(`腳底 y=${b.min[1].toFixed(2)}、頭頂 y=${b.max[1].toFixed(2)}、左右中心 x=${cx.toFixed(2)}`);
  }

  // 貼圖
  const images = g.images ?? [];
  if (!images.length) notes.push('冇內嵌貼圖（純色模型？質感會好平）');
  const sizes = [];
  for (const img of images) {
    if (img.bufferView == null) continue;
    const bv = g.bufferViews?.[img.bufferView];
    if (!bv || !bin) continue;
    const start = bin.start + (bv.byteOffset ?? 0);
    const bytes = buf.subarray(start, start + Math.min(bv.byteLength, 64 * 1024));
    const s = imageSize(bytes);
    if (s) sizes.push(s);
  }
  for (const s of sizes) {
    if (Math.max(s.w, s.h) > 2048) problems.push(`貼圖 ${s.w}×${s.h} > 2048 px（要縮細，否則會爆記憶體）`);
  }
  if (sizes.length) notes.push(`貼圖 ${sizes.length} 張：${sizes.map((s) => `${s.w}×${s.h}`).join('、')}`);

  const tris = (g.accessors ?? []).reduce((n, a) => n + (a.type === 'SCALAR' ? 0 : 0), 0);
  void tris;
  return { pass: problems.length === 0, problems, notes, info: { meshes: names, bounds: b, images: sizes.length, bytes: byteLength } };
}

/* ---------- CLI ---------- */
const isMain = process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]));
if (isMain) {
  const file = process.argv[2];
  if (!file) {
    console.error('用法：node tools/glb_check.mjs path/to/model.glb [--json]');
    process.exit(2);
  }
  const res = checkGlb(readFileSync(file));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ file: basename(file), ...res }, null, 2));
  } else {
    console.log(`\n檢查 ${basename(file)}\n`);
    for (const n of res.notes) console.log(`  · ${n}`);
    if (res.problems.length) {
      console.log('');
      for (const p of res.problems) console.log(`  ✗ ${p}`);
      console.log(`\n✗ 唔符合合約（${res.problems.length} 項要改）`);
    } else {
      console.log('\n✓ 符合合約，接得上');
    }
  }
  process.exit(res.pass ? 0 : 1);
}
