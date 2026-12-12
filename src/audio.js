// ============================================================
// 麻將茶館 — 牌友趣味語音＋背景音樂（原創，程式即時合成）
// ============================================================
(function () {
  'use strict';

  // ---------- 牌友專屬台詞 ----------
  // id → 角色設定；gender 用來挑裝置上的男／女聲；找不到對應性別時用音高模擬
  const NPC = {
    // 大東哥：30 歲上下，活潑、愛耍寶、對長輩很有禮貌
    dong: { name: '大東哥', gender: 'm', pitch: 0.72, pitchReal: 1.15, rate: 1.12, prefer: ['Yunxi', 'YunJhe', 'Zhiwei', 'Yunze', 'Yunjian', 'Kangkang', 'Yunyang'],
      pong: ['碰！這張我收啦，謝啦～', '碰碰碰！手感來了！', '碰！剛好等這張', '碰！這叫天時地利人和！', '碰～謝謝贊助！', '碰！我就知道它會來找我'],
      chow: ['吃一個，順順的！', '吃～謝謝前輩！', '吃！今天胃口特別好', '吃一口，補充能量！', '吃！上家照顧我，感恩'],
      kong: ['槓！今天手氣超旺！', '槓上去，衝啊！', '槓！看我的槓上開花！', '四張到齊，槓起來！'],
      win: ['胡啦！大家承讓承讓～', '耶！胡了胡了！', '胡！這把我打得很帥對吧', '胡了！晚餐我請，開玩笑的啦', '胡啦！感謝大家成全'],
      self: ['自摸！這波帥吧！', '自摸～我自己都嚇一跳！', '自摸！手指會發光！', '自摸！今天是我的幸運日！'],
      cheer: ['哇，您打得好厲害，我要學起來！', '太強了吧，佩服佩服！', '漂亮！這手我給滿分！', '高手在我身邊，壓力好大！'],
      draw: ['流局～下一把再拚！', '沒人胡？那大家都是贏家！', '流局，牌神今天在休息'],
      greet: ['大家好，我是大東，今天請多指教！', '開打開打，我準備好了！', '今天目標：不放槍！', '來吧，熱血開局！'],
      redpack: ['紅包耶！謝謝大家～', '發紅包啦，福氣跟著來！'],
      ting: ['嘿嘿，我聽牌囉！', '聽了聽了，大家小心～', '叮咚，我聽牌了！', '只差一張，好緊張！'],
      flower: ['補花！花開富貴！', '又一朵花，我今天桃花旺？', '補花補花，錢花不完！'],
      think: ['這張…到底要不要打呢？', '讓我想三秒，好，就它了！', '大家出牌好快，我要跟上！', '這局牌有點難，但我不怕！', '小如姐，妳在笑什麼？是不是聽了？'],
      lose: ['哎呀，被搶先一步！', '好牌好牌，下把換我！', '恭喜恭喜，我記住這招了！'],
      dealIn: ['啊，我放槍了，大家當作沒看到！', '這張我送的，算我請客！', '嗚，打錯了，下一把扳回來！'],
      comfort: ['沒關係啦，下一把我們一起贏回來！', '放槍是正常的，連高手都會！'] },
    // 小如姐：40 歲上下，溫柔但堅定，像姊姊一樣會提醒、鼓勵
    ru: { name: '小如姐', gender: 'f', pitch: 1.02, pitchReal: 0.98, rate: 0.9, prefer: ['HsiaoChen', 'Meijia', 'Mei-Jia', 'HsiaoYu', 'Xiaoxiao', 'Yating', 'Tingting'],
      pong: ['碰。這張我需要，謝謝。', '碰，慢慢來，不急喔。', '碰，這張剛好。', '碰，謝謝你的好牌。', '碰，我們繼續。'],
      chow: ['吃一張，謝謝你。', '吃，我們繼續。', '吃，這樣牌型比較順。', '吃，謝謝上家。'],
      kong: ['槓，這張我先收下。', '槓，大家注意喔。', '槓，我補一張牌。'],
      win: ['胡了，謝謝大家。', '我胡囉，大家都打得很好。', '胡了，剛剛那張很關鍵。', '胡了，下一把換你們加油。'],
      self: ['自摸，今天運氣不錯。', '自摸了，謝謝大家陪我打。', '自摸，牌要一張一張等。'],
      cheer: ['打得真好，你越來越厲害了。', '很棒，就是這樣打。', '這手很漂亮，記得剛才的思路。', '你看，慢慢打也能胡。'],
      draw: ['流局了，大家都打得很穩。', '流局沒關係，休息一下再來。'],
      greet: ['大家好，我是小如，我們輕鬆打就好。', '準備好了嗎？我們開始吧。', '不急，一張一張看清楚再打。', '今天也一起動動腦吧。'],
      redpack: ['大家都有福氣，真好。', '紅包來了，大家平安順心。'],
      ting: ['我聽牌了，大家出牌要小心喔。', '我聽了，大家打安全一點。', '我在等一張牌了。'],
      flower: ['補花，花開好兆頭。', '補一張花，繼續。'],
      think: ['大東，別一直看我，專心打牌。', '這張先留著，我再想想。', '大家打得很穩，我也要用心。', '記得看看別人打過哪些牌喔。'],
      lose: ['恭喜你，打得很好。', '這把輸得心服口服。', '下一把我會更小心。'],
      dealIn: ['這張是我放的，恭喜你。', '我沒注意到，你很厲害。'],
      comfort: ['沒關係，放槍是學習的一部分。', '下一把先看清楚別人打過的牌，你一定可以。'] },
    // 王阿姨：熱情、愛聊天、愛請客
    wang: { name: '王阿姨', gender: 'f', pitch: 1.45, pitchReal: 1.3, rate: 0.95,
      pong: ['碰！這張阿姨收下囉', '碰～謝謝你喔', '碰！剛好缺這張', '碰！阿姨眼明手快吧', '碰～今天運氣真好'],
      chow: ['吃一個，剛剛好', '吃！阿姨順順打', '吃～謝謝喔，下次請你吃水果', '吃！阿姨肚子剛好餓'],
      kong: ['槓！今天手氣不錯喔', '槓～阿姨要發財囉', '槓！四個都在阿姨這裡'],
      win: ['胡了！阿姨請大家喝茶', '哎呀，胡啦！不好意思喔', '胡了胡了，阿姨今天好開心', '胡啦！等一下請大家吃鳳梨酥'],
      self: ['自摸！阿姨自己摸到的啦', '自摸！今天穿紅衣服有效喔', '自摸～阿姨的手是金手指'],
      cheer: ['恭喜恭喜，打得真好', '哇，你好厲害喔', '年輕人就是頭腦好', '這把胡得漂亮喔'],
      draw: ['流局，沒關係，再來再來', '流局啦，大家喝口茶'],
      greet: ['大家好，今天也一起開心打牌！', '來來來，阿姨準備好了', '阿姨今天帶了好運來喔', '打完牌我們去公園走走'],
      redpack: ['恭喜發財，大家都有紅包喔', '紅包拿來，阿姨開心'],
      ting: ['阿姨聽牌囉～', '哎呀，阿姨聽了喔', '阿姨只差一張啦'],
      flower: ['補花，花花綠綠真漂亮', '又是花，阿姨今天花開富貴'],
      think: ['哎呀，這張好難決定喔', '我孫子說要多看別人的牌', '大東啊，你有沒有女朋友啊？', '這張打出去應該不會怎樣吧'],
      lose: ['哎喲，被你胡走了', '恭喜啦，下次換阿姨', '沒關係，阿姨輸得起'],
      dealIn: ['哎呀，阿姨放槍了啦', '是阿姨給的，算阿姨請客'],
      comfort: ['沒關係啦，阿姨也常常放槍', '來，喝口茶，下一把會更好'] },
    // 李伯伯：退休老師、愛講道理、說「年輕人」
    li: { name: '李伯伯', gender: 'm', pitch: 0.6, pitchReal: 0.8, rate: 0.85,
      pong: ['碰！伯伯等這張很久了', '碰，這張我要了', '碰！嘿嘿', '碰，好眼力吧', '碰！老當益壯'],
      chow: ['吃！年輕人打得好', '吃，謝啦', '吃，這樣就通了', '吃，伯伯不客氣了'],
      kong: ['槓！看伯伯的厲害', '槓上去，嘿', '槓！四張齊了'],
      win: ['胡啦！薑是老的辣', '胡了，承讓承讓', '胡！這叫經驗', '胡了，伯伯當年也是高手'],
      self: ['自摸！哈哈哈', '自摸！伯伯寶刀未老', '自摸！運氣也是實力的一部分'],
      cheer: ['好牌好牌，佩服', '不錯喔，有練過', '這手打得有學問', '年輕人進步很快喔'],
      draw: ['流局，大家打得很穩喔', '流局，下一把再見真章'],
      greet: ['好，開打！手下留情喔', '今天伯伯精神好，來吧', '打牌動腦，比吃補還好', '來，讓伯伯看看大家的功力'],
      redpack: ['沾沾福氣，謝謝啦', '紅包好，大家身體健康'],
      ting: ['伯伯聽了，嘿嘿', '聽牌啦，年輕人小心', '伯伯在等一張好牌'],
      flower: ['補花，嗯，好兆頭', '花開了，伯伯要發了'],
      think: ['這張嘛…要想清楚', '打牌跟下棋一樣，要看三步', '慢慢來，急什麼', '伯伯年輕時一天打八圈'],
      lose: ['好，伯伯服氣', '這把打得好，伯伯記住了', '後生可畏啊'],
      dealIn: ['唉，伯伯老眼昏花，放槍了', '這張我給的，打得好'],
      comfort: ['勝敗乃兵家常事，別在意', '下一把穩穩打就好'] },
    // 陳奶奶：慈祥、慢條斯理、相信保佑
    chen: { name: '陳奶奶', gender: 'f', pitch: 1.15, pitchReal: 1.05, rate: 0.78,
      pong: ['碰碰！奶奶眼睛還很利喔', '碰，奶奶要這張', '碰～慢慢來', '碰，謝謝乖孫'],
      chow: ['吃一口，奶奶最愛吃', '吃！慢慢來', '吃，奶奶牙齒還很好喔'],
      kong: ['槓上去！', '槓，奶奶也會槓喔', '槓，奶奶有四張'],
      win: ['奶奶胡了，大家別生氣喔', '胡了！今天有拜拜有保佑', '胡了，奶奶請大家吃糖', '胡了，奶奶開心一整天'],
      self: ['自摸！祖先有保佑', '自摸啦，奶奶開心', '自摸！神明有在看'],
      cheer: ['乖孫打得真好', '真厲害，奶奶替你高興', '好棒好棒，奶奶拍拍手'],
      draw: ['流局，喝口水休息一下', '流局，大家都平安'],
      greet: ['慢慢打，奶奶陪你們', '今天奶奶手氣應該不錯喔', '奶奶打牌不求贏，開心就好', '大家吃飽了嗎？來打牌'],
      redpack: ['福氣啦，大家平平安安', '紅包，奶奶給你們沾喜氣'],
      ting: ['奶奶聽牌了喔', '奶奶也聽了，慢慢打'],
      flower: ['補花，花開好漂亮', '又是花，奶奶的花園'],
      think: ['這張…奶奶看一下喔', '別急別急，奶奶慢慢想', '打牌要開心，輸贏不要緊', '奶奶的老花眼鏡呢？'],
      lose: ['好好好，恭喜恭喜', '你打得好，奶奶高興'],
      dealIn: ['唉喲，奶奶放的，沒關係', '給你胡，奶奶開心'],
      comfort: ['乖，輸一把沒關係', '奶奶也常常放槍，笑一笑就好'] },
    // 玩家自己（聲音依頭像男女切換）
    me: { name: '我', gender: 'm', pitch: 1, pitchReal: 1, rate: 1,
      pong: ['碰！這張我要了', '碰！剛好', '碰！謝謝囉', '碰！手氣來了'],
      chow: ['吃！', '吃一個，順了', '吃！謝謝上家'],
      kong: ['槓！', '槓！看我的', '槓上去！'],
      win: ['胡了！謝謝大家', '我胡啦！', '胡牌！太開心了'],
      self: ['自摸！', '自摸！耶！', '自摸，我自己摸到的'],
      ting: ['我聽牌了！', '聽牌囉，只差一張'],
      flower: ['補花！', '補花，好兆頭'],
      dealIn: ['啊，放槍了', '唉呀，下一把再來'] },
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // v63 象棋歷代名家（真人配音用；沒有錄音時沿用李伯伯／小如姐的合成聲）
  NPC.mst = Object.assign({}, NPC.li, { name: '名家' }); NPC.mstf = Object.assign({}, NPC.ru, { name: '名家' });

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

  const MALE = /YunJhe|Zhiwei|Kangkang|Yunyang|Yunxi|Yunjian|Yunze|Li-mu|Liang|male|男/i;
  const FEMALE = /Yating|Hanhan|HsiaoChen|HsiaoYu|Mei-Jia|Meijia|Sin-ji|Tingting|Xiaoxiao|Huihui|female|女/i;
  function pickVoice(n) {
    for (const nm of n.prefer || []) { const v = zhVoices.find(x => x.name.indexOf(nm) >= 0); if (v) return { voice: v, real: true }; }
    const want = n.gender === 'm' ? MALE : FEMALE, avoid = n.gender === 'm' ? FEMALE : MALE;
    const match = zhVoices.filter(v => want.test(v.name) && !avoid.test(v.name.replace(want, '')));
    if (match.length) return { voice: match[0], real: true };
    return { voice: zhVoices[0] || null, real: false };
  }
  // 用某位角色的聲音說話；回傳文字（給泡泡用）
  // 最近一句話說完的 Promise：讓遊戲等牌友說完再動作
  let lastDone = Promise.resolve();
  let pending = 0;   // 還沒說完的角色語音數
  const busy = () => pending > 0;
  const whenQuiet = () => (pending > 0 ? lastDone : Promise.resolve());
  // 點泡泡略過：中止語音，讓正在等待的流程立刻往下走
  // ---------- v63 真人配音（AI 錄音）：有錄好的句子就播音檔，沒有的維持合成語音 ----------
  const VO = /*__VO__*/{};
  const VO_NARR = Object.keys(VO).filter(k => k.startsWith('narr|')).map(k => k.slice(5)).sort((a, b) => b.length - a.length);
  const PUNCT = /[\s，。！？、～…,.!?~：:「」]/;
  function voPlan(id, text) {
    const who = id === 'me' ? 'me_' + (NPC.me && NPC.me.gender === 'f' ? 'f' : 'm') : id;
    const k = who + '|' + text; if (VO[k]) return [VO[k]];
    if (id !== 'narr') return null;
    const memo = {};
    const go = i => {                       // 旁白：用錄好的片段拼起來，例如「可以碰」＋「八萬」
      if (i >= text.length) return [];
      if (i in memo) return memo[i];
      if (PUNCT.test(text[i])) return (memo[i] = go(i + 1));
      for (const w of VO_NARR) if (text.startsWith(w, i)) { const r = go(i + w.length); if (r) return (memo[i] = [VO['narr|' + w]].concat(r)); }
      return (memo[i] = null);
    };
    return go(0);
  }
  let vctx = null, vgen = 0, voOff = false;   // voOff：這個版本沒放音檔（例如預覽版）就全部改用合成語音 const vbufs = {}; let vplaying = [];
  function vctxGet() {
    if (!vctx) { try { vctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { vctx = null; } }
    if (vctx && vctx.state === 'suspended') vctx.resume().catch(() => { });
    return vctx;
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => { try { document.addEventListener(ev, () => vctxGet(), { passive: true }); } catch (e) { } });
  function vload(n) {
    if (!vbufs[n]) vbufs[n] = fetch('assets/vo/' + n + '.mp3').then(r => { if (!r.ok) { if (r.status === 404) voOff = true; throw new Error('vo'); } return r.arrayBuffer(); })
      .then(ab => new Promise((res, rej) => vctx.decodeAudioData(ab, res, rej))).catch(e => { delete vbufs[n]; throw e; });
    return vbufs[n];
  }
  function vstop() { vgen++; vplaying.forEach(s => { try { s.stop(); } catch (e) { } }); vplaying = []; }
  async function vplay(names) {
    const c = vctxGet(); if (!c || c.state !== 'running') throw new Error('locked');
    const g = vgen, bs = await Promise.all(names.map(vload));
    for (const b of bs) {
      if (g !== vgen) return;
      await new Promise(res => {
        const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination);
        s.onended = () => { vplaying = vplaying.filter(x => x !== s); res(); };
        vplaying.push(s); s.start();
      });
    }
  }
  let skipRes = null, skipP = new Promise(r => { skipRes = r; });
  function skip() {
    vstop();
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { }
    const r = skipRes; skipP = new Promise(x => { skipRes = x; }); r();
  }
  function speakAs(id, text, enabled = true, interrupt = true, opts) {
    const n = NPC[id];
    if (!n || !text) return text || '';
    const rate = Math.min(2, n.rate * rateMul);
    const minRead = Math.min(3000, 500 + text.length * 110 / rate);   // 至少留時間看泡泡
    const prev = interrupt ? Promise.resolve() : lastDone;
    const plan = enabled && !voOff ? voPlan(id, text) : null;
    if (plan && interrupt) { vstop(); try { speechSynthesis.cancel(); } catch (e) { } }
    const canSpeak = enabled && !plan && 'speechSynthesis' in window;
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
    const ttsNow = () => {        // 音檔播不出來（例如還沒點過畫面）時，改用合成語音
      if (!('speechSynthesis' in window)) return Promise.resolve();
      try {
        const v = new SpeechSynthesisUtterance(text); v.lang = 'zh-TW'; v.rate = rate;
        const pv = pickVoice(n); if (pv.voice) v.voice = pv.voice; v.pitch = pv.real ? n.pitchReal : n.pitch;
        return new Promise(res => { const t = setTimeout(res, Math.min(6500, 700 + text.length * 280 / rate) + 800); v.onend = v.onerror = () => { clearTimeout(t); res(); }; speechSynthesis.speak(v); });
      } catch (e) { return Promise.resolve(); }
    };
    lastDone = Promise.race([sp, prev.then(() => {
      const read = new Promise(r => setTimeout(r, Math.min(minRead, 1200)));
      if (plan) return Promise.all([read, vplay(plan).catch(() => ttsNow())]);
      if (!u) return new Promise(r => setTimeout(r, minRead));
      const est = Math.min(6500, 700 + text.length * 280 / rate);
      const spoken = new Promise(res => {
        const t = setTimeout(res, est + 800);
        u.onend = u.onerror = () => { clearTimeout(t); setTimeout(res, 150); };
      });
      return Promise.all([read, spoken]);
    })]);
    if (u) { try { speechSynthesis.speak(u); } catch (e) { } }
    if (!opts || !opts.narr) { pending++; lastDone.then(() => { pending = Math.max(0, pending - 1); }); }
    return text;
  }
  // 牌友／玩家的趣味語音：排隊一句一句說完，不互相打斷
  function npcLine(id, event, enabled) {
    const n = NPC[id];
    if (!n || !n[event]) return '';
    return speakAs(id, pick(n[event]), enabled, false);
  }
  // 旁白：角色在說話時不插嘴；重要的話排在角色說完之後
  NPC.narr = { name: '旁白', gender: 'f', pitch: 1, pitchReal: 1, rate: 1 };
  function narrate(text, { important = false, rate = 1 } = {}) {
    if (!text || !('speechSynthesis' in window)) return;
    if (busy() && !important) return;
    NPC.narr.rate = rate / Math.max(.5, rateMul);
    speakAs('narr', text, true, false, { narr: true });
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

  window.YJAudio = { hasVO: (id, t) => !!voPlan(id, t), npcLine, speakAs, bgm, NPC, pick, setRate: m => { rateMul = m; }, waitSpeech: () => lastDone, skip, narrate, busy, whenQuiet };
})();
