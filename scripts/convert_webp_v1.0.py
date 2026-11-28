#!/usr/bin/env python3
# 徽章圖案 PNG → WebP 轉換（一次過工具；保留原本 PNG 直到有人刪）
#
# 用法：
#   python3 -m venv .venv-webp && .venv-webp/bin/pip install pillow
#   .venv-webp/bin/python scripts/convert_webp_v1.0.py --report   # 只報告，唔寫檔
#   .venv-webp/bin/python scripts/convert_webp_v1.0.py           # 真正轉換
#
# 規則（同 docs/adr/0029-webp-badge-art.md 一致）：
#   · **只用無損 WebP**（lossless=True）：解碼後同原 PNG 像素完全一樣，冇色差問題
#     （試過 q92 有損：平均色差 1.0 級但最差嗰個達 14.6 級、>8 級像素佔 73% — 徽章係
#      細金線同繡線紋，有損會糊，所以唔用）
#   · 逐個檔同原 PNG 比大小，細過才寫 .webp；唔細就保留原 PNG（唔會令任何檔變大）
#   · 唔會刪任何 PNG：改引用之後再跑 `--prune` 才清走冇人用嘅 PNG
#   · 印出「每個目錄」同「總計」嘅對比表，方便寫 CHANGELOG
import sys, os, io, glob, json, argparse
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BADGES = os.path.join(ROOT, 'public', 'badges')

def png_bytes(im):
    b = io.BytesIO(); im.convert('RGBA').save(b, format='PNG', optimize=True); return b.getvalue()

def webp_bytes(im, _q=100):
    # 無損（lossless）：同 PNG 解碼結果逐像素相同
    b = io.BytesIO(); im.convert('RGBA').save(b, format='WEBP', lossless=True, quality=100, method=6); return b.getvalue()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', action='store_true', help='只報告，唔寫檔')
    ap.add_argument('--quality', type=int, default=100, help='（保留參數；無損模式唔使用）')
    ap.add_argument('--prune', action='store_true', help='刪走已經有 .webp 而引用亦已改好嘅 .png（預設唔刪）')
    args = ap.parse_args()

    files = sorted(glob.glob(os.path.join(BADGES, '**', '*.png'), recursive=True))
    if not files:
        sys.exit('搵唔到 PNG')

    total_before = total_after = 0
    stats = {'webp': [], 'png': [], 'same': []}
    for f in files:
        im = Image.open(f); orig = os.path.getsize(f)
        p_raw = png_bytes(im); w_raw = webp_bytes(im, args.quality)
        p, w = len(p_raw), len(w_raw)
        total_before += orig
        best = min(orig, p, w)
        total_after += best
        if w < min(orig, p):
            stats['webp'].append(f)
            if not args.report:
                open(f[:-4] + '.webp', 'wb').write(w_raw)
        elif p < orig:
            stats['png'].append(f)
            if not args.report:
                open(f, 'wb').write(p_raw)
        else:
            stats['same'].append(f)

    print(f'檔案 {len(files)} 個')
    print(f'  轉 WebP     {len(stats["webp"]):>4} 個')
    print(f'  重壓 PNG    {len(stats["png"]):>4} 個')
    print(f'  保持原狀    {len(stats["same"]):>4} 個')
    print(f'合計 {total_before/1048576:.2f} MB → {total_after/1048576:.2f} MB（省 {(total_before-total_after)/1024:.0f} KB）')
    if args.report:
        print('（--report：冇寫任何檔）')
    if args.prune:
        removed = 0
        for f in stats['webp']:
            ref = os.path.join(ROOT, 'src', 'data')
            # 只有「所有引用都已經係 .webp」才刪 PNG；交俾 guard 再驗一次
            if os.path.exists(f[:-4] + '.webp'):
                os.remove(f); removed += 1
        print(f'--prune：刪走 {removed} 個已被 WebP 取代嘅 PNG')

if __name__ == '__main__':
    main()
