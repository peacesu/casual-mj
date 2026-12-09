import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
im = cv2.imread('src.jpg')
F = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
def inpaint(box, dark):
    x0,y0,x1,y1 = box; roi = im[y0:y1,x0:x1]
    g = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).astype(int)
    m = (g < 90) if dark else (g > 185)
    m = cv2.dilate(m.astype(np.uint8)*255, np.ones((7,7),np.uint8))
    full = np.zeros(im.shape[:2], np.uint8); full[y0:y1,x0:x1] = m
    return cv2.inpaint(im, full, 9, cv2.INPAINT_TELEA)
# 麻將茶樓 → 麻將茶館：文字區
im = inpaint((362,448,668,548), dark=False)
# 消消樂坊 → 消消花市
im = inpaint((2112,448,2420,535), dark=True)
cv2.imwrite('clean.png', im)
pil = Image.open('clean.png').convert('RGBA')
L = Image.new('RGBA', pil.size, (0,0,0,0)); d = ImageDraw.Draw(L)
f1 = ImageFont.truetype(F, 70, index=3)
d.text((514,494), '麻將茶館', font=f1, fill=(248,240,210,255), anchor='mm', stroke_width=3, stroke_fill=(20,60,25,255))
f2 = ImageFont.truetype(F, 68, index=3)
d.text((2266,490), '消消花市', font=f2, fill=(55,28,12,255), anchor='mm')
sh = L.copy().filter(ImageFilter.GaussianBlur(2))
pil.alpha_composite(L)
pil.convert('RGB').save('town_base.png')
pil.crop((160,390,680,590)).save('n_mj.png'); pil.crop((1960,420,2460,580)).save('n_m3.png')
