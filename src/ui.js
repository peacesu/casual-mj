// ============================================================
// 麻將茶館（高齡友善版）— 介面層
// ============================================================
(function () {
  'use strict';
  const { T, RULES, STAKES, Game, WIND_CH, CN_NUM } = window.MJ;
  const AU = window.YJAudio;
  const PROVIDER_TXT = { line: 'LINE', google: 'Google', phone: '手機號碼' };
  const $ = id => document.getElementById(id);

  const NAMES = ['我', '王阿姨', '李伯伯', '陳奶奶'];
  // 銀家 EnJoy Avatar（Q版角色）
  const CHARS = window.YJAvatar.THEMES;   // v30：48 款預設公仔
  // 牌友：下家固定大東哥、上家固定小如姐，對家每局從三位長輩隨機
  const NPC_AV = { dong: 'dong', ru: 'ru', wang: '03f', li: '05m', chen: '04f' };
  const ELDERS = ['wang', 'li', 'chen'];
  const SEAT_NPC = { 1: 'dong', 2: 'wang', 3: 'ru' };
  const AVATARS = ['02m', 'dong', '03f', 'ru'];
  const avImg = (seat, cls = 'avatar') => `<img class="${cls}" src="assets/av${AVATARS[seat]}.webp" alt="${NAMES[seat]}的頭像">`;
  const REL = ['', '下家', '對家', '上家'];

  // ---------- 設定（盡量記住，失敗也不影響遊戲） ----------
  const DEFAULTS = { font: 'big', speed: 'slow', voice: true, sayTiles: true, difficulty: 'easy', hints: true, anim: true, aiAssist: false, avatar: '02m', npcVoice: true, bgm: true, mode: 'senior', matchType: 'single', declare: true };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('yinjia-mj-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('yinjia-mj-' + k, JSON.stringify(v)); } catch (e) { /* 預覽環境可能無法儲存 */ } },
  };
  const settings = Object.assign({}, DEFAULTS, store.get('settings', {}));
  function assignAvatars() {
    AVATARS[0] = settings.avatar;
    if (NPC_AV[SEAT_NPC[2]] === settings.avatar) SEAT_NPC[2] = ELDERS.find(e => NPC_AV[e] !== settings.avatar);
    for (const s of [1, 2, 3]) { AVATARS[s] = NPC_AV[SEAT_NPC[s]]; NAMES[s] = AU.NPC[SEAT_NPC[s]].name; }
    try { for (const s of [1, 2, 3]) game.players[s].name = NAMES[s]; } catch (e) { /* game 尚未建立 */ }
    try { setMyVoice(); } catch (e) { }
  }
  function setMyVoice() {
    const male = /m$/.test(settings.avatar);
    Object.assign(AU.NPC.me, { name: NAMES[0], gender: male ? 'm' : 'f', pitch: male ? 0.85 : 1.15, pitchReal: 1, rate: 1 });
  }
  function pickElder() {
    const pool = ELDERS.filter(e => NPC_AV[e] !== settings.avatar);
    SEAT_NPC[2] = pool[Math.floor(Math.random() * pool.length)];
    assignAvatars();
  }
  assignAvatars();
  const SPEED = { slow: { discard: 1200, action: 1100 }, normal: { discard: 700, action: 700 } };
  // 遊戲模式：高齡模式＝目前節奏；一般模式（20–50 歲）參考開源程式的快速檔與連線麻將常見的出牌倒數
  const MODES = {
    senior: { name: '高齡模式', age: '50 歲以上', desc: '慢慢打、不限時、語音放慢', turnSec: 0, claimSec: 0, voiceRate: 0.85, npcRate: 1, stageMs: [3600, 2600], celebrateMs: 2200 },
    general: { name: '一般模式', age: '20–50 歲', desc: '快節奏，出牌 15 秒、吃碰 8 秒倒數', turnSec: 15, claimSec: 8, voiceRate: 1.1, npcRate: 1.2, stageMs: [1600, 1200], celebrateMs: 1300, speed: { discard: 450, action: 400 } },
  };
  let MPON = false;   // 多人連線牌局中
  const M = () => {
    const m = MODES[settings.mode] || MODES.senior;
    if (!MPON || !window.YJMP) return m;
    const l = window.YJMP.limits();
    return l ? Object.assign({}, m, { turnSec: l.turn, claimSec: l.claim }) : m;
  };
  const dailyLimit = () => settings.mode === 'general' ? 20 : 10;
  const pace = kind => (M().speed || SPEED[settings.speed])[kind] || 500;
  // 倒數計時（一般模式）
  const timer = { id: null, left: 0, onEnd: null };
  function startTimer(sec, onEnd) {
    stopTimer();
    if (!sec) return;
    timer.left = sec; timer.onEnd = onEnd;
    timer.id = setInterval(() => {
      timer.left--;
      document.querySelectorAll('.cd-num').forEach(e => { e.textContent = timer.left; e.parentElement.classList.toggle('urgent', timer.left <= 3); });
      if (timer.left <= 3 && timer.left > 0) tick(1000, .04);
      if (timer.left <= 0) { const f = timer.onEnd; stopTimer(); if (f) f(); }
    }, 1000);
  }
  function stopTimer() { clearInterval(timer.id); timer.id = null; timer.left = 0; timer.onEnd = null; }
  const cdHTML = () => timer.id ? `<span class="countdown"><span class="cd-num">${timer.left}</span>秒</span>` : '';

  // ---------- 語音（速度放慢 15%） ----------
  // 旁白：第二個參數＝重要（牌友說完後再說）；不重要的旁白在牌友說話時直接略過，也不會打斷牌友
  function say(text, important) {
    if (!settings.voice) return;
    AU.narrate(text, { important: !!important, rate: M().voiceRate });
  }

  // ---------- 小音效 ----------
  let actx = null;
  function tick(freq = 520, dur = 0.06) {
    if (!settings.voice) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = freq; o.type = 'triangle';
      g.gain.setValueAtTime(0.12, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { }
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- 牌面 ----------
  function tileEl(k, size = '') {
    const d = document.createElement('div');
    d.className = 'tile' + (size ? ' ' + size : '');
    if (k == null) { d.classList.add('back'); return d; }
    if (k < 27) {
      d.classList.add(['wan', 'tong', 'tiao'][T.suit(k)]);
      d.innerHTML = `<span class="n">${CN_NUM[k % 9]}</span><span class="s">${['萬', '筒', '條'][T.suit(k)]}</span>`;
    } else if (k < 34) {
      d.classList.add(['e', 's', 'w', 'n', 'zhong', 'fa', 'bai'][k - 27]);
      d.innerHTML = `<span class="h">${T.name(k)}</span>`;
    } else {
      d.classList.add('flower', 'fl' + (k - 34));
      d.innerHTML = `<i class="fl-pic"></i><span class="h">${T.name(k)}</span>`;
    }
    d.setAttribute('aria-label', T.sayName(k));
    return d;
  }
  function meldEl(m, size) {
    const w = document.createElement('div');
    w.className = 'meld';
    m.tiles.forEach((t, i) => {
      const hide = m.concealed && (i === 0 || i === 3);
      w.appendChild(tileEl(hide ? null : t, size));
    });
    return w;
  }
  function chipHTML(k, left) {
    return `<span class="chip">${tileEl(k, 'xs').outerHTML}${T.name(k)}${left != null ? `<small>（剩${left}）</small>` : ''}</span>`;
  }

  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1100);
  }

  // ---------- 狀態 ----------
  const ui = {
    mode: 'idle',       // idle | myTurn | claim
    turnSeat: null,
    lastDiscard: null,  // {seat,k}
    drawn: null,
    turnOpts: null,
    selected: null,     // 顯示序的 index
    suggestK: null,
    resolveTurn: null,
    resolveClaim: null,
    sessionStart: Date.now(),
    tingSaid: {}, declared: false, speechWait: null, autoPlay: false, match: null, speakingSeat: null,
    lastRest: Date.now(),
    roundsToday: store.get('rounds-' + new Date().toDateString(), 0),
  };

  const io = {
    event(type, d) { onEvent(type, d); },
    async pause(kind) {
      await sleep(pace(kind));
      // 牌友在說話：等他說完再繼續（吃、碰、槓、聽牌）
      if (ui.speechWait) { const w = ui.speechWait; ui.speechWait = null; await w; }
    },
    humanTurn(opts) {
      ui.mode = 'myTurn'; ui.turnSeat = 0; ui.drawn = opts.drawn; ui.turnOpts = opts; ui.selected = null; ui.suggestK = null;
      if (ui.declared) {   // 宣告聽牌後：自動摸打，能胡就胡
        render();
        setTimeout(() => {
          if (!ui.resolveTurn) return;
          try {
            if (opts.canWin) { say('自摸！', true); finishTurn({ type: 'win' }); }
            else { const hk = game.players[0].hand; finishTurn({ type: 'discard', k: opts.drawn != null && hk.includes(opts.drawn) ? opts.drawn : game.suggestDiscard() }); }
          } catch (e) { reportErr(e, 'declaredTurn'); finishTurn({ type: 'discard', k: game.players[0].hand[game.players[0].hand.length - 1] }); }
        }, pace('discard'));
        return new Promise(res => { ui.resolveTurn = res; });
      }
      if (settings.aiAssist && !opts.canWin) { ui.suggestK = game.suggestDiscard(); game.stats.hintsUsed++; }
      const tok = ui.turnTok = {};
      if (ui.autoPlay) { AU.whenQuiet().then(() => setTimeout(() => { if (ui.turnTok === tok) autoTurn(); }, pace('discard'))); render(); return new Promise(res => { ui.resolveTurn = res; }); }
      render();
      if (opts.canWin) say('可以自摸胡牌了！', true);
      // 牌友說完話才開始倒數；時間到自動出牌（能胡就胡，否則打 AI 建議的牌）
      AU.whenQuiet().then(() => {
        if (ui.mode !== 'myTurn' || ui.turnTok !== tok) return;
        startTimer(M().turnSec, () => {
          if (ui.mode !== 'myTurn') return;
          toast('時間到，自動出牌');
          finishTurn(opts.canWin ? { type: 'win' } : { type: 'discard', k: game.suggestDiscard() });
        });
        render();
      });
      return new Promise(res => { ui.resolveTurn = res; });
    },
    humanClaim(c) {
      if (ui.declared) {   // 宣告聽牌：別人打出胡的牌就自動胡，其他一律過
        if (c.opts.win) toast('胡牌！');
        return sleep(pace('action')).then(() => c.opts.win ? { type: 'win' } : { type: 'pass' });
      }
      if (ui.autoPlay) {
        const choice = game.recommendClaim(c.k, c.from, c.opts);
        if (choice.type !== 'pass') toast(`代打：${{ win: '胡牌', kong: '槓', pong: '碰', chow: '吃' }[choice.type]}`);
        return sleep(pace('action')).then(() => choice);
      }
      ui.mode = 'claim';
      ui.claimC = Object.assign({}, c, { rec: game.recommendClaim(c.k, c.from, c.opts) });
      const ctok = ui.claimC;
      AU.whenQuiet().then(() => { if (ui.mode === 'claim' && ui.claimC === ctok) { startTimer(M().claimSec, () => pickClaim(c.opts.win ? { type: 'win' } : { type: 'pass' })); render(); } });   // 能胡自動胡，否則「過」
      if (settings.aiAssist) {   // AI 輔助：直接在自己的牌面上亮框建議，不跳視窗
        render();
        const r = ui.claimC.rec, fp = game.players[c.from];
        if (r.type !== 'pass') say(`可以${{ win: '胡', kong: '槓', pong: '碰', chow: '吃' }[r.type]}${T.sayName(c.k)}`, true);
      } else { render(); showClaim(c); }
      return new Promise(res => { ui.resolveClaim = res; });
    },
  };

  const game = new Game(io, { difficulty: settings.difficulty });
  game.players.forEach((p, i) => { p.name = NAMES[i]; });
  const Acc = window.YJAccount;
  let profile = null;
  game.players[0].coins = 0;
  const KIND_TXT = { quiz: '每日一題', mission: '牌型任務', arena: '節慶擂台過關', match: '一圈賽名次獎勵', badge: '勳章獎勵', redpack: '福氣紅包', academy: '學堂獎勵', newbie: '新手禮', m3: '消消樂坊', go: '五子棋', xq: '榕樹象棋', xqticket: '象棋跳級券', sell: '賣回商城', xqpvp: '象棋真人對弈', gopvp: '五子棋真人對弈', sign: '連續簽到加碼', fest: '節慶任務', lvup: '升級禮', shop: '商店', daily: '每日簽到', aid: '麻將館補滿 300', win: '胡牌', self: '自摸', deal: '放槍', paid: '被自摸', other: '別家胡', draw: '流局' };

  // ---------- 事件 ----------
  function onEvent(type, d) {
    const p = d && d.seat != null ? game.players[d.seat] : null;
    switch (type) {
      case 'dealt':
        ui.tingSaid = {}; ui.speechWait = null; ui.declared = false; ui.roundEnded = false; ui.resultShown = false; ui.roundEndAt = 0;
        ui.lastDiscard = null; setMsg(`${game.players[game.dealer].name}當莊，開始囉！`);
        break;
      case 'draw':
        ui.turnSeat = d.seat;
        if (!p.human) setMsg(`${p.name}摸牌中…`);
        break;
      case 'flower':
        if (p.human) { toast('補花 ' + T.name(d.k)); meTalk('flower'); }
        else if (game.wall.length && Math.random() < .4) npcTalk(d.seat, 'flower');
        break;
      case 'discard':
        ui.lastDiscard = { seat: d.seat, k: d.k };
        tick();
        if (settings.sayTiles) say(T.sayName(d.k), p.human);   // 自己出的牌一定唸；牌友出的牌在有人說話時略過
        setMsg(p.human ? '' : `${p.name}打出 ${T.name(d.k)}`);
        if (!p.human && ui.speakingSeat == null && !ui.speechWait && Math.random() < (settings.mode === 'general' ? .08 : .12)) npcTalk(d.seat, 'think');   // 偶爾閒聊
        if (!MPON && !p.human && !ui.tingSaid[d.seat] && window.MJ.waits(p.hand, p.melds.length).length) {
          ui.tingSaid[d.seat] = true;
          if (settings.npcVoice) {
            const id = SEAT_NPC[d.seat], line = AU.pick(AU.NPC[id].ting);
            AU.speakAs(id, line, settings.voice, false);   // 排在唸牌之後
            bubbles[d.seat] = line; clearTimeout(bubbles['t' + d.seat]);
            bubbles['t' + d.seat] = setTimeout(() => { delete bubbles[d.seat]; render(); }, 3500);
            ui.speechWait = AU.waitSpeech();
            markSpeaking(d.seat, ui.speechWait);
          }
        }
        break;
      case 'pong': case 'chow': case 'kong': {
        const w = { pong: '碰', chow: '吃', kong: '槓' }[type];
        toast(`${p.name} ${w}！`); tick(380, .12);
        if (!p.human) npcTalk(d.seat, type); else if (!meTalk(type)) say(w);
        ui.turnSeat = d.seat; ui.lastDiscard = null;
        setMsg(`${p.name}${w}了 ${T.name(d.k)}`);
        break;
      }
      case 'roundEnd':
        ui.mode = 'idle'; ui.roundEnded = true; ui.roundEndAt = Date.now();
        if (d.type === 'win') celebrate(d);
        setTimeout(() => maybeRedpack(d).catch(e => reportErr(e, 'redpack')).then(() => { try { showResult(d); } catch (e) { reportErr(e, 'showResult'); showResultFallback(d); } }), d.type === 'win' ? M().celebrateMs + 100 : 700);
        break;
    }
    render();
  }

  function setMsg(t) { $('msg').textContent = t; }

  // 胡牌表演：自摸／胡牌大字＋金幣灑落；5 台以上加「大牌」
  function celebrate(r) {
    if (!settings.anim) return;
    const el = $('celebrate');
    const tai = r.tai + (r.seat === r.dealerSeat ? r.dealerTai : 0);
    const word = r.selfDraw ? '自摸' : '胡牌';
    el.innerHTML = `<div class="cel-card">${avImg(r.seat, 'avatar lg')}<div class="cel-word">${word}！</div>
      <div class="cel-sub"></div>${tai >= 5 ? `<div class="cel-big">🎊 ${tai} 台大牌</div>` : ''}</div>` +
      Array.from({ length: 18 }, (_, i) => `<i class="coin cel-coin" style="left:${5 + i * 5.2}%;animation-delay:${(i % 6) * 0.12}s;font-size:${18 + (i % 3) * 8}px"></i>`).join('');
    el.querySelector('.cel-sub').textContent = game.players[r.seat].name;
    el.classList.add('show');
    tick(660, .12); setTimeout(() => tick(880, .18), 140);
    setTimeout(() => el.classList.remove('show'), M().celebrateMs);
  }

  let speakToken = 0;
  function markSpeaking(seat, done) {
    const tok = ++speakToken;
    ui.speakingSeat = seat; render();
    Promise.resolve(done).then(() => { if (tok === speakToken) { ui.speakingSeat = null; render(); } });
  }

  // 牌友說話：語音＋頭像旁的對話泡泡（聽不清楚也看得到）
  const bubbles = {};
  function npcTalk(seat, event) {
    if (!settings.npcVoice) return;
    if (MPON && (ui.mpHuman || {})[seat]) return;   // 真人玩家不說電腦台詞
    const text = AU.npcLine(SEAT_NPC[seat], event, settings.voice);
    if (!text) return;
    ui.speechWait = AU.waitSpeech();
    markSpeaking(seat, ui.speechWait);
    AU.bgm.duck(3);
    bubbles[seat] = text;
    clearTimeout(bubbles['t' + seat]);
    bubbles['t' + seat] = setTimeout(() => { delete bubbles[seat]; render(); }, 3200);
    render();
  }

  // 玩家自己的趣味語音＋泡泡（聲音依頭像男女）
  function meTalk(event) {
    if (!settings.npcVoice || !AU.NPC.me[event]) return '';
    setMyVoice();
    const text = AU.npcLine('me', event, settings.voice);
    if (!text) return '';
    ui.speechWait = AU.waitSpeech();   // 玩家自己說完，遊戲才往下
    markSpeaking(0, ui.speechWait);
    const b = $('me-bubble'); b.innerHTML = `${text}<span class="bskip">⏭略過</span>`; b.hidden = false;
    clearTimeout(meTalk.t); meTalk.t = setTimeout(() => { b.hidden = true; }, 2600);
    return text;
  }

  // ---------- 畫面 ----------
  function seatBadges(seat) {
    const w = game.seatWind(seat);
    return `<span class="badge wind">${WIND_CH[w]}</span>${MPON && (ui.mpHuman || {})[seat] ? '<span class="badge human">真人</span>' : ''}${MPON && (ui.mpAuto || {})[seat] ? '<span class="badge auto">代打</span>' : ''}${seat === 0 && ui.declared ? '<span class="badge ting">聽</span>' : ''}${seat === game.dealer ? `<span class="badge dealer">莊${game.streak ? '連' + game.streak : ''}</span>` : ''}`;
  }

  function render() {
    const P = game.players;
    const bb = $('btn-back'); if (bb) { bb.textContent = MPON ? '← 茶館大廳' : '← 麻將茶館'; if (!bb.onclick) bb.onclick = tableBack; }
    $('round-no').textContent = `${Acc.roundsToday(profile)}/${dailyLimit()}`;
    $('wall-left').textContent = game.wall.length ? game.wallLeft() : '—';
    $('my-coins').textContent = P[0].coins;

    // 對手（上家、對家、下家）
    const compact = isCompact();
    document.body.classList.toggle('compact', compact);
    document.body.classList.toggle('land', isLand());
    const rt = $('rot-tip'); if (rt) { rt.hidden = !!store.get('rotTip') || !(compact && !isLand() && game.wall.length); if (!rt.onclick) rt.onclick = () => { store.set('rotTip', 1); rt.hidden = true; }; }
    document.body.classList.toggle('playing', !!game.wall.length);
    document.body.classList.toggle('gmode', settings.mode === 'general');
    const opps = $('opps'); opps.innerHTML = '';
    for (const s of [3, 2, 1]) {
      const p = P[s];
      const card = document.createElement('div');
      card.className = 'opp seat' + s + (ui.turnSeat === s && game.wall.length ? ' turn' : '') + (ui.speakingSeat === s ? ' speaking' : '');
      card.innerHTML = `<img class="opp-fig" src="assets/fig${AVATARS[s]}.webp" alt="" aria-hidden="true">` + (bubbles[s] ? `<div class="bubble" title="點一下略過">${bubbles[s]}<span class="bskip">⏭略過</span></div>` : '') + `<div class="opp-head">${avImg(s)}
        <div style="min-width:0"><div class="opp-name">${seatBadges(s)}${p.name}</div>
        <div class="opp-sub">${compact ? `${REL[s]}・${p.hand.length}張<br><i class="coin"></i>${p.coins}${p.flowers.length ? '・花' + p.flowers.length : ''}` : `${REL[s]}｜手牌 ${p.hand.length} 張｜<i class="coin"></i>${p.coins}${p.flowers.length ? '｜花' + p.flowers.length : ''}`}</div></div></div>`;
      if (compact) {   // 牌背：看得到每家手牌張數變化，輪到誰摸牌就亮起最後一張
        const bk = document.createElement('div'); bk.className = 'backs';
        bk.innerHTML = Array.from({ length: p.hand.length }, (_, j) => `<i${ui.turnSeat === s && j === p.hand.length - 1 && game.wall.length ? ' class="drawn"' : ''}></i>`).join('');
        card.appendChild(bk);
      }
      const ml = document.createElement('div'); ml.className = 'opp-melds';
      p.melds.forEach(m => ml.appendChild(meldEl(m, 'xs')));
      card.appendChild(ml);
      const rv = document.createElement('div'); rv.className = 'river';
      p.river.forEach((r, i) => {
        const t = tileEl(r.k, 'sm');
        if (r.claimed) t.classList.add('claimed');
        if (ui.lastDiscard && ui.lastDiscard.seat === s && i === p.river.length - 1) t.classList.add('latest');
        rv.appendChild(t);
      });
      card.appendChild(rv);
      opps.appendChild(card);
      // 手機桌面：河牌畫在牌桌中央對應方位
      const crv = $('rv-' + s); crv.innerHTML = '';
      if (compact) p.river.forEach((r, i) => {
        const t = tileEl(r.k, 'sm');
        if (r.claimed) t.classList.add('claimed');
        if (ui.lastDiscard && ui.lastDiscard.seat === s && i === p.river.length - 1) t.classList.add('latest');
        crv.appendChild(t);
      });
    }

    // 中央：最新打出的牌
    const ld = $('last-discard');
    if (ui.lastDiscard) {
      const lp = P[ui.lastDiscard.seat];
      ld.innerHTML = `<div class="who"><b>${lp.name}</b>打出</div>`;
      ld.appendChild(tileEl(ui.lastDiscard.k, 'big'));
    } else if (!game.wall.length) {
      ld.innerHTML = `<img class="body-img${myFig ? ' comp' : ''}" src="${myBody()}" alt=""><div class="who"><b>歡迎入座</b>三位牌友都到齊了<br>按下「快速入桌」開打</div>`;
    } else if (game.wall.length) {
      const tp = ui.turnSeat != null ? P[ui.turnSeat] : null;
      ld.innerHTML = `<div class="who"><b>${tp ? (tp.human ? '輪到你' : tp.name) : ''}</b>${tp && tp.human ? '請打一張牌' : '思考中…'}</div>`;
    }
    const mr = $('my-river'); mr.innerHTML = '';
    P[0].river.forEach((r, i) => {
      const t = tileEl(r.k, 'sm'); if (r.claimed) t.classList.add('claimed');
      if (ui.lastDiscard && ui.lastDiscard.seat === 0 && i === P[0].river.length - 1) t.classList.add('latest');
      mr.appendChild(t);
    });

    // 我方
    $('me-bar').classList.toggle('turn', ui.mode === 'myTurn');
    $('me-bar').classList.toggle('speaking', ui.speakingSeat === 0);
    $('me-avatar').src = `assets/av${AVATARS[0]}.webp`;
    const au = $('btn-auto');
    au.classList.toggle('on', !!ui.autoPlay);
    au.innerHTML = `<span class="tg-ic">🙋</span>代打<b>${ui.autoPlay ? '開' : '關'}</b>`;
    au.setAttribute('aria-pressed', ui.autoPlay ? 'true' : 'false');
    const ai = $('btn-ai');
    ai.classList.toggle('on', !!settings.aiAssist);
    ai.innerHTML = `<span class="tg-ic">🤖</span>AI輔助<b>${settings.aiAssist ? '開' : '關'}</b>`;
    ai.setAttribute('aria-pressed', settings.aiAssist ? 'true' : 'false');
    $('me-sub').innerHTML = `${seatBadges(0)}<i class="coin"></i>${P[0].coins}`;
    $('me-name').textContent = NAMES[0];
    const fl = $('me-flowers'); fl.innerHTML = '';
    P[0].flowers.forEach(f => fl.appendChild(tileEl(f, 'xs')));
    const mm = $('me-melds'); mm.innerHTML = '';
    P[0].melds.forEach(m => mm.appendChild(meldEl(m, 'sm')));

    renderHand();
    renderHint();
    renderActions();
  }

  function displayHand() {
    const h = game.players[0].hand.slice();
    let newK = null;
    if (ui.mode === 'myTurn' && ui.drawn != null && h.includes(ui.drawn)) {
      h.splice(h.lastIndexOf(ui.drawn), 1);
      h.sort((a, b) => a - b);
      h.push(ui.drawn); newK = ui.drawn;
    } else h.sort((a, b) => a - b);
    return { h, newK };
  }

  // 手機直式（寬 ≤ 640 且直立）用總覽牌桌版面
  // v34：手機橫拿（高度 ≤ 560）用橫版牌桌；直拿維持直版
  // v36 麻將茶館預設橫向：手機直拿時把整個畫面轉 90 度（iPhone、LINE 內都適用）；Android 先試全螢幕鎖定橫向
  let inMj = false;
  const wantLand = () => inMj && (settings.orient || 'land') === 'land' && window.innerHeight > window.innerWidth && window.innerWidth <= 640;
  function applyOrient() {
    const f = wantLand(), h = document.documentElement;
    h.classList.toggle('force-land', f);
    if (f) { h.style.setProperty('--fw', window.innerHeight + 'px'); h.style.setProperty('--fh', window.innerWidth + 'px'); h.style.setProperty('--vhx', window.innerWidth / 100 + 'px'); }
    else h.style.removeProperty('--vhx');
    document.body.classList.toggle('land', isLand()); document.body.classList.toggle('compact', isCompact());
  }
  const VW = () => document.documentElement.classList.contains('force-land') ? window.innerHeight : window.innerWidth;
  const VH = () => document.documentElement.classList.contains('force-land') ? window.innerWidth : window.innerHeight;
  function enterMjOrient() {
    inMj = true;
    if ((settings.orient || 'land') === 'land' && window.innerHeight > window.innerWidth && /Android/i.test(navigator.userAgent) && document.documentElement.requestFullscreen && screen.orientation && screen.orientation.lock) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).then(() => setTimeout(() => { applyOrient(); render(); }, 300)).catch(() => {});
    }
    applyOrient();
    if (wantLand() && !store.get('rotHint')) { store.set('rotHint', 1); setTimeout(() => { toast('📱 請把手機轉橫拿，牌會更大'); AU.speakAs('ru', '請把手機轉橫拿，牌會比較大喔。', settings.voice, false); }, 700); }
  }
  function leaveMjOrient() {
    if (!inMj) return; inMj = false; applyOrient();
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
  function isLand() { return VW() > VH() && VH() <= 560; }
  function isCompact() { return (VW() <= 640 && VH() > VW()) || isLand(); }
  window.addEventListener('resize', () => { applyOrient(); if (isCompact() !== document.body.classList.contains('compact') || isLand() !== document.body.classList.contains('land')) render(); else if (game.wall.length) render(); });

  function sizeTiles(n) {
    const hand = $('hand');
    const W = hand.clientWidth || VW() - 16;
    const cp = isCompact() && game.wall.length;
    const minW = settings.font === 'xbig' ? 58 : settings.font === 'big' ? (cp ? 48 : 52) : settings.mode === 'general' ? (cp ? 30 : 38) : (cp ? 42 : 46);
    const maxW = 76;
    const gap = cp ? 3 : 4;
    let rows = 1;
    while (rows < 4 && Math.ceil(n / rows) * (minW + gap) + minW * .3 > W) rows++;
    const per = Math.ceil(n / rows);
    let tw = Math.max(36, Math.min(maxW, Math.floor((W - minW * .3) / per) - gap));
    if (isLand() && game.wall.length) {   // 橫版：手牌排成一列，牌高最多約螢幕 2 成
      rows = 1; tw = Math.max(28, Math.min(64, Math.floor((W - 12) / (n + .4)) - 3, Math.floor(VH() * .2 / 1.36)));
      document.documentElement.style.setProperty('--tw', tw + 'px');
      document.documentElement.style.setProperty('--rw', Math.max(16, Math.min(24, Math.floor(VH() / 20))) + 'px');
      return;
    }
    if (cp) tw = Math.max(30, Math.min(tw, settings.mode === 'general' ? 40 : 99, Math.floor((VH() * .33 / rows - 8) / 1.36)));   // 手機：手牌最多佔螢幕約 3 成高
    document.documentElement.style.setProperty('--tw', tw + 'px');
    const rw = isCompact() && game.wall.length ? Math.max(15, Math.min(20, Math.floor((VW() - 160) / 13))) : VW() < 640 ? 26 : VW() < 900 ? 30 : 34;
    document.documentElement.style.setProperty('--rw', rw + 'px');
  }

  function renderHand() {
    const el = $('hand'); el.innerHTML = '';
    const { h, newK } = displayHand();
    sizeTiles(h.length);
    el.classList.toggle('locked', ui.mode !== 'myTurn');
    h.forEach((k, i) => {
      const t = tileEl(k);
      if (newK != null && i === h.length - 1) t.classList.add('new');
      if (ui.selected === i) t.classList.add('sel');
      if (settings.aiAssist && ui.suggestK === k && h.indexOf(k) === i) t.classList.add('suggest');
      t.addEventListener('click', () => onTileTap(i, k));
      el.appendChild(t);
    });
    if (ui.mode === 'claim' && ui.claimC && settings.aiAssist && !$('ov-claim').classList.contains('show')) {
      const { k, rec } = ui.claimC, tiles = [...el.children];
      const need = rec.type === 'pong' ? [k, k] : rec.type === 'kong' ? [k, k, k] : rec.type === 'chow' ? [rec.pair[0], rec.pair[1]] : [];
      const used = new Set();
      need.forEach(x => { const idx = h.findIndex((y, j) => y === x && !used.has(j)); if (idx >= 0) { used.add(idx); tiles[idx].classList.add('claim-hl'); } });
      const inc = tileEl(k); inc.classList.add('incoming', 'rt-' + rec.type);
      inc.dataset.lbl = rec.type === 'pass' ? '不要' : CLAIM_TXT[rec.type] + '這張';
      el.appendChild(inc);
    }
  }

  function renderHint() {
    const el = $('hint');
    el.className = 'hint'; el.innerHTML = '';
    if (!game.wall.length) return;
    if (!settings.hints) { if (ui.mode === 'myTurn' && timer.id) { el.innerHTML = cdHTML() + '輪到你出牌'; el.classList.add('show'); } return; }
    if (ui.declared) {
      const w = game.currentWaits();
      el.innerHTML = `🀄 已宣告聽牌，系統自動幫你摸牌、打牌${w.length ? '，等：' + w.map(x => chipHTML(x.k, x.left)).join('') : ''}`;
      el.classList.add('show', 'good'); return;
    }
    if (ui.mode === 'claim' && ui.claimC && settings.aiAssist && !$('ov-claim').classList.contains('show')) {
      const { k, from, rec } = ui.claimC;
      el.innerHTML = `${cdHTML()}🤖 <span class="hint-extra">${game.players[from].name}打出 </span>${chipHTML(k)} 建議：<b>${rec.type === 'pass' ? '不要，過' : CLAIM_TXT[rec.type]}</b>${rec.type === 'pass' || rec.type === 'win' ? '' : '<span class="hint-extra">（亮框的牌）</span>'}`;
      el.classList.add('show', 'ai'); return;
    }
    if (ui.mode === 'myTurn') {
      if (ui.selected != null) {
        const k = displayHand().h[ui.selected];
        const w = game.previewDiscard(k);
        el.innerHTML = w.length
          ? `打出 ${T.name(k)} 後就聽牌，等：${w.map(x => chipHTML(x.k, x.left)).join('')}`
          : `打出 ${T.name(k)} 後還沒聽牌。再點一次同一張、或按「打出」確認。`;
        if (w.length) el.classList.add('good');
      } else if (ui.turnOpts && ui.turnOpts.canWin) {
        el.innerHTML = '🎉 你的牌已經可以胡了！按紅色「胡牌」按鈕。';
        el.classList.add('good');
      } else if (settings.aiAssist && ui.suggestK != null) {
        const w = game.previewDiscard(ui.suggestK);
        el.innerHTML = `🤖 AI 建議打 ${chipHTML(ui.suggestK)}<span class="hint-extra">（金框那張）</span>` +
          (w.length ? `，打完就聽：${w.map(x => chipHTML(x.k, x.left)).join('')}` : '');
        el.classList.add('ai');
      } else {
        el.innerHTML = settings.mode === 'general' ? '點兩下出牌，時間到會自動打出一張。' : '請點一張要打出的牌（點兩下或按「打出」才會真的打出去）。想要幫忙？打開「AI輔助」。';
      }
      if (timer.id) el.insertAdjacentHTML('afterbegin', cdHTML());
      el.classList.add('show');
      return;
    }
    const w = game.currentWaits();
    if (w.length) {
      el.innerHTML = `✅ 聽牌中，等：${w.map(x => chipHTML(x.k, x.left)).join('')}`;
      el.classList.add('show', 'good');
    }
  }

  function pickClaim(choice) {
    stopTimer(); $('ov-claim').classList.remove('show');
    const r = ui.resolveClaim; ui.resolveClaim = null; ui.claimC = null; ui.mode = 'idle';
    if (r) r(choice);
    render();
  }
  const CLAIM_TXT = { win: '胡', kong: '槓', pong: '碰', chow: '吃', pass: '過' };
  function claimActions(btn) {
    const { k, opts, rec } = ui.claimC;
    const list = [];
    if (opts.win) list.push([{ type: 'win' }, '胡牌！', 'btn-win']);
    if (opts.kong) list.push([{ type: 'kong' }, `槓【${T.name(k)}】`, 'btn-kong']);
    if (opts.pong) list.push([{ type: 'pong' }, `碰【${T.name(k)}】`, 'btn-primary']);
    for (const pair of opts.chows) list.push([{ type: 'chow', pair }, `吃 ${[pair[0], k, pair[1]].sort((a, b) => a - b).map(x => tileEl(x, 'xs').outerHTML).join('')}`, 'chow-opt']);
    list.push([{ type: 'pass' }, '過（不要）', 'btn-pass']);
    const same = c => c.type === rec.type && (c.type !== 'chow' || (rec.pair && rec.pair[0] === c.pair[0] && rec.pair[1] === c.pair[1]));
    list.sort((a, b) => (same(b[0]) ? 1 : 0) - (same(a[0]) ? 1 : 0));
    list.forEach(([c, txt, cls], i) => btn(txt, cls + (i === 0 ? ' rec main' : ' alt'), () => pickClaim(c)));
  }

  function renderActions() {
    const el = $('actions'); el.innerHTML = '';
    const btn = (txt, cls, fn, dis) => {
      const b = document.createElement('button'); b.className = cls; b.innerHTML = txt; b.disabled = !!dis;
      b.addEventListener('click', fn); el.appendChild(b); return b;
    };
    if (!MPON && ui.roundEnded && !$('ov-result').classList.contains('show') && game.wall.length) {   // 一局打完、結算關掉後：一定給出路
      btn('離開牌桌', 'btn-pass', () => { ui.match = null; running = false; showExit(); });
      btn('再來一局 ▶', 'btn-primary', () => startRound());
      return;
    }
    if (MPON && ui.mode !== 'myTurn' && ui.mode !== 'claim') {   // 多人牌局：等別人時顯示快捷語與離開
      const qs = document.createElement('div'); qs.className = 'quick-say in-game';
      qs.innerHTML = window.YJMP.QUICK.map((q, i) => `<button data-q="${i}">${q}</button>`).join('');
      qs.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => window.YJMP.sendQuick(window.YJMP.QUICK[+b.dataset.q])));
      el.appendChild(qs);
      btn('離開牌桌', 'btn-pass mp-leave-btn', () => {
        if (confirm('這一局會由電腦幫你打完，輸贏照算。確定離開嗎？')) window.YJMP.leaveGame();
      });
      return;
    }
    if (!game.wall.length || (ui.mode === 'idle' && !game.roundNo)) {
      if (!soloMode && profile) { const tip = document.createElement('div'); tip.className = 'hall-or'; tip.textContent = '請從麻將首頁選「一起玩」或「自己玩」'; el.appendChild(tip); btn('← 回麻將茶館', 'btn-primary btn-big', () => showMjHome()); return; }
      const ttl = document.createElement('div'); ttl.className = 'solo-title'; ttl.innerHTML = '<b>自己玩・和電腦練習</b><small>選好模式、賽制和籌碼，按「快速入桌」開打</small>'; el.appendChild(ttl);
      const mw = document.createElement('div'); mw.className = 'mode-wrap';
      mw.innerHTML = modeHTML(); el.appendChild(mw); bindMode(mw, () => render());
      const mt = document.createElement('div'); mt.className = 'mode-wrap';
      mt.innerHTML = `<div class="stake-label">賽制</div><div class="mode-seg">${[['single', '單局', '打一局算一局'], ['circle', '一圈 4 局', '每局換莊，4 局後排名，第 1 名 +30'], ['arena', '🏮 節慶擂台', arenaDesc()]].map(([v, n, d]) =>
        `<button data-mt="${v}" class="${settings.matchType === v ? 'on' : ''}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>`;
      el.appendChild(mt);
      mt.querySelectorAll('[data-mt]').forEach(b => b.addEventListener('click', () => { settings.matchType = b.dataset.mt; store.set('settings', settings); tick(640, .05); render(); }));
      const wrap = document.createElement('div'); wrap.className = 'stake-wrap';
      wrap.innerHTML = stakeHTML(); el.appendChild(wrap); bindStake(wrap);
      const full = Acc.roundsToday(profile) >= dailyLimit();
      btn(full ? `今天 ${dailyLimit()} 局打完了，明天見` : (settings.matchType === 'circle' ? '開始一圈 4 局 ▶' : settings.matchType === 'arena' ? `挑戰第 ${arenaStage() + 1} 關：${ARENA[arenaStage()].name} ▶` : '快速入桌 ▶'), 'btn-primary btn-big', startRound, full || (settings.matchType !== 'single' && dailyLimit() - Acc.roundsToday(profile) < 4));
      btn('← 回麻將茶館', 'btn-ghost', () => showMjHome());
      return;
    }
    if (ui.mode === 'claim' && ui.claimC && settings.aiAssist && !$('ov-claim').classList.contains('show')) { claimActions(btn); return; }
    if (ui.mode !== 'myTurn') return;
    const o = ui.turnOpts;

    if (o.canWin) btn('胡牌！', 'btn-win', () => finishTurn({ type: 'win' }));
    for (const kg of o.kongs) btn(`槓 ${T.name(kg.k)}`, 'btn-kong', () => finishTurn({ type: 'kong', k: kg.k, kind: kg.kind }));
    const selK = ui.selected != null ? displayHand().h[ui.selected] : null;
    btn(selK != null ? `打出【${T.name(selK)}】` : '打出', 'btn-primary', () => { if (selK != null) finishTurn({ type: 'discard', k: selK }); }, selK == null);
    if (settings.declare && !ui.declared && !o.canWin && !ui.autoPlay) {
      const dk = selK != null ? selK : (settings.aiAssist ? ui.suggestK : null);
      if (dk != null && game.previewDiscard(dk).length) btn(`📣 宣告聽牌・打【${T.name(dk)}】`, 'btn-ting', () => declareTing(dk));
    }
  }

  function onTileTap(i, k) {
    if (ui.mode !== 'myTurn') return;
    if (ui.selected === i) { finishTurn({ type: 'discard', k }); return; }
    ui.selected = i; tick(700, .04);   // 第一次點只選牌、不唸；第二次點才打出並唸牌名
    render();
  }

  function finishTurn(act) {
    if (!ui.resolveTurn) return;
    const r = ui.resolveTurn; ui.resolveTurn = null; stopTimer();
    ui.mode = 'idle'; ui.selected = null; ui.suggestK = null; ui.drawn = null;
    r(act);
  }

  // ---------- 吃碰槓胡 ----------
  function showClaim({ k, from, opts }) {
    const sh = $('claim-sheet');
    const fp = game.players[from];
    sh.innerHTML = `<h2>要不要這張牌？</h2>
      <div class="claim-tile"><span>${fp.name}打出</span>${tileEl(k, 'big').outerHTML}</div>
      <div class="claim-btns" id="claim-btns"></div>
      <p class="label-sm claim-time" style="color:#666;text-align:center;margin-top:10px">${M().claimSec ? `<span class="countdown"><span class="cd-num">${M().claimSec}</span>秒</span> 時間到自動${opts.win ? '胡牌' : '過'}` : '不限時，慢慢想沒關係'}</p>`;
    const box = sh.querySelector('#claim-btns');
    const rec = settings.aiAssist ? game.recommendClaim(k, from, opts) : null;
    const isRec = c => rec && rec.type === c.type && (c.type !== 'chow' || (rec.pair && rec.pair[0] === c.pair[0] && rec.pair[1] === c.pair[1]));
    const add = (html, cls, choice) => {
      const b = document.createElement('button'); b.className = cls + (isRec(choice) ? ' rec' : ''); b.innerHTML = html;
      b.addEventListener('click', () => pickClaim(choice));
      box.appendChild(b);
    };
    const words = [];
    if (opts.win) { add('胡牌！', 'btn-win', { type: 'win' }); words.push('胡'); }
    if (opts.kong) { add('槓', 'btn-kong', { type: 'kong' }); words.push('槓'); }
    if (opts.pong) { add('碰', 'btn-primary', { type: 'pong' }); words.push('碰'); }
    for (const pair of opts.chows) {
      const tiles = [pair[0], k, pair[1]].sort((a, b) => a - b).map(x => tileEl(x, 'xs').outerHTML).join('');
      add(`<span class="lbl">吃</span>${tiles}`, 'chow-opt', { type: 'chow', pair });
      if (!words.includes('吃')) words.push('吃');
    }
    add('不要，過', 'btn-pass', { type: 'pass' });
    if (rec) {
      const recTxt = { win: '胡牌', kong: '槓', pong: '碰', chow: '吃', pass: '不要，過' }[rec.type];
      sh.querySelector('h2').insertAdjacentHTML('afterend', `<p class="ai-note">🤖 AI 建議：<b>${recTxt}</b>（亮框的按鈕）</p>`);
    }
    $('ov-claim').classList.add('show');
    say(`可以${words.join('、')}，要不要？` + (rec ? `建議${{ win: '胡', kong: '槓', pong: '碰', chow: '吃', pass: '過' }[rec.type]}` : ''));
  }

  // ---------- 結算 ----------
  function showResult(r) {
    ui.resultShown = true;
    const P = game.players;
    const sh = $('result-sheet'); sh.classList.remove('pz-panel');
    let html = '', L = '', Rr = '', chips = [], more = '';
    const before = P.map(p => p.coins);
    const delta = [0, 0, 0, 0];
    if (r.type === 'win') {
      const w = P[r.seat];
      r.pays.forEach(x => { delta[x.seat] -= x.amt; delta[r.seat] += x.amt; });
      const title = r.seat === 0 ? (r.selfDraw ? '🎉 你自摸了！' : '🎉 你胡牌了！') : `${w.name}${r.selfDraw ? '自摸' : '胡牌'}`;
      html += `<div class="res-head">${avImg(r.seat, 'avatar')}<div><h2>${title}</h2>${r.selfDraw ? '' : `<p>${P[r.from].name}打出 ${T.name(r.winTile)}${r.from === 0 ? '（下次小心這張就好）' : ''}</p>`}</div></div>`;
      const hand = document.createElement('div'); hand.className = 'win-hand';
      w.melds.forEach(m => hand.appendChild(meldEl(m, 'sm')));
      let marked = false;
      w.hand.forEach(k => { const t = tileEl(k, 'sm'); if (k === r.winTile && !marked) { t.classList.add('latest'); marked = true; } hand.appendChild(t); });
      L += hand.outerHTML;
      const items = r.items.slice();
      const dealerWin = r.seat === r.dealerSeat;
      const dealerPaid = !r.selfDraw && r.from === r.dealerSeat;
      const dl = `莊家${r.streak ? '（連' + r.streak + '拉' + r.streak + '）' : ''}`;
      const parts = items.map(x => `${x.label} ${x.n}`);
      let total = r.tai, note = '';
      if (dealerWin || dealerPaid) { parts.push(`${dl} ${r.dealerTai}`); total += r.dealerTai; }
      else if (r.selfDraw) note = `${P[r.dealerSeat].name}是莊家，要多付 ${r.dealerTai} 台。`;
      if (!parts.length) parts.push('無台（只算底）');
      L += `<div class="result-tai tot"><div><span>合計</span><span>${total} 台</span></div><small>${parts.join('・')}</small></div>`;
      more += `<p class="label-sm">${note}這桌 ${game.stake.base} 銀幣桌：底 ${game.stake.base} ＋ 每台 ${game.stake.perTai}，每家最多付 ${game.stake.cap}（有上限，安心玩）</p>`;
    } else {
      html += `<div class="res-head"><div><h2>😌 流局</h2><p>牌摸完了，沒有人胡牌。${P[r.dealerSeat].name}繼續當莊。</p></div></div>`;
    }
    delta[0] += RULES.JOIN_BONUS;
    Rr += `<table class="coins-table cmp">${P.map((p, i) => `<tr><td>${avImg(i, 'avatar sm')} ${p.name}</td>
      <td style="text-align:right" class="${delta[i] > 0 ? 'plus' : delta[i] < 0 ? 'minus' : ''}">${delta[i] > 0 ? '+' : ''}${delta[i]}</td>
      <td style="text-align:right"><i class="coin"></i> ${p.coins}</td></tr>`).join('')}</table>`;
    chips.push(`🤝 陪玩 +${RULES.JOIN_BONUS}`);

    ui.roundsToday = profile ? Acc.roundsToday(profile) + 1 : ui.roundsToday + 1;
    const s = r.stats || {};
    more += `<div class="coach">🧠 <b>動腦小教練</b><br>今天已經打了 <b>${ui.roundsToday}</b> 局。這局你做了 <b>${s.discards || 0}</b> 次出牌判斷${s.claims ? `、<b>${s.claims}</b> 次吃碰槓` : ''}${s.hintsUsed ? `，有 ${s.hintsUsed} 次參考 AI 輔助` : ''}。手腦並用，很棒！</div>`;

    const minutes = Math.floor((Date.now() - ui.lastRest) / 60000);
    if (minutes >= 30) {
      Rr += `<div class="coach rest">☕ 已經連續玩了 ${minutes} 分鐘，起來喝口水、動動肩膀，再回來繼續吧！</div>`;
      ui.lastRest = Date.now();
      say('玩了一段時間了，起來喝口水，動一動吧');
    }

    // 銀幣保護：電腦不足自動補；真人低於 100 給一次補助
    P.forEach((p, i) => { if (i > 0 && p.coins < 200) p.coins = RULES.START_COINS; });
    if (profile) {
      let kind = 'draw';
      if (r.type === 'win') kind = r.seat === 0 ? (r.selfDraw ? 'self' : 'win') : (r.selfDraw ? 'paid' : (r.from === 0 ? 'deal' : 'other'));
      const myTai = r.type === 'win' && r.seat === 0 ? r.tai + (r.seat === r.dealerSeat ? r.dealerTai : 0) : 0;
      signActivity(); festTrack('mj');
      Acc.recordRound(profile, { kind, delta: delta[0], tai: myTai, coins: P[0].coins, mode: settings.mode, sec: ui.roundStart ? (Date.now() - ui.roundStart) / 1000 : 0 });
      const nb = roundBadges(r, myTai).concat(ui.pendingBadges || []); ui.pendingBadges = [];
      const ms = weeklyProgress(r, { kind, myTai, iWon: r.type === 'win' && r.seat === 0, mp: MPON });
      if (ms) Rr += `<div class="res-notes">${ms}</div>`;
      { const won = r.type === 'win' && r.seat === 0, self = won && r.selfDraw;
        const gx = addXP(10 + (won ? 5 : 0) + (self ? 5 : 0) + (MPON ? 5 : 0), true);
        const t = addMJR(10 + (won ? 10 : 0) + (self ? 5 : 0) + (won && myTai >= 5 ? 10 : 0) + (MPON ? 5 : 0));
        chips.push(`⭐ 經驗 +${gx}${gx ? '' : '（今日已滿）'}`, `🀄 資歷 ${profile.mjr}・${t.name}`); }
      if (ui.lastRedpack) { chips.push(`🧧 紅包 +${ui.lastRedpack}`); ui.lastRedpack = 0; }
      if (nb.length) Rr += badgeGainHTML(nb);
      const aid = Acc.grantAid(profile);
      if (aid) chips.push(`🎁 今日補滿到 300 +${aid}`);
      P[0].coins = profile.coins;
      Acc.save(profile);
    }

    const done = Acc.roundsToday(profile), full = done >= dailyLimit();
    let matchMid = false, tutEnd = false;
    if (ui.match) {
      const m = ui.match; m.n++;
      for (let i = 0; i < 4; i++) m.total[i] += delta[i];
      const order = [0, 1, 2, 3].sort((a, b) => m.total[b] - m.total[a]);
      const medal = ['🥇', '🥈', '🥉', '4'];
      const rows = order.map((sIdx, rank) => `<tr class="${sIdx === 0 ? 'me-row' : ''}"><td>${m.n === 4 ? medal[rank] : rank + 1}</td><td>${avImg(sIdx, 'avatar sm')} ${P[sIdx].name}</td>
        <td style="text-align:right" class="${m.total[sIdx] > 0 ? 'plus' : m.total[sIdx] < 0 ? 'minus' : ''}">${m.total[sIdx] > 0 ? '+' : ''}${m.total[sIdx]}</td></tr>`).join('');
      if (m.n < 4) {
        matchMid = true;
        Rr += `<div class="match-box"><div class="mb-title">${m.arena != null ? `🏮 第 ${m.arena + 1} 關 ${ARENA[m.arena].name}` : '🀄 一圈 4 局'}｜第 ${m.n}/4 局戰況</div><table class="coins-table">${rows}</table></div>`;
      } else {
        const myRank = order.indexOf(0) + 1;
        if (m.tut) {
          tutEnd = true;
          const nbg = []; tryAward('newbie1', nbg);
          if (profile) { Acc.grant(profile, 100, 'newbie'); NB().l1 = Date.now(); P0sync(); Acc.save(profile); }
          Rr += `<div class="match-box final"><div class="mb-title">🎓 第一課完成！四局教學麻將打完了</div><table class="coins-table">${rows}</table>
            <p class="label-sm" style="text-align:center;color:#1b7a3e;font-weight:700">新手獎勵 +100 銀幣</p></div>${nbg.length ? badgeGainHTML(nbg) : ''}`;
          setTimeout(() => AU.speakAs('ru', '恭喜你完成第一課！以後隨時都可以來茶館找我們打牌。', settings.voice, false), 2600);
          endTut();
        } else
        if (m.arena != null) {
          Rr += arenaFinal(m.arena, myRank, rows);
        } else {
        const bonus = myRank === 1 ? 30 : myRank === 2 ? 15 : 0;
        if (profile && bonus) { Acc.grantMatch(profile, bonus); P0sync(); Acc.save(profile); }
        Rr += `<div class="match-box final"><div class="mb-title">🏆 一圈 4 局結束！你是第 ${myRank} 名</div><table class="coins-table">${rows}</table>
          <p class="label-sm" style="text-align:center;color:#5a3d00">${bonus ? `名次獎勵 +${bonus} 銀幣` : '一起玩，就是贏家！下一圈再拚'}</p></div>`;
        setTimeout(() => say(myRank === 1 ? '恭喜你拿下這一圈第一名！' : `這一圈你是第${myRank}名`), 2800);
        }
        ui.match = null; game.opts.difficulty = settings.difficulty;
      }
    }
    let foot = '', stakeD = '';
    if (matchMid) {
      foot = `<div class="row-btns end-btns sh-foot"><button class="btn-pass" id="btn-leave">放棄這圈</button><button class="btn-primary" id="btn-next">下一局（第 ${ui.match.n + 1}/4 局）</button></div>`;
    } else if (full) Rr += `<div class="coach rest">🌙 今天已經打滿 ${dailyLimit()} 局囉！休息一下，明天再來陪牌友打牌。</div>`;
    else stakeD = `<details class="fold res-stake"><summary>今天第 ${done} 局・還可玩 ${dailyLimit() - done} 局｜目前 ${curStake()} 銀幣桌・換桌</summary><div class="stake-wrap in-sheet">${stakeHTML()}</div></details>`;
    if (MPON) foot = `<div class="sh-foot mp">${window.YJMP.resultButtons()}</div>`;
    else if (tutEnd) foot = `<div class="row-btns end-btns sh-foot"><button class="btn-pass" id="tut-town">回樂活小鎮</button><button class="btn-primary" id="tut-l2">第二課：麻將學堂 ▶</button></div>`;
    else if (!matchMid) foot = `<div class="row-btns end-btns sh-foot"><button class="btn-pass" id="btn-leave">離開牌桌</button>${full ? '' : '<button class="btn-primary" id="btn-next">再來一局</button>'}</div>`;
    const chipH = chips.length ? `<div class="gain-chips">${chips.map(c => `<span>${c}</span>`).join('')}</div>` : '';
    html += `<div class="res-cols ${L ? '' : 'one'}">${L ? `<div class="res-l">${L}${chipH}</div>` : ''}<div class="res-r">${Rr}${L ? '' : chipH}</div></div>`
      + stakeD + (more ? `<details class="fold"><summary>🧠 動腦小教練・這桌規則</summary>${more}</details>` : '') + foot;
    sh.innerHTML = html;
    $('ov-result').classList.add('show');
    const sw = sh.querySelector('.stake-wrap'); if (sw) bindStake(sw);
    if (MPON) window.YJMP.bindResult(sh);
    const nb = sh.querySelector('#btn-next'); if (nb) nb.addEventListener('click', () => { $('ov-result').classList.remove('show'); startRound(); });
    const tt = sh.querySelector('#tut-town'); if (tt) tt.addEventListener('click', () => { $('ov-result').classList.remove('show'); soloMode = false; showPlaza(); });
    const t2 = sh.querySelector('#tut-l2'); if (t2) t2.addEventListener('click', () => { $('ov-result').classList.remove('show'); openAcademy(); AU.speakAs('dong', '第二課，跟著學堂練幾題，過一課就完成囉！', settings.voice, true); });
    const lb0 = sh.querySelector('#btn-leave'); if (lb0) lb0.addEventListener('click', () => { if (ui.match && ui.match.tut) endTut(); ui.match = null; game.opts.difficulty = settings.difficulty; $('ov-result').classList.remove('show'); showExit(); });
    // 牌友的反應
    if (settings.npcVoice && r.type === 'win' && r.seat !== 0) {
      npcTalk(r.seat, r.selfDraw ? 'self' : 'win');
      const others = [1, 2, 3].filter(x => x !== r.seat);
      if (r.from === 0) setTimeout(() => { meTalk('dealIn'); setTimeout(() => npcTalk(others[Math.floor(Math.random() * others.length)], 'comfort'), 1800); }, 1600);
      else if (r.from != null) setTimeout(() => npcTalk(r.from, 'dealIn'), 1600);
      else setTimeout(() => npcTalk(others[Math.floor(Math.random() * others.length)], 'lose'), 1600);
    }
    else if (settings.npcVoice && r.type === 'win') { meTalk(r.selfDraw ? 'self' : 'win'); setTimeout(() => npcTalk(r.from && r.from !== 0 ? r.from : 1 + Math.floor(Math.random() * 3), r.from && r.from !== 0 ? 'dealIn' : 'cheer'), 1500); }
    else if (settings.npcVoice) npcTalk(1 + Math.floor(Math.random() * 3), 'draw');
    else if (r.type === 'win') say(r.seat === 0 ? '恭喜你胡牌了！' : `${P[r.seat].name}${r.selfDraw ? '自摸' : '胡牌'}`, r.seat === 0);
    else say('流局');
    if (full) setTimeout(() => say('今天的局數打完了，休息一下，明天見'), 3500);
    render();
  }

  // ---------- 設定 ----------
  // v28 設定分兩種：platform＝平台（帳號、字體、聲音）；mj＝麻將遊戲設定（麻將館、牌桌裡）
  let setScope = 'mj';
  const SET_TABS = [['common', '常用'], ['rule', '牌局規則'], ['av', '聲音畫面']];
  let setTab = 'common';
  function showSettings(scope) {
    if (scope === 'platform' || scope === 'mj' || scope === 'm3') setScope = scope;
    const P = setScope === 'platform';
    const sh = $('settings-sheet');
    const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v='${JSON.stringify(v)}' class="${settings[key] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const M3S = setScope === 'm3';
    sh.classList.toggle('pz-panel', P);
    sh.innerHTML = P ? `<div class="pz-phead"><h2>👤 玩家資料</h2>${fontBtnHTML()}${xBtn()}</div>
      <div class="acct-top">
        <button class="acct-av" id="acct-av" aria-label="換造型"><img class="avatar acct-big" src="assets/av${AVATARS[0]}.webp" alt=""><span>換造型</span></button>
        <div class="acct-info"><button class="acct-nickbtn" id="acct-nickbtn" aria-label="改暱稱"><b id="acct-nick"></b> ✏️</button>
          <div class="nick-edit" id="nick-box" hidden><input id="nick-input" maxlength="8" aria-label="修改暱稱"><button class="btn-pass" id="btn-nick">儲存</button></div>
          <p class="field-err" id="nick-err"></p>
          <span class="acct-coins"><i class="coin"></i>${profile ? profile.coins : 0}</span>
          <details class="fold sm"><summary>帳號資料</summary><small>玩家編號 ${profile ? profile.playerId : ''}｜${profile ? PROVIDER_TXT[profile.provider] || '' : ''} 登入</small></details></div>
      </div>
      ${lvPanelHTML()}
      <div class="acct-2btn"><button class="btn-pass" id="btn-bag">🎒 我的背包</button><button class="btn-pass" id="btn-records">📒 我的紀錄</button><button class="btn-pass" id="btn-report">🙋 客服回報</button></div>
      <button class="acct-switch" id="btn-logout"${running ? ' disabled' : ''}>切換帳號</button>
      <div class="row-btns sh-foot"><button class="btn-primary" id="btn-close-set">回到小鎮</button></div>`
    : M3S ? `<div class="pz-phead"><h2>✨ 樂坊設定</h2>${xBtn()}</div>
      <div class="set-row"><span>字的大小</span>${seg('font', [['normal', '標準'], ['big', '大'], ['xbig', '特大']])}</div>
      <div class="set-row"><span>背景音樂</span>${seg('bgm', [[true, '開'], [false, '關']])}</div>
      <div class="set-row"><span>語音與音效</span>${seg('voice', [[true, '開'], [false, '關']])}</div>
      <div class="set-row"><span>畫面動畫</span>${seg('anim', [[true, '開'], [false, '關']])}</div>
      <div class="row-btns sh-foot"><button class="btn-primary" id="btn-close-set">好了</button></div>`
    : `<div class="pz-phead"><h2>🀄 麻將設定</h2><span class="ph-sp"></span>${!MPON && (running || game.wall.length) && document.body.classList.contains('playing') ? '<button class="set-leave-s" id="btn-leave-table">🚪 離開牌桌</button>' : ''}${xBtn()}</div>
      <div class="set-tabs">${SET_TABS.map(([k, n]) => `<button data-stab="${k}" class="${setTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${setTab === 'common' ? `<div class="set-grid">
        <div class="set-row"><span>AI 輔助</span>${seg('aiAssist', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>聽牌與出牌提示</span>${seg('hints', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>電腦出牌速度</span>${seg('speed', [['slow', '慢慢來'], ['normal', '一般']])}</div>
        <div class="set-row"><span>電腦對手</span>${seg('difficulty', [['easy', '輕鬆'], ['normal', '標準']])}</div>
        <div class="set-row"><span>字和牌的大小</span>${seg('font', [['normal', '標準'], ['big', '大'], ['xbig', '特大']])}</div>
        <div class="set-row"><span>牌桌方向</span>${seg('orient', [['land', '橫向'], ['auto', '跟著轉']])}</div></div>
        <details class="fold"><summary>我的開場語（開局時自動說）</summary>
          <div class="nick-edit"><input id="open-input" maxlength="20" aria-label="開場語"><button class="btn-pass" id="btn-open-try">試聽</button><button class="btn-pass" id="btn-open">儲存</button></div>
          <div class="chips">${OPEN_PRESETS.map(t => `<button class="chip-btn" data-open="${t}">${t}</button>`).join('')}</div>
          <p class="field-err" id="open-err"></p></details>`
      : setTab === 'rule' ? `<div class="set-row col"><span>遊戲模式</span>${modeHTML()}</div>
        <div class="set-grid"><div class="set-row"><span>宣告聽牌<br><small>聽牌後自動摸打</small></span>${seg('declare', [[true, '開'], [false, '關']])}</div></div>
        <p class="label-sm" style="color:#555">電腦對手選「輕鬆」：電腦不吃牌、只碰字牌，也不會胡你打出的牌，適合剛開始熟悉。</p>`
      : `<div class="set-grid">
        <div class="set-row"><span>背景音樂</span>${seg('bgm', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>語音與音效</span>${seg('voice', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>牌友趣味語音</span>${seg('npcVoice', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>唸出打出的牌</span>${seg('sayTiles', [[true, '開'], [false, '關']])}</div>
        <div class="set-row"><span>畫面動畫</span>${seg('anim', [[true, '開'], [false, '關']])}</div></div>
        <p class="credit">原型改寫自開源專案 chiisen/mahjang-game（MIT 授權）</p>`}
      <div class="row-btns sh-foot"><button class="btn-pass" id="btn-tut">看教學</button><button class="btn-pass" id="btn-acad"${running ? ' disabled' : ''}>麻將學堂</button><button class="btn-primary" id="btn-close-set">好了</button></div>`;
    sh.querySelectorAll('.seg').forEach(g => g.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      settings[g.dataset.key] = JSON.parse(b.dataset.v);
      store.set('settings', settings); applySettings(); applyOrient(); render(); showSettings();
      if (g.dataset.key === 'bgm') { if (settings.bgm) AU.bgm.start(); else AU.bgm.stop(); }
    }));
    bindMode(sh, () => showSettings());
    sh.querySelectorAll('[data-stab]').forEach(b => b.addEventListener('click', () => { setTab = b.dataset.stab; tick(600, .04); showSettings(); sh.scrollTop = 0; }));
    sh.querySelectorAll('[data-av]').forEach(b => b.addEventListener('click', () => {
      settings.avatar = b.dataset.av; store.set('settings', settings); assignAvatars();
      if (profile) { profile.avatar = settings.avatar; Acc.save(profile); }
      applySettings(); showSettings();
    }));
    const lt = sh.querySelector('#btn-leave-table');
    if (lt) lt.addEventListener('click', () => {
      if (running && !ui.roundEnded && !confirm('這一局還沒打完，離開的話這局不算。確定要離開嗎？')) return;
      game.abort(); roundGen++; running = false; ui.roundEnded = true; ui.match = null; stopTimer();
      ui.resolveTurn = null; ui.resolveClaim = null; ui.mode = 'idle'; ui.autoPlay = false; game.wall.length = 0;
      ['ov-settings', 'ov-claim', 'ov-result', 'redpack', 'stage'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
      showMjHome();
    });
    if (profile && P) {
      sh.querySelector('#acct-nick').textContent = profile.nickname; sh.querySelector('#nick-input').value = profile.nickname;
      sh.querySelector('#acct-nickbtn').addEventListener('click', () => { const b = sh.querySelector('#nick-box'); b.hidden = !b.hidden; if (!b.hidden) sh.querySelector('#nick-input').focus(); });
      sh.querySelector('#acct-av').addEventListener('click', () => { $('ov-settings').classList.remove('show'); editLook(); });
      bindFontBtn(sh);
    }
    sh.querySelector('#btn-nick')?.addEventListener('click', () => {
      const v = sh.querySelector('#nick-input').value, err = checkNick(v);
      sh.querySelector('#nick-err').textContent = err;
      if (err || !profile) return;
      profile.nickname = Acc.clean(v); NAMES[0] = profile.nickname; game.players[0].name = profile.nickname;
      Acc.save(profile); toast('暱稱已更新'); showSettings();
    });
    sh.querySelector('#nick-input')?.addEventListener('input', () => { sh.querySelector('#nick-err').textContent = ''; });
    const oi = sh.querySelector('#open-input') || { value: '' };
    oi.value = (profile && profile.openLine) || DEFAULT_OPEN;
    const saveOpen = v => {
      const t = String(v || '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 20);
      if (t.length < 2) { sh.querySelector('#open-err').textContent = '開場語至少 2 個字'; return false; }
      if (profile) { profile.openLine = t; Acc.save(profile); }
      oi.value = t; sh.querySelector('#open-err').textContent = ''; toast('開場語已儲存'); return t;
    };
    sh.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { const t = saveOpen(b.dataset.open); if (t) { setMyVoice(); AU.speakAs('me', t, settings.voice); } }));
    sh.querySelector('#btn-open')?.addEventListener('click', () => saveOpen(oi.value));
    sh.querySelector('#btn-open-try')?.addEventListener('click', () => { setMyVoice(); AU.speakAs('me', oi.value || DEFAULT_OPEN, settings.voice); });
    sh.querySelector('#btn-records')?.addEventListener('click', () => { $('ov-settings').classList.remove('show'); showRecords(); });
    sh.querySelector('#btn-bag')?.addEventListener('click', () => { $('ov-settings').classList.remove('show'); showBag('me'); });
    const rpb = sh.querySelector('#btn-report'); if (rpb) rpb.addEventListener('click', () => { $('ov-settings').classList.remove('show'); openReport(); });
    sh.querySelector('#btn-install')?.addEventListener('click', () => { $('ov-settings').classList.remove('show'); installApp(); });
    sh.querySelector('#btn-logout')?.addEventListener('click', () => {
      if (running) return;
      if (!confirm('要切換到其他帳號嗎？')) return;
      Acc.session.set(false); Acc.signOut(); profile = null; $('ov-settings').classList.remove('show'); const pz = $('scr-plaza'); if (pz) pz.classList.remove('show'); showLogin();
    });
    sh.querySelector('#btn-close-set').addEventListener('click', () => $('ov-settings').classList.remove('show'));
    sh.querySelector('#btn-tut')?.addEventListener('click', () => { $('ov-settings').classList.remove('show'); showTutorial(0); });
    sh.querySelector('#btn-acad')?.addEventListener('click', () => { if (running) return; $('ov-settings').classList.remove('show'); openAcademy(); });
    $('ov-settings').classList.add('show'); refreshLvChip();
  }

  function applySettings() {
    document.body.classList.toggle('big', settings.font === 'big');
    document.body.classList.toggle('xbig', settings.font === 'xbig');
    document.body.classList.toggle('no-anim', !settings.anim);
    game.opts.difficulty = settings.difficulty;
    render();
  }

  // ---------- 新手教學 ----------
  const TUT = [
    { t: '歡迎來到麻將茶館', b: '這是台灣 16 張麻將。牌面特別放大，數字用國字寫，萬是紅字、筒是藍字、條是綠字。', ill: [2, 13, 24, 31] },
    { t: '出牌要點兩下', b: '點一下牌會「浮起來」，再點一次（或按金色「打出」）才會打出去。點錯了，換點別張就好，不會誤打。', ill: [4] },
    { t: '不會打？打開「AI輔助」', b: '按下「AI輔助」後，整局每次輪到你，AI 都會用金框標出建議打的牌；有人打出能吃碰的牌，也會建議要不要。再按一次就關掉，等你想要時再打開。', ill: [6, 6, 6] },
    { t: '一起玩，才是贏家', b: '每天登入送 500 基本遊戲銀幣，每打完一局還有陪玩獎勵；輸贏有小額上限，安心玩。玩久了也會提醒你起來動一動。', ill: [33, 32, 31] },
  ];
  function showTutorial(i) {
    const s = TUT[i];
    const sh = $('tut-sheet');
    sh.innerHTML = `<div class="tut-step">${i === 0 ? '<img class="logo-full" src="assets/logo-full.webp" alt="銀家 EnJoy">' : ''}<h2>${s.t}</h2><div class="ill">${s.ill.map(k => tileEl(k, 'big').outerHTML).join('')}</div><p>${s.b}</p></div>
      <div class="row-btns">${i > 0 ? '<button class="btn-pass" id="tut-prev">上一步</button>' : ''}<button class="btn-primary" id="tut-next">${i < TUT.length - 1 ? `下一步（${i + 1}/${TUT.length}）` : '開始玩！'}</button></div>`;
    $('ov-tut').classList.add('show');
    say(s.t + '。' + s.b, true);
    sh.querySelector('#tut-next').addEventListener('click', () => {
      if (i < TUT.length - 1) showTutorial(i + 1);
      else { $('ov-tut').classList.remove('show'); store.set('tut', true); if ('speechSynthesis' in window) speechSynthesis.cancel(); }
    });
    const prev = sh.querySelector('#tut-prev'); if (prev) prev.addEventListener('click', () => showTutorial(i - 1));
  }


  // ---------- 帳號：登入、建角色、紀錄 ----------
  const SAMPLE_NAME = { line: '阿明', google: '美玲', phone: '阿彰' };
  const DEFAULT_OPEN = '大家好，請多多指教！';
  const OPEN_PRESETS = ['大家好，請多多指教！', '今天手氣一定旺旺來！', '輕鬆打，開心最重要～', '我準備好了，開打吧！', '輸贏都好，一起玩最開心！'];
  const NICK_SUGGEST = ['快樂阿明', '幸運美玲', '自摸達人', '東風阿伯', '開心阿嬤', '牌桌好手'];
  function checkNick(v) {
    const t = String(v || '').trim();
    if (t.length < 2) return '暱稱至少要 2 個字';
    if (t.length > 8) return '暱稱最多 8 個字';
    if (/[<>&"'`\\]/.test(t)) return '暱稱不能有 < > & " \' 這些符號';
    return '';
  }
  function P0sync() { game.players[0].coins = profile.coins; render(); }
  function storageNote() {
    const st = Acc.status();
    return st === 'on' ? '紀錄會存到雲端（換手機也找得回來）' : st === 'signedout' ? '手機號碼登入目前只存在這台裝置；用 LINE 或 Google 登入才會存到雲端' : st === 'readonly' ? '目前沒有雲端寫入權限，紀錄先存在這台裝置' : '紀錄存在這台裝置的瀏覽器';
  }

  function showLogin() {
    setScene('login');
    ['scr-plaza', 'scr-mjhome', 'scr-hall'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    if (Acc.firebaseOn()) { const n = $('scr-login').querySelector('.login-note'); if (n) n.textContent = 'Google 為真實登入（紀錄存到雲端，換手機也找得回來）；LINE 與手機簡訊目前為模擬，資料只存在這台裝置。'; }
    $('scr-create').classList.remove('show');
    $('scr-exit').classList.remove('show');
    const s = $('scr-login');
    showLoginPane('main');
    s.querySelector('.login-status').textContent = '';
    s.querySelectorAll('button').forEach(b => b.disabled = false);
    s.classList.add('show');
  }

  async function doLogin(provider) {
    const s = $('scr-login');
    s.querySelectorAll('button').forEach(b => b.disabled = true);
    const st = s.querySelector('.login-status');
    if (Acc.realLogin(provider)) {   // 真實 LINE／Google 登入（Firebase）
      st.textContent = `正在開啟 ${PROVIDER_TXT[provider]} 登入…`;
      say(`請在跳出的畫面登入${PROVIDER_TXT[provider]}`, true);
      if (settings.bgm) AU.bgm.start();
      try {
        const au = await Acc.signIn(provider);
        if (!au) return;   // 手機整頁跳轉，回來後在 bootAccount 繼續
        await afterRealLogin(provider, au.name);
      } catch (e) {
        console.warn('[登入失敗]', e);
        st.textContent = e && e.code === 'auth/popup-closed-by-user' ? '登入視窗被關掉了，再試一次' : `登入沒有成功（${(e && e.code) || '請稍後再試'}）`;
        say('登入沒有成功，請再試一次', true);
        s.querySelectorAll('button').forEach(b => b.disabled = false);
      }
      return;
    }
    st.textContent = provider === 'phone' ? '驗證中…' : `正在連線 ${PROVIDER_TXT[provider]}…`;
    say(provider === 'phone' ? '驗證中' : `正在用${PROVIDER_TXT[provider]}登入`, true);
    if (settings.bgm) AU.bgm.start();
    const [found] = await Promise.all([Promise.race([Acc.find(), sleep(6000).then(() => null)]), sleep(1200)]);
    st.textContent = provider === 'phone' ? '✅ 驗證成功' : '✅ 授權成功';
    await sleep(500);
    Acc.session.set(true);
    if (found) { profile = found; profile.provider = provider; if (phoneDraft.masked) profile.phoneMasked = phoneDraft.masked; s.classList.remove('show'); enterGame(true); }
    else { s.classList.remove('show'); startCreate(provider); }
  }

  async function afterRealLogin(provider, name) {
    const s = $('scr-login');
    s.querySelector('.login-status').textContent = '✅ 登入成功';
    Acc.session.set(true);
    const found = await Promise.race([Acc.find(), sleep(8000).then(() => null)]);
    s.classList.remove('show');
    const ctl = Acc.ctrl();
    if (ctl && ctl.ban) { blockScreen('🚫 帳號暫停使用', ctl.banReason || '這個帳號已被管理員暫停使用，如有疑問請洽客服。', true); return; }
    if (found) { profile = found; profile.provider = provider; enterGame(true); }
    else { startCreate(provider); if (name) draft.nickname = Acc.clean(name) || draft.nickname; renderCreate && renderCreate(); }
  }
  const AV = window.YJAvatar;
  const draft = { provider: 'line', avatar: '02m', nickname: '', step: 1, look: AV.lookOf('02m'), studio: false, tab: 'face', note: '' };
  function startCreate(provider) {
    Object.assign(draft, { provider, avatar: '02m', nickname: SAMPLE_NAME[provider], step: 1, look: AV.lookOf('02m'), studio: false, tab: 'face', note: '', edit: false });
    $('scr-create').classList.add('show');
    renderCreate();
    say('歡迎！先選一個喜歡的造型');
  }

  function renderCreate() {
    const box = $('create-card');
    const dots = [1, 2, 3].map(n => `<span class="${n === draft.step ? 'on' : n < draft.step ? 'done' : ''}">${n}</span>`).join('');
    let html = `<div class="steps">${dots}</div>`;
    if (draft.recoView) { renderReco(box); return; }
    if (draft.studio) { renderStudio(box); return; }
    if (draft.step === 1) {
      html += `<h2>① 建立你的造型</h2>
        <div class="create-preview"><img class="dfig" src="assets/body${draft.avatar}.webp" alt=""><p>${draft.look && draft.look.custom ? '我的搭配' : CHARS[draft.avatar]}</p></div>
        <div class="st-gender av-g"><span>我是</span><button data-g="m" class="${draft.look.g === 'm' ? 'on' : ''}">👨 男生</button><button data-g="f" class="${draft.look.g === 'f' ? 'on' : ''}">👩 女生</button></div>
        <div class="av-ways">
          <button class="av-way" id="c-cam">📷<b>拍照</b><small>自動做造型</small></button>
          <button class="av-way" id="c-up">🖼️<b>上傳照片</b><small>自動做造型</small></button>
          <button class="av-way" id="c-diy">🎨<b>自己搭配</b><small>一件件挑</small></button>
        </div>
        <input type="file" accept="image/*" capture="user" id="c-cam-in" hidden><input type="file" accept="image/*" id="c-up-in" hidden>
        <p class="av-or">或直接挑一款現成造型</p>
        <div class="av-filters">${AV_FILTERS.filter(f => !f.g || f.g === draft.look.g).map(f => `<button data-flt="${f.k}" class="${(draft.flt || []).includes(f.k) ? 'on' : ''}">${f.t}</button>`).join('')}</div>
        <div class="av-pick big">${avList().map(id => `<button class="${draft.avatar === id ? 'on' : ''}" data-av="${id}" aria-label="${CHARS[id]}"><img src="assets/av${id}.webp" alt=""></button>`).join('')}</div>
        <div class="row-btns"><button class="btn-primary btn-big" id="c-next">下一步 ▶</button></div>`;
    } else if (draft.step === 2) {
      html += `<h2>② 幫自己取個暱稱</h2>
        <div class="nick-wrap"><img class="avatar lg" src="assets/av${draft.avatar}.webp" alt="">
        <label class="nick-label" for="c-nick">牌友會這樣叫你（2～8 個字）</label>
        <input id="c-nick" class="nick-input" maxlength="8" autocomplete="off">
        <p class="field-err" id="c-err"></p>
        <div class="chips">${NICK_SUGGEST.map(n => `<button class="chip-btn" data-n="${n}">${n}</button>`).join('')}</div></div>
        <div class="row-btns"><button class="btn-pass" id="c-prev">◀ 上一步</button><button class="btn-primary" id="c-next">下一步 ▶</button></div>`;
    } else {
      html += `<h2>③ 這就是你！</h2>
        <div class="create-preview"><img class="dfig" src="assets/body${draft.avatar}.webp" alt=""><p class="nick-big" id="c-show"></p>
        <p class="gift"><i class="coin"></i> 每日基本遊戲銀幣 <b>${Acc.DAILY}</b> 已經準備好</p></div>
        <div class="row-btns"><button class="btn-pass" id="c-prev">◀ 修改</button><button class="btn-primary btn-big" id="c-done">就是我了！</button></div>`;
    }
    box.innerHTML = html;
    if (draft.look && draft.look.custom) { const im = box.querySelector('.dfig'); if (im) { im.classList.add('comp'); AV.compose(AV.layout(draft.look)).then(u => { im.src = u; }).catch(() => { }); } }
    box.querySelectorAll('[data-av]').forEach(b => b.addEventListener('click', () => { draft.avatar = b.dataset.av; draft.look = AV.lookOf(draft.avatar); tick(700, .04); renderCreate(); }));
    if (draft.step === 1) bindPhoto(box);
    box.querySelectorAll('[data-flt]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.flt, F = draft.flt = draft.flt || [];
      const i = F.indexOf(k);
      if (i >= 0) F.splice(i, 1);
      else { const opp = { hat: 'nohat', nohat: 'hat', glasses: 'shades', shades: 'glasses' }[k]; if (opp && F.includes(opp)) F.splice(F.indexOf(opp), 1); F.push(k); }
      tick(700, .04); renderCreate();
    }));
    box.querySelectorAll('.av-g [data-g]').forEach(b => b.addEventListener('click', () => {
      if (draft.look.g === b.dataset.g) return;
      draft.avatar = (b.dataset.g === 'f' ? '01f' : '01m'); draft.look = AV.lookOf(draft.avatar); tick(700, .04); renderCreate();
    }));
    const nick = box.querySelector('#c-nick');
    if (nick) {
      nick.value = draft.nickname;
      nick.addEventListener('input', () => { draft.nickname = nick.value; box.querySelector('#c-err').textContent = ''; });
      box.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { nick.value = draft.nickname = b.dataset.n; box.querySelector('#c-err').textContent = ''; }));
    }
    const show = box.querySelector('#c-show'); if (show) show.textContent = draft.nickname;
    const next = box.querySelector('#c-next');
    if (next) next.addEventListener('click', () => {
      if (draft.step === 2) { const e = checkNick(draft.nickname); if (e) { box.querySelector('#c-err').textContent = e; say(e, true); return; } draft.nickname = Acc.clean(draft.nickname); }
      draft.step++; renderCreate();
      if (draft.step === 2) say('幫自己取個暱稱'); else say(`${draft.nickname}，這就是你`);
    });
    const prev = box.querySelector('#c-prev'); if (prev) prev.addEventListener('click', () => { draft.step--; renderCreate(); });
    const done = box.querySelector('#c-done');
    if (done) done.addEventListener('click', () => {
      $('scr-create').classList.remove('show');
      if (draft.edit && profile) {   // 我的造型：更新造型與暱稱
        draft.edit = false;
        profile.avatar = draft.avatar; profile.look = draft.look; profile.nickname = draft.nickname; profile._lbDirty = true; nb().look = Date.now(); Acc.save(profile);
        settings.avatar = draft.avatar; store.set('settings', settings);
        NAMES[0] = profile.nickname; game.players[0].name = profile.nickname; $('me-name').textContent = profile.nickname;
        assignAvatars(); applySettings(); toast('造型更新好了！'); refreshMyFig().then(showPlaza); return;
      }
      profile = Acc.newProfile({ provider: draft.provider, nickname: draft.nickname, avatar: draft.avatar, phoneMasked: phoneDraft.masked });
      profile.look = draft.look; Acc.save(profile);
      enterGame(false);
    });
  }

  // ---------- v20 後台控制（停權、踢出、刪除、修改、公告、維護） ----------
  const SESSION_T = Date.now();
  let notice = null, noticeShown = '', watching = false;
  function blockScreen(title, msg, signout) {
    let el = $('ov-block');
    if (!el) { el = document.createElement('div'); el.id = 'ov-block'; el.className = 'ov-block'; document.body.appendChild(el); }
    el.innerHTML = `<div class="ob-card"><h2></h2><p></p><button class="btn-primary" id="ob-ok">${signout ? '回登入頁' : '我知道了'}</button></div>`;
    el.querySelector('h2').textContent = title; el.querySelector('p').textContent = msg;
    el.classList.add('show');
    el.querySelector('#ob-ok').onclick = async () => { if (signout) { await Acc.signOut(); Acc.session.set(false); location.reload(); } else el.classList.remove('show'); };
  }
  function onCtrl(c) {
    if (!c || !profile) return;
    if (c.deleted && (profile.createdAt || 0) < c.deleted) { Acc.dropLocal(); profile = null; blockScreen('帳號已刪除', '管理員已刪除這個帳號的遊戲資料，重新登入可以建立新帳號。', true); return; }
    if (c.ban) { blockScreen('🚫 帳號暫停使用', c.banReason || '這個帳號已被管理員暫停使用，如有疑問請洽客服。', true); return; }
    if (c.patch && Acc.applyPatch(profile, c.patch)) {
      NAMES[0] = profile.nickname; game.players[0].name = profile.nickname; game.players[0].coins = profile.coins;
      const n = $('me-name'); if (n) n.textContent = profile.nickname;
      const why = c.patch.reason ? `（${c.patch.reason}）` : '';
      toast(c.patch.coinAdj ? `${c.patch.coinAdj > 0 ? '🎁 收到銀幣 +' : '銀幣調整 '}${c.patch.coinAdj}${why}` : '管理員更新了你的資料');
      render && render();
    }
    if (c.reportReply && c.reportReply > (store.get('rpSeen') || 0)) {
      store.set('rpSeen', c.reportReply);
      toast('🙋 客服回覆了你的問題，到「客服回報」查看'); say('客服回覆你了');
    }
    if (c.kick && c.kick > SESSION_T) {
      toast('管理員已協助你離開牌桌，馬上帶你回銀家樂活小鎮');
      try { window.YJMP && window.YJMP.leaveGame(); } catch (e) { }
      setTimeout(() => location.reload(), 2500);
    }
  }
  function onConfig(n) {
    notice = n && n.on && n.text ? n : null;
    if (notice && noticeShown !== notice.text) { noticeShown = notice.text; toast('📢 ' + notice.text); }
    if (n && n.maint) blockScreen('🛠️ 系統維護中', n.maintMsg || '銀家正在維護，請稍後再回來玩。', false);
  }
  const eventText = e => `🎉 ${e.name || '限時活動'}${Acc.eventMul() > 1 ? `：每日銀幣、紅包、週任務獎勵 ×${Acc.eventMul()}` : ''}${e.to ? `（到 ${e.to.slice(5).replace('-', '/')}）` : ''}`;
  let evShown = '';
  function onGameCfg() {
    applyGameCfg();
    const e = Acc.activeEvent && Acc.activeEvent();
    if (e && profile && evShown !== (e.name || '') + e.to) { evShown = (e.name || '') + e.to; setTimeout(() => toast(eventText(e)), 1800); }
  }
  // ---------- v21 客服回報 ----------
  const RP_CATS = [['stuck', '🧊 畫面卡住'], ['net', '📶 斷線'], ['coin', '🪙 銀幣不對'], ['account', '👤 帳號問題'], ['idea', '💡 建議'], ['other', '❓ 其他']];
  function reportContext() {
    const scr = [...document.querySelectorAll('.screen.show')].map(e => e.id).join(',') || (game.wall.length ? 'table' : 'lobby');
    return { screen: scr, mp: !!(window.YJMP && YJMP.active && YJMP.active()), coins: profile ? profile.coins : 0, ver: 'v21',
      ua: navigator.userAgent.slice(0, 160), w: innerWidth + 'x' + innerHeight, hist: profile ? (profile.history || []).slice(0, 5).map(h => `${h.kind}:${h.delta}`).join(' ') : '' };
  }
  function openReport() {
    let el = $('ov-report');
    if (!el) { el = document.createElement('div'); el.id = 'ov-report'; el.className = 'ov-block'; document.body.appendChild(el); }
    const draft = { cat: '' };
    const form = () => {
      el.innerHTML = `<div class="ob-card rp-form"><h2>🙋 客服回報</h2><p class="label-sm">遇到什麼問題？點一個就好</p>
        <div class="rp-cats">${RP_CATS.map(([k, t]) => `<button data-c="${k}" class="${draft.cat === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <textarea id="rp-txt" maxlength="300" rows="3" placeholder="想多說一點可以寫在這裡（可以不寫）"></textarea>
        <p class="label-sm">會一起附上目前的畫面、銀幣和裝置資訊，方便客服查問題。</p>
        <div class="row-btns"><button class="btn-pass" id="rp-mine">📮 我的回報</button><button class="btn-pass" id="rp-x">取消</button><button class="btn-primary" id="rp-send">送出</button></div></div>`;
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { draft.cat = b.dataset.c; draft.txt = el.querySelector('#rp-txt').value; form(); el.querySelector('#rp-txt').value = draft.txt || ''; });
      el.querySelector('#rp-x').onclick = () => el.classList.remove('show');
      el.querySelector('#rp-mine').onclick = mine;
      el.querySelector('#rp-send').onclick = async () => {
        if (!draft.cat) { toast('請先點選問題類型'); return; }
        const day = Acc.today(), cnt = store.get('rpCount') || {};
        if (cnt.d === day && cnt.n >= 5) { toast('今天已經回報 5 次了，客服會盡快處理'); return; }
        try {
          await Acc.submitReport({ cat: draft.cat, text: el.querySelector('#rp-txt').value.trim().slice(0, 300), nickname: profile.nickname, playerId: profile.playerId, ctx: reportContext() });
          store.set('rpCount', { d: day, n: cnt.d === day ? cnt.n + 1 : 1 });
          el.classList.remove('show'); toast('已送出，客服回覆時會通知你'); say('收到了，客服會盡快幫你處理');
        } catch (e) { toast(e.message || '送出失敗，請稍後再試'); }
      };
    };
    const mine = async () => {
      el.innerHTML = `<div class="ob-card rp-form"><h2>📮 我的回報</h2><div id="rp-list"><p>讀取中…</p></div><div class="row-btns"><button class="btn-pass" id="rp-back">◀ 返回</button></div></div>`;
      el.querySelector('#rp-back').onclick = form;
      const L = await Acc.myReports().catch(() => []);
      const ST = { open: '等待處理', doing: '處理中', done: '已完成' };
      el.querySelector('#rp-list').innerHTML = L.length ? L.map(r => `<div class="rp-item"><b>${(RP_CATS.find(c => c[0] === r.cat) || ['', '其他'])[1]}</b><span class="rp-st ${r.status}">${ST[r.status] || r.status}</span>
        <small>${new Date(r.t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
        ${r.text ? `<p class="rp-q"></p>` : ''}${r.reply ? `<p class="rp-a">💬 客服：<span></span>${r.comp ? `<br>🎁 補償銀幣 +${r.comp}` : ''}</p>` : ''}</div>`).join('') : '<p>還沒有回報紀錄</p>';
      el.querySelectorAll('.rp-item').forEach((d, i) => { const q = d.querySelector('.rp-q'), a = d.querySelector('.rp-a span'); if (q) q.textContent = L[i].text; if (a) a.textContent = L[i].reply; });
    };
    if (!Acc.cloudBackend()) {
      el.innerHTML = `<div class="ob-card"><h2>🙋 客服回報</h2><p>線上回報需要用 Google 或 LINE 登入的正式版（peacesu.github.io/casual-mj）。</p><button class="btn-primary" id="rp-x">我知道了</button></div>`;
      el.classList.add('show'); el.querySelector('#rp-x').onclick = () => el.classList.remove('show'); return;
    }
    form(); el.classList.add('show');
  }
  // v22 自己的全身圖：有自訂搭配時用分段組合圖
  let myFig = null;
  const myBody = () => myFig || `assets/body${AVATARS[0]}.webp`;
  const myFigSrc = () => myFig || `assets/fig${settings.avatar}.webp`;
  async function refreshMyFig() {
    try { myFig = profile && profile.look && profile.look.custom ? await AV.compose(AV.layout(profile.look)) : null; } catch (e) { myFig = null; }
    const im = document.querySelector('.pz-fig img'); if (im) im.src = myFigSrc();
  }
  function enterGame(returning) {
    applyGameCfg(); refreshMyFig();
    if (!watching) { watching = true; Acc.watch(onCtrl, onConfig, onGameCfg); }
    NAMES[0] = profile.nickname; game.players[0].name = profile.nickname;
    if (profile.mode && MODES[profile.mode] && profile.mode !== settings.mode) { settings.mode = profile.mode; store.set('settings', settings); }
    AU.setRate && AU.setRate(M().npcRate);
    if (CHARS[profile.avatar]) { settings.avatar = profile.avatar; store.set('settings', settings); }
    assignAvatars();
    const got = Acc.grantDaily(profile);
    signIn(got);
    lvData(); if (got) addXP(20, false);
    game.players[0].coins = profile.coins;
    Acc.save(profile);
    $('me-name').textContent = profile.nickname;
    applySettings();
    const msg = returning ? `歡迎回來，${profile.nickname}！` : `${profile.nickname}，歡迎入座！`;
    setMsg(got ? `${msg}今日銀幣 +${got}` : msg);
    say(msg + (got ? `送你今天的${got}銀幣` : ''));
    if (got) toast(`今日基本銀幣 +${got}`);
    showPlaza();
  }

  // ================= 我的紀錄（分頁）＋排行榜 =================
  const REC_TABS = [['sum', '總覽'], ['play', '牌局'], ['coin', '銀幣'], ['task', '任務'], ['badge', '勳章'], ['lb', '🏆 排行']];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtT = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const fmtDur = sec => { sec = Math.round(sec || 0); const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} 小時 ${m} 分` : `${m} 分鐘`; };
  const pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '—';
  let recTab = 'sum', lbKind = 'mWins';
  function showRecords(tab) {
    if (profile) { const n = nb(); n.rec = n.rec || Date.now(); if (tab === 'lb') n.sawLb = n.sawLb || Date.now(); }
    if (!profile) return;
    if (tab) recTab = tab;
    const sh = $('result-sheet'); sh.classList.add('pz-panel');
    sh.innerHTML = `<div class="pz-phead"><h2>📒 我的紀錄</h2>${fontBtnHTML()}${xBtn()}</div>
      <div class="rec-tabs">${REC_TABS.map(([id, n]) => `<button data-rt="${id}" class="${recTab === id ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="rec-body" id="rec-body"></div>
      <p class="label-sm" style="color:#777;text-align:center">${storageNote()}</p>
      <div class="row-btns sh-foot"><button class="btn-primary" id="rec-close">好了</button></div>`;
    sh.querySelectorAll('[data-rt]').forEach(b => b.addEventListener('click', () => { recTab = b.dataset.rt; tick(600, .04); showRecords(); })); bindFontBtn(sh);
    sh.querySelector('#rec-close').addEventListener('click', () => $('ov-result').classList.remove('show'));
    renderRecTab($('rec-body'));
    $('ov-result').classList.add('show');
  }
  function renderRecTab(el) {
    const p = profile, s = p.stats;
    if (recTab === 'sum') {
      const m = p.monthly[Acc.today().slice(0, 7)] || { rounds: 0, wins: 0, net: 0, sec: 0 };
      el.innerHTML = `<div class="rec-head sm"><img class="avatar" src="assets/av${AVATARS[0]}.webp" alt=""><div><b class="rec-nick"></b>　<i class="coin"></i><b>${p.coins}</b><br>
          <small>加入 ${new Date(p.createdAt || Date.now()).toLocaleDateString('zh-TW')}｜登入 ${p.loginDays || 0} 天</small></div></div>
        <div class="stat-grid sm">
          <div><b>${s.rounds}</b>總局數</div><div><b>${pct(s.wins, s.rounds)}</b>勝率</div><div><b>${fmtDur(s.playSec)}</b>總遊戲時間</div>
          <div><b>${m.rounds}</b>本月局數</div><div><b>${pct(m.wins, m.rounds)}</b>本月勝率</div><div><b class="${m.net >= 0 ? 'plus' : 'minus'}">${m.net >= 0 ? '+' : ''}${m.net}</b>本月輸贏</div></div>
        <p class="label-sm" style="color:#555;text-align:center">勳章 ${Object.keys(p.badges).length}/${BADGES.length}｜完成任務 ${p.missionsLog.length} 次｜每日一題答對 ${p.quiz.right || 0} 題｜擂台全破 ${p.arena.clears || 0} 次</p>`;
      el.querySelector('.rec-nick').textContent = p.nickname;
    } else if (recTab === 'play') {
      const bm = s.byMode || {}, se = bm.senior || { rounds: 0, wins: 0 }, ge = bm.general || { rounds: 0, wins: 0 };
      const days = Object.keys(p.days).sort().slice(-7);
      const maxR = Math.max(1, ...days.map(d => p.days[d].rounds));
      el.innerHTML = `<div class="stat-grid sm">
          <div><b>${s.rounds}</b>總局數</div><div><b>${s.wins}</b>胡牌</div><div><b>${s.selfDraws}</b>自摸</div>
          <div><b>${s.deals}</b>放槍</div><div><b>${s.draws}</b>流局</div><div><b>${s.bestTai}</b>最高台數</div>
          <div><b>${pct(s.wins, s.rounds)}</b>勝率</div><div><b>${pct(s.deals, s.rounds)}</b>放槍率</div><div><b>${s.maxStreak || 0}</b>最多連勝</div></div>
        <details class="fold"><summary>高齡／一般模式分開看</summary><table class="coins-table rec-table"><tr><th>模式</th><th>局數</th><th>胡牌</th><th>勝率</th></tr>
          <tr><td>高齡模式</td><td>${se.rounds}</td><td>${se.wins}</td><td>${pct(se.wins, se.rounds)}</td></tr>
          <tr><td>一般模式</td><td>${ge.rounds}</td><td>${ge.wins}</td><td>${pct(ge.wins, ge.rounds)}</td></tr></table></details>
        <h3 class="wall-title">最近 7 天</h3>
        ${days.length ? `<div class="day-bars">${days.map(d => { const v = p.days[d]; return `<div class="db"><i style="height:${Math.round(v.rounds / maxR * 100)}%"></i><b>${v.rounds}局</b><small>${d.slice(5).replace('-', '/')}</small><small>${fmtDur(v.sec)}</small></div>`; }).join('')}</div>` : '<p class="label-sm">還沒有牌局紀錄</p>'}
        <p class="label-sm" style="color:#555">總遊戲時間 ${fmtDur(s.playSec)}｜累計輸贏（不含獎勵）<b class="${s.net >= 0 ? 'plus' : 'minus'}">${s.net >= 0 ? '+' : ''}${s.net}</b></p>`;
    } else if (recTab === 'coin') {
      const rows = p.history.slice(0, 60).map(h => `<tr><td>${fmtT(h.t)}</td><td>${KIND_TXT[h.kind] || ''}${h.tai ? `（${h.tai}台）` : ''}</td>
        <td class="${h.delta > 0 ? 'plus' : h.delta < 0 ? 'minus' : ''}" style="text-align:right">${h.delta > 0 ? '+' : ''}${h.delta}</td><td style="text-align:right"><i class="coin"></i>${h.coinsAfter}</td></tr>`).join('');
      const sum = {}; p.history.forEach(h => { if (h.delta) sum[h.kind] = (sum[h.kind] || 0) + h.delta; });
      el.innerHTML = `<div class="coin-sum">${Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="${v >= 0 ? 'plus' : 'minus'}">${KIND_TXT[k] || k} ${v > 0 ? '+' : ''}${v}</span>`).join('')}</div>
        <table class="coins-table rec-table"><tr><th>時間</th><th>項目</th><th>銀幣</th><th>餘額</th></tr>${rows || '<tr><td colspan="4">還沒有紀錄，打一局吧！</td></tr>'}</table>
        <p class="label-sm" style="color:#777">顯示最近 60 筆，最多保留 ${Acc.MAX_HISTORY} 筆。</p>`;
    } else if (recTab === 'task') {
      const rows = p.missionsLog.slice(0, 40).map(m => `<tr><td>${fmtT(m.t)}</td><td class="task-txt"></td><td style="text-align:right" class="plus">+${m.prize || 0}</td></tr>`).join('');
      el.innerHTML = `<div class="stat-grid"><div><b>${p.missionsLog.length}</b>完成次數</div><div><b>${p.quiz.right || 0}</b>每日一題答對</div><div><b>${(p.arena.stage || 0)}/4</b>擂台進度</div></div>
        <table class="coins-table rec-table"><tr><th>時間</th><th>完成項目</th><th>獎勵</th></tr>${rows || '<tr><td colspan="3">還沒有完成的任務，去大廳看看今日任務吧！</td></tr>'}</table>`;
      el.querySelectorAll('.task-txt').forEach((td, i) => { td.textContent = p.missionsLog[i].text; });
    } else if (recTab === 'badge') {
      const got = BADGES.filter(b => p.badges[b.id]).sort((a, b) => p.badges[b.id] - p.badges[a.id]);
      const lock = BADGES.filter(b => !p.badges[b.id]);
      el.innerHTML = `<h3 class="wall-title">🏅 我的勳章（${got.length}/${BADGES.length}）</h3>
        ${got.length ? `<div class="badge-wall sm">${got.map(b => medalHTML(b, true)).join('')}</div>` : '<p class="label-sm" style="text-align:center">還沒有勳章，打幾局就會拿到第一個！</p>'}
        ${lock.length ? `<details class="fold"><summary>還有 ${lock.length} 個未解鎖，看怎麼拿</summary><div class="badge-wall sm">${lock.map(b => medalHTML(b, false)).join('')}</div></details>` : ''}
        ${got.length ? `<details class="fold"><summary>取得時間</summary><table class="coins-table rec-table">${got.map(b => `<tr><td>${typeof p.badges[b.id] === 'number' ? fmtT(p.badges[b.id]) : ''}</td><td>${b.name}｜${b.desc}</td></tr>`).join('')}</table></details>` : ''}
        <p class="label-sm" style="color:#777">勳章之後會擺進你的銀家公寓，給來訪的牌友看。</p>`;
    } else if (recTab === 'lb') renderLeaderboard(el);
  }
  const LB_KINDS = [
    ['mWins', '本月胡牌', 10, r => r.ym === Acc.today().slice(0, 7) ? r.mWins : 0, v => `${v} 次`],
    ['mNet', '本月贏銀幣', 10, r => r.ym === Acc.today().slice(0, 7) ? r.mNet : -1e9, v => `${v > 0 ? '+' : ''}${v}`],
    ['yWins', '年度胡牌', 8, r => r.yr === Acc.today().slice(0, 4) ? r.yWins : 0, v => `${v} 次`],
    ['rate', '總勝率', 10, r => r.rounds >= 20 ? r.wins / r.rounds : -1, v => v < 0 ? '—' : Math.round(v * 100) + '%'],
    ['badges', '勳章數', 10, r => r.badges || 0, v => `${v} 枚`],
  ];
  async function renderLeaderboard(el) {
    el.innerHTML = `<div class="lb-kinds">${LB_KINDS.map(([id, n]) => `<button data-lk="${id}" class="${lbKind === id ? 'on' : ''}">${n}</button>`).join('')}</div><div id="lb-list"><p class="label-sm" style="text-align:center">讀取排行榜中…</p></div>`;
    el.querySelectorAll('[data-lk]').forEach(b => b.addEventListener('click', () => { lbKind = b.dataset.lk; renderLeaderboard(el); }));
    const { rows, online } = await Acc.leaderboard(profile);
    const K = LB_KINDS.find(k => k[0] === lbKind), [, name, top, score, show] = K;
    const ranked = rows.map(r => Object.assign({}, r, { sc: score(r) })).filter(r => r.sc > (lbKind === 'mNet' ? -1e9 : 0) || r.me).sort((a, b) => b.sc - a.sc);
    const myIdx = ranked.findIndex(r => r.me);
    const list = ranked.slice(0, top);
    const box = $('lb-list'); if (!box) return;
    const medal = i => i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1);
    box.innerHTML = `<p class="lb-note">${name}｜前 ${top} 名${lbKind === 'rate' ? '（打滿 20 局才列入）' : ''}${lbKind.startsWith('m') ? '｜每月 1 日重新計算' : lbKind === 'yWins' ? '｜每年 1 月 1 日重新計算' : ''}</p>
      <ol class="lb-list">${list.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="lb-rk">${medal(i)}</span><img class="avatar" src="assets/av${/^\d\d[mf]$/.test(r.avatar) ? r.avatar : '02m'}.webp" alt=""><span class="lb-nm" data-i="${i}"></span><b class="lb-sc">${r.me && r.sc < 0 && lbKind === 'rate' ? '未滿 20 局' : show(r.sc)}</b></li>`).join('')}</ol>
      ${myIdx >= top ? `<p class="lb-me">你目前第 ${myIdx + 1} 名（${show(ranked[myIdx].sc)}），再加油！</p>` : ''}
      <p class="label-sm" style="color:#777;text-align:center">${online ? '即時排行：所有用雲端登入的玩家一起排名' : '目前沒有連上雲端排行榜，只顯示你自己的成績；用 LINE 或 Google 登入後就能和大家比'}</p>`;
    box.querySelectorAll('.lb-nm').forEach(sp => { const r = list[+sp.dataset.i]; sp.textContent = (r.nickname || '銀家玩家') + (r.me ? '（我）' : ''); });
  }
  const pad2 = n => String(n).padStart(2, '0');

  async function bootAccount() {
    $('scr-login').querySelector('#btn-line').addEventListener('click', () => doLogin('line'));
    $('scr-login').querySelector('#btn-google').addEventListener('click', () => doLogin('google'));
    $('btn-phone').addEventListener('click', () => { showLoginPane('phone'); setTimeout(() => $('ph-input').focus(), 50); say('請輸入手機號碼'); });
    $('ph-send').addEventListener('click', sendCode);
    $('ph-input').addEventListener('input', () => phoneErr(''));
    $('ph-back').addEventListener('click', () => showLoginPane('main'));
    $('otp-ok').addEventListener('click', verifyCode);
    $('otp-resend').addEventListener('click', sendCode);
    $('otp-back').addEventListener('click', () => showLoginPane('phone'));
    if (Acc.firebaseOn()) {   // GitHub 版：以 Firebase 登入狀態為準（含手機整頁跳轉回來）
      await Promise.race([Acc.ready, sleep(10000)]);
      const au = Acc.authUser();
      if (au) { await afterRealLogin(/line/.test(au.provider) ? 'line' : 'google', au.name); return; }
      if (Acc.session.get() && Acc.status() !== 'on') {
        const lp = await Acc.find();
        if (lp && lp.provider === 'phone') { profile = lp; enterGame(true); return; }
      }
      showLogin(); return;
    }
    if (Acc.session.get()) {
      const found = await Promise.race([Acc.find(), sleep(6000).then(() => null)]);
      if (found) { profile = found; enterGame(true); return; }
    }
    showLogin();
  }


  // ---------- 加到桌面（PWA）----------
  let deferredInstall = null;
  const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
  const SITE_URL = 'https://peacesu.github.io/casual-mj/';
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  window.addEventListener('appinstalled', () => { deferredInstall = null; toast('📲 已加到桌面！'); say('已經加到桌面了，下次點圖示就能直接玩'); render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { });
  async function installApp() {
    if (deferredInstall) {
      try { deferredInstall.prompt(); const r = await deferredInstall.userChoice; if (r && r.outcome === 'accepted') say('好的，加到桌面囉'); } catch (e) { }
      deferredInstall = null; render(); return;
    }
    showInstallHelp();
  }
  function showInstallHelp() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/i.test(ua), android = /Android/i.test(ua);
    const inApp = /Line\/|FBAN|FBAV|Instagram/i.test(ua), offSite = !/github\.io$/.test(location.hostname);
    const steps = ios ? ['用 <b>Safari</b> 開啟這個網站', '點下方的「分享」按鈕 <span class="ic-share">⬆</span>', '往下找到「<b>加入主畫面</b>」', '按右上角「新增」，桌面就會出現「休閒電競」圖示']
      : android ? ['用 <b>Chrome</b> 開啟這個網站', '點右上角「⋮」選單', '選「<b>加到主畫面</b>」或「安裝應用程式」', '按「新增」，桌面就會出現「休閒電競」圖示']
      : ['用 <b>Chrome</b> 或 <b>Edge</b> 開啟這個網站', '點網址列右邊的「安裝」圖示 ⊕（或選單裡的「安裝休閒電競」）', '按「安裝」，桌面和開始選單就會有「休閒電競」'];
    const sh = $('result-sheet'); sh.classList.remove('pz-panel');
    sh.innerHTML = `<div class="pz-phead"><h2>📲 加到桌面</h2>${xBtn()}</div>
      <p class="label-sm" style="text-align:center">加到桌面後，點圖示就能直接進遊戲。</p>
      ${inApp || offSite ? `<div class="inst-warn">${inApp ? '你現在是在 LINE 等 App 裡面開的網頁，' : '這裡是預覽版，'}請先用${ios ? ' Safari' : ' Chrome'} 開啟正式網址：<br><b class="inst-url">${SITE_URL}</b><br><button class="btn-pass" id="inst-copy">複製網址</button></div>` : ''}
      <ol class="inst-steps">${steps.map(t => `<li>${t}</li>`).join('')}</ol>
      <div class="row-btns sh-foot"><button class="btn-primary" id="inst-ok">知道了</button></div>`;
    const cp = sh.querySelector('#inst-copy');
    if (cp) cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(SITE_URL); toast('網址已複製'); } catch (e) { toast('請長按網址複製'); } });
    sh.querySelector('#inst-ok').addEventListener('click', () => $('ov-result').classList.remove('show'));
    $('ov-result').classList.add('show');
    say(ios ? '請用Safari，點分享，再點加入主畫面' : '請點右上角選單，選加到主畫面');
  }

  // ---------- 遊戲模式 ----------
  function modeHTML() {
    return `<div class="mode-seg">${Object.entries(MODES).map(([id, m]) => `<button data-mode="${id}" class="${settings.mode === id ? 'on' : ''}">
      <b>${m.name}</b><small>${m.age}｜${m.desc}</small></button>`).join('')}</div>`;
  }
  function setMode(id) {
    if (MPON) { toast('這桌的模式由桌長決定'); return; }
    if (!MODES[id] || settings.mode === id) return;
    settings.mode = id;
    // 切換時套用建議設定（之後仍可在設定頁個別調整）
    if (id === 'general') Object.assign(settings, { font: 'normal', difficulty: 'normal', sayTiles: false, declare: false });
    else Object.assign(settings, { font: 'big', difficulty: 'easy', sayTiles: true, speed: 'slow', declare: true });
    store.set('settings', settings);
    if (profile) { profile.mode = id; Acc.save(profile); }
    AU.setRate && AU.setRate(M().npcRate);
    applySettings();
    toast(M().name); say(id === 'general' ? '一般模式，節奏比較快喔' : '高齡模式，我們慢慢打', true);
  }
  function bindMode(root, after) {
    root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { if (running) return; setMode(b.dataset.mode); after && after(); }));
  }

  // ---------- 籌碼檔次 ----------
  function curStake() { return profile ? profile.stake : 10; }
  function stakeHTML() {
    const coins = profile ? profile.coins : game.players[0].coins;
    return `<div class="stake-label">選擇這局的籌碼</div><div class="stake-seg">${[10, 20, 30].map(v => {
      const c = STAKES[v], ok = coins >= c.cap;
      return `<button data-stake="${v}" class="${curStake() === v ? 'on' : ''}" ${ok ? '' : 'disabled'}><b>${v}</b><small>${ok ? `每台${c.perTai}・最多輸${c.cap}` : `需${c.cap}銀幣`}</small></button>`;
    }).join('')}</div>`;
  }
  function bindStake(wrap) {
    wrap.querySelectorAll('[data-stake]').forEach(b => b.addEventListener('click', () => {
      if (!profile) return;
      profile.stake = Number(b.dataset.stake); Acc.save(profile); tick(640, .05);
      say(`${profile.stake}銀幣桌`, true);
      wrap.innerHTML = stakeHTML(); bindStake(wrap);
    }));
  }
  function applyStake() {
    game.opts.assistOn = !!settings.aiAssist;
    if (!profile) { game.stake = STAKES[10]; return; }
    // 銀幣不夠付上限時自動降一級
    let v = profile.stake;
    while (v !== 10 && profile.coins < STAKES[v].cap) v = v === 30 ? 20 : 10;
    if (v !== profile.stake) { profile.stake = v; Acc.save(profile); toast(`銀幣不夠，改坐 ${v} 銀幣桌`); }
    game.stake = STAKES[v];
  }

  // ---------- 離開牌桌 ----------
  function showExit() {
    AU.bgm.stop();
    const sc = $('scr-exit');
    const card = sc.querySelector('.login-card');
    card.innerHTML = `<img class="login-logo" src="assets/logo-full.webp" alt="銀家 EnJoy" style="width:min(72%,280px)">
      <img class="exit-body${myFig ? ' comp' : ''}" src="${myBody()}" alt="">
      <h2 id="exit-title"></h2>
      <p>今天打了 <b>${Acc.roundsToday(profile)}</b> 局，目前銀幣 <i class="coin"></i><b>${profile ? profile.coins : 0}</b></p>
      <div class="row-btns"><button class="btn-pass" id="ex-logout">登出</button><button class="btn-pass" id="ex-town">回樂活小鎮</button><button class="btn-primary" id="ex-back">回麻將茶館</button></div>`;
    card.querySelector('#exit-title').textContent = `${profile ? profile.nickname : ''}，今天辛苦了！`;
    card.querySelector('#ex-back').addEventListener('click', () => { sc.classList.remove('show'); if (settings.bgm) AU.bgm.start(); render(); showMjHome(); });
    card.querySelector('#ex-town').addEventListener('click', () => { sc.classList.remove('show'); render(); showPlaza(); });
    card.querySelector('#ex-logout').addEventListener('click', () => { Acc.session.set(false); Acc.signOut(); profile = null; showLogin(); });
    sc.classList.add('show');
    say('今天辛苦了，期待下次再一起玩');
  }

  // ---------- 手機號碼登入（原型：模擬簡訊驗證碼並自動填入） ----------
  const phoneDraft = { phone: '', masked: '', code: '', expires: 0, resendAt: 0, timer: null };
  function showLoginPane(name) {
    const s = $('scr-login');
    s.querySelectorAll('.login-pane').forEach(p => p.classList.toggle('show', p.dataset.pane === name));
    if (name === 'main') { clearInterval(phoneDraft.timer); phoneDraft.masked = ''; }
  }
  function phoneErr(t) { $('ph-err').textContent = t; if (t) say(t, true); }
  function sendCode() {
    const v = $('ph-input').value.replace(/\D/g, '');
    if (!/^09\d{8}$/.test(v)) return phoneErr('請輸入 09 開頭的 10 碼手機號碼');
    phoneErr('');
    phoneDraft.phone = v;
    phoneDraft.masked = `${v.slice(0, 4)}-***-${v.slice(7)}`;
    phoneDraft.code = String(Math.floor(100000 + Math.random() * 900000));
    phoneDraft.expires = Date.now() + 5 * 60 * 1000;
    phoneDraft.resendAt = Date.now() + 60 * 1000;
    $('otp-to').textContent = phoneDraft.masked;
    $('otp-input').value = ''; $('otp-err').textContent = ''; $('otp-auto').textContent = '';
    showLoginPane('otp');
    say('驗證碼已經傳到你的手機');
    clearInterval(phoneDraft.timer);
    const upd = () => {
      const left = Math.max(0, phoneDraft.expires - Date.now()), r = Math.max(0, phoneDraft.resendAt - Date.now());
      $('otp-left').textContent = left ? `驗證碼 ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')} 內有效` : '驗證碼已過期，請重新傳送';
      const rb = $('otp-resend'); rb.disabled = r > 0; rb.textContent = r > 0 ? `重新傳送（${Math.ceil(r / 1000)} 秒）` : '重新傳送驗證碼';
    };
    upd(); phoneDraft.timer = setInterval(upd, 1000);
    // 模擬手機收到簡訊後自動填入
    setTimeout(() => {
      if (!$('scr-login').querySelector('[data-pane="otp"]').classList.contains('show')) return;
      $('otp-input').value = phoneDraft.code;
      $('otp-auto').textContent = `📩 已自動填入簡訊驗證碼（示範碼 ${phoneDraft.code}）`;
      say('驗證碼已自動填好，請按確認登入');
    }, 1800);
  }
  function verifyCode() {
    const v = $('otp-input').value.replace(/\D/g, '');
    if (Date.now() > phoneDraft.expires) { $('otp-err').textContent = '驗證碼已過期，請重新傳送'; return; }
    if (v !== phoneDraft.code) { $('otp-err').textContent = '驗證碼不對，請再確認一次'; say('驗證碼不對，請再確認一次', true); return; }
    clearInterval(phoneDraft.timer);
    showLoginPane('main');
    phoneDraft.masked = `${phoneDraft.phone.slice(0, 4)}-***-${phoneDraft.phone.slice(7)}`;
    doLogin('phone');
  }


  // ---------- 勳章 ----------
  const BADGES = [
    { id: 'firstWin', ch: '胡', name: '初次胡牌', desc: '第一次胡牌' },
    { id: 'firstSelf', ch: '摸', name: '自摸好手', desc: '第一次自摸' },
    { id: 'streak2', ch: '連', name: '連胡兩局', desc: '連續兩局都胡牌' },
    { id: 'bigHand', ch: '大', name: '大牌高手', desc: '胡 5 台以上' },
    { id: 'pattern', ch: '型', name: '牌型達人', desc: '胡碰碰胡或一色牌' },
    { id: 'rounds30', ch: '勤', name: '勤勞牌友', desc: '累計打滿 30 局' },
    { id: 'days7', ch: '七', name: '七日牌友', desc: '累計 7 天上桌' },
    { id: 'student', ch: '學', name: '好學生', desc: '學堂三課都過關' },
    { id: 'perfect', ch: '霸', name: '滿分學霸', desc: '學堂任一課全對' },
    { id: 'lucky', ch: '福', name: '福氣滿滿', desc: '拿到 5 個福氣紅包' },
    { id: 'weekly', ch: '週', name: '週任務達人', desc: '一週內完成全部本週任務' },
    { id: 'arena', ch: '擂', name: '擂台王', desc: '節慶擂台四關全破' },
    { id: 'quiz7', ch: '題', name: '天天動腦', desc: '每日一題累計答對 7 題' },
    { id: 'newbie1', ch: '茶', name: '初入茶館', desc: '完成新手教學麻將' },
    { id: 'newbie7', ch: '鄰', name: '銀家新鄰居', desc: '完成新手七日任務' },
    { id: 'xmas', ch: '聖', name: '聖誕快樂', desc: '完成聖誕節慶任務' },
    { id: 'xqdan1', ch: '初', name: '象棋初段', desc: '切磋賽勝過 5 位歷代名家' },
    { id: 'xqdan2', ch: '貳', name: '象棋二段', desc: '切磋賽勝過 10 位歷代名家' },
    { id: 'xqdan3', ch: '參', name: '象棋三段', desc: '切磋賽勝過全部 15 位歷代名家' },
    { id: 'xqstep', ch: '步', name: '一步一腳印', desc: '象棋 30 關一關一關打完、沒有跳關' },
  ];
  const BADGE_BY_ID = Object.fromEntries(BADGES.map(b => [b.id, b]));
  function medalHTML(b, got) {
    return `<div class="medal ${got ? 'got' : ''}"><span class="disc">${got ? b.ch : '？'}</span><b>${b.name}</b><small>${b.desc}</small></div>`;
  }
  function badgeGainHTML(list) {
    return `<div class="badge-gain"><div class="bg-title">🏅 獲得新勳章！每個 +${Acc.BADGE_REWARD} 銀幣</div><div class="badge-wall">${list.map(b => medalHTML(b, true)).join('')}</div></div>`;
  }
  function tryAward(id, out) { if (profile && Acc.award(profile, id)) { out.push(BADGE_BY_ID[id]); addXP(20, false); } }
  function roundBadges(r, myTai) {
    const out = [];
    if (!profile) return out;
    const iWon = r.type === 'win' && r.seat === 0;
    profile.winStreak = iWon ? profile.winStreak + 1 : 0;
    if (iWon) {
      tryAward('firstWin', out);
      if (r.selfDraw) tryAward('firstSelf', out);
      if (profile.winStreak >= 2) tryAward('streak2', out);
      if (myTai >= 5) tryAward('bigHand', out);
      if (r.items.some(x => /碰碰胡|混一色|清一色|字一色/.test(x.label))) tryAward('pattern', out);
    }
    if (profile.stats.rounds >= 30) tryAward('rounds30', out);
    if (profile.loginDays >= 7) tryAward('days7', out);
    if (out.length) { P0sync(); say(`恭喜，拿到新勳章：${out.map(b => b.name).join('、')}`); }
    return out;
  }

  // ---------- 開局舞台：四位牌友全身亮相＋打招呼 ----------
  let stageCount = 0;
  function showStage() {
    return new Promise(resolve => {
      const el = $('stage');
      const order = [0, 1, 2, 3].map(i => (game.dealer + i) % 4);
      const lineOf = s => s === 0 ? (profile && profile.openLine) || DEFAULT_OPEN : (MPON && ui.mpLines && ui.mpLines[s]) ? ui.mpLines[s] : AU.pick(AU.NPC[SEAT_NPC[s]].greet || ['大家好！']);
      el.innerHTML = `<div class="stage-card"><h2>${MPON ? '牌友到齊了，開局囉！' : ui.match ? (ui.match.arena != null ? `🏮 節慶擂台第 ${ui.match.arena + 1} 關・${ARENA[ui.match.arena].name}｜第 ${ui.match.n + 1}/4 局` : `一圈 4 局｜第 ${ui.match.n + 1} 局`) : '今天的牌友到齊了！'}</h2><div class="stage-row">${[0, 1, 2, 3].map(s => `
        <div class="stage-p" id="sp${s}"><div class="stage-bub" id="sb${s}"></div><img src="${s === 0 ? myBody() : `assets/body${AVATARS[s]}.webp`}" alt="">
        <div class="stage-name">${seatBadges(s)}<span id="sn${s}"></span></div><span class="spk-badge" aria-hidden="true">🔊</span></div>`).join('')}</div>
        <p class="skip-tip">點說話的人可以略過這一句</p><button class="btn-primary" id="stage-go">開始打牌 ▶</button></div>`;
      [0, 1, 2, 3].forEach(s => { el.querySelector('#sn' + s).textContent = NAMES[s]; });
      el.classList.add('show');
      let done = false;
      const end = () => { if (done) return; done = true; if ('speechSynthesis' in window) try { speechSynthesis.cancel(); } catch (e) { } el.classList.remove('show'); resolve(); };
      el.querySelector('#stage-go').addEventListener('click', end);
      AU.bgm.duck(12);
      (async () => {
        for (const s of order) {
          if (done) return;
          const line = lineOf(s);
          el.querySelectorAll('.stage-p').forEach(p => p.classList.remove('speaking'));
          el.querySelector('#sp' + s).classList.add('speaking');
          const bub = el.querySelector('#sb' + s); bub.textContent = line; bub.classList.add('show');
          AU.speakAs(s === 0 ? 'me' : SEAT_NPC[s], line, settings.voice && (s === 0 || settings.npcVoice || (MPON && (ui.mpHuman || {})[s])));
          await AU.waitSpeech();
        }
        if (!done) { el.querySelectorAll('.stage-p').forEach(p => p.classList.remove('speaking')); await sleep(500); end(); }
      })();
    });
  }

  // ---------- 福氣紅包：胡 4 台以上，全桌一起沾福氣 ----------
  const PACK_BIG = [30, 40, 50, 66, 88], PACK_SMALL = [10, 16, 20, 28, 36];
  function maybeRedpack(r) {
    if (!profile || r.type !== 'win') return Promise.resolve();
    const tai = r.tai + (r.seat === r.dealerSeat ? r.dealerTai : 0);
    if (tai < 4 || !Acc.canRedpack(profile)) return Promise.resolve();
    return new Promise(resolve => {
      const el = $('redpack');
      const mine = r.seat === 0;
      const list = mine ? PACK_BIG : PACK_SMALL;
      const amt = list[Math.floor(Math.random() * list.length)];
      const wname = game.players[r.seat].name;
      el.innerHTML = `<div class="rp-card"><div class="rp-env" id="rp-env"><span class="rp-fu">福</span></div>
        <h2>福氣紅包！</h2><p id="rp-msg"></p>
        <button class="btn-primary btn-big" id="rp-open">打開紅包</button></div>`;
      el.querySelector('#rp-msg').textContent = mine ? `你胡了 ${tai} 台大牌，全桌一起沾福氣！你拿大紅包。` : `${wname}胡了 ${tai} 台大牌，全桌一起沾福氣！`;
      el.classList.add('show');
      say('福氣紅包，全桌都有喔');
      el.querySelector('#rp-open').addEventListener('click', () => {
        Acc.grantRedpack(profile, amt);
        ui.lastRedpack = amt;
        if (profile.redpacks >= 5) { const o = []; tryAward('lucky', o); ui.pendingBadges = (ui.pendingBadges || []).concat(o); }
        P0sync(); Acc.save(profile);
        tick(780, .1); setTimeout(() => tick(1040, .16), 120);
        const env = el.querySelector('#rp-env'); env.classList.add('open');
        env.innerHTML = `<span class="rp-amt"><i class="coin"></i>+${amt}</span>`;
        el.querySelector('#rp-msg').textContent = `恭喜發財！收到 ${amt} 銀幣`;
        const btn = el.querySelector('#rp-open'); btn.textContent = '收下';
        if (settings.npcVoice) npcTalk(mine ? 1 + Math.floor(Math.random() * 3) : (r.seat === 0 ? 1 : r.seat), 'redpack');
        btn.onclick = () => { el.classList.remove('show'); resolve(); };
      }, { once: true });
    });
  }

  // ---------- 麻將學堂 ----------
  const AC = window.MJAcademy;
  const LESSONS = [
    { id: 'tiles', name: '看圖認牌', icon: '一', host: 'dong', desc: '大東哥帶你認識萬、筒、條、字牌和花牌', n: 5, pass: 3, gen: () => AC.tileQuestion() },
    { id: 'tenpai', name: '聽牌小測驗', icon: '聽', host: 'ru', desc: '小如姐教你找出哪一張牌來了就能胡', n: 5, pass: 3, gen: () => AC.tenpaiQuestion() },
    { id: 'score', name: '算台練習', icon: '台', host: 'dong', desc: '大東哥陪你看胡牌牌型，算算幾台', n: 3, pass: 2, gen: () => AC.scoreQuestion() },
  ];
  const quiz = { lesson: null, i: 0, correct: 0, q: null, answered: false };
  const HOST_TXT = {
    dong: { ok: ['答對了！你好棒！', '漂亮！完全正確！', '讚喔，就是這張！'], no: ['沒關係，我們一起看一下～', '差一點點，再看一次就記住了！'] },
    ru: { ok: ['答對了，很好。', '沒錯，就是這樣。', '很棒，你抓到訣竅了。'], no: ['不要緊，我們再看一次。', '沒關係，慢慢來，看看為什麼。'] },
  };
  const hostSay = (id, text, interrupt = true) => AU.speakAs(id, text, settings.voice, interrupt);
  const hostImg = (id, cls = 'avatar') => `<img class="${cls}" src="assets/av${id}.webp" alt="${AU.NPC[id].name}">`;
  function hostBubble(id, text) {
    return `<div class="host-row">${hostImg(id)}<div class="host-bub"><b>${AU.NPC[id].name}</b><span>${text}</span></div></div>`;
  }
  const acadBack = () => document.querySelector('#scr-mjhome.show') ? '麻將茶館' : '牌桌';
  const acadHead = (title, backId, backTxt) => `<div class="acad-head"><img class="home-logo acad-logo" src="assets/icon-192.png" alt="回樂活小鎮" title="回樂活小鎮" role="button" tabindex="0"><button class="btn-pass acad-back" id="${backId}">← ${backTxt}</button>${title}</div>`;
  function openAcademy() {
    if (running) return;
    const sc = $('scr-academy');
    const card = sc.querySelector('.acad-card');
    const today = profile && profile.academy.date === Acc.today() ? profile.academy.rewarded : {};
    card.innerHTML = `${acadHead('<h2>📖 麻將學堂</h2>', 'ac-close', acadBack())}
      <div class="host-duo">
        <div class="hd-p"><div class="hd-bub">嗨！我是大東，認牌、算台交給我！</div><img src="assets/bodydong.webp" alt="大東哥"><b>大東哥</b></div>
        <div class="hd-p"><div class="hd-bub">我是小如，聽牌的訣竅我來教你。</div><img src="assets/bodyru.webp" alt="小如姐"><b>小如姐</b></div>
      </div>
      ${profile ? `<button class="lesson daily-q" id="ac-daily"><span class="ls-ic">題</span><span class="ls-txt"><b>📝 每日一題｜${QUIZ_LV[quizLevel()].name}</b><small>每天一題，答對 +${QUIZ_LV[quizLevel()].prize} 銀幣；連續答對會升級</small></span><span class="ls-st">${quizDoneToday() ? (profile.quiz.ok ? '✅ 今天答對了' : '明天再來') : '今天還沒答'}</span></button>` : ''}
      <p class="label-sm" style="color:#7a6550">每課每天第一次過關送 ${Acc.ACADEMY_REWARD} 銀幣，答錯也會告訴你為什麼。</p>
      <div class="lesson-list">${LESSONS.map(l => `<button class="lesson" data-l="${l.id}">
        <img class="avatar ls-host" src="assets/av${l.host}.webp" alt=""><span class="ls-txt"><b>${l.name}</b><small>${l.desc}（${l.n} 題，答對 ${l.pass} 題過關）</small></span>
        <span class="ls-st">${today[l.id] ? '✅ 今天已過關' : profile && profile.academy.passed[l.id] ? '已學過' : ''}</span></button>`).join('')}</div>`;
    card.querySelector('#ac-close').addEventListener('click', closeAcademy);
    const dq = card.querySelector('#ac-daily'); if (dq) dq.addEventListener('click', openDaily);
    card.querySelectorAll('[data-l]').forEach(b => b.addEventListener('click', () => startLesson(b.dataset.l)));
    sc.classList.add('show');
    hostSay('dong', '歡迎來到麻將學堂！我是大東。');
    hostSay('ru', '我是小如，選一課，我們開始吧。', false);
  }
  function closeAcademy() { $('scr-academy').classList.remove('show'); render(); }
  function startLesson(id) {
    Object.assign(quiz, { lesson: LESSONS.find(l => l.id === id), i: 0, correct: 0 });
    nextQuestion();
  }
  async function nextQuestion() {
    const card = $('scr-academy').querySelector('.acad-card');
    card.innerHTML = `<p style="text-align:center;padding:40px 0">出題中…</p>`;
    quiz.q = await quiz.lesson.gen(); quiz.answered = false;
    renderQuestion();
  }
  function handRow(tiles, size, hi) {
    let marked = false;
    return `<div class="q-hand">${tiles.map(k => { const t = tileEl(k, size); if (hi != null && k === hi && !marked) { t.classList.add('latest'); marked = true; } return t.outerHTML; }).join('')}</div>`;
  }
  function renderQuestion() {
    const L = quiz.lesson, q = quiz.q;
    const card = $('scr-academy').querySelector('.acad-card');
    let body = '';
    if (q.kind === 'tile') body = `<p class="q-prompt">這是什麼牌？</p><div class="q-big">${tileEl(q.k, 'xl').outerHTML}</div>`;
    else if (q.kind === 'tenpai') body = `<p class="q-prompt">下面哪一張牌來了，就能胡牌？</p>
      <p class="q-lbl">已經亮出的牌</p><div class="q-melds">${q.melds.map(m => meldEl(m, 'xs').outerHTML).join('')}</div>
      <p class="q-lbl">手上的牌</p>${handRow(q.hand, 'md')}`;
    else body = `<p class="q-prompt">這手牌${q.selfDraw ? '自摸' : '胡了別人打的牌'}，算幾台？</p>
      ${q.melds.length ? `<p class="q-lbl">亮出的牌</p><div class="q-melds">${q.melds.map(m => meldEl(m, 'xs').outerHTML).join('')}</div>` : ''}
      <p class="q-lbl">手牌（金框是胡的那張）</p>${handRow(q.hand, 'sm', q.winTile)}
      <p class="label-sm" style="color:#7a6550">只算牌型，不算莊家、花牌和風牌</p>`;
    card.innerHTML = `${acadHead(`<h3>${L.name}　第 ${quiz.i + 1}/${L.n} 題</h3>`, 'ac-back', L.daily ? acadBack() : '學堂目錄')}
      <div class="q-dots">${Array.from({ length: L.n }, (_, i) => `<span class="${i < quiz.i ? 'done' : i === quiz.i ? 'on' : ''}"></span>`).join('')}</div>
      ${hostBubble(L.host, q.kind === 'tile' ? '看清楚牌上的字和顏色，這是什麼牌呢？' : q.kind === 'tenpai' ? '手牌差一張就完成了，哪一張來了可以胡？' : '看看有哪些牌型，加起來是幾台？')}
      ${body}<div class="q-opts">${q.options.map((o, i) => `<button data-i="${i}">${o.k != null ? tileEl(o.k, 'xs').outerHTML : ''}<span>${o.label}</span></button>`).join('')}</div>
      <div class="q-fb" id="q-fb"></div>`;
    card.querySelector('#ac-back').addEventListener('click', L.daily ? closeAcademy : openAcademy);
    card.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.i))));
    hostSay(L.host, q.kind === 'tile' ? '這是什麼牌呢？' : q.kind === 'tenpai' ? '哪一張牌來了就能胡？' : '這手牌算幾台？');
  }
  function answer(i) {
    if (quiz.answered) return;
    quiz.answered = true;
    const q = quiz.q, opt = q.options[i], ok = opt.label === q.answer;
    if (ok) quiz.correct++;
    const card = $('scr-academy').querySelector('.acad-card');
    card.querySelectorAll('[data-i]').forEach(b => {
      const o = q.options[Number(b.dataset.i)];
      if (o.label === q.answer) b.classList.add('right'); else if (b.dataset.i == i) b.classList.add('wrong');
      b.disabled = true;
    });
    const last = quiz.i + 1 >= quiz.lesson.n;
    const fb = card.querySelector('#q-fb');
    fb.className = 'q-fb show ' + (ok ? 'ok' : 'no');
    const host = quiz.lesson.host, line = AU.pick(HOST_TXT[host][ok ? 'ok' : 'no']);
    fb.innerHTML = `${hostBubble(host, line)}<b>${ok ? '⭕ 答對了！' : `❌ 正確答案是「${q.answer}」`}</b><p>${q.tip}</p><button class="btn-primary" id="q-next">${last ? '看成績' : '下一題 ▶'}</button>`;
    tick(ok ? 880 : 300, ok ? .12 : .2);
    hostSay(host, line + (ok ? '' : `正確答案是${q.answer}。`) + q.tip.replace(/（.*?）/g, ''));
    fb.querySelector('#q-next').addEventListener('click', () => { quiz.i++; if (last) finishLesson(); else nextQuestion(); });
    fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function finishLesson() {
    const L = quiz.lesson, c = quiz.correct;
    if (L.daily) return finishDaily();
    let reward = 0; const nb = [];
    if (profile) {
      reward = Acc.academyDone(profile, L.id, c, L.n, L.pass);
      if (reward) Acc.logMission(profile, `麻將學堂「${L.name}」過關`, reward);
      if (LESSONS.every(l => profile.academy.passed[l.id])) tryAward('student', nb);
      if (c === L.n) tryAward('perfect', nb);
      if (c >= L.pass) addXP(10, true);
      if (c >= L.pass) signActivity();
      if (c >= L.pass && !NB().l2) { NB().l2 = Date.now(); Acc.grant(profile, 100, 'newbie'); setTimeout(() => { toast('🎓 第二課完成！新手獎勵 +100 銀幣'); AU.speakAs('dong', '第二課完成！回小鎮，我帶你認識一下環境。', settings.voice, false); }, 1200); }
      P0sync(); Acc.save(profile);
    }
    const pass = c >= L.pass;
    const card = $('scr-academy').querySelector('.acad-card');
    card.innerHTML = `<h2>${pass ? '🎉 過關了！' : '💪 再練一次就會了'}</h2>
      <div class="host-duo bye">
        <div class="hd-p"><img src="assets/bodydong.webp" alt="大東哥"><b>大東哥</b></div>
        <div class="bye-bub">我們遊戲見！</div>
        <div class="hd-p"><img src="assets/bodyru.webp" alt="小如姐"><b>小如姐</b></div>
      </div>
      <p class="score-big">${c} / ${L.n}</p>
      ${reward ? `<p class="gift">學堂獎勵 <i class="coin"></i>+${reward} 銀幣</p>` : pass ? '<p class="label-sm">今天這課已經領過獎勵囉</p>' : `<p class="label-sm">答對 ${L.pass} 題就過關</p>`}
      ${nb.length ? badgeGainHTML(nb) : ''}
      <div class="row-btns"><button class="btn-pass" id="ac-menu">學堂目錄</button><button class="btn-pass" id="ac-again">再練一次</button><button class="btn-primary" id="ac-play">回${acadBack()}</button></div>`;
    card.querySelector('#ac-menu').addEventListener('click', openAcademy);
    card.querySelector('#ac-again').addEventListener('click', () => startLesson(L.id));
    card.querySelector('#ac-play').addEventListener('click', closeAcademy);
    hostSay(L.host, pass ? `過關了！答對${c}題，太棒了！` : `答對${c}題，再練一次就會了。`);
    // 兩位一起說「我們遊戲見！」
    hostSay('dong', '我們遊戲見！', false);
    hostSay('ru', '我們遊戲見！', false);
  }

  // ================= v12：每日一題、牌型任務、節慶擂台、宣告聽牌、略過語音 =================
  // ---------- 每日一題（分三級，連續答對 3 天升一級）----------
  const QUIZ_LV = {
    1: { name: '入門・認牌', host: 'dong', prize: 10, gen: () => AC.tileQuestion() },
    2: { name: '進階・聽牌', host: 'ru', prize: 15, gen: () => AC.tenpaiQuestion() },
    3: { name: '高手・算台', host: 'dong', prize: 20, gen: () => AC.scoreQuestion() },
  };
  const quizLevel = () => Math.min(3, 1 + Math.floor((profile ? profile.quiz.streak : 0) / 3));
  const quizDoneToday = () => !!profile && profile.quiz.date === Acc.today();
  function openDaily() {
    if (running || !profile) return;
    if (quizDoneToday()) { toast('今天的題目答過囉，明天再來'); say('今天的題目答過了，明天再來喔'); return; }
    const lv = quizLevel(), Q = QUIZ_LV[lv];
    Object.assign(quiz, { lesson: { id: 'daily', name: `📝 每日一題｜${Q.name}`, host: Q.host, n: 1, pass: 1, gen: Q.gen, daily: lv }, i: 0, correct: 0 });
    $('scr-academy').classList.add('show');
    nextQuestion();
  }
  function finishDaily() {
    signActivity();
    const lv = quiz.lesson.daily, Q = QUIZ_LV[lv], ok = quiz.correct > 0;
    const nb = [];
    const got = Acc.quizDone(profile, ok, Q.prize, lv);
    addXP(ok ? 10 : 5, false);
    if (ok) Acc.logMission(profile, `每日一題（${Q.name}）答對`, got);
    if (ok && profile.quiz.right >= 7) tryAward('quiz7', nb);
    const up = ok && profile.quiz.streak % 3 === 0 && lv < 3;
    P0sync(); Acc.save(profile);
    const card = $('scr-academy').querySelector('.acad-card');
    card.innerHTML = `<h2>${ok ? '🎉 今天答對了！' : '💪 明天再挑戰'}</h2>
      ${hostBubble(Q.host, ok ? (up ? `太厲害了，明天升級到「${QUIZ_LV[lv + 1].name}」！` : '答對了，明天同一時間再來動動腦！') : '沒關係，明天再來一題，慢慢就會了。')}
      ${got ? `<p class="gift">每日一題 <i class="coin"></i>+${got} 銀幣</p>` : ''}
      <p class="label-sm" style="text-align:center;color:#7a6550">目前等級：${QUIZ_LV[quizLevel()].name}｜連續答對 ${profile.quiz.streak} 題</p>
      ${nb.length ? badgeGainHTML(nb) : ''}
      <div class="row-btns"><button class="btn-pass" id="dq-acad">去學堂練習</button><button class="btn-primary" id="dq-play">回${acadBack()}</button></div>`;
    card.querySelector('#dq-acad').addEventListener('click', openAcademy);
    card.querySelector('#dq-play').addEventListener('click', closeAcademy);
    hostSay(Q.host, ok ? (up ? '太厲害了，明天升級囉！' : '答對了，明天再來動動腦！') : '沒關係，明天再來一題。');
  }

  // ---------- 牌型任務（每天一個，可換一次）----------
  const has = (r, re) => r.items && r.items.some(x => re.test(x.label));
  const MISSIONS = [
    { text: '今天打完 3 局', need: 3, hit: () => true },
    { text: '胡牌 1 次', need: 1, hit: (r, c) => c.iWon },
    { text: '自摸 1 次', need: 1, hit: (r, c) => c.iWon && r.selfDraw },
    { text: '門清胡牌 1 次（沒有吃碰）', need: 1, hit: (r, c) => c.iWon && has(r, /門清/) },
    { text: '胡一次碰碰胡', need: 1, hit: (r, c) => c.iWon && has(r, /碰碰胡/) },
    { text: '胡一次混一色或清一色', need: 1, hit: (r, c) => c.iWon && has(r, /混一色|清一色|字一色/) },
    { text: '胡牌時有中、發、白的刻子', need: 1, hit: (r, c) => c.iWon && has(r, /中刻|發刻|白刻|三元/) },
    { text: '胡一把 3 台以上', need: 1, hit: (r, c) => c.iWon && c.myTai >= 3 },
    { text: '連續 3 局都不放槍', need: 3, hit: (r, c) => c.kind !== 'deal', reset: (r, c) => c.kind === 'deal' },
  ];
  const MISSION_PRIZE = 30;
  function curMission() {
    if (!profile) return null;
    const m = profile.mission, d = Acc.today();
    if (m.date !== d) {
      let h = 0; for (const ch of d + profile.playerId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      Object.assign(m, { date: d, idx: h % MISSIONS.length, n: 0, done: false, swapped: false });
      Acc.save(profile);
    }
    return m;
  }
  function missionProgress(r, c) {
    const m = curMission(); if (!m || m.done) return '';
    const M0 = MISSIONS[m.idx];
    if (M0.reset && M0.reset(r, c)) { m.n = 0; return `<p class="mission-note">🎯 今日任務「${M0.text}」重新計算（0/${M0.need}）</p>`; }
    if (!M0.hit(r, c)) return '';
    m.n++;
    if (m.n >= M0.need) {
      m.done = true; Acc.grant(profile, MISSION_PRIZE, 'mission'); Acc.logMission(profile, '今日任務：' + M0.text, MISSION_PRIZE);
      setTimeout(() => say('恭喜完成今日任務！'), 1800);
      return `<p class="mission-note done">🎯 完成今日任務「${M0.text}」 <i class="coin"></i>+${MISSION_PRIZE} 銀幣</p>`;
    }
    return `<p class="mission-note">🎯 今日任務「${M0.text}」進度 ${m.n}/${M0.need}</p>`;
  }
  function dailyRowHTML() {
    const m = curMission(), M0 = MISSIONS[m.idx];
    const qd = quizDoneToday();
    return `<button class="daily-card" id="dc-quiz"><span class="dc-ic">題</span><span><b>每日一題</b><small>${qd ? (profile.quiz.ok ? '✅ 今天答對了' : '明天再來') : `${QUIZ_LV[quizLevel()].name}｜答對 +${QUIZ_LV[quizLevel()].prize}`}</small></span></button>
      <div class="daily-card mission ${m.done ? 'done' : ''}"><span class="dc-ic">任</span><span><b>今日任務</b><small>${M0.text}</small>
        <small class="dc-prog">${m.done ? `✅ 已完成 +${MISSION_PRIZE}` : `進度 ${m.n}/${M0.need}｜完成 +${MISSION_PRIZE}`}</small></span>
        ${!m.done && !m.swapped && m.n === 0 ? '<button class="chip-btn" id="dc-swap">換一個</button>' : ''}</div>`;
  }
  function bindDailyRow(dr) {
    dr.querySelector('#dc-quiz').addEventListener('click', openDaily);
    const sw = dr.querySelector('#dc-swap');
    if (sw) sw.addEventListener('click', () => {
      const m = curMission(); m.idx = (m.idx + 1 + Math.floor(Math.random() * (MISSIONS.length - 1))) % MISSIONS.length; m.swapped = true;
      Acc.save(profile); tick(640, .05); say('新任務：' + MISSIONS[m.idx].text, true); render();
    });
  }

  // ---------- 節慶擂台（每關一圈 4 局，前兩名晉級）----------
  const ARENA = [
    { name: '鹿港龍山寺', fest: '元宵燈會', diff: 'easy', prize: 30 },
    { name: '九份老街', fest: '端午香包', diff: 'easy', prize: 40 },
    { name: '台南府城', fest: '中秋賞月', diff: 'normal', prize: 50 },
    { name: '台北 101', fest: '跨年煙火', diff: 'normal', prize: 100 },
  ];
  const arenaStage = () => profile ? profile.arena.stage % ARENA.length : 0;
  const arenaDesc = () => `第 ${arenaStage() + 1}/4 關 ${ARENA[arenaStage()].name}，前兩名晉級`;
  function arenaFinal(i, rank, rows) {
    const A = ARENA[i], pass = rank <= 2;
    let extra = '';
    if (profile && pass) {
      Acc.grant(profile, A.prize, 'arena'); Acc.logMission(profile, `節慶擂台第 ${i + 1} 關 ${A.name} 過關`, A.prize);
      profile.arena.stage = i + 1 >= ARENA.length ? 0 : i + 1;
      if (i + 1 >= ARENA.length) { profile.arena.clears++; const nb = []; tryAward('arena', nb); if (nb.length) extra = badgeGainHTML(nb); }
      P0sync(); Acc.save(profile);
    }
    const last = i + 1 >= ARENA.length;
    setTimeout(() => say(pass ? (last ? '恭喜四關全破，你是擂台王！' : `晉級了！下一關是${ARENA[i + 1].name}`) : '前兩名才能晉級，再挑戰一次吧'), 2800);
    return `<div class="match-box final arena"><div class="mb-title">🏮 第 ${i + 1} 關 ${A.name}・${A.fest}｜你是第 ${rank} 名</div><table class="coins-table">${rows}</table>
      <p class="label-sm" style="text-align:center;color:#5a3d00;font-weight:700">${pass ? (last ? `🎆 四關全破！過關獎勵 +${A.prize} 銀幣` : `🎉 晉級！過關獎勵 +${A.prize} 銀幣，下一關：${ARENA[i + 1].name}（${ARENA[i + 1].fest}）`) : '前兩名才能晉級，下次再挑戰這一關'}</p>
      <div class="arena-map">${ARENA.map((a, k) => `<span class="${k < (pass ? i + 1 : i) || (pass && last) ? 'clear' : k === i ? 'cur' : ''}">${k + 1}. ${a.name}</span>`).join('')}</div>${extra}</div>`;
  }

  // ---------- 宣告聽牌 ----------
  const TING_REACT = ['哇，要小心出牌了！', '聽牌啦？我得打安全一點。', '好喔，大家注意囉！'];
  function npcSay(seat, text) {
    if (!settings.npcVoice) return;
    AU.speakAs(SEAT_NPC[seat], text, settings.voice, false);
    bubbles[seat] = text; clearTimeout(bubbles['t' + seat]);
    bubbles['t' + seat] = setTimeout(() => { delete bubbles[seat]; render(); }, 3200);
    markSpeaking(seat, AU.waitSpeech());
  }
  function declareTing(k) {
    ui.declared = true;
    toast('📣 宣告聽牌！'); tick(760, .1);
    if (!meTalk('ting')) { setMyVoice(); AU.speakAs('me', '我聽牌了！', settings.voice, true); markSpeaking(0, AU.waitSpeech()); }
    finishTurn({ type: 'discard', k });
    npcSay(1 + Math.floor(Math.random() * 3), AU.pick(TING_REACT));
    ui.speechWait = AU.waitSpeech();
  }

  // ---------- 點泡泡／說話的人：略過這一句 ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('.bubble, .stage-p.speaking, .opp.speaking .avatar, #me-bar.speaking .avatar');
    if (!b) return;
    AU.skip();
    Object.keys(bubbles).forEach(k => { if (!k.startsWith('t')) delete bubbles[k]; });
    ui.speakingSeat = null; render();
  });


  // ================= v32 新手引導（大東哥、小如姐）＋新手七日任務 =================
  const NB_GIFT = 500;
  const RIG_HAND = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 13, 23, 24];   // 一二三萬 四五六萬 七八九萬 二三四筒 五五筒 五六條：聽四、七條
  const nb = () => { if (!profile.newbie || typeof profile.newbie !== 'object') profile.newbie = { claimed: {} }; if (!profile.newbie.claimed) profile.newbie.claimed = {}; return profile.newbie; };
  const NB = nb;
  const NPC_FIG = { dong: 'assets/figdong.webp', ru: 'assets/figru.webp' };
  // 對話框：lines 逐句唸出；end＝最後一句的按鈕 [[id, 文字], ...]；回傳按下的 id（跳過＝'skip'）
  function guide({ who = 'dong', lines, end = [['ok', '好']], skip = true, spot = null }) {
    return new Promise(res => {
      let el = $('ov-guide');
      if (!el) { el = document.createElement('div'); el.id = 'ov-guide'; el.className = 'ov-guide'; document.body.appendChild(el); }
      let i = 0;
      const clearSpot = () => document.querySelectorAll('.nb-spot').forEach(e => e.classList.remove('nb-spot'));
      const close = id => { clearSpot(); el.classList.remove('show'); AU.skip && AU.skip(); res(id); };
      const draw = () => {
        const last = i === lines.length - 1, L = lines[i];
        const text = typeof L === 'string' ? L : L.t;
        clearSpot(); const sel = typeof L === 'object' && L.spot; el.classList.toggle('spotting', !!sel); if (sel) { const t = document.querySelector(sel); if (t) { t.classList.add('nb-spot'); t.scrollIntoView && t.scrollIntoView({ block: 'nearest', inline: 'center' }); } }
        el.innerHTML = `<div class="gd-card ${sel ? 'top' : ''}"><img class="gd-fig" src="${NPC_FIG[who]}" alt=""><div class="gd-body"><b class="gd-name">${AU.NPC[who].name}</b><p class="gd-text"></p>
          <div class="gd-btns">${last ? end.map(([id, t], k) => `<button class="${k === end.length - 1 ? 'btn-primary' : 'btn-pass'}" data-end="${id}">${t}</button>`).join('') : '<button class="btn-primary" data-next>下一步 ▶</button>'}
          ${skip && !last ? '<button class="gd-skip" data-skip>先跳過</button>' : ''}</div></div></div>`;
        el.querySelector('.gd-text').textContent = text;
        AU.speakAs(who, text, settings.voice, true);
        el.querySelectorAll('[data-end]').forEach(b => b.onclick = () => close(b.dataset.end));
        const nx = el.querySelector('[data-next]'); if (nx) nx.onclick = () => { i++; draw(); };
        const sk = el.querySelector('[data-skip]'); if (sk) sk.onclick = () => close('skip');
      };
      el.classList.add('show'); draw();
    });
  }
  let nbChecked = false, l3Shown = false;
  async function checkNewbie() {
    if (!profile || MPON || running || !$('scr-plaza') || !$('scr-plaza').classList.contains('show')) return;
    const n = nb(), old = (profile.stats.rounds || 0) > 0 && !n.intro;
    if (!n.gift) {
      Acc.grant(profile, NB_GIFT, 'newbie'); n.gift = Date.now(); game.players[0].coins = profile.coins;
      n.day0 = Acc.today(); n.base = { rounds: profile.stats.rounds || 0, wins: profile.stats.wins || 0, self: profile.stats.selfDraws || 0, login: profile.loginDays || 0 };
      if (old) n.intro = 'old';
      Acc.save(profile); refreshCoins();
      if (old) { toast(`🎁 補發新手禮 ${NB_GIFT.toLocaleString()} 銀幣！`); AU.speakAs('dong', `老朋友，補發你新手禮${NB_GIFT}銀幣，謝謝你一直來玩！`, settings.voice, false); return; }
    }
    if (n.l2 && !n.l3 && !l3Shown) { l3Shown = true; lesson3(); return; }
    if (nbChecked) return; nbChecked = true;
    if (!n.intro) {
      n.intro = Date.now(); Acc.save(profile);
      const r = await guide({ who: 'dong', lines: [
        '歡迎來到銀家樂活小鎮！我是大東哥，以後有不懂的都可以問我。',
        `這是送你的新手禮，${NB_GIFT.toLocaleString()} 銀幣，已經放進你的錢包囉！`,
        '小鎮裡最熱鬧的就是麻將茶館。小如姐已經在等你，帶你打四局教學麻將，保證讓你胡一次！',
      ], end: [['later', '等一下再去'], ['go', '🀄 跟大東哥去茶館']] });
      if (r === 'go') startLesson1();
      return;
    }
  }
  function refreshCoins() { const c = document.querySelector('.pz-coins'); if (c) c.innerHTML = `<i class="coin"></i>${profile.coins}`; }
  function startLesson1() {
    enterMjOrient(); setScene('mj');
    ['scr-plaza', 'scr-mjhome', 'scr-hall'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    soloMode = true;
    ui.match = { n: 0, total: [0, 0, 0, 0], startDealer: 0, tut: { assist: settings.aiAssist } };
    settings.aiAssist = true;
    SEAT_NPC[1] = 'ru'; SEAT_NPC[2] = 'wang'; SEAT_NPC[3] = 'li'; assignAvatars();
    render();
    guide({ who: 'ru', lines: ['你好，我是小如姐。今天我和王阿姨、李伯伯陪你打四局。', '有黃色亮框的牌，就是建議你打的牌。點一下選牌，再點一下就打出去，不用急，慢慢來。'], end: [['ok', '開始第一局 ▶']], skip: false })
      .then(() => startRound());
  }
  const TUT_TIPS = [
    '第一局：輪到你的時候，跟著亮框打牌就好。',
    '第二局：別人打出你要的牌，會出現「吃」或「碰」，按亮起來的按鈕就可以。',
    '第三局：手牌只差一張就能胡，叫做「聽牌」，畫面會告訴你在等哪幾張。',
    '最後一局！我幫你配了一手好牌，等一下摸到要的牌，記得按「胡」！',
  ];
  function tutTip(n) { const t = TUT_TIPS[n]; if (!t) return; toast('👩 小如姐：' + t); AU.speakAs('ru', t, settings.voice, false); }
  function endTut() {
    const t = ui.match && ui.match.tut; if (!t) return;
    settings.aiAssist = t.assist; game.opts.noNpcWin = false; game.opts.rig = null;
    SEAT_NPC[1] = 'dong'; SEAT_NPC[2] = 'wang'; SEAT_NPC[3] = 'ru'; assignAvatars();
  }
  async function lesson3() {
    const n = nb();
    await guide({ who: 'dong', lines: [
      { t: '最後一課，帶你認識小鎮。這棟是麻將茶館，點它就能進去打牌。', spot: '.hot-mj' },
      { t: '「本週任務」每週會換，完成有銀幣和勳章。', spot: '.pz-bar [data-go="week"]' },
      { t: '「排行榜」可以看大家的戰績。', spot: '.pz-bar [data-go="rank"]' },
      { t: '「我的造型」可以換衣服、換髮型。', spot: '.pz-bar [data-go="me"]' },
      { t: '點右上角你的頭像，可以看自己的資料和調整字的大小。', spot: '#pz-me' },
      { t: '遇到問題，按這個舉手的按鈕告訴我們。', spot: '#pz-help' },
      '新手引導完成了！接下來七天，每天都有三個小任務，在「本週任務」裡就看得到喔。',
    ], end: [['ok', '好，我知道了']], skip: true });
    n.l3 = Date.now(); Acc.grant(profile, 100, 'newbie'); Acc.save(profile); refreshCoins();
    toast('🎓 新手引導完成！+100 銀幣');
  }
  // 新手七日任務：c(n, p, b) 判斷是否達成；b＝開始時的基準數字
  const NB_DAYS = [
    [['完成第一課：教學麻將', n => !!n.l1], ['完成第二課：麻將學堂', n => !!n.l2], ['完成第三課：認識小鎮', n => !!n.l3]],
    [['累計打 8 局', (n, p, b) => p.stats.rounds - b.rounds >= 8], ['答一次每日一題', (n, p) => p.quiz.total >= 1], ['消消樂坊過 1 關', (n, p) => m3Clears(p) >= 1]],
    [['累計胡牌 3 次', (n, p, b) => p.stats.wins - b.wins >= 3], ['換一次造型', n => !!n.look], ['累計打 12 局', (n, p, b) => p.stats.rounds - b.rounds >= 12]],
    [['到茶館大廳看看', n => !!n.hall], ['累計自摸 2 次', (n, p, b) => p.stats.selfDraws - b.self >= 2], ['麻將學堂過兩課', (n, p) => Object.keys(p.academy.passed || {}).length >= 2]],
    [['累計打 20 局', (n, p, b) => p.stats.rounds - b.rounds >= 20], ['每日一題累計答對 3 題', (n, p) => p.quiz.right >= 3], ['看一次排行榜', n => !!n.sawLb]],
    [['累計胡牌 8 次', (n, p, b) => p.stats.wins - b.wins >= 8], ['累計登入 5 天', (n, p, b) => (p.loginDays || 0) - b.login >= 4], ['消消樂坊過 5 關', (n, p) => m3Clears(p) >= 5]],
    [['累計打 30 局', (n, p, b) => p.stats.rounds - b.rounds >= 30], ['麻將學堂三課全過', (n, p) => !!p.badges.student], ['累計登入 7 天', (n, p, b) => (p.loginDays || 0) - b.login >= 6]],
  ];
  const NB_REWARD = 30;
  const m3Clears = p => Object.keys((p.m3 && p.m3.stars) || {}).length;
  function nbDay() { const n = nb(); if (!n.day0) return -1; return Math.floor((new Date(Acc.today()) - new Date(n.day0)) / 864e5); }
  function nbActive() { const n = nb(); return !!n.day0 && !n.done && nbDay() < 21; }
  function newbieHTML() {
    if (!profile || !nbActive()) return '';
    const n = nb(), b = n.base || { rounds: 0, wins: 0, self: 0, login: 0 }, d = Math.min(6, nbDay());
    let todayDone = 0, todayAll = 0, otherClaim = false, todayClaim = false;
    const dayHTML = di => {
      const open = di <= d;
      let claimable = false;
      const items = NB_DAYS[di].map(([t, fn], ti) => {
        const key = `d${di}t${ti}`, ok = open && fn(n, profile, b), got = n.claimed[key];
        if (ok && !got) claimable = true;
        if (di === d) { todayAll++; if (got) todayDone++; }
        return `<div class="nb-task ${got ? 'got' : ok ? 'ok' : ''}"><span>${got ? '✅' : ok ? '🎁' : '⬜'} ${t}</span>${got ? '<small>已領</small>' : ok ? `<button class="btn-primary nb-claim" data-k="${key}">領 ${NB_REWARD}</button>` : `<small>+${NB_REWARD}</small>`}</div>`;
      }).join('');
      if (di === d) todayClaim = claimable; else if (claimable) otherClaim = true;
      return { items, open, claimable };
    };
    const today = dayHTML(d);
    const others = NB_DAYS.map((_, di) => di).filter(di => di !== d).map(di => {
      const x = dayHTML(di);
      return `<details class="nb-day ${x.open ? '' : 'locked'}" ${x.claimable ? 'open' : ''}><summary>第 ${di + 1} 天${x.open ? (x.claimable ? '・🎁 可領' : '') : '（還沒開放）'}${di === 6 ? '・全完成送勳章' : ''}</summary>${x.open ? x.items : ''}</details>`;
    }).join('');
    return `<div class="nb-box"><details class="nb-day" open><summary class="nb-title">🌱 新手第 ${d + 1} 天　<b>${todayDone}/${todayAll}</b>${todayClaim ? '・🎁 可領' : ''}</summary>${today.items}</details>
      <p class="nb-other-h">其他天（7 天全完成送勳章「銀家新鄰居」）</p>${others}</div>`;
  }
  function bindNewbie(root, rerender) {
    root.querySelectorAll('.nb-claim').forEach(btn => btn.addEventListener('click', () => {
      const n = nb(), k = btn.dataset.k; if (n.claimed[k]) return;
      n.claimed[k] = Date.now(); Acc.grant(profile, NB_REWARD, 'newbie'); addXP(10, false); tick(880, .06);
      const total = NB_DAYS.reduce((a, t) => a + t.length, 0);
      const out = [];
      if (Object.keys(n.claimed).length >= total) { n.done = Date.now(); tryAward('newbie7', out); }
      Acc.save(profile); P0sync && P0sync(); refreshCoins();
      toast(out.length ? '🏅 新手七日任務全部完成！獲得勳章「銀家新鄰居」' : `🎁 +${NB_REWARD} 銀幣`);
      rerender();
    }));
  }


  // ================= v33 消消樂坊 =================
  function openFlower() {
    if (!window.YJMatch || !profile) return;
    setScene('m3');
    $('scr-plaza').classList.remove('show');
    AU.speakAs('ru', '歡迎來到消消樂！三顆一樣的寶石排一直線就會消掉喔。', settings.voice, true);
    window.YJMatch.open({
      profile,
      toast,
      today: () => Acc.today(),
      grant: amt => { Acc.grant(profile, amt, 'm3'); P0sync(); Acc.save(profile); },
      save: () => Acc.save(profile),
      speak: (who, text) => AU.speakAs(who, text, settings.voice, false),
      sound: (kind, combo) => { if (kind === 'pop') tick(520 + Math.min(combo || 1, 5) * 90, .08); else if (kind === 'no') tick(220, .06); else tick(700, .03); },
      onWin: ({ lv, stars, first }) => {
        signActivity(); festTrack('m3');
        const gx = addXP(8 + (stars >= 3 ? 4 : 0), true);
        const html = weeklyProgress({}, { m3: true, lv, stars, first }) + `<p class="lv-gain">⭐ 經驗 +${gx}${gx ? '' : '（今天遊戲經驗已滿）'}</p>`;
        const n = profile.newbie;
        if (n && nbActive && nbActive()) { const b = n.base || {}; const d = Math.min(6, nbDay()); if (NB_DAYS.slice(0, d + 1).some((ts, di) => ts.some(([t, fn], ti) => /樂坊/.test(t) && !n.claimed[`d${di}t${ti}`] && fn(n, profile, b)))) setTimeout(() => toast('🌱 新手任務完成了，到「本週任務」領 100 銀幣'), 2600); }
        P0sync(); Acc.save(profile);
        return html;
      },
      settings: () => showSettings('m3'),
      onExit: () => showPlaza(),
    });
  }

  // ================= v51 每日簽到＋連續簽到（7 天一輪；斷簽可用「今天玩一局」補簽） =================
  const SIGN_BONUS = { 3: 50, 7: 200 };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  function signData() { if (!profile.sign || typeof profile.sign !== 'object') profile.sign = { last: '', streak: 0, fix: null, shown: '' }; return profile.sign; }
  const cyc = n => ((n - 1) % 7) + 1;
  function signIn(got) {                      // 每天第一次領基本銀幣時呼叫
    if (!got || !profile) return;
    const g = signData(), d = Acc.today();
    if (g.last === d) return;
    const gap = g.last ? dayDiff(g.last, d) : 99;
    if (gap === 1) { g.streak++; g.fix = null; }
    else if (gap >= 2 && gap <= 3 && g.streak > 0) { g.fix = { prev: g.streak, date: d, miss: gap - 1 }; g.streak = 1; }   // 斷 1–2 天：今天玩一局就能接回
    else { g.streak = 1; g.fix = null; }
    g.last = d; festTrack('sign');
    const b = SIGN_BONUS[cyc(g.streak)];
    if (b) { Acc.grant(profile, b, 'sign'); setTimeout(() => toast(`📅 連續簽到第 ${cyc(g.streak)} 天，加碼 +${b} 銀幣`), 1600); }
    Acc.save(profile);
  }
  function signActivity() {                   // 玩完一局麻將／象棋／五子棋／消消樂、每日一題、學堂一課後呼叫
    if (!profile) return;
    const g = signData(), d = Acc.today();
    if (!g.fix || g.fix.date !== d) return;
    g.streak = g.fix.prev + 1; g.fix = null;
    const b = SIGN_BONUS[cyc(g.streak)];
    if (b) Acc.grant(profile, b, 'sign');
    P0sync(); Acc.save(profile); refreshCoins && refreshCoins();
    toast(`✅ 補簽成功！連續簽到接回第 ${g.streak} 天${b ? `，加碼 +${b} 銀幣` : ''}`);
    AU.speakAs('ru', '補簽成功，連續簽到接回來了！', settings.voice, false);
  }
  function showSignCard() {
    const g = signData(), d = Acc.today();
    if (g.shown === d || !g.last) return false;
    g.shown = d; Acc.save(profile);
    const sh = $('result-sheet'); sh.classList.add('pz-panel');
    sh.innerHTML = `<div class="pz-phead"><h2>📅 每日簽到</h2>${xBtn()}</div>${signHTML()}
      <div class="row-btns sh-foot"><button class="btn-primary" id="sg-ok">好的</button></div>`;
    sh.querySelector('#sg-ok').addEventListener('click', () => $('ov-result').classList.remove('show'));
    $('ov-result').classList.add('show');
    return true;
  }
  function signHTML() {
    const g = signData(), d = Acc.today(), pos = cyc(Math.max(1, g.streak));
    const cells = Array.from({ length: 7 }, (_, i) => { const n = i + 1, got = n <= pos; return `<div class="sg-day ${got ? 'got' : ''} ${n === pos ? 'today' : ''}"><b>第 ${n} 天</b><span>${got ? '✅' : SIGN_BONUS[n] ? '🎁' : '○'}</span><small>+${Acc.DAILY}${SIGN_BONUS[n] ? `＋${SIGN_BONUS[n]}` : ''}</small></div>`; }).join('');
    return `<p class="sg-top">${g.last === d ? `今天已簽到 <b>+${Acc.DAILY}</b> 銀幣` : '今天還沒簽到'}　連續第 <b>${g.streak}</b> 天</p>
      <div class="sg-grid">${cells}</div>
      ${g.fix ? `<div class="sg-fix">⚠ 你斷簽了 ${g.fix.miss || 1} 天。<b>今天玩一局麻將、象棋、五子棋或消消樂，或完成每日一題、學堂一課</b>，就能補簽，連續天數接回第 ${g.fix.prev + 1} 天！</div>` : ''}
      <p class="label-sm">每天第一次進小鎮自動簽到。7 天一輪：第 3 天加碼 ${SIGN_BONUS[3]}、第 7 天加碼 ${SIGN_BONUS[7]}。斷簽 1–2 天，當天玩一局任何遊戲、每日一題或學堂一課就能補簽。</p>`;
  }

  // ================= v52 節慶任務（依月份自動開啟） =================
  const FESTS = [
    { key: 'xmas', name: '🎄 聖誕節慶任務', from: '12-01', to: '12-31', badge: 'xmas', all: 200,
      tasks: [
        { id: 'mj', kind: 'mj', text: '在麻將茶館打 10 局', need: 10, prize: 50 },
        { id: 'm3', kind: 'm3', text: '消消樂坊過 10 關', need: 10, prize: 50 },
        { id: 'chess', kind: 'chess', text: '下 5 盤棋（象棋或五子棋）', need: 5, prize: 50 },
        { id: 'sign', kind: 'sign', text: '這個月簽到 15 天', need: 15, prize: 100 },
      ] },
  ];
  function curFest() {
    const d = Acc.today(), md = d.slice(5);
    const f = FESTS.find(x => md >= x.from && md <= x.to);
    if (!f || !profile) return null;
    const id = f.key + d.slice(0, 4);
    if (!profile.fest || profile.fest.id !== id) profile.fest = { id, prog: {}, done: {}, all: 0 };
    return { f, st: profile.fest };
  }
  function festTrack(kind) {
    const c = curFest(); if (!c) return;
    let hit = false;
    c.f.tasks.forEach(t => { if (t.kind === kind && !c.st.done[t.id] && (c.st.prog[t.id] || 0) < t.need) { c.st.prog[t.id] = (c.st.prog[t.id] || 0) + 1; hit = true; if (c.st.prog[t.id] >= t.need) toast(`🎄 節慶任務「${t.text}」完成，到任務領獎！`); } });
    if (hit) Acc.save(profile);
  }
  function festHTML() {
    const c = curFest(); if (!c) return '';
    const { f, st } = c, allDone = f.tasks.every(t => st.done[t.id]);
    return `<p class="wk-head">${f.name}　<b>${f.tasks.filter(t => st.done[t.id]).length}/${f.tasks.length}</b>　<small>${+f.from.slice(0, 2)}/${+f.from.slice(3)}–${+f.to.slice(0, 2)}/${+f.to.slice(3)}・全完成 +${f.all}＋勳章</small></p>
      ${f.tasks.map(t => { const n = Math.min(t.need, st.prog[t.id] || 0), done = !!st.done[t.id], ok = n >= t.need;
        return `<div class="nb-task ${done ? 'got' : ok ? 'ok' : ''}"><span>${done ? '✅' : ok ? '🎁' : '⬜'} ${t.text}<small class="fs-n">（${n}/${t.need}）</small></span>${done ? '<small>已領</small>' : ok ? `<button class="btn-primary fs-claim" data-k="${t.id}">領 ${t.prize}</button>` : `<small>+${t.prize}</small>`}</div>`; }).join('')}
      ${allDone && !st.all ? `<button class="btn-primary fs-all">🎁 領全完成獎 ${f.all} 銀幣＋勳章</button>` : st.all ? '<p class="label-sm" style="text-align:center">🎉 節慶任務全部完成！</p>' : ''}`;
  }
  function bindFest(root, rerender) {
    const c = curFest(); if (!c) return;
    root.querySelectorAll('.fs-claim').forEach(b => b.addEventListener('click', () => {
      const t = c.f.tasks.find(x => x.id === b.dataset.k); if (!t || c.st.done[t.id]) return;
      c.st.done[t.id] = Date.now(); Acc.grant(profile, t.prize, 'fest'); addXP(10, false); tick(880, .06);
      Acc.save(profile); P0sync(); refreshCoins(); toast(`🎄 +${t.prize} 銀幣`); rerender();
    }));
    const a = root.querySelector('.fs-all'); if (a) a.addEventListener('click', () => {
      if (c.st.all) return; c.st.all = Date.now(); Acc.grant(profile, c.f.all, 'fest'); const out = []; tryAward(c.f.badge, out);
      Acc.save(profile); P0sync(); refreshCoins(); toast(`🎉 節慶任務全部完成！+${c.f.all} 銀幣${out.length ? '，獲得勳章「' + out[0].name + '」' : ''}`); rerender();
    });
  }

  // ================= v44 五子棋 =================
  function goCtx() {
    return {
      profile, toast,
      today: () => Acc.today(),
      grant: amt => { Acc.grant(profile, amt, 'go'); P0sync(); Acc.save(profile); },
      save: () => Acc.save(profile),
      speak: (who, text) => AU.speakAs(who, text, settings.voice, false),
      sound: kind => { if (kind === 'stone') tick(300, .09); else if (kind === 'no') tick(200, .06); else tick(700, .03); },
      onEnd: ({ win }) => chessEnd(win, 6, 4),
      settings: () => showSettings('m3'),
      onExit: () => showPlaza(),
      pvp: () => openBoardHall('go'),
    };
  }
  function chessEnd(win, base, bonus, nb) { signActivity(); festTrack('chess'); const gx = addXP(base + (win ? bonus : 0), true); P0sync(); Acc.save(profile); return `<p class="lv-gain">⭐ 經驗 +${gx}${gx ? '' : '（今天遊戲經驗已滿）'}</p>${nb && nb.length ? badgeGainHTML(nb) : ''}`; }
  function openGomoku() {
    if (!window.YJGomoku || !profile) return;
    setScene('m3');
    $('scr-plaza').classList.remove('show');
    window.YJGomoku.open(goCtx());
  }
  // v54 棋館：真人對弈
  function openBoardHall(g) {
    if (!window.YJBoardMP || !profile) return;
    if (!window.YJBoardMP.available()) { toast('真人對弈要先用 LINE 或 Google 登入喔'); return; }
    setScene('m3');
    $('scr-plaza').classList.remove('show');
    window.YJBoardMP.open(g);
  }

  // ================= v48 榕樹象棋 =================
  function xqCtx() {
    return {
      profile, toast,
      today: () => Acc.today(),
      grant: amt => { Acc.grant(profile, amt, 'xq'); P0sync(); Acc.save(profile); },
      save: () => Acc.save(profile),
      speak: (who, text) => AU.speakAs(who, text, settings.voice, false),
      sound: kind => { if (kind === 'stone') tick(320, .09); else if (kind === 'cap') { tick(260, .1); setTimeout(() => tick(520, .07), 90); } else if (kind === 'no') tick(200, .06); else tick(700, .03); },
      onEnd: ({ win, step, dan }) => { const nb = []; if (step) tryAward('xqstep', nb); if (dan) tryAward('xqdan' + dan, nb); return chessEnd(win, 8, 6, nb); },
      spend: amt => { if (profile.coins < amt) return false; Acc.grant(profile, -amt, 'xqticket'); P0sync(); Acc.save(profile); return true; },
      tickets: () => ({ 20: invCount('xqt20'), 10: invCount('xqt10') }),
      useTicket: p => { const ok = invTake('xqt' + p, 1); if (ok) { P0sync(); Acc.save(profile); } return ok; },
      buyTicket: p => buyItem('xqt' + p),
      bag: () => showBag('xq'),
      settings: () => showSettings('m3'),
      onExit: () => showPlaza(),
      pvp: () => openBoardHall('xq'),
    };
  }
  function openXiangqi(showPlace) {
    if (!window.YJXiangqi || !profile) return;
    setScene('m3');
    $('scr-plaza').classList.remove('show');
    window.YJXiangqi.open(xqCtx(), showPlace ? { place: true } : undefined);
  }

  // ================= v35 等級制度：樂活等級（平台）＋茶館稱號（麻將） =================
  const LV_DAY_CAP = 300;
  const LV_TIERS = [[1, '新鄰居'], [5, '小鎮居民'], [10, '熱心鄰居'], [15, '樂活達人'], [20, '小鎮之光'], [25, '小鎮名人'], [30, '樂活大使'], [40, '小鎮傳奇']];
  const LV_PERKS = { 5: '頭像框「木框」', 10: '頭像框「花框」', 15: '小鎮裝飾：門口盆栽', 20: '頭像框「金框」', 25: '名牌特效', 30: '頭像框「彩虹框」', 40: '小鎮立牌' };
  const MJ_TIERS = [[0, '初入茶館'], [300, '茶館常客'], [1200, '牌桌熟手'], [3000, '牌桌好手'], [6000, '茶館高手'], [12000, '茶館雀聖'], [25000, '茶館雀神']];
  const lvNeed = L => 60 + 40 * Math.min(L, 30);
  function lvOf(xp) { let L = 1, cur = xp; while (cur >= lvNeed(L)) { cur -= lvNeed(L); L++; } return { L, cur, need: lvNeed(L) }; }
  const lvTitle = L => LV_TIERS.filter(([n]) => L >= n).pop()[1];
  const nextPerk = L => { const k = Object.keys(LV_PERKS).map(Number).find(n => n > L); return k ? [k, LV_PERKS[k]] : null; };
  function mjTier(pts) { let i = 0; MJ_TIERS.forEach(([n], k) => { if (pts >= n) i = k; }); const nx = MJ_TIERS[i + 1]; return { i, name: MJ_TIERS[i][1], next: nx ? nx[1] : null, nextAt: nx ? nx[0] : null, base: MJ_TIERS[i][0] }; }
  function lvData() {
    const p = profile; if (!p) return null;
    if (!p.lv || typeof p.lv !== 'object') {   // 老玩家：依過去紀錄回推一次，不從零開始、不補發升級銀幣
      const st = p.stats || {}, xp = (st.rounds || 0) * 12 + (st.wins || 0) * 5 + Object.keys(p.badges || {}).length * 20 + Object.keys((p.academy && p.academy.passed) || {}).length * 10 + Math.max(0, (p.loginDays || 0) - 1) * 20;
      p.lv = { xp, day: '', dayXp: 0, paid: lvOf(xp).L };
      if (p.mjr == null) p.mjr = (st.rounds || 0) * 10 + (st.wins || 0) * 10 + (st.selfDraws || 0) * 5;
    }
    if (p.mjr == null) p.mjr = 0;
    return p.lv;
  }
  // 加經驗：play=true 的算遊戲類（每天上限 300）；回傳實際加到的經驗
  function addXP(n, play) {
    const d = lvData(); if (!d || n <= 0) return 0;
    const td = Acc.today(); if (d.day !== td) { d.day = td; d.dayXp = 0; }
    if (play) { n = Math.max(0, Math.min(n, LV_DAY_CAP - d.dayXp)); d.dayXp += n; }
    if (!n) return 0;
    d.xp += n;
    const L = lvOf(d.xp).L;
    if (L > (d.paid || 1)) {
      const ups = []; for (let k = (d.paid || 1) + 1; k <= L; k++) ups.push(k);
      d.paid = L;
      const coins = ups.reduce((a, k) => a + 50 + 10 * k, 0);
      Acc.grant(profile, coins, 'lvup');
      if (game.players && game.players[0]) game.players[0].coins = profile.coins;
      setTimeout(() => lvUpShow(L, coins, ups), 900);
    }
    refreshLvChip();
    return n;
  }
  function addMJR(n) {
    lvData(); const before = mjTier(profile.mjr).i; profile.mjr += n; const t = mjTier(profile.mjr);
    if (t.i > before) setTimeout(() => { toast(`🀄 茶館稱號晉升：「${t.name}」！`); AU.speakAs('ru', `恭喜你，晉升為${t.name}！`, settings.voice, false); }, 1600);
    return t;
  }
  function lvUpShow(L, coins, ups) {
    const tier = LV_TIERS.find(([n]) => ups.includes(n)), perk = ups.map(k => LV_PERKS[k]).filter(Boolean);
    let el = $('ov-lvup');
    if (!el) { el = document.createElement('div'); el.id = 'ov-lvup'; el.className = 'ov-lvup'; document.body.appendChild(el); }
    el.innerHTML = `<div class="lvup-card"><div class="lvup-burst">Lv${L}</div><h2>升級了！</h2>
      ${tier ? `<p class="lvup-title">新稱號「${tier[1]}」</p>` : ''}<p>升級禮 <b>+${coins}</b> 銀幣</p>${perk.length ? `<p>解鎖：${perk.join('、')}</p>` : ''}
      <button class="btn-primary" id="lvup-ok">太好了！</button></div>`;
    el.classList.add('show'); tick(880, .08);
    AU.speakAs('dong', tier ? `恭喜升到${L}級，你現在是${tier[1]}了！` : `恭喜升到${L}級！`, settings.voice, false);
    el.querySelector('#lvup-ok').onclick = () => { el.classList.remove('show'); refreshCoinsAll(); };
  }
  function refreshCoinsAll() { const c = document.querySelector('.pz-coins'); if (c && profile) c.innerHTML = `<i class="coin"></i>${profile.coins}`; }
  function lvChipHTML() { const d = lvData(); if (!d) return ''; const o = lvOf(d.xp); return `<span class="lv-chip">Lv${o.L}</span><span class="lv-bar"><i style="width:${Math.round(o.cur / o.need * 100)}%"></i></span>`; }
  const lvFrame = L => L >= 30 ? 'fr-rainbow' : L >= 20 ? 'fr-gold' : L >= 10 ? 'fr-flower' : L >= 5 ? 'fr-wood' : '';
  function refreshLvChip() { const b = document.querySelector('#pz-me .pz-lv'); if (b) b.innerHTML = lvChipHTML(); const d = profile && profile.lv; const f = d ? lvFrame(lvOf(d.xp).L) : ''; document.querySelectorAll('#pz-me img, .acct-big').forEach(im => { im.classList.remove('fr-wood', 'fr-flower', 'fr-gold', 'fr-rainbow'); if (f) im.classList.add(f); }); }
  function lvPanelHTML() {
    const d = lvData(); if (!d) return '';
    const o = lvOf(d.xp), np = nextPerk(o.L), t = mjTier(profile.mjr);
    const mjPct = t.nextAt ? Math.round((profile.mjr - t.base) / (t.nextAt - t.base) * 100) : 100;
    return `<div class="set-row col lv-panel">
      <div class="lv-row"><span class="lv-big">Lv${o.L}</span><div class="lv-info"><b>樂活稱號：${lvTitle(o.L)}</b>
        <span class="lv-bar big"><i style="width:${Math.round(o.cur / o.need * 100)}%"></i></span><small>經驗 ${o.cur} / ${o.need}</small></div></div>
      <div class="lv-row"><span class="lv-big mj">🀄</span><div class="lv-info"><b>茶館稱號：${t.name}</b>
        <span class="lv-bar big mj"><i style="width:${mjPct}%"></i></span><small>茶館資歷 ${profile.mjr}</small></div></div>
      <details class="fold sm"><summary>升級好處與今日經驗</summary>
        <small>今天已得遊戲經驗 ${d.day === Acc.today() ? d.dayXp : 0} / ${LV_DAY_CAP}</small>
        ${np ? `<small>Lv${np[0]} 解鎖：${np[1]}</small>` : ''}
        <small>${t.next ? `茶館資歷再 ${t.nextAt - profile.mjr} 點升為「${t.next}」` : '茶館已是最高稱號'}</small>
        <small class="lv-note">經驗只會增加不會減少；輸牌也有資歷，來玩就會進步。</small></details></div>`;
  }

  // ================= v36 小鎮面板大字（點一下大、再點特大、再點回原本） =================
  const UIF = ['', 'uif-1', 'uif-2'], UIF_TXT = ['A+ 大字', 'A++ 特大', 'A 原本大小'];
  function applyUiFont() { const k = store.get('uiFont', 0); UIF.forEach(c => c && document.body.classList.remove(c)); if (UIF[k]) document.body.classList.add(UIF[k]); }
  const fontBtnHTML = () => `<button class="uif-btn" data-uif>${UIF_TXT[store.get('uiFont', 0)]}</button>`;
  function bindFontBtn(root) { root.querySelectorAll('[data-uif]').forEach(b => b.addEventListener('click', () => { const k = (store.get('uiFont', 0) + 1) % 3; store.set('uiFont', k); applyUiFont(); root.querySelectorAll('[data-uif]').forEach(x => x.textContent = UIF_TXT[k]); tick(700, .04); })); }
  applyUiFont();
  // v43 跳出頁共用：右上 ✕ 關閉（委派事件，關掉所在的 overlay）
  const xBtn = () => '<button class="sh-x" aria-label="關閉">✕</button>';
  document.addEventListener('click', e => { const x = e.target.closest('.sh-x'); if (!x) return; const ov = x.closest('.overlay,.ov-block'); if (ov) ov.classList.remove('show'); tick(600, .03); });

  // ================= v61 背包與道具：每樣道具佔格不同，背包滿了放公寓儲藏室（公寓 Lv5 開啟） =================
  const ITEMS = {
    xqt20: { name: '象棋跳級券・20 級', icon: '🎫', cat: 'tool', size: 1, stack: 10, price: 50, desc: '在榕樹象棋「級位檢測」直接挑戰 20 級（第 11 關）。贏了升為 20 級，輸了券會用掉。' },
    xqt10: { name: '象棋跳級券・10 級', icon: '🎟️', cat: 'tool', size: 1, stack: 10, price: 100, desc: '在榕樹象棋「級位檢測」直接挑戰 10 級（第 21 關）。贏了升為 10 級，輸了券會用掉。' },
    gfruit: { name: '水果禮盒', icon: '🍎', cat: 'gift', size: 1, stack: 5, price: 20, nosell: 1, soon: 1, desc: '送給鄰居，放在對方茶几上 3 天，溫馨度 +5。' },
    gflower: { name: '花束', icon: '💐', cat: 'gift', size: 1, stack: 5, price: 30, nosell: 1, soon: 1, desc: '送給鄰居，插在對方花瓶 7 天，溫馨度 +8。' },
    gcat: { name: '招財貓', icon: '🐱', cat: 'gift', size: 1, stack: 1, price: 60, nosell: 1, soon: 1, desc: '送給鄰居的小擺飾，可以永久擺在公寓裡。' },
    gframe: { name: '全家福相框', icon: '🖼️', cat: 'gift', size: 1, stack: 1, price: 50, nosell: 1, soon: 1, desc: '送給鄰居的小擺飾，可以永久擺在公寓裡。' },
  };
  const BAG_BASE = 20, BAG_MAX = 60, BAG_STEP = 10, SELL_RATE = .3;
  const bagPrice = n => 100 * (n + 1);                // 第 1 次擴充 100、第 2 次 200…
  function inv() {
    if (!profile) return null;
    const v = profile.inv && typeof profile.inv === 'object' ? profile.inv : (profile.inv = {});
    v.bag = v.bag || {}; v.store = v.store || {};
    if (!v.bagCap) v.bagCap = BAG_BASE;
    if (v.storeCap == null) v.storeCap = 0;          // 公寓開啟（Lv5）時給 20 格
    return v;
  }
  const cellsOf = (id, n) => { const it = ITEMS[id]; return it ? it.size * Math.ceil(n / it.stack) : 0; };
  const usedCells = box => Object.keys(box).reduce((a, id) => a + cellsOf(id, box[id]), 0);
  const fits = (box, cap, id, n) => usedCells(box) - cellsOf(id, box[id] || 0) + cellsOf(id, (box[id] || 0) + n) <= cap;
  function invCount(id) { const v = inv(); return v ? (v.bag[id] || 0) + (v.store[id] || 0) : 0; }
  // 放進背包；背包放不下改放儲藏室；都放不下回傳 null
  function invAdd(id, n = 1) {
    const v = inv(); if (!v || !ITEMS[id]) return null;
    if (fits(v.bag, v.bagCap, id, n)) { v.bag[id] = (v.bag[id] || 0) + n; return 'bag'; }
    if (v.storeCap && fits(v.store, v.storeCap, id, n)) { v.store[id] = (v.store[id] || 0) + n; return 'store'; }
    return null;
  }
  function invTake(id, n = 1) {
    const v = inv(); if (!v || invCount(id) < n) return false;
    let left = n;
    for (const box of [v.bag, v.store]) { const k = Math.min(left, box[id] || 0); if (k) { box[id] -= k; left -= k; if (!box[id]) delete box[id]; } }
    return true;
  }
  function payCoins(amt, kind) {
    if (profile.coins < amt) return false;
    profile.coins -= amt; if (game.players[0]) game.players[0].coins = profile.coins;
    (profile.history = profile.history || []).unshift({ t: Date.now(), kind, delta: -amt });
    return true;
  }
  function buyItem(id, n = 1) {
    const it = ITEMS[id]; if (!it) return false;
    const cost = it.price * n;
    if (profile.coins < cost) { toast('銀幣不夠喔'); return false; }
    const v = inv();
    if (!fits(v.bag, v.bagCap, id, n) && !(v.storeCap && fits(v.store, v.storeCap, id, n))) { toast(v.storeCap ? '背包和儲藏室都滿了，先整理一下或擴充空間' : '背包滿了，可以先賣掉不用的東西，或在商城擴充背包'); return false; }
    payCoins(cost, 'shop');
    const where = invAdd(id, n);
    P0sync(); Acc.save(profile); refreshCoinsAll(); tick(880, .06);
    toast(`買好了！「${it.name}」放進${where === 'bag' ? '背包' : '公寓儲藏室'}`);
    return true;
  }
  function sellItem(id) {
    const it = ITEMS[id]; if (!it || it.nosell || !invTake(id, 1)) return false;
    const got = Math.floor(it.price * SELL_RATE);
    Acc.grant(profile, got, 'sell'); P0sync(); Acc.save(profile); refreshCoinsAll(); tick(700, .04);
    toast(`賣掉一個「${it.name}」，拿回 ${got} 銀幣`);
    return true;
  }
  function bagBar(v) { const u = usedCells(v.bag); return `<div class="bag-bar"><span>🎒 背包 <b>${u}</b>／${v.bagCap} 格</span><i style="--p:${Math.min(100, u / v.bagCap * 100)}%"></i></div>`; }
  // 背包畫面；from：'plaza'｜'me'｜'shop'｜'xq'（決定「上一層」回哪裡）
  function showBag(from = 'plaza') {
    const v = inv(); if (!v) return;
    const sh = $('result-sheet'); sh.classList.add('pz-panel');
    const backTxt = { plaza: '回到小鎮', me: '回玩家資料', shop: '回商城', xq: '回象棋' }[from] || '回到小鎮';
    const ids = Object.keys(v.bag).filter(id => ITEMS[id] && v.bag[id] > 0);
    const used = usedCells(v.bag);
    const cards = ids.map(id => { const it = ITEMS[id], n = v.bag[id]; return `<button class="bag-it" data-it="${id}" style="grid-column:span ${Math.min(it.size, 4)}"><span class="bag-ic">${it.icon}</span><b>${it.name}</b><small>×${n}・佔 ${cellsOf(id, n)} 格</small></button>`; }).join('');
    const empty = Math.max(0, v.bagCap - used);
    sh.innerHTML = `<div class="pz-phead"><h2>🎒 我的背包</h2>${fontBtnHTML()}${xBtn()}</div>
      ${bagBar(v)}
      <div class="bag-grid">${cards}${Array.from({ length: Math.min(empty, 40) }, () => '<span class="bag-empty"></span>').join('')}</div>
      ${ids.length ? '' : '<p class="label-sm">背包還是空的。在商城買的道具會放在這裡。</p>'}
      <p class="label-sm">每樣東西佔的格子不同；背包滿了，${v.storeCap ? '會改放到公寓儲藏室' : '可以賣掉不用的東西，或在商城擴充（公寓在樂活 Lv5 開放後還有儲藏室）'}。</p>
      <div class="row-btns sh-foot"><button class="btn-pass" id="bag-shop">🛍️ 去商城</button><button class="btn-primary" id="bag-back">${backTxt}</button></div>`;
    bindFontBtn(sh);
    const back = () => { if (from === 'shop') return showShop(); if (from === 'me') { $('ov-result').classList.remove('show'); return showSettings('platform'); } $('ov-result').classList.remove('show'); if (from === 'xq' && window.YJXiangqi) window.YJXiangqi.refreshChooser && window.YJXiangqi.refreshChooser(); };
    sh.querySelector('#bag-back').addEventListener('click', back);
    sh.querySelector('#bag-shop').addEventListener('click', () => showShop('tool'));
    sh.querySelectorAll('[data-it]').forEach(b => b.addEventListener('click', () => itemSheet(b.dataset.it, from)));
    $('ov-result').classList.add('show');
  }
  function itemSheet(id, from) {
    const it = ITEMS[id], n = invCount(id), sh = $('result-sheet');
    const canUse = id === 'xqt20' || id === 'xqt10';
    sh.innerHTML = `<div class="pz-phead"><h2>${it.icon} ${it.name}</h2>${xBtn()}</div>
      <p class="m3-big">你有 <b>${n}</b> 個・每個佔 ${it.size} 格${it.stack > 1 ? `（同一格最多疊 ${it.stack} 個）` : ''}</p>
      <p>${it.desc}</p>
      ${it.nosell ? '<p class="label-sm">禮物不能賣回商城。</p>' : `<p class="label-sm">賣回商城可拿回 ${Math.floor(it.price * SELL_RATE)} 銀幣（原價 3 成）。</p>`}
      <div class="row-btns sh-foot"><button class="btn-pass" id="it-back">← 回背包</button>${it.nosell ? '' : '<button class="btn-pass" id="it-sell">賣掉 1 個</button>'}${canUse ? '<button class="btn-primary" id="it-use">去使用 ▶</button>' : ''}</div>`;
    sh.querySelector('#it-back').addEventListener('click', () => showBag(from));
    const sl = sh.querySelector('#it-sell'); if (sl) sl.addEventListener('click', () => { if (!confirm(`賣掉 1 個「${it.name}」，拿回 ${Math.floor(it.price * SELL_RATE)} 銀幣？`)) return; sellItem(id); invCount(id) ? itemSheet(id, from) : showBag(from); });
    const us = sh.querySelector('#it-use'); if (us) us.addEventListener('click', () => { $('ov-result').classList.remove('show'); $('ov-settings').classList.remove('show'); if (from === 'xq' && window.YJXiangqi && window.YJXiangqi.refreshChooser) return window.YJXiangqi.refreshChooser(true); openXiangqi(true); });
  }

  // ================= v37 商店：節慶背景租借 =================
  // 每個背景：價格（銀幣）、販售期間、到期日（到期自動換回原本的小鎮）
  const BGS = [
    { id: 'base', name: '原本的樂活小鎮', src: 'assets/plaza.webp', price: 0 },
    { id: 'snow', name: '白雪聖誕', src: 'assets/plaza_snow.webp', price: 10, sellFrom: '12-01', sellTo: '12-31', note: '屋簷積雪、飄雪、花圈與蝴蝶結' },
  ];
  // 到期日：買的當年 12 月 → 隔年 1/1 零時失效
  const bgExpire = d => `${+d.slice(0, 4) + (d.slice(5, 7) === '12' ? 1 : 0)}-01-01`;
  function bgState() {
    if (!profile) return { use: 'base', own: {} };
    const b = profile.bg && typeof profile.bg === 'object' ? profile.bg : (profile.bg = { use: 'base', own: {} });
    const td = Acc.today();
    for (const id in b.own) if (td >= b.own[id]) { delete b.own[id]; if (b.use === id) { b.use = 'base'; setTimeout(() => toast('🎄 節慶背景已到期，換回原本的樂活小鎮'), 800); } }
    if (b.use !== 'base' && !b.own[b.use]) b.use = 'base';
    return b;
  }
  function bgSrc() { const b = bgState(); return (BGS.find(x => x.id === b.use) || BGS[0]).src; }
  const onSale = it => { if (!it.sellFrom) return true; const md = Acc.today().slice(5); return md >= it.sellFrom && md <= it.sellTo; };
  let shopTab = 'tool';
  const SHOP_TABS = [['tool', '🎫 道具'], ['gift', '🎁 禮物'], ['space', '🎒 空間'], ['fest', '🎄 節慶']];
  function showShop(tab) {
    if (tab) shopTab = tab;
    const b = bgState(), v = inv(), sh = $('result-sheet'); sh.classList.add('pz-panel');
    const card = it => {
      const own = it.id === 'base' || b.own[it.id], using = b.use === it.id;
      const exp = b.own[it.id] ? `可用到 ${b.own[it.id].slice(0, 4)}/${+b.own[it.id].slice(5, 7)}/${+b.own[it.id].slice(8)} 零時前` : '';
      const btn = using ? '<button class="btn-pass" disabled>使用中</button>'
        : own ? `<button class="btn-primary" data-use="${it.id}">換上這個背景</button>`
        : onSale(it) ? `<button class="btn-primary" data-buy="${it.id}"><i class="coin"></i>${it.price} 租用</button>` : '<button class="btn-pass" disabled>不在販售期間</button>';
      return `<div class="shop-card ${using ? 'on' : ''}"><img src="${it.src}" alt=""><div class="shop-info"><b>${it.name}</b>
        <small>${it.id === 'base' ? '平常的小鎮，免費' : `${it.price} 銀幣・用到隔年 1/1`}</small>${exp ? `<small class="shop-exp">${exp}</small>` : ''}
        ${it.id === 'base' ? '' : `<details class="fold sm"><summary>詳情</summary><small>${it.note}。租到隔年 1/1 零時，到期自動換回原本的小鎮。</small></details>`}</div>${btn}</div>`;
    };
    const itemCard = id => { const it = ITEMS[id], n = invCount(id);
      return `<div class="shop-card item"><span class="shop-ic">${it.icon}</span><div class="shop-info"><b>${it.name}</b><small>${it.desc}</small><small class="shop-exp">佔 ${it.size} 格${n ? `・已有 ${n} 個` : ''}</small></div>
        ${it.soon ? '<button class="btn-pass" disabled>公寓開放後上架</button>' : `<button class="btn-primary" data-item="${id}"><i class="coin"></i>${it.price} 購買</button>`}</div>`; };
    let body = '';
    if (shopTab === 'tool') body = Object.keys(ITEMS).filter(id => ITEMS[id].cat === 'tool').map(itemCard).join('');
    else if (shopTab === 'gift') body = `<p class="label-sm">到鄰居的公寓參訪時送禮。銀家公寓在樂活 Lv5 開放後，禮物就會上架。</p>` + Object.keys(ITEMS).filter(id => ITEMS[id].cat === 'gift').map(itemCard).join('');
    else if (shopTab === 'space') {
      const nb = (v.bagCap - BAG_BASE) / BAG_STEP, maxed = v.bagCap >= BAG_MAX;
      body = `<div class="shop-card item"><span class="shop-ic">🎒</span><div class="shop-info"><b>背包擴充 +${BAG_STEP} 格</b><small>目前 ${v.bagCap} 格，最多 ${BAG_MAX} 格；每次擴充價格會往上加。</small></div>
        ${maxed ? '<button class="btn-pass" disabled>已經最大</button>' : `<button class="btn-primary" id="buy-bag"><i class="coin"></i>${bagPrice(nb)} 擴充</button>`}</div>
        <div class="shop-card item"><span class="shop-ic">🏠</span><div class="shop-info"><b>公寓空間（客廳、儲藏室）</b><small>樂活 Lv5 開放銀家公寓後，可以在這裡買更大的客廳和儲藏室。</small></div><button class="btn-pass" disabled>公寓開放後上架</button></div>`;
    } else body = BGS.map(card).join('');
    sh.innerHTML = `<div class="pz-phead"><h2>🛍️ 商城</h2>${fontBtnHTML()}${xBtn()}</div>
      <div class="shop-top"><span class="shop-coins">我的銀幣 <i class="coin"></i><b>${profile.coins}</b></span><button class="btn-pass shop-bag" id="shop-bag">🎒 背包 ${usedCells(v.bag)}／${v.bagCap}</button></div>
      <div class="wk-tabs shop-tabs">${SHOP_TABS.map(([k, n]) => `<button data-stab="${k}" class="${shopTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${body}
      <div class="row-btns sh-foot"><button class="btn-primary" id="shop-close">回到小鎮</button></div>`;
    bindFontBtn(sh);
    sh.querySelectorAll('[data-stab]').forEach(x => x.addEventListener('click', () => { tick(700, .03); showShop(x.dataset.stab); sh.scrollTop = 0; }));
    sh.querySelector('#shop-bag').addEventListener('click', () => showBag('shop'));
    sh.querySelectorAll('[data-item]').forEach(x => x.addEventListener('click', () => {
      const id = x.dataset.item, it = ITEMS[id];
      if (!confirm(`用 ${it.price} 銀幣買 1 個「${it.name}」？`)) return;
      if (buyItem(id)) showShop();
    }));
    const bb = sh.querySelector('#buy-bag'); if (bb) bb.addEventListener('click', () => {
      const nb = (v.bagCap - BAG_BASE) / BAG_STEP, price = bagPrice(nb);
      if (profile.coins < price) return toast('銀幣不夠喔');
      if (!confirm(`用 ${price} 銀幣把背包擴充到 ${v.bagCap + BAG_STEP} 格？`)) return;
      payCoins(price, 'shop'); v.bagCap += BAG_STEP; P0sync(); Acc.save(profile); refreshCoinsAll(); tick(880, .06);
      toast(`背包變大了！現在有 ${v.bagCap} 格`); showShop();
    });
    sh.querySelectorAll('[data-buy]').forEach(x => x.addEventListener('click', () => {
      const it = BGS.find(y => y.id === x.dataset.buy);
      if (profile.coins < it.price) return toast('銀幣不夠喔');
      if (!confirm(`用 ${it.price} 銀幣租用「${it.name}」背景，到隔年 1/1 零時？`)) return;
      payCoins(it.price, 'shop');
      b.own[it.id] = bgExpire(Acc.today()); b.use = it.id; P0sync(); Acc.save(profile);
      tick(880, .06); AU.speakAs('dong', '換上新背景囉，聖誕快樂！', settings.voice, false);
      showShop(); refreshPlazaBg();
    }));
    sh.querySelectorAll('[data-use]').forEach(x => x.addEventListener('click', () => { b.use = x.dataset.use; Acc.save(profile); tick(700, .04); showShop(); refreshPlazaBg(); }));
    sh.querySelector('#shop-close').addEventListener('click', () => $('ov-result').classList.remove('show'));
    $('ov-result').classList.add('show');
  }
  function refreshPlazaBg() { const im = document.querySelector('#scr-plaza .pz-bg'); if (im) im.src = bgSrc(); refreshCoinsAll(); }


  // ================= v38 背景音樂：12 月播聖誕爵士（登入頁、花市＝lounge；小鎮＝lobby），麻將茶館維持原本的合成音樂 =================
  const BGM_SRC = { lobby: 'assets/bgm/xmas_lobby.mp3', lounge: 'assets/bgm/xmas_lounge.mp3' };
  const SCENE_TRACK = { login: 'lounge', plaza: 'lobby', m3: 'lounge' };
  const isXmas = () => new Date().getMonth() === 11;
  const synth = { start: AU.bgm.start.bind(AU.bgm), stop: AU.bgm.stop.bind(AU.bgm), duck: AU.bgm.duck.bind(AU.bgm) };
  const trk = {
    els: [], key: null, vol: 0.5, duckMul: 1, duckT: null, blocked: false,
    setVol(a, v) { try { a.volume = Math.max(0, Math.min(1, v)); } catch (e) {} },
    fade(a, to, ms, done) {
      clearInterval(a._f); const from = a.volume, n = Math.max(1, Math.round(ms / 50)); let i = 0;
      a._f = setInterval(() => { i++; this.setVol(a, from + (to - from) * i / n); if (i >= n) { clearInterval(a._f); done && done(); } }, 50);
    },
    target() { return this.vol * this.duckMul; },
    spawn() {
      const a = new Audio(BGM_SRC[this.key]); a.preload = 'auto'; this.setVol(a, 0);
      a.addEventListener('loadedmetadata', () => { try { if (a.currentTime < 0.7) a.currentTime = 0.75; } catch (e) {} }, { once: true });
      a.addEventListener('timeupdate', () => {   // 結尾前 6.5 秒接下一輪，交叉淡入淡出，聽起來不中斷
        if (!a._next && a.duration && a.currentTime > a.duration - 6.5 && this.els.includes(a)) { a._next = 1; this.spawn(); this.out(a, 3000); }
      });
      this.els.push(a);
      const p = a.play(); if (p && p.catch) p.catch(() => { this.blocked = true; });
      this.fade(a, this.target(), 1500);
    },
    out(a, ms) { this.els = this.els.filter(x => x !== a); this.fade(a, 0, ms, () => { try { a.pause(); a.src = ''; } catch (e) {} }); },
    play(k) { if (this.key === k && this.els.length && !this.blocked) return; this.els.slice().forEach(a => this.out(a, 900)); this.key = k; this.blocked = false; this.spawn(); },
    stop() { this.key = null; this.els.slice().forEach(a => this.out(a, 800)); },
    duck(sec) { this.duckMul = 0.35; this.els.forEach(a => this.fade(a, this.target(), 200)); clearTimeout(this.duckT); this.duckT = setTimeout(() => { this.duckMul = 1; this.els.forEach(a => this.fade(a, this.target(), 900)); }, sec * 1000); },
  };
  let musicScene = 'login';
  function syncMusic() {
    if (!settings.bgm) { trk.stop(); synth.stop(); return; }
    const k = isXmas() && SCENE_TRACK[musicScene];
    if (k) { synth.stop(); trk.play(k); } else { trk.stop(); synth.start(); }
  }
  function setScene(sc) { musicScene = sc; syncMusic(); }
  AU.bgm.start = () => syncMusic();
  AU.bgm.stop = () => { trk.stop(); synth.stop(); };
  AU.bgm.duck = sec => { synth.duck(sec); trk.duck(sec || 2.5); };
  // 瀏覽器規定要先點一下畫面才能出聲：第一次點擊時補播
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (trk.blocked || (settings.bgm && musicScene === 'login' && !trk.els.length && isXmas())) syncMusic(); }, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) trk.els.forEach(a => a.pause()); else trk.els.forEach(a => { const p = a.play(); p && p.catch && p.catch(() => {}); }); });

  // ================= v39 錯誤自動回報與結算保險 =================
  const errLog = []; let errSent = 0;
  function reportErr(e, where) {
    const msg = (e && (e.message || e.reason && e.reason.message)) || String(e), stack = ((e && e.stack) || (e && e.reason && e.reason.stack) || '').split('\n').slice(0, 6).join(' | ');
    const st = `${where || ''}｜mode=${ui.mode}｜wall=${game.wall ? game.wall.length : '-'}｜declared=${ui.declared}｜land=${document.body.classList.contains('land')}｜force=${document.documentElement.classList.contains('force-land')}｜${innerWidth}x${innerHeight}｜${navigator.userAgent.slice(0, 120)}`;
    errLog.unshift({ t: Date.now(), msg, stack, st }); errLog.length = Math.min(errLog.length, 10);
    console.error('[銀家錯誤]', where, e);
    if (profile && errSent < 3 && Acc.submitReport) { errSent++; Acc.submitReport({ cat: '系統自動回報', text: `${msg}`.slice(0, 300), nickname: profile.nickname, playerId: profile.playerId, ctx: (st + '｜' + stack).slice(0, 1500) }).catch(() => {}); }
  }
  window.addEventListener('error', ev => reportErr(ev.error || ev.message, 'window'));
  window.addEventListener('unhandledrejection', ev => reportErr(ev.reason, 'promise'));
  function showResultFallback(r) {
    const sh = $('result-sheet'); sh.classList.remove('pz-panel');
    const won = r && r.type === 'win', me = won && r.seat === 0;
    sh.innerHTML = `<h2>${me ? '🎉 你胡牌了！' : won ? `${game.players[r.seat].name}胡牌` : '😌 流局'}</h2>
      <p style="text-align:center">這局結束了（結算畫面出了點小狀況，已自動回報給客服）。</p>
      <div class="row-btns end-btns"><button class="btn-pass" id="fb-leave">離開牌桌</button><button class="btn-primary" id="fb-next">再來一局 ▶</button></div>`;
    $('ov-result').classList.add('show');
    sh.querySelector('#fb-next').onclick = () => { $('ov-result').classList.remove('show'); running = false; startRound(); };
    sh.querySelector('#fb-leave').onclick = () => { $('ov-result').classList.remove('show'); ui.match = null; running = false; showExit(); };
  }

  setInterval(() => {
    if (MPON || !ui.roundEnded || !ui.roundEndAt || Date.now() - ui.roundEndAt < 9000) return;
    const busy = ['ov-result', 'redpack', 'ov-settings', 'ov-lvup'].some(id => { const e = $(id); return e && e.classList.contains('show'); });
    if (!busy && !ui.resultShown) { ui.resultShown = true; reportErr(new Error('結算沒有出現'), 'watchdog'); showResultFallback({ type: 'draw' }); }
  }, 3000);

  // ================= v56 牌桌左上「← 上一層」：自己玩回麻將茶館、多人連線回茶館大廳 =================
  function tableBack() {
    if (!profile) return;
    const midRound = running && !ui.roundEnded && game.wall.length;
    if (MPON) {
      if (midRound && !confirm('這一局會由電腦幫你打完，輸贏照算。確定回茶館大廳嗎？')) return;
      try { Promise.resolve(window.YJMP.leaveGame && window.YJMP.leaveGame()).then(() => { if (!document.querySelector('#scr-hall.show')) window.YJMP.openHall(); }); } catch (e) {}
      return;
    }
    if (midRound && !confirm('這一局還沒打完，離開的話這局不算。確定回麻將茶館嗎？')) return;
    if (running || game.wall.length) {
      game.abort(); roundGen++; running = false; ui.roundEnded = true; ui.match = null; stopTimer();
      ui.resolveTurn = null; ui.resolveClaim = null; ui.mode = 'idle'; ui.autoPlay = false; game.wall.length = 0;
    }
    ['ov-settings', 'ov-claim', 'ov-result', 'redpack', 'stage'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    soloMode = false; tick(700, .04); render(); showMjHome();
  }
  // ================= v41 點銀家 logo 回樂活小鎮 =================
  function goHome() {
    if (!profile) return;
    if (document.querySelector('#scr-m3.show, #scr-go.show, #scr-xq.show')) return;   // 花市、五子棋自己處理（回小鎮）
    const midRound = running && !ui.roundEnded && game.wall.length;
    if (MPON) {
      if (midRound && !confirm('這一局會由電腦幫你打完，輸贏照算。確定回樂活小鎮嗎？')) return;
      try { window.YJMP.leaveGame && window.YJMP.leaveGame(); } catch (e) {}
    } else if (midRound && !confirm('這一局還沒打完，離開的話這局不算。確定回樂活小鎮嗎？')) return;
    if (running || game.wall.length) {
      game.abort(); roundGen++; running = false; ui.roundEnded = true; ui.match = null; stopTimer();
      ui.resolveTurn = null; ui.resolveClaim = null; ui.mode = 'idle'; ui.autoPlay = false; game.wall.length = 0;
    }
    if (!MPON && document.querySelector('#scr-hall.show') && window.YJMP) { try { window.YJMP.closeHall(); } catch (e) {} }
    ['ov-settings', 'ov-claim', 'ov-result', 'redpack', 'stage', 'ov-report', 'ov-guide'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    ['scr-mjhome', 'scr-hall', 'scr-academy', 'scr-exit'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    tick(700, .04); showPlaza();
  }
  document.addEventListener('click', e => { const l = e.target.closest && e.target.closest('.home-logo'); if (l && l.id !== 'm3-logo') { e.preventDefault(); goHome(); } });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('home-logo') && e.target.id !== 'm3-logo') goHome(); });

  // ================= v18：平台首頁（銀家樂活小鎮）＋麻將首頁＋本週任務 =================
  const SITE_DAILY = 'https://peacesu.github.io/ltc-daily/', SITE_MAP = 'https://peacesu.github.io/ltc-map/';
  const mkScreen = (id, cls) => { let s = $(id); if (!s) { s = document.createElement('section'); s.id = id; s.className = cls; document.body.appendChild(s); } return s; };
  let soloMode = false;   // 在「自己玩」設定頁（牌桌畫面的大廳）
  // ---------- 平台首頁 ----------
  function showPlaza() {
    leaveMjOrient(); setScene('plaza');
    const s = mkScreen('scr-plaza', 'plaza-screen');
    ['scr-mjhome', 'scr-hall'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    const p = profile;
    s.innerHTML = `<div class="pz-top"><img class="pz-icon" src="assets/icon-192.png" alt="銀家 EnJoy">
        <div class="pz-mid">${isStandalone() ? '' : '<button class="pz-inst" id="pz-inst">📲 加到桌面</button>'}</div>
        <button class="pz-me" id="pz-me" aria-label="玩家資料"><span class="pz-nmw"><span class="pz-nm"></span><span class="pz-lv">${lvChipHTML()}</span><span class="pz-coins"><i class="coin"></i>${p.coins}</span></span><img src="assets/av${settings.avatar}.webp" alt=""></button></div>
      <div class="pz-scroll" id="pz-scroll"><div class="pz-stage" id="pz-stage">
        <img class="pz-bg" src="${bgSrc()}" alt="銀家樂活小鎮">
        <button class="pz-hot hot-mj" data-go="mj" aria-label="進入麻將茶館"></button>
        <button class="pz-hot hot-match" data-go="match" aria-label="消消樂坊"></button>
        <button class="pz-hot hot-xq" data-go="xq" aria-label="榕樹象棋"></button>
        <button class="pz-hot hot-go" data-go="go" aria-label="五子棋室"></button>
        <button class="pz-hot hot-daily" data-go="daily" aria-label="長照日報"></button>
        <button class="pz-hot hot-map" data-go="map" aria-label="長照地圖"></button>
        <img class="pz-snow" src="assets/snowman.webp" alt="">
        <button class="pz-fig" data-go="me" aria-label="我的造型"><img src="${myFigSrc()}" alt=""></button>
      </div></div>
      <nav class="pz-bar">
        <button data-go="apt" class="off"><span>🏠</span>公寓</button>
        <button data-go="week"><span>📅</span>任務</button>
        <button data-go="guild" class="off"><span>👥</span>公會</button>
        <button data-go="rank"><span>🏆</span>排行</button>
        <button data-go="shop"><span>🛍️</span>商店</button></nav>`;
    s.querySelector('.pz-nm').textContent = p.nickname; refreshLvChip();
    const go = k => {
      tick(640, .05);
      if (k === 'mj') return openMahjong();
      if (k === 'daily') return window.open(SITE_DAILY, '_blank', 'noopener');
      if (k === 'map') return window.open(SITE_MAP, '_blank', 'noopener');
      if (k === 'match') return openFlower();
      if (k === 'go') return openGomoku();
      if (k === 'xq') return openXiangqi();
      if (k === 'shop') return showShop();
      if (k === 'apt' || k === 'guild') { toast('即將開放，敬請期待'); return say('這裡即將開放，敬請期待'); }
      if (k === 'week') return showWeekly();
      if (k === 'rank') return showRecords('lb');
      if (k === 'me') return editLook();
    };
    s.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

    s.querySelector('#pz-me').addEventListener('click', () => showSettings('platform'));
    const ib = s.querySelector('#pz-inst'); if (ib) ib.addEventListener('click', installApp);
    s.classList.add('show');
    setTimeout(checkNewbie, 600);
    setTimeout(() => { if (!document.querySelector('.overlay.show, .ov-block.show, .ov-guide.show, .ov-lvup.show') && $('scr-plaza').classList.contains('show')) showSignCard(); }, 1700);
    // 預設把麻將茶館和自己的角色放在畫面中間
    requestAnimationFrame(() => { const sc = $('pz-scroll'), st = $('pz-stage'); if (sc && st) sc.scrollLeft = Math.max(0, st.offsetWidth * (sc.clientWidth < 700 ? 0.53 : 0.45) - sc.clientWidth / 2); });
  }
  function editLook() {
    const look = profile.look && profile.look.g ? Object.assign({}, profile.look) : AV.lookOf(profile.avatar);
    Object.assign(draft, { provider: profile.provider, avatar: profile.avatar, nickname: profile.nickname, step: 3, edit: true, look, studio: true, tab: 'face', note: '' });
    $('scr-create').classList.add('show'); renderCreate();
    say('換個造型吧');
  }

  // ---------- Avatar 造型工作室 ----------
  // ---------- v31 造型篩選與照片推薦 ----------
  const AV_FILTERS = [
    { k: 'nohat', t: '🙆 不戴帽', f: p => !p.head }, { k: 'hat', t: '🧢 戴帽子', f: p => p.head > 0 },
    { k: 'gray', t: '👴 灰白髮', f: p => p.color >= 5 }, { k: 'glasses', t: '👓 戴眼鏡', f: p => p.deco === 1 },
    { k: 'shades', t: '🕶️ 墨鏡', f: p => p.deco === 2 }, { k: 'beard', t: '🧔 有鬍子', g: 'm', f: p => p.deco === 3 || p.deco === 4 },
    { k: 'skirt', t: '👗 穿裙子', g: 'f', f: p => p.bottom === 3 || p.bottom === 4 },
  ];
  function avList() {
    const fl = (draft.flt || []).map(k => AV_FILTERS.find(f => f.k === k)).filter(Boolean);
    return Object.keys(CHARS).filter(id => id.slice(-1) === draft.look.g && fl.every(f => f.f(AV.PRESETS[id])));
  }
  function renderReco(box) {
    const g = draft.look.g, cur = draft.avatar, list = draft.reco || [cur];
    box.innerHTML = `<h2>📷 最像你的造型</h2>
      ${draft.note ? `<p class="st-note">${draft.note}</p>` : ''}
      <div class="create-preview"><img src="assets/body${cur}.webp" alt=""><p>${CHARS[cur]}${cur === list[0] ? '　⭐ 最推薦' : ''}</p></div>
      <p class="av-or">其他也很像你的造型（點一下看看）</p>
      <div class="av-pick reco">${list.map((id, i) => `<button class="${cur === id ? 'on' : ''}" data-reco="${id}"><img src="assets/av${id}.webp" alt="${CHARS[id]}"><small>${i === 0 ? '⭐ ' : ''}${CHARS[id]}</small></button>`).join('')}</div>
      <button class="btn-primary btn-big" id="rc-ok">就用這個 ▶</button>
      <div class="row-btns rc-more"><button class="btn-pass" id="rc-diy">🎨 自己微調</button><button class="btn-pass" id="rc-all">📋 看全部造型</button><button class="btn-pass" id="rc-again">📷 換張照片</button></div>`;
    box.querySelectorAll('[data-reco]').forEach(b => b.addEventListener('click', () => { draft.avatar = b.dataset.reco; tick(700, .04); renderReco(box); }));
    box.querySelector('#rc-ok').addEventListener('click', () => {
      draft.recoView = false; draft.look = Object.assign(AV.lookOf(draft.avatar), { hp: draft.avatar });
      if (draft.edit) { draft.step = 3; renderCreate(); say('這樣搭配好看'); return; }
      draft.step = 2; renderCreate(); say('幫自己取個暱稱');
    });
    box.querySelector('#rc-diy').addEventListener('click', () => { draft.recoView = false; draft.look.hp = draft.avatar; draft.studio = true; draft.tab = 'face'; draft.last = null; renderCreate(); });
    box.querySelector('#rc-all').addEventListener('click', () => { draft.recoView = false; draft.step = 1; draft.look = Object.assign(AV.lookOf(draft.avatar), { hp: draft.avatar }); renderCreate(); });
    box.querySelector('#rc-again').addEventListener('click', () => { draft.recoView = false; draft.step = 1; renderCreate(); const c = $('create-card').querySelector('#c-cam-in'); AV.preload(); c && c.click(); });
  }
  function bindPhoto(box) {
    const run = async file => {
      if (!file) return;
      const g = draft.look.g;
      box.querySelector('.av-ways').innerHTML = '<div class="av-busy"><span class="spin"></span>正在看你的照片…<br><small>🔒 照片只在這支手機上分析，不會上傳、也不會保存</small></div>';
      try {
        const r = await AV.analyze(file, g);
        const look = Object.assign({}, draft.look, { custom: true });
        ['face', 'hair', 'color', 'head', 'deco'].forEach(k => { look[k] = r[k]; });
        if (r.top) look.top = r.top;
        draft.look = look; draft.reco = AV.rank(look).slice(0, 6).map(x => x.id); look.hp = draft.reco[0]; draft.avatar = look.hp;
        const parts = [AV.name('face', g, look.face), AV.name('hair', g, look.hair), AV.name('color', g, look.color)];
        if (look.head) parts.push(AV.name('head', g, look.head)); if (look.deco) parts.push(AV.name('deco', g, look.deco));
        draft.note = `📷 從照片看出：${parts.join('、')}${r.rough ? '（照片不夠清楚，結果僅供參考）' : ''}`;
        draft.recoView = true; draft.studio = false; tick(880, .05); renderCreate();
        say('幫你找到最像的造型了，看看喜不喜歡');
      } catch (e) {
        toast(e.message || '分析失敗，請換一張照片'); renderCreate();
      }
    };
    [['c-cam', 'c-cam-in'], ['c-up', 'c-up-in']].forEach(([b, i]) => {
      const btn = box.querySelector('#' + b), inp = box.querySelector('#' + i); if (!btn) return;
      btn.addEventListener('click', () => { AV.preload(); inp.click(); });
      inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.value = ''; run(f); });
    });
    const diy = box.querySelector('#c-diy');
    if (diy) diy.addEventListener('click', () => { draft.studio = true; draft.tab = 'face'; draft.note = ''; renderCreate(); });
  }

  function renderStudio(box) {
    const L = draft.look, g = L.g, lay = AV.layout(L, draft.last); L.hp = lay.head; draft.avatar = lay.head;
    const sh = AV.shown(L, lay);
    // 頭部是整組換：其他頭部部件跟著畫面同步（保留剛選的那一項）；換上衣時道具也同步
    const diff = AV.CATS.filter(c => (sh[c.k] || 0) !== (L[c.k] || 0));
    const cat = AV.CATS.find(c => c.k === draft.tab) || AV.CATS[0];
    const optional = { head: '不戴', deco: '不要', prop: '不帶' };
    const opts = [];
    if (optional[cat.k]) opts.push(`<button class="st-opt ${!L[cat.k] ? 'on' : ''}" data-v="0"><span class="st-none">∅</span><small>${optional[cat.k]}</small></button>`);
    for (let n = 1; n <= AV.count(cat.k); n++) opts.push(`<button class="st-opt ${L[cat.k] === n ? 'on' : ''}" data-v="${n}"><img src="${AV.icon(cat.k, g, n)}" alt=""><small>${AV.name(cat.k, g, n)}</small></button>`);
    const chosen = AV.CATS.map(c => L[c.k] ? `<button class="st-chip ${c.k === cat.k ? 'on' : ''}" data-tab="${c.k}" title="${c.t}"><img src="${AV.icon(c.k, g, L[c.k])}" alt="${c.t}"></button>` : `<button class="st-chip empty ${c.k === cat.k ? 'on' : ''}" data-tab="${c.k}">${c.t.slice(0, 2)}</button>`).join('');
    box.innerHTML = `${draft.edit ? `<div class="acad-head st-head"><img class="home-logo acad-logo" id="st-logo" src="assets/icon-192.png" alt="回樂活小鎮" role="button" tabindex="0"><button class="btn-pass acad-back" id="st-top-back">← 樂活小鎮</button><h2>🎨 我的造型</h2></div>` : '<h2>🎨 我的造型</h2>'}
      ${draft.note ? `<p class="st-note">${draft.note}</p>` : ''}
      <div class="st-top">
        <div class="st-fig"><img id="st-img" src="assets/fig${lay.head}.webp" alt="造型預覽"><small>${CHARS[lay.head]}${diff.length ? '・和你選的不同：' + diff.map(c => c.t).join('、') : '・✅ 完全符合'}</small></div>
        <div class="st-side">
          <div class="st-gender"><button data-g="m" class="${g === 'm' ? 'on' : ''}">👨 男生</button><button data-g="f" class="${g === 'f' ? 'on' : ''}">👩 女生</button></div>
          <div class="st-chips">${chosen}</div>
          <button class="st-photo" id="st-photo">📷 用照片重新分析</button>
        </div>
      </div>
      <div class="st-tabs">${AV.CATS.map(c => `<button data-tab="${c.k}" class="${c.k === cat.k ? 'on' : ''}">${c.t}</button>`).join('')}</div>
      <div class="st-grid ${cat.k === 'color' ? 'four' : ''}">${opts.join('')}</div>
      <p class="st-hint">💡 人物會換成同性別 24 款公仔中最像你搭配的一款，你剛選的那一項一定會出現；其他不同的地方會寫在人物下方。</p>
      <div class="row-btns"><button class="btn-pass" id="st-back">◀ ${draft.edit ? '取消' : '返回'}</button><button class="btn-primary btn-big" id="st-done">完成搭配 ▶</button></div>`;
    AV.compose(lay).then(u => { const im = box.querySelector('#st-img'); if (im) im.src = u; }).catch(() => { });
    box.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { draft.tab = b.dataset.tab; renderStudio(box); }));
    box.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { if (L.g === b.dataset.g) return; L.g = b.dataset.g; L.custom = true; tick(700, .04); renderStudio(box); }));
    box.querySelectorAll('.st-opt').forEach(b => b.addEventListener('click', () => {
      L[cat.k] = +b.dataset.v; L.custom = true; draft.last = cat.k; draft.note = ''; tick(760, .04);
      renderStudio(box);
    }));
    box.querySelector('#st-photo').addEventListener('click', () => { draft.studio = false; draft.step = 1; renderCreate(); const c = $('create-card').querySelector('#c-cam-in'); AV.preload(); c && c.click(); });
    ['#st-logo', '#st-top-back'].forEach(q => { const x = box.querySelector(q); if (x) x.addEventListener('click', e => { e.stopPropagation(); box.querySelector('#st-back').click(); }); });
    box.querySelector('#st-back').addEventListener('click', () => {
      if (draft.edit) { draft.edit = false; draft.studio = false; $('scr-create').classList.remove('show'); showPlaza(); return; }
      draft.studio = false; renderCreate();
    });
    box.querySelector('#st-done').addEventListener('click', () => {
      draft.studio = false; L.custom = true; L.hp = AV.layout(L, draft.last).head; draft.avatar = L.hp; draft.last = null;
      if (draft.edit) { draft.step = 3; renderCreate(); say('這樣搭配好看'); return; }
      draft.step = 2; renderCreate(); say('幫自己取個暱稱');
    });
  }
  // ---------- 麻將首頁 ----------
  function openMahjong() {
    enterMjOrient(); setScene('mj');
    if (profile && nb().intro && !store.get('tut')) store.set('tut', true);
    $('scr-plaza') && $('scr-plaza').classList.remove('show');
    showMjHome();
    if (profile && store.get('tut', false)) { const aid = Acc.grantAid(profile); if (aid) { P0sync(); Acc.save(profile); setTimeout(() => { toast(`🎁 今天第一次銀幣不到 300，幫你補滿到 300（+${aid}）`); say('銀幣幫你補到三百了，慢慢玩'); }, 900); } }
    if (!store.get('tut', false)) showTutorial(0);
    else say(`歡迎來到麻將茶館`);
  }
  function showMjHome() {
    soloMode = false;
    const s = mkScreen('scr-mjhome', 'mjhome-screen');
    const p = profile, st = p.stats, wk = curWeekly();
    const tasks = weeklyTasks();
    s.innerHTML = `<div class="mh-top"><img class="home-logo" src="assets/icon-192.png" alt="回樂活小鎮" title="回樂活小鎮" role="button" tabindex="0"><button class="icon-btn" id="mh-back">← 樂活小鎮</button><h2>🀄 麻將茶館</h2><button class="icon-btn" id="mh-set">⚙ 麻將設定</button></div>
      <div class="mh-card mh-me"><img class="avatar lg" src="assets/av${settings.avatar}.webp" alt="">
        <div class="mh-id"><b class="mh-nick"></b><small>玩家編號 ${esc(p.playerId)}</small><span class="mh-coin"><i class="coin"></i>${p.coins} 銀幣</span></div>
        <div class="mh-stats"><div><b>${st.rounds}</b>局數</div><div><b>${pct(st.wins, st.rounds)}</b>勝率</div><div><b>${Object.keys(p.badges).length}/${BADGES.length}</b>勳章</div><div><b id="mh-rank">—</b>本月排名</div></div>
        <div class="mh-links"><button id="mh-rec">📒 我的紀錄</button><button id="mh-lb">🏆 排行榜</button></div></div>
      <div class="mh-play"><button class="mh-big together" id="mh-mp"><b>一起玩</b><small>${window.YJMP && window.YJMP.available() ? '麻將館多人連線・開桌或入座' : '用 LINE 或 Google 登入後就能和真人打'}</small></button>
        <button class="mh-big solo" id="mh-solo"><b>自己玩</b><small>和電腦練習・單局／一圈／擂台</small></button></div>
      <div class="mh-card mh-week"><div class="mh-h">📅 本週任務 <small>${wk.wk.replace('-W', ' 年第 ')} 週・每週一更新</small></div>
        ${tasks.map(t => { const n = Math.min(t.need, wk.prog[t.id] || 0), done = !!wk.done[t.id]; return `<div class="wk-row ${done ? 'done' : ''}"><span class="wk-lv lv${t.lv}">${['', '易', '中', '難'][t.lv]}</span><span class="wk-txt">${t.text}</span><span class="wk-bar"><i style="width:${Math.round(n / t.need * 100)}%"></i></span><span class="wk-n">${done ? '🏅 完成' : `${n}/${t.need}`}</span><span class="wk-pz">+${WK_PRIZE[t.lv]}</span></div>`; }).join('')}
        <p class="label-sm">全部完成再送 ${WK_ALL} 銀幣，並獲得「週任務達人」勳章。單機、多人都會累計。</p></div>
      <div class="mh-row2"><button class="mh-card mh-quiz" id="mh-quiz"><span class="dc-ic">題</span><span><b>每日一題</b><small>${quizDoneToday() ? (p.quiz.ok ? '✅ 今天答對了' : '明天再來') : `${QUIZ_LV[quizLevel()].name}｜答對 +${QUIZ_LV[quizLevel()].prize}`}</small></span></button>
        <button class="mh-card mh-acad" id="mh-acad"><span class="dc-ic g">學</span><span><b>麻將學堂</b><small>大東哥、小如姐教你打</small></span></button></div>`;
    s.querySelector('.mh-nick').textContent = p.nickname;
    s.querySelector('#mh-back').addEventListener('click', () => { s.classList.remove('show'); showPlaza(); });
    s.querySelector('#mh-set').addEventListener('click', () => showSettings('mj'));
    s.querySelector('#mh-rec').addEventListener('click', () => showRecords('sum'));
    s.querySelector('#mh-lb').addEventListener('click', () => showRecords('lb'));
    s.querySelector('#mh-mp').addEventListener('click', () => { if (profile) nb().hall = nb().hall || Date.now(); if (window.YJMP && window.YJMP.available()) { s.classList.remove('show'); window.YJMP.openHall(); } else window.YJMP && window.YJMP.openHall(); });
    s.querySelector('#mh-solo').addEventListener('click', () => { s.classList.remove('show'); soloMode = true; render(); say('自己玩，先選模式和籌碼，再按快速入桌'); });
    s.querySelector('#mh-quiz').addEventListener('click', openDaily);
    s.querySelector('#mh-acad').addEventListener('click', openAcademy);
    s.classList.add('show');
    Acc.leaderboard(p).then(({ rows }) => {
      const ym = Acc.today().slice(0, 7);
      const ranked = rows.filter(r => r.ym === ym && (r.mWins > 0 || r.me)).sort((a, b) => b.mWins - a.mWins);
      const i = ranked.findIndex(r => r.me); const e = $('mh-rank'); if (e) e.textContent = i >= 0 && ranked[i].mWins > 0 ? `第 ${i + 1}` : '—';
    }).catch(() => { });
  }
  // ---------- 本週任務 ----------
  const WK_PRIZE = { 1: 30, 2: 60, 3: 100 }; let WK_ALL = 100;
  // v21 後台營運設定（config/game）：週任務獎勵、停用任務、指定任務、活動加倍
  function applyGameCfg() {
    const c = Acc.gameCfg ? Acc.gameCfg() : {}, mul = Acc.eventMul ? Acc.eventMul() : 1, wp = c.wkPrize || {};
    const n = (v, d) => { v = Math.round(+v); return Number.isFinite(v) && v >= 0 && v <= 2000 ? v : d; };
    WK_PRIZE[1] = Math.round(n(wp[1], 30) * mul); WK_PRIZE[2] = Math.round(n(wp[2], 60) * mul); WK_PRIZE[3] = Math.round(n(wp[3], 100) * mul);
    WK_ALL = Math.round(n(c.wkAll, 100) * mul);
  }
  const WEEKLY_POOL = [
    { id: 'win5', lv: 1, text: '胡牌 5 次', need: 5, hit: (r, c) => c.iWon },
    { id: 'self2', lv: 1, text: '自摸 2 次', need: 2, hit: (r, c) => c.iWon && r.selfDraw },
    { id: 'rounds10', lv: 1, text: '打滿 10 局', need: 10, hit: () => true },
    { id: 'win8', lv: 2, text: '胡牌 8 次', need: 8, hit: (r, c) => c.iWon },
    { id: 'self4', lv: 2, text: '自摸 4 次', need: 4, hit: (r, c) => c.iWon && r.selfDraw },
    { id: 'menqing2', lv: 2, text: '門清胡牌 2 次', need: 2, hit: (r, c) => c.iWon && has(r, /門清/) },
    { id: 'pong1', lv: 2, text: '胡一次碰碰胡', need: 1, hit: (r, c) => c.iWon && has(r, /碰碰胡/) },
    { id: 'hun1', lv: 2, text: '胡一次混一色', need: 1, hit: (r, c) => c.iWon && has(r, /混一色/) },
    { id: 'dragon2', lv: 2, text: '胡牌時有中發白刻子 2 次', need: 2, hit: (r, c) => c.iWon && has(r, /中刻|發刻|白刻|三元/) },
    { id: 'nodeal5', lv: 2, text: '連續 5 局不放槍', need: 5, hit: (r, c) => c.kind !== 'deal', reset: (r, c) => c.kind === 'deal' },
    { id: 'mp3', lv: 2, text: '在茶館大廳和真人打 3 局', need: 3, hit: (r, c) => c.mp },
    { id: 'qing1', lv: 3, text: '胡一次清一色', need: 1, hit: (r, c) => c.iWon && has(r, /清一色|字一色/) },
    { id: 'tai5', lv: 3, text: '胡一把 5 台以上', need: 1, hit: (r, c) => c.iWon && c.myTai >= 5 },
    { id: 'win12', lv: 3, text: '胡牌 12 次', need: 12, hit: (r, c) => c.iWon },
    // 消消樂坊（c.m3 才會累計；麻將局不算）
    { id: 'm3clr3', lv: 1, m3: true, text: '消消樂坊過 3 關', need: 3, hit: (r, c) => true },
    { id: 'm3star2', lv: 2, m3: true, text: '消消樂坊拿 2 次三顆星', need: 2, hit: (r, c) => c.stars >= 3 },
    { id: 'm3clr8', lv: 3, m3: true, text: '消消樂坊過 8 關', need: 8, hit: (r, c) => true },
  ];
  function isoWeek(d = new Date()) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`;
  }
  function weeklyTasks(wk = isoWeek()) {
    const gc = Acc.gameCfg ? Acc.gameCfg() : {};
    if (gc.wkPick && gc.wkPick.wk === wk && Array.isArray(gc.wkPick.ids)) {   // 後台指定本週任務
      const L = gc.wkPick.ids.map(id => WEEKLY_POOL.find(t => t.id === id)).filter(Boolean).slice(0, 5);
      if (L.length >= 1) return L;
    }
    const OFF = Array.isArray(gc.wkOff) ? gc.wkOff : [];
    // 全站同一週同一組任務：2～5 個（易 1–2、中 1–2、難 0–1）
    let h = 0; for (const ch of wk) h = (h * 131 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { h = (h * 1103515245 + 12345) >>> 0; return h / 4294967296; };
    const pickN = (lv, n) => { const pool = WEEKLY_POOL.filter(t => t.lv === lv && !OFF.includes(t.id)).slice(); const out = []; while (n-- > 0 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]); return out; };
    const n = 2 + Math.floor(rnd() * 4);   // 2..5
    const e = Math.min(2, Math.max(1, Math.round(n / 2))), hard = n >= 4 ? 1 : 0, mid = Math.max(0, n - e - hard);
    const MJ = WEEKLY_POOL.filter(t => t.m3); WEEKLY_POOL.splice(0, WEEKLY_POOL.length, ...WEEKLY_POOL.filter(t => !t.m3));
    let list; try { list = pickN(1, e).concat(pickN(2, mid), pickN(3, hard)); } finally { WEEKLY_POOL.push(...MJ); }
    // 每週固定一個消消樂坊任務
    const m3s = MJ.filter(t => !OFF.includes(t.id)); if (m3s.length) list.push(m3s[Math.floor(rnd() * m3s.length)]);
    // 同類（例如胡牌 5 與 8）不重複
    return list.filter((t, i) => !list.slice(0, i).some(x => x.id.replace(/\d+/, '') === t.id.replace(/\d+/, '')));
  }
  function curWeekly() {
    const w = profile.weekly = profile.weekly && typeof profile.weekly === 'object' ? profile.weekly : {};
    const wk = isoWeek();
    if (w.wk !== wk) Object.assign(w, { wk, prog: {}, done: {}, all: false, total: w.total || 0 });
    return w;
  }
  function weeklyProgress(r, c) {
    if (!profile) return '';
    const w = curWeekly(), tasks = weeklyTasks(w.wk);
    let html = '', doneNow = [];
    for (const t of tasks) {
      if (w.done[t.id]) continue;
      if (!!t.m3 !== !!c.m3) continue;   // 花市任務只算花市，麻將任務只算麻將
      if (t.reset && t.reset(r, c)) { w.prog[t.id] = 0; continue; }
      if (!t.hit(r, c)) continue;
      w.prog[t.id] = (w.prog[t.id] || 0) + 1;
      if (w.prog[t.id] >= t.need) {
        w.done[t.id] = true; w.total = (w.total || 0) + 1; doneNow.push(t); addXP(30, false);
        Acc.grant(profile, WK_PRIZE[t.lv], 'mission'); Acc.logMission(profile, '本週任務：' + t.text, WK_PRIZE[t.lv]);
        html += `<p class="mission-note done">🏅 完成本週任務「${t.text}」 <i class="coin"></i>+${WK_PRIZE[t.lv]}</p>`;
      } else html += `<p class="mission-note">📅 本週任務「${t.text}」 ${w.prog[t.id]}/${t.need}</p>`;
    }
    if (doneNow.length && tasks.every(t => w.done[t.id]) && !w.all) {
      w.all = true; Acc.grant(profile, WK_ALL, 'mission'); Acc.logMission(profile, '本週任務全部完成', WK_ALL);
      const nb = []; tryAward('weekly', nb);
      html += `<p class="mission-note done">🎉 本週任務全部完成！再送 <i class="coin"></i>${WK_ALL}${nb.length ? '，獲得「週任務達人」勳章' : ''}</p>`;
    }
    if (doneNow.length) setTimeout(() => { say(`恭喜完成本週任務，${doneNow.map(t => t.text.replace('消消樂坊', '消消樂')).join('、')}！`, true); toast('🏅 本週任務完成！'); }, 1800);
    return html;
  }
  let wkTab = null;
  function showWeekly(tab) {
    const w = curWeekly(), tasks = weeklyTasks(w.wk);
    const nbOn = nbActive(), fc = curFest();
    const nbClaim = nbOn && /nb-claim/.test(newbieHTML()), fsClaim = fc && /fs-claim|fs-all/.test(festHTML());
    const tabs = [['sign', '每日簽到'], ['week', '本週任務']].concat(nbOn ? [['nb', '新手任務']] : []).concat(fc ? [['fest', '節慶任務']] : []);
    if (tab) wkTab = tab;
    if (!wkTab || !tabs.some(t => t[0] === wkTab)) wkTab = nbClaim ? 'nb' : fsClaim ? 'fest' : 'week';
    const dot = k => (k === 'nb' && nbClaim) || (k === 'fest' && fsClaim) ? '<i class="tab-dot"></i>' : '';
    const body = wkTab === 'sign' ? signHTML()
      : wkTab === 'nb' ? newbieHTML()
      : wkTab === 'fest' ? festHTML()
      : `<p class="wk-head">本週任務　<b>${tasks.filter(t => w.done[t.id]).length}/${tasks.length}</b>　<small>全完成 +${WK_ALL}＋勳章</small></p>
      ${tasks.map(t => { const n = Math.min(t.need, w.prog[t.id] || 0), done = !!w.done[t.id]; return `<div class="wk-row ${done ? 'done' : ''}"><span class="wk-lv lv${t.lv}">${['', '易', '中', '難'][t.lv]}</span><span class="wk-txt">${t.text}</span><span class="wk-bar"><i style="width:${Math.round(n / t.need * 100)}%"></i></span><span class="wk-n">${done ? '🏅 完成' : `${n}/${t.need}`}</span><span class="wk-pz">+${WK_PRIZE[t.lv]}</span></div>`; }).join('')}
      <details class="fold sm"><summary>說明</summary><small>${w.wk.replace('-W', ' 年第 ')} 週・在麻將茶館打牌、在消消樂坊過關都會累計。全部完成再送 ${WK_ALL} 銀幣與「週任務達人」勳章。累計完成 ${w.total || 0} 個週任務。</small></details>`;
    const sh = $('result-sheet'); sh.classList.add('pz-panel');
    sh.innerHTML = `<div class="pz-phead"><h2>📅 任務</h2>${fontBtnHTML()}${xBtn()}</div>
      <div class="wk-tabs">${tabs.map(([k, n]) => `<button data-wt="${k}" class="${wkTab === k ? 'on' : ''}">${n}${dot(k)}</button>`).join('')}</div>
      <div class="wk-body">${body}</div>
      <div class="row-btns sh-foot"><button class="btn-pass" id="wk-close">好了</button><button class="btn-primary" id="wk-go">去打牌</button></div>`;
    bindNewbie(sh, () => showWeekly()); bindFest(sh, () => showWeekly()); bindFontBtn(sh);
    sh.querySelectorAll('[data-wt]').forEach(b => b.addEventListener('click', () => { tick(600, .04); showWeekly(b.dataset.wt); sh.scrollTop = 0; }));
    sh.querySelector('#wk-close').addEventListener('click', () => $('ov-result').classList.remove('show'));
    sh.querySelector('#wk-go').addEventListener('click', () => { $('ov-result').classList.remove('show'); openMahjong(); });
    $('ov-result').classList.add('show');
  }
  // 牌局中的跑馬燈：輪流顯示本週任務進度與小提示
  const TIPS = ['點牌友的對話泡泡可以略過語音', '開啟 AI 輔助，金框就是建議打的牌', '聽牌後可以按「宣告聽牌」，系統自動摸打', '麻將學堂有大東哥、小如姐教你算台'];
  let tickerI = 0;
  setInterval(() => {
    const el = $('ticker'); if (!el || !profile) return;
    const playing = game.wall.length > 0;
    el.classList.toggle('show', playing);
    if (!playing) return;
    const w = curWeekly(), ts = weeklyTasks(w.wk).filter(t => !w.done[t.id]);
    const ev = Acc.activeEvent && Acc.activeEvent();
    const items = (notice ? ['📢 ' + notice.text] : []).concat(ev ? [eventText(ev)] : []).concat(ts.map(t => `📅 本週任務：${t.text}（${Math.min(t.need, w.prog[t.id] || 0)}/${t.need}）完成 +${WK_PRIZE[t.lv]}`)).concat(TIPS.map(t => '💡 ' + t));
    if (!items.length) return;
    el.textContent = items[tickerI++ % items.length];
    el.classList.remove('run'); void el.offsetWidth; el.classList.add('run');
  }, 23000);   // v59：跑馬燈放慢一倍以上（9 秒 → 22 秒跑完一則）

  // ================= 多人連線（麻將館）介面橋接 =================
  AU.NPC.pm = AU.NPC.pm || { name: '牌友', gender: 'm', pitch: 0.95, pitchReal: 1, rate: 1 };
  AU.NPC.pf = AU.NPC.pf || { name: '牌友', gender: 'f', pitch: 1.12, pitchReal: 1, rate: 1 };
  let mpSaved = null;
  function mpCancelPrompt() {
    stopTimer(); $('ov-claim').classList.remove('show');
    ui.resolveTurn = null; ui.resolveClaim = null; ui.claimC = null; ui.selected = null; ui.suggestK = null;
    if (ui.mode === 'myTurn' || ui.mode === 'claim') ui.mode = 'idle';
  }
  if (window.YJBoardMP) window.YJBoardMP.init({
    profile: () => profile, toast,
    sound: k => { if (k === 'no') tick(200, .06); else tick(700, .03); },
    speak: (who, text) => { if (who === 'other') return AU.speakAs('ru', text, settings.voice, false); AU.speakAs(who, text, settings.voice, false); },
    ctx: g => g === 'xq' ? xqCtx() : goCtx(),
    grant: (amt, kind) => { Acc.grant(profile, amt, kind); P0sync(); Acc.save(profile); refreshCoins(); },
    onEnd: (g, win) => chessEnd(win, g === 'xq' ? 10 : 8, 6),
    save: () => { P0sync(); Acc.save(profile); },
    showPlaza: () => showPlaza(),
    playAI: (g, mode) => { if (g === 'go') return openGomoku(); openXiangqi(); if (mode === 'master') setTimeout(() => window.YJXiangqi._masters(), 50); },
  });
  if (window.YJMP) window.YJMP.init({
    profile: () => profile, settings, game, toast, say: (t) => say(t, true), render, dailyLimit, myName: () => NAMES[0],
    home: () => showMjHome(),
    flags: () => ({ assist: !!settings.aiAssist, auto: !!ui.autoPlay }),
    toggleAssist() { settings.aiAssist = !settings.aiAssist; store.set('settings', settings); game.opts.assistOn = settings.aiAssist; say(settings.aiAssist ? 'AI輔助開啟' : 'AI輔助關閉', true); render(); },
    toggleAuto() { ui.autoPlay = !ui.autoPlay; say(ui.autoPlay ? '代打開啟' : '代打關閉', true); },
    mpEnter({ mode }) {
      MPON = true; running = true; ui.match = null; ui.declared = false; ui.mpHuman = {}; ui.mpAuto = {}; ui.mpLines = {};
      mpSaved = { names: NAMES.slice(), av: AVATARS.slice(), npc: Object.assign({}, SEAT_NPC) };
      settings.mode = mode === 'general' ? 'general' : 'senior';
      game.roundNo = 0; game.stats = { discards: 0, claims: 0, readyTurns: 0, hintsUsed: 0 };
      ['ov-result', 'ov-settings', 'scr-exit'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
      if (settings.bgm) AU.bgm.start();
      render();
    },
    mpExit(savedMode) {
      MPON = false; running = false; mpCancelPrompt();
      if (savedMode) settings.mode = savedMode;
      if (mpSaved) { mpSaved.names.forEach((n, i) => { NAMES[i] = n; }); mpSaved.av.forEach((a, i) => { AVATARS[i] = a; }); Object.assign(SEAT_NPC, mpSaved.npc); }
      game.players.forEach((p, i) => { p.human = i === 0; p.seat = i; p.hand = []; p.melds = []; p.river = []; p.flowers = []; p.name = NAMES[i]; if (i) p.coins = 1000; });
      game.wall = []; game.roundNo = 0; game.dealer = 0; game.streak = 0; game.opts.easyTune = undefined; game.opts.difficulty = settings.difficulty;
      ui.lastDiscard = null; ui.turnSeat = null; ui.mpHuman = {}; ui.mpAuto = {};
      $('ov-result').classList.remove('show');
      if (profile) P0sync(); else render();
    },
    mpSeats(list) {
      list.forEach(x => {
        if (x.me) { AVATARS[0] = settings.avatar; return; }
        ui.mpHuman[x.local] = x.human; ui.mpAuto[x.local] = x.auto;
        if (x.human) { AVATARS[x.local] = /^\d\d[mf]$/.test(x.avatar) ? x.avatar : '02m'; SEAT_NPC[x.local] = /f$/.test(x.avatar || '') ? 'pf' : 'pm'; }
        else { AVATARS[x.local] = NPC_AV[x.npc]; SEAT_NPC[x.local] = x.npc; }
        NAMES[x.local] = game.players[x.local].name;
      });
      const me = list.find(x => x.me);
      if (me && me.auto && !ui.autoPlay) { ui.autoPlay = true; toast('剛剛時間到了，先幫你開啟代打（可以按「代打」關掉）'); }
    },
    async mpStage(info) {
      ui.mpLines = {};
      info.forEach(x => { if (!x.me && x.line) ui.mpLines[x.local] = x.line; });
      ui.roundStart = Date.now(); ui.declared = false; ui.tingSaid = {};
      render();
      if (settings.anim) await showStage();
    },
    mpEvent(type, d) { if (type === 'dealt') game.roundNo++; onEvent(type, d); },
    mpTurn(opts) { return io.humanTurn(opts); },
    mpClaim(c) { return io.humanClaim(c); },
    mpCancelPrompt,
    mpBubble(local, text, mine) {
      if (local === 0 || mine) { const b = $('me-bubble'); b.innerHTML = esc(text); b.hidden = false; clearTimeout(meTalk.t); meTalk.t = setTimeout(() => { b.hidden = true; }, 3000); return; }
      bubbles[local] = esc(text); clearTimeout(bubbles['t' + local]);
      bubbles['t' + local] = setTimeout(() => { delete bubbles[local]; render(); }, 3200);
      render();
    },
    mpSettle({ kind, delta, tai }) {
      if (!profile) return;
      const coins = profile.coins + delta + (window.MJ.RULES.JOIN_BONUS || 0);
      signActivity(); festTrack('mj');
      Acc.recordRound(profile, { kind, delta, tai, coins, mode: settings.mode, sec: ui.roundStart ? (Date.now() - ui.roundStart) / 1000 : 0 });
      Acc.save(profile); P0sync();
      toast(`剛剛那一局結算：${delta >= 0 ? '+' : ''}${delta} 銀幣`);
    },
  });

  // ---------- 開局 ----------
  let running = false;
  // v40：開新局一律走這裡。舊的一局如果還卡著（已結束但流程沒收尾），直接作廢、開新局
  let roundGen = 0;
  async function startRound() {
    if (running && !ui.roundEnded) return;
    const gen = ++roundGen;
    running = true; ui.roundEnded = false;
    stopTimer(); ui.resolveTurn = null; ui.resolveClaim = null; ui.claimC = null; ui.mode = 'idle'; ui.declared = false; ui.autoTurnTok = null;
    ['ov-claim', 'ov-result', 'redpack', 'stage'].forEach(id => { const e = $(id); if (e) e.classList.remove('show'); });
    try { await startRoundInner(gen); }
    catch (e) { reportErr(e, 'startRound'); setMsg('出了點問題，請按「再來一局」或「離開牌桌」'); ui.roundEnded = true; }
    finally { if (gen === roundGen) { running = false; render(); } }
  }
  async function startRoundInner(gen) {
    const TUT = ui.match && ui.match.tut;
    if (!TUT && profile && Acc.roundsToday(profile) >= dailyLimit()) { toast(`今天 ${dailyLimit()} 局打完了`); say('今天的局數打完了，明天再來喔'); render(); return; }
    if (!ui.match && settings.matchType !== 'single') {
      if (profile && dailyLimit() - Acc.roundsToday(profile) < 4) { toast('今天剩下的局數不夠打一圈'); return; }
      ui.match = { n: 0, total: [0, 0, 0, 0], startDealer: game.dealer, arena: settings.matchType === 'arena' ? arenaStage() : null };
      if (ui.match.arena != null) { const A = ARENA[ui.match.arena]; toast(`🏮 第 ${ui.match.arena + 1} 關：${A.name}`); say(`節慶擂台第${ui.match.arena + 1}關，${A.name}，${A.fest}。前兩名晉級！`); }
    }
    game.opts.difficulty = TUT ? 'easy' : ui.match && ui.match.arena != null ? ARENA[ui.match.arena].diff : settings.difficulty;
    game.opts.noNpcWin = !!TUT;
    game.opts.rig = TUT && ui.match.n === 3 ? { hand: RIG_HAND, luckyAt: 2 } : null;
    ui.roundStart = Date.now();
    if (settings.bgm) AU.bgm.start();
    if (profile) {
      const got = Acc.grantDaily(profile);
      signIn(got);
      if (got) { addXP(20, false); P0sync(); Acc.save(profile); toast(`今日基本銀幣 +${got}`); say(`新的一天，送你${got}銀幣`); }
    }
    if (!ui.match || ui.match.n === 0) applyStake();
    if (ui.match) { game.dealer = (ui.match.startDealer + ui.match.n) % 4; game.streak = 0; }
    if (!TUT && (!ui.match || ui.match.n === 0)) pickElder();
    render();
    if (TUT) tutTip(ui.match.n);
    if (settings.anim) await showStage();
    if (gen !== roundGen) return;   // 開局動畫期間玩家已離開牌桌
    await game.playRound();
  }

  $('btn-settings').addEventListener('click', () => showSettings('mj'));
  function autoTurn() {
    if (ui.mode !== 'myTurn' || !ui.resolveTurn) return;
    const act = game.aiTurn(game.players[0], ui.turnOpts);
    ui.selected = null;
    finishTurn(act);
  }
  $('btn-auto').addEventListener('click', () => {
    ui.autoPlay = !ui.autoPlay;
    if (MPON && !ui.autoPlay && window.YJMP) window.YJMP.autoOff();
    say(ui.autoPlay ? '代打開啟，AI 幫你打' : '代打關閉，換你自己打', true); tick(ui.autoPlay ? 760 : 420, .08);
    if (ui.autoPlay) {
      stopTimer();
      if (ui.mode === 'myTurn') setTimeout(autoTurn, 300);
      if (ui.mode === 'claim' && ui.resolveClaim && ui.claimC) pickClaim(ui.claimC.rec);
    }
    render();
  });
  $('btn-ai').addEventListener('click', () => {
    settings.aiAssist = !settings.aiAssist; store.set('settings', settings); game.opts.assistOn = settings.aiAssist;
    if (settings.aiAssist && ui.mode === 'myTurn' && !(ui.turnOpts && ui.turnOpts.canWin)) {
      ui.suggestK = game.suggestDiscard(); game.stats.hintsUsed++;
      say('AI輔助開啟，建議打' + T.sayName(ui.suggestK), true);
    } else say(settings.aiAssist ? 'AI輔助開啟' : 'AI輔助關閉，下次需要再打開', true);
    tick(settings.aiAssist ? 760 : 420, .08);
    render();
  });
  window.addEventListener('resize', () => renderHand());
  applySettings();
  setMsg('');
  bootAccount();

  window.__yinjia = { render: () => render(), _stuck: () => { running = true; }, _running: () => running, maybeRedpack, celebrate, _els: () => trk.els, music: () => ({ scene: musicScene, key: trk.key, n: trk.els.length, blocked: trk.blocked, src: trk.els.map(a => a.src.split('/').pop() + '@' + a.currentTime.toFixed(1) + ' v' + a.volume.toFixed(2)) }), addXP: (n, g) => addXP(n, g), showClaim, game, ui, settings, showPlaza, showMjHome, openMahjong, weeklyTasks, curWeekly, MP: () => MPON, showRecords, installApp, Acc, openDaily, declareTing, MISSIONS, ARENA, AU, npcTalk, celebrate, showStage, maybeRedpack, openAcademy, getProfile: () => profile };
  window.__yinjiaSetRounds = n => { if (profile) { profile.daily = { date: Acc.today(), rounds: n }; render(); } };   // 方便測試
})();
