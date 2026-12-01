// v29：徽章圖改 WebP（無損）— 唔可以悄悄退返 PNG，亦唔可以冇原始檔
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { imageSize } from './_image_size.mjs';
import zlib from 'node:zlib';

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

/*
 * PNG 區塊次序（v41）
 *
 * 2026-12-01 用戶：「帽章和會員章還是全黑」。
 *
 * 根因唔係圖檔黑、亦唔係 3D 遮住 —— 係 135 個原始 PNG 嘅 PLTE（調色板）
 * 寫咗喺 IDAT 之後，違反 PNG spec。Pillow 寬鬆解得返，所以「逐像素驗證一樣」
 * 當年係真嘅；但瀏覽器嚴守 spec，當佢係「索引色但冇調色板」→ 全黑。
 *
 * 所以呢個 test 唔驗「解碼結果」（Pillow 會騙人），而係直接驗 **chunk 次序**。
 */
const PNG_BEFORE_IDAT = new Set(['PLTE', 'tRNS']);
function pngChunkTypes(buf) {
  const types = [];
  let i = 8;
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    types.push(buf.toString('latin1', i + 4, i + 8));
    i += 12 + len;
  }
  return types;
}

test('原始 PNG 嘅 PLTE／tRNS 一定喺 IDAT 之前（否則瀏覽器會解成全黑）', () => {
  const bad = [];
  for (const p of walk(ART).filter((x) => x.endsWith('.png'))) {
    const types = pngChunkTypes(readFileSync(p));
    const idat = types.indexOf('IDAT');
    if (idat < 0) continue;
    for (const t of PNG_BEFORE_IDAT) {
      const at = types.indexOf(t);
      if (at > idat) bad.push(`${path.relative(ROOT, p)}：${t} 喺 IDAT 之後`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
});

/**
 * 用 Node 自己解 PNG（唔用 Pillow）—— 呢個 test 一定要「用瀏覽器同一套規矩」去睇圖。
 *
 * 之前所有驗證都係用 Pillow（寬鬆解碼器）做，所以 135 個違反 spec 嘅 PNG
 * 全部「通過」，但喺瀏覽器就係一嚿黑色。要喺 CI 捉到呢類問題，
 * 驗證器必須同瀏覽器一樣咁嚴格。
 */
function decodePngIndexed(buf) {
  const chunks = [];
  let i = 8;
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    chunks.push({ type, data: buf.subarray(i + 8, i + 8 + len) });
    i += 12 + len;
  }
  const ihdr = chunks.find((c) => c.type === 'IHDR').data;
  const w = ihdr.readUInt32BE(0);
  const h = ihdr.readUInt32BE(4);
  const depth = ihdr[8];
  const ct = ihdr[9];
  if (![2, 3, 6].includes(ct) || depth !== 8) return null; // 只解 8-bit 真有／灰／索引
  const idatAt = chunks.findIndex((c) => c.type === 'IDAT');
  const plte = chunks.findIndex((c) => c.type === 'PLTE');
  // 瀏覽器規矩：索引色嘅 PLTE 一定要喺 IDAT 之前
  if (ct === 3 && (plte < 0 || plte > idatAt)) return 'missing-palette';
  const raw = zlib.inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const bpp = ct === 3 ? 1 : ct === 2 ? 3 : 4;
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[pos++];
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[x] = v & 0xff;
    }
  }
  return { w, h, ct, bpp, pixels: out, plte: plte >= 0 ? chunks[plte].data : null, trns: chunks.find((c) => c.type === 'tRNS')?.data ?? null };
}

test('原始 PNG 解碼後唔可以係全黑（用瀏覽器同一套嚴格規矩，唔用 Pillow）', () => {
  const bad = [];
  for (const p of walk(ART).filter((x) => x.endsWith('.png'))) {
    const img = decodePngIndexed(readFileSync(p));
    if (!img) continue;
    if (img === 'missing-palette') {
      bad.push(`${path.relative(ROOT, p)}：索引色但 PLTE 喺 IDAT 之後`);
      continue;
    }
    let brightest = 0;
    let opaque = 0;
    const { pixels, ct, bpp, plte, trns } = img;
    for (let q = 0; q < pixels.length; q += bpp) {
      if (ct === 3) {
        const idx = pixels[q];
        if (trns && idx < trns.length && trns[idx] === 0) continue;
        opaque++;
        if (plte) brightest = Math.max(brightest, plte[idx * 3], plte[idx * 3 + 1], plte[idx * 3 + 2]);
      } else if (ct === 2) {
        opaque++;
        brightest = Math.max(brightest, pixels[q], pixels[q + 1], pixels[q + 2]);
      } else {
        if (pixels[q + 3] === 0) continue;
        opaque++;
        brightest = Math.max(brightest, pixels[q], pixels[q + 1], pixels[q + 2]);
      }
    }
    if (!opaque || brightest <= 2) bad.push(`${path.relative(ROOT, p)}：全黑／全透明`);
  }
  assert.deepEqual(bad.slice(0, 5), []);
});
