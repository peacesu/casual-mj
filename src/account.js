// ============================================================
// 麻將茶館 — 帳號與玩家資料（原型）
// 雲端（擇一，依執行環境自動判斷）：
//   1. Firebase（GitHub 版，config.js 填入設定後啟用）：Google／LINE 真實登入＋Firestore
//   2. claude.ai artifact 資料庫（Claude 內預覽）
// 資料路徑：players/<uid>（本人可讀寫）、lb/<uid>（排行榜，登入者可讀、本人可寫）
// 備援：本機瀏覽器 localStorage
// ============================================================
(function () {
  'use strict';
  const MPUID = (() => { try { return new URLSearchParams(location.search).get('mpuid') || ''; } catch (e) { return ''; } })();   // 多人測試：同一瀏覽器模擬多位玩家
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('yinjia-mj-' + (MPUID ? MPUID + '-' : '') + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('yinjia-mj-' + (MPUID ? MPUID + '-' : '') + k, JSON.stringify(v)); } catch (e) { } },
  };
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  // v21 營運參數：預設值，可由後台 config/game 覆寫
  const RULES = { daily: 100, aid: 300, redpackMax: 5, redpackMul: 1, event: null };
  const num = (v, lo, hi, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  let gameCfg = {};
  function setRules(c) {
    gameCfg = c && typeof c === 'object' ? c : {};
    RULES.daily = num(gameCfg.daily, 0, 5000, 100); RULES.aid = num(gameCfg.aid, 0, 5000, 300);
    RULES.redpackMax = num(gameCfg.redpackMax, 0, 20, 5); RULES.redpackMul = Math.max(0, Math.min(5, +gameCfg.redpackMul || 1));
    RULES.event = gameCfg.event && gameCfg.event.on ? gameCfg.event : null;
  }
  // 活動加倍：在活動日期內回傳倍數（1～3），否則 1
  function eventMul() {
    const e = RULES.event; if (!e) return 1;
    const d = today(); if ((e.from && d < e.from) || (e.to && d > e.to)) return 1;
    return Math.max(1, Math.min(3, +e.mul || 1));
  }
  const activeEvent = () => { const e = RULES.event, d = today(); return e && (!e.from || d >= e.from) && (!e.to || d <= e.to) ? e : null; };
  const MAX_HISTORY = 200;   // 銀幣異動明細保留筆數
  const DAILY_LIMIT = 10;  // 每天最多 10 局

  let db = null, uid = null, cloud = 'pending';   // pending | on | off | readonly | signedout
  let backend = 'local';                            // local | claude | firebase
  let fb = null, fbUser = null;
  const CFG = window.YJ_CONFIG || {};
  const fbOn = !!(CFG.firebase && CFG.firebase.apiKey);
  const loadScript = src => new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
  const FB_VER = '10.12.2';
  async function initFirebase() {
    for (const m of ['app', 'auth', 'firestore']) await loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}-compat.js`);
    fb = window.firebase; fb.initializeApp(CFG.firebase);
    db = fb.firestore(); backend = 'firebase';
    try { await fb.auth().getRedirectResult(); } catch (e) { console.warn('[登入]', e && e.code); }
    await new Promise(r => { const off = fb.auth().onAuthStateChanged(u => { fbUser = u; off(); r(); }); });
    if (CFG.liffId && CFG.lineProviderId) await initLiff();
    if (fbUser) { uid = fbUser.uid; cloud = 'on'; } else cloud = 'signedout';
  }
  // LIFF：在 LINE 裡開遊戲時，直接拿 LINE 的身分憑證登入 Firebase，不用輸入帳號密碼
  let liffOk = false;
  // 診斷：把 LIFF／Firebase 的錯誤直接顯示在畫面上（手機看不到主控台）
  function diag(msg) {
    console.warn('[LIFF 診斷]', msg);
    let d = document.getElementById('liff-diag');
    if (!d) { d = document.createElement('div'); d.id = 'liff-diag'; d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#fff3cd;color:#5c3c00;border:2px solid #e0a800;border-radius:10px;padding:10px;font-size:15px;line-height:1.5;word-break:break-all'; d.onclick = () => d.remove(); document.body.appendChild(d); }
    d.textContent = '【LINE 登入診斷，請截圖給開發者】' + msg + '（點一下關閉）';
  }
  async function initLiff() {
    try {
      await loadScript('https://static.line-scdn.net/liff/edge/2/sdk.js');
      await window.liff.init({ liffId: CFG.liffId });
      liffOk = true;
      if (!fbUser && window.liff.isLoggedIn()) await liffSignIn();
    } catch (e) { diag(`${liffOk ? 'Firebase 登入失敗' : 'LIFF 初始化失敗'}：${e && e.code || ''} ${e && e.message || e}｜inClient=${window.liff && window.liff.isInClient && window.liff.isInClient()}`); }
  }
  async function liffSignIn() {
    const idToken = window.liff.getIDToken();
    if (!idToken) return false;
    const cred = new fb.auth.OAuthProvider(CFG.lineProviderId).credential({ idToken });
    const r = await fb.auth().signInWithCredential(cred);
    fbUser = r.user; return true;
  }
  const ready = (async () => {
    try {
      if (fbOn) { await initFirebase(); return; }
      if (!window.claude || typeof window.claude.use !== 'function') { cloud = 'off'; return; }
      const timeout = new Promise(r => setTimeout(() => r([null, null]), 10000));
      const [d, u] = await Promise.race([Promise.all([window.claude.use('db'), window.claude.use('user')]), timeout]);
      if (!d || !u) { cloud = 'off'; return; }
      const id = await u.id();
      if (!id) { cloud = 'off'; return; }
      db = d; uid = id; cloud = 'on'; backend = 'claude';
    } catch (e) { console.warn('[雲端]', e); cloud = 'off'; }
  })();
  const docRef = path => backend === 'firebase' ? db.doc(path) : db.doc(path);
  const snapData = s => { if (!s) return null; const ex = typeof s.exists === 'function' ? s.exists() : s.exists; return ex ? JSON.parse(JSON.stringify(s.data())) : null; };

  // 真實登入（僅 Firebase 版）：provider = 'google' | 'line'
  const realLogin = provider => fbOn && cloud !== 'off' && (provider === 'google' || (provider === 'line' && !!CFG.lineProviderId));
  async function signIn(provider) {
    await ready;
    if (!fb) throw Object.assign(new Error('雲端連線失敗'), { code: '雲端連線失敗，請檢查網路' });
    if (provider === 'line' && liffOk) {
      const L = window.liff;
      if (L.isInClient() || L.isLoggedIn()) {
        if (!L.isLoggedIn()) { L.login(); return null; }
        try { if (await liffSignIn()) { uid = fbUser.uid; cloud = 'on'; return { uid, name: fbUser.displayName || '', photo: fbUser.photoURL || '' }; } }
        catch (e) { diag(`Firebase 登入失敗：${e && e.code || ''} ${e && e.message || e}`); throw Object.assign(new Error('LINE 登入失敗'), { code: 'LINE 登入失敗，請截圖畫面下方的訊息' }); }
        diag('LINE 沒有給登入憑證（ID token 是空的），請確認 LIFF 範圍有勾 openid'); return null;
      } else if (CFG.liffOpenInLine === true && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        location.href = 'https://liff.line.me/' + CFG.liffId;   // 手機瀏覽器：跳到 LINE App 裡開遊戲，一鍵登入
        return null;
      } else {
        L.login({ redirectUri: location.href.split('#')[0] });   // 一般瀏覽器（手機、電腦）：LINE 標準登入，手機會跳 LINE App 按同意再回到瀏覽器；電腦已登入過 LINE 就一鍵
        return null;
      }
    }
    const pv = provider === 'google' ? new fb.auth.GoogleAuthProvider() : new fb.auth.OAuthProvider(CFG.lineProviderId);
    if (provider === 'line') {
      pv.addScope('openid'); pv.addScope('profile');
      // 手機上 LINE 預設「自動登入」會跳到 LINE App，再從 App 開新分頁回來，原分頁的登入狀態（sessionStorage）就不見了，
      // 出現 missing initial state。關掉自動登入，讓整個登入留在同一個瀏覽器視窗裡完成。
      if (CFG.lineNoAutoLogin === true) pv.setCustomParameters({ disable_auto_login: 'true' });
    }
    // 一律用彈出視窗：網站在 github.io、登入頁在 firebaseapp.com，整頁跳轉回來時會被瀏覽器的
    // 「第三方儲存空間隔離」擋掉登入結果（Firebase 官方建議改用 popup）。只有彈窗被擋才退回整頁跳轉。
    let r;
    try { r = await fb.auth().signInWithPopup(pv); }
    catch (e) {
      if (e && /popup-blocked|operation-not-supported/.test(e.code || '')) { LS.set('pendingLogin', provider); await fb.auth().signInWithRedirect(pv); return null; }
      throw e;
    }
    fbUser = r.user; uid = fbUser.uid; cloud = 'on';
    return { uid, name: fbUser.displayName || '', photo: fbUser.photoURL || '' };
  }
  async function signOut() { try { if (fb) await fb.auth().signOut(); } catch (e) { } if (backend === 'firebase') { uid = null; cloud = 'signedout'; } }
  function authUser() { return fbUser ? { uid: fbUser.uid, name: fbUser.displayName || '', provider: (fbUser.providerData[0] || {}).providerId || '' } : null; }

  const clean = s => String(s || '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 8);
  function sanitize(p) {
    if (!p || typeof p !== 'object') return null;
    p.nickname = clean(p.nickname) || '銀家玩家';
    p.coins = Number.isFinite(p.coins) ? p.coins : 0;
    p.stats = Object.assign({ rounds: 0, wins: 0, selfDraws: 0, deals: 0, draws: 0, bestTai: 0, net: 0 }, p.stats || {});
    p.history = Array.isArray(p.history) ? p.history.slice(0, MAX_HISTORY) : [];
    if (!p.daily || typeof p.daily !== 'object') p.daily = { date: '', rounds: 0 };
    if (![10, 20, 30].includes(p.stake)) p.stake = 10;
    p.badges = p.badges && typeof p.badges === 'object' ? p.badges : {};
    p.winStreak = p.winStreak || 0;
    p.redpacks = p.redpacks || 0;
    p.redpackDay = p.redpackDay && typeof p.redpackDay === 'object' ? p.redpackDay : { date: '', n: 0 };
    p.loginDays = p.loginDays || 0;
    p.quiz = Object.assign({ date: '', ok: false, streak: 0, total: 0, right: 0 }, p.quiz || {});
    p.mission = p.mission && typeof p.mission === 'object' ? p.mission : { date: '', idx: -1, n: 0, done: false, swapped: false };
    p.arena = Object.assign({ stage: 0, clears: 0 }, p.arena || {});
    p.academy = Object.assign({ date: '', rewarded: {}, passed: {}, perfect: 0 }, p.academy || {});
    // v15 遊戲歷程
    p.stats = Object.assign({ playSec: 0, maxStreak: 0, byMode: {} }, p.stats);
    p.monthly = p.monthly && typeof p.monthly === 'object' ? p.monthly : {};
    p.yearly = p.yearly && typeof p.yearly === 'object' ? p.yearly : {};
    p.days = p.days && typeof p.days === 'object' ? p.days : {};              // 每日：{ rounds, wins, sec }
    p.missionsLog = Array.isArray(p.missionsLog) ? p.missionsLog.slice(0, 60) : [];
    trimKeys(p.days, 60); trimKeys(p.monthly, 24);
    return p;
  }

  function trimKeys(o, n) { const ks = Object.keys(o).sort(); while (ks.length > n) delete o[ks.shift()]; }
  async function loadCloud() {
    await ready;
    if (cloud !== 'on') return null;
    try {
      return snapData(await docRef('players/' + uid).get());
    } catch (e) { return null; }
  }

  // v20 後台控制：ctrl/<uid>（停權、踢出、刪除、修改）與 config/notice（公告、維護）
  let ctrlCache = null;
  async function loadCtrl() {
    if (backend !== 'firebase' || cloud !== 'on') return null;
    try { ctrlCache = snapData(await docRef('ctrl/' + uid).get()); } catch (e) { ctrlCache = null; }
    return ctrlCache;
  }
  const watchers = [];
  function watch(onCtrl, onConfig, onGame) {
    watchers.forEach(f => { try { f(); } catch (e) { } }); watchers.length = 0;
    if (backend !== 'firebase' || cloud !== 'on' || !db) return;
    const err = e => console.warn('[後台控制]', e && e.code);
    watchers.push(docRef('ctrl/' + uid).onSnapshot(sn => onCtrl(snapData(sn)), err));
    watchers.push(docRef('config/notice').onSnapshot(sn => onConfig(snapData(sn)), err));
    watchers.push(docRef('config/game').onSnapshot(sn => { setRules(snapData(sn)); onGame && onGame(gameCfg); }, err));
  }
  function applyPatch(p, patch) {
    if (!p || !patch || !patch.id || p.patchDone === patch.id) return false;
    if (patch.nickname) p.nickname = clean(patch.nickname) || p.nickname;
    const adj = Math.round(patch.coinAdj || 0);
    if (adj) { p.coins = Math.max(0, p.coins + adj); push(p, { kind: 'admin', delta: adj, note: String(patch.reason || '').slice(0, 30) }); }
    p.patchDone = patch.id; p._lbDirty = true; save(p);
    return true;
  }
  function dropLocal() { LS.set('profile', null); }

  async function loadGameCfg() {
    if (backend !== 'firebase' || cloud !== 'on') return;
    try { setRules(snapData(await docRef('config/game').get())); } catch (e) { }
  }
  // v21 客服回報
  async function submitReport(r) {
    if (backend !== 'firebase' || cloud !== 'on') throw new Error('目前的版本還不能線上回報');
    return db.collection('reports').add(Object.assign({ uid, t: Date.now(), status: 'open' }, r));
  }
  async function myReports() {
    if (backend !== 'firebase' || cloud !== 'on') return [];
    const q = await db.collection('reports').where('uid', '==', uid).limit(30).get();
    return q.docs.map(d => Object.assign({ _id: d.id }, d.data())).sort((a, b) => b.t - a.t);
  }

  async function find() {
    await loadGameCfg();
    const ctl = await loadCtrl();
    const c = sanitize(await loadCloud());
    let l = sanitize(LS.get('profile', null));
    if (ctl && ctl.deleted && l && (l.createdAt || 0) < ctl.deleted) { dropLocal(); l = null; }   // 後台刪除過：不要用手機裡的舊資料復活
    if (c && l) return (c.updatedAt || 0) >= (l.updatedAt || 0) ? c : l;
    return c || l;
  }

  let chain = Promise.resolve();
  function save(p) {
    p.updatedAt = Date.now();
    if (p.stats) p.stats.maxStreak = Math.max(p.stats.maxStreak || 0, p.winStreak || 0);
    LS.set('profile', p);
    if (cloud !== 'on') return;
    const body = JSON.parse(JSON.stringify(p));
    const lb = p._lbDirty ? lbEntry(p) : null; delete p._lbDirty; delete body._lbDirty;
    chain = chain.then(() => docRef('players/' + uid).set(body)).catch(e => {
      console.warn('[雲端存檔]', e && (e.code || e.message));
      if (e && (e.code === 'invalid_argument' || e.code === 'permission-denied')) cloud = 'readonly';
    });
    if (lb) chain = chain.then(() => docRef('lb/' + uid).set(lb)).catch(e => console.warn('[排行榜]', e && (e.code || e.message)));
  }

  // ---------- 排行榜 ----------
  const ym = () => today().slice(0, 7), yr = () => today().slice(0, 4);
  function lbEntry(p) {
    const m = p.monthly[ym()] || {}, y = p.yearly[yr()] || {};
    return { nickname: p.nickname, avatar: p.avatar, playerId: p.playerId, ym: ym(), yr: yr(),
      mRounds: m.rounds || 0, mWins: m.wins || 0, mNet: m.net || 0, yRounds: y.rounds || 0, yWins: y.wins || 0,
      rounds: p.stats.rounds, wins: p.stats.wins, badges: Object.keys(p.badges).length, updatedAt: Date.now() };
  }
  async function leaderboard(p) {
    await ready;
    const mine = p ? Object.assign(lbEntry(p), { me: true }) : null;
    let rows = [];
    if (cloud === 'on') {
      try {
        const snap = await Promise.race([db.collection('lb').limit(500).get(), new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), 8000))]);
        const docs = snap.docs || snap || [];
        rows = docs.map(d => { const v = typeof d.data === 'function' ? d.data() : d; return Object.assign({}, v, { id: d.id }); }).filter(v => v && v.playerId);
      } catch (e) { console.warn('[排行榜讀取]', e && (e.code || e.message)); }
    }
    if (mine) { rows = rows.filter(r => r.playerId !== mine.playerId); rows.push(mine); }
    return { rows, online: cloud === 'on' && rows.length > 0 };
  }

  function newProfile({ provider, nickname, avatar, phoneMasked }) {
    return sanitize({
      phoneMasked: phoneMasked || '',
      playerId: 'EJ' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      nickname, avatar, provider, createdAt: Date.now(), coins: 0, lastDaily: '', lastAid: '', _lbDirty: true,
      stats: {}, history: [],
    });
  }

  function push(p, item) {
    p.history.unshift(Object.assign({ t: Date.now(), coinsAfter: p.coins }, item)); p.history.length = Math.min(p.history.length, MAX_HISTORY);
    // v20 每日銀幣帳：i 發出、o 回收、k 各來源淨額（後台儀表板用）
    const v = Math.round(item.delta || 0); if (!v) return;
    p.coinDays = p.coinDays && typeof p.coinDays === 'object' ? p.coinDays : {};
    const d = today(), r = p.coinDays[d] = p.coinDays[d] || { i: 0, o: 0, k: {} };
    if (v > 0) r.i += v; else r.o -= v;
    const k = String(item.kind || 'other'); r.k[k] = (r.k[k] || 0) + v;
    trimKeys(p.coinDays, 60);
  }

  function grantDaily(p) {
    const d = today();
    if (p.lastDaily === d) return 0;
    const amt = Math.round(RULES.daily * eventMul());
    p.lastDaily = d; p.coins += amt; p.loginDays = (p.loginDays || 0) + 1;
    push(p, { kind: 'daily', delta: amt });
    return amt;
  }

  // v51 麻將館補幣：每天第一次低於 300 時，補滿到 300（之後當天不再補）
  function grantAid(p) {
    const d = today(), floor = RULES.aid || 300;
    if (p.coins >= floor || p.lastAid === d) return 0;
    const amt = floor - p.coins;
    p.lastAid = d; p.coins = floor;
    push(p, { kind: 'aid', delta: amt });
    return amt;
  }

  // kind: win | self | deal | paid | other | draw
  function recordRound(p, { kind, delta, tai, coins, mode, sec }) {
    p.coins = coins;
    const d = today();
    if (p.daily.date !== d) p.daily = { date: d, rounds: 0 };
    p.daily.rounds++;
    const s = p.stats, won = kind === 'win' || kind === 'self';
    sec = Math.max(0, Math.min(1800, Math.round(sec || 0)));
    s.rounds++; s.net += delta; s.playSec += sec;
    if (won) { s.wins++; if (kind === 'self') s.selfDraws++; s.bestTai = Math.max(s.bestTai, tai || 0); }
    if (kind === 'deal') s.deals++;
    if (kind === 'draw') s.draws++;
    s.maxStreak = Math.max(s.maxStreak || 0, p.winStreak || 0);
    const bm = s.byMode[mode || 'senior'] = s.byMode[mode || 'senior'] || { rounds: 0, wins: 0 };
    bm.rounds++; if (won) bm.wins++;
    const add = (o, k) => { const r = o[k] = o[k] || { rounds: 0, wins: 0, net: 0, sec: 0 }; r.rounds++; if (won) r.wins++; r.net += delta; r.sec += sec; };
    add(p.monthly, ym()); add(p.yearly, yr()); add(p.days, d);
    trimKeys(p.days, 60); trimKeys(p.monthly, 24);
    p._lbDirty = true;
    push(p, { kind, delta, tai: tai || 0 });
  }
  function logMission(p, text, prize) { p.missionsLog.unshift({ t: Date.now(), text, prize }); p.missionsLog.length = Math.min(p.missionsLog.length, 60); }

  // 勳章：第一次拿到回傳 true，並加 30 銀幣
  const BADGE_REWARD = 30;
  function award(p, id) {
    if (p.badges[id]) return false;
    p.badges[id] = Date.now(); p.coins += BADGE_REWARD; p._lbDirty = true;
    push(p, { kind: 'badge', delta: BADGE_REWARD, badge: id });
    return true;
  }
  // 福氣紅包：每天最多 5 個
  function canRedpack(p) { const d = today(); return !(p.redpackDay.date === d && p.redpackDay.n >= RULES.redpackMax); }
  function grantRedpack(p, amt) {
    const d = today();
    if (p.redpackDay.date !== d) p.redpackDay = { date: d, n: 0 };
    amt = Math.round(amt * RULES.redpackMul * eventMul());
    p.redpackDay.n++; p.redpacks++; p.coins += amt;
    push(p, { kind: 'redpack', delta: amt });
  }
  // 學堂：每課每天第一次過關有獎勵
  const ACADEMY_REWARD = 20;
  function academyDone(p, lesson, correct, total, pass) {
    const d = today();
    if (p.academy.date !== d) { p.academy.date = d; p.academy.rewarded = {}; }
    let reward = 0;
    if (correct >= pass) {
      p.academy.passed[lesson] = true;
      if (!p.academy.rewarded[lesson]) { p.academy.rewarded[lesson] = true; reward = ACADEMY_REWARD; p.coins += reward; push(p, { kind: 'academy', delta: reward }); }
    }
    if (correct === total) p.academy.perfect++;
    return reward;
  }
  function grantMatch(p, amt) { p.coins += amt; push(p, { kind: 'match', delta: amt }); }
  function grant(p, amt, kind) { if (amt > 0 || (amt < 0 && p.coins + amt >= 0)) { p.coins += amt; push(p, { kind, delta: amt }); } return amt; }
  // 每日一題：答對 streak+1；答錯留在同一級但重新累積
  function quizDone(p, ok, prize, lv) {
    p.quiz.date = today(); p.quiz.ok = ok; p.quiz.total++; if (ok) p.quiz.right++;
    p.quiz.streak = ok ? p.quiz.streak + 1 : (lv - 1) * 3;
    return ok ? grant(p, prize, 'quiz') : 0;
  }
  function roundsToday(p) { return p && p.daily && p.daily.date === today() ? p.daily.rounds : 0; }

  window.YJAccount = {
    roundsToday, DAILY_LIMIT, grant, logMission, leaderboard, signIn, signOut, realLogin, authUser, firebaseOn: () => fbOn, cloud: () => ({ db, fb, uid, backend, status: cloud }), backend: () => backend, MAX_HISTORY, quizDone, grantMatch, award, canRedpack, grantRedpack, academyDone, BADGE_REWARD, ACADEMY_REWARD,
    ready, find, save, newProfile, watch, applyPatch, dropLocal, ctrl: () => ctrlCache, grantDaily, grantAid, recordRound, clean, today, get DAILY() { return Math.round(RULES.daily * eventMul()); }, get AID() { return RULES.aid; }, setRules, eventMul, activeEvent, gameCfg: () => gameCfg, submitReport, myReports, cloudBackend: () => backend === 'firebase' && cloud === 'on',
    status: () => cloud,
    session: { get: () => LS.get('session', false), set: v => LS.set('session', !!v) },
  };
})();
