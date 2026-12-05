// ============================================================
// 銀家麻將 — 牌友趣味語音＋背景音樂（原創，程式即時合成）
// ============================================================
(function () {
  'use strict';

  // ---------- 牌友專屬台詞 ----------
  // id → 角色設定；gender 用來挑裝置上的男／女聲；找不到對應性別時用音高模擬
  const NPC = {
    dong: { name: '大東哥', gender: 'm', pitch: 0.82, pitchReal: 1.05, rate: 1.05,
      pong: ['碰！這張我收啦，謝啦～', '碰碰碰！手感來了！', '碰！剛好等這張'],
      chow: ['吃一個，順順的！', '吃～謝謝前輩！'],
      kong: ['槓！今天手氣超旺！', '槓上去，衝啊！'],
      win: ['胡啦！大家承讓承讓～', '耶！胡了胡了！'],
      self: ['自摸！這波帥吧！', '自摸～我自己都嚇一跳！'],
      cheer: ['哇，您打得好厲害，我要學起來！', '太強了吧，佩服佩服！'],
      draw: ['流局～下一把再拚！'],
      greet: ['大家好，我是大東，今天請多指教！', '開打開打，我準備好了！'],
      redpack: ['紅包耶！謝謝大家～'],
      ting: ['嘿嘿，我聽牌囉！', '聽了聽了，大家小心～'] },
    ru: { name: '小如姐', gender: 'f', pitch: 1.0, pitchReal: 0.95, rate: 0.88,
      pong: ['碰。這張我需要，謝謝。', '碰，慢慢來，不急喔。'],
      chow: ['吃一張，謝謝你。', '吃，我們繼續。'],
      kong: ['槓，這張我先收下。'],
      win: ['胡了，謝謝大家。', '我胡囉，大家都打得很好。'],
      self: ['自摸，今天運氣不錯。', '自摸了，謝謝大家陪我打。'],
      cheer: ['打得真好，你越來越厲害了。', '很棒，就是這樣打。'],
      draw: ['流局了，大家都打得很穩。'],
      greet: ['大家好，我是小如，我們輕鬆打就好。', '準備好了嗎？我們開始吧。'],
      redpack: ['大家都有福氣，真好。'],
      ting: ['我聽牌了，大家出牌要小心喔。'] },
    wang: { name: '王阿姨', gender: 'f', pitch: 1.45, pitchReal: 1.3, rate: 0.95,
      pong: ['碰！這張阿姨收下囉', '碰～謝謝你喔', '碰！剛好缺這張'],
      chow: ['吃一個，剛剛好', '吃！阿姨順順打'],
      kong: ['槓！今天手氣不錯喔', '槓～阿姨要發財囉'],
      win: ['胡了！阿姨請大家喝茶', '哎呀，胡啦！不好意思喔'],
      self: ['自摸！阿姨自己摸到的啦', '自摸！今天穿紅衣服有效喔'],
      cheer: ['恭喜恭喜，打得真好', '哇，你好厲害喔'],
      draw: ['流局，沒關係，再來再來'],
      greet: ['大家好，今天也一起開心打牌！', '來來來，阿姨準備好了'],
      redpack: ['恭喜發財，大家都有紅包喔'],
      ting: ['阿姨聽牌囉～', '哎呀，阿姨聽了喔'] },
    li: { name: '李伯伯', gender: 'm', pitch: 0.6, pitchReal: 0.8, rate: 0.85,
      pong: ['碰！伯伯等這張很久了', '碰，這張我要了', '碰！嘿嘿'],
      chow: ['吃！年輕人打得好', '吃，謝啦'],
      kong: ['槓！看伯伯的厲害', '槓上去，嘿'],
      win: ['胡啦！薑是老的辣', '胡了，承讓承讓'],
      self: ['自摸！哈哈哈', '自摸！伯伯寶刀未老'],
      cheer: ['好牌好牌，佩服', '不錯喔，有練過'],
      draw: ['流局，大家打得很穩喔'],
      greet: ['好，開打！手下留情喔', '今天伯伯精神好，來吧'],
      redpack: ['沾沾福氣，謝謝啦'],
      ting: ['伯伯聽了，嘿嘿', '聽牌啦，年輕人小心'] },
    chen: { name: '陳奶奶', gender: 'f', pitch: 1.15, pitchReal: 1.05, rate: 0.78,
      pong: ['碰碰！奶奶眼睛還很利喔', '碰，奶奶要這張'],
      chow: ['吃一口，奶奶最愛吃', '吃！慢慢來'],
      kong: ['槓上去！', '槓，奶奶也會槓喔'],
      win: ['奶奶胡了，大家別生氣喔', '胡了！今天有拜拜有保佑'],
      self: ['自摸！祖先有保佑', '自摸啦，奶奶開心'],
      cheer: ['乖孫打得真好', '真厲害，奶奶替你高興'],
      draw: ['流局，喝口水休息一下'],
      greet: ['慢慢打，奶奶陪你們', '今天奶奶手氣應該不錯喔'],
      redpack: ['福氣啦，大家平平安安'],
      ting: ['奶奶聽牌了喔', '奶奶也聽了，慢慢打'] },
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  let zhVoices = [];
  let rateMul = 1;   // 一般模式語速加快
  function loadVoices() {
    try {
      const all = speechSynthesis.getVoices();
      zhVoices = all.filter(v => /zh[-_](TW|HK|CN)/i.test(v.lang) || /Chinese|Mandarin|國語|中文/i.test(v.name));
      zhVoices.sort((a, b) => (/TW/i.test(b.lang) ? 1 : 0) - (/TW/i.test(a.lang) ? 1 : 0));
    } catch (e) { }
  }
  if ('speechSynthesis' in window) { loadVoices(); try { speechSynthesis.onvoiceschanged = loadVoices; } catch (e) { } }

  const MALE = /Zhiwei|Kangkang|Yunyang|Yunxi|Yunjian|Yunze|Li-mu|Liang|male|男/i;
  const FEMALE = /Yating|Hanhan|HsiaoChen|HsiaoYu|Mei-Jia|Meijia|Sin-ji|Tingting|Xiaoxiao|Huihui|female|女/i;
  function pickVoice(n) {
    const want = n.gender === 'm' ? MALE : FEMALE, avoid = n.gender === 'm' ? FEMALE : MALE;
    const match = zhVoices.filter(v => want.test(v.name) && !avoid.test(v.name.replace(want, '')));
    if (match.length) return { voice: match[0], real: true };
    return { voice: zhVoices[0] || null, real: false };
  }
  // 用某位角色的聲音說話；回傳文字（給泡泡用）
  // 最近一句話說完的 Promise：讓遊戲等牌友說完再動作
  let lastDone = Promise.resolve();
  // 點泡泡略過：中止語音，讓正在等待的流程立刻往下走
  let skipRes = null, skipP = new Promise(r => { skipRes = r; });
  function skip() {
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { }
    const r = skipRes; skipP = new Promise(x => { skipRes = x; }); r();
  }
  function speakAs(id, text, enabled = true, interrupt = true) {
    const n = NPC[id];
    if (!n || !text) return text || '';
    const rate = Math.min(2, n.rate * rateMul);
    const minRead = Math.min(3000, 500 + text.length * 110 / rate);   // 至少留時間看泡泡
    const prev = interrupt ? Promise.resolve() : lastDone;
    const canSpeak = enabled && 'speechSynthesis' in window;
    let u = null;
    if (canSpeak) {
      try {
        if (interrupt) speechSynthesis.cancel();
        u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW'; u.rate = rate;
        const pv = pickVoice(n);
        if (pv.voice) u.voice = pv.voice;
        u.pitch = pv.real ? n.pitchReal : n.pitch;
      } catch (e) { u = null; }
    }
    const sp = skipP;
    lastDone = Promise.race([sp, prev.then(() => {
      const read = new Promise(r => setTimeout(r, minRead));
      if (!u) return read;
      const est = Math.min(6500, 700 + text.length * 280 / rate);
      const spoken = new Promise(res => {
        const t = setTimeout(res, est + 800);
        u.onend = u.onerror = () => { clearTimeout(t); setTimeout(res, 150); };
      });
      return Promise.all([read, spoken]);
    })]);
    if (u) { try { speechSynthesis.speak(u); } catch (e) { } }
    return text;
  }
  function npcLine(id, event, enabled) {
    const n = NPC[id];
    if (!n || !n[event]) return '';
    return speakAs(id, pick(n[event]), enabled);
  }

  // ---------- 背景音樂：五聲音階、慢板（約 66 BPM），揚琴般的撥弦＋柔和和聲 ----------
  const BPM = 66, BEAT = 60 / BPM, EIGHTH = BEAT / 2;
  const MELODY = [   // [midi, 八分音符數]，每小節 8；0 = 休止
    [[64, 2], [67, 1], [69, 1], [67, 2], [64, 2]],
    [[62, 2], [64, 1], [62, 1], [60, 4]],
    [[62, 2], [64, 2], [67, 2], [69, 2]],
    [[67, 3], [64, 1], [62, 4]],
    [[64, 2], [67, 1], [69, 1], [72, 2], [69, 2]],
    [[67, 2], [69, 1], [67, 1], [64, 4]],
    [[62, 2], [64, 1], [67, 1], [64, 2], [62, 2]],
    [[60, 6], [0, 2]],
  ];
  const BASS = [48, 45, 50, 43, 48, 45, 41, 43];
  const PAD = [[60, 64, 67], [57, 60, 64], [57, 62, 65], [55, 59, 62], [60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 62, 67]];
  const events = [];
  MELODY.forEach((bar, b) => {
    let t = b * 8;
    for (const [m, d] of bar) { if (m) events.push({ t: t * EIGHTH, type: 'pluck', m, d: d * EIGHTH }); t += d; }
    events.push({ t: b * 8 * EIGHTH, type: 'bass', m: BASS[b], d: 8 * EIGHTH });
    events.push({ t: b * 8 * EIGHTH, type: 'pad', ms: PAD[b], d: 8 * EIGHTH });
    // 第 2、4 拍輕輕的木魚
    events.push({ t: (b * 8 + 2) * EIGHTH, type: 'wood' }, { t: (b * 8 + 6) * EIGHTH, type: 'wood' });
  });
  const LOOP = 64 * EIGHTH;

  let ctx = null, master = null, timer = null, loopStart = 0, nextIdx = 0, loops = 0;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function setup() {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (master) return;
    master = ctx.createGain(); master.gain.value = 0.0001;
    const delay = ctx.createDelay(); delay.delayTime.value = 0.32;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const wet = ctx.createGain(); wet.gain.value = 0.25;
    master.connect(ctx.destination);
    master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
  }

  function env(g, t, peak, attack, release) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  function play(e, t) {
    if (e.type === 'pluck') {
      const g = ctx.createGain(), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 2600;
      [1, 2].forEach((mul, i) => {
        const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle';
        o.frequency.value = hz(e.m) * mul; o.detune.value = i ? 4 : 0;
        o.connect(f); o.start(t); o.stop(t + 1.8);
      });
      f.connect(g); g.connect(master); env(g, t, 0.5, 0.006, 1.6);
    } else if (e.type === 'bass') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = hz(e.m);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + e.d);
      env(g, t, 0.32, 0.03, e.d * 0.9);
    } else if (e.type === 'pad') {
      for (const m of e.ms) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = hz(m);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + e.d + 0.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06, t + 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t + e.d + 0.2);
      }
    } else if (e.type === 'wood') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.08);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.12);
      env(g, t, 0.08, 0.002, 0.1);
    }
  }

  function tickSched() {
    const ahead = ctx.currentTime + 0.6;
    while (true) {
      const e = events[nextIdx];
      const t = loopStart + loops * LOOP + e.t;
      if (t > ahead) break;
      if (t > ctx.currentTime - 0.05) play(e, t);
      nextIdx++;
      if (nextIdx >= events.length) { nextIdx = 0; loops++; }
    }
  }

  const bgm = {
    on: false,
    start() {
      try {
        setup();
        if (ctx.state === 'suspended') ctx.resume();
        if (timer) return;
        events.sort((a, b) => a.t - b.t);
        loopStart = ctx.currentTime + 0.15; loops = 0; nextIdx = 0;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 2);
        timer = setInterval(tickSched, 150); tickSched();
        this.on = true;
      } catch (e) { }
    },
    stop() {
      try {
        if (!timer) return;
        clearInterval(timer); timer = null; this.on = false;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8);
      } catch (e) { }
    },
    // 說話時把音樂壓低
    duck(sec = 2.5) {
      try {
        if (!timer) return;
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), t);
        master.gain.exponentialRampToValueAtTime(0.03, t + 0.2);
        master.gain.setValueAtTime(0.03, t + sec);
        master.gain.exponentialRampToValueAtTime(0.09, t + sec + 1);
      } catch (e) { }
    },
  };

  window.YJAudio = { npcLine, speakAs, bgm, NPC, pick, setRate: m => { rateMul = m; }, waitSpeech: () => lastDone, skip };
})();
