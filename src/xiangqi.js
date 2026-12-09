// ================= v48 榕樹象棋（銀家自行開發；中國象棋標準規則，含飛將、困斃判負） =================
(function () {
  // 棋盤 10 列 × 9 行，index = r*9+c；r=0 在上方（黑方），r=9 在下方（紅方）
  // 棋子：紅方正數、黑方負數　1 帥將 2 仕士 3 相象 4 傌馬 5 俥車 6 炮包 7 兵卒
  const K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;
  const NAME = { 1: ['帥', '將'], 2: ['仕', '士'], 3: ['相', '象'], 4: ['傌', '馬'], 5: ['俥', '車'], 6: ['炮', '包'], 7: ['兵', '卒'] };
  const SAY = { 1: '帥', 2: '士', 3: '象', 4: '馬', 5: '車', 6: '炮', 7: '兵' };
  const VAL = [0, 6000, 120, 120, 270, 600, 285, 30];
  // 銀家級位：30 級（最弱）→ 1 級（最強）。電腦強度由「想幾步」與「故意走鬆的程度」連續調整
  function cfgFor(k) {
    if (k === 'hint') return { d: 3, ms: 900, noise: 0 };
    const t = (30 - k) / 29;
    const d = k >= 25 ? 1 : k >= 15 ? 2 : k >= 6 ? 3 : 4;
    return { d, ms: 300 + Math.round(t * 1700), noise: Math.round(420 * Math.pow(1 - t, 1.6)) };
  }
  const aidFor = k => k >= 21 ? 99 : k >= 11 ? 3 : 1;                 // 悔棋、提示次數
  const prizeFor = k => 10 + (30 - k) * 2;                            // 首次通過該級的銀幣
  const PRACTICE_PRIZE = 5, DAY_PRIZE_CAP = 10;
  const PLACE = [20, 10];                                            // 定級賽：可直接挑戰的級
  const TICKET = { 20: 50, 10: 100 };                                 // 跳級券（銀幣）
  const forfeit = (from, to) => { let t = 0; for (let k = from; k > to; k--) t += prizeFor(k); return t; };   // 跳關放棄的首勝銀幣
  const OPP = { who: 'li', name: '榕樹下的棋友' };
  const LINES = {
    li: { start: ['來，下一盤。', '慢慢想，不急。'], check: ['將軍。', '將你一軍。'], eat: ['這子，我收了。'], lost: ['嗯，這步走得好。'], win: ['承讓了，再來一盤？'], lose: ['好棋！', '下得好，佩服。'] },
  };
  const gradeName = g => g == null ? '未定級' : g <= 0 ? '1 級（已完成）' : `${g} 級`;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- 規則 ----------
  const START = [-5, -4, -3, -2, -1, -2, -3, -4, -5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -6, 0, 0, 0, 0, 0, -6, 0, -7, 0, -7, 0, -7, 0, -7, 0, -7,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    7, 0, 7, 0, 7, 0, 7, 0, 7, 0, 6, 0, 0, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 4, 3, 2, 1, 2, 3, 4, 5];
  const rr = i => (i / 9) | 0, cc = i => i % 9;
  const inPal = (r, c, s) => c >= 3 && c <= 5 && (s > 0 ? r >= 7 && r <= 9 : r >= 0 && r <= 2);
  const ownSide = (r, s) => s > 0 ? r >= 5 : r <= 4;
  const O4 = [[-1, 0], [1, 0], [0, -1], [0, 1]], D4 = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const NM = [[-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0], [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1]];
  function pseudo(b, s, capsOnly) {
    const mv = [];
    const add = (f, t) => { const v = b[t]; if (v * s > 0) return; if (capsOnly && !v) return; mv.push(f * 100 + t); };
    for (let i = 0; i < 90; i++) {
      const p = b[i]; if (p * s <= 0) continue;
      const t = Math.abs(p), r = rr(i), c = cc(i);
      if (t === K) { for (const [dr, dc] of O4) { const r2 = r + dr, c2 = c + dc; if (inPal(r2, c2, s)) add(i, r2 * 9 + c2); } }
      else if (t === A) { for (const [dr, dc] of D4) { const r2 = r + dr, c2 = c + dc; if (inPal(r2, c2, s)) add(i, r2 * 9 + c2); } }
      else if (t === B) { for (const [dr, dc] of D4) { const r2 = r + 2 * dr, c2 = c + 2 * dc; if (r2 < 0 || r2 > 9 || c2 < 0 || c2 > 8 || !ownSide(r2, s)) continue; if (b[(r + dr) * 9 + c + dc]) continue; add(i, r2 * 9 + c2); } }
      else if (t === N) { for (const [dr, dc, lr, lc] of NM) { const r2 = r + dr, c2 = c + dc; if (r2 < 0 || r2 > 9 || c2 < 0 || c2 > 8) continue; if (b[(r + lr) * 9 + c + lc]) continue; add(i, r2 * 9 + c2); } }
      else if (t === R || t === C) {
        for (const [dr, dc] of O4) {
          let r2 = r + dr, c2 = c + dc, jumped = false;
          while (r2 >= 0 && r2 <= 9 && c2 >= 0 && c2 <= 8) {
            const j = r2 * 9 + c2, v = b[j];
            if (t === R) { if (!v) { if (!capsOnly) mv.push(i * 100 + j); } else { if (v * s < 0) mv.push(i * 100 + j); break; } }
            else if (!jumped) { if (!v) { if (!capsOnly) mv.push(i * 100 + j); } else jumped = true; }
            else if (v) { if (v * s < 0) mv.push(i * 100 + j); break; }
            r2 += dr; c2 += dc;
          }
        }
      } else if (t === P) {
        const f = s > 0 ? -1 : 1, r2 = r + f;
        if (r2 >= 0 && r2 <= 9) add(i, r2 * 9 + c);
        if (!ownSide(r, s)) { if (c > 0) add(i, r * 9 + c - 1); if (c < 8) add(i, r * 9 + c + 1); }
      }
    }
    return mv;
  }
  function kingAt(b, s) { for (let i = 0; i < 90; i++) if (b[i] === s * K) return i; return -1; }
  function attacked(b, sq, s) {     // s 方位於 sq 的子，是否被對方攻擊
    const r = rr(sq), c = cc(sq), o = -s;
    for (const [dr, dc] of O4) {      // 車、炮、飛將
      let r2 = r + dr, c2 = c + dc, screens = 0;
      while (r2 >= 0 && r2 <= 9 && c2 >= 0 && c2 <= 8) {
        const v = b[r2 * 9 + c2];
        if (v) {
          if (screens === 0) { if (v === o * R || (v === o * K && dc === 0)) return true; screens = 1; }
          else { if (v === o * C) return true; break; }
        }
        r2 += dr; c2 += dc;
      }
    }
    for (const [dr, dc, lr, lc] of NM) {   // 馬：反向找，馬腳在馬旁邊
      const r2 = r + dr, c2 = c + dc; if (r2 < 0 || r2 > 9 || c2 < 0 || c2 > 8) continue;
      if (b[r2 * 9 + c2] !== o * N) continue;
      const leg = (r2 - Math.sign(dr) * (Math.abs(dr) === 2 ? 1 : 0)) * 9 + (c2 - Math.sign(dc) * (Math.abs(dc) === 2 ? 1 : 0));
      if (!b[leg]) return true;
    }
    const f = o > 0 ? 1 : -1;             // 對方兵：從下方/上方來，或過河後左右
    if (r + f >= 0 && r + f <= 9 && b[(r + f) * 9 + c] === o * P) return true;
    if (c > 0 && b[r * 9 + c - 1] === o * P && !ownSide(r, o)) return true;
    if (c < 8 && b[r * 9 + c + 1] === o * P && !ownSide(r, o)) return true;
    return false;
  }
  const inCheck = (b, s) => { const k = kingAt(b, s); return k < 0 || attacked(b, k, s); };
  function legal(b, s, capsOnly) {
    const out = [];
    for (const m of pseudo(b, s, capsOnly)) {
      const f = (m / 100) | 0, t = m % 100, cap = b[t];
      b[t] = b[f]; b[f] = 0;
      if (!inCheck(b, s)) out.push(m);
      b[f] = b[t]; b[t] = cap;
    }
    return out;
  }

  // ---------- 電腦：α-β 搜尋＋吃子延伸 ----------
  function pstBonus(t, i, s) {
    const r = s > 0 ? rr(i) : 9 - rr(i), c = cc(i), center = 4 - Math.abs(c - 4);
    if (t === P) return r <= 4 ? 40 + (4 - r) * 8 + center * 6 - (r === 0 ? 30 : 0) : 0;
    if (t === N) return center * 6 + (r < 7 ? 12 : 0) - (r === 9 ? 15 : 0);
    if (t === C) return (r === 7 && c === 4 ? 15 : 0) + center * 2;
    if (t === R) return center * 3 + (r <= 4 ? 10 : 0);
    return 0;
  }
  function evaluate(b, s) {
    let sc = 0;
    for (let i = 0; i < 90; i++) { const p = b[i]; if (!p) continue; const t = Math.abs(p), side = p > 0 ? 1 : -1; sc += side * (VAL[t] + pstBonus(t, i, side)); }
    return sc * s;
  }
  const MATE = 100000;
  function order(b, ms) { return ms.map(m => { const t = m % 100, v = b[t]; return [m, v ? VAL[Math.abs(v)] * 10 - VAL[Math.abs(b[(m / 100) | 0])] : 0]; }).sort((x, y) => y[1] - x[1]).map(x => x[0]); }
  let nodes = 0, deadline = 0, stopped = false;
  function quiesce(b, s, alpha, beta, qd) {
    nodes++;
    const stand = evaluate(b, s);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return alpha;
    for (const m of order(b, legal(b, s, true))) {
      const f = (m / 100) | 0, t = m % 100, cap = b[t];
      b[t] = b[f]; b[f] = 0;
      const v = -quiesce(b, -s, -beta, -alpha, qd - 1);
      b[f] = b[t]; b[t] = cap;
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function search(b, s, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    if (depth <= 0) return quiesce(b, s, alpha, beta, 4);
    const ms = legal(b, s);
    if (!ms.length) return -MATE + ply;          // 被將死或困斃都算輸
    for (const m of order(b, ms)) {
      const f = (m / 100) | 0, t = m % 100, cap = b[t];
      b[t] = b[f]; b[f] = 0;
      const v = -search(b, -s, depth - 1, -beta, -alpha, ply + 1);
      b[f] = b[t]; b[t] = cap;
      if (stopped) return 0;
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function bestMove(b0, s, lv) {
    const b = b0.slice(), ms = order(b, legal(b, s));
    if (!ms.length) return null;
    const cfg = cfgFor(lv);
    deadline = Date.now() + cfg.ms; stopped = false; nodes = 0;
    let best = ms[0], scores = new Map();
    for (let d = 1; d <= cfg.d; d++) {
      let alpha = -Infinity, bestD = best; const sc = new Map();
      const ordered = [best].concat(ms.filter(m => m !== best));
      for (const m of ordered) {
        const f = (m / 100) | 0, t = m % 100, cap = b[t];
        b[t] = b[f]; b[f] = 0;
        const v = -search(b, -s, d - 1, -MATE - 1, cfg.noise ? MATE + 1 : -alpha, 1);
        b[f] = b[t]; b[t] = cap;
        if (stopped) break;
        sc.set(m, v);
        if (v > alpha) { alpha = v; bestD = m; }
      }
      if (stopped && d > 1) break;
      best = bestD; scores = sc;
    }
    if (cfg.noise && scores.size) {             // 輕鬆、標準：在差不多好的步裡隨機挑，偶爾走鬆一點
      const top = Math.max(...scores.values());
      const ok = [...scores].filter(([, v]) => v >= top - cfg.noise && v > -MATE / 2).map(([m]) => m);
      if (ok.length) best = ok[Math.floor(Math.random() * ok.length)];
    }
    return best;
  }

  // ---------- 資料 ----------
  let ctx = null, root = null, st = null, busy = false;
  function xdata() {
    const p = ctx.profile;
    if (!p.xq || typeof p.xq !== 'object') p.xq = {};
    const d = p.xq;
    d.w = d.w || {}; d.l = d.l || {}; d.games = d.games || 0; d.day = d.day || ''; d.dayWins = d.dayWins || 0; d.earned = d.earned || 0;
    if (!('grade' in d)) d.grade = null;      // 目前級位（數字越小越強）；null = 未定級
    d.cleared = d.cleared || {};             // 首次通過的級（領過首勝銀幣）
    return d;
  }
  const nextLv = d => d.grade == null ? 30 : Math.max(1, d.grade - 1);

  // ---------- 畫面 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'scr-xq'; root.className = 'm3-scr go-scr xq-scr';
    root.innerHTML = `<div class="m3-top go-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0" id="xq-logo"><button class="m3-back" id="xq-back">← 樂活小鎮</button><div class="m3-title go-title">帥 榕樹象棋</div><div class="m3-coins" id="xq-coins"></div><button class="m3-set" id="xq-set" aria-label="象棋設定">⚙</button></div>
      <div class="go-hud" id="xq-hud"></div>
      <div class="go-board-wrap"><svg class="go-board xq-board" id="xq-board" viewBox="0.38 0.38 9.24 10.24" role="img" aria-label="象棋棋盤"></svg></div>
      <div class="go-tools"><button class="btn-pass" id="xq-undo">↩ 悔棋</button><button class="btn-pass" id="xq-hint">💡 提示</button><button class="btn-pass" id="xq-menu">☰ 選單</button></div>
      <div class="m3-ov" id="xq-ov"></div>`;
    document.body.appendChild(root);
    root.querySelector('#xq-back').onclick = () => close();
    root.querySelector('#xq-logo').onclick = e => { e.stopPropagation(); close(); };
    root.querySelector('#xq-set').onclick = () => ctx.settings && ctx.settings();
    root.querySelector('#xq-undo').onclick = undo;
    root.querySelector('#xq-hint').onclick = hint;
    root.querySelector('#xq-menu').onclick = () => { if (st && st.moves.length && !st.over && !confirm('這盤還沒下完，回選單的話這盤不算。確定嗎？')) return; chooser(); };
    root.querySelector('#xq-board').addEventListener('click', onBoard);
    return root;
  }
  // 玩家永遠在下方：玩家執黑時把棋盤上下左右翻過來畫
  const view = i => st.me > 0 ? [cc(i), rr(i)] : [8 - cc(i), 9 - rr(i)];
  const unview = (x, y) => st.me > 0 ? y * 9 + x : (9 - y) * 9 + (8 - x);
  function hud() {
    const turn = st.over ? (st.over === 'me' ? '🎉 你贏了' : st.over === 'ai' ? '電腦贏了' : '和棋') : st.turn === st.me ? (st.check ? '⚠ 被將軍了！' : `輪到你（${st.me > 0 ? '紅' : '黑'}方）`) : '電腦思考中…';
    const tag = st.mode === 'place' ? `跳關・第 ${31 - st.lv} 關` : st.mode === 'practice' ? '自由練習' : `第 ${31 - st.lv} 關`;
    root.querySelector('#xq-hud').innerHTML = `<div class="go-opp"><span class="xq-lvbadge">${st.lv}<small>級</small></span><div><b>${tag}</b><small>電腦 ${st.lv} 級</small></div></div>
      <div class="go-turn ${st.turn === st.me && !st.over ? 'me' : ''} ${st.check && st.turn === st.me && !st.over ? 'warn' : ''}">${turn}</div>`;
    root.querySelector('#xq-coins').innerHTML = `<i class="coin"></i>${ctx.profile.coins}`;
    const u = root.querySelector('#xq-undo'), h = root.querySelector('#xq-hint');
    u.textContent = st.undo >= 99 ? '↩ 悔棋' : `↩ 悔棋 ×${st.undo}`;
    h.textContent = st.hint >= 99 ? '💡 提示' : `💡 提示 ×${st.hint}`;
    const myTurn = !st.over && st.turn === st.me && !busy;
    u.disabled = !myTurn || st.undo <= 0 || st.moves.length < (st.me > 0 ? 2 : 3);
    h.disabled = !myTurn || st.hint <= 0;
  }
  function draw() {
    const svg = root.querySelector('#xq-board');
    const L = (x1, y1, x2, y2, w = .035) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#5a3a12" stroke-width="${w}"/>`;
    let h = `<rect x="0" y="0" width="10" height="11" rx=".25" fill="#efcf8f"/><rect x=".55" y=".55" width="8.9" height="9.9" fill="none" stroke="#5a3a12" stroke-width=".06"/>`;
    for (let y = 1; y <= 10; y++) h += L(1, y, 9, y);
    for (let x = 1; x <= 9; x++) { if (x === 1 || x === 9) h += L(x, 1, x, 10); else { h += L(x, 1, x, 5); h += L(x, 6, x, 10); } }
    h += L(4, 1, 6, 3) + L(6, 1, 4, 3) + L(4, 8, 6, 10) + L(6, 8, 4, 10);
    h += `<text x="3" y="5.68" font-size=".62" text-anchor="middle" fill="#7a5520" font-weight="900" font-family="serif">${st.me > 0 ? '楚 河' : '漢 界'}</text><text x="7" y="5.68" font-size=".62" text-anchor="middle" fill="#7a5520" font-weight="900" font-family="serif">${st.me > 0 ? '漢 界' : '楚 河'}</text>`;
    const last = st.moves[st.moves.length - 1];
    if (last) for (const i of [last.f, last.t]) { const [x, y] = view(i); h += `<rect x="${x + .55}" y="${y + .55}" width=".9" height=".9" rx=".12" fill="none" stroke="#2e7d32" stroke-width=".06" stroke-dasharray=".15 .08"/>`; }
    if (st.hintM) for (const i of [(st.hintM / 100) | 0, st.hintM % 100]) { const [x, y] = view(i); h += `<circle class="go-hintc" cx="${x + 1}" cy="${y + 1}" r=".5" fill="none" stroke="#1565c0" stroke-width=".08" stroke-dasharray=".18 .1"/>`; }
    for (let i = 0; i < 90; i++) {
      const p = st.b[i]; if (!p) continue;
      const [x, y] = view(i), red = p > 0, sel = st.sel === i;
      const chk = Math.abs(p) === K && st.check && (p > 0 ? 1 : -1) === st.turn;
      h += `<g transform="translate(${x + 1} ${y + 1})${sel ? ' scale(1.12)' : ''}"><circle r=".47" fill="${sel ? '#fff3b0' : '#fdf1d6'}" stroke="${chk ? '#e53935' : red ? '#b71c1c' : '#222'}" stroke-width="${chk ? .1 : .06}"/><circle r=".39" fill="none" stroke="${red ? '#c62828' : '#333'}" stroke-width=".025"/>
        <text y=".225" font-size=".64" text-anchor="middle" font-weight="900" font-family="'Noto Serif TC','Noto Sans TC',serif" fill="${red ? '#c62828' : '#1a1a1a'}">${NAME[Math.abs(p)][red ? 0 : 1]}</text></g>`;
    }
    if (st.sel != null) for (const m of st.targets) { const [x, y] = view(m % 100); h += st.b[m % 100] ? `<circle cx="${x + 1}" cy="${y + 1}" r=".5" fill="none" stroke="#e0a100" stroke-width=".1"/>` : `<circle cx="${x + 1}" cy="${y + 1}" r=".16" fill="#e0a100" opacity=".9"/>`; }
    svg.innerHTML = h;
  }
  function onBoard(e) {
    if (!st || st.over || busy || st.turn !== st.me) return;
    const svg = root.querySelector('#xq-board'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const mtx = svg.getScreenCTM(); if (!mtx) return;
    const q = pt.matrixTransform(mtx.inverse());
    const x = Math.round(q.x) - 1, y = Math.round(q.y) - 1;
    if (x < 0 || x > 8 || y < 0 || y > 9) return;
    const i = unview(x, y), p = st.b[i];
    if (st.sel != null) {
      const m = st.targets.find(m => m % 100 === i);
      if (m) return doMove(m, true);
    }
    if (p * st.me > 0) {
      st.sel = i; st.targets = legal(st.b, st.me).filter(m => ((m / 100) | 0) === i);
      ctx.sound(st.targets.length ? 'tick' : 'no');
      if (!st.targets.length) ctx.toast('這顆棋子現在不能走');
    } else { st.sel = null; st.targets = []; }
    draw();
  }
  function doMove(m, mine) {
    const f = (m / 100) | 0, t = m % 100, cap = st.b[t];
    st.moves.push({ f, t, cap, p: st.b[f] });
    st.b[t] = st.b[f]; st.b[f] = 0;
    st.sel = null; st.targets = []; st.hintM = null;
    st.quiet = cap ? 0 : st.quiet + 1;
    st.turn = -st.turn;
    st.check = inCheck(st.b, st.turn);
    ctx.sound(cap ? 'cap' : 'stone');
    const L = OPP;
    const replies = legal(st.b, st.turn);
    if (!replies.length) st.over = st.turn === st.me ? 'ai' : 'me';
    else if (st.quiet >= 120 || st.moves.length >= 400) st.over = 'draw';
    draw(); hud();
    if (st.over) return setTimeout(finish, 900);
    if (st.check) { if (mine) ctx.speak('me', '將軍！'); else ctx.speak(L.who, pick(LINES[L.who].check)); }
    else if (cap && !mine && Math.random() < .5) ctx.speak(L.who, pick(LINES[L.who].eat));
    else if (cap && mine && Math.abs(cap) >= N && Math.random() < .6) ctx.speak(L.who, pick(LINES[L.who].lost));
    if (mine) aiTurn();
  }
  function aiTurn() {
    busy = true; hud();
    setTimeout(() => {
      if (!st || st.over) { busy = false; return; }
      const m = bestMove(st.b, -st.me, st.lv);
      busy = false;
      if (m == null) return;
      doMove(m, false);
    }, 350);
  }
  function undo() {
    if (!st || st.over || busy || st.undo <= 0) return;
    let n = 0;
    while (st.moves.length && (n < 2 || st.turn !== st.me)) {
      const mv = st.moves.pop(); st.b[mv.f] = mv.p; st.b[mv.t] = mv.cap; st.turn = -st.turn; n++;
      if (n >= 2 && st.turn === st.me) break;
    }
    if (st.turn !== st.me) return aiTurn();
    st.undo--; st.sel = null; st.targets = []; st.hintM = null; st.check = inCheck(st.b, st.turn);
    ctx.sound('tick'); draw(); hud();
  }
  function hint() {
    if (!st || st.over || busy || st.hint <= 0) return;
    busy = true; hud();
    setTimeout(() => {
      const m = bestMove(st.b, st.me, 'hint'); busy = false;
      if (m == null) return hud();
      st.hint--; st.hintM = m;
      const f = (m / 100) | 0; st.sel = f; st.targets = legal(st.b, st.me).filter(x => ((x / 100) | 0) === f);
      ctx.speak('ru', `建議走${SAY[Math.abs(st.b[f])]}，藍色虛線圈起來的地方。`);
      draw(); hud();
    }, 50);
  }
  function finish() {
    const d = xdata(), today = ctx.today(), k = st.lv, L = OPP;
    if (d.day !== today) { d.day = today; d.dayWins = 0; }
    d.games++;
    let prize = 0, note = '', promo = null;
    const win = st.over === 'me';
    if (win) {
      d.w[k] = (d.w[k] || 0) + 1;
      if (st.mode !== 'practice' && (d.grade == null || k < d.grade)) { promo = { from: d.grade, to: k }; d.grade = k; if (st.mode === 'place') d.skipped = 1; }
      if (!d.cleared[k] && st.mode !== 'practice') { prize = prizeFor(k); d.cleared[k] = 1; }
      else if (d.dayWins < DAY_PRIZE_CAP) { prize = PRACTICE_PRIZE; d.dayWins++; }
      else note = `今天練習已贏 ${DAY_PRIZE_CAP} 盤，銀幣明天再領`;
      d.earned += prize;
      if (!promo) ctx.speak(L.who, pick(LINES[L.who].lose));
    } else if (st.over === 'ai') { d.l[k] = (d.l[k] || 0) + 1; ctx.speak(L.who, pick(LINES[L.who].win)); }
    if (prize) ctx.grant(prize);
    const extra = ctx.onEnd ? ctx.onEnd({ win, lv: k, promo, step: !!(promo && k === 1 && !d.skipped) }) : '';
    ctx.save(); hud();
    const why = st.over === 'draw' ? '雙方很久都沒吃子，算和棋' : st.check ? '將死' : '困斃（沒有棋可以走）';
    // 重要晉級：大東哥出場；一般晉級：小如姐恭喜
    let promoHTML = '';
    if (promo) {
      const big = k === 20 || k === 10 || k === 1 || promo.from == null;
      const host = big ? { who: 'dong', av: 'avdong', n: '大東哥' } : { who: 'ru', av: 'avru', n: '小如姐' };
      const line = k === 1 ? '恭喜！你已經是銀家 1 級棋士，級位檢測全部完成！下一步可以挑戰切磋賽。'
        : promo.from == null ? `恭喜定級！你現在是銀家 ${k} 級，繼續往上挑戰吧！`
        : big ? `太厲害了！升上 ${k} 級，已經是${k <= 10 ? '進階' : '中級'}棋友了！` : `恭喜升上 ${k} 級，下一關是 ${k - 1} 級。`;
      ctx.speak(host.who, line);
      promoHTML = `<div class="xq-promo ${big ? 'big' : ''}"><img src="assets/${host.av}.webp" alt=""><div><b>${host.n}</b><p>${line}</p></div></div>`;
    }
    const title = win ? (promo ? `🎉 晉升 ${k} 級！` : '🎉 你贏了！') : st.over === 'ai' ? '這盤電腦贏了' : '🤝 和棋';
    const nx = nextLv(d);
    const btns = win && st.mode !== 'practice' && d.grade > 1 ? [['look', '看棋盤'], ['menu', '回選單'], ['next', `挑戰 ${nx} 級 ▶`]]
      : win ? [['look', '看棋盤'], ['menu', '回選單']] : [['look', '看棋盤'], ['menu', '回選單'], ['again', '再試一次']];
    intro(`<h2>${title}</h2><p class="m3-big">${why}・共 ${Math.ceil(st.moves.length / 2)} 回合</p>${promoHTML}
      ${prize ? `<p class="go-prize"><i class="coin"></i> +${prize} 銀幣</p>` : ''}${note ? `<p class="label-sm">${note}</p>` : ''}${extra || ''}
      ${!win ? '<p class="label-sm">沒關係，輸了不會降級，想好再挑戰一次。</p>' : ''}
      <p class="label-sm">目前級位：<b>${gradeName(d.grade)}</b></p>`, btns).then(b => {
      if (b === 'next') newGame(nx, st.me, 'rank');
      else if (b === 'again') newGame(k, st.me, st.mode);
      else if (b === 'menu') chooser();
    });
  }
  function newGame(lv, me, mode) {
    const a = aidFor(lv);
    st = { lv, me, mode: mode || 'rank', b: START.slice(), moves: [], turn: 1, over: null, sel: null, targets: [], hintM: null, check: false, quiet: 0, undo: a, hint: a };
    ctx.profile.xqLast = { me };
    draw(); hud();
    ctx.speak(OPP.who, pick(LINES[OPP.who].start));
    if (me < 0) aiTurn();
  }
  function rules() {
    ctx.speak('ru', '我來教你：點自己的棋子，會出現可以走的位置，再點一下就走過去。把對方的將將死就贏了。');
    intro(`<div class="xq-promo"><img src="assets/avru.webp" alt=""><div><b>小如姐</b><p>點自己的棋子，會出現可以走的金色圓點，再點一下就走過去；把對方的「將（帥）」將死就贏。</p></div></div>
      <table class="xq-rules"><tr><td><i class="r">帥</i><i>將</i></td><td>九宮裡一次一格</td></tr><tr><td><i class="r">仕</i><i>士</i></td><td>九宮裡斜走一格</td></tr>
      <tr><td><i class="r">相</i><i>象</i></td><td>走田字、不能過河、塞象眼</td></tr><tr><td><i class="r">傌</i><i>馬</i></td><td>走日字、拐馬腳</td></tr>
      <tr><td><i class="r">俥</i><i>車</i></td><td>直線走、不限格數</td></tr><tr><td><i class="r">炮</i><i>包</i></td><td>直線走、吃子要隔一個子</td></tr>
      <tr><td><i class="r">兵</i><i>卒</i></td><td>往前一格，過河後可左右</td></tr></table>`, [['ok', '知道了']]).then(() => chooser());
  }
  function chooser() {
    const d = xdata(), nx = nextLv(d);
    let me = (ctx.profile.xqLast && ctx.profile.xqLast.me) || 1;
    const ov = root.querySelector('#xq-ov');
    if (!d.seenRules) { d.seenRules = 1; ctx.save(); return rules(); }
    const render = () => {
      const place = PLACE.filter(p => d.grade == null || d.grade > p);
      const cleared = Object.keys(d.cleared).map(Number).sort((a, b) => b - a);
      const done = d.grade === 1;
      const stage = k => 31 - k;                    // 30 級＝第 1 關 … 1 級＝第 30 關
      const passed = d.grade == null ? 0 : stage(d.grade);
      const dots = Array.from({ length: 30 }, (_, i) => { const n = i + 1; return `<i class="${n <= passed ? 'ok' : n === passed + 1 && !done ? 'now' : ''} ${n === 11 || n === 21 ? 'mk' : ''}">${n === passed + 1 && !done ? '▶' : ''}</i>`; }).join('');
      ov.innerHTML = `<div class="m3-card go-card xq-home"><h2>榕樹象棋・級位檢測</h2>
        <div class="xq-grade"><span class="xq-lvbadge big">${d.grade == null ? '—' : d.grade}<small>${d.grade == null ? '' : '級'}</small></span>
          <div><b>${d.grade == null ? '還沒定級' : `目前：銀家 ${d.grade} 級`}</b>
          <small>共 30 關，一關贏一盤就升一級：第 1 關是 30 級，第 30 關是 1 級。已過 ${passed} 關。</small></div></div>
        <div class="xq-track" aria-label="30 關進度">${dots}</div>
        ${done ? '<p class="label-sm"><b>30 關全部完成！</b>切磋賽即將開放。</p>' : `<button class="btn-primary xq-go" data-k="go">第 ${stage(nx)} 關：挑戰 ${nx} 級 ▶<small>對手是 ${nx} 級電腦，贏了升為 ${nx} 級・首勝 +${prizeFor(nx)} 銀幣</small></button>`}
        ${place.length ? `<details class="fold"><summary>已經會下棋？可以跳關定級</summary><div class="xq-place">${place.map(p => { const f = forfeit(d.grade == null ? 30 : d.grade - 1, p); return `<button class="btn-pass" data-place="${p}">跳到第 ${stage(p)} 關（${p} 級）<br><small>跳級券 ${TICKET[p]} 銀幣・放棄前面首勝 ${f} 銀幣</small></button>`; }).join('')}</div><small>每次挑戰用掉一張跳級券；贏了直接升為該級，輸了要再買券。只有一關一關打完、沒跳關的人，能拿到「一步一腳印」勳章。</small></details>` : ''}
        ${cleared.length ? `<details class="fold"><summary>自由練習（已通過的關，不升級）</summary><div class="xq-place">${cleared.slice(0, 30).map(p => `<button class="btn-pass" data-prac="${p}">${p} 級</button>`).join('')}</div><small>練習贏棋 +${PRACTICE_PRIZE} 銀幣（每天前 ${DAY_PRIZE_CAP} 盤）。</small></details>` : ''}
        <div class="go-side"><span>我要</span><button data-me="1" class="${me > 0 ? 'on' : ''}"><b style="color:#c62828">帥</b> 紅（先）</button><button data-me="-1" class="${me < 0 ? 'on' : ''}"><b>將</b> 黑（後）</button></div>
        <div class="row-btns"><button class="btn-pass" data-k="exit">回小鎮</button><button class="btn-pass" data-k="rules">走法說明</button></div></div>`;
      ov.querySelectorAll('[data-me]').forEach(b => b.onclick = () => { me = +b.dataset.me; ctx.profile.xqLast = { me }; ctx.sound('tick'); render(); });
      ov.querySelector('[data-k=exit]').onclick = () => { ov.classList.remove('show'); close(true); };
      ov.querySelector('[data-k=rules]').onclick = () => rules();
      const go = ov.querySelector('[data-k=go]'); if (go) go.onclick = () => { ov.classList.remove('show'); newGame(nx, me, 'rank'); };
      ov.querySelectorAll('[data-place]').forEach(b => b.onclick = () => {
        const p = +b.dataset.place, price = TICKET[p];
        if (ctx.profile.coins < price) { ctx.toast(`跳級券要 ${price} 銀幣，銀幣不夠喔`); return; }
        if (!confirm(`用 ${price} 銀幣買一張跳級券，直接挑戰 ${p} 級？\n贏了升為 ${p} 級，前面關卡的首勝銀幣就領不到了；輸了券會用掉。`)) return;
        if (!ctx.spend || !ctx.spend(price)) return;
        ctx.save();
        ov.classList.remove('show'); newGame(p, me, 'place');
      });
      ov.querySelectorAll('[data-prac]').forEach(b => b.onclick = () => { ov.classList.remove('show'); newGame(+b.dataset.prac, me, 'practice'); });
    };
    render(); ov.classList.add('show');
  }
  function intro(html, btns) {
    return new Promise(res => {
      const ov = root.querySelector('#xq-ov');
      ov.innerHTML = `<div class="m3-card">${html}<div class="row-btns">${btns.map(([k, t], i) => `<button class="${i === btns.length - 1 ? 'btn-primary' : 'btn-pass'}" data-k="${k}">${esc(t)}</button>`).join('')}</div></div>`;
      ov.classList.add('show');
      ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { ov.classList.remove('show'); res(b.dataset.k); });
    });
  }
  function close(force) {
    if (!force && st && st.moves.length && !st.over && !confirm('這盤還沒下完，離開的話不算輸贏。確定要回小鎮嗎？')) return;
    root.classList.remove('show'); root.querySelector('#xq-ov').classList.remove('show');
    st = null; busy = false;
    ctx.onExit && ctx.onExit();
  }
  function open(c) {
    ctx = c; ensureRoot(); root.classList.add('show');
    xdata();
    st = { lv: 30, me: 1, mode: 'rank', b: START.slice(), moves: [], turn: 1, over: null, sel: null, targets: [], undo: 0, hint: 0, check: false, quiet: 0 };
    draw(); hud(); chooser();
  }
  window.YJXiangqi = { open, close, _ai: { legal, bestMove, inCheck, START, pseudo, cfgFor }, _st: () => st };
})();
