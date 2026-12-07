require('./engine.js');
const { Game, isWinHand, waits, T } = globalThis.MJ;
// 單元檢查
const H = s => s.split(' ').map(Number);
console.log('win 5sets+pair', isWinHand([0,1,2, 3,4,5, 6,7,8, 9,10,11, 27,27,27, 31,31], 0));
console.log('not win', isWinHand([0,1,2, 3,4,5, 6,7,8, 9,10,11, 27,27,28, 31,31], 0));
console.log('waits 1-9 wan + ...', waits([0,0,0,1,2,3,4,5,6,7,8,8,8, 27,27,27], 0).map(T.name).join(','));
let game;
const io = {
  event(){}, async pause(){},
  async humanTurn(o){ return game.aiTurn(game.players[0], o); },
  async humanClaim({k,from,opts}){ if(opts.win) return {type:'win'}; if(opts.pong) return {type:'pong'}; return {type:'pass'}; },
};
(async()=>{
  game = new Game(io, {difficulty: process.argv[2]||'normal'});
  const tally = {win:0, draw:0, self:0}; const taiHist={}; const names={};
  for (let i=0;i<3000;i++){
    const r = await game.playRound();
    // 張數一致性
    for (const p of game.players){
      const n = p.hand.length + p.melds.length*3;
      if (r.type==='win' && p.seat===r.seat ? n!==17 : n!==16) { console.log('COUNT BUG', p.seat, n, r.type, r.seat); process.exit(1); }
    }
    if (r.type==='win'){ tally.win++; if(r.selfDraw) tally.self++; taiHist[r.tai]=(taiHist[r.tai]||0)+1; r.items.forEach(x=>names[x.label.replace(/ ×\d+/,'')]=(names[x.label.replace(/ ×\d+/,'')]||0)+1);
      const w = game.players[r.seat]; if(!isWinHand(w.hand, w.melds.length)) {console.log('WIN BUG'); process.exit(1);} }
    else tally.draw++;
  }
  console.log(tally, 'coins', game.players.map(p=>p.coins));
  console.log('tai', JSON.stringify(taiHist)); console.log(names);
})();
