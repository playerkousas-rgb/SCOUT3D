// v29：徽章圖改 WebP（無損）— 唔可以悄悄退返 PNG，亦唔可以冇原始檔
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { imageSize } from './_image_size.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const BADGES = path.join(ROOT, 'public', 'badges');
const ART = path.join(ROOT, 'assets', 'art');

const walk = (dir, out = []) => {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

test('public/badges 冇 PNG（PNG 會被抄入 dist，食 5 MB 額度）', () => {
  const pngs = walk(BADGES).filter((p) => p.endsWith('.png'));
  assert.deepEqual(
    pngs.map((p) => path.relative(ROOT, p)),
    [],
  );
});

test('每個 .webp 都有原始 PNG 喺 assets/art（唔可以冇得重做）', () => {
  const missing = walk(BADGES)
    .filter((p) => p.endsWith('.webp'))
    .filter((p) => !existsSync(path.join(ART, path.relative(BADGES, p)).replace(/\.webp$/, '.png')));
  assert.deepEqual(
    missing.map((p) => path.relative(ROOT, p)),
    [],
  );
});

test('WebP 同原始 PNG 尺寸一樣（唔可以靜靜縮圖）', () => {
  const bad = [];
  for (const p of walk(BADGES).filter((x) => x.endsWith('.webp'))) {
    const rel = path.relative(BADGES, p).replace(/\.webp$/, '.png');
    const a = imageSize(readFileSync(p));
    const b = imageSize(readFileSync(path.join(ART, rel)));
    // 1×1 或更細嘅圖（例如 30 bytes 嘅透明佔位圖）唔會有正常 header，跳過
    if (!a || !b) continue;
    if (String(a) !== String(b)) bad.push(`${rel}: webp ${a} vs png ${b}`);
  }
  assert.deepEqual(bad.slice(0, 5), []);
});

test('規則 JSON 同程式碼全部引用 .webp（冇漏網 .png）', () => {
  const files = [...walk(path.join(ROOT, 'src')).filter((p) => /\.(jsx?|json)$/.test(p))];
  const bad = [];
  for (const p of files) {
    const text = readFileSync(p, 'utf8');
    for (const m of text.matchAll(/["'](\/badges\/[^"']+\.png)["']/g)) bad.push(`${path.relative(ROOT, p)} → ${m[1]}`);
  }
  assert.deepEqual(bad.slice(0, 5), []);
});
