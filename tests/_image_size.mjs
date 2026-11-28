// 讀圖檔尺寸（PNG + WebP）— 測試共用；唔靠任何 dependency
//
// 徽章由 v29 起改用 WebP（無損）。舊測試用 PNG IHDR 讀闊高，換咗格式就讀唔到，
// 所以集中喺呢度：先試 PNG（magic \x89PNG），再試 WebP（RIFF....WEBP）。
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** 由 Buffer 讀 [闊, 高] */
export function imageSize(buf) {
  // PNG：IHDR 一定喺 offset 16／20
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  // WebP：RIFF + 'WEBP'
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') {
      // lossy：frame header 由 26 開始，闊高各 2 bytes（14 bit）
      return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    }
    if (kind === 'VP8L') {
      // lossless：14 bit 闊-1、14 bit 高-1，由 offset 21 開始
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    }
    if (kind === 'VP8X') {
      // 擴展格式：24 bit（闊-1／高-1）由 offset 24 開始
      return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
    }
  }
  return null;
}

/**
 * 讀 PNG（任何濾鏡都處理）嘅第一行像素，回傳 [{r,g,b,a}…]。
 * 只支援 8-bit RGBA、非交錯 —— 同我哋自己出嘅徽章圖一致。
 */
export function pngFirstRow(buf) {
  const W = buf.readUInt32BE(16),
    H = buf.readUInt32BE(20);
  const idat = [];
  for (let o = 8; o < buf.length;) {
    const len = buf.readUInt32BE(o);
    if (buf.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = W * 4;
  const out = [];
  // 只解第一行（濾鏡 0/1/2 靠上一行 = 0；3/4 亦只需要左邊像素）
  const f = raw[0];
  for (let x = 0; x < W; x++) {
    for (let k = 0; k < 4; k++) {
      const i = 1 + x * 4 + k;
      const a = x > 0 ? raw[i - 4] : 0;
      const v = raw[i];
      raw[i] = (f === 1 ? v + a : f === 3 ? v + (a >> 1) : v) & 255;
    }
    out.push({ r: raw[1 + x * 4], g: raw[2 + x * 4], b: raw[3 + x * 4], a: raw[4 + x * 4] });
  }
  void H;
  void stride;
  return out;
}

/** 由 URL（file:）或路徑讀 */
export function fileSize(file) {
  return imageSize(readFileSync(file));
}
