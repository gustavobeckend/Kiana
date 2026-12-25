'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {progress,levelThreshold}=require('../src/levels');
const {earnedRoles,panel}=require('../src/xp-roles');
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
