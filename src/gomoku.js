// ================= v44 五子棋（銀家自行開發；規則：自由五子棋，連成五子以上即勝） =================
(function () {
  let N = 11;                         // 預設 11 路（格子大）；設定可改 13 路
  const LV = {
    easy: { name: '輕鬆', who: 'ru', av: 'avru', opp: '小如姐', prize: 10, undo: 99, hint: 99, desc: '會讓你，適合剛開始' },
    normal: { name: '標準', who: 'dong', av: 'avdong', opp: '大東哥', prize: 20, undo: 3, hint: 3, desc: '會攻也會守' },
    hard: { name: '高手', who: 'li', av: 'av05m', opp: '李伯伯', prize: 40, undo: 1, hint: 1, desc: '會多想兩步' },
  };
  const DAY_PRIZE_CAP = 5;            // 每天前 5 盤勝利有銀幣
  const LINES = {
    ru: { start: ['我們慢慢下，不急喔。', '準備好了嗎？你先想想看。'], block: ['這裡我先擋一下喔。', '差一點就讓你連起來了。'], warn: ['小心喔，我這邊快連起來了。'], win: ['我贏了這盤，你下得很好，再來一盤吧。'], lose: ['你贏了！下得真好。', '恭喜你，這盤很漂亮。'] },
    dong: { start: ['來吧，看誰先連五個！', '五子棋我可是很認真的喔！'], block: ['欸欸欸，被我發現了，擋！', '想偷連？沒那麼容易！'], warn: ['嘿嘿，我這排要來了喔～'], win: ['耶！這盤我贏啦，再來一盤！'], lose: ['哇，您太強了，我輸得心服口服！', '厲害厲害，我要回去練練！'] },
    li: { start: ['年輕時我在公園下過不少棋，來吧。', '下棋要看全盤，慢慢來。'], block: ['這步，我得堵住。', '嗯，看到了，擋。'], warn: ['注意我這一排。'], win: ['承讓了，再來一盤？'], lose: ['好棋！老夫佩服。', '後生可畏，下得好。'] },
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  let ctx = null, root = null, st = null, busy = false;

  // ---------- 規則 ----------
  const inB = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  function fiveAt(b, x, y) {          // 回傳連成的格子（含本子），沒有則 null
    const c = b[y][x]; if (!c) return null;
    for (const [dx, dy] of DIRS) {
      const line = [[x, y]];
      for (let s = 1; inB(x + dx * s, y + dy * s) && b[y + dy * s][x + dx * s] === c; s++) line.push([x + dx * s, y + dy * s]);
      for (let s = 1; inB(x - dx * s, y - dy * s) && b[y - dy * s][x - dx * s] === c; s++) line.unshift([x - dx * s, y - dy * s]);
      if (line.length >= 5) return line;
    }
    return null;
  }

  // ---------- 電腦：五元組評分（每個包含此點的 5 格窗，依我方/對方子數計分） ----------
  const TUP_ME = [7, 35, 800, 15000, 800000];
  const TUP_OP = [7, 15, 400, 1800, 100000];
  function pointScore(b, x, y, me, wDef = 1) {
    const op = 3 - me; let sc = 0;
    for (const [dx, dy] of DIRS) {
      for (let k = -4; k <= 0; k++) {
        let m = 0, o = 0, ok = true;
        for (let s = 0; s < 5; s++) {
          const xx = x + dx * (k + s), yy = y + dy * (k + s);
          if (!inB(xx, yy)) { ok = false; break; }
          const v = b[yy][xx]; if (v === me) m++; else if (v === op) o++;
        }
        if (!ok) continue;
        if (m && o) continue;
        if (!m && !o) sc += TUP_ME[0];
        else if (m) sc += TUP_ME[m];
        else sc += TUP_OP[o] * wDef;
      }
    }
    return sc;
  }
  function candidates(b) {
    const out = [], seen = new Set();
    let any = false;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (b[y][x]) {
      any = true;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy, k = yy * N + xx;
        if (inB(xx, yy) && !b[yy][xx] && !seen.has(k)) { seen.add(k); out.push([xx, yy]); }
      }
    }
    if (!any) out.push([N >> 1, N >> 1]);
    return out;
  }
  function ranked(b, me, wDef = 1) {
    return candidates(b).map(([x, y]) => ({ x, y, s: pointScore(b, x, y, me, wDef) + Math.random() })).sort((a, c) => c.s - a.s);
  }
  function bestMove(b, me, lv) {
    const op = 3 - me;
    const mine = ranked(b, me);
    if (lv === 'easy') {
      // 自己能連五一定下；對方的「四」大多會擋，但偶爾漏看，讓長輩有機會贏
      const win = mine.find(m => { b[m.y][m.x] = me; const f = fiveAt(b, m.x, m.y); b[m.y][m.x] = 0; return f; });
      if (win) return win;
      const theirs = ranked(b, op);
      const must = theirs.find(m => { b[m.y][m.x] = op; const f = fiveAt(b, m.x, m.y); b[m.y][m.x] = 0; return f; });
      if (must && Math.random() < 0.9) return must;
      const soft = ranked(b, me, 0.6);
      return soft[Math.min(soft.length - 1, Math.floor(Math.random() * 3))];
    }
    if (lv === 'normal') return mine[0];
    // 高手：α-β 搜尋 3 層（每層只看最好的 8 個點），盤面用全部五元組評分
    const win = mine.find(m => { b[m.y][m.x] = me; const f = fiveAt(b, m.x, m.y); b[m.y][m.x] = 0; return f; });
    if (win) return win;
    const theirs = ranked(b, op);
    const must = theirs.find(m => { b[m.y][m.x] = op; const f = fiveAt(b, m.x, m.y); b[m.y][m.x] = 0; return f; });
    if (must) return must;
    let best = mine[0], alpha = -Infinity;
    for (const m of mine.slice(0, 8)) {
      b[m.y][m.x] = me;
      const v = -negamax(b, op, 2, -Infinity, -alpha);
      b[m.y][m.x] = 0;
      if (v > alpha) { alpha = v; best = m; }
    }
    return best;
  }
  const W = [0, 35, 800, 15000, 800000];
  function evalBoard(b, side) {      // 站在 side 的角度
    let sc = 0;
    for (const [dx, dy] of DIRS) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ex = x + dx * 4, ey = y + dy * 4; if (!inB(ex, ey)) continue;
      let m = 0, o = 0;
      for (let s = 0; s < 5; s++) { const v = b[y + dy * s][x + dx * s]; if (v === side) m++; else if (v) o++; }
      if (m && !o) sc += W[m] * 1.1; else if (o && !m) sc -= W[o];
    }
    return sc;
  }
  function negamax(b, side, depth, alpha, beta) {
    if (depth === 0) return evalBoard(b, side);
    const ms = ranked(b, side).slice(0, 8);
    if (!ms.length) return 0;
    for (const m of ms) {
      b[m.y][m.x] = side;
      let v;
      if (fiveAt(b, m.x, m.y)) v = 1e9 + depth;
      else v = -negamax(b, 3 - side, depth - 1, -beta, -alpha);
      b[m.y][m.x] = 0;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return alpha;
  }
  const threat = (b, who) => ranked(b, who)[0] || { s: 0 };   // 用來判斷「快連起來」

  // ---------- 資料 ----------
  function gdata() {
    const p = ctx.profile;
    if (!p.go || typeof p.go !== 'object') p.go = { w: {}, l: {}, games: 0, day: '', dayWins: 0, earned: 0 };
    return p.go;
  }

  // ---------- 畫面 ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div'); root.id = 'scr-go'; root.className = 'm3-scr go-scr';
    root.innerHTML = `<div class="m3-top go-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0" id="go-logo"><button class="m3-back" id="go-back">← 樂活小鎮</button><div class="m3-title go-title">⚫ 五子棋</div><div class="m3-coins" id="go-coins"></div><button class="m3-set" id="go-set" aria-label="五子棋設定">⚙</button></div>
      <div class="go-hud" id="go-hud"></div>
      <div class="go-board-wrap"><svg class="go-board" id="go-board" viewBox="0 0 12 12" role="img" aria-label="五子棋棋盤"></svg></div>
      <div class="go-tools"><button class="btn-pass" id="go-undo">↩ 悔棋</button><button class="btn-pass" id="go-hint">💡 提示</button><button class="btn-pass" id="go-menu" hidden>☰ 選單</button><button class="btn-primary" id="go-put" disabled>✔ 下這裡</button><button class="btn-pass" id="go-eb" hidden></button><button class="btn-primary" id="go-ea" hidden></button></div>
      <div class="m3-ov" id="go-ov"></div>`;
    document.body.appendChild(root);
    const ON = () => st && st.mode === 'online';
    root.querySelector('#go-back').onclick = () => ON() ? st.on.exit() : backFn();
    root.querySelector('#go-logo').onclick = e => { e.stopPropagation(); if (ON()) st.on.home(); else close(); };
    root.querySelector('#go-eb').onclick = () => st && st.endFn && st.endFn(st.endBtns[0][0]);
    root.querySelector('#go-ea').onclick = () => st && st.endFn && st.endFn(st.endBtns[st.endBtns.length - 1][0]);
    root.querySelector('#go-set').onclick = () => showSet();
    root.querySelector('#go-undo').onclick = () => ON() ? st.on.undo() : undo();
    root.querySelector('#go-hint').onclick = () => ON() ? st.on.emote() : hint();
    root.querySelector('#go-menu').onclick = () => ON() && st.on.menu();
    root.querySelector('#go-put').onclick = () => { if (st && st.pend) place(st.pend[0], st.pend[1]); };
    root.querySelector('#go-board').addEventListener('click', onBoard);
    return root;
  }
  let backFn = () => close();
  function setBack(label, fn) { backFn = fn; root.querySelector('#go-back').textContent = label; }
  function endBar() {          // 本盤結束後：底部工具列換成「上一層／繼續」，關掉結果卡也不會卡住
    const on = !!(st && st.over && st.endBtns && st.mode !== 'online');
    const eb = root.querySelector('#go-eb'), ea = root.querySelector('#go-ea');
    ['#go-undo', '#go-hint', '#go-put'].forEach(q => { if (on) root.querySelector(q).hidden = true; });
    eb.hidden = !on || st.endBtns.length < 2; ea.hidden = !on;
    if (on) { eb.textContent = '← ' + st.endBtns[0][1]; ea.textContent = st.endBtns[st.endBtns.length - 1][1]; }
  }
  const opt = () => Object.assign({ tap2: true, size: 11 }, ctx.profile.goOpt || {});
  function hudOnline() {
    const o = st.on, col = v => v === 1 ? '黑' : '白';
    let turn;
    if (o.waiting) turn = '等對手入座…';
    else if (st.over) turn = st.ovText || '本盤結束';
    else if (st.spec) turn = `${col(st.turn)}子下`;
    else turn = st.turn === st.me ? `輪到你下${col(st.me)}子` : `等${esc(o.oppName || '對方')}下棋…`;
    root.querySelector('#go-hud').innerHTML = `<div class="go-opp"><img src="${o.oppAv || 'assets/av02m.webp'}" alt=""><div><b>${esc(o.oppName || '等待對手')}</b><small>${o.sub || ''}</small></div></div>
      <div class="go-turn ${!st.spec && st.turn === st.me && !st.over ? 'me' : ''}">${turn}${o.clock ? `<small class="bm-clock">${o.clock}</small>` : ''}</div>`;
    root.querySelector('#go-coins').innerHTML = `<i class="coin"></i>${ctx.profile.coins}`;
    const u = root.querySelector('#go-undo'), h = root.querySelector('#go-hint'), mn = root.querySelector('#go-menu'), p = root.querySelector('#go-put');
    u.textContent = '↩ 悔棋'; h.textContent = '😊 表情'; mn.hidden = false; mn.textContent = st.spec ? '🚪 離開旁觀' : '☰ 選單';
    u.hidden = !!st.spec || !!o.waiting; h.hidden = !!st.spec || !!o.waiting;
    u.disabled = !!st.over || !st.moves.some(m => m[2] === st.me) || !o.canUndo || !o.canUndo();
    h.disabled = false;
    const myTurn = !st.spec && !st.over && st.turn === st.me;
    p.disabled = !myTurn || !st.pend; p.hidden = st.spec || !opt().tap2;
    if (st.over) { u.hidden = true; h.hidden = true; p.hidden = true; mn.textContent = st.spec ? '🚪 離開旁觀' : '▶ 再來一盤／回棋館'; }
    root.querySelector('#go-eb').hidden = true; root.querySelector('#go-ea').hidden = true;
  }
  function hud() {
    if (st && st.mode === 'online') return hudOnline();
    root.querySelector('#go-menu').hidden = true;
    const L = LV[st.lv], mine = st.me === 1 ? '黑' : '白';
    const turn = st.over ? (st.over === 'me' ? '🎉 你贏了' : st.over === 'ai' ? `${L.opp}贏了` : '平手') : st.turn === st.me ? `輪到你下${mine}子` : `${L.opp}思考中…`;
    root.querySelector('#go-hud').innerHTML = `<div class="go-opp"><img src="assets/${L.av}.webp" alt=""><div><b>${L.opp}</b><small>${L.name}・執${st.me === 1 ? '白' : '黑'}</small></div></div>
      <div class="go-turn ${st.turn === st.me && !st.over ? 'me' : ''}">${turn}</div>`;
    root.querySelector('#go-coins').innerHTML = `<i class="coin"></i>${ctx.profile.coins}`;
    const u = root.querySelector('#go-undo'), h = root.querySelector('#go-hint');
    u.textContent = L.undo >= 99 ? '↩ 悔棋' : `↩ 悔棋 ×${st.undo}`;
    h.textContent = L.hint >= 99 ? '💡 提示' : `💡 提示 ×${st.hint}`;
    const myTurn = !st.over && st.turn === st.me && !busy;
    u.disabled = !myTurn || st.undo <= 0 || st.moves.length < 2;
    h.disabled = !myTurn || st.hint <= 0;
    const p = root.querySelector('#go-put'); p.disabled = !myTurn || !st.pend; p.hidden = !opt().tap2;
    u.hidden = false; h.hidden = false; endBar();
  }
  function draw() {
    const svg = root.querySelector('#go-board');
    const m = .42;  // 四周只留 0.58 格
    svg.setAttribute('viewBox', `${m} ${m} ${N + 1 - 2 * m} ${N + 1 - 2 * m}`);
    let h = `<defs><radialGradient id="gsB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#7a7a7a"/><stop offset=".35" stop-color="#2b2b2b"/><stop offset="1" stop-color="#050505"/></radialGradient>
      <radialGradient id="gsW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f1efe6"/><stop offset="1" stop-color="#bdb8a8"/></radialGradient>
      <linearGradient id="gbd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0cf8c"/><stop offset="1" stop-color="#ddb36a"/></linearGradient></defs>`;
    h += `<rect x="${m}" y="${m}" width="${N + 1 - 2 * m}" height="${N + 1 - 2 * m}" rx=".22" fill="url(#gbd)"/>`;
    for (let i = 1; i <= N; i++) h += `<line x1="1" y1="${i}" x2="${N}" y2="${i}" stroke="#6b4a1a" stroke-width=".035"/><line x1="${i}" y1="1" x2="${i}" y2="${N}" stroke="#6b4a1a" stroke-width=".035"/>`;
    const a = N >= 13 ? 4 : 3, c = (N + 1) / 2, z = N + 1 - a;
    [[a, a], [z, a], [c, c], [a, z], [z, z]].forEach(([x, y]) => { h += `<circle cx="${x}" cy="${y}" r=".1" fill="#6b4a1a"/>`; });
    const stone = (x, y, v, extra = '') => `<g ${extra}><circle cx="${x + 1.04}" cy="${y + 1.07}" r=".46" fill="rgba(60,35,5,.35)"/><circle cx="${x + 1}" cy="${y + 1}" r=".46" fill="url(#gs${v === 1 ? 'B' : 'W'})" stroke="${v === 1 ? '#000' : '#a8a493'}" stroke-width=".02"/></g>`;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = st.b[y][x]; if (v) h += stone(x, y, v); }
    const last = st.moves[st.moves.length - 1];
    if (last) h += `<circle cx="${last[0] + 1}" cy="${last[1] + 1}" r=".12" fill="#e53935"/>`;
    if (st.hintAt) h += `<circle class="go-hintc" cx="${st.hintAt[0] + 1}" cy="${st.hintAt[1] + 1}" r=".48" fill="none" stroke="#2e7d32" stroke-width=".09" stroke-dasharray=".18 .1"/>`;
    if (st.pend) h += stone(st.pend[0], st.pend[1], st.me, 'opacity=".55"') + `<circle cx="${st.pend[0] + 1}" cy="${st.pend[1] + 1}" r=".48" fill="none" stroke="#e0a100" stroke-width=".08"/>`;
    if (st.winLine) { const p0 = st.winLine[0], p1 = st.winLine[st.winLine.length - 1]; h += `<line x1="${p0[0] + 1}" y1="${p0[1] + 1}" x2="${p1[0] + 1}" y2="${p1[1] + 1}" stroke="#e53935" stroke-width=".14" stroke-linecap="round" opacity=".85"/>`; }
    svg.innerHTML = h;
  }
  function onBoard(e) {
    if (!st || st.over || busy || st.spec || st.turn !== st.me) return;
    const svg = root.querySelector('#go-board'), r = svg.getBoundingClientRect();
    // 支援整頁旋轉（強制橫向時）：用 SVG 的座標轉換
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM(); if (!m) return;
    const q = pt.matrixTransform(m.inverse());
    const x = Math.round(q.x) - 1, y = Math.round(q.y) - 1;
    if (!inB(x, y) || Math.abs(q.x - (x + 1)) > .48 || Math.abs(q.y - (y + 1)) > .48) return;
    if (st.b[y][x]) { ctx.sound('no'); return; }
    if (!opt().tap2 || (st.pend && st.pend[0] === x && st.pend[1] === y)) return place(x, y);
    st.pend = [x, y]; ctx.sound('tick'); draw(); hud();
  }
  function place(x, y) {
    if (!st || st.over || st.b[y][x]) return;
    st.pend = null; st.hintAt = null;
    put(x, y, st.me);
    if (st.mode === 'online') return st.on.onMove(y * N + x);
    if (!st.over) aiTurn();
  }
  function put(x, y, c, quiet) {
    st.b[y][x] = c; st.moves.push([x, y, c]); st.turn = 3 - c;
    if (!quiet) ctx.sound('stone');
    const f = fiveAt(st.b, x, y);
    if (f) { st.winLine = f; st.over = c === st.me ? 'me' : 'ai'; }
    else if (st.moves.length >= N * N) st.over = 'draw';
    if (st.mode === 'online') {
      if (st.over) { const w = st.over === 'draw' ? 0 : c; st.over = 'end'; st.on.onEnd && st.on.onEnd(w, st.winLine ? '連成五子' : '棋盤下滿'); }
      if (!quiet) { draw(); hud(); }
      return;
    }
    draw(); hud();
    if (st.over) setTimeout(finish, 700);
  }
  function aiTurn() {
    busy = true; hud();
    const L = LV[st.lv], ai = 3 - st.me;
    setTimeout(() => {
      if (!st || st.over) { busy = false; return; }
      const myThreat = threat(st.b, st.me).s;      // 玩家下一步若能連四/活三，電腦擋到時說一句
      const m = bestMove(st.b, ai, st.lv);
      busy = false;
      put(m.x, m.y, ai);
      if (st.over) return;
      const now = threat(st.b, ai).s;
      if (myThreat >= 100000 && Math.random() < .7) ctx.speak(L.who, pick(LINES[L.who].block));
      else if (now >= 800000 && Math.random() < .5) ctx.speak(L.who, pick(LINES[L.who].warn));
    }, st.lv === 'hard' ? 650 : 500);
  }
  function undo() {
    if (!st || st.over || busy || st.undo <= 0 || st.moves.length < 2) return;
    for (let i = 0; i < 2 && st.moves.length; i++) { const [x, y] = st.moves.pop(); st.b[y][x] = 0; }
    if (st.moves.length && st.moves[st.moves.length - 1][2] === st.me) { const [x, y] = st.moves.pop(); st.b[y][x] = 0; }
    st.turn = st.me; st.undo--; st.pend = null; st.hintAt = null; st.usedUndo = true;
    ctx.sound('tick'); draw(); hud();
  }
  function hint() {
    if (!st || st.over || busy || st.hint <= 0) return;
    const m = bestMove(st.b, st.me, 'normal');
    st.hint--; st.hintAt = [m.x, m.y]; st.pend = opt().tap2 ? [m.x, m.y] : null;
    ctx.speak('ru', '綠色虛線圈起來的地方，是建議你下的位置。');
    draw(); hud();
  }
  function finish() {
    const L = LV[st.lv], d = gdata(), today = ctx.today();
    if (d.day !== today) { d.day = today; d.dayWins = 0; }
    d.games = (d.games || 0) + 1;
    let prize = 0, note = '';
    if (st.over === 'me') {
      d.w[st.lv] = (d.w[st.lv] || 0) + 1;
      if (d.dayWins < DAY_PRIZE_CAP) { prize = L.prize; d.dayWins++; d.earned = (d.earned || 0) + prize; }
      else note = `今天已贏 ${DAY_PRIZE_CAP} 盤，銀幣明天再領`;
      ctx.speak(L.who, pick(LINES[L.who].lose));
    } else if (st.over === 'ai') { d.l[st.lv] = (d.l[st.lv] || 0) + 1; ctx.speak(L.who, pick(LINES[L.who].win)); }
    if (prize) ctx.grant(prize);
    const extra = ctx.onEnd ? ctx.onEnd({ win: st.over === 'me', lv: st.lv, moves: st.moves.length }) : '';
    ctx.save(); hud();
    const title = st.over === 'me' ? '🎉 你贏了！' : st.over === 'ai' ? `${L.opp}贏了這盤` : '平手';
    intro(`<h2>${title}</h2><p class="m3-big">這盤下了 ${Math.ceil(st.moves.length / 2)} 手</p>
      ${prize ? `<p class="go-prize"><i class="coin"></i> +${prize} 銀幣</p>` : ''}${note ? `<p class="label-sm">${note}</p>` : ''}${extra || ''}
      <p class="label-sm">戰績（${L.name}）：贏 ${d.w[st.lv] || 0} 盤・輸 ${d.l[st.lv] || 0} 盤</p>`,
      st.endBtns = [['menu', '換對手'], ['again', '再來一盤']], true).then(k => st.endFn(k));
    st.endFn = k => {
      if (k === 'again') newGame(st.lv, st.me === 1 ? 2 : 1);   // 再來一盤：先後手輪流
      else if (k === 'menu') chooser();
      else hud();                                                // 看棋盤：工具列換成「換對手／再來一盤」
    };
  }
  function newGame(lv, me) {
    const L = LV[lv];
    N = opt().size === 13 ? 13 : 11;
    st = { lv, me, b: Array.from({ length: N }, () => Array(N).fill(0)), moves: [], turn: 1, over: null, pend: null, hintAt: null, winLine: null, undo: L.undo, hint: L.hint };
    ctx.profile.goLast = { lv, me };
    setBack('← 換對手', () => { if (st && st.moves.length && !st.over && !confirm('這盤還沒下完，換對手的話這盤不算。確定嗎？')) return; chooser(); });
    draw(); hud();
    ctx.speak(L.who, pick(LINES[L.who].start));
    if (me === 2) aiTurn();
  }
  function chooser() {
    const last = ctx.profile.goLast || { lv: 'easy', me: 1 };
    const d = gdata();
    let lv = last.lv, me = last.me;
    const ov = root.querySelector('#go-ov');
    setBack('← 樂活小鎮', () => { ov.classList.remove('show'); close(true); });
    const render = () => {
      ov.innerHTML = `<div class="m3-card go-card"><h2>⚫ 五子棋</h2><p class="label-sm">黑白輪流下，誰先把 5 顆棋子連成一直線（橫、直、斜都可以）就贏。</p>
        <div class="go-pick">${Object.entries(LV).map(([k, L]) => `<button data-lv="${k}" class="${lv === k ? 'on' : ''}"><img src="assets/${L.av}.webp" alt=""><b>${L.opp}</b><small>${L.name}・${L.desc}</small><small class="go-pz">贏了 +${L.prize}・已贏 ${d.w[k] || 0} 盤</small></button>`).join('')}</div>
        <div class="go-side"><span>我要</span><button data-me="1" class="${me === 1 ? 'on' : ''}">⚫ 先下（黑）</button><button data-me="2" class="${me === 2 ? 'on' : ''}">⚪ 後下（白）</button></div>
        ${ctx.pvp ? '<button class="btn-pass bm-pvp" data-k="pvp">👥 真人對弈<small>開桌、快速配對、旁觀</small></button>' : ''}
        <div class="row-btns"><button class="btn-pass" data-k="exit">回小鎮</button><button class="btn-primary" data-k="go">開始 ▶</button></div></div>`;
      ov.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { lv = b.dataset.lv; ctx.sound('tick'); render(); });
      ov.querySelectorAll('[data-me]').forEach(b => b.onclick = () => { me = +b.dataset.me; ctx.sound('tick'); render(); });
      ov.querySelector('[data-k=exit]').onclick = () => { ov.classList.remove('show'); close(true); };
      ov.querySelector('[data-k=go]').onclick = () => { ov.classList.remove('show'); newGame(lv, me); };
      const pv = ov.querySelector('[data-k=pvp]'); if (pv) pv.onclick = () => { ov.classList.remove('show'); root.classList.remove('show'); st = null; busy = false; ctx.pvp(); };
    };
    render(); ov.classList.add('show');
  }
  function showSet() {
    const ov = root.querySelector('#go-ov'), o = opt();
    ov.innerHTML = `<div class="m3-card go-card"><h2>⚙ 五子棋設定</h2>
      <div class="set-row"><span>下棋方式</span><div class="seg"><button data-t="1" class="${o.tap2 ? 'on' : ''}">點兩下確認</button><button data-t="0" class="${o.tap2 ? '' : 'on'}">點一下就下</button></div></div>
      <div class="set-row"><span>棋盤大小</span><div class="seg"><button data-sz="11" class="${o.size !== 13 ? 'on' : ''}">11 路（格子大）</button><button data-sz="13" class="${o.size === 13 ? 'on' : ''}">13 路（標準）</button></div></div>
      <p class="label-sm">「點兩下確認」：第一下先出現半透明棋子，再點一次同一點（或按「下這裡」）才下，比較不會下錯。</p>
      <div class="row-btns"><button class="btn-pass" data-k="sys">聲音與字體</button><button class="btn-pass" data-k="new">換對手／重下</button><button class="btn-primary" data-k="ok">好了</button></div></div>`;
    ov.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { ctx.profile.goOpt = Object.assign(opt(), { tap2: b.dataset.t === '1' }); ctx.save(); showSet(); hud(); });
    ov.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { ctx.profile.goOpt = Object.assign(opt(), { size: +b.dataset.sz }); ctx.save(); ctx.toast('棋盤大小下一盤開始生效'); showSet(); });
    ov.querySelector('[data-k=ok]').onclick = () => ov.classList.remove('show');
    ov.querySelector('[data-k=sys]').onclick = () => { ov.classList.remove('show'); ctx.settings && ctx.settings(); };
    ov.querySelector('[data-k=new]').onclick = () => { if (st && st.moves.length && !st.over && !confirm('這盤還沒下完，確定要重新開始嗎？')) return; chooser(); };
    ov.classList.add('show');
  }
  function intro(html, btns, look) {
    return new Promise(res => {
      const ov = root.querySelector('#go-ov');
      ov.innerHTML = `<div class="m3-card">${look ? '<button class="m3-x" data-k="look">✕ 看棋盤</button>' : ''}${html}<div class="row-btns">${btns.map(([k, t], i) => `<button class="${i === btns.length - 1 ? 'btn-primary' : 'btn-pass'}" data-k="${k}">${esc(t)}</button>`).join('')}</div></div>`;
      ov.classList.add('show');
      ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { ov.classList.remove('show'); res(b.dataset.k); });
    });
  }
  function close(force) {
    if (!force && st && st.moves.length && !st.over && !confirm('這盤還沒下完，離開的話不算輸贏。確定要回小鎮嗎？')) return;
    root.classList.remove('show'); root.querySelector('#go-ov').classList.remove('show');
    st = null; busy = false;
    ctx.onExit && ctx.onExit();
  }
  function open(c) {
    ctx = c; ensureRoot(); root.classList.add('show');
    gdata();
    N = opt().size === 13 ? 13 : 11;
    st = { lv: 'easy', me: 1, b: Array.from({ length: N }, () => Array(N).fill(0)), moves: [], turn: 1, over: null, undo: 0, hint: 0 };
    draw(); hud(); chooser();
  }
  // ---------- v54 真人對弈（由 bmp.js 控制）----------
  function online(c, o) {
    ctx = c; ensureRoot(); root.classList.add('show'); root.querySelector('#go-ov').classList.remove('show');
    gdata(); busy = false; N = o.size === 13 ? 13 : 11;
    root.querySelector('#go-back').textContent = '← 棋館';
    st = { lv: 'easy', me: o.me || 1, spec: !o.me, mode: 'online', on: o, b: Array.from({ length: N }, () => Array(N).fill(0)), moves: [], turn: 1, over: null, pend: null, hintAt: null, winLine: null, undo: 0, hint: 0 };
    sync(o.moves || []);
  }
  function sync(codes) {
    if (!st || st.mode !== 'online') return;
    const cur = st.moves.map(m => m[1] * N + m[0]);
    const same = cur.length <= codes.length && cur.every((c, i) => c === codes[i]);
    const keep = st.ovText;
    if (!same) { st.b = Array.from({ length: N }, () => Array(N).fill(0)); st.moves = []; st.turn = 1; st.over = null; st.winLine = null; st.pend = null; }
    for (let i = same ? cur.length : 0; i < codes.length; i++) { if (st.over) break; const x = codes[i] % N, y = (codes[i] / N) | 0; if (!st.b[y][x]) put(x, y, st.turn, i < codes.length - 1 || !same); }
    if (!same && keep && st.over) st.ovText = keep;
    st.pend = null; draw(); hud();
  }
  function setOver(text) { if (!st) return; st.over = st.over || 'end'; st.ovText = text; st.pend = null; draw(); hud(); }
  function refresh() { if (st && root) hud(); }
  function leaveOnline() { if (root) { root.classList.remove('show'); root.querySelector('#go-ov').classList.remove('show'); } st = null; busy = false; }
  window.YJGomoku = { open, close, online, sync, setOver, refresh, leaveOnline, ov: () => root && root.querySelector('#go-ov'), _ai: { bestMove, fiveAt, N }, _st: () => st };
})();
