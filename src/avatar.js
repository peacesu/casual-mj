/* 銀家 Avatar 造型系統（方案 C：選部件 → 對應最接近的預設造型）
 * 照片分析全部在手機上完成，照片不上傳、不儲存。 */
(function () {
  'use strict';
  const CATS = [
    { k: 'face', t: '臉型' }, { k: 'hair', t: '髮型' }, { k: 'color', t: '髮色' },
    { k: 'head', t: '頭飾' }, { k: 'deco', t: '臉部裝飾' }, { k: 'top', t: '上衣' },
    { k: 'bottom', t: '下著' }, { k: 'shoes', t: '鞋子' }, { k: 'prop', t: '身體道具' },
  ];
  const N = {
    face: { m: ['方臉', '圓臉', '鵝蛋臉', '尖臉', '長臉'], f: ['方臉', '圓臉', '鵝蛋臉', '尖臉', '長臉'] },
    hair: { m: ['平頭', '七三側分短髮', '碎瀏海層次短髮', '中分蓬式短髮', '露額後梳短髮'], f: ['斜瀏海側落短髮', '齊瀏海短鮑伯', '中分及肩直髮', '側分自然波浪長髮', '側分低馬尾'] },
    head: { m: ['棒球帽', '漁夫帽', '報童帽', '針織毛帽', '巴拿馬草帽'], f: ['寬簷草帽', '貝雷帽', '運動空頂帽', '鐘形帽', '交叉髮帶'] },
    deco: { m: ['方框眼鏡', '飛行墨鏡', '短八字鬍', '灰黑短鬍', '應援彩繪'], f: ['圓框眼鏡', '貓眼墨鏡', '花瓣彩繪', '星星彩繪', '腮紅雀斑'] },
    top: { m: ['素色圓領T', '翻領Polo衫', '休閒襯衫', '運動外套', '針織毛衣'], f: ['船領上衣', '條紋上衣', '針織開衫', '圓點襯衫', '連帽上衣'] },
    bottom: { m: ['直筒牛仔褲', '卡其休閒褲', '運動束口褲', '工裝長褲', '休閒短褲'], f: ['九分牛仔褲', '九分寬褲', 'A字短裙', '百褶中長裙', '打褶短褲'] },
    shoes: { m: ['帆布鞋', '慢跑鞋', '樂福鞋', '短靴', '運動涼鞋'], f: ['小白鞋', '健走鞋', '芭蕾平底鞋', '瑪麗珍鞋', '繫帶涼鞋'] },
    prop: { m: ['登山背包', '斜背郵差包', '登山杖', '長柄雨傘', '掛頸望遠鏡'], f: ['迷你後背包', '帆布提袋', '圓形斜背包', '圓點折傘', '肩背水壺'] },
  };
  const COLORS = ['自然黑', '深咖啡', '栗子棕', '酒紅棕', '黑髮銀鬢', '黑灰混色', '銀灰', '珍珠白'];
  const HAIR_RGB = [[43, 37, 34], [74, 51, 40], [122, 74, 46], [110, 53, 48], [58, 53, 51], [111, 106, 104], [169, 163, 156], [226, 220, 214]];
  // 部件主色（由圖示取樣），用於照片比對上衣／帽子
  const TONE = {
    'top-m1': '#f4e2ca', 'top-m2': '#2d595e', 'top-m3': '#a5b8db', 'top-m4': '#565b79', 'top-m5': '#4b5d40',
    'top-f1': '#e7753f', 'top-f2': '#938f8f', 'top-f3': '#b696ba', 'top-f4': '#8da1a2', 'top-f5': '#e07765',
    'head-m1': '#3e5d62', 'head-m2': '#7c7549', 'head-m3': '#605956', 'head-m4': '#373d51', 'head-m5': '#e5bd8a',
    'head-f1': '#e1ad7e', 'head-f2': '#80343e', 'head-f3': '#dcc7c0', 'head-f4': '#697484', 'head-f5': '#a98b9c',
  };
  // 48 個預設公仔的部件組成（1～5 對應同性別的第幾款；0＝不戴／不要／不帶；color 為 1～8）
  const P = (face, hair, color, head, deco, top, bottom, shoes, prop) => ({ face, hair, color, head, deco, top, bottom, shoes, prop });
  const PRESETS = {
    '01m': P(1, 2, 5, 0, 1, 2, 2, 3, 2), '02m': P(2, 1, 7, 1, 0, 4, 3, 2, 0), '03m': P(5, 5, 8, 5, 4, 3, 5, 5, 4), '04m': P(3, 4, 6, 3, 3, 5, 1, 1, 5),
    '05m': P(4, 3, 1, 2, 2, 1, 4, 4, 1), '06m': P(1, 5, 7, 0, 4, 5, 2, 3, 0), '07m': P(2, 2, 2, 4, 1, 4, 1, 2, 2), '08m': P(5, 1, 6, 2, 0, 2, 4, 4, 3),
    '09m': P(3, 4, 3, 1, 5, 1, 3, 1, 1), '10m': P(4, 3, 5, 0, 2, 3, 1, 5, 4), '11m': P(1, 2, 4, 3, 3, 3, 2, 3, 3), '12m': P(2, 1, 8, 0, 1, 4, 5, 2, 5),
    '01f': P(2, 2, 8, 0, 1, 3, 4, 4, 2), '02f': P(3, 3, 6, 2, 0, 2, 2, 3, 3), '03f': P(5, 5, 7, 3, 4, 5, 5, 2, 5), '04f': P(1, 1, 5, 1, 2, 1, 3, 5, 4),
    '05f': P(4, 4, 2, 5, 5, 4, 1, 1, 1), '06f': P(2, 3, 7, 0, 0, 1, 2, 1, 0), '07f': P(3, 2, 4, 4, 1, 4, 4, 4, 3), '08f': P(5, 1, 8, 3, 2, 5, 1, 2, 1),
    '09f': P(1, 5, 3, 5, 3, 2, 5, 5, 5), '10f': P(4, 4, 6, 0, 5, 3, 3, 3, 2), '11f': P(2, 3, 1, 1, 3, 1, 4, 5, 4), '12f': P(3, 1, 5, 2, 4, 3, 2, 1, 0),
    // 第二批
    '13m': P(2, 5, 6, 0, 0, 1, 2, 1, 2), '14m': P(5, 1, 8, 0, 4, 4, 3, 2, 0), '15m': P(1, 4, 5, 5, 1, 5, 2, 3, 0), '16m': P(4, 2, 7, 2, 2, 2, 5, 5, 1),
    '17m': P(3, 5, 7, 3, 1, 3, 1, 3, 0), '18m': P(2, 3, 2, 1, 2, 1, 5, 2, 1), '19m': P(1, 1, 6, 0, 3, 2, 2, 3, 2), '20m': P(5, 2, 8, 4, 0, 5, 1, 4, 4),
    '21m': P(3, 1, 5, 2, 4, 1, 4, 4, 0), '22m': P(4, 4, 1, 3, 0, 4, 4, 1, 5), '23m': P(2, 5, 3, 0, 1, 3, 2, 5, 0), '24m': P(1, 3, 7, 1, 5, 4, 3, 2, 3),
    '13f': P(2, 1, 6, 0, 0, 2, 2, 2, 2), '14f': P(3, 2, 7, 0, 1, 1, 4, 3, 0), '15f': P(5, 3, 8, 3, 0, 5, 2, 2, 5), '16f': P(1, 4, 5, 5, 1, 3, 1, 1, 2),
    '17f': P(4, 5, 2, 1, 2, 2, 5, 5, 1), '18f': P(3, 3, 4, 0, 5, 4, 3, 4, 3), '19f': P(2, 2, 6, 4, 0, 3, 4, 4, 4), '20f': P(5, 1, 3, 5, 4, 5, 5, 1, 0),
    '21f': P(1, 3, 7, 2, 1, 1, 2, 3, 3), '22f': P(4, 4, 1, 1, 3, 4, 1, 2, 1), '23f': P(2, 5, 5, 3, 0, 2, 1, 1, 5), '24f': P(3, 1, 8, 4, 5, 3, 3, 4, 0),
  };
  const THEMES = {
    '01m': '退休教師', '02m': '晨跑阿伯', '03m': '海邊散步', '04m': '賞鳥達人', '05m': '登山客', '06m': '書房爺爺',
    '07m': '冬日出門', '08m': '健行社長', '09m': '球場應援', '10m': '時髦大叔', '11m': '老派紳士', '12m': '公園健走',
    '01f': '圖書館志工', '02f': '藝文散步', '03f': '健走隊長', '04f': '南國度假', '05f': '市集逛街', '06f': '社區媽媽',
    '07f': '下午茶', '08f': '公園晨操', '09f': '花園派對', '10f': '文青奶奶', '11f': '賞花去', '12f': '冬日暖陽',
    '13m': '早市採買', '14m': '太極晨練', '15m': '茶行老闆', '16m': '釣魚阿公', '17m': '棋社高手', '18m': '單車騎士',
    '19m': '社區里長', '20m': '寒流散步', '21m': '園藝爺爺', '22m': '攝影同好', '23m': '廟口阿伯', '24m': '健走隊員',
    '13f': '早市採買', '14f': '合唱團', '15f': '太極晨練', '16f': '手作教室', '17f': '旅行團', '18f': '喝喜酒',
    '19f': '雨天散步', '20f': '社區舞蹈', '21f': '書法班', '22f': '郊遊野餐', '23f': '孫子接送', '24f': '冬至湯圓',
  };
  const W = { face: 4, head: 4, deco: 4, hair: 3, color: 2, top: 2, bottom: 1, shoes: 1, prop: 1 };

  const lookOf = id => { const p = PRESETS[id] || PRESETS['01m']; return Object.assign({ g: id.slice(-1) === 'f' ? 'f' : 'm' }, p); };
  function match(look, last) {
    let best = null, bs = -1;
    for (const id in PRESETS) {
      if (id.slice(-1) !== look.g) continue;
      const p = PRESETS[id]; let s = 0;
      for (const k in W) if (p[k] === look[k]) s += W[k];
      if (last && p[last] === look[last]) s += 0.5;
      if (s > bs) { bs = s; best = id; }
    }
    return { id: best, score: Math.floor(bs), max: Object.values(W).reduce((a, b) => a + b, 0) };
  }
  // ---------- v29 對應到最接近的預設公仔（剛改的那一項一定要符合） ----------
  function layout(look, last) {
    const MAX = Object.values(W).reduce((a, b) => a + b, 0);
    if (!last && look.hp && PRESETS[look.hp] && look.hp.slice(-1) === look.g) {
      const p = PRESETS[look.hp]; let s = 0; for (const k in W) if ((p[k] || 0) === (look[k] || 0)) s += W[k];
      return { head: look.hp, score: s, max: MAX };
    }
    let best = null, bs = -1;
    for (const id in PRESETS) {
      if (id.slice(-1) !== look.g) continue;
      const p = PRESETS[id]; let s = 0;
      for (const k in W) if ((p[k] || 0) === (look[k] || 0)) s += W[k];
      if (last && (p[last] || 0) === (look[last] || 0)) s += 100;
      if (s > bs) { bs = s; best = id; }
    }
    return { head: best, score: bs % 100, max: Object.values(W).reduce((a, b) => a + b, 0) };
  }
  // 依相似度排序同性別的所有公仔
  function rank(look) {
    const out = [];
    for (const id in PRESETS) {
      if (id.slice(-1) !== look.g) continue;
      const p = PRESETS[id]; let s = 0;
      for (const k in W) if ((p[k] || 0) === (look[k] || 0)) s += W[k];
      out.push({ id, score: s });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  const shown = (look, lay) => Object.assign({}, PRESETS[lay.head]);
  const compose = lay => Promise.resolve(`assets/fig${lay.head}.webp`);
  const icon = (k, g, n) => k === 'color' ? `assets/parts/color-${String(n).padStart(2, '0')}.webp` : `assets/parts/${k}-${g}${n}.webp`;
  const name = (k, g, n) => k === 'color' ? COLORS[n - 1] : N[k][g][n - 1];
  const count = k => k === 'color' ? 8 : 5;
  const summary = look => CATS.map(c => name(c.k, look.g, look[c.k])).join('・');

  // ---------- 照片分析（裝置端） ----------
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const nearest = (rgb, list) => { let bi = 0, bd = 1e9; list.forEach((c, i) => { const d = dist(rgb, c); if (d < bd) { bd = d; bi = i; } }); return { i: bi, d: bd }; };
  const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const sat = c => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };

  let lmPromise = null;
  function loadLandmarker() {
    if (lmPromise) return lmPromise;
    const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
    lmPromise = Promise.race([
      (async () => {
        const v = await import(base + '/vision_bundle.mjs');
        const fs = await v.FilesetResolver.forVisionTasks(base + '/wasm');
        return v.FaceLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' },
          runningMode: 'IMAGE', numFaces: 1,
        });
      })(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000)),
    ]).catch(e => { console.warn('FaceLandmarker 無法載入，改用簡易分析', e); lmPromise = null; return null; });
    return lmPromise;
  }

  function fileToCanvas(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 720 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('讀不到這張照片')); };
      img.src = url;
    });
  }
  function sampler(c) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
    const px = (x, y) => { x = Math.max(0, Math.min(W - 1, x | 0)); y = Math.max(0, Math.min(H - 1, y | 0)); const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    // 區域中位數色
    const region = (x0, y0, x1, y1) => {
      const r = [], g = [], b = [], st = Math.max(1, Math.round((x1 - x0) / 14));
      for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const p = px(x, y); r.push(p[0]); g.push(p[1]); b.push(p[2]); }
      const med = a => a.sort((m, n) => m - n)[a.length >> 1] || 0;
      return [med(r), med(g), med(b)];
    };
    return { W, H, px, region };
  }
  // 沒有 AI 模型時：以膚色區塊估計臉框
  function skinBox(S) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
    const cx = S.W / 2, cy = S.H * 0.42;
    for (let y = 0; y < S.H; y += 3) for (let x = 0; x < S.W; x += 3) {
      const [r, g, b] = S.px(x, y);
      const cr = 0.5 * r - 0.4187 * g - 0.0813 * b + 128, cb = -0.1687 * r - 0.3313 * g + 0.5 * b + 128;
      if (cr > 135 && cr < 175 && cb > 85 && cb < 130 && Math.abs(x - cx) < S.W * 0.38 && Math.abs(y - cy) < S.H * 0.38) {
        n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (n < 80) return { x0: S.W * 0.3, x1: S.W * 0.7, y0: S.H * 0.2, y1: S.H * 0.62, rough: true };
    return { x0, x1, y0, y1: Math.min(y1, y0 + (x1 - x0) * 1.38) };
  }

  async function analyze(file, g) {
    const c = await fileToCanvas(file); const S = sampler(c);
    const lm = await loadLandmarker();
    let L, J, box, eyes = null, mouthY = null, how = 'simple';
    if (lm) {
      const r = lm.detect(c);
      const f = r && r.faceLandmarks && r.faceLandmarks[0];
      if (f) {
        how = 'ai';
        const P = i => [f[i].x * S.W, f[i].y * S.H];
        const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        const top = P(10), chin = P(152), lc = P(234), rc = P(454), lj = P(172), rj = P(397);
        const w = d2(lc, rc), h = d2(top, chin) * 1.12;  // 10 號點在髮際線下方，略放大
        L = h / w; J = d2(lj, rj) / w;
        box = { x0: lc[0], x1: rc[0], y0: top[1] - h * 0.08, y1: chin[1] };
        eyes = [P(159), P(386)]; mouthY = P(14)[1];
      } else throw new Error('照片裡找不到臉，請換一張正面、光線充足的照片');
    } else {
      box = skinBox(S); L = (box.y1 - box.y0) / (box.x1 - box.x0) * 1.05; J = 0.8;
    }
    const fw = box.x1 - box.x0, fh = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2;
    // 臉型
    let face;
    if (L > 1.5) face = 5; else if (J < 0.7) face = 4; else if (L < 1.22) face = J > 0.86 ? 1 : 2; else face = J > 0.9 ? 1 : 3;
    // 膚色、髮色（額頭上方）
    const skin = S.region(cx - fw * 0.15, box.y0 + fh * 0.45, cx + fw * 0.15, box.y0 + fh * 0.6);
    const hairC = S.region(cx - fw * 0.25, box.y0 - fh * 0.12, cx + fw * 0.25, box.y0 + fh * 0.02);
    const sideC = S.region(box.x0 - fw * 0.08, box.y0 + fh * 0.15, box.x0 + fw * 0.02, box.y0 + fh * 0.35);
    const hatC = S.region(cx - fw * 0.3, box.y0 - fh * 0.32, cx + fw * 0.3, box.y0 - fh * 0.18);
    const bald = dist(hairC, skin) < 40;
    let color = nearest(hairC, HAIR_RGB).i + 1;
    if (color === 1 && lum(sideC) - lum(hairC) > 45) color = 5;   // 黑髮、兩鬢偏白
    // 頭飾：頭頂顏色飽和、且跟頭髮與背景差很多 → 帽子
    const bg = S.region(2, 2, S.W * 0.12, S.H * 0.12);
    let head = 0;
    if (dist(hatC, hairC) > 60 && dist(hatC, bg) > 50 && (sat(hatC) > 0.25 || lum(hatC) > 170)) {
      const ks = [1, 2, 3, 4, 5].map(n => hex(TONE[`head-${g}${n}`])); head = nearest(hatC, ks).i + 1;
    }
    // 髮型：臉頰兩側下方還有頭髮 → 長髮；額頭有頭髮 → 瀏海
    const lowSide = S.region(box.x0 - fw * 0.12, box.y0 + fh * 0.7, box.x0 - fw * 0.02, box.y0 + fh * 0.95);
    const long = dist(lowSide, hairC) < 45 && dist(lowSide, skin) > 45;
    const brow = S.region(cx - fw * 0.2, box.y0 + fh * 0.08, cx + fw * 0.2, box.y0 + fh * 0.16);
    const bangs = dist(brow, hairC) < 40;
    let hair;
    if (g === 'm') hair = bald ? 1 : bangs ? 3 : lum(hairC) > 120 ? 5 : 2;
    else hair = long ? (bangs ? 3 : 4) : bangs ? 2 : 1;
    // 臉部裝飾
    let deco = 0;
    if (eyes) {
      const er = fw * 0.07, eyeC = S.region(eyes[0][0] - er, eyes[0][1] - er, eyes[1][0] + er, eyes[1][1] + er);
      if (lum(eyeC) < lum(skin) * 0.45) deco = 2;          // 墨鏡
      else if (g === 'm' && mouthY) {
        const beard = S.region(cx - fw * 0.15, mouthY + fh * 0.05, cx + fw * 0.15, box.y1 - fh * 0.03);
        if (lum(beard) < lum(skin) * 0.7) deco = 4;          // 鬍子
      }
    }
    // 上衣：下巴下方
    const shirt = S.region(cx - fw * 0.45, box.y1 + fh * 0.35, cx + fw * 0.45, box.y1 + fh * 0.7);
    let top = 0;
    if (box.y1 + fh * 0.4 < S.H) top = nearest(shirt, [1, 2, 3, 4, 5].map(n => hex(TONE[`top-${g}${n}`]))).i + 1;
    return { face, hair, color, head, deco, top, how, rough: !!box.rough };
  }

  window.YJAvatar = { rank, layout, shown, compose, THEMES, CATS, PRESETS, COLORS, lookOf, match, icon, name, count, summary, analyze, preload: loadLandmarker };
})();
