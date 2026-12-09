// ================= v48 榕樹象棋（銀家自行開發；中國象棋標準規則，含飛將、困斃判負） =================
(function () {
  // 棋盤 10 列 × 9 行，index = r*9+c；r=0 在上方（黑方），r=9 在下方（紅方）
  // 棋子：紅方正數、黑方負數　1 帥將 2 仕士 3 相象 4 傌馬 5 俥車 6 炮包 7 兵卒
  const K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;
  const NAME = { 1: ['帥', '將'], 2: ['仕', '士'], 3: ['相', '象'], 4: ['傌', '馬'], 5: ['俥', '車'], 6: ['炮', '包'], 7: ['兵', '卒'] };
  const SAY = { 1: '帥', 2: '士', 3: '象', 4: '馬', 5: '車', 6: '炮', 7: '兵' };
  const VAL = [0, 6000, 120, 120, 270, 600, 285, 30];
  const LV = {
    easy: { name: '輕鬆', who: 'ru', av: 'avru', opp: '小如姐', prize: 10, undo: 99, hint: 99, desc: '會讓你，適合剛開始' },
    normal: { name: '標準', who: 'dong', av: 'avdong', opp: '大東哥', prize: 20, undo: 3, hint: 3, desc: '會吃子也會防守' },
    hard: { name: '高手', who: 'li', av: 'av05m', opp: '李伯伯', prize: 40, undo: 1, hint: 1, desc: '會多想好幾步' },
  };
  const DAY_PRIZE_CAP = 10;
  const LINES = {
    ru: { start: ['我們慢慢下，想清楚再走。', '準備好了嗎？不急喔。'], check: ['將軍喔，小心你的帥。'], eat: ['這個子我吃了喔。'], lost: ['哎呀，被你吃掉了，下得好。'], win: ['我贏了這盤，你下得很好，再來一盤吧。'], lose: ['你贏了！下得真好。', '恭喜你，這盤很漂亮。'] },
    dong: { start: ['來吧，楚河漢界見真章！', '象棋我可是很認真的喔！'], check: ['將軍！嘿嘿！', '將軍～小心喔！'], eat: ['吃！謝謝招待！', '這個我收下啦！'], lost: ['欸欸欸，我的子！', '被吃了，我要扳回來！'], win: ['耶！這盤我贏啦，再來一盤！'], lose: ['哇，您太強了，我輸得心服口服！', '厲害厲害，我要回去練練！'] },
    li: { start: ['年輕時我在公園下過不少棋，來吧。', '下棋要看全盤，慢慢來。'], check: ['將軍。', '將你一軍。'], eat: ['這子，我收了。'], lost: ['嗯，這步走得好。'], win: ['承讓了，再來一盤？'], lose: ['好棋！老夫佩服。', '後生可畏，下得好。'] },
  };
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
    const cfg = { easy: { d: 1, ms: 300, noise: 140 }, normal: { d: 3, ms: 900, noise: 12 }, hard: { d: 5, ms: 1800, noise: 0 } }[lv] || { d: 2, ms: 600, noise: 0 };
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
    if (!p.xq || typeof p.xq !== 'object') p.xq = { w: {}, l: {}, d: 0, games: 0, day: '', dayWins: 0, earned: 0 };
    return p.xq;
  }

  // ---------- 畫面 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'scr-xq'; root.className = 'm3-scr go-scr xq-scr';
    root.innerHTML = `<div class="m3-top go-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0" id="xq-logo"><button class="m3-back" id="xq-back">← 樂活小鎮</button><div class="m3-title go-title">帥 榕樹象棋</div><div class="m3-coins" id="xq-coins"></div><button class="m3-set" id="xq-set" aria-label="象棋設定">⚙</button></div>
      <div class="go-hud" id="xq-hud"></div>
      <div class="go-board-wrap"><svg class="go-board xq-board" id="xq-board" viewBox="0 0 10 11" role="img" aria-label="象棋棋盤"></svg></div>
      <div class="go-tools"><button class="btn-pass" id="xq-undo">↩ 悔棋</button><button class="btn-pass" id="xq-hint">💡 提示</button><button class="btn-pass" id="xq-menu">☰ 換對手</button></div>
      <div class="m3-ov" id="xq-ov"></div>`;
    document.body.appendChild(root);
    root.querySelector('#xq-back').onclick = () => close();
    root.querySelector('#xq-logo').onclick = e => { e.stopPropagation(); close(); };
    root.querySelector('#xq-set').onclick = () => ctx.settings && ctx.settings();
    root.querySelector('#xq-undo').onclick = undo;
    root.querySelector('#xq-hint').onclick = hint;
    root.querySelector('#xq-menu').onclick = () => { if (st && st.moves.length && !st.over && !confirm('這盤還沒下完，確定要換對手、重新開始嗎？')) return; chooser(); };
    root.querySelector('#xq-board').addEventListener('click', onBoard);
    return root;
  }
  // 玩家永遠在下方：玩家執黑時把棋盤上下左右翻過來畫
  const view = i => st.me > 0 ? [cc(i), rr(i)] : [8 - cc(i), 9 - rr(i)];
  const unview = (x, y) => st.me > 0 ? y * 9 + x : (9 - y) * 9 + (8 - x);
  function hud() {
    const L = LV[st.lv];
    const turn = st.over ? (st.over === 'me' ? '🎉 你贏了' : st.over === 'ai' ? `${L.opp}贏了` : '和棋') : st.turn === st.me ? (st.check ? '⚠ 被將軍了！' : `輪到你（${st.me > 0 ? '紅' : '黑'}方）`) : `${L.opp}思考中…`;
    root.querySelector('#xq-hud').innerHTML = `<div class="go-opp"><img src="assets/${L.av}.webp" alt=""><div><b>${L.opp}</b><small>${L.name}・執${st.me > 0 ? '黑' : '紅'}</small></div></div>
      <div class="go-turn ${st.turn === st.me && !st.over ? 'me' : ''} ${st.check && st.turn === st.me && !st.over ? 'warn' : ''}">${turn}</div>`;
    root.querySelector('#xq-coins').innerHTML = `<i class="coin"></i>${ctx.profile.coins}`;
    const u = root.querySelector('#xq-undo'), h = root.querySelector('#xq-hint');
    u.textContent = L.undo >= 99 ? '↩ 悔棋' : `↩ 悔棋 ×${st.undo}`;
    h.textContent = L.hint >= 99 ? '💡 提示' : `💡 提示 ×${st.hint}`;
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
      h += `<g transform="translate(${x + 1} ${y + 1})${sel ? ' scale(1.12)' : ''}"><circle r=".45" fill="${sel ? '#fff3b0' : '#fdf1d6'}" stroke="${chk ? '#e53935' : red ? '#b71c1c' : '#222'}" stroke-width="${chk ? .1 : .06}"/><circle r=".37" fill="none" stroke="${red ? '#c62828' : '#333'}" stroke-width=".025"/>
        <text y=".2" font-size=".56" text-anchor="middle" font-weight="900" font-family="'Noto Serif TC','Noto Sans TC',serif" fill="${red ? '#c62828' : '#1a1a1a'}">${NAME[Math.abs(p)][red ? 0 : 1]}</text></g>`;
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
    const L = LV[st.lv];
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
      const m = bestMove(st.b, st.me, 'normal'); busy = false;
      if (m == null) return hud();
      st.hint--; st.hintM = m;
      const f = (m / 100) | 0; st.sel = f; st.targets = legal(st.b, st.me).filter(x => ((x / 100) | 0) === f);
      ctx.speak('ru', `建議走${SAY[Math.abs(st.b[f])]}，藍色虛線圈起來的地方。`);
      draw(); hud();
    }, 50);
  }
  function finish() {
    const L = LV[st.lv], d = xdata(), today = ctx.today();
    if (d.day !== today) { d.day = today; d.dayWins = 0; }
    d.games = (d.games || 0) + 1;
    let prize = 0, note = '';
    if (st.over === 'me') {
      d.w[st.lv] = (d.w[st.lv] || 0) + 1;
      if (d.dayWins < DAY_PRIZE_CAP) { prize = L.prize; d.dayWins++; d.earned = (d.earned || 0) + prize; }
      else note = `今天已贏 ${DAY_PRIZE_CAP} 盤，銀幣明天再領`;
      ctx.speak(L.who, pick(LINES[L.who].lose));
    } else if (st.over === 'ai') { d.l[st.lv] = (d.l[st.lv] || 0) + 1; ctx.speak(L.who, pick(LINES[L.who].win)); }
    else d.d = (d.d || 0) + 1;
    if (prize) ctx.grant(prize);
    const extra = ctx.onEnd ? ctx.onEnd({ win: st.over === 'me', lv: st.lv }) : '';
    ctx.save(); hud();
    const why = st.over === 'draw' ? '雙方很久都沒吃子，算和棋' : st.check ? '將死' : '困斃（沒有棋可以走）';
    const title = st.over === 'me' ? '🎉 你贏了！' : st.over === 'ai' ? `${L.opp}贏了這盤` : '🤝 和棋';
    intro(`<h2>${title}</h2><p class="m3-big">${why}・共 ${Math.ceil(st.moves.length / 2)} 回合</p>
      ${prize ? `<p class="go-prize"><i class="coin"></i> +${prize} 銀幣</p>` : ''}${note ? `<p class="label-sm">${note}</p>` : ''}${extra || ''}
      <p class="label-sm">戰績（${L.name}）：贏 ${d.w[st.lv] || 0} 盤・輸 ${d.l[st.lv] || 0} 盤</p>`,
      [['look', '看棋盤'], ['menu', '換對手'], ['again', '再來一盤']]).then(k => {
      if (k === 'again') newGame(st.lv, -st.me);
      else if (k === 'menu') chooser();
    });
  }
  function newGame(lv, me) {
    const L = LV[lv];
    st = { lv, me, b: START.slice(), moves: [], turn: 1, over: null, sel: null, targets: [], hintM: null, check: false, quiet: 0, undo: L.undo, hint: L.hint };
    ctx.profile.xqLast = { lv, me };
    draw(); hud();
    ctx.speak(L.who, pick(LINES[L.who].start));
    if (me < 0) aiTurn();
  }
  function chooser() {
    const last = ctx.profile.xqLast || { lv: 'easy', me: 1 }, d = xdata();
    let lv = last.lv, me = last.me;
    const ov = root.querySelector('#xq-ov');
    const render = () => {
      ov.innerHTML = `<div class="m3-card go-card"><h2>帥 榕樹象棋</h2><p class="label-sm">點自己的棋子，會出現可以走的位置，再點一下就走過去。把對方的將（帥）將死就贏。</p>
        <div class="go-pick">${Object.entries(LV).map(([k, L]) => `<button data-lv="${k}" class="${lv === k ? 'on' : ''}"><img src="assets/${L.av}.webp" alt=""><b>${L.opp}</b><small>${L.name}・${L.desc}</small><small class="go-pz">贏了 +${L.prize}・已贏 ${d.w[k] || 0} 盤</small></button>`).join('')}</div>
        <div class="go-side"><span>我要</span><button data-me="1" class="${me > 0 ? 'on' : ''}"><b style="color:#c62828">帥</b> 紅方（先走）</button><button data-me="-1" class="${me < 0 ? 'on' : ''}"><b>將</b> 黑方（後走）</button></div>
        <div class="row-btns"><button class="btn-pass" data-k="exit">回小鎮</button><button class="btn-primary" data-k="go">開始 ▶</button></div></div>`;
      ov.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { lv = b.dataset.lv; ctx.sound('tick'); render(); });
      ov.querySelectorAll('[data-me]').forEach(b => b.onclick = () => { me = +b.dataset.me; ctx.sound('tick'); render(); });
      ov.querySelector('[data-k=exit]').onclick = () => { ov.classList.remove('show'); close(true); };
      ov.querySelector('[data-k=go]').onclick = () => { ov.classList.remove('show'); newGame(lv, me); };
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
    st = { lv: 'easy', me: 1, b: START.slice(), moves: [], turn: 1, over: null, sel: null, targets: [], undo: 0, hint: 0, check: false, quiet: 0 };
    draw(); hud(); chooser();
  }
  window.YJXiangqi = { open, close, _ai: { legal, bestMove, inCheck, START, pseudo }, _st: () => st };
})();
