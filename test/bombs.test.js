'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { defaults, parseDuration, validateBomb, drawBomb, eligible, totalUnits, chanceText, TOTAL } = require('../src/bombs');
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
  const config = {...defaults(), enabled:true, channelIds:['chat'], immuneRoles:['staff']};
  const member = {id:'user', moderatable:true, isCommunicationDisabled:()=>false, roles:{cache:new Set()}};
  const message = {guild:{ownerId:'owner'}, author:{bot:false}, channelId:'chat', member};
  assert.equal(eligible(message,config),true);
  assert.equal(eligible({...message,channelId:'other'},config),false);
  assert.equal(eligible(message,{...config,channelIds:[]}),false);
  assert.equal(eligible(message,{...config,channelIds:undefined}),false);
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
    first.set('a',{...first.get('a'),enabled:true,channelIds:['chat']});
    assert.equal(first.get('b').enabled,false);
    const second = new Store(file);
    assert.equal(second.get('a').enabled,true);
    assert.deepEqual(second.get('a').channelIds,['chat']);
    second.set('legacy',{enabled:true,immuneRoles:[],bombs:[],stats:{user:{points:10}}});
    assert.equal(second.get('legacy').enabled,false);
    assert.deepEqual(second.get('legacy').channelIds,[]);
    assert.deepEqual(second.get('legacy').stats,{user:{points:10}});
    assert.equal(second.get('b').enabled,false);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('duracoes intuitivas e compostas', () => {
  const cases = [['1h',60],['1hr',60],['1min',1],['1m',1],['7',7],['1H',60],['1 hr',60],['1h30m',90],['2h 30min',150],['1 dia',1440],['2 dias',2880],['1d 2h 3min',1563],['28d',40320],['672h',40320],['1 hora',60],['5 minutos',5]];
  for (const [input, expected] of cases) {
    assert.equal(parseDuration(input), expected, input);
    assert.equal(validateBomb(input,'0,01',[]).minutes, expected, input);
  }
});
test('duracoes invalidas nao geram punicoes', () => {
  for (const input of ['', '0', '0m', '-1h', '29d', '28d1m', '40321', '1h lixo', '1h2', '1h1h', '1m1h', '1.5h', '1s', '999999999999999999999h']) {
    assert.throws(() => parseDuration(input), undefined, input);
  }
});
