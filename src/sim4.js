require('./engine.js');
const { Game, STAKES, T } = globalThis.MJ;
async function run(model, tune, N){
  let game;
  const io = { event(){}, async pause(){},
    async humanTurn(o){ const p=game.players[0]; if(o.canWin) return {type:'win'};
      if (model==='assist' || Math.random()<0.6) return game.aiTurn(p,o);
      const h=p.hand; return {type:'discard', k:h[Math.floor(Math.random()*h.length)]}; },
    async humanClaim({k,from,opts}){ if (model==='assist') return game.recommendClaim(k,from,opts);
      if(opts.win) return {type:'win'}; if(opts.pong && T.isDragon(k)) return {type:'pong'}; return {type:'pass'}; } };
  game = new Game(io, {difficulty:'easy', easyTune: tune, assistOn: model==='assist'}); game.stake = STAKES[20];
  const c={win:0,deal:0,paid:0,other:0,draw:0,self:0}; let net=0;
  for (let i=0;i<N;i++){ const b=game.players[0].coins; const r=await game.playRound(); net+=game.players[0].coins-b-5;
    if (r.type==='draw') c.draw++; else if (r.seat===0){c.win++; if(r.selfDraw)c.self++;} else if (r.selfDraw) c.paid++; else if (r.from===0) c.deal++; else c.other++;
    game.players.forEach(p=>p.coins=1000); }
  const pc=k=>(100*c[k]/N).toFixed(1);
  console.log(model.padEnd(7), JSON.stringify(tune), 'win', pc('win'), 'self', pc('self'), 'paid', pc('paid'), 'other', pc('other'), 'draw', pc('draw'), 'ev', (net/N).toFixed(1));
}
(async()=>{
  const tunes = JSON.parse(process.argv[2]);
  for (const t of tunes) { await run(process.argv[3]||'novice', t, 2000); }
})();
