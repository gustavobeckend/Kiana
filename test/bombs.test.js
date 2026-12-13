'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { defaults, validateBomb, drawBomb, eligible, totalUnits, chanceText, TOTAL } = require('../src/bombs');
const { Store } = require('../src/store');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
test('11 bombas iniciais e chances decrescentes', () => {
  const { bombs, enabled } = defaults();
  assert.equal(enabled, false);
  assert.deepEqual(bombs.map(b => b.minutes), [3,5,7,10,15,30,45,60,120,360,1440]);
  assert.ok(bombs.every((b,i) => i === 0 || b.units < bombs[i-1].units));
  assert.equal(chanceText(bombs[0].units), '0.1');
});
test('sorteio exclusivo com limites exatos', () => {
  const bombs = defaults().bombs;
  assert.equal(drawBomb(bombs, 0), bombs[0]);
  assert.equal(drawBomb(bombs, bombs[0].units - 1), bombs[0]);
  assert.equal(drawBomb(bombs, bombs[0].units), bombs[1]);
  assert.equal(drawBomb(bombs, totalUnits(bombs) - 1), bombs.at(-1));
  assert.equal(drawBomb(bombs, totalUnits(bombs)), null);
  assert.equal(drawBomb(bombs, TOTAL - 1), null);
});
test('validacao da criacao e edicao', () => {
  const bombs = defaults().bombs;
  assert.equal(validateBomb('5','0,01',bombs).units, 10000);
  assert.equal(validateBomb('10','0.2',bombs,bombs[0].id).id, bombs[0].id);
  for (const [minutes,chance] of [['0','1'],['40321','1'],['5','0'],['5','100'],['5','0.0000001'],['5','NaN']]) assert.throws(() => validateBomb(minutes,chance,bombs));
});
test('imunes ignorados antes do sorteio', () => {
  const config = {...defaults(), enabled:true, immuneRoles:['staff']};
  const member = {id:'user', moderatable:true, isCommunicationDisabled:()=>false, roles:{cache:new Set()}};
  const message = {guild:{ownerId:'owner'}, author:{bot:false}, member};
  assert.equal(eligible(message,config),true);
  assert.equal(eligible({...message,author:{bot:true}},config),false);
  assert.equal(eligible({...message,webhookId:'123'},config),false);
  assert.equal(eligible({...message,member:{...member,moderatable:false}},config),false);
  assert.equal(eligible({...message,member:{...member,id:'owner'}},config),false);
  assert.equal(eligible({...message,member:{...member,isCommunicationDisabled:()=>true}},config),false);
  assert.equal(eligible({...message,member:{...member,roles:{cache:new Set(['staff'])}}},config),false);
  assert.equal(eligible(message,{...config,enabled:false}),false);
});
test('configuracao persiste isolada por servidor', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'perlica-'));
  try {
    const file = path.join(dir,'guilds.json');
    const first = new Store(file);
    first.set('a',{...first.get('a'),enabled:true});
    assert.equal(first.get('b').enabled,false);
    const second = new Store(file);
    assert.equal(second.get('a').enabled,true);
    assert.equal(second.get('b').enabled,false);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
