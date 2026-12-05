// ============================================================
// 銀家麻將學堂 — 出題程式（不依賴 DOM）
// 三課：看圖認牌、聽牌小測驗、算台練習
// ============================================================
(function (G) {
  'use strict';
  const { T, Game, waits, counts } = G.MJ;
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- 第一課：看圖認牌 ----------
  function tileQuestion() {
    const r = Math.random();
    let k;
    if (r < 0.7) k = rnd(27); else if (r < 0.92) k = 27 + rnd(7); else k = 34 + rnd(8);
    const names = new Set([T.name(k)]);
    const cands = [];
    if (k < 27) {
      const n = k % 9, s = T.suit(k);
      for (let t = 0; t < 3; t++) if (t !== s) cands.push(t * 9 + n);     // 同數字不同花色
      cands.push(s * 9 + ((n + 1 + rnd(7)) % 9));                          // 同花色不同數字
      cands.push(s * 9 + ((n + 3 + rnd(5)) % 9));
    } else if (k < 34) {
      for (let x = 27; x < 34; x++) if (x !== k) cands.push(x);
    } else {
      for (let x = 34; x < 42; x++) if (x !== k) cands.push(x);
    }
    const opts = [k];
    for (const c of shuffle(cands)) { if (opts.length >= 4) break; if (!names.has(T.name(c))) { names.add(T.name(c)); opts.push(c); } }
    let tip;
    if (k < 27) tip = `${['萬子', '筒子', '條子'][T.suit(k)]}：牌上寫「${'一二三四五六七八九'[k % 9]}」，就是 ${T.name(k)}。萬是紅字、筒是藍字、條是綠字。`;
    else if (k < 31) tip = `${T.name(k)}是風牌。自己座位的風（門風）或東風（圈風）湊成三張，各算 1 台。`;
    else if (k < 34) tip = `${T.name(k)}是三元牌（中、發、白）。湊成三張就算 1 台。`;
    else tip = `${T.name(k)}是花牌，摸到會自動補一張。和自己座位對應的花（正花）每張算 1 台。`;
    return { kind: 'tile', k, options: shuffle(opts.map(x => ({ k: x, label: T.name(x) }))), answer: T.name(k), tip };
  }

  // ---------- 第二課：聽牌小測驗（3 組已亮出的牌＋7 張手牌） ----------
  function randomSet(c, suits) {
    for (let tries = 0; tries < 50; tries++) {
      const s = suits[rnd(suits.length)];
      if (s === 3) {                                   // 字牌刻子
        const k = 27 + rnd(7);
        if (c[k] <= 1) { c[k] += 3; return { type: 'pong', tiles: [k, k, k] }; }
        continue;
      }
      if (Math.random() < 0.65) {
        const st = s * 9 + rnd(7);
        if (c[st] < 4 && c[st + 1] < 4 && c[st + 2] < 4) { c[st]++; c[st + 1]++; c[st + 2]++; return { type: 'chow', tiles: [st, st + 1, st + 2] }; }
      } else {
        const k = s * 9 + rnd(9);
        if (c[k] <= 1) { c[k] += 3; return { type: 'pong', tiles: [k, k, k] }; }
      }
    }
    return null;
  }

  function tenpaiQuestion() {
    for (let attempt = 0; attempt < 200; attempt++) {
      const c = new Array(34).fill(0);
      const handSuit = rnd(3);
      const other = [0, 1, 2, 3].filter(s => s !== handSuit);
      const melds = [];
      for (let i = 0; i < 3; i++) { const m = randomSet(c, other); if (m) melds.push(m); }
      if (melds.length < 3) continue;
      const parts = [];
      for (let i = 0; i < 2; i++) { const m = randomSet(c, [handSuit]); if (m) parts.push(...m.tiles); }
      if (parts.length < 6) continue;
      const pk = handSuit * 9 + rnd(9);
      if (c[pk] > 2) continue;
      c[pk] += 2; parts.push(pk, pk);
      const removed = parts.splice(rnd(parts.length), 1)[0];
      const hand = parts.sort((a, b) => a - b);
      const w = waits(hand, 3);
      if (!w.length || w.length > 3) continue;
      const answer = w[rnd(w.length)];
      // 干擾選項：同花色、不在聽牌內、手上不超過 4 張
      const hc = counts(hand.concat(...melds.map(m => m.tiles)));
      const pool = [];
      for (let n = 0; n < 9; n++) { const k = handSuit * 9 + n; if (!w.includes(k) && hc[k] < 4) pool.push(k); }
      if (pool.length < 3) continue;
      pool.sort((a, b) => Math.abs(a - answer) - Math.abs(b - answer));
      const opts = shuffle([answer, ...shuffle(pool.slice(0, 5)).slice(0, 3)]);
      return {
        kind: 'tenpai', melds, hand, waits: w, removed,
        options: opts.map(k => ({ k, label: T.name(k) })), answer: T.name(answer),
        tip: `這手牌聽 ${w.map(T.name).join('、')}${w.length > 1 ? `，共 ${w.length} 種` : ''}。摸到或別人打出就能胡！`,
      };
    }
    return tileQuestion();
  }

  // ---------- 第三課：算台練習（從模擬對局取出真實胡牌） ----------
  const ALLOWED = /^(門清|自摸|門清自摸|紅中刻|發財刻|白板刻|碰碰胡|平胡|混一色|清一色|獨聽|三暗刻|全求人|小三元|中刻|發刻|白刻)$/;
  async function scoreQuestion() {
    let captured = null;
    let game;
    const io = {
      event(type, d) { if (type === 'roundEnd') captured = d; },
      async pause() { },
      async humanTurn(o) { return game.aiTurn(game.players[0], o); },
      async humanClaim({ k, from, opts }) { return game.recommendClaim(k, from, opts); },
    };
    game = new Game(io, { difficulty: 'normal' });
    for (let i = 0; i < 400; i++) {
      captured = null;
      await game.playRound();
      const r = captured;
      if (!r || r.type !== 'win') continue;
      const p = game.players[r.seat];
      // 去掉花牌與座位相關的台，讓題目單純
      p.flowers = [];
      const hand = p.hand.slice();
      const scoreHand = hand.slice();
      if (!r.selfDraw) scoreHand.splice(scoreHand.lastIndexOf(r.winTile), 1);
      const saved = p.hand; p.hand = scoreHand;
      const sc = game.score(p, { selfDraw: r.selfDraw, winTile: r.winTile, haidi: false, afterKong: false, heaven: false });
      p.hand = saved;
      if (sc.tai < 1 || sc.tai > 8) continue;
      if (!sc.items.every(x => ALLOWED.test(x.label))) continue;
      if (Math.random() < 0.5 && sc.tai === 1) continue;     // 少出太簡單的題
      const ans = sc.tai;
      const set = new Set([ans]);
      for (const d of shuffle([-2, -1, 1, 2, 3])) { if (set.size >= 4) break; if (ans + d >= 0) set.add(ans + d); }
      return {
        kind: 'score', hand, melds: p.melds.map(m => ({ type: m.type, tiles: m.tiles.slice(), concealed: !!m.concealed })),
        selfDraw: r.selfDraw, winTile: r.winTile,
        options: shuffle([...set]).map(n => ({ label: `${n} 台`, n })), answer: `${ans} 台`,
        tip: sc.items.map(x => `${x.label} ${x.n} 台`).join('＋') + ` ＝ ${ans} 台（不含莊家、花牌與風牌）`,
      };
    }
    return tileQuestion();
  }

  G.MJAcademy = { tileQuestion, tenpaiQuestion, scoreQuestion };
})(typeof window !== 'undefined' ? window : globalThis);
