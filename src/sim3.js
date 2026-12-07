require('./engine.js');
const { Game, STAKES, T } = globalThis.MJ;
async function run(diff, N){
  let game;
  const io = { event(){}, async pause(){},
    async humanTurn(o){ const p=game.players[0]; if(o.canWin) return {type:'win'};
      if (Math.random()<0.6) return game.aiTurn(p,o);
      const h=p.hand; return {type:'discard', k:h[Math.floor(Math.random()*h.length)]}; },
    async humanClaim({k,opts}){ if(opts.win) return {type:'win'}; if(opts.pong && T.isDragon(k)) return {type:'pong'}; return {type:'pass'}; } };
  game = new Game(io, {difficulty: diff}); game.stake = STAKES[50];
  const c = {self:0, ron:0, deal:0, paid:0, other:0, draw:0}; let net=0;
  for (let i=0;i<N;i++){ const b=game.players[0].coins; const r=await game.playRound(); net+=game.players[0].coins-b-5;
    if (r.type==='draw') c.draw++; else if (r.seat===0) c[r.selfDraw?'self':'ron']++; else if (r.selfDraw) c.paid++; else if (r.from===0) c.deal++; else c.other++;
    game.players.forEach(p=>p.coins=1000); }
  const pct=k=>(100*c[k]/N).toFixed(1);
  console.log(JSON.stringify({diff, self:pct('self'), ron:pct('ron'), win:(100*(c.self+c.ron)/N).toFixed(1), deal:pct('deal'), paid:pct('paid'), other:pct('other'), draw:pct('draw'), ev:(net/N).toFixed(1)}));
}
(async()=>{ await run('easy',3000); await run('normal',3000); })();
