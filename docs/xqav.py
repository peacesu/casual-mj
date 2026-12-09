# 用法：python3 xqav.py 編號 圖檔 → 裁成頭肩圓形頭像 dist/assets/xq/mNN.webp
import sys
from PIL import Image
n, src = int(sys.argv[1]), sys.argv[2]
im = Image.open(src).convert('RGB'); W, H = im.size; s = min(W, H) / 1932
box = [int(v * s) for v in (370, 300, 1560, 1490)]
im.crop(box).resize((256, 256), Image.LANCZOS).save(f'dist/assets/xq/m{n:02d}.webp', quality=88)
print('ok', n)
