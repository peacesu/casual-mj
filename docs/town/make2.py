"""以 plaza.webp 為底，合成三款聖誕節慶背景（程式繪製疊加，不改動原圖建築）。"""
import numpy as np, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

SRC = '/home/claude/town2/town_base.png'
OUT = '/home/claude/town2/'
base = Image.open(SRC).convert('RGBA')
W, H = base.size
S = 2  # 超取樣倍率，畫完縮小讓邊緣平滑

def pick(rng, lst):
    return lst[int(rng.integers(len(lst)))]

def layer():
    return Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
def down(im):
    return im.resize((W, H), Image.LANCZOS)
def P(pts):
    return [(x * S, y * S) for x, y in pts]

EAVES = [[(0, 396), (120, 356), (280, 320), (430, 300), (600, 390), (800, 516)], [(170, 398), (670, 398)], [(756, 550), (860, 496), (950, 430), (980, 412), (1010, 430), (1100, 496), (1276, 564)], [(876, 494), (1192, 494)], [(1390, 580), (1500, 492), (1620, 412), (1760, 464), (1924, 544)], [(1460, 518), (1772, 518)], [(1404, 624), (1810, 624)], [(2450, 472), (2576, 532)], [(1970, 428), (2444, 428)], [(1890, 600), (2200, 580), (2500, 572)], [(136, 890), (200, 842), (560, 842), (600, 890)], [(2100, 822), (2364, 822)], [(2030, 902), (2470, 902)]]
LIGHT_LINES = []
def poly_points(line, step):
    pts = []
    for (x1, y1), (x2, y2) in zip(line, line[1:]):
        n = max(1, int(math.hypot(x2 - x1, y2 - y1) / step))
        for i in range(n):
            t = i / n; pts.append((x1 + (x2 - x1) * t, y1 + (y2 - y1) * t))
    pts.append(line[-1]); return pts

def snow_caps(im, rng):
    L = layer(); d = ImageDraw.Draw(L)
    for line in EAVES:
        pts = poly_points(line, 6)
        top = [(x, y - 6 - rng.uniform(0, 4)) for x, y in pts]
        bot = [(x, y + 10 + 8 * abs(math.sin(x / 31)) + rng.uniform(0, 4)) for x, y in reversed(pts)]
        d.polygon(P(top + bot), fill=(250, 252, 255, 245))
        for x, y in pts[::5]:  # 垂下的小雪團
            if rng.random() < 0.35:
                r = rng.uniform(6, 11); d.ellipse(P([(x - r, y + 6), (x + r, y + 6 + 2 * r)]), fill=(250, 252, 255, 240))
    L = down(L)
    sh = Image.new('RGBA', L.size, (120, 140, 170, 0)); sh.putalpha(L.getchannel('A').point(lambda a: a * 0.35))
    im.alpha_composite(sh, (0, 3)); im.alpha_composite(L)

def snow_ground(im, rng, amount=0.55):
    L = layer(); d = ImageDraw.Draw(L)
    for _ in range(260):
        x = rng.uniform(380, 1800); y = rng.uniform(600, 778)
        rx = rng.uniform(30, 110); ry = rx * rng.uniform(0.18, 0.3)
        d.ellipse(P([(x - rx, y - ry), (x + rx, y + ry)]), fill=(255, 255, 255, int(255 * amount * rng.uniform(.5, 1))))
    L = down(L).filter(ImageFilter.GaussianBlur(6)); im.alpha_composite(L)

def snowfall(im, rng, n=900, alpha=230):
    L = layer(); d = ImageDraw.Draw(L)
    for _ in range(n):
        x, y = rng.uniform(0, W), rng.uniform(0, H); r = rng.choice([1.2, 1.6, 2.2, 3, 4]) * rng.uniform(.8, 1.2)
        a = int(alpha * rng.uniform(.5, 1))
        d.ellipse(P([(x - r, y - r), (x + r, y + r)]), fill=(255, 255, 255, a))
    L = down(L); soft = L.filter(ImageFilter.GaussianBlur(1.2))
    im.alpha_composite(soft); im.alpha_composite(L)

def string_lights(im, rng, glow=1.0, colors=None):
    colors = colors or [(255, 70, 70), (255, 210, 60), (70, 200, 110), (80, 160, 255), (255, 140, 220)]
    G = layer(); B = layer(); gd = ImageDraw.Draw(G); bd = ImageDraw.Draw(B)
    for line in LIGHT_LINES:
        pts = poly_points(line, 4)
        # 電線（微微下垂）
        wire = [(x, y + 3 * math.sin(i / len(pts) * math.pi * 6) ** 2) for i, (x, y) in enumerate(pts)]
        bd.line(P(wire), fill=(40, 50, 40, 200), width=2 * S)
        for i, (x, y) in enumerate(wire[::6]):
            c = colors[i % len(colors)]
            gd.ellipse(P([(x - 12, y - 8), (x + 12, y + 16)]), fill=c + (int(120 * glow),))
            bd.ellipse(P([(x - 3.2, y + 1), (x + 3.2, y + 9)]), fill=c + (255,))
            bd.ellipse(P([(x - 1.2, y + 2), (x + 0.8, y + 4.5)]), fill=(255, 255, 255, 200))
    G = down(G).filter(ImageFilter.GaussianBlur(7)); im.alpha_composite(G); im.alpha_composite(down(B))

def wreath(d, cx, cy, r, rng):
    for k in range(60):
        a = k / 60 * 2 * math.pi; rr = r * rng.uniform(.85, 1.05)
        x, y = cx + rr * math.cos(a), cy + rr * math.sin(a); s = r * .38
        col = pick(rng, [(34, 110, 60), (24, 90, 48), (46, 130, 70)])
        d.ellipse(P([(x - s, y - s * .6), (x + s, y + s * .6)]), fill=col + (255,))
    for k in range(9):
        a = rng.uniform(0, 2 * math.pi); x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        d.ellipse(P([(x - r * .12, y - r * .12), (x + r * .12, y + r * .12)]), fill=(220, 30, 40, 255))
    bw = r * .55; by = cy + r * .9
    d.polygon(P([(cx, by), (cx - bw, by - bw * .55), (cx - bw, by + bw * .55)]), fill=(210, 25, 40, 255))
    d.polygon(P([(cx, by), (cx + bw, by - bw * .55), (cx + bw, by + bw * .55)]), fill=(210, 25, 40, 255))
    d.ellipse(P([(cx - r * .16, by - r * .16), (cx + r * .16, by + r * .16)]), fill=(170, 15, 30, 255))

def tree(im, rng, cx=1075, base_y=705, h=360, lit=False, deco='classic'):
    L = layer(); d = ImageDraw.Draw(L)
    # 樹幹與陰影
    d.ellipse(P([(cx - 120, base_y - 14), (cx + 120, base_y + 18)]), fill=(40, 30, 30, 90))
    d.rectangle(P([(cx - 16, base_y - 40), (cx + 16, base_y)]), fill=(110, 70, 40, 255))
    tiers = 5; top = base_y - h
    for i in range(tiers):
        t0 = i / tiers; t1 = (i + 1.25) / tiers
        y0 = top + h * 0.9 * t0; y1 = top + h * 0.9 * min(1, t1)
        w1 = 30 + (h * 0.42) * min(1, t1)
        col = [(30, 120, 66), (26, 108, 58), (36, 132, 72)][i % 3]
        pts = [(cx, y0 - 8)]
        n = 9
        for k in range(n + 1):  # 下緣做成鋸齒波浪
            x = cx - w1 + 2 * w1 * k / n; y = y1 + (10 if k % 2 else 0)
            pts.append((x, y))
        d.polygon(P(pts), fill=col + (255,))
        d.polygon(P([(cx, y0 - 8), (cx + w1, y1), (cx + w1 * .2, y1)]), fill=(18, 84, 44, 110))  # 右側陰影
    # 金色彩帶
    for k in range(4):
        y_a = top + h * (0.2 + 0.18 * k); y_b = y_a + 40
        wa = 30 + h * 0.42 * (0.2 + 0.18 * k); wb = wa + 40
        d.line(P([(cx - wa * .9, y_a), (cx, y_a + 22), (cx + wb * .9, y_b)]), fill=(240, 200, 80, 230), width=4 * S)
    # 吊飾 / 燈泡
    G = layer(); gd = ImageDraw.Draw(G)
    for _ in range(46 if deco == 'classic' else 60):
        yy = rng.uniform(top + 40, base_y - 60); frac = (yy - top) / h
        ww = (30 + h * 0.42 * frac) * 0.85; xx = cx + rng.uniform(-ww, ww)
        c = pick(rng, [(220, 30, 45), (250, 200, 60), (70, 140, 230), (240, 240, 250), (230, 90, 170)])
        r = rng.uniform(5, 8)
        if lit: gd.ellipse(P([(xx - 18, yy - 18), (xx + 18, yy + 18)]), fill=c + (130,))
        d.ellipse(P([(xx - r, yy - r), (xx + r, yy + r)]), fill=c + (255,))
        d.ellipse(P([(xx - r * .45, yy - r * .6), (xx - r * .05, yy - r * .2)]), fill=(255, 255, 255, 190))
    # 星星
    sy = top - 18; R1, R2 = 30, 13
    star = [(cx + (R1 if k % 2 == 0 else R2) * math.sin(k * math.pi / 5), sy - (R1 if k % 2 == 0 else R2) * math.cos(k * math.pi / 5)) for k in range(10)]
    gd.ellipse(P([(cx - 60, sy - 60), (cx + 60, sy + 60)]), fill=(255, 220, 90, 150 if lit else 70))
    d.polygon(P(star), fill=(255, 205, 50, 255), outline=(200, 140, 20, 255))
    # 禮物
    gifts = [(-95, 46, 40, (210, 30, 45), (250, 210, 70)), (-40, 34, 30, (40, 120, 200), (255, 255, 255)),
             (55, 50, 44, (40, 140, 80), (220, 30, 45)), (110, 30, 30, (240, 190, 50), (200, 30, 40)), (5, 26, 26, (230, 90, 160), (255, 255, 255))]
    for dx, gw, gh, c1, c2 in gifts:
        x0, y0 = cx + dx - gw / 2, base_y - gh + 10
        d.rectangle(P([(x0, y0), (x0 + gw, y0 + gh)]), fill=c1 + (255,))
        d.rectangle(P([(x0, y0), (x0 + gw, y0 + gh)]), outline=(0, 0, 0, 60), width=S)
        d.rectangle(P([(x0 + gw / 2 - 4, y0), (x0 + gw / 2 + 4, y0 + gh)]), fill=c2 + (255,))
        d.rectangle(P([(x0, y0 + gh * .4 - 3), (x0 + gw, y0 + gh * .4 + 3)]), fill=c2 + (255,))
        d.ellipse(P([(x0 + gw / 2 - 12, y0 - 9), (x0 + gw / 2, y0 + 2)]), outline=c2 + (255,), width=3 * S)
        d.ellipse(P([(x0 + gw / 2, y0 - 9), (x0 + gw / 2 + 12, y0 + 2)]), outline=c2 + (255,), width=3 * S)
    G = down(G).filter(ImageFilter.GaussianBlur(9)); L = down(L)
    sh = Image.new('RGBA', L.size, (0, 0, 0, 0)); sh.putalpha(L.getchannel('A').point(lambda a: a * .25)); sh = sh.filter(ImageFilter.GaussianBlur(5))
    im.alpha_composite(sh, (6, 4)); im.alpha_composite(G); im.alpha_composite(L)

def wreaths_and_bows(im, rng):
    L = layer(); d = ImageDraw.Draw(L)
    wreath(d, 772, 470, 34, rng)          # 麻將茶館大門
    wreath(d, 1565, 448, 28, rng)         # 花市窗戶
    # 招牌角落的紅色蝴蝶結
    for (x, y) in [(275, 118), (858, 118), (1240, 222), (1715, 222)]:
        bw = 22
        d.polygon(P([(x, y), (x - bw, y - 13), (x - bw, y + 13)]), fill=(210, 25, 40, 255))
        d.polygon(P([(x, y), (x + bw, y - 13), (x + bw, y + 13)]), fill=(210, 25, 40, 255))
        d.polygon(P([(x - 3, y), (x - 12, y + 30), (x - 4, y + 26)]), fill=(185, 20, 35, 255))
        d.polygon(P([(x + 3, y), (x + 12, y + 30), (x + 4, y + 26)]), fill=(185, 20, 35, 255))
        d.ellipse(P([(x - 6, y - 6), (x + 6, y + 6)]), fill=(160, 10, 25, 255))
    im.alpha_composite(down(L))

def garland(im, rng, line, sag=18):
    L = layer(); d = ImageDraw.Draw(L)
    (x1, y1), (x2, y2) = line[0], line[-1]
    pts = []
    n = 60
    for i in range(n + 1):
        t = i / n; x = x1 + (x2 - x1) * t; y = y1 + (y2 - y1) * t + sag * math.sin(t * math.pi)
        pts.append((x, y))
    for x, y in pts:
        for _ in range(4):
            r = rng.uniform(6, 10); ox, oy = rng.uniform(-6, 6), rng.uniform(-4, 4)
            d.ellipse(P([(x + ox - r, y + oy - r * .7), (x + ox + r, y + oy + r * .7)]), fill=pick(rng, [(30, 115, 60), (22, 95, 50), (44, 135, 72)]) + (255,))
    for x, y in pts[::6]:
        d.ellipse(P([(x - 5, y - 5), (x + 5, y + 5)]), fill=pick(rng, [(220, 30, 45), (250, 200, 60)]) + (255,))
    im.alpha_composite(down(L))

def bunting(im, rng, x1, y1, x2, y2, sag=40):
    L = layer(); d = ImageDraw.Draw(L)
    cols = [(210, 35, 45), (40, 130, 70), (250, 205, 70), (245, 245, 245)]
    n = 36; prev = None
    for i in range(n + 1):
        t = i / n; x = x1 + (x2 - x1) * t; y = y1 + (y2 - y1) * t + sag * math.sin(t * math.pi)
        if prev: d.line(P([prev, (x, y)]), fill=(120, 90, 60, 255), width=2 * S)
        if prev and i % 1 == 0:
            mx, my = (prev[0] + x) / 2, (prev[1] + y) / 2
            d.polygon(P([prev, (x, y), (mx, my + 34)]), fill=cols[i % 4] + (255,))
        prev = (x, y)
    sh = down(L); s2 = Image.new('RGBA', sh.size, (0, 0, 0, 0)); s2.putalpha(sh.getchannel('A').point(lambda a: a * .3))
    im.alpha_composite(s2.filter(ImageFilter.GaussianBlur(3)), (3, 4)); im.alpha_composite(sh)

def grade(im, mul, add=(0, 0, 0), sat=1.0):
    a = np.asarray(im).astype(float)
    a[..., :3] = a[..., :3] * np.array(mul) + np.array(add)
    out = Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')
    if sat != 1: out = ImageEnhance.Color(out.convert('RGB')).enhance(sat).convert('RGBA')
    return out

def night(im0, rng):
    a = np.asarray(im0.convert('RGB')).astype(float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1)
    sky = (b > r + 0.08) & (b > 0.55) & (np.arange(H)[:, None] < 330)
    warm = np.clip(((r - b) - 0.18) * 3, 0, 1) * np.clip((mx - 0.55) * 3, 0, 1)   # 燈籠、窗戶、暖色亮處
    dark = a * np.array([0.30, 0.34, 0.55]) + np.array([0.01, 0.015, 0.05])
    glow = a * np.array([1.05, 0.88, 0.62])
    out = dark * (1 - warm[..., None]) + glow * warm[..., None]
    # 夜空：深藍漸層＋星星
    yy = np.arange(H)[:, None] / 330
    skycol = np.stack([0.04 + 0.06 * yy, 0.06 + 0.10 * yy, 0.18 + 0.20 * yy], -1) * np.ones((H, W, 1))
    sk = sky[..., None].astype(float)
    sk = np.asarray(Image.fromarray((sk[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
    out = out * (1 - sk) + skycol * sk
    # 招牌在夜裡是亮的：把四塊招牌恢復成接近原本的亮度
    m = Image.new('L', (W, H), 0); md = ImageDraw.Draw(m)
    for box in [(262, 108, 880, 292), (1225, 205, 1738, 330), (205, 398, 432, 472), (1468, 486, 1652, 538)]:
        md.rounded_rectangle(box, 26, fill=235)
    m = np.asarray(m.filter(ImageFilter.GaussianBlur(6))).astype(float)[..., None] / 255
    out = out * (1 - m) + (a * 0.92) * m
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype('uint8')).convert('RGBA')
    # 星星與月亮
    L = layer(); d = ImageDraw.Draw(L)
    ys, xs = np.where(sky[::4, ::4]); idx = rng.choice(len(xs), size=min(160, len(xs)), replace=False)
    for i in idx:
        x, y = xs[i] * 4, ys[i] * 4; r = rng.choice([1, 1.3, 1.8, 2.4])
        d.ellipse(P([(x - r, y - r), (x + r, y + r)]), fill=(255, 250, 220, int(255 * rng.uniform(.5, 1))))
    im.alpha_composite(down(L))
    # 暖光暈（燈籠、窗戶周圍）
    wm = Image.fromarray((warm * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(18))
    halo = Image.new('RGBA', (W, H), (255, 170, 80, 0)); halo.putalpha(wm.point(lambda v: int(v * .55)))
    im.alpha_composite(halo)
    return im

def vignette(im, strength=0.35, col=(255, 255, 255)):
    yy, xx = np.mgrid[0:H, 0:W]
    dd = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    m = np.clip((dd - 0.75) / 0.6, 0, 1) * strength
    v = Image.new('RGBA', (W, H), col + (0,)); v.putalpha(Image.fromarray((m * 255).astype('uint8')))
    im.alpha_composite(v)

def save(im, name):
    im.convert('RGB').save(OUT + name + '.webp', quality=88)
    im.convert('RGB').save(OUT + name + '.jpg', quality=88)
    print(name)


def snow_ground2(im, rng, amount=0.6):
    L = layer(); d = ImageDraw.Draw(L)
    for _ in range(520):
        x = rng.uniform(0, W); y = rng.uniform(H*0.62, H)
        rx = rng.uniform(50, 170); ry = rx * rng.uniform(0.15, 0.28)
        d.ellipse(P([(x - rx, y - ry), (x + rx, y + ry)]), fill=(255, 255, 255, int(255 * amount * rng.uniform(.4, 1))))
    L = down(L).filter(ImageFilter.GaussianBlur(9)); im.alpha_composite(L)
def bows(im):
    L = layer(); d = ImageDraw.Draw(L)
    for (x, y) in [(176,404),(664,404),(880,500),(1190,500),(1464,522),(1768,522),(1975,436),(2438,436)]:
        bw = 30
        d.polygon(P([(x, y), (x - bw, y - 18), (x - bw, y + 18)]), fill=(210, 25, 40, 255))
        d.polygon(P([(x, y), (x + bw, y - 18), (x + bw, y + 18)]), fill=(210, 25, 40, 255))
        d.polygon(P([(x - 4, y), (x - 16, y + 40), (x - 5, y + 35)]), fill=(185, 20, 35, 255))
        d.polygon(P([(x + 4, y), (x + 16, y + 40), (x + 5, y + 35)]), fill=(185, 20, 35, 255))
        d.ellipse(P([(x - 8, y - 8), (x + 8, y + 8)]), fill=(160, 10, 25, 255))
    im.alpha_composite(down(L))
rng = np.random.default_rng(1); random.seed(1)
im = grade(base.copy(), (0.93, 0.97, 1.06), (8, 10, 16), sat=0.9)
snow_ground2(im, rng, 0.6); snow_caps(im, rng); bows(im)
snowfall(im, rng, 2000); vignette(im, 0.45)
im.convert('RGB').save(OUT + 'snow_full.png')
