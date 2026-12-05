// ============================================================
// 銀家麻將 — 帳號與玩家資料（原型）
// 雲端：claude.ai artifact 資料庫 players/<id>（玩家本人可讀寫，擁有者/編輯可檢視）
// 備援：本機瀏覽器 localStorage
// ============================================================
(function () {
  'use strict';
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('yinjia-mj-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('yinjia-mj-' + k, JSON.stringify(v)); } catch (e) { } },
  };
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const DAILY = 500;      // 每日基本遊戲銀幣
  const AID = 300;        // 銀幣快用完時，每天一次加碼
  const MAX_HISTORY = 40;
  const DAILY_LIMIT = 10;  // 每天最多 10 局

  let db = null, uid = null, cloud = 'pending';   // pending | on | off | readonly
  const ready = (async () => {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') { cloud = 'off'; return; }
      const timeout = new Promise(r => setTimeout(() => r([null, null]), 10000));
      const [d, u] = await Promise.race([Promise.all([window.claude.use('db'), window.claude.use('user')]), timeout]);
      if (!d || !u) { cloud = 'off'; return; }
      const id = await u.id();
      if (!id) { cloud = 'off'; return; }
      db = d; uid = id; cloud = 'on';
    } catch (e) { cloud = 'off'; }
  })();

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
    return p;
  }

  async function loadCloud() {
    await ready;
    if (cloud !== 'on') return null;
    try {
      const s = await db.doc('players/' + uid).get();
      return s.exists ? JSON.parse(JSON.stringify(s.data())) : null;
    } catch (e) { return null; }
  }

  async function find() {
    const c = sanitize(await loadCloud());
    const l = sanitize(LS.get('profile', null));
    if (c && l) return (c.updatedAt || 0) >= (l.updatedAt || 0) ? c : l;
    return c || l;
  }

  let chain = Promise.resolve();
  function save(p) {
    p.updatedAt = Date.now();
    LS.set('profile', p);
    if (cloud !== 'on') return;
    const body = JSON.parse(JSON.stringify(p));
    chain = chain.then(() => db.doc('players/' + uid).set(body)).catch(e => {
      if (e && e.code === 'invalid_argument') cloud = 'readonly';
    });
  }

  function newProfile({ provider, nickname, avatar, phoneMasked }) {
    return sanitize({
      phoneMasked: phoneMasked || '',
      playerId: 'EJ' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      nickname, avatar, provider, createdAt: Date.now(), coins: 0, lastDaily: '', lastAid: '',
      stats: {}, history: [],
    });
  }

  function push(p, item) { p.history.unshift(Object.assign({ t: Date.now(), coinsAfter: p.coins }, item)); p.history.length = Math.min(p.history.length, MAX_HISTORY); }

  function grantDaily(p) {
    const d = today();
    if (p.lastDaily === d) return 0;
    p.lastDaily = d; p.coins += DAILY; p.loginDays = (p.loginDays || 0) + 1;
    push(p, { kind: 'daily', delta: DAILY });
    return DAILY;
  }

  function grantAid(p) {
    const d = today();
    if (p.coins >= 100 || p.lastAid === d) return 0;
    p.lastAid = d; p.coins += AID;
    push(p, { kind: 'aid', delta: AID });
    return AID;
  }

  // kind: win | self | deal | paid | other | draw
  function recordRound(p, { kind, delta, tai, coins }) {
    p.coins = coins;
    const d = today();
    if (p.daily.date !== d) p.daily = { date: d, rounds: 0 };
    p.daily.rounds++;
    const s = p.stats;
    s.rounds++; s.net += delta;
    if (kind === 'win' || kind === 'self') { s.wins++; if (kind === 'self') s.selfDraws++; s.bestTai = Math.max(s.bestTai, tai || 0); }
    if (kind === 'deal') s.deals++;
    if (kind === 'draw') s.draws++;
    push(p, { kind, delta, tai: tai || 0 });
  }

  // 勳章：第一次拿到回傳 true，並加 30 銀幣
  const BADGE_REWARD = 30;
  function award(p, id) {
    if (p.badges[id]) return false;
    p.badges[id] = Date.now(); p.coins += BADGE_REWARD;
    push(p, { kind: 'badge', delta: BADGE_REWARD, badge: id });
    return true;
  }
  // 福氣紅包：每天最多 5 個
  const REDPACK_DAILY = 5;
  function canRedpack(p) { const d = today(); return !(p.redpackDay.date === d && p.redpackDay.n >= REDPACK_DAILY); }
  function grantRedpack(p, amt) {
    const d = today();
    if (p.redpackDay.date !== d) p.redpackDay = { date: d, n: 0 };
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
  function grant(p, amt, kind) { if (amt > 0) { p.coins += amt; push(p, { kind, delta: amt }); } return amt; }
  // 每日一題：答對 streak+1；答錯留在同一級但重新累積
  function quizDone(p, ok, prize, lv) {
    p.quiz.date = today(); p.quiz.ok = ok; p.quiz.total++; if (ok) p.quiz.right++;
    p.quiz.streak = ok ? p.quiz.streak + 1 : (lv - 1) * 3;
    return ok ? grant(p, prize, 'quiz') : 0;
  }
  function roundsToday(p) { return p && p.daily && p.daily.date === today() ? p.daily.rounds : 0; }

  window.YJAccount = {
    roundsToday, DAILY_LIMIT, grant, quizDone, grantMatch, award, canRedpack, grantRedpack, academyDone, BADGE_REWARD, ACADEMY_REWARD,
    ready, find, save, newProfile, grantDaily, grantAid, recordRound, clean, today, DAILY, AID,
    status: () => cloud,
    session: { get: () => LS.get('session', false), set: v => LS.set('session', !!v) },
  };
})();
