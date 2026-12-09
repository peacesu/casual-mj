// ============================================================
// 銀家麻將（高齡友善版）— 對局引擎（不依賴 DOM）
// 規則與台型清單參考 chiisen/mahjang-game（MIT License, (c) 2026 Eli），
// 對局流程、胡牌判定、計分與 AI 為重寫版本。
// 牌碼：0-8 萬、9-17 筒、18-26 條、27-30 東南西北、31-33 中發白、34-41 春夏秋冬梅蘭竹菊
// ============================================================
(function (G) {
  'use strict';

  const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const SUIT_CH = ['萬', '筒', '條'];
  const HONOR_CH = ['東', '南', '西', '北', '中', '發', '白'];
  const HONOR_SAY = ['東風', '南風', '西風', '北風', '紅中', '發財', '白板'];
  const FLOWER_CH = ['春', '夏', '秋', '冬', '梅', '蘭', '竹', '菊'];
  const WIND_CH = ['東', '南', '西', '北'];

  const T = {
    isSuit: k => k < 27,
    suit: k => Math.floor(k / 9),
    num: k => (k % 9) + 1,
    isHonor: k => k >= 27 && k < 34,
    isDragon: k => k >= 31 && k < 34,
    isWind: k => k >= 27 && k < 31,
    isFlower: k => k >= 34,
    name(k) {
      if (k < 27) return CN_NUM[k % 9] + SUIT_CH[T.suit(k)];
      if (k < 34) return HONOR_CH[k - 27];
      return FLOWER_CH[k - 34];
    },
    sayName(k) {
      if (k < 27) return CN_NUM[k % 9] + SUIT_CH[T.suit(k)];
      if (k < 34) return HONOR_SAY[k - 27];
      return FLOWER_CH[k - 34] + '花';
    },
  };

  // 籌碼檔次：底 = 檔次、每台 = 底的一半、每家單局最多付 = 底 × 5
  const STAKES = {
    10: { base: 10, perTai: 5, cap: 50 },
    20: { base: 20, perTai: 10, cap: 100 },
    30: { base: 30, perTai: 15, cap: 150 },
  };
  const RULES = {
    RESERVE: 16,      // 留海底 16 張
    BASE: 30,         // 底（銀幣）
    PER_TAI: 10,      // 每台（銀幣）
    CAP: 150,         // 單局每家最多付出（小額上限）
    START_COINS: 1000,
    JOIN_BONUS: 5,    // 陪玩獎勵：每打完一局真人玩家都有
  };

  // ---------- 基本工具 ----------
  function counts(hand) {
    const c = new Array(34).fill(0);
    for (const k of hand) if (k < 34) c[k]++;
    return c;
  }

  // 拆面子（回傳是否可完全拆成 n 組）
  function canSets(c, n) {
    let i = 0;
    while (i < 34 && c[i] === 0) i++;
    if (i === 34) return n === 0;
    if (n === 0) return false;
    if (c[i] >= 3) {
      c[i] -= 3;
      const ok = canSets(c, n - 1);
      c[i] += 3;
      if (ok) return true;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      const ok = canSets(c, n - 1);
      c[i]++; c[i + 1]++; c[i + 2]++;
      if (ok) return true;
    }
    return false;
  }

  function isWinHand(hand, meldCount) {
    const need = 5 - meldCount;
    if (hand.length !== need * 3 + 2) return false;
    const c = counts(hand);
    for (let p = 0; p < 34; p++) {
      if (c[p] >= 2) {
        c[p] -= 2;
        const ok = canSets(c, need);
        c[p] += 2;
        if (ok) return true;
      }
    }
    return false;
  }

  // 列出所有拆法（計分用）
  function allDecomps(hand, meldCount) {
    const need = 5 - meldCount;
    const out = [];
    const c = counts(hand);
    function rec(sets) {
      let i = 0;
      while (i < 34 && c[i] === 0) i++;
      if (i === 34) { if (sets.length === need) out.push(sets.slice()); return; }
      if (c[i] >= 3) {
        c[i] -= 3; sets.push({ t: 'pong', k: i }); rec(sets); sets.pop(); c[i] += 3;
      }
      if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ t: 'chow', k: i }); rec(sets); sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    }
    for (let p = 0; p < 34; p++) {
      if (c[p] >= 2) {
        c[p] -= 2;
        const before = out.length;
        rec([]);
        for (let j = before; j < out.length; j++) out[j] = { pair: p, sets: out[j] };
        c[p] += 2;
      }
    }
    return out;
  }

  // 聽哪些牌（hand 為 3n+1 張）
  function waits(hand, meldCount) {
    const res = [];
    const c = counts(hand);
    for (let k = 0; k < 34; k++) {
      if (c[k] >= 4) continue;
      if (isWinHand(hand.concat([k]), meldCount)) res.push(k);
    }
    return res;
  }

  function sortHand(h) { h.sort((a, b) => a - b); return h; }

  function removeOne(arr, k) {
    const i = arr.indexOf(k);
    if (i >= 0) arr.splice(i, 1);
    return i >= 0;
  }

  // ---------- AI 評估 ----------
  function tileKeepScore(hand, k) {
    const c = counts(hand);
    let s = 0;
    const same = c[k];
    s += (same - 1) * 6;
    if (k < 27) {
      const n = k % 9;
      if (n >= 1 && c[k - 1]) s += 4;
      if (n <= 7 && c[k + 1]) s += 4;
      if (n >= 2 && c[k - 2]) s += 2;
      if (n <= 6 && c[k + 2]) s += 2;
      if (n === 0 || n === 8) s -= 1;
      else if (n >= 3 && n <= 5) s += 1;
    } else {
      s -= 1;
    }
    return s;
  }

  // 每種棄牌的評估：能聽牌者優先（聽的張數多者佳），否則留下關聯性高的牌
  function evaluateDiscards(hand, meldCount, unseenFn) {
    const uniq = [...new Set(hand)];
    const results = [];
    for (const k of uniq) {
      const rest = hand.slice();
      removeOne(rest, k);
      const w = waits(rest, meldCount);
      const live = w.reduce((s, x) => s + unseenFn(x), 0);
      const score = w.length ? 1000 + live * 10 + w.length : -tileKeepScore(hand, k) * 1 + 0;
      results.push({ k, waits: w, live, score });
    }
    // 非聽牌時：score = -keepScore，越大越該丟
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  // ---------- 遊戲 ----------
  class Game {
    constructor(io, opts = {}) {
      this.io = io;               // UI / 模擬介面
      this.opts = Object.assign({ difficulty: 'easy' }, opts);
      this.players = [0, 1, 2, 3].map(seat => ({
        seat, human: seat === 0, name: '', coins: RULES.START_COINS,
        hand: [], melds: [], flowers: [], river: [],
      }));
      this.stake = { base: RULES.BASE, perTai: RULES.PER_TAI, cap: RULES.CAP };
      this.dealer = 0;
      this.streak = 0;     // 連莊次數
      this.roundNo = 0;
      this.wall = [];
      this.stats = null;
    }

    seatWind(seat) { return (seat - this.dealer + 4) % 4; }
    reserve() {
      // 輕鬆模式＋沒開 AI 輔助：不留海底，多摸幾輪
      if (this.opts.difficulty !== 'easy' || this.opts.assistOn) return RULES.RESERVE;
      return (this.opts.easyTune || {}).reserve ?? 0;
    }
    wallLeft() { return Math.max(0, this.wall.length - this.reserve()); }

    unseen(k, viewerSeat = 0) {
      let seen = 0;
      for (const p of this.players) {
        for (const r of p.river) if (r.k === k && !r.claimed) seen++;
        for (const m of p.melds) for (const t of m.tiles) if (t === k && !(m.concealed && p.seat !== viewerSeat)) seen++;
      }
      const me = this.players[viewerSeat];
      for (const t of me.hand) if (t === k) seen++;
      return Math.max(0, 4 - seen);
    }

    newWall() {
      const w = [];
      for (let k = 0; k < 34; k++) for (let i = 0; i < 4; i++) w.push(k);
      for (let k = 34; k < 42; k++) w.push(k);
      for (let i = w.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [w[i], w[j]] = [w[j], w[i]];
      }
      return w;
    }

    // 摸牌（自動補花）；牌牆到海底時回傳 null
    drawFor(p, silent = false) {
      while (true) {
        if (this.wall.length <= this.reserve()) return null;
        // 新手教學：玩家第 N 次摸牌時，從牌牆裡換一張他要的牌上來（保證自摸）
        if (p.human && !silent && this.lucky && ++this.humanDraws >= this.lucky) {
          const w = waits(p.hand, p.melds.length);
          for (let i = this.wall.length - 1; i >= this.reserve(); i--) {
            if (w.includes(this.wall[i])) { const j = this.wall.length - 1; [this.wall[i], this.wall[j]] = [this.wall[j], this.wall[i]]; this.lucky = 0; break; }
          }
        }
        const k = this.wall.pop();
        if (T.isFlower(k)) {
          p.flowers.push(k);
          if (!silent) this.io.event('flower', { seat: p.seat, k });
          continue;
        }
        p.hand.push(k);
        return k;
      }
    }

    rigHand(p, target) {
      const need = counts(target), have = counts(p.hand);
      const surplus = []; for (const k of p.hand) { if (have[k] > need[k]) { surplus.push(k); have[k]--; } }
      const take = []; for (let k = 0; k < 34; k++) for (let i = counts(p.hand)[k]; i < need[k]; i++) take.push(k);
      for (const k of take) {
        const s = surplus.pop(); if (s == null) break;
        let i = this.wall.lastIndexOf(k);
        if (i >= 0) this.wall[i] = s;
        else {
          const o = this.players.find(q => q !== p && q.hand.includes(k)); if (!o) { surplus.push(s); continue; }
          o.hand[o.hand.indexOf(k)] = s;
        }
        p.hand[p.hand.indexOf(s)] = k;
      }
    }

    kongOptions(p) {
      const opts = [];
      const c = counts(p.hand);
      for (let k = 0; k < 34; k++) if (c[k] === 4) opts.push({ k, kind: 'an' });
      for (const m of p.melds) if (m.type === 'pong' && c[m.tiles[0]] >= 1) opts.push({ k: m.tiles[0], kind: 'jia' });
      return opts;
    }

    claimOptions(p, k, fromSeat) {
      const c = counts(p.hand);
      const o = { win: false, pong: false, kong: false, chows: [] };
      if (isWinHand(p.hand.concat([k]), p.melds.length)) o.win = true;
      if (c[k] >= 2) o.pong = true;
      if (c[k] >= 3) o.kong = true;
      if (k < 27 && (fromSeat + 1) % 4 === p.seat) {
        const n = k % 9;
        const tryC = (a, b) => { if (c[a] && c[b]) o.chows.push([a, b]); };
        if (n >= 2) tryC(k - 2, k - 1);
        if (n >= 1 && n <= 7) tryC(k - 1, k + 1);
        if (n <= 6) tryC(k + 1, k + 2);
      }
      return o;
    }

    // ---------- 一局 ----------
    abort() { this.gen = (this.gen || 0) + 1; }   // v40：作廢進行中的一局（舊流程醒來後會自己停下）
    async playRound() {
      this.roundNo++;
      const gen = this.gen = (this.gen || 0) + 1;
      this.wall = this.newWall();
      for (const p of this.players) { p.hand = []; p.melds = []; p.flowers = []; p.river = []; }
      this.stats = { discards: 0, claims: 0, readyTurns: 0, hintsUsed: 0 };
      this.firstCycle = true;   // 尚未有人吃碰槓
      this.turnsTaken = [0, 0, 0, 0];

      for (let r = 0; r < 16; r++) for (let i = 0; i < 4; i++) this.drawFor(this.players[(this.dealer + i) % 4], true);
      let last = this.drawFor(this.players[this.dealer], true);
      // 新手教學：把玩家的手牌換成指定的聽牌牌型
      this.lucky = 0; this.humanDraws = 0;
      if (this.opts.rig) { this.rigHand(this.players[0], this.opts.rig.hand); this.lucky = this.opts.rig.luckyAt || 2; }
      for (const p of this.players) sortHand(p.hand);
      this.io.event('dealt', {});

      let turn = this.dealer;
      let mustDraw = false;
      let drawn = last;
      let afterKong = false;

      while (true) {
        const p = this.players[turn];
        if (mustDraw) {
          drawn = this.drawFor(p);
          if (drawn === null) return this.finishDraw();
          this.io.event('draw', { seat: turn, k: drawn });
        }
        mustDraw = true;

        // 自己回合：自摸 / 槓 / 打牌
        let discardK;
        while (true) {
          const canWin = isWinHand(p.hand, p.melds.length);
          const kongs = this.kongOptions(p);
          const act = p.human
            ? await this.io.humanTurn({ drawn, canWin, kongs }, turn)
            : this.aiTurn(p, { drawn, canWin, kongs });
          if (this.gen !== gen) return null;
          if (act.type === 'win') {
            return this.finishWin(p, {
              selfDraw: true, winTile: drawn, from: null, afterKong,
              haidi: this.wallLeft() === 0,
              heaven: this.firstCycle && this.turnsTaken[turn] === 0,
            });
          }
          if (act.type === 'kong') {
            this.doSelfKong(p, act.k, act.kind);
            this.io.event('kong', { seat: turn, k: act.k, kind: act.kind });
            await this.io.pause('action');
            if (this.gen !== gen) return null;
            drawn = this.drawFor(p);
            if (drawn === null) return this.finishDraw();
            this.io.event('draw', { seat: turn, k: drawn });
            afterKong = true;
            continue;
          }
          discardK = act.k;
          break;
        }
        afterKong = false;
        this.turnsTaken[turn]++;
        removeOne(p.hand, discardK);
        sortHand(p.hand);
        p.river.push({ k: discardK, claimed: false });
        if (p.human) this.stats.discards++;
        this.io.event('discard', { seat: turn, k: discardK });
        await this.io.pause('discard');
        if (this.gen !== gen) return null;

        const claim = await this.resolveClaims(turn, discardK);

        if (this.gen !== gen) return null;
        if (!claim) { turn = (turn + 1) % 4; continue; }
        const cp = this.players[claim.seat];
        if (claim.type === 'win') {
          return this.finishWin(cp, {
            selfDraw: false, winTile: discardK, from: turn, afterKong: false,
            haidi: this.wallLeft() === 0,
            heaven: this.firstCycle && this.turnsTaken[claim.seat] === 0,
          });
        }
        p.river[p.river.length - 1].claimed = true;
        this.firstCycle = false;
        if (cp.human) this.stats.claims++;
        if (claim.type === 'pong') {
          removeOne(cp.hand, discardK); removeOne(cp.hand, discardK);
          cp.melds.push({ type: 'pong', tiles: [discardK, discardK, discardK], from: turn });
          mustDraw = false; drawn = null;
        } else if (claim.type === 'kong') {
          for (let i = 0; i < 3; i++) removeOne(cp.hand, discardK);
          cp.melds.push({ type: 'kong', tiles: [discardK, discardK, discardK, discardK], from: turn });
          mustDraw = true;  // 補牌
          afterKong = true;
        } else if (claim.type === 'chow') {
          const [a, b] = claim.pair;
          removeOne(cp.hand, a); removeOne(cp.hand, b);
          cp.melds.push({ type: 'chow', tiles: [a, discardK, b].sort((x, y) => x - y), from: turn, claimed: discardK });
          mustDraw = false; drawn = null;
        }
        this.io.event(claim.type, { seat: claim.seat, k: discardK, from: turn });
        await this.io.pause('action');
        if (this.gen !== gen) return null;
        turn = claim.seat;
        if (claim.type === 'kong') {
          // 明槓後補牌並延續 afterKong 狀態
          const cpp = this.players[turn];
          drawn = this.drawFor(cpp);
          if (drawn === null) return this.finishDraw();
          this.io.event('draw', { seat: turn, k: drawn });
          mustDraw = false;
        }
      }
    }

    doSelfKong(p, k, kind) {
      if (kind === 'an') {
        for (let i = 0; i < 4; i++) removeOne(p.hand, k);
        p.melds.push({ type: 'kong', tiles: [k, k, k, k], concealed: true });
      } else {
        removeOne(p.hand, k);
        const m = p.melds.find(m => m.type === 'pong' && m.tiles[0] === k);
        m.type = 'kong'; m.tiles.push(k);
      }
      this.firstCycle = false;
    }

    // 吃碰胡裁決：支援多位真人（多人連線時每位真人各自選擇，再依「胡 > 碰槓 > 吃」與座位順序裁決）
    async resolveClaims(fromSeat, k) {
      const order = [1, 2, 3].map(d => (fromSeat + d) % 4);
      const cands = [];   // {seat, type, pair}
      const humanOpts = {};
      for (const s of order) {
        const p = this.players[s];
        const o = this.claimOptions(p, k, fromSeat);
        if (p.human) {
          if (o.win || o.pong || o.kong || o.chows.length) humanOpts[s] = o;
          continue;
        }
        const d = this.aiClaim(p, k, fromSeat, o);
        if (d) cands.push(Object.assign({ seat: s }, d));
      }
      const prio = t => (t === 'win' ? 3 : t === 'chow' ? 1 : 2);
      const rank = s => order.indexOf(s);
      const byPrio = (a, b) => prio(b.type) - prio(a.type) || rank(a.seat) - rank(b.seat);
      cands.sort(byPrio);
      const best = cands[0] || null;
      const asks = [];
      for (const s of Object.keys(humanOpts).map(Number)) {
        const ho = humanOpts[s];
        const hp = ho.win ? 3 : (ho.pong || ho.kong) ? 2 : 1;
        const beaten = best && (prio(best.type) > hp || (prio(best.type) === hp && rank(best.seat) < rank(s)));
        if (beaten) continue;
        // 真人只看到「優先權不輸給電腦」的選項
        const shown = {
          win: ho.win,
          pong: ho.pong && (!best || prio(best.type) <= 2),
          kong: ho.kong && (!best || prio(best.type) <= 2),
          chows: (!best || prio(best.type) <= 1) ? ho.chows : [],
        };
        if (best && prio(best.type) === 2 && rank(best.seat) < rank(s)) { shown.pong = false; shown.kong = false; }
        if (shown.win || shown.pong || shown.kong || shown.chows.length)
          asks.push(Promise.resolve(this.io.humanClaim({ k, from: fromSeat, opts: shown }, s)).then(c => (c && c.type !== 'pass' ? Object.assign({}, c, { seat: s }) : null)));
      }
      if (asks.length) {
        const got = (await Promise.all(asks)).filter(Boolean);
        if (got.length) return got.concat(best ? [best] : []).sort(byPrio)[0];
      }
      return best;
    }

    // ---------- AI ----------
    aiTurn(p, { drawn, canWin, kongs }) {
      if (canWin && !(this.opts.noNpcWin && !p.human)) return { type: 'win' };
      if (kongs.length) {
        // 槓了之後若仍不破壞聽牌就槓
        const kg = kongs[0];
        return { type: 'kong', k: kg.k, kind: kg.kind };
      }
      const ev = evaluateDiscards(p.hand, p.melds.length, x => this.unseen(x, p.seat));
      if (this.opts.difficulty === 'easy' && !p.human) {
        // 輕鬆模式：電腦會「打錯牌」——偶爾隨手亂打，或在玩家聽牌時放出玩家要的牌
        // 玩家開 AI 輔助時已經很會打，電腦就少放牌
        const E = Object.assign(this.opts.assistOn ? { mistake: 0, feed: 0 } : { mistake: 0.2, feed: 1 }, this.opts.easyTune || {});
        const human = this.players[0];
        if (Math.random() < E.feed) {
          const w = waits(human.hand, human.melds.length);
          const give = p.hand.find(k => w.includes(k));
          if (give != null) return { type: 'discard', k: give };
        }
        if (Math.random() < E.mistake) {
          const pool = ev.slice(Math.min(1, ev.length - 1));
          return { type: 'discard', k: pool[Math.floor(Math.random() * pool.length)].k };
        }
      }
      return { type: 'discard', k: ev[0].k };
    }

    aiClaim(p, k, fromSeat, o) {
      const easy = this.opts.difficulty === 'easy';
      const fromHuman = this.players[fromSeat].human;
      if (o.win && !this.opts.noNpcWin) {
        if (!(easy && fromHuman)) return { type: 'win' };
      }
      const valuableHonor = T.isDragon(k) || (T.isWind(k) && (k - 27 === this.seatWind(p.seat) || k === 27));
      if (o.kong && !easy) return { type: 'kong' };
      if (o.pong) {
        if (valuableHonor) return { type: 'pong' };
        if (!easy && this.claimImproves(p, k, 'pong')) return { type: 'pong' };
      }
      if (!easy && o.chows.length) {
        for (const pair of o.chows) if (this.claimImproves(p, k, 'chow', pair)) return { type: 'chow', pair };
      }
      return null;
    }

    // 吃碰後若能直接聽牌（或孤張變少）才喊
    claimImproves(p, k, type, pair, strict) {
      const h = p.hand.slice();
      if (type === 'pong') { removeOne(h, k); removeOne(h, k); } else { removeOne(h, pair[0]); removeOne(h, pair[1]); }
      const mc = p.melds.length + 1;
      const ev = evaluateDiscards(h, mc, x => this.unseen(x, p.seat));
      if (ev.length && ev[0].waits.length) return true;
      // 原手牌是否已聽牌：已聽就不亂喊
      if (waits(p.hand, p.melds.length).length) return false;
      if (strict) return false;
      return Math.random() < 0.3;
    }

    // 給真人用的建議（與 AI 相同邏輯）
    suggestDiscard() {
      const p = this.players[0];
      const ev = evaluateDiscards(p.hand, p.melds.length, x => this.unseen(x, 0));
      return ev[0] ? ev[0].k : null;
    }

    // 給真人的吃碰槓胡建議（只建議真正有幫助的）
    recommendClaim(k, from, opts, seat = 0) {
      const p = this.players[seat];
      if (opts.win) return { type: 'win' };
      if (opts.kong && !waits(p.hand, p.melds.length).length) return { type: 'kong' };
      const valuable = T.isDragon(k) || (T.isWind(k) && (k - 27 === this.seatWind(seat) || k === 27));
      if (opts.pong && (valuable || this.claimImproves(p, k, 'pong', null, true))) return { type: 'pong' };
      for (const pair of opts.chows) if (this.claimImproves(p, k, 'chow', pair, true)) return { type: 'chow', pair };
      return { type: 'pass' };
    }

    previewDiscard(k) {
      const p = this.players[0];
      const rest = p.hand.slice();
      removeOne(rest, k);
      const w = waits(rest, p.melds.length);
      return w.map(x => ({ k: x, left: this.unseen(x, 0) }));
    }

    currentWaits() {
      const p = this.players[0];
      if ((p.hand.length - 1) % 3 !== 0) return [];
      return waits(p.hand, p.melds.length).map(x => ({ k: x, left: this.unseen(x, 0) }));
    }

    // ---------- 計分 ----------
    score(p, ctx) {
      const hand = p.hand.slice();
      if (!ctx.selfDraw) hand.push(ctx.winTile);
      const melds = p.melds;
      const decomps = allDecomps(hand, melds.length);
      const sw = this.seatWind(p.seat);
      const allTiles = hand.concat(...melds.map(m => m.tiles));
      const menqing = melds.every(m => m.concealed);
      const preHand = hand.slice();
      if (ctx.winTile != null) removeOne(preHand, ctx.winTile);
      const waitCount = ctx.winTile != null ? waits(preHand, melds.length).length : 2;

      const common = [];
      const add = (list, n, label) => { if (n > 0) list.push({ n, label }); };

      if (ctx.heaven && p.seat === this.dealer && ctx.selfDraw) add(common, 16, '天胡');
      else if (ctx.heaven && ctx.selfDraw) add(common, 16, '地胡');
      if (menqing && ctx.selfDraw) add(common, 3, '門清自摸');
      else if (menqing) add(common, 1, '門清');
      else if (ctx.selfDraw) add(common, 1, '自摸');
      if (!ctx.selfDraw && melds.length === 5 && melds.every(m => !m.concealed)) add(common, 2, '全求人');
      if (ctx.haidi) add(common, 1, ctx.selfDraw ? '海底撈月' : '河底撈魚');
      if (ctx.afterKong && ctx.selfDraw) add(common, 1, '槓上開花');
      if (waitCount === 1) add(common, 1, '獨聽');

      // 花牌
      const own = p.flowers.filter(f => (f - 34) % 4 === sw);
      if (own.length) add(common, own.length, `正花 ×${own.length}`);
      const fs = new Set(p.flowers);
      if ([34, 35, 36, 37].every(x => fs.has(x))) add(common, 2, '花槓（春夏秋冬）');
      if ([38, 39, 40, 41].every(x => fs.has(x))) add(common, 2, '花槓（梅蘭竹菊）');

      // 花色
      const suits = new Set(allTiles.filter(t => t < 27).map(T.suit));
      const hasHonor = allTiles.some(T.isHonor);
      if (suits.size === 0) add(common, 16, '字一色');
      else if (suits.size === 1 && !hasHonor) add(common, 8, '清一色');
      else if (suits.size === 1) add(common, 4, '混一色');

      // 依拆法挑最高台
      let bestList = [];
      let bestSum = -1;
      for (const d of (decomps.length ? decomps : [{ pair: null, sets: [] }])) {
        const list = [];
        const sets = d.sets.map(s => ({ t: s.t, k: s.k, concealed: true }))
          .concat(melds.map(m => ({ t: m.type === 'chow' ? 'chow' : 'pong', k: m.tiles[0], concealed: !!m.concealed })));
        const pongKs = sets.filter(s => s.t === 'pong').map(s => s.k);
        const dragons = pongKs.filter(T.isDragon);
        const winds = pongKs.filter(T.isWind);
        if (dragons.length === 3) add(list, 8, '大三元');
        else if (dragons.length === 2 && d.pair != null && T.isDragon(d.pair)) add(list, 4, '小三元');
        else for (const x of dragons) add(list, 1, `${T.name(x)}刻`);
        if (winds.length === 4) add(list, 16, '大四喜');
        else if (winds.length === 3 && d.pair != null && T.isWind(d.pair)) add(list, 8, '小四喜');
        else {
          if (winds.includes(27 + sw)) add(list, 1, `門風 ${WIND_CH[sw]}`);
          if (winds.includes(27)) add(list, 1, '圈風 東');
        }
        if (sets.every(s => s.t === 'pong')) add(list, 4, '碰碰胡');
        else if (sets.every(s => s.t === 'chow') && d.pair != null && !T.isHonor(d.pair) &&
          !p.flowers.length && !ctx.selfDraw && waitCount > 1) add(list, 2, '平胡');
        // 暗刻
        let an = d.sets.filter(s => s.t === 'pong').length + melds.filter(m => m.concealed).length;
        if (!ctx.selfDraw && d.sets.some(s => s.t === 'pong' && s.k === ctx.winTile)) an--;
        if (an >= 5) add(list, 8, '五暗刻');
        else if (an === 4) add(list, 5, '四暗刻');
        else if (an === 3) add(list, 2, '三暗刻');
        const sum = list.reduce((s, x) => s + x.n, 0);
        if (sum > bestSum) { bestSum = sum; bestList = list; }
      }
      const items = common.concat(bestList);
      const tai = items.reduce((s, x) => s + x.n, 0);
      return { items, tai };
    }

    dealerTai() { return 1 + this.streak * 2; }

    finishWin(p, ctx) {
      if (!ctx.selfDraw) p.hand.push(ctx.winTile);
      // 計分時暫時移回
      if (!ctx.selfDraw) removeOne(p.hand, ctx.winTile);
      const sc = this.score(p, ctx);
      if (!ctx.selfDraw) p.hand.push(ctx.winTile);
      sortHand(p.hand);
      const payers = ctx.selfDraw ? this.players.filter(x => x !== p) : [this.players[ctx.from]];
      const pays = [];
      for (const q of payers) {
        const dealerInvolved = p.seat === this.dealer || q.seat === this.dealer;
        const tai = sc.tai + (dealerInvolved ? this.dealerTai() : 0);
        const raw = this.stake.base + this.stake.perTai * tai;
        const amt = Math.min(this.stake.cap, raw);
        q.coins -= amt; p.coins += amt;
        pays.push({ seat: q.seat, amt, tai, capped: raw > this.stake.cap, dealerInvolved });
      }
      for (const q of this.players) if (q.human) q.coins += RULES.JOIN_BONUS;
      const result = {
        type: 'win', seat: p.seat, selfDraw: ctx.selfDraw, from: ctx.from, winTile: ctx.winTile,
        items: sc.items, tai: sc.tai, dealerTai: this.dealerTai(), dealerSeat: this.dealer, pays,
        streak: this.streak, stats: this.stats,
      };
      if (p.seat === this.dealer) this.streak++;
      else { this.dealer = (this.dealer + 1) % 4; this.streak = 0; }
      this.io.event('roundEnd', result);
      return result;
    }

    finishDraw() {
      for (const q of this.players) if (q.human) q.coins += RULES.JOIN_BONUS;
      const result = { type: 'draw', dealerSeat: this.dealer, streak: this.streak, stats: this.stats, pays: [] };
      this.streak++;
      this.io.event('roundEnd', result);
      return result;
    }
  }

  G.MJ = { T, RULES, STAKES, Game, isWinHand, waits, allDecomps, counts, sortHand, WIND_CH, CN_NUM };
})(typeof window !== 'undefined' ? window : globalThis);
