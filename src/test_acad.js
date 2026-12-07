require('./engine.js'); require('./academy-gen.js');
const { T, isWinHand } = globalThis.MJ; const A = globalThis.MJAcademy;
let bad=0;
for (let i=0;i<2000;i++){ const q=A.tenpaiQuestion(); if(q.kind!=='tenpai'){bad++;continue;}
  const ans=q.options.find(o=>o.label===q.answer).k;
  if(!isWinHand(q.hand.concat([ans]),3)) {bad++; console.log('BAD',q);}
  for (const o of q.options) if (o.label!==q.answer && isWinHand(q.hand.concat([o.k]),3)) {bad++; console.log('DISTRACTOR WINS', q.hand.map(T.name), o.label);} }
console.log('tenpai bad', bad);
const tq=A.tileQuestion(); console.log(tq.answer, tq.options.map(o=>o.label), tq.tip);
const q=A.tenpaiQuestion(); console.log('melds', q.melds.map(m=>m.tiles.map(T.name).join('')), 'hand', q.hand.map(T.name).join(' '), 'ans', q.answer, q.options.map(o=>o.label), q.tip);
(async()=>{ const t=Date.now(); for(let i=0;i<5;i++){ const s=await A.scoreQuestion(); console.log(s.kind, s.selfDraw?'自摸':'放槍', s.hand.map(T.name).join(''), '|', s.answer, s.options.map(o=>o.label).join(','), '|', s.tip);} console.log('ms per', (Date.now()-t)/5); })();
