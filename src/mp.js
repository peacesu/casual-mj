/* 麻將茶館 — 多人連線「麻將館」（開桌／入座／桌長手機當主機）
   資料（Firestore）：
     tables/<1..8>                桌況：桌長、模式、籌碼、賽制、狀態、四個座位（map 0..3）
     tables/<n>/game/state        公開牌局（JSON 字串）：各家打出的牌、吃碰、輪到誰、最近事件、結果
     tables/<n>/hands/<0..3>      各座位手牌（只有該玩家可讀）
     tables/<n>/acts/<0..3>       各座位送出的動作與心跳（由桌長手機判定）
   測試：網址加 ?mp=local&mpuid=u1 用瀏覽器本機模擬雲端（同一瀏覽器開多個分頁＝多位玩家） */
(function (G) {
  'use strict';
  const MJ = G.MJ;
  const qs = new URLSearchParams(location.search);
  const LOCAL = qs.get('mp') === 'local';
  const TABLES = 8;
  const TABLE_NAMES = ['福', '祿', '壽', '喜', '財', '吉', '安', '康'];
  // v51 牌桌依籌碼分區：1–4 號 10 銀幣桌、5–6 號 20、7–8 號 30（籌碼由桌號決定，桌長不能改）
  const ZONE = n => +n <= 4 ? 10 : +n <= 6 ? 20 : 30;
  const ZONE_TXT = { 10: '🟢 10 銀幣區（1–4 號桌）', 20: '🟠 20 銀幣區（5–6 號桌）', 30: '🔴 30 銀幣區（7–8 號桌）' };
  const stakeBadge = v => `<span class="stake-bd s${v}">💰 ${v} 銀幣桌<small>每局最多輸 ${STAKES[v].cap}</small></span>`;
  const NPC_FILL = ['dong', 'ru'];
  const ELDERS = ['wang', 'li', 'chen'];
  const QUICK = ['你好，請多指教！', '打得好！', '等我一下喔', '謝謝你的牌', '好險好險', '再來一局吧！'];
  const LIMIT = { senior: { turn: 45, claim: 15, discard: 900, action: 900 }, general: { turn: 15, claim: 8, discard: 500, action: 500 } };
  const now = () => Date.now();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clone = o => JSON.parse(JSON.stringify(o));

  // =====================================================================
  // 網路層：Firestore 或本機模擬（API 相同）
  // =====================================================================
  function makeLocalNet(uid) {
    const KEY = 'yj-mpdb';
    const bc = 'BroadcastChannel' in G ? new BroadcastChannel('yj-mpdb') : null;
    const subs = new Set();
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
    const save = db => localStorage.setItem(KEY, JSON.stringify(db));
    const notify = () => { subs.forEach(f => f()); };
    if (bc) bc.onmessage = () => setTimeout(notify, 0);
    G.addEventListener('storage', e => { if (e.key === KEY) setTimeout(notify, 0); });
    const changed = () => { if (bc) bc.postMessage(1); setTimeout(notify, 0); };
    const setPath = (o, path, v) => { const ks = path.split('.'); let x = o; ks.slice(0, -1).forEach(k => { if (x[k] == null || typeof x[k] !== 'object') x[k] = {}; x = x[k]; }); x[ks[ks.length - 1]] = v; };
    const ops = db => ({
      get: p => (db[p] ? clone(db[p]) : null),
      set: (p, d, merge) => { db[p] = merge && db[p] ? Object.assign(db[p], clone(d)) : clone(d); },
      update: (p, f) => { if (!db[p]) db[p] = {}; for (const k in f) setPath(db[p], k, clone(f[k])); },
    });
    return {
      uid, local: true,
      async get(p) { return ops(load()).get(p); },
      async set(p, d, merge) { const db = load(); ops(db).set(p, d, merge); save(db); changed(); },
      async update(p, f) { const db = load(); ops(db).update(p, f); save(db); changed(); },
      async batch(list) { const db = load(); const o = ops(db); list.forEach(([m, p, d]) => o[m](p, d)); save(db); changed(); },
      async tx(fn) { const db = load(); const r = await fn(ops(db)); save(db); changed(); return r; },
      onDoc(p, cb) { let last; const f = () => { const v = load()[p] || null; const s = JSON.stringify(v); if (s !== last) { last = s; cb(v ? clone(v) : null); } }; subs.add(f); setTimeout(f, 0); return () => subs.delete(f); },
      onCol(prefix, cb) { let last; const f = () => { const db = load(); const rows = Object.keys(db).filter(k => k.startsWith(prefix + '/') && k.split('/').length === prefix.split('/').length + 1).map(k => Object.assign({ id: k.split('/').pop() }, db[k])); const s = JSON.stringify(rows); if (s !== last) { last = s; cb(clone(rows)); } }; subs.add(f); setTimeout(f, 0); return () => subs.delete(f); },
    };
  }
  function makeFireNet(db, uid) {
    const ref = p => db.doc(p);
    const data = s => (s && (typeof s.exists === 'function' ? s.exists() : s.exists) ? s.data() : null);
    return {
      uid, local: false,
      async get(p) { return data(await ref(p).get()); },
      set(p, d, merge) { return ref(p).set(d, merge ? { merge: true } : undefined); },
      update(p, f) { return ref(p).update(f); },
      batch(list) { const b = db.batch(); list.forEach(([m, p, d]) => m === 'set' ? b.set(ref(p), d) : b.update(ref(p), d)); return b.commit(); },
      tx(fn) {
        return db.runTransaction(async t => {
          const cache = {};
          for (const p of fn.reads || []) cache[p] = data(await t.get(ref(p)));
          return fn({ get: p => cache[p] ? clone(cache[p]) : null, set: (p, d) => t.set(ref(p), d), update: (p, f) => t.update(ref(p), f) });
        });
      },
      onDoc(p, cb) { return ref(p).onSnapshot(s => cb(data(s)), e => console.warn('[連線]', p, e && e.code)); },
      onCol(p, cb) { return db.collection(p).onSnapshot(q => cb(q.docs.map(d => Object.assign({ id: d.id }, d.data()))), e => console.warn('[連線]', p, e && e.code)); },
    };
  }
  // 交易：先宣告要讀哪些文件（Firestore 交易必須先讀後寫）
  const txn = (net, reads, fn) => { fn.reads = reads; return net.tx(fn); };

  // =====================================================================
  // 狀態
  // =====================================================================
  let H = null;            // ui.js 提供的介面
  let net = null;
  let tables = {};         // id -> table doc
  let unsubTables = null;
  const S = {              // 我的連線狀態
    seatTable: null, seat: null,   // 坐在哪一桌、哪個座位
    inGame: false, ghost: false,   // 在牌局畫面中／已離座但等本局結束結算
    gameId: null, lastSeq: 0, phaseId: null, handSeq: -1, hand: [], state: null,
    subs: [], hbTimer: null, filter: 'all', savedMode: null, resultShown: null, lastChat: 0,
  };
  let HOST = null;         // 我是桌長時的主機物件

  const P = () => H.profile();
  const tPath = id => 'tables/' + id;
  const seatsOf = t => [0, 1, 2, 3].map(i => (t && t.seats && t.seats[i]) || null);
  const humans = t => seatsOf(t).filter(Boolean);
  const STAKES = MJ.STAKES;

  function available() {
    if (LOCAL) return true;
    const c = G.YJAccount.cloud();
    return c.backend === 'firebase' && c.status === 'on';
  }
  function ensureNet() {
    if (net) return net;
    if (LOCAL) net = makeLocalNet(qs.get('mpuid') || 'u' + Math.random().toString(36).slice(2, 7));
    else { const c = G.YJAccount.cloud(); net = makeFireNet(c.db, c.uid); }
    return net;
  }
  const mySeatInfo = () => {
    const p = P();
    return { uid: net.uid, playerId: p.playerId, nickname: p.nickname, avatar: p.avatar, openLine: (p.openLine || '').slice(0, 20), coins: p.coins, joinedAt: now(), hb: now() };
  };
  const staleSeat = s => s && s.hb && now() - s.hb > 90000;

  // =====================================================================
  // 麻將館畫面
  // =====================================================================
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const avSrc = a => `assets/av${/^(\d\d[mf]|dong|ru)$/.test(a) ? a : '02m'}.webp`;
  const modeTxt = m => (m === 'general' ? '一般' : '高齡');
  const matchTxt = m => (m === 'circle' ? '一圈 4 局' : '單局');

  function hallScreen() {
    let s = document.getElementById('scr-hall');
    if (!s) { s = el('section', 'screen hall-screen'); s.id = 'scr-hall'; document.body.appendChild(s); }
    return s;
  }
  function openHall() {
    if (!available()) { H.toast('請先用 LINE 或 Google 登入，才能和真人一起打'); H.say('要先用LINE或Google登入，才能進茶館大廳'); return; }
    if (!P()) return;
    ensureNet();
    hallScreen().classList.add('show');
    if (!unsubTables) unsubTables = net.onCol('tables', rows => { tables = {}; rows.forEach(r => { tables[r.id] = r; }); onTables(); });
    renderHall();
    H.say('歡迎來到茶館大廳，可以開桌，也可以坐到別人的桌');
  }
  function closeHall() {
    if (S.seatTable && !S.inGame) leaveSeat();
    hallScreen().classList.remove('show');
    H.render(); H.home();
  }

  function tableState(t) {
    const hs = humans(t);
    if (!t || !t.status || t.status === 'empty' || !hs.length) return 'empty';
    if (t.status === 'playing') return 'playing';
    return hs.length >= 4 ? 'full' : 'waiting';
  }
  const ST_TXT = { empty: '空桌', waiting: '等待中', full: '已滿', playing: '打牌中' };

  function renderHall() {
    const s = hallScreen();
    if (!s.classList.contains('show')) return;
    const p = P(); if (!p) return;
    const myT = S.seatTable ? tables[S.seatTable] : null;
    const online = Object.values(tables).reduce((n, t) => n + humans(t).filter(x => !staleSeat(x)).length, 0);
    const list = [];
    for (let i = 1; i <= TABLES; i++) {
      const t = tables[i] || { id: String(i) };
      const st = tableState(t);
      if (S.filter === 'senior' && (st === 'empty' || t.mode !== 'senior')) continue;
      if (S.filter === 'general' && (st === 'empty' || t.mode !== 'general')) continue;
      if (S.filter === 'open' && !(st === 'waiting' || st === 'empty')) continue;
      const z = ZONE(i);
      if (!list.zones) list.zones = {};
      if (!list.zones[z]) { list.zones[z] = 1; list.push(`<div class="zone-h z${z}">${ZONE_TXT[z]}</div>`); }
      list.push(tableCard(i, t, st));
    }
    const fl = H.flags();
    s.innerHTML = `<div class="hall-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" title="回樂活小鎮" role="button" tabindex="0"><button class="icon-btn" id="hall-back">← 麻將茶館</button><h2>🀄 茶館大廳</h2><span class="hall-coins"><i class="coin"></i>${p.coins}</span></div>
      <div class="hall-toggles"><button id="hf-ai" class="${fl.assist ? 'on' : ''}">🤖 AI 輔助 <b>${fl.assist ? '開' : '關'}</b></button><button id="hf-auto" class="${fl.auto ? 'on' : ''}">🙋 代打 <b>${fl.auto ? '開' : '關'}</b></button></div>
      <p class="hall-sub">在線 ${online} 人｜開桌當桌長，或坐到別人的桌；空位開局時由電腦補上</p>
      ${myT ? myTableBox(myT) : `<div class="hall-actions"><button class="btn-primary btn-big" id="hall-open">＋ 開桌</button><button class="btn-pass" id="hall-quick">⚡ 快速入座</button></div>`}
      <div class="hall-filter">${[['all', '全部'], ['senior', '高齡桌'], ['general', '一般桌'], ['open', '有空位']].map(([k, n]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="hall-grid">${list.join('') || '<p class="label-sm">沒有符合的牌桌</p>'}</div>
      <p class="label-sm hall-note">高齡桌出牌 45 秒、一般桌 15 秒，時間到自動打出 AI 建議的牌。中途離開由電腦代打完這一局，輸贏照算。</p>`;
    s.querySelector('#hall-back').addEventListener('click', closeHall);
    s.querySelector('#hf-ai').addEventListener('click', () => { H.toggleAssist(); renderHall(); });
    s.querySelector('#hf-auto').addEventListener('click', () => { H.toggleAuto(); renderHall(); });
    s.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { S.filter = b.dataset.f; renderHall(); }));
    const ob = s.querySelector('#hall-open'); if (ob) ob.addEventListener('click', () => openTableDialog());
    const qb = s.querySelector('#hall-quick'); if (qb) qb.addEventListener('click', quickSeat);
    s.querySelectorAll('[data-join]').forEach(b => b.addEventListener('click', () => joinSeat(b.dataset.join, +b.dataset.seat)));
    s.querySelectorAll('[data-opent]').forEach(b => b.addEventListener('click', () => openTableDialog(b.dataset.opent)));
    bindMyTable(s, myT);
    s.querySelectorAll('.seat-nm').forEach(sp => { sp.textContent = sp.dataset.nm; });
  }
  function seatHTML(t, i, st) {
    const x = seatsOf(t)[i];
    const host = x && t.hostUid === x.uid;
    if (x) return `<div class="seat ${x.uid === net.uid ? 'me' : ''}"><img class="avatar" src="${avSrc(x.avatar)}" alt="">${host ? '<span class="crown">👑</span>' : ''}<b class="seat-nm" data-nm="${esc(x.nickname)}"></b><small>${esc(x.playerId)}</small>${staleSeat(x) ? '<small class="off">離線</small>' : ''}</div>`;
    if (st === 'playing') return `<div class="seat npc"><span>電腦</span></div>`;
    if (st === 'empty') return `<div class="seat empty"><span>空位</span></div>`;
    return `<button class="seat empty join" data-join="${t.id}" data-seat="${i}">＋ 入座</button>`;
  }
  function tableCard(i, t, st) {
    const tags = st === 'empty' ? '' : `<span class="tg ${t.mode}">${modeTxt(t.mode)}</span><span class="tg">${matchTxt(t.matchType)}</span>`;
    return `<div class="tcard z${ZONE(i)} st-${st} ${S.seatTable === String(i) ? 'mine' : ''}"><div class="tc-head"><b>${i} 號${TABLE_NAMES[i - 1]}桌</b><span class="tc-st">● ${ST_TXT[st]}</span></div>
      ${stakeBadge(ZONE(i))}<div class="tc-tags">${tags}</div><div class="tc-seats">${[0, 1, 2, 3].map(s => seatHTML(Object.assign({ id: String(i) }, t), s, st)).join('')}</div>
      ${st === 'empty' && !S.seatTable ? `<button class="btn-pass tc-open" data-opent="${i}">在這桌開桌</button>` : ''}</div>`;
  }
  function myTableBox(t) {
    const amHost = t.hostUid === net.uid;
    const n = humans(t).length;
    return `<div class="my-table"><div class="mt-title">你在 <b>${t.id} 號${TABLE_NAMES[t.id - 1]}桌</b>　${modeTxt(t.mode)}・${matchTxt(t.matchType)}</div>${stakeBadge(ZONE(t.id))}
      <p class="label-sm">${amHost ? `你是桌長 👑，現在 ${n} 位真人，空位開局時補電腦。` : `等桌長開局（目前 ${n} 位真人）。`}</p>
      <div class="quick-say">${QUICK.map((q, i) => `<button data-q="${i}">${q}</button>`).join('')}</div>
      <div class="row-btns">${amHost ? '<button class="btn-pass" id="mt-set">桌設定</button>' : ''}<button class="btn-pass" id="mt-leave">離座</button>${amHost ? '<button class="btn-primary btn-big" id="mt-start">開局 ▶</button>' : ''}</div></div>`;
  }
  function bindMyTable(s, t) {
    if (!t) return;
    const b = id => s.querySelector(id);
    if (b('#mt-leave')) b('#mt-leave').addEventListener('click', () => leaveSeat());
    if (b('#mt-start')) b('#mt-start').addEventListener('click', startTable);
    if (b('#mt-set')) b('#mt-set').addEventListener('click', () => openTableDialog(t.id, true));
    s.querySelectorAll('.quick-say [data-q]').forEach(x => x.addEventListener('click', () => sendQuick(QUICK[+x.dataset.q])));
  }

  // ---------- 開桌設定 ----------
  function openTableDialog(id, edit) {
    const p = P();
    const t = id ? tables[id] : null;
    const cur = edit && t ? { mode: t.mode, stake: ZONE(id), matchType: t.matchType } : { mode: H.settings.mode || 'senior', stake: id ? ZONE(id) : 10, matchType: 'single' };
    const sh = document.getElementById('result-sheet');
    const seg = (key, opts) => `<div class="seg mp-seg" data-k="${key}">${opts.map(([v, n, d]) => `<button data-v="${v}" class="${String(cur[key]) === String(v) ? 'on' : ''}" ${d ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
    sh.innerHTML = `<h2>${edit ? '桌設定' : '開桌設定'}</h2>
      <div class="set-row col"><span>模式</span>${seg('mode', [['senior', '高齡（出牌 45 秒）'], ['general', '一般（出牌 15 秒）']])}</div>
      ${id ? `<div class="set-row col"><span>籌碼（依桌號固定）</span>${stakeBadge(ZONE(id))}</div>` : `<div class="set-row col"><span>要開哪一區的桌？</span>${seg('stake', [10, 20, 30].map(v => [v, `${v} 銀幣桌（最多輸 ${STAKES[v].cap}）`, p.coins < STAKES[v].cap]))}</div>`}
      <div class="set-row col"><span>賽制</span>${seg('matchType', [['single', '單局'], ['circle', '一圈 4 局']])}</div>
      <p class="label-sm">玩家銀幣要不少於單局上限才能入座。AI 輔助、代打、語音等由每位玩家在牌局裡自己設定。</p>
      <div class="row-btns"><button class="btn-pass" id="ot-cancel">取消</button><button class="btn-primary" id="ot-ok">${edit ? '儲存' : '開桌'}</button></div>`;
    sh.querySelectorAll('.mp-seg').forEach(g => g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      g.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on');
      cur[g.dataset.k] = g.dataset.k === 'stake' ? +b.dataset.v : b.dataset.v;
    })));
    sh.querySelector('#ot-cancel').addEventListener('click', () => document.getElementById('ov-result').classList.remove('show'));
    sh.querySelector('#ot-ok').addEventListener('click', async () => {
      document.getElementById('ov-result').classList.remove('show');
      if (edit) { await net.update(tPath(id), { mode: cur.mode, stake: ZONE(id), matchType: cur.matchType, updatedAt: now() }); H.toast('桌設定已更新'); }
      else openTable(id, cur);
    });
    document.getElementById('ov-result').classList.add('show');
  }

  function canSit(stake) {
    const p = P();
    if (p.coins < STAKES[stake].cap) { H.toast(`銀幣要有 ${STAKES[stake].cap} 以上才能坐 ${stake} 籌碼桌`); H.say('銀幣不夠坐這一桌喔'); return false; }
    if (G.YJAccount.roundsToday(p) >= H.dailyLimit()) { H.toast('今天的局數打完了，明天再來'); return false; }
    return true;
  }

  async function openTable(id, cfg) {
    if (!canSit(cfg.stake)) return;
    if (S.seatTable) await leaveSeat(true);
    if (id) cfg.stake = ZONE(id);
    const ids = id ? [String(id)] : Array.from({ length: TABLES }, (_, i) => String(i + 1)).filter(x => ZONE(x) === cfg.stake);
    const me = mySeatInfo();
    let got = null;
    for (const tid of ids) {
      try {
        got = await txn(net, [tPath(tid)], t => {
          const cur = t.get(tPath(tid));
          const live = cur && cur.status !== 'empty' && humans(cur).some(x => !staleSeat(x));
          if (live) return null;
          t.set(tPath(tid), { no: +tid, name: TABLE_NAMES[tid - 1], status: 'waiting', hostUid: me.uid, mode: cfg.mode, stake: ZONE(tid), matchType: cfg.matchType,
            seats: { 0: me, 1: null, 2: null, 3: null }, createdAt: now(), updatedAt: now(), gameNo: (cur && cur.gameNo) || 0 });
          return tid;
        });
      } catch (e) { console.warn(e); }
      if (got) break;
    }
    if (!got) { H.toast(id ? '這張桌子剛被別人開走了' : `${cfg.stake} 銀幣區目前沒有空桌，請入座別人的桌或換一區`); return; }
    sat(got, 0);
    H.toast(`開桌成功！你是 ${got} 號桌桌長`); H.say('開桌成功，你是桌長，隨時可以開局');
  }

  async function joinSeat(tid, seat) {
    const t = tables[tid];
    const zs = ZONE(tid);
    if (!t || !canSit(zs)) return;
    if (zs > 10 && !confirm(`這是 ${zs} 銀幣桌：底 ${STAKES[zs].base}、每台 ${STAKES[zs].perTai}，每局最多輸 ${STAKES[zs].cap} 銀幣。\n確定要入座嗎？`)) return;
    if (S.seatTable && S.seatTable !== tid) await leaveSeat(true);
    const me = mySeatInfo();
    const ok = await txn(net, [tPath(tid)], tx => {
      const cur = tx.get(tPath(tid));
      if (!cur || cur.status === 'playing' || cur.status === 'empty') return false;
      const ss = seatsOf(cur);
      if (ss.some(x => x && x.uid === me.uid)) return true;
      if (ss[seat] && !staleSeat(ss[seat])) return false;
      tx.update(tPath(tid), { ['seats.' + seat]: me, updatedAt: now() });
      return true;
    }).catch(e => { console.warn(e); return false; });
    if (!ok) { H.toast('這個位子剛被坐走了'); return; }
    sat(tid, seat);
    H.toast('入座成功，等桌長開局'); H.say('入座成功');
  }
  async function quickSeat() {
    const p = P();
    const cand = Object.values(tables).filter(t => tableState(t) === 'waiting' && p.coins >= STAKES[ZONE(t.id)].cap)
      .sort((a, b) => ZONE(a.id) - ZONE(b.id) || (b.mode === H.settings.mode) - (a.mode === H.settings.mode) || humans(b).length - humans(a).length);
    for (const t of cand) { const i = seatsOf(t).findIndex(x => !x); if (i >= 0) return joinSeat(t.id, i); }
    openTableDialog();
  }
  function sat(tid, seat) {
    S.seatTable = String(tid); S.seat = seat;
    clearInterval(S.hbTimer);
    S.hbTimer = setInterval(heartbeat, 20000);
    watchTable();
    renderHall();
  }
  function heartbeat() {
    if (!S.seatTable) return;
    const upd = { ['seats.' + S.seat + '.hb']: now() };
    if (HOST) upd.hostHb = now();
    net.update(tPath(S.seatTable), upd).catch(() => { });
    if (S.inGame) net.set(tPath(S.seatTable) + '/acts/' + S.seat, { uid: net.uid, hb: now() }, true).catch(() => { });
  }

  async function leaveSeat(silent) {
    const tid = S.seatTable, seat = S.seat;
    if (!tid) return;
    const t = tables[tid];
    if (S.inGame && t && t.status === 'playing') {   // 牌局中：電腦代打完這一局
      sendAct({ type: 'leave' });
      S.ghost = true; S.inGame = false;
      exitGameView();
      H.toast('這一局由電腦幫你打完，輸贏照算');
    } else {
      await removeSeat(tid, seat, net.uid);
      stopTableSubs();
      S.seatTable = null; S.seat = null;
      clearInterval(S.hbTimer);
    }
    if (!silent) { H.toast('已離座'); renderHall(); }
  }
  async function removeSeat(tid, seat, uid) {
    await txn(net, [tPath(tid)], tx => {
      const cur = tx.get(tPath(tid));
      if (!cur) return;
      const ss = seatsOf(cur);
      if (!ss[seat] || ss[seat].uid !== uid) return;
      ss[seat] = null;
      const rest = ss.map((x, i) => x && [i, x]).filter(Boolean).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
      if (!rest.length) { tx.set(tPath(tid), { no: cur.no, name: cur.name, status: 'empty', seats: { 0: null, 1: null, 2: null, 3: null }, gameNo: cur.gameNo || 0, updatedAt: now() }); return; }
      const upd = { ['seats.' + seat]: null, updatedAt: now() };
      if (cur.hostUid === uid) upd.hostUid = rest[0][1].uid;   // 桌長交給最早入座的真人
      tx.update(tPath(tid), upd);
    }).catch(e => console.warn(e));
  }

  // ---------- 快捷語 ----------
  function sendQuick(text) {
    if (!S.seatTable || now() - S.lastChat < 2500) return;
    S.lastChat = now();
    net.update(tPath(S.seatTable), { chat: { seat: S.seat, uid: net.uid, text, t: now() } }).catch(() => { });
  }
  let lastChatT = 0;
  function onChat(t) {
    const c = t.chat;
    if (!c || c.t <= lastChatT || now() - c.t > 15000) return;
    lastChatT = c.t;
    const x = seatsOf(t)[c.seat];
    const who = x ? x.nickname : '牌友';
    if (S.inGame) H.mpBubble(rot(c.seat), c.text, c.uid === net.uid);
    else H.toast(`💬 ${who}：${c.text}`);
    if (c.uid !== net.uid) H.say(c.text);
  }

  // =====================================================================
  // 桌況監聽
  // =====================================================================
  function onTables() {
    if (S.seatTable) {
      const t = tables[S.seatTable];
      const still = t && seatsOf(t).some(x => x && x.uid === net.uid);
      if (!still && !S.ghost) { stopTableSubs(); S.seatTable = null; S.seat = null; clearInterval(S.hbTimer); H.toast('你已經不在這桌了'); if (S.inGame) exitGameView(); }
    }
    renderHall();
  }
  function stopTableSubs() { S.subs.forEach(f => { try { f(); } catch (e) { } }); S.subs = []; }
  function watchTable() {
    stopTableSubs();
    const tid = S.seatTable;
    S.subs.push(net.onDoc(tPath(tid), t => {
      if (!t) return;
      tables[tid] = Object.assign({ id: tid }, t);
      onChat(t);
      // 桌長開局：進入牌局畫面
      if (t.status === 'playing' && t.lock && t.lock[S.seat] && t.lock[S.seat].uid === net.uid && S.gameId !== t.gameNo && !S.ghost) enterGame(t);
      if (t.hostUid === net.uid && t.status === 'playing' && !HOST && S.gameId === t.gameNo && S.inGame) {
        // 我剛被交接成桌長，但不是開局的人：本局以流局結束
        abortRound('桌長離線，這一局以流局結束（不計輸贏）');
      }
      checkHostAlive(t);
      renderHall();
    }));
    S.subs.push(net.onDoc(tPath(tid) + '/game/state', g => { if (g && g.json) onGameState(JSON.parse(g.json)); }));
    S.subs.push(net.onDoc(tPath(tid) + '/hands/' + S.seat, h => { if (h && h.uid === net.uid) { S.hand = h.hand || []; S.handSeq = h.seq; if (S.state) onGameState(S.state, true); } }));
  }
  function checkHostAlive(t) {
    clearTimeout(S.hostCheck);
    if (t.status !== 'playing' || t.hostUid === net.uid) return;
    S.hostCheck = setTimeout(async () => {
      const cur = tables[S.seatTable];
      if (!cur || cur.status !== 'playing' || !cur.hostHb || now() - cur.hostHb < 40000) return;
      // 桌長超過 40 秒沒心跳：由最早入座的真人接手，本局流局
      const rest = seatsOf(cur).map((x, i) => x && [i, x]).filter(v => v && v[1].uid !== cur.hostUid && !staleSeat(v[1])).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
      if (!rest.length || rest[0][1].uid !== net.uid) return;
      const host = cur.hostUid;
      await txn(net, [tPath(S.seatTable)], tx => {
        const c = tx.get(tPath(S.seatTable)); if (!c || c.hostUid !== host) return;
        const hs = seatsOf(c).map((x, i) => x && x.uid === host ? i : -1).filter(i => i >= 0);
        const upd = { status: 'waiting', hostUid: net.uid, aborted: now(), updatedAt: now() };
        hs.forEach(i => { upd['seats.' + i] = null; });
        tx.update(tPath(S.seatTable), upd);
      }).catch(e => console.warn(e));
    }, 42000);
  }

  // =====================================================================
  // 開局（桌長）與主機
  // =====================================================================
  async function startTable() {
    const tid = S.seatTable;
    const t = tables[tid];
    if (!t || t.hostUid !== net.uid) return;
    if (G.YJAccount.roundsToday(P()) >= H.dailyLimit()) { H.toast('你今天的局數打完了'); return; }
    const npcPool = NPC_FILL.concat([ELDERS[Math.floor(Math.random() * 3)]]);
    const lock = await txn(net, [tPath(tid)], tx => {
      const cur = tx.get(tPath(tid));
      if (!cur || cur.hostUid !== net.uid || cur.status === 'playing') return null;
      const ss = seatsOf(cur).map(x => (x && staleSeat(x) && x.uid !== net.uid ? null : x));
      let n = 0;
      const lk = ss.map(x => x ? { uid: x.uid, nickname: x.nickname, avatar: x.avatar, playerId: x.playerId, openLine: x.openLine || '', coins: x.coins } : { npc: npcPool[n++] });
      const gameNo = (cur.gameNo || 0) + 1;
      tx.update(tPath(tid), { status: 'playing', lock: lk, gameNo, startAt: now() + 3000, hostHb: now(), updatedAt: now(), aborted: null });
      return { lk, gameNo };
    }).catch(e => { console.warn(e); return null; });
    if (!lock) { H.toast('開局失敗，請再試一次'); return; }
    startHost(tid, t, lock.lk, lock.gameNo);
  }

  function startHost(tid, t, lock, gameNo) {
    if (HOST && HOST.tid === tid) { HOST.nextRound(lock, gameNo); return; }
    const mode = t.mode === 'general' ? 'general' : 'senior';
    const L = LIMIT[mode];
    const h = { tid, mode, L, lock, gameNo, seq: 0, phaseId: 0, events: [], acts: {}, lastSeen: {}, auto: {}, left: {}, waiters: {}, handSeq: [0, 0, 0, 0], handJson: ['', '', '', ''], match: null, stopped: false, unsub: [] };
    HOST = h;
    const g = new MJ.Game(null, { difficulty: 'normal', assistOn: true });
    h.g = g;
    g.stake = Object.assign({}, STAKES[ZONE(t.id || t.no)] || STAKES[10]);
    g.dealer = 0;
    const p = (seat) => g.players[seat];
    // ---- 發布狀態 ----
    let pubQueued = false;
    h.publish = async () => {
      const list = [];
      g.players.forEach((pl, i) => {
        if (!h.lock[i].uid) return;
        const hj = JSON.stringify(pl.hand);
        if (hj !== h.handJson[i]) { h.handJson[i] = hj; h.handSeq[i] = h.seq; list.push(['set', `${tPath(tid)}/hands/${i}`, { uid: h.lock[i].uid, hand: pl.hand.slice(), seq: h.seq, gameNo: h.gameNo }]); }
      });
      const st = {
        gameNo: h.gameNo, seq: h.seq, mode, dealer: g.dealer, streak: g.streak, wall: g.wallLeft(), stake: g.stake,
        players: g.players.map((pl, i) => ({ name: pl.name, coins: pl.coins, melds: pl.melds, flowers: pl.flowers, river: pl.river, handN: pl.hand.length,
          npc: h.lock[i].npc || null, uid: h.lock[i].uid || null, avatar: h.lock[i].avatar || null, openLine: h.lock[i].openLine || '', auto: !!(h.auto[i] || h.left[i]) })),
        events: h.events.slice(-14), phase: h.phase || null, handSeq: h.handSeq.slice(), match: h.match, result: h.result || null, startAt: h.startAt,
      };
      list.push(['set', `${tPath(tid)}/game/state`, { json: JSON.stringify(st), seq: h.seq, gameNo: h.gameNo }]);
      try { await net.batch(list); } catch (e) { console.warn('[主機發布]', e && (e.code || e.message)); }
    };
    const schedule = () => { if (pubQueued) return; pubQueued = true; Promise.resolve().then(() => { pubQueued = false; h.publish(); }); };
    // ---- 等待玩家動作 ----
    const online = s => !h.left[s] && (now() - (h.lastSeen[s] || h.startAt || now()) < 25000);
    h.unsub.push(...[0, 1, 2, 3].map(s => net.onDoc(`${tPath(tid)}/acts/${s}`, a => {
      if (!a) return;
      h.lastSeen[s] = now();
      if (!h.lock[s] || a.uid !== h.lock[s].uid) return;
      if (a.json) {
        const act = JSON.parse(a.json);
        if (act.type === 'leave') { h.left[s] = true; schedule(); }
        else if (act.type === 'autoOff') { h.auto[s] = false; schedule(); }
        const w = h.waiters[s];
        if (w && act.pid === w.pid) { delete h.waiters[s]; w.resolve(act); }
      }
    })));
    function ask(seat, phase, limitSec, fallback, validate) {
      return new Promise(resolve => {
        const pid = ++h.phaseId;
        const done = v => { clearTimeout(timer); delete h.waiters[seat]; resolve(v); };
        let timer;
        if (h.left[seat] || h.auto[seat] || !online(seat)) {   // 離座／代打／離線：電腦直接打
          setTimeout(() => done(fallback()), L.discard);
          return;
        }
        h.waiters[seat] = { pid, resolve: act => { const v = validate(act); done(v || fallback()); } };
        timer = setTimeout(() => { h.auto[seat] = true; schedule(); done(fallback()); }, (limitSec + 12) * 1000);   // 多留時間給牌友說話
        phase.pid = pid;
        if (phase.kind === 'claim') {   // 同一張牌可能同時問好幾位：合併成一個階段
          const prev = h.phase && h.phase.kind === 'claim' && h.phase.k === phase.k && h.phase.from === phase.from && h.phase.seq === h.seq ? h.phase : null;
          h.phase = prev || { kind: 'claim', k: phase.k, from: phase.from, seq: h.seq, asks: {} };
          h.phase.asks[seat] = { pid, opts: phase.opts };
        } else h.phase = Object.assign({ seat, seq: h.seq }, phase);
        h.phase.limit = limitSec;
        schedule();
      });
    }
    const hasK = (arr, k) => arr.includes(k);
    g.io = {
      event(type, d) {
        h.seq++;
        if (type === 'dealt') { h.phase = null; h.result = null; }
        const dd = clone(d || {});
        if (type === 'roundEnd') { dd.hands = g.players.map(pl => pl.hand.slice()); h.result = dd; h.phase = null; }
        h.events.push({ seq: h.seq, type, d: dd });
        if (h.events.length > 30) h.events.splice(0, h.events.length - 30);
        if (type !== 'flower' || h.seq % 3 === 0) schedule();
        else schedule();
      },
      async pause(kind) { h.phase = null; schedule(); await sleep(kind === 'discard' ? L.discard : L.action); },
      humanTurn(opts, seat) {
        const pl = p(seat);
        return ask(seat, { kind: 'turn', opts: { drawn: opts.drawn, canWin: opts.canWin, kongs: opts.kongs } }, L.turn,
          () => g.aiTurn(pl, opts),
          a => {
            if (a.type === 'win' && opts.canWin) return { type: 'win' };
            if (a.type === 'kong' && opts.kongs.some(x => x.k === a.k && x.kind === a.kind)) return { type: 'kong', k: a.k, kind: a.kind };
            if (a.type === 'discard' && hasK(pl.hand, a.k)) return { type: 'discard', k: a.k };
            return null;
          });
      },
      humanClaim(c, seat) {
        return ask(seat, { kind: 'claim', k: c.k, from: c.from, opts: c.opts }, L.claim,
          () => (h.left[seat] || h.auto[seat] || !online(seat)) ? g.recommendClaim(c.k, c.from, c.opts, seat) : (c.opts.win ? { type: 'win' } : { type: 'pass' }),
          a => {
            if (a.type === 'pass') return { type: 'pass' };
            if (a.type === 'win' && c.opts.win) return { type: 'win' };
            if ((a.type === 'pong' && c.opts.pong) || (a.type === 'kong' && c.opts.kong)) return { type: a.type };
            if (a.type === 'chow' && a.pair && c.opts.chows.some(x => x[0] === a.pair[0] && x[1] === a.pair[1])) return { type: 'chow', pair: a.pair };
            return null;
          });
      },
    };
    h.setupPlayers = () => {
      g.players.forEach((pl, i) => {
        const lk = h.lock[i];
        pl.human = !!lk.uid;
        pl.name = lk.uid ? lk.nickname : G.YJAudio.NPC[lk.npc].name;
        if (lk.uid && typeof lk.coins === 'number') pl.coins = lk.coins;
        else if (!lk.uid) pl.coins = 1000;
      });
      h.auto = {}; h.left = {};
    };
    h.runRound = async () => {
      h.setupPlayers();
      h.startAt = now() + 3000;
      if (t.matchType === 'circle' && (!h.match || h.match.n >= 4)) h.match = { n: 0, total: [0, 0, 0, 0], startDealer: g.dealer };
      if (h.match) { g.dealer = (h.match.startDealer + h.match.n) % 4; g.streak = 0; }
      h.result = null; h.phase = null; h.events = [];
      h.seq++; h.events.push({ seq: h.seq, type: 'stage', d: {} });
      await h.publish();
      await sleep(h.mode === 'senior' ? 9000 : 7000);   // 3 秒倒數＋開場語
      if (h.stopped) return;
      let r;
      try { r = await g.playRound(); } catch (e) { console.error('[主機]', e); return; }
      if (h.match) {
        h.match.n++;
        const delta = [0, 0, 0, 0];
        if (r.type === 'win') r.pays.forEach(x => { delta[x.seat] -= x.amt; delta[r.seat] += x.amt; });
        delta.forEach((v, i) => { h.match.total[i] += v; });
      }
      await h.publish();
      // 本局結束：離座的人移出座位；牌桌回到等待
      const leftSeats = Object.keys(h.left).filter(s => h.left[s]).map(Number);
      await txn(net, [tPath(tid)], tx => {
        const cur = tx.get(tPath(tid)); if (!cur || cur.hostUid !== net.uid) return;
        const upd = { status: 'waiting', updatedAt: now() };
        leftSeats.forEach(s => { if (cur.seats && cur.seats[s] && h.lock[s] && cur.seats[s].uid === h.lock[s].uid) upd['seats.' + s] = null; });
        tx.update(tPath(tid), upd);
      }).catch(e => console.warn(e));
    };
    h.nextRound = (lk, gno) => { h.lock = lk; h.gameNo = gno; h.handJson = ['', '', '', '']; h.runRound(); };
    h.stop = () => { h.stopped = true; h.unsub.forEach(f => { try { f(); } catch (e) { } }); };
    h.runRound();
  }

  // =====================================================================
  // 玩家端：把雲端牌局「鏡射」到本機畫面
  // =====================================================================
  const rot = ts => (ts - S.seat + 4) % 4;          // 桌座位 → 本機畫面座位（自己在下方）
  const unrot = ls => (ls + S.seat) % 4;
  function rotD(d) {
    if (!d || typeof d !== 'object') return d;
    const o = clone(d);
    ['seat', 'from', 'dealerSeat'].forEach(k => { if (typeof o[k] === 'number') o[k] = rot(o[k]); });
    if (Array.isArray(o.pays)) o.pays.forEach(x => { x.seat = rot(x.seat); });
    if (Array.isArray(o.hands)) { const hs = []; o.hands.forEach((h, i) => { hs[rot(i)] = h; }); o.hands = hs; }
    return o;
  }
  function enterGame(t) {
    S.gameId = t.gameNo; S.inGame = true; S.lastSeq = 0; S.phaseId = null; S.resultShown = null; S.state = null;
    if (S.savedMode == null) S.savedMode = H.settings.mode;
    H.mpEnter({ mode: t.mode, stake: ZONE(t.id || t.no) });
    hallScreen().classList.remove('show');
    net.set(tPath(S.seatTable) + '/acts/' + S.seat, { uid: net.uid, hb: now() }, true).catch(() => { });
  }
  function exitGameView() {
    H.mpCancelPrompt();
    H.mpExit(S.savedMode);
    S.savedMode = null;
    hallScreen().classList.add('show');
    renderHall();
  }
  function abortRound(msg) {
    if (HOST) { HOST.stop(); HOST = null; }
    H.mpCancelPrompt();
    H.toast(msg); H.say(msg);
    S.inGame = false; S.gameId = null;
    exitGameView();
  }

  function onGameState(st, fromHand) {
    if (!S.seatTable) return;
    if (st.gameNo !== S.gameId && !S.ghost) return;
    S.state = st;
    if (S.ghost) { ghostSettle(st); return; }
    if (!S.inGame) return;
    // 等手牌同步到同一版本，畫面才不會跳
    if (st.handSeq && st.handSeq[S.seat] > S.handSeq) return;
    mirror(st);
    const evs = (st.events || []).filter(e => e.seq > S.lastSeq);
    evs.forEach(e => {
      S.lastSeq = e.seq;
      if (e.type === 'stage') { H.mpStage(stageInfo(st)); return; }
      if (e.type === 'roundEnd') { onRoundEnd(st, e.d); return; }
      H.mpEvent(e.type, rotD(e.d));
    });
    // 輪到我？
    const ph = st.phase;
    const myAsk = ph && (ph.kind === 'turn' ? (ph.seat === S.seat ? { pid: ph.pid, opts: ph.opts } : null) : ph.kind === 'claim' ? (ph.asks && ph.asks[S.seat]) : null);
    if (!myAsk) { if (S.phaseId != null) { H.mpCancelPrompt(); S.phaseId = null; } }
    else if (myAsk.pid !== S.phaseId) {
      H.mpCancelPrompt();
      S.phaseId = myAsk.pid;
      const pid = myAsk.pid;
      const pr = ph.kind === 'turn' ? H.mpTurn(myAsk.opts) : H.mpClaim({ k: ph.k, from: rot(ph.from), opts: myAsk.opts });
      Promise.resolve(pr).then(act => { if (act && S.phaseId === pid) sendAct(Object.assign({ pid }, act)); });
    }
    if (!fromHand) H.render();
  }
  function stageInfo(st) {
    return st.players.map((p, ts) => ({ local: rot(ts), name: p.name, line: p.uid ? (p.openLine || '大家好，請多多指教！') : null, npc: p.npc, avatar: p.avatar, me: ts === S.seat }));
  }
  function mirror(st) {
    const g = H.game;
    const res = st.result;
    st.players.forEach((sp, ts) => {
      const li = rot(ts), pl = g.players[li];
      pl.name = ts === S.seat ? H.myName() : sp.name;
      pl.coins = sp.coins; pl.melds = sp.melds; pl.flowers = sp.flowers; pl.river = sp.river;
      pl.hand = ts === S.seat ? S.hand.slice() : (res && res.hands ? res.hands[ts].slice() : Array(sp.handN).fill(-1));
      pl.human = li === 0;
      pl.seat = li;
    });
    g.wall = Array(Math.max(0, st.wall)).fill(0);
    g.opts.easyTune = { reserve: 0 }; g.opts.difficulty = 'easy'; g.opts.assistOn = false;   // wallLeft() 直接等於剩餘張數
    g.dealer = rot(st.dealer); g.streak = st.streak; g.stake = st.stake;
    if (!g.stats) g.stats = { discards: 0, claims: 0, readyTurns: 0, hintsUsed: 0 };
    H.mpSeats(st.players.map((sp, ts) => ({ local: rot(ts), npc: sp.npc, avatar: sp.avatar, human: !!sp.uid, auto: sp.auto, me: ts === S.seat })));
  }
  function sendAct(act) {
    if (!S.seatTable) return;
    net.set(tPath(S.seatTable) + '/acts/' + S.seat, { uid: net.uid, hb: now(), json: JSON.stringify(act) }).catch(e => console.warn(e));
  }
  function onRoundEnd(st, d) {
    if (S.resultShown === st.gameNo + ':' + d.seat + ':' + st.seq) return;
    S.resultShown = st.gameNo + ':' + d.seat + ':' + st.seq;
    S.phaseId = null; H.mpCancelPrompt();
    const r = rotD(d);
    H.mpEvent('roundEnd', r);
  }
  // 結果畫面下方的按鈕（由 ui.js 的 showResult 呼叫）
  function resultButtons() {
    const t = tables[S.seatTable] || {};
    const st = S.state || {};
    const amHost = t.hostUid === net.uid;
    let box = '';
    if (st.match) {
      const rows = st.players.map((p, ts) => [ts, p.name, st.match.total[ts]]).sort((a, b) => b[2] - a[2]).map(([ts, n, v], i) => `<tr class="${ts === S.seat ? 'me-row' : ''}"><td>${i + 1}</td><td>${esc(ts === S.seat ? '我' : n)}</td><td class="${v >= 0 ? 'plus' : 'minus'}">${v >= 0 ? '+' : ''}${v}</td></tr>`).join('');
      box = `<div class="match-box"><div class="mb-title">🀄 一圈 4 局｜第 ${st.match.n}/4 局${st.match.n >= 4 ? '（本圈結束）' : ''}</div><table class="coins-table">${rows}</table></div>`;
    }
    return `${box}<div class="row-btns end-btns"><button class="btn-pass" id="mp-leave">離座回茶館大廳</button>${amHost ? `<button class="btn-primary" id="mp-next">${st.match && st.match.n < 4 ? `下一局（第 ${st.match.n + 1}/4 局）` : '再來一局'}</button>` : '<button class="btn-primary" id="mp-wait">繼續，等桌長開局</button>'}</div>`;
  }
  function bindResult(sh) {
    const close = () => document.getElementById('ov-result').classList.remove('show');
    const lv = sh.querySelector('#mp-leave'); if (lv) lv.addEventListener('click', async () => { close(); S.inGame = false; await removeSeat(S.seatTable, S.seat, net.uid); stopTableSubs(); S.seatTable = null; S.seat = null; S.gameId = null; clearInterval(S.hbTimer); exitGameView(); });
    const nx = sh.querySelector('#mp-next'); if (nx) nx.addEventListener('click', () => { close(); S.inGame = false; S.gameId = null; startTable(); });
    const wt = sh.querySelector('#mp-wait'); if (wt) wt.addEventListener('click', () => { close(); S.inGame = false; S.gameId = null; exitGameView(); });
  }
  // 已離座：本局結束時照樣結算
  function ghostSettle(st) {
    const ev = (st.events || []).find(e => e.type === 'roundEnd');
    if (!ev) return;
    const r = ev.d, me = S.seat;
    let delta = 0, kind = 'draw';
    if (r.type === 'win') {
      r.pays.forEach(x => { if (x.seat === me) delta -= x.amt; if (r.seat === me) delta += x.amt; });
      kind = r.seat === me ? (r.selfDraw ? 'self' : 'win') : r.from === me ? 'deal' : r.selfDraw ? 'paid' : 'other';
    }
    S.ghost = false;
    H.mpSettle({ kind, delta, tai: r.seat === me ? r.tai : 0 });
    removeSeat(S.seatTable, me, net.uid);
    stopTableSubs(); S.seatTable = null; S.seat = null; S.gameId = null; clearInterval(S.hbTimer);
    renderHall();
  }

  G.YJMP = {
    init(h) { H = h; },
    available, openHall, closeHall,
    active: () => S.inGame,
    resultButtons, bindResult,
    sendQuick, QUICK,
    leaveGame: () => leaveSeat(),
    autoOff: () => sendAct({ type: 'autoOff' }),
    isRemoteHuman: ls => { const st = S.state; if (!S.inGame || !st) return false; const sp = st.players[unrot(ls)]; return !!(sp && sp.uid) && ls !== 0; },
    limits: () => (S.state ? LIMIT[S.state.mode] : null),
    _S: S, _tables: () => tables, _host: () => HOST,
    _net: () => ensureNet(), _txn: (n, r, f) => txn(n, r, f),
  };
})(typeof window !== 'undefined' ? window : globalThis);
