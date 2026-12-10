/* =====================================================================
 * 消消樂坊 — 銀家樂活小鎮的三消遊戲
 * 遊戲核心改寫自 OpenFarm Puzzle Game 的 WorldScene（MIT License,
 * Copyright (C) 2022 - Present OPENFORGE, LLC.），授權全文見 assets/vendor/OPENFARM-LICENSE.txt
 * 引擎：Phaser 3.55.2（MIT, Photon Storm Ltd.），只在進入花市時才載入。
 * 沿用 OpenFarm 的做法：tileGrid[x][y] 存方塊、getMatches 找三連、
 *   沒有消除就換回來、resetTile 往下掉、fillTile 補新方塊、checkSwapPossible 判斷還有沒有步。
 * 為長輩改的地方：7×7 大方塊、點一下再點旁邊就能交換（也可滑）、不計時改計步數、
 *   沒步了自動重新洗牌（不會 Game Over）、停 6 秒自動提示、失敗可免費加 5 步一次。
 * ===================================================================== */
(function () {
  'use strict';
  let C = 6, R = 8;   // 直拿 6 欄 × 8 列，橫拿 8 欄 × 6 列（方塊更大、少誤點）
  const PHASER_SRC = 'assets/vendor/phaser-3.55.2.min.js';
  // 六種花：顏色不同、形狀也不同（色弱也分得出來）
  const FLOWERS = [
    { id: 'rose', name: '紅心', color: '#d93a49' },
    { id: 'sun', name: '星星', color: '#f2b705' },
    { id: 'hyd', name: '水滴', color: '#3f7fd9' },
    { id: 'lav', name: '紫晶', color: '#8a55c9' },
    { id: 'peach', name: '綠三角', color: '#f07fa8' },
    { id: 'tulip', name: '橘圓', color: '#f07a1a' },
  ];
  const DAY_CAP = 150;          // 每天在樂坊最多賺的銀幣
  let phaserP = null, game = null, root = null, ctx = null, icons = null;

  function loadPhaser() {
    if (window.Phaser) return Promise.resolve();
    if (!phaserP) phaserP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = PHASER_SRC; s.onload = res; s.onerror = () => { phaserP = null; rej(new Error('載入失敗')); }; document.head.appendChild(s); });
    return phaserP;
  }

  // ---------- 花的圖（程式畫，不用圖檔） ----------
  function drawFlower(c, k, S) {
    const x = S / 2, y = S / 2, r = S * 0.40;
    const g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    const rr = S * 0.16, p = S * 0.04;
    g.fillStyle = '#fbf6ff'; g.strokeStyle = '#e2d6f0'; g.lineWidth = S * 0.03;
    g.beginPath(); g.moveTo(p + rr, p); g.arcTo(S - p, p, S - p, S - p, rr); g.arcTo(S - p, S - p, p, S - p, rr); g.arcTo(p, S - p, p, p, rr); g.arcTo(p, p, S - p, p, rr); g.closePath(); g.fill(); g.stroke();
    const G = GEMS[k];
    const path = () => {
      g.beginPath();
      switch (G.shape) {
        case 'heart': g.moveTo(x, y + r * 0.85); g.bezierCurveTo(x - r * 1.35, y - r * 0.05, x - r * 0.75, y - r * 1.05, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.75, y - r * 1.05, x + r * 1.35, y - r * 0.05, x, y + r * 0.85); break;
        case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r * 1.02; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.98 + r * 0.06); } g.closePath(); break;
        case 'drop': g.moveTo(x, y - r * 1.0); g.bezierCurveTo(x + r * 0.35, y - r * 0.45, x + r * 0.85, y + r * 0.05, x + r * 0.75, y + r * 0.42); g.arc(x, y + r * 0.3, r * 0.76, 0.16, Math.PI - 0.16); g.bezierCurveTo(x - r * 0.85, y + r * 0.05, x - r * 0.35, y - r * 0.45, x, y - r * 1.0); break;
        case 'square': { const q = r * 0.82, k2 = r * 0.25; g.moveTo(x - q + k2, y - q); g.arcTo(x + q, y - q, x + q, y + q, k2); g.arcTo(x + q, y + q, x - q, y + q, k2); g.arcTo(x - q, y + q, x - q, y - q, k2); g.arcTo(x - q, y - q, x + q, y - q, k2); g.closePath(); break; }
        case 'tri': g.moveTo(x, y - r * 0.95); g.lineTo(x + r * 0.98, y + r * 0.78); g.lineTo(x - r * 0.98, y + r * 0.78); g.closePath(); break;
        case 'round': g.arc(x, y, r * 0.9, 0, Math.PI * 2); break;
      }
    };
    // 寶石本體：漸層＋深色描邊＋左上亮光
    const gr = g.createLinearGradient(x - r, y - r, x + r, y + r); gr.addColorStop(0, G.hi); gr.addColorStop(0.55, G.color); gr.addColorStop(1, G.dark);
    g.save(); g.shadowColor = 'rgba(60,30,80,.35)'; g.shadowBlur = S * 0.06; g.shadowOffsetY = S * 0.03; path(); g.fillStyle = gr; g.fill(); g.restore();
    path(); g.lineWidth = S * 0.035; g.strokeStyle = G.dark; g.stroke();
    g.save(); path(); g.clip();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.38, r * 0.34, r * 0.18, -0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x - r * 1.2, y + r * 0.1); g.lineTo(x + r * 0.2, y - r * 1.2); g.lineTo(x + r * 0.5, y - r * 1.2); g.lineTo(x - r * 1.2, y + r * 0.45); g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(x - r * 0.42, y - r * 0.42, S * 0.022, 0, Math.PI * 2); g.fill();
  }
  const GEMS = [
    { shape: 'heart', color: '#e5303f', hi: '#ff8a93', dark: '#9c1424' },
    { shape: 'star', color: '#f7c21a', hi: '#fff09a', dark: '#b07a00' },
    { shape: 'drop', color: '#2f8ff0', hi: '#9fd3ff', dark: '#1456a8' },
    { shape: 'square', color: '#9b4fd8', hi: '#d9b3ff', dark: '#5e2593' },
    { shape: 'tri', color: '#2fbf5a', hi: '#a6f0b8', dark: '#147a33' },
    { shape: 'round', color: '#ff8a1e', hi: '#ffd19a', dark: '#b8560a' },
  ];
  function flowerIcons() {
    if (icons) return icons;
    icons = FLOWERS.map((f, k) => { const c = document.createElement('canvas'); c.width = c.height = 96; drawFlower(c, k, 96); return c.toDataURL(); });
    return icons;
  }

  // ---------- 關卡 ----------
  function level(lv) {
    const types = Math.min(6, 4 + Math.floor((lv - 1) / 3));
    const ng = lv === 1 ? 1 : lv < 6 ? 2 : 3;
    const pick = []; let s = lv * 7;
    while (pick.length < ng) { s = (s * 9301 + 49297) % 233280; const t = s % types; if (!pick.includes(t)) pick.push(t); }
    const each = Math.min(36, 10 + lv * 2);
    return { lv, types, goals: pick.map(t => ({ t, n: each })), moves: 18 + ng * 4 };
  }

  // ---------- 盤面（OpenFarm WorldScene 改寫） ----------
  function makeScene(TS, L, hooks) {
    return class FlowerScene extends Phaser.Scene {
      constructor() { super({ key: 'flower' }); }
      create() {
        this.tile = TS; this.canMove = false; this.sel = null; this.hintT = null; this.combo = 0;
        for (let k = 0; k < FLOWERS.length; k++) { const c = this.textures.createCanvas('f' + k, 128, 128); drawFlower(c.getSourceImage(), k, 128); c.refresh(); }
        const gp = this.make.graphics({ add: false }); gp.fillStyle(0xffffff); gp.fillCircle(8, 8, 8); gp.generateTexture('spark', 16, 16);
        this.selBox = this.add.rectangle(0, 0, this.tile - 4, this.tile - 4).setStrokeStyle(Math.max(4, this.tile * 0.07), 0xff8f00).setVisible(false).setDepth(5);
        this.particles = this.add.particles('spark');
        this.emitter = this.particles.createEmitter({ speed: { min: 80, max: 220 }, lifespan: 600, alpha: { start: 1, end: 0 }, scale: { start: 0.9, end: 0 }, quantity: 10, on: false });
        this.tileGrid = Array.from({ length: C }, () => Array(R).fill(null));
        this.input.on('pointerup', () => { this.dragFrom = null; });
        this.input.on('pointermove', p => this.onDrag(p));
        this.initTiles();
      }
      pos(i) { return i * this.tile + this.tile / 2; }
      rnd() { return Math.floor(Math.random() * L.types); }
      initTiles() {   // 開局不要一開始就有三連
        for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) {
          let t; do { t = this.rnd(); } while ((i >= 2 && this.typeAt(i - 1, j) === t && this.typeAt(i - 2, j) === t) || (j >= 2 && this.typeAt(i, j - 1) === t && this.typeAt(i, j - 2) === t));
          this.tileGrid[i][j] = this.addTile(i, j, t, -this.tile * (R - j + 1));
        }
        this.time.delayedCall(560, () => { if (!this.checkSwapPossible()) return this.reshuffle(); this.ready(); });
      }
      typeAt(i, j) { const t = this.tileGrid[i] && this.tileGrid[i][j]; return t ? t.tileType : -1; }
      addTile(x, y, type, fromY) {
        const t = this.add.image(this.pos(x), fromY, 'f' + type).setDisplaySize(this.tile - 4, this.tile - 4).setInteractive();
        t.tileType = type; t.gx = x; t.gy = y;
        this.tweens.add({ targets: t, y: this.pos(y), duration: 420, ease: 'Bounce.easeOut' });
        t.on('pointerdown', () => this.tileDown(t));
        return t;
      }
      ready() { this.canMove = true; this.armHint(); }
      armHint() { if (this.hintT) this.hintT.remove(); this.clearHint(); this.hintT = this.time.delayedCall(6000, () => this.showHint()); }
      clearHint() { (this.hinted || []).forEach(t => { this.tweens.killTweensOf(t); t.setDisplaySize(this.tile - 4, this.tile - 4); t.angle = 0; }); this.hinted = null; }
      showHint() {
        const m = this.findMove(); if (!m || !this.canMove) return;
        this.hinted = [this.tileGrid[m[0]][m[1]], this.tileGrid[m[2]][m[3]]];
        this.hinted.forEach(t => this.tweens.add({ targets: t, angle: { from: -10, to: 10 }, duration: 260, yoyo: true, repeat: -1 }));
        hooks.onHint && hooks.onHint();
      }
      tileDown(t) {
        if (!this.canMove) return;
        this.armHint();
        if (this.sel && this.sel !== t && Math.abs(this.sel.gx - t.gx) + Math.abs(this.sel.gy - t.gy) === 1) { const a = this.sel; this.unselect(); return this.trySwap(a, t); }
        if (this.sel === t) return this.unselect();
        this.sel = t; this.dragFrom = t; this.selBox.setPosition(t.x, t.y).setVisible(true); hooks.sound && hooks.sound('pick');
      }
      unselect() { this.sel = null; this.selBox.setVisible(false); }
      onDrag(p) {   // OpenFarm 的拖曳交換：按住往旁邊滑超過半格就換
        const a = this.dragFrom; if (!a || !p.isDown || !this.canMove) return;
        const dx = p.x - a.x, dy = p.y - a.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < this.tile * 0.5) return;
        let x = a.gx, y = a.gy; if (Math.abs(dx) > Math.abs(dy)) x += Math.sign(dx); else y += Math.sign(dy);
        this.dragFrom = null; if (x < 0 || y < 0 || x >= C || y >= R) return;
        this.unselect(); this.trySwap(a, this.tileGrid[x][y]);
      }
      swapTiles(a, b) {
        const ax = a.gx, ay = a.gy; a.gx = b.gx; a.gy = b.gy; b.gx = ax; b.gy = ay;
        this.tileGrid[a.gx][a.gy] = a; this.tileGrid[b.gx][b.gy] = b;
        this.tweens.add({ targets: a, x: this.pos(a.gx), y: this.pos(a.gy), duration: 200 });
        this.tweens.add({ targets: b, x: this.pos(b.gx), y: this.pos(b.gy), duration: 200 });
      }
      trySwap(a, b) {
        this.canMove = false; this.clearHint(); this.swapTiles(a, b); hooks.sound && hooks.sound('swap');
        this.time.delayedCall(230, () => {
          if (this.getMatches().length) { this.combo = 0; hooks.onMove(); this.checkMatch(); }
          else { this.swapTiles(a, b); hooks.sound && hooks.sound('no'); this.time.delayedCall(230, () => this.ready()); }   // 沒消到就換回來
        });
      }
      // 找出所有三連以上（橫、直），回傳方塊陣列的陣列
      getMatches(grid) {
        grid = grid || this.tileGrid.map(c => c.map(t => t ? t.tileType : -1));
        const out = [];
        for (let j = 0; j < R; j++) for (let i = 0; i < C;) { let k = i; while (k + 1 < C && grid[k + 1][j] === grid[i][j] && grid[i][j] >= 0) k++; if (k - i >= 2) out.push(Array.from({ length: k - i + 1 }, (_, d) => [i + d, j])); i = k + 1; }
        for (let i = 0; i < C; i++) for (let j = 0; j < R;) { let k = j; while (k + 1 < R && grid[i][k + 1] === grid[i][j] && grid[i][j] >= 0) k++; if (k - j >= 2) out.push(Array.from({ length: k - j + 1 }, (_, d) => [i, j + d])); j = k + 1; }
        return out;
      }
      checkMatch() {
        const groups = this.getMatches();
        if (!groups.length) {
          if (hooks.isOver()) return;
          if (!this.checkSwapPossible()) return this.reshuffle();
          return this.ready();
        }
        this.combo++;
        const seen = new Set(), got = {};
        groups.forEach(g => g.forEach(([i, j]) => { const k = i * R + j; if (seen.has(k)) return; seen.add(k); const t = this.tileGrid[i][j]; got[t.tileType] = (got[t.tileType] || 0) + 1; }));
        this.removeTileGroup([...seen]);
        hooks.onClear(got, this.combo, groups.some(g => g.length >= 4));
        this.time.delayedCall(260, () => { this.resetTile(); this.fillTile(); this.time.delayedCall(480, () => this.checkMatch()); });
      }
      removeTileGroup(keys) {
        keys.forEach(k => { const i = Math.floor(k / R), j = k % R, t = this.tileGrid[i][j]; this.tileGrid[i][j] = null;
          this.emitter.setTint(Phaser.Display.Color.HexStringToColor(FLOWERS[t.tileType].color).color); this.emitter.explode(8, t.x, t.y);
          this.tweens.add({ targets: t, scale: 0, alpha: 0, duration: 220, onComplete: () => t.destroy() }); });
        hooks.sound && hooks.sound('pop', this.combo);
      }
      resetTile() {   // 空格上面的方塊往下掉
        for (let i = 0; i < C; i++) { let w = R - 1; for (let j = R - 1; j >= 0; j--) { const t = this.tileGrid[i][j]; if (!t) continue; if (j !== w) { this.tileGrid[i][w] = t; this.tileGrid[i][j] = null; t.gy = w; this.tweens.add({ targets: t, y: this.pos(w), duration: 260, ease: 'Quad.easeIn' }); } w--; } }
      }
      fillTile() {
        for (let i = 0; i < C; i++) { let miss = 0; for (let j = 0; j < R; j++) if (!this.tileGrid[i][j]) miss++; for (let j = 0; j < R; j++) if (!this.tileGrid[i][j]) this.tileGrid[i][j] = this.addTile(i, j, this.rnd(), -this.tile * (miss - j)); }
      }
      // 試著交換每一對相鄰方塊，看有沒有能消的（OpenFarm checkSwapPossible）
      findMove() {
        const g = this.tileGrid.map(c => c.map(t => t ? t.tileType : -1));
        for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) for (const [di, dj] of [[1, 0], [0, 1]]) {
          const x = i + di, y = j + dj; if (x >= C || y >= R) continue;
          [g[i][j], g[x][y]] = [g[x][y], g[i][j]]; const ok = this.getMatches(g).length > 0; [g[i][j], g[x][y]] = [g[x][y], g[i][j]];
          if (ok) return [i, j, x, y];
        }
        return null;
      }
      checkSwapPossible() { return !!this.findMove(); }
      reshuffle(free) {   // 沒步可走：重新洗牌，不會結束遊戲
        this.canMove = false; this.clearHint();
        const all = []; for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) all.push(this.tileGrid[i][j]);
        let tries = 0;
        do { const ty = all.map(t => t.tileType); for (let k = ty.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [ty[k], ty[r]] = [ty[r], ty[k]]; }
          all.forEach((t, k) => { t.tileType = ty[k]; });
          if (++tries > 40) all.forEach(t => { t.tileType = this.rnd(); });
        } while ((this.getMatches().length || !this.checkSwapPossible()) && tries < 200);
        all.forEach(t => { this.tweens.add({ targets: t, scale: 0, duration: 180, yoyo: true, onYoyo: () => { t.setTexture('f' + t.tileType); t.setDisplaySize(this.tile - 4, this.tile - 4); } }); });
        hooks.onShuffle && hooks.onShuffle(free);
        this.time.delayedCall(420, () => { all.forEach(t => t.setDisplaySize(this.tile - 4, this.tile - 4)); this.ready(); });
      }
    };
  }

  // ---------- 畫面 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'scr-m3'; root.className = 'm3-scr';
    root.innerHTML = `<div class="m3-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0" id="m3-logo"><button class="m3-back" id="m3-back">← 樂活小鎮</button><div class="m3-title">✨ 消消樂坊</div><div class="m3-coins" id="m3-coins"></div><button class="m3-set" id="m3-set" aria-label="樂坊設定">⚙</button></div>
      <div class="m3-hud"><div class="m3-lv" id="m3-lv"></div><div class="m3-moves"><small>剩下步數</small><b id="m3-moves"></b></div><div class="m3-goals" id="m3-goals"></div></div>
      <div class="m3-board-wrap"><div class="m3-board" id="m3-board"></div></div>
      <div class="m3-tools"><button class="btn-pass" id="m3-hint">💡 提示</button><button class="btn-pass" id="m3-shuf">✨ 換一盤</button></div>
      <div class="m3-ov" id="m3-ov"></div>`;
    document.body.appendChild(root);
    root.querySelector('#m3-back').onclick = () => backFn();
    root.querySelector('#m3-logo').onclick = e => { e.stopPropagation(); close(); };
    root.querySelector('#m3-set').onclick = () => ctx.settings && ctx.settings();
    root.querySelector('#m3-hint').onclick = () => { const sc = scene(); if (sc && sc.canMove) sc.showHint(); };
    root.querySelector('#m3-shuf').onclick = () => { const sc = scene(); if (!sc || !sc.canMove) return; if (st.shuf <= 0) return ctx.toast('這一關的換盤用完了'); st.shuf--; sc.reshuffle(true); hud(); };
    return root;
  }
  let backFn = () => close();
  function setBack(label, fn) { backFn = fn; root.querySelector('#m3-back').textContent = label; }
  // v55 選關頁：上一層＝樂活小鎮，繼續＝目前進度的那一關
  function levels() {
    const d = m3data(), ov = root.querySelector('#m3-ov');
    const sc = scene(); if (sc) sc.canMove = false;
    setBack('← 樂活小鎮', () => { ov.classList.remove('show'); close(); });
    const max = Math.max(d.lv + 3, 12);
    ov.innerHTML = `<div class="m3-card m3-levels"><h2>✨ 消消樂坊・選關</h2><p class="label-sm">已經玩到第 ${d.lv} 關。過關過的可以再玩，拿更多星星。</p>
      <div class="m3-lvgrid">${Array.from({ length: max }, (_, i) => { const n = i + 1, s = d.stars[n] || 0, open = n <= d.lv; return `<button data-lv="${n}" class="${n === d.lv ? 'cur' : ''}" ${open ? '' : 'disabled'}><b>${open ? n : '🔒'}</b><small>${open ? (s ? '★'.repeat(s) : n === d.lv ? '▶' : '') : ''}</small></button>`; }).join('')}</div>
      <div class="row-btns"><button class="btn-pass" data-k="town">回樂活小鎮</button><button class="btn-primary" data-k="go">第 ${d.lv} 關 ▶</button></div></div>`;
    ov.classList.add('show');
    ov.querySelector('[data-k=town]').onclick = () => { ov.classList.remove('show'); close(); };
    ov.querySelector('[data-k=go]').onclick = () => startLevel(d.lv);
    ov.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => startLevel(+b.dataset.lv));
    ov.scrollTop = 0;
  }
  const toLevels = () => { if (st && !st.over && st.moves < st.L.moves && !confirm('這一關還沒完成，回選關的話要重玩。確定嗎？')) return; levels(); };
  const scene = () => game && game.scene.getScene('flower');
  let st = null;
  function m3data() { const p = ctx.profile; if (!p.m3 || typeof p.m3 !== 'object') p.m3 = { lv: 1, stars: {}, day: '', earned: 0 }; if (!p.m3.stars) p.m3.stars = {}; return p.m3; }
  function hud() {
    const ic = flowerIcons();
    root.querySelector('#m3-lv').textContent = `第 ${st.L.lv} 關`;
    root.querySelector('#m3-moves').textContent = st.moves;
    root.querySelector('#m3-moves').classList.toggle('low', st.moves <= 3);
    root.querySelector('#m3-goals').innerHTML = st.need.map(g => `<span class="m3-goal ${g.n <= 0 ? 'done' : ''}"><img src="${ic[g.t]}" alt="${FLOWERS[g.t].name}"><b>${g.n <= 0 ? '✔' : g.n}</b></span>`).join('');
    root.querySelector('#m3-coins').innerHTML = `<i class="coin"></i>${ctx.profile.coins}`;
    root.querySelector('#m3-shuf').textContent = `✨ 換盤 ×${st.shuf}`;
  }
  function startLevel(lv) {
    const L = level(lv);
    st = { L, moves: L.moves, need: L.goals.map(g => ({ ...g })), shuf: 2, extra: 1, over: false, score: 0 };
    root.querySelector('#m3-ov').classList.remove('show');
    setBack('← 選關', toLevels);
    hud();
    const ic = flowerIcons();
    intro(`<h2>第 ${lv} 關</h2><p class="m3-big">${st.moves} 步內，收集：</p><div class="m3-goal-list">${L.goals.map(g => `<span><img src="${ic[g.t]}" alt=""><b>${FLOWERS[g.t].name} × ${g.n}</b></span>`).join('')}</div>
      <p class="label-sm">點一顆寶石，再點旁邊的寶石就能交換；三顆一樣排成一直線就會消掉。</p>`, [['lv', '選關'], ['go', '開始 ▶']]).then(k => k === 'lv' ? levels() : boot(L));
  }
  function boot(L) {
    if (game) { game.destroy(true); game = null; }
    const host = root.querySelector('#m3-board'); host.innerHTML = '';
    const land = window.innerWidth > window.innerHeight;
    C = land ? 8 : 6; R = land ? 6 : 8;
    host.style.width = ''; host.style.height = '';
    const wrap = root.querySelector('.m3-board-wrap'), tools = root.querySelector('.m3-tools');
    const shortLand = land && window.innerHeight <= 560;
    const availW = shortLand ? window.innerWidth - 260 : Math.min(wrap.clientWidth || 360, land ? 900 : 560) - 8;
    const availH = window.innerHeight - wrap.getBoundingClientRect().top - (shortLand ? 0 : (tools.offsetHeight || 72)) - (shortLand ? 10 : 24);
    const TS = Math.max(32, Math.floor(Math.min(availW / C, availH / R)));
    host.style.width = TS * C + 'px'; host.style.height = TS * R + 'px';
    const S = TS;
    const hooks = {
      onMove() { st.moves--; hud(); },
      onClear(got, combo, big) {
        for (const t in got) { const g = st.need.find(x => x.t === +t); if (g) g.n -= got[t]; st.score += got[t] * 10 * combo; }
        hud();
        if (combo === 2) ctx.speak('dong', '連消！漂亮！');
        else if (combo >= 3) ctx.speak('ru', '哇，好多顆一起消掉了！');
      },
      isOver() {
        if (st.need.every(g => g.n <= 0)) { finish(true); return true; }
        if (st.moves <= 0) { finish(false); return true; }
        return false;
      },
      onShuffle(free) { ctx.toast(free ? '✨ 換了一盤新的寶石' : '沒有可以消的了，幫你重新排一次'); },
      sound(kind, combo) { ctx.sound && ctx.sound(kind, combo); },
    };
    const DPR = Math.min(2, window.devicePixelRatio || 1), TR = Math.round(S * DPR);   // 高解析度畫面：畫大一點再縮小顯示，寶石才不會糊
    game = new Phaser.Game({ type: Phaser.AUTO, parent: host, width: TR * C, height: TR * R, transparent: true, scene: makeScene(TR, L, hooks), banner: false, scale: { mode: Phaser.Scale.NONE, zoom: 1 / DPR }, input: { activePointers: 1 } });
  }
  function finish(win) {
    if (st.over) return; st.over = true;
    const sc = scene(); if (sc) sc.canMove = false;
    const d = m3data(), lv = st.L.lv;
    if (!win) {
      const btns = st.extra > 0 ? [['lv', '選關'], ['more', '免費加 5 步'], ['retry', '再試一次']] : [['lv', '選關'], ['retry', '再試一次']];
      ctx.speak('ru', st.extra > 0 ? '差一點點！送你五步，再試試看。' : '沒關係，再來一次就會了。');
      return intro(`<h2>步數用完了</h2><p class="m3-big">還差 ${st.need.filter(g => g.n > 0).map(g => `${FLOWERS[g.t].name} ${g.n} 朵`).join('、')}</p>`, btns).then(k => {
        if (k === 'more') { st.extra--; st.moves += 5; st.over = false; hud(); root.querySelector('#m3-ov').classList.remove('show'); if (sc) sc.ready(); }
        else if (k === 'retry') startLevel(lv); else levels();
      });
    }
    const stars = st.moves >= Math.ceil(st.L.moves * 0.4) ? 3 : st.moves >= Math.ceil(st.L.moves * 0.15) ? 2 : 1;
    const first = !d.stars[lv];
    d.stars[lv] = Math.max(d.stars[lv] || 0, stars);
    if (lv >= d.lv) d.lv = lv + 1;
    const today = ctx.today(); if (d.day !== today) { d.day = today; d.earned = 0; }
    let coins = 20 + stars * 10 + (first ? 30 : 0);
    coins = Math.max(0, Math.min(coins, DAY_CAP - d.earned)); d.earned += coins;
    if (coins > 0) ctx.grant(coins); else ctx.save();
    const notes = ctx.onWin ? ctx.onWin({ lv, stars, first }) || '' : '';
    ctx.speak('dong', stars === 3 ? '三顆星！你是消消樂高手！' : '過關囉！');
    hud();
    intro(`<h2>過關！</h2><div class="m3-stars">${'★'.repeat(stars)}<span>${'★'.repeat(3 - stars)}</span></div>
      <p class="m3-big">${coins > 0 ? `獲得 <b>${coins}</b> 銀幣${first ? '（首次過關 +30）' : ''}` : `今天樂坊的銀幣已經領滿 ${DAY_CAP} 了，明天再來`}</p>${notes ? `<div class="m3-notes">${notes}</div>` : ''}`,
      [['lv', '選關'], ['next', `第 ${lv + 1} 關 ▶`]]).then(k => k === 'next' ? startLevel(lv + 1) : levels());
  }
  function intro(html, btns) {
    return new Promise(res => {
      const ov = root.querySelector('#m3-ov');
      ov.innerHTML = `<div class="m3-card">${html}<div class="row-btns">${btns.map(([k, t], i) => `<button class="${i === btns.length - 1 ? 'btn-primary' : 'btn-pass'}" data-k="${k}">${esc(t)}</button>`).join('')}</div></div>`;
      ov.classList.add('show');
      ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { ov.classList.remove('show'); res(b.dataset.k); });
    });
  }
  async function open(c) {
    ctx = c; ensureRoot(); root.classList.add('show');
    const d = m3data();
    root.querySelector('#m3-board').innerHTML = '<p class="m3-loading">樂坊開門中…</p>';
    try { await loadPhaser(); } catch (e) { root.querySelector('#m3-board').innerHTML = '<p class="m3-loading">樂坊暫時打不開，請檢查網路後再試一次</p>'; return; }
    startLevel(d.lv);
  }
  function close() {
    if (game) { game.destroy(true); game = null; }
    if (root) root.classList.remove('show');
    ctx && ctx.onExit && ctx.onExit();
  }
  window.YJMatch = { open, close, level, FLOWERS, _state: () => st, _scene: scene };
})();
