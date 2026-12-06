#!/usr/bin/env python3
"""由官方區旗 SVG 產生「香港特別行政區區旗布章」（香港特區章）圖案。

由來（用家 2026-12-06 指示）：
  用家：「維基百科咪有你拿佢SVG 再改SIZE 咪得」
  → 直接攞維基／公眾領域嘅區旗 SVG 幾何，唔自己估瓣形；只改輸出尺寸。

SVG 來源：
  hampusborgos/country-flags · svg/hk.svg（公眾領域 flag 集）
  已存一份喺 docs/ref/svg/hksar_region_flag.svg（來源檔，唔係 runtime 圖）
  https://github.com/hampusborgos/country-flags/blob/main/svg/hk.svg
  幾何 = 紅底 #EE1C25 + 五瓣圍繞 (450,300) 各旋轉 72°，viewBox 900×600 = 3:2
  同維基百科 Flag_of_Hong_Kong.svg 嘅紫荊花幾何一致（同為 5 瓣 72° 對稱、
  每瓣帶紅星、白色花蕊放射）。

尺寸依據（官方《政策通告 第 04/2024 號》）：
  https://www.scout.org.hk/uploads/tc/circulars/16350/policycircular_042024_c_v2.pdf
  · 7.5 厘米 × 5 厘米（政府批准尺寸）→ 比例 1.50，同區旗 3:2 完全吻合
  · 佩戴於童軍制服左胸袋上方
  · 章頂必須高於制服正面所有徽章／勳章
  · 制服正面其他徽章必須細於 7.5 × 5 厘米

布章邊界／cm 尺寸由規則檔（size.wCm / size.hCm）控制，所以圖案只需
保持 3:2 比例，唔需要燒死 cm 數落圖。

用法：
  /tmp/venv/bin/pip install resvg-py pillow
  python3 scripts/draw_hksar_flag_v1.0.py
"""
import os
from PIL import Image
import resvg_py

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG = os.path.join(ROOT, 'docs', 'ref', 'svg', 'hksar_region_flag.svg')
OUT = os.path.join(ROOT, 'public', 'badges', 'hksar_region_flag.webp')

W, H = 600, 400  # 3:2，即 7.5 cm × 5 cm


def main():
    if not os.path.exists(SVG):
        raise SystemExit(f'搵唔到 SVG 來源：{SVG}')
    png = resvg_py.svg_to_bytes(svg_path=SVG, width=W, height=H)
    tmp = OUT + '.tmp.png'
    with open(tmp, 'wb') as f:
        f.write(bytes(png))
    Image.open(tmp).convert('RGBA').save(OUT, format='WEBP', lossless=True, quality=100, method=6)
    os.remove(tmp)
    px = os.path.getsize(OUT)
    print(f'寫出 {OUT}')
    print(f'  {W}×{H} px（比例 {W / H:.2f}，7.5/5 = {7.5 / 5:.2f}）')
    print(f'  {px} bytes（{px / 1024:.1f} KB，無損 WebP）')


if __name__ == '__main__':
    main()
