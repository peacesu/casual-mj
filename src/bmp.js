/* v54 棋館：象棋、五子棋真人對弈（開桌／快速配對／旁觀）
   資料（Firestore）：
     bt/<xq1..xq8|go1..go6>   一張棋桌一份文件：桌長、對手、籌碼、棋譜 moves、提議 offer、結果 res、旁觀 spec、表情 emo
     xlb/<uid>                象棋四段以上的積分排行
   沒有主機：兩位棋手各自用交易寫入自己的棋步，雙方手機都用同一套規則判斷勝負。
   測試：網址加 ?mp=local&mpuid=u1（同一瀏覽器開多個分頁＝多位玩家） */
(function (G) {
  'use strict';
  const GAMES = {
    xq: { name: '象棋', icon: '帥', n: 8, eng: () => G.YJXiangqi, side: ['紅', '黑'] },
    go: { name: '五子棋', icon: '⚫', n: 6, eng: () => G.YJGomoku, side: ['黑', '白'] },
  };
  const MOVE_LIMIT = 180;          // 每步 3 分鐘
  const WARN_AT = 60;              // 剩 60 秒開始顯示倒數
  const HB_MS = 20000, STALE_MS = 60000;
  const QM_TRIES = 3, QM_SEC = 60; // 快速配對：3 次、每次 60 秒
  const WAIT_ASK_MS = 5 * 60000;   // 開桌 5 分鐘沒人來就問
  const SPEC_MAX = 10, SPEC_DELAY = 15000;
  const UNDO_MAX = 3;
  const EMOTES = ['你好，請多指教！', '好棋！', '讓我想一想', '不好意思，手滑了', '承讓了', '再來一盤吧！', '謝謝指教', '😊', '👍', '🍵'];
  const now = () => Date.now();
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const avSrc = a => `assets/av${/^(\d\d[mf]|dong|ru)$/.test(a) ? a : '02m'}.webp`;

  let H = null, net = null, txn = null;
  let tables = {}, unsub = null;
  const S = { g: 'xq', tid: null, role: null, t: null, sub: null, hb: null, tick: null, seenOffer: 0, seenEmo: 0, endShown: null, qm: null, waitAsked: 0, lastSync: '', specTimer: null };
  const P = () => H.profile();
  const tp = id => 'bt/' + id;

  // ---------- 段位、籌碼、積分 ----------
  function xqInfo(p) {
    const d = p.xq || {}, r = d.r || 1500;
    let dan = d.dan || 0;
    if (dan >= 3 && r >= 1600) dan = Math.min(9, 4 + Math.floor((r - 1600) / 100));
    return { grade: d.grade == null ? null : d.grade, dan, r, n: d.rn || 0 };
  }
  const DAN_TXT = ['', '初段', '二段', '三段', '四段', '五段', '六段', '七段', '八段', '九段'];
  function lvText(g, p) {
    if (g === 'go') { const r = (p.go && p.go.r) || 1500; return `積分 ${r}`; }
    const x = xqInfo(p);
    return x.dan ? `${DAN_TXT[x.dan]}・積分 ${x.r}` : x.grade == null ? '未定級' : `${x.grade} 級`;
  }
  function bandOf(g, p) {               // 開桌籌碼：依桌長棋力
    if (g === 'go') return 10;
    const x = xqInfo(p);
    return x.dan >= 4 ? 30 : x.dan >= 1 ? 20 : 10;
  }
  const BAND_TXT = { 10: '10 銀幣桌（未定級～1 級）', 20: '20 銀幣桌（初段～三段）', 30: '30 銀幣桌（四段以上）' };
  const stakeBd = v => `<span class="stake-bd s${v}">💰 ${v} 銀幣桌<small>贏拿 ${v}・輸付 ${v}</small></span>`;

  // ---------- 桌況 ----------
  const alive = s => s && s.hb && now() - s.hb < STALE_MS;
  function tState(t) {
    if (!t || !t.status || !t.host) return 'empty';
    if (t.status === 'wait') return alive(t.host) ? 'wait' : 'empty';
    if (t.status === 'play') return (alive(t.host) || alive(t.guest)) ? 'play' : 'empty';
    if (t.status === 'over') return (alive(t.host) || alive(t.guest)) ? 'over' : 'empty';
    return 'empty';
  }
  const ST_TXT = { empty: '空桌', wait: '等對手', play: '對弈中', over: '剛下完' };
  const specCount = t => Object.values((t && t.spec) || {}).filter(x => x && now() - x.hb < 90000).length;
  const sideOf = (t, uid) => !t || !t.red ? 0 : t.red === uid ? 1 : (t.host && t.host.uid === uid) || (t.guest && t.guest.uid === uid) ? -1 : 0;
  const turnUid = t => { const red = t.red, other = t.host.uid === red ? t.guest && t.guest.uid : t.host.uid; return (t.moves || []).length % 2 === 0 ? red : other; };
  const oppOf = t => t.host && t.host.uid === net.uid ? t.guest : t.host;
  function mySeat(g) {
    const p = P();
    return { uid: net.uid, nick: (p.nickname || '棋友').slice(0, 8), av: p.avatar || '02m', lv: lvText(g, p), r: g === 'xq' ? xqInfo(p).r : ((p.go && p.go.r) || 1500), hb: now() };
  }

  // ---------- 畫面工具 ----------
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function scr() { let s = document.getElementById('scr-bhall'); if (!s) { s = el('section', 'm3-scr bm-hall'); s.id = 'scr-bhall'; document.body.appendChild(s); } return s; }
  function ovEl() { let o = document.getElementById('bm-ov'); if (!o) { o = el('div', 'm3-ov bm-ov'); o.id = 'bm-ov'; document.body.appendChild(o); } return o; }
  function dialog(html, btns, cls) {
    return new Promise(res => {
      const o = ovEl();
      o.innerHTML = `<div class="m3-card ${cls || ''}">${html}<div class="row-btns">${btns.map(([k, t], i) => `<button class="${i === btns.length - 1 ? 'btn-primary' : 'btn-pass'}" data-k="${k}">${esc(t)}</button>`).join('')}</div></div>`;
      o.classList.add('show');
      o.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { o.classList.remove('show'); res(b.dataset.k); });
    });
  }
  const closeDialog = () => ovEl().classList.remove('show');
  function bubble(text, who) {
    const b = el('div', 'bm-bubble', `${who ? `<b>${esc(who)}</b>` : ''}${esc(text)}`);
    document.body.appendChild(b); setTimeout(() => b.classList.add('out'), 2600); setTimeout(() => b.remove(), 3200);
  }

  // =====================================================================
  // 棋館大廳
  // =====================================================================
  function available() { return G.YJMP && G.YJMP.available(); }
  function open(g) {
    if (!available()) { H.toast('請先用 LINE 或 Google 登入，才能和真人下棋'); return; }
    if (!P()) return;
    net = G.YJMP._net(); txn = G.YJMP._txn;
    S.g = g || S.g;
    scr().classList.add('show');
    if (!unsub) unsub = net.onCol('bt', rows => { tables = {}; rows.forEach(r => { tables[r.id] = r; }); render(); if (S.qm) qmScan(); });
    render();
  }
  async function dropLobby() { if (S.tid && S.lobby) { stopQM(); await leave(true, true); closeDialog(); } }
  async function closeHall() { await dropLobby(); scr().classList.remove('show'); stopQM(); H.showPlaza(); }
  async function hallBack() { await dropLobby(); scr().classList.remove('show'); stopQM(); closeDialog(); H.playAI(S.g, 'menu'); }   // 上一層：回該棋種的選單

  function render() {
    const s = scr(); if (!s.classList.contains('show') || (S.tid && !S.lobby)) return;
    const p = P(), g = S.g, G0 = GAMES[g];
    const ids = Array.from({ length: G0.n }, (_, i) => g + (i + 1));
    const rows = ids.map(id => Object.assign({ id }, tables[id] || {}));
    const online = Object.values(tables).reduce((n, t) => n + [t.host, t.guest].filter(alive).length + specCount(t), 0);
    const band = bandOf(g, p);
    const card = t => {
      const st = tState(t), n = +t.id.slice(2);
      const seat = x => x && alive(x) ? `<div class="bm-seat"><img src="${avSrc(x.av)}" alt=""><b>${esc(x.nick)}</b><small>${esc(x.lv)}</small></div>` : '<div class="bm-seat empty"><span>空位</span></div>';
      const btn = st === 'wait' ? (t.host.uid === net.uid ? `<button class="btn-pass" data-cancel="${t.id}">取消開桌</button>` : `<button class="btn-primary" data-join="${t.id}">入座對弈</button>`)
        : st === 'play' || st === 'over' ? `<button class="btn-pass" data-watch="${t.id}">👀 旁觀（${specCount(t)}/${SPEC_MAX}）</button>`
        : `<button class="btn-pass" data-open="${t.id}">在這桌開桌</button>`;
      return `<div class="tcard bm-card st-${st} ${st !== 'empty' ? 'z' + t.stake : ''}"><div class="tc-head"><b>${n} 號桌</b><span class="tc-st">● ${ST_TXT[st]}${t.qm && st === 'wait' ? '（配對中）' : ''}</span></div>
        ${st !== 'empty' ? stakeBd(t.stake) : ''}<div class="bm-seats">${seat(st === 'empty' ? null : t.host)}<i>VS</i>${seat(st === 'empty' ? null : t.guest)}</div>${btn}</div>`;
    };
    const order = { wait: 0, play: 1, over: 2, empty: 3 };
    rows.sort((a, b) => order[tState(a)] - order[tState(b)] || (a.stake || 99) - (b.stake || 99));
    s.innerHTML = `<div class="m3-top go-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0" id="bh-logo"><button class="m3-back" id="bh-back">← ${G0.name}選單</button><div class="m3-title go-title">♟ 棋館・真人對弈</div><div class="m3-coins"><i class="coin"></i>${p.coins}</div></div>
      <div class="bm-wrap">
      <div class="wk-tabs bm-tabs">${Object.entries(GAMES).map(([k, x]) => `<button data-g="${k}" class="${g === k ? 'on' : ''}">${x.icon} ${x.name}</button>`).join('')}</div>
      <div class="bm-me"><img src="${avSrc(p.avatar)}" alt=""><div><b>${esc(p.nickname || '我')}</b><small>${G0.name}・${esc(lvText(g, p))}</small></div>${stakeBd(band)}</div>
      ${S.lobby && S.tid ? `<div class="bm-mine">🪑 你已在 <b>${+S.tid.slice(2)} 號桌</b>開桌，等對手入座；有人坐下會自動開始。<button class="btn-pass" id="bh-mine">取消開桌</button></div>` : ''}
      <div class="hall-actions" ${S.lobby && S.tid ? 'hidden' : ''}><button class="btn-primary btn-big" id="bh-quick">⚡ 快速配對</button><button class="btn-pass" id="bh-open">＋ 自己開桌</button>${g === 'xq' ? '<button class="btn-pass" id="bh-rank">🏆 排行</button>' : ''}</div>
      <p class="label-sm bm-sub">在線 ${online} 人・你開桌的籌碼是 <b>${BAND_TXT[band] || band + ' 銀幣'}</b>・每步限時 3 分鐘</p>
      <div class="bm-grid">${rows.map(card).join('')}</div>
      <p class="label-sm">和棋退回籌碼；下棋中離開或斷線超過 1 分鐘算輸。旁觀的人看到的畫面會延遲 15 秒，也不能發言。</p></div>`;
    s.querySelector('#bh-back').onclick = hallBack;
    s.querySelector('#bh-logo').onclick = closeHall;
    s.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { S.g = b.dataset.g; H.sound('tick'); render(); });
    s.querySelector('#bh-quick').onclick = startQM;
    s.querySelector('#bh-open').onclick = () => openTable();
    const rk = s.querySelector('#bh-rank'); if (rk) rk.onclick = showRank;
    s.querySelectorAll('[data-join]').forEach(b => b.onclick = () => join(b.dataset.join));
    s.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => watch(b.dataset.watch));
    s.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openTable(b.dataset.open));
    s.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => { stopQM(); leave(true, true).then(() => { closeDialog(); render(); }); });
    const mt = s.querySelector('#bh-mine'); if (mt) mt.onclick = () => { stopQM(); leave(true, true).then(() => { closeDialog(); render(); }); };
  }

  function canPay(stake) {
    if (P().coins >= stake) return true;
    dialog(`<h2>銀幣不夠</h2><p>這一桌輸了要付 <b>${stake}</b> 銀幣，你現在有 ${P().coins} 銀幣。</p><p class="label-sm">可以去麻將館（每天補滿到 300），或先和電腦下棋賺一些。</p>`, [['ok', '知道了']]);
    return false;
  }

  // ---------- 開桌 ----------
  async function openTable(id, qm) {
    const p = P(), g = S.g, stake = bandOf(g, p);
    if (!canPay(stake)) return false;
    const ids = id ? [id] : Array.from({ length: GAMES[g].n }, (_, i) => g + (i + 1)).filter(x => tState(tables[x]) === 'empty');
    for (const tid of ids) {
      const ok = await txn(net, [tp(tid)], o => {
        const t = o.get(tp(tid));
        if (tState(t) !== 'empty') return false;
        const doc = { g, stake, size: g === 'go' ? 11 : null, status: 'wait', host: mySeat(g), guest: null, red: null, moves: [], mts: [], mt: 0, res: null, offer: null, undo: {}, spec: {}, emo: null, again: {}, gid: null, qm: !!qm, createdAt: now() };
        o.set(tp(tid), doc); return true;
      }).catch(e => { console.warn(e); return false; });
      if (ok) { enter(tid, 'host'); return true; }
    }
    if (!qm) H.toast('現在沒有空桌，請稍等或入座別人的桌');
    return false;
  }
  // ---------- 入座 ----------
  async function join(tid, silent) {
    const t0 = tables[tid];
    if (!t0 || !canPay(t0.stake)) return false;
    const myBand = bandOf(t0.g, P());
    if (!silent && t0.stake > myBand) {
      const k = await dialog(`<h2>這是 ${t0.stake} 銀幣桌</h2><p>桌長棋力比較高，輸了要付 <b>${t0.stake}</b> 銀幣。確定要入座嗎？</p>`, [['no', '再想想'], ['yes', '確定入座']]);
      if (k !== 'yes') return false;
    }
    const ok = await txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid));
      if (tState(t) !== 'wait' || t.guest || t.host.uid === net.uid) return false;
      const me = mySeat(t.g), red = Math.random() < .5 ? t.host.uid : me.uid;
      o.update(tp(tid), { guest: me, status: 'play', red, moves: [], mts: [], mt: now(), res: null, offer: null, undo: {}, again: {}, gid: tid + '-' + now(), startedAt: now(), qm: false });
      return true;
    }).catch(e => { console.warn(e); return false; });
    if (ok) { enter(tid, 'guest'); return true; }
    if (!silent) H.toast('這一桌剛剛被別人坐走了');
    return false;
  }
  // ---------- 旁觀 ----------
  async function watch(tid) {
    const ok = await txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid));
      if (!t || !['play', 'over'].includes(tState(t))) return 'gone';
      const sp = Object.assign({}, t.spec || {});
      Object.keys(sp).forEach(k => { if (!sp[k] || now() - sp[k].hb > 90000) delete sp[k]; });
      if (!sp[net.uid] && Object.keys(sp).length >= SPEC_MAX) return 'full';
      sp[net.uid] = { nick: (P().nickname || '棋友').slice(0, 8), hb: now() };
      o.update(tp(tid), { spec: sp }); return 'ok';
    }).catch(() => 'err');
    if (ok === 'full') return H.toast(`旁觀人數已滿 ${SPEC_MAX} 人，請看看別桌`);
    if (ok !== 'ok') return H.toast('這一盤已經結束了');
    enter(tid, 'spec');
  }

  // =====================================================================
  // 快速配對：找同籌碼的等待桌；沒有就開一張配對桌等 60 秒，最多 3 次
  // =====================================================================
  function startQM() {
    const g = S.g, stake = bandOf(g, P());
    if (!canPay(stake)) return;
    S.qm = { g, stake, n: 1, until: now() + QM_SEC * 1000, busy: false };
    qmShow(); qmScan();
    S.qm.timer = setInterval(qmTick, 1000);
  }
  function stopQM() { if (S.qm) { clearInterval(S.qm.timer); S.qm = null; } }
  function qmShow() {
    const q = S.qm; if (!q) return;
    const left = Math.max(0, Math.ceil((q.until - now()) / 1000));
    const o = ovEl();
    o.innerHTML = `<div class="m3-card bm-qm"><h2>⚡ 配對中…</h2><div class="bm-spin"></div><p>正在找 <b>${q.stake} 銀幣桌</b>的${GAMES[q.g].name}對手</p><p class="m3-big">第 ${q.n}/${QM_TRIES} 次・還剩 ${left} 秒</p><div class="row-btns"><button class="btn-pass" data-k="x">取消配對</button></div></div>`;
    o.classList.add('show');
    o.querySelector('[data-k=x]').onclick = async () => { const tid = S.tid; stopQM(); closeDialog(); if (tid) await leave(true); };
  }
  async function qmScan() {
    const q = S.qm; if (!q || q.busy) return;
    if (S.tid && S.t && S.t.guest) { stopQM(); closeDialog(); return; }     // 有人坐進我的配對桌
    q.busy = true;
    const cand = Object.values(tables).filter(t => t.g === q.g && t.stake === q.stake && tState(t) === 'wait' && !t.guest && t.host.uid !== net.uid)
      .filter(t => !S.tid || (t.createdAt || 0) < ((S.t && S.t.createdAt) || 0))   // 兩人同時配對：較晚開的那桌讓出
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    for (const t of cand) {
      if (S.tid) await leave(true, true);
      if (await join(t.id, true)) { stopQM(); closeDialog(); q.busy = false; return; }
    }
    if (!S.tid && S.qm) await openTable(null, true).then(ok => { if (!ok) H.toast('現在沒有空桌'); });
    if (S.qm) S.qm.busy = false;
    if (S.qm) qmShow();
  }
  async function qmTick() {
    const q = S.qm; if (!q) return;
    if (S.t && S.t.guest) { stopQM(); closeDialog(); return; }
    if (now() < q.until) { if (!q.busy) qmShow(); if ((q.until - now()) % 10000 < 1000) qmScan(); return; }
    if (q.n < QM_TRIES) { q.n++; q.until = now() + QM_SEC * 1000; qmShow(); qmScan(); return; }
    stopQM();
    const k = await dialog(`<h2>暫時沒配對到</h2><p>連續找了 ${QM_TRIES} 次都沒有適合的對手。</p><p>要不要自己開一桌，等別人來入座？</p>`, [['no', '回棋館'], ['yes', '開桌等人']]);
    if (k === 'yes' && S.tid) { await net.update(tp(S.tid), { qm: false, createdAt: now() }); S.waitAsked = 0; H.toast('已開桌，有人入座時會通知你'); }
    else if (S.tid) leave(true);
  }

  // =====================================================================
  // 進入棋桌
  // =====================================================================
  function enter(tid, role) {
    S.tid = tid; S.role = role; S.t = tables[tid] || null; S.hadGuest = role === 'guest'; S.seenOffer = 0; S.seenEmo = now(); S.endShown = null; S.waitAsked = 0; S.lastSync = '';
    // v62：桌長開桌後先留在棋館大廳等人（看得到其他桌、可取消），有人入座才進棋盤
    S.lobby = role === 'host';
    if (S.lobby) { scr().classList.add('show'); render(); }
    else startBoard();
    if (S.sub) S.sub();
    S.sub = net.onDoc(tp(tid), t => onDoc(t));
    clearInterval(S.hb); S.hb = setInterval(heartbeat, HB_MS); heartbeat();
    clearInterval(S.tick); S.tick = setInterval(tick, 1000);
  }
  function startBoard() {
    S.lobby = false;
    scr().classList.remove('show');
    const g = S.tid.slice(0, 2);
    GAMES[g].eng().online(H.ctx(g), engHooks(g, S.role));
  }
  function toLobby() {          // 對手走了、改成等新對手：回大廳等
    const e = E(); if (e) e.leaveOnline();
    S.lobby = true; S.lastSync = ''; S.endShown = null; closeDialog();
    scr().classList.add('show'); render();
  }
  function engHooks(g, role) {
    return {
      me: 0, moves: [], oppName: '', sub: '',
      onMove: m => sendMove(m),
      onEnd: (w, why) => setTimeout(() => localEnd(w, why), 0),
      undo: () => askUndo(),
      canUndo: () => S.t && S.t.status === 'play' && !S.t.offer && ((S.t.undo || {})[net.uid] || 0) < UNDO_MAX,
      emote: () => pickEmote(),
      menu: () => S.role === 'spec' ? leave() : gameMenu(),
      exit: () => leave(),
      home: async () => { if (await leave(false, true)) { stopQM(); closeDialog(); H.showPlaza(); } },
    };
  }
  const E = () => S.tid ? GAMES[S.tid.slice(0, 2)].eng() : null;
  function hooks() { const e = E(); const st = e && (e._st ? e._st() : null); return st && st.on; }

  function onDoc(t) {
    if (!S.tid) return;
    S.t = t;
    const e = E(), o = hooks();
    if (!t || (!t.host && !t.guest)) return bye('這一桌已經關了');
    if (S.lobby) {
      if (t.status === 'play' && t.guest) { stopQM(); closeDialog(); startBoard(); }
      else { render(); return; }
    }
    const hadGuest = S.hadGuest; S.hadGuest = !!t.guest;
    if (S.role === 'host' && t.guest && !hadGuest && t.status === 'play') { H.sound('tick'); bubble(`${t.guest.nick} 入座了，開始對弈！`); H.speak('ru', '有對手入座了，開始下棋吧。'); }
    // 我被移出（例如對手接任桌長時把我清掉）
    if (S.role !== 'spec' && !(t.host && t.host.uid === net.uid) && !(t.guest && t.guest.uid === net.uid)) return bye('你已經離開這一桌');
    if (S.role !== 'spec') S.role = t.host && t.host.uid === net.uid ? 'host' : 'guest';
    if (!o) return;
    const opp = S.role === 'spec' ? null : oppOf(t);
    const g = t.g, side = sideOf(t, net.uid), sideTxt = v => GAMES[g].side[v > 0 ? 0 : 1];
    if (S.role === 'spec') {
      const red = t.red && (t.host.uid === t.red ? t.host : t.guest), blk = t.red && (t.host.uid === t.red ? t.guest : t.host);
      o.oppName = red && blk ? `${red.nick}（${sideTxt(1)}） vs ${blk.nick}（${sideTxt(-1)}）` : '旁觀中';
      o.oppAv = avSrc((blk || t.host).av); o.sub = `👀 旁觀・畫面延遲 15 秒・${specCount(t)}/${SPEC_MAX} 人`;
    } else {
      o.oppName = opp && opp.nick ? opp.nick : '等待對手入座…';
      o.waiting = t.status === 'wait';
      o.oppAv = avSrc(opp ? opp.av : '02m');
      o.sub = opp ? `${esc(opp.lv)}・你執${sideTxt(side)}・${t.stake} 銀幣桌` : `${t.stake} 銀幣桌・${t.qm ? '配對中' : '等人入座'}`;
    }
    // 棋步
    const st = e._st();
    const sd = S.role === 'spec' ? 1 : (side || 1), want = g === 'go' ? (sd > 0 ? 1 : 2) : sd;
    if (st.me !== want || st.spec !== (S.role === 'spec')) { st.me = want; st.spec = S.role === 'spec'; S.lastSync = ''; }
    if (S.answering && (!t.offer || t.offer.at !== S.answering)) { S.answering = 0; closeDialog(); }
    if (t.status === 'wait' && !t.res) { if ((st.moves || []).length) { st.ovText = null; e.sync([]); } else e.refresh(); }
    else syncMoves();
    // 提議
    if (S.role !== 'spec' && t.offer && t.offer.from !== net.uid && t.offer.at !== S.seenOffer) { S.seenOffer = t.offer.at; answerOffer(t.offer); }
    if (S.role !== 'spec' && !t.offer && S.offerWait) { S.offerWait = false; closeDialog(); }
    // 表情
    if (t.emo && t.emo.at > S.seenEmo) { S.seenEmo = t.emo.at; if (t.emo.from !== net.uid) { const who = t.emo.from === (t.host && t.host.uid) ? t.host.nick : t.guest && t.guest.nick; bubble(t.emo.t, who); H.sound('tick'); if (S.role !== 'spec') H.speak('other', t.emo.t); } }
    // 結果
    if (t.res && t.gid && S.endShown !== t.gid) { S.endShown = t.gid; showEnd(t); }
    // 對方離開／再來一局
    if (t.status === 'over' && S.role === 'host' && t.again && t.guest && t.again[t.host.uid] && t.again[t.guest.uid]) restart();
    if (S.role !== 'spec' && t.status === 'wait' && S.endShown && !t.guest) { /* 對手走了，回到等人狀態 */ }
    e.refresh();
  }
  function syncMoves() {
    const t = S.t, e = E(); if (!t || !e) return;
    let mv = t.moves || [];
    if (S.role === 'spec' && !t.res) { const mts = t.mts || []; mv = mv.filter((_, i) => (mts[i] || 0) <= now() - SPEC_DELAY); }
    const key = t.gid + ':' + mv.join(',');
    if (key === S.lastSync) return;
    const newGame = !S.lastSync.startsWith(t.gid + ':');
    S.lastSync = key;
    if (newGame) { const st = e._st(); st.ovText = null; st.over = null; e.sync([]); }
    e.sync(mv);
    if (t.res && S.endShown === t.gid) e.setOver(resText(t));
  }

  // ---------- 送出棋步 ----------
  async function sendMove(m) {
    const tid = S.tid, local = E()._st();
    const n = (local.moves || []).length;
    const ok = await txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid));
      if (!t || t.status !== 'play' || t.res || t.offer && t.offer.k === 'undo') return false;
      const mv = t.moves || [];
      if (mv.length !== n - 1 || turnUid(t) !== net.uid) return false;
      o.update(tp(tid), { moves: mv.concat([m]), mts: (t.mts || []).concat([now()]), mt: now() });
      return true;
    }).catch(e => { console.warn(e); return false; });
    if (!ok) { H.toast('這步沒送出去，棋盤已重新同步'); S.lastSync = ''; syncMoves(); }
  }
  // 雙方手機都會算出將死／連五：由走最後一步的人寫入結果
  async function localEnd(w, why, tries = 0) {
    const t = S.t; if (!t || S.role === 'spec' || t.res || t.status !== 'play') return;
    const local = E() && E()._st(), ln = local ? local.moves.length : 0;
    if ((t.moves || []).length < ln) { if (tries < 20) setTimeout(() => localEnd(w, why, tries + 1), 400); return; }
    const lastBy = (t.moves || []).length % 2 === 1 ? t.red : (t.host.uid === t.red ? t.guest.uid : t.host.uid);
    if (lastBy !== net.uid) return;
    const winUid = w === 0 ? 'draw' : (w > 0 ? t.red : (t.host.uid === t.red ? t.guest.uid : t.host.uid));
    writeRes(winUid, why);
  }
  function writeRes(w, why) {
    const tid = S.tid;
    return txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid));
      if (!t || t.res || t.status !== 'play') return false;
      o.update(tp(tid), { res: { w, why, at: now() }, status: 'over', offer: null, again: {} });
      return true;
    }).catch(e => console.warn(e));
  }
  function resText(t) {
    const r = t.res; if (!r) return '';
    if (r.w === 'draw') return `🤝 和棋（${r.why}）`;
    if (S.role === 'spec') { const wn = r.w === t.host.uid ? t.host.nick : t.guest.nick; return `${wn} 勝（${r.why}）`; }
    return r.w === net.uid ? `🎉 你贏了（${r.why}）` : `這盤輸了（${r.why}）`;
  }

  // ---------- 計時、心跳、斷線 ----------
  function heartbeat() {
    const t = S.t; if (!S.tid || !t) return;
    if (S.role === 'spec') { net.update(tp(S.tid), { ['spec.' + net.uid + '.hb']: now() }).catch(() => {}); return; }
    const k = t.host && t.host.uid === net.uid ? 'host' : t.guest && t.guest.uid === net.uid ? 'guest' : null;
    if (k) net.update(tp(S.tid), { [k + '.hb']: now() }).catch(() => {});
  }
  function tick() {
    const t0 = S.t;
    if (S.lobby && t0) {
      if (S.role === 'host' && t0.status === 'wait' && !t0.guest && !t0.qm && !S.qm && now() - (t0.createdAt || now()) > WAIT_ASK_MS && S.waitAsked !== t0.createdAt) { S.waitAsked = t0.createdAt; askWait(); }
      return;
    }
    const t = S.t, o = hooks(); if (!t || !o) return;
    if (S.role === 'spec') { syncMoves(); }
    if (t.status === 'play' && !t.res && t.guest) {
      const left = MOVE_LIMIT - Math.floor((now() - (t.mt || now())) / 1000);
      const mine = turnUid(t) === net.uid;
      o.clock = left <= WARN_AT ? (left > 0 ? `⏱ ${mine || S.role === 'spec' ? '剩' : '對方剩'} ${left} 秒` : '⏱ 時間到') : '';
      if (S.role !== 'spec') {
        const opp = oppOf(t);
        if (left < -3 && !mine) writeRes(net.uid, '對方超時');
        else if (left < -15 && mine) writeRes(opp.uid, '超時');
        else if (opp && !alive(opp) && now() - (t.startedAt || 0) > STALE_MS) writeRes(net.uid, '對方斷線');
        if (mine && left === 30) H.speak('ru', '還有 30 秒，要下棋囉。');
      }
    } else o.clock = '';
    // 開桌等太久
    if (S.role === 'host' && t.status === 'wait' && !t.guest && !t.qm && !S.qm && now() - (t.createdAt || now()) > WAIT_ASK_MS && S.waitAsked !== t.createdAt) { S.waitAsked = t.createdAt; askWait(); }
    E() && E().refresh();
  }
  async function askWait() {
    const g = S.t.g, p = P(), x = xqInfo(p);
    let rec = null;
    if (g === 'go') rec = ['ai', '和電腦下五子棋'];
    else if (x.grade !== 1) rec = ['rank', `去級位檢測（目前 ${x.grade == null ? '未定級' : x.grade + ' 級'}）`];
    else if (x.dan <= 3) rec = ['master', `去切磋賽挑戰歷代名家（${DAN_TXT[x.dan] || '尚未入段'}）`];
    const k = await dialog(`<h2>還沒有人入座</h2><p>已經等了 5 分鐘。</p>${rec ? `<p>要繼續等，還是先<b>${rec[1]}</b>？</p>` : '<p>要繼續等嗎？</p>'}`,
      rec ? [['leave', '離開'], ['go', rec[1].replace(/（.*）/, '')], ['wait', '繼續等']] : [['leave', '離開棋桌'], ['wait', '繼續等']]);
    if (!S.tid) return;
    if (k === 'wait') { await net.update(tp(S.tid), { createdAt: now() }); return; }
    await leave(true, true);
    if (k === 'go' && rec) H.playAI(g, rec[0]); else open(g);
  }

  // ---------- 選單：提和／認輸／離開 ----------
  async function gameMenu() {
    const t = S.t; if (!t) return;
    if (t.status === 'over' && t.res) return endOptions(t);
    if (t.status !== 'play' || !t.guest) return leave();
    const k = await dialog(`<h2>對弈選單</h2><p class="label-sm">${t.stake} 銀幣桌・每步限時 3 分鐘</p>`, [['close', '繼續下'], ['draw', '🤝 提和'], ['resign', '🏳 認輸']], 'bm-menu');
    if (k === 'draw') {
      if (t.offer) return H.toast('還有一個提議在等對方回覆');
      await net.update(tp(S.tid), { offer: { k: 'draw', from: net.uid, at: now() } });
      waitOffer('已向對方提和，等對方回覆…');
    } else if (k === 'resign') {
      const ok = await dialog('<h2>確定認輸嗎？</h2><p>認輸會輸掉這一桌的籌碼。</p>', [['no', '不要'], ['yes', '確定認輸']]);
      if (ok === 'yes') writeRes(oppOf(S.t).uid, '認輸');
    }
  }
  async function askUndo() {
    const t = S.t; if (!t || t.status !== 'play' || t.offer) return;
    const used = (t.undo || {})[net.uid] || 0;
    if (used >= UNDO_MAX) return H.toast(`每盤最多悔棋 ${UNDO_MAX} 次`);
    const mv = t.moves || [], lastMine = mv.length && ((mv.length - 1) % 2 === 0 ? t.red : (t.host.uid === t.red ? t.guest.uid : t.host.uid)) === net.uid;
    const n = lastMine ? 1 : 2;
    if (mv.length < n) return;
    await net.update(tp(S.tid), { offer: { k: 'undo', from: net.uid, n, len: mv.length, at: now() } });
    waitOffer(`已請求悔棋（退回 ${n} 步），等對方同意…（這盤還能悔 ${UNDO_MAX - used - 1} 次）`);
  }
  function waitOffer(text) {
    S.offerWait = true;
    const o = ovEl();
    o.innerHTML = `<div class="m3-card"><h2>等對方回覆</h2><div class="bm-spin"></div><p>${esc(text)}</p><div class="row-btns"><button class="btn-pass" data-k="x">收回</button></div></div>`;
    o.classList.add('show');
    o.querySelector('[data-k=x]').onclick = () => { S.offerWait = false; closeDialog(); net.update(tp(S.tid), { offer: null }); };
  }
  async function answerOffer(of) {
    const t = S.t, opp = oppOf(t);
    H.sound('tick');
    const txt = of.k === 'draw' ? `${esc(opp.nick)} 提議<b>和棋</b>，雙方退回籌碼。` : `${esc(opp.nick)} 想要<b>悔棋</b>（退回 ${of.n} 步）。`;
    H.speak('ru', of.k === 'draw' ? '對方提議和棋，你同意嗎？' : '對方想悔棋，你同意嗎？');
    S.answering = of.at;
    const k = await dialog(`<h2>${of.k === 'draw' ? '🤝 對方提和' : '↩ 對方請求悔棋'}</h2><p>${txt}</p>`, [['no', '不同意'], ['yes', '同意']]);
    if (!S.tid || S.answering !== of.at) return;
    S.answering = 0;
    await txn(net, [tp(S.tid)], o => {
      const t2 = o.get(tp(S.tid));
      if (!t2 || !t2.offer || t2.offer.at !== of.at || t2.res) return false;
      if (k !== 'yes') { o.update(tp(S.tid), { offer: null, emo: { from: net.uid, t: of.k === 'draw' ? '不好意思，我想再下下看' : '這步就不悔了吧', at: now() } }); return true; }
      if (of.k === 'draw') o.update(tp(S.tid), { offer: null, res: { w: 'draw', why: '雙方同意和棋', at: now() }, status: 'over', again: {} });
      else {
        const mv = t2.moves || []; if (mv.length !== of.len) { o.update(tp(S.tid), { offer: null }); return false; }
        const u = Object.assign({}, t2.undo || {}); u[of.from] = (u[of.from] || 0) + 1;
        o.update(tp(S.tid), { offer: null, moves: mv.slice(0, mv.length - of.n), mts: (t2.mts || []).slice(0, mv.length - of.n), mt: now(), undo: u });
      }
      return true;
    }).catch(e => console.warn(e));
  }
  function pickEmote() {
    const o = ovEl();
    o.innerHTML = `<div class="m3-card"><h2>😊 打個招呼</h2><div class="bm-emos">${EMOTES.map((x, i) => `<button data-e="${i}">${x}</button>`).join('')}</div><div class="row-btns"><button class="btn-pass" data-k="x">關閉</button></div></div>`;
    o.classList.add('show');
    o.querySelector('[data-k=x]').onclick = closeDialog;
    o.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
      closeDialog(); if (!S.tid) return;
      if (now() - (S.lastEmo || 0) < 3000) return H.toast('慢一點喔，3 秒後再送');
      S.lastEmo = now(); const t = EMOTES[+b.dataset.e];
      net.update(tp(S.tid), { emo: { from: net.uid, t, at: now() } }); bubble(t, '我');
    });
  }

  // ---------- 結算 ----------
  function settle(t) {
    const p = P();
    p.bm = p.bm || { done: [] };
    if (p.bm.done.includes(t.gid)) return null;
    p.bm.done = p.bm.done.concat([t.gid]).slice(-40);
    const g = t.g, r = t.res, opp = oppOf(t);
    const win = r.w === net.uid, draw = r.w === 'draw';
    const delta = draw ? 0 : win ? t.stake : -t.stake;
    // 積分（Elo）
    const box = g === 'xq' ? (p.xq = p.xq || {}) : (p.go = p.go || {});
    const myR = box.r || 1500, opR = (opp && opp.r) || 1500, nG = box.rn || 0;
    const K = nG < 20 ? 32 : 20, exp = 1 / (1 + Math.pow(10, (opR - myR) / 400));
    const nr = Math.max(800, Math.round(myR + K * ((draw ? .5 : win ? 1 : 0) - exp)));
    const before = g === 'xq' ? xqInfo(p).dan : 0;
    box.r = nr; box.rn = nG + 1;
    box.pw = (box.pw || 0) + (win ? 1 : 0); box.pl = (box.pl || 0) + (!win && !draw ? 1 : 0); box.pd = (box.pd || 0) + (draw ? 1 : 0);
    const after = g === 'xq' ? xqInfo(p).dan : 0;
    if (delta) H.grant(delta, g === 'xq' ? 'xqpvp' : 'gopvp');
    const extra = H.onEnd(g, win) || '';
    H.save();
    if (g === 'xq' && after >= 4) net.set('xlb/' + net.uid, { nick: (p.nickname || '棋友').slice(0, 8), av: p.avatar || '02m', r: nr, dan: after, n: box.rn, at: now() }).catch(() => {});
    return { delta, dr: nr - myR, nr, promo: after > before && after >= 4 ? after : 0, extra };
  }
  async function showEnd(t) {
    const e = E(); if (!e) return;
    e.setOver(resText(t));
    if (S.role === 'spec') { bubble(resText(t)); return; }
    const res = settle(t), r = t.res;
    const win = r.w === net.uid, draw = r.w === 'draw';
    H.sound(win ? 'tick' : 'no');
    H.speak(win ? 'dong' : 'ru', win ? '恭喜你贏了這盤！' : draw ? '和棋，雙方都下得很好。' : '這盤輸了沒關係，再接再厲。');
    let promoHTML = '';
    if (res && res.promo) {
      const line = `恭喜！真人對弈積分達到 ${res.nr}，晉升銀家象棋${DAN_TXT[res.promo]}！`;
      promoHTML = `<div class="xq-promo big"><img src="assets/avdong.webp" alt=""><div><b>大東哥</b><p>${line}</p></div></div>`;
      setTimeout(() => H.speak('dong', `恭喜！晉升銀家象棋${DAN_TXT[res.promo]}！`), 1500);
    }
    const html = `<h2>${win ? '🎉 你贏了！' : draw ? '🤝 和棋' : '這盤輸了'}</h2><p class="m3-big">${esc(r.why)}・共 ${Math.ceil((t.moves || []).length / 2)} 回合</p>${promoHTML}
      ${res ? `<p class="go-prize">${res.delta ? `<i class="coin"></i> ${res.delta > 0 ? '+' : ''}${res.delta} 銀幣` : '籌碼退回'}</p><p class="label-sm">${GAMES[t.g].name}積分 ${res.nr}（${res.dr >= 0 ? '+' : ''}${res.dr}）</p>${res.extra}` : ''}`;
    S.endHTML = html;
    return endOptions(t);
  }
  async function endOptions() {
    const k = await dialog('<button class="m3-x" data-k="look">✕ 看棋盤</button>' + (S.endHTML || ''), [['leave', '回棋館'], ['again', '再來一盤']]);
    if (!S.tid) return;
    if (k === 'leave') return leave(true);
    if (k === 'again') {
      const t2 = S.t;
      if (!t2.guest || !alive(oppOf(t2))) { H.toast('對手已經離開了，改成等新對手入座'); return rehost(); }
      if (!canPay(t2.stake)) return;
      await net.update(tp(S.tid), { ['again.' + net.uid]: true });
      waitAgain();
    }
  }
  function waitAgain() {
    const o = ovEl();
    o.innerHTML = `<div class="m3-card"><h2>再來一盤</h2><div class="bm-spin"></div><p>等對方也按「再來一盤」…</p><div class="row-btns"><button class="btn-pass" data-k="x">不等了，回棋館</button></div></div>`;
    o.classList.add('show');
    o.querySelector('[data-k=x]').onclick = () => { closeDialog(); leave(true); };
    const chk = setInterval(() => { if (!S.tid || !S.t || S.t.status === 'play') { clearInterval(chk); if (S.t && S.t.status === 'play') closeDialog(); } }, 500);
  }
  async function restart() {         // 桌長執行：交換先後手
    const tid = S.tid;
    await txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid));
      if (!t || t.status !== 'over' || !t.guest || !t.again[t.host.uid] || !t.again[t.guest.uid]) return false;
      const red = t.red === t.host.uid ? t.guest.uid : t.host.uid;
      o.update(tp(tid), { status: 'play', red, moves: [], mts: [], mt: now(), res: null, offer: null, undo: {}, again: {}, gid: tid + '-' + now(), startedAt: now() });
      return true;
    }).catch(e => console.warn(e));
  }
  async function rehost() {          // 對手走了：我當桌長，等新對手
    const tid = S.tid, me = mySeat(S.t.g);
    await txn(net, [tp(tid)], o => {
      const t = o.get(tp(tid)); if (!t) return false;
      o.update(tp(tid), { host: me, guest: null, status: 'wait', red: null, moves: [], mts: [], res: null, offer: null, again: {}, gid: null, createdAt: now(), stake: bandOf(t.g, P()), qm: false });
      return true;
    }).catch(e => console.warn(e));
    S.role = 'host'; S.waitAsked = 0; toLobby();
  }

  // ---------- 離開 ----------
  async function leave(force, stay) {
    const t = S.t, tid = S.tid; if (!tid) return true;
    if (!force && S.role !== 'spec' && t && t.status === 'play' && !t.res && t.guest) {
      const k = await dialog('<h2>要離開嗎？</h2><p>這盤還沒下完，現在離開<b>算認輸</b>，會輸掉籌碼。</p>', [['no', '繼續下'], ['yes', '認輸離開']]);
      if (k !== 'yes') return false;
      await writeRes(oppOf(t).uid, '對方離開');
      await new Promise(r => setTimeout(r, 300));
      if (S.t && S.t.res && S.t.gid) settle(S.t);
    }
    await txn(net, [tp(tid)], o => {
      const x = o.get(tp(tid)); if (!x) return false;
      if (S.role === 'spec') { const sp = Object.assign({}, x.spec || {}); delete sp[net.uid]; o.update(tp(tid), { spec: sp }); return true; }
      const amHost = x.host && x.host.uid === net.uid;
      const other = amHost ? x.guest : x.host;
      if (!other || !alive(other)) o.set(tp(tid), { g: x.g, status: null, host: null, guest: null, moves: [], spec: {}, closedAt: now() });
      else o.update(tp(tid), { host: other, guest: null, status: 'wait', red: null, moves: [], mts: [], res: x.status === 'play' && !x.res ? { w: other.uid, why: '對方離開', at: now() } : null, offer: null, again: {}, gid: x.status === 'play' && !x.res ? x.gid : null, createdAt: now(), qm: false });
      return true;
    }).catch(e => console.warn(e));
    const g = tid.slice(0, 2);
    cleanup();
    if (!stay) open(g); else if (S.qm) qmShow();
    return true;
  }
  function bye(msg) { if (!S.tid) return; const g = S.tid.slice(0, 2); cleanup(); H.toast(msg); open(g); }
  function cleanup() {
    if (S.sub) { S.sub(); S.sub = null; }
    clearInterval(S.hb); clearInterval(S.tick);
    const e = E(); if (e) e.leaveOnline();
    S.tid = null; S.role = null; S.t = null; S.lastSync = ''; S.offerWait = false;
    if (!S.qm) closeDialog();
  }

  // ---------- 排行（象棋四段以上） ----------
  function showRank() {
    const o = ovEl();
    o.innerHTML = `<div class="m3-card"><h2>🏆 象棋排行（四段以上）</h2><div class="bm-spin"></div></div>`; o.classList.add('show');
    const off = net.onCol('xlb', rows => {
      off && setTimeout(off, 0);
      rows.sort((a, b) => b.r - a.r);
      const me = rows.findIndex(r => r.id === net.uid);
      const x = xqInfo(P());
      o.innerHTML = `<div class="m3-card bm-rank"><h2>🏆 象棋排行（四段以上）</h2>
        ${rows.length ? `<table class="coins-table">${rows.slice(0, 30).map((r, i) => `<tr class="${r.id === net.uid ? 'me-row' : ''}"><td>${i + 1}</td><td><img src="${avSrc(r.av)}" alt=""> ${esc(r.nick)}</td><td>${DAN_TXT[r.dan] || ''}</td><td><b>${r.r}</b></td></tr>`).join('')}</table>` : '<p>目前還沒有人達到四段，加油搶第一！</p>'}
        <p class="label-sm">${me >= 0 ? `你排第 ${me + 1} 名。` : `你目前：${x.dan ? DAN_TXT[x.dan] : '尚未入段'}・積分 ${x.r}。`}三段棋士在真人對弈積分達 1600 升四段，之後每多 100 分升一段，最高九段。</p>
        <div class="row-btns"><button class="btn-primary" data-k="x">關閉</button></div></div>`;
      o.querySelector('[data-k=x]').onclick = closeDialog;
    });
  }

  G.YJBoardMP = {
    init(h) { H = h; },
    available, open, closeHall,
    active: () => !!S.tid,
    leaveAll: () => S.tid && leave(true, true),
    xqInfo, DAN_TXT,
    _S: S, _tables: () => tables,
  };
})(typeof window !== 'undefined' ? window : globalThis);
