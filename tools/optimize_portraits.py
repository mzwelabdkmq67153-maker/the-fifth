"""把 assets/spirits 下的原图压成 512 见方的 WebP，供网页加载。
用法：python tools/optimize_portraits.py
"""
import os
import sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'spirits')
RAW = os.path.join(ROOT, 'raw')
SIZE = 512
QUALITY = 82

os.makedirs(RAW, exist_ok=True)

total_in = total_out = 0
for name in sorted(os.listdir(ROOT)):
    if not name.lower().endswith('.png'):
        continue
    src = os.path.join(ROOT, name)
    dst = os.path.join(ROOT, os.path.splitext(name)[0] + '.webp')
    im = Image.open(src).convert('RGB')
    im = im.resize((SIZE, SIZE), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=QUALITY, method=6)
    total_in += os.path.getsize(src)
    total_out += os.path.getsize(dst)
    print('%-18s %5d KB -> %4d KB' % (name, os.path.getsize(src) // 1024, os.path.getsize(dst) // 1024))

print('total %.1f MB -> %.2f MB' % (total_in / 1048576, total_out / 1048576))
