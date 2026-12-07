require('./engine.js');
const { Game, STAKES } = globalThis.MJ;
async function run(diff, N, stakeKey){
  let game;
  const io = { event(){}, async pause(){},
    async humanTurn(o){ return game.aiTurn(game.players[0], o); },
    async humanClaim({k,from,opts}){ return game.recommendClaim(k, from, opts); } };
  game = new Game(io, {difficulty: diff}); game.stake = STAKES[stakeKey];
  const c = {self:0, ron:0, deal:0, paid:0, other:0, draw:0}; let net=0, taiSum=0, taiN=0, deal3=0;
  for (let i=0;i<N;i++){
    const before = game.players[0].coins;
    const r = await game.playRound();
    net += game.players[0].coins - before - 5;  // 不含陪玩獎勵
    if (r.type==='draw') c.draw++;
    else if (r.seat===0){ c[r.selfDraw?'self':'ron']++; taiSum+=r.tai; taiN++; }
    else if (r.selfDraw) c.paid++;
    else if (r.from===0) c.deal++;
    else c.other++;
    game.players.forEach(p=>p.coins=1000);
  }
  const pct = k => (100*c[k]/N).toFixed(1);
  console.log(JSON.stringify({diff, stake:stakeKey, N, self:pct('self'), ron:pct('ron'), win:(100*(c.self+c.ron)/N).toFixed(1), deal:pct('deal'), paid:pct('paid'), other:pct('other'), draw:pct('draw'), avgTai:(taiSum/taiN).toFixed(2), evPerRound:(net/N).toFixed(1)}));
}
(async()=>{ for (const d of ['easy','normal']) for (const s of [10,50,100]) await run(d, 4000, s); })();
