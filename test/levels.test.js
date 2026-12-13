'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {progress,levelThreshold}=require('../src/levels');
const {earnedRoles,panel}=require('../src/xp-roles');
const {pageData,svgCard}=require('../src/leaderboard-card');
test('níveis crescentes e limites exatos',()=>{
  for(let l=0;l<100;l++){
    const xp=levelThreshold(l);
    assert.equal(progress(xp).level,l);assert.equal(progress(xp).ratio,0);
    assert.equal(progress(levelThreshold(l+1)-1).level,l);
  }
  assert.equal(progress(150).level,1);assert.equal(progress(150).ratio,.25);
});
test('cargos cumulativos, deduplicados e painel',()=>{
  const cfg={xpRoles:{1:['a'],5:['b','a'],10:['c']}};
  assert.deepEqual(earnedRoles(cfg,0),[]);assert.deepEqual(earnedRoles(cfg,5),['a','b']);
  assert.equal(panel(cfg).embeds[0].title,'Cargos por XP');
});
test('ranking de XP exibe níveis e barras sem alterar ranking de bombas',()=>{
  const svg=svgCard(pageData({},1,'xp',{a:{messages:150,voiceMs:0},b:{messages:80,voiceMs:0}}));
  assert.match(svg,/Nível 1/);assert.match(svg,/Nível 0/);assert.match(svg,/Próximo nível 2/);
  assert.match(svg,/25%/);assert.match(svgCard(pageData({})),/Leaderboard de bombas/);
});

test('XP usa o mesmo tamanho compacto e o gradiente preenchido no próprio campo',()=>{
  const data={a:{messages:150,voiceMs:0},b:{messages:80,voiceMs:0}};
  const svg=svgCard(pageData({},1,'xp',data));
  assert.match(svg,/width="1200" height="536"/);
  assert.match(svg,/id="xpFillchamp"/);
  assert.match(svg,/width="68.5" height="50"/);
  assert.match(svg,/id="xpFillrow0"/);
  assert.match(svg,/50 \/ 200 XP/);
});
