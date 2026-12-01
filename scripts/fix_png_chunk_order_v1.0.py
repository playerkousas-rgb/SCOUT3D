#!/usr/bin/env python3
# 修復 PNG 區塊次序：PLTE／tRNS 寫咗喺 IDAT 之後 — v1.0 · © SCOUT SYSTEM
#
# 背景（2026-12-01，用戶：「帽章和會員章還是全黑」）：
#
# `assets/art/` 有 135 個 PNG，chunk 次序係 IHDR → IDAT → PLTE（正確係 IHDR → PLTE → IDAT）。
# 呢個次序違反 PNG spec（PLTE 必須喺第一個 IDAT 之前）。
#
#   · Pillow 解碼器寬鬆：會自己處理好，所以當年 `scripts/convert_webp_v1.0.py`
#     「逐像素驗證全部一樣」係真嘅 —— 但驗證嘅係 **Pillow** 解碼結果，
#     唔係 **瀏覽器** 解碼結果。
#   · 瀏覽器（Chromium／WebKit／Firefox 嘅 PNG 解碼器）嚴守 spec：
#     IDAT 嚟到時仍未見到 PLTE → 當成一張「索引色但冇調色板」嘅圖 → 出全黑或全透明。
#
# 結果：135 個徽章喺 app 入面永遠係一嚿黑色（世界童軍會員章、香港章、帽章、地域章…），
# 而同一個檔喺 Pillow 睇完全正常，所以之前一直排查唔到 —— 以為係幾何遮住咗。
#
# 呢個工具做兩件事：
#   ① 把 PLTE／tRNS 搬返 IDAT 之前（CRC 照原樣保留，唔會改任何像素）
#   ② 重寫 public/badges 對應嘅無損 WebP
#
# 用法：
#   python3 -m venv .venv-webp && .venv-webp/bin/pip install pillow
#   .venv-webp/bin/python scripts/fix_png_chunk_order_v1.0.py --report   # 只報告
#   .venv-webp/bin/python scripts/fix_png_chunk_order_v1.0.py            # 修復
import sys, os, io, glob, struct, zlib, argparse
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'assets', 'art')
BADGES = os.path.join(ROOT, 'public', 'badges')

PNG_SIG = b'\x89PNG\r\n\x1a\n'
BEFORE_IDAT = (b'PLTE', b'tRNS')  # 必須喺 IDAT 之前


def read_chunks(raw):
    """回傳 [(類型, 完整原始 bytes)] —— 保留長度欄同 CRC，搬位時唔需要重算，像素保證不變"""
    out, i = [], 8
    while i < len(raw):
        ln = struct.unpack('>I', raw[i:i + 4])[0]
        out.append((raw[i + 4:i + 8], raw[i:i + 12 + ln]))
        i += 12 + ln
    return out


def needs_fix(chunks):
    types = [c[0] for c in chunks]
    if b'PLTE' not in types or b'IDAT' not in types:
        return False
    return types.index(b'PLTE') > types.index(b'IDAT')


def reorder(chunks):
    """IHDR → PLTE/tRNS → 其他（IDAT…）→ IEND；CRC 沿用原本位元組"""
    head = [c for c in chunks if c[0] == b'IHDR']
    early = [c for c in chunks if c[0] in BEFORE_IDAT]
    body = [c for c in chunks if c[0] not in BEFORE_IDAT + (b'IHDR', b'IEND')]
    tail = [c for c in chunks if c[0] == b'IEND']
    return head + early + body + tail


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', action='store_true', help='只報告，唔寫檔')
    args = ap.parse_args()

    files = sorted(glob.glob(os.path.join(ART, '**', '*.png'), recursive=True))
    if not files:
        sys.exit('搵唔到 assets/art/**/*.png')

    fixed, skipped = [], 0
    for f in files:
        raw = open(f, 'rb').read()
        chunks = read_chunks(raw)
        if not needs_fix(chunks):
            skipped += 1
            continue
        ordered = reorder(chunks)
        out = PNG_SIG + b''.join(raw_bytes for _, raw_bytes in ordered)
        # 驗證：只搬位、冇改過任何 chunk bytes，所以 IDAT 解壓之後嘅掃描線必須逐一相同。
        # （唔可以比較「解碼後像素」：舊檔喺 Pillow 解出嚟係全黑，新版係正常圖 ——
        #   兩者唔同正好證明修好咗。）
        d0 = zlib.decompress(b''.join(raw_bytes[8:-4] for t, raw_bytes in chunks if t == b'IDAT'))
        d1 = zlib.decompress(b''.join(raw_bytes[8:-4] for t, raw_bytes in ordered if t == b'IDAT'))
        if d0 != d1:
            sys.exit(f'IDAT 解壓結果唔一樣，唔敢寫：{os.path.relpath(f, ROOT)}')
        # chunk 一個都唔可以少、CRC 一個都唔可以變（次序係唯一改動）
        if sorted(b for _, b in chunks) != sorted(b for _, b in ordered):
            sys.exit(f'CRC 有變，唔敢寫：{os.path.relpath(f, ROOT)}')
        rel = os.path.relpath(f, ART)[:-4] + '.webp'
        fixed.append((f, os.path.join(BADGES, rel), out))

    print(f'PNG {len(files)} 個：要修 {len(fixed)}、已正常 {skipped}')
    if args.report:
        for f, _, _ in fixed[:20]:
            print('  ' + os.path.relpath(f, ROOT))
        if len(fixed) > 20:
            print(f'  … 另有 {len(fixed) - 20} 個')
        return

    for png, webp, out in fixed:
        open(png, 'wb').write(out)
        im = Image.open(io.BytesIO(out)).convert('RGBA')
        b = io.BytesIO()
        im.save(b, format='WEBP', lossless=True, quality=100, method=6)
        open(webp, 'wb').write(b.getvalue())
    print(f'✅ 已修 {len(fixed)} 個 PNG，並重寫對應 WebP')


if __name__ == '__main__':
    main()
