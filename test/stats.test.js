'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/store');
const { defaults } = require('../src/bombs');
const { pointsForBomb, getStats, recordBomb, ranking, immunity } = require('../src/stats');
const { profileEmbed } = require('../src/profiles');
const { leaderboardEmbed } = require('../src/leaderboard-embeds');

test('bombas mais raras valem mais pontos', () => {
  const scores = defaults().bombs.map(pointsForBomb);
  assert.deepEqual(scores, [10,32,35,41,50,71,82,100,141,224,316]);
  assert.equal(pointsForBomb({units:100000000}),1);
  assert.equal(pointsForBomb({units:1}),3162);
  assert.throws(() => pointsForBomb({units:0}));
});
test('estatisticas acumulam e persistem sem alterar configuracoes antigas', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'kiana-stats-'));
  try {
    const file = path.join(dir,'guilds.json');
    const store = new Store(file);
    const cfg = store.get('a');
    store.set('a',{...cfg,enabled:true,channelIds:['chat'],immuneRoles:['staff']});
    assert.deepEqual(getStats(store.get('a'),'u'),{bombs:0,points:0});
    recordBomb(store,'a','u',cfg.bombs[0]);
    recordBomb(store,'a','u',cfg.bombs[1]);
    recordBomb(store,'a','v',cfg.bombs.at(-1));
    recordBomb(store,'b','u',cfg.bombs[0]);
    const loaded = new Store(file);
    assert.deepEqual(getStats(loaded.get('a'),'u'),{bombs:2,points:42});
    assert.deepEqual(getStats(loaded.get('b'),'u'),{bombs:1,points:10});
    assert.equal(ranking(loaded.get('a'))[0].id,'v');
    assert.equal(loaded.get('a').enabled,true);
    assert.deepEqual(loaded.get('a').immuneRoles,['staff']);
    assert.deepEqual(loaded.get('a').bombs,cfg.bombs);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('imunidade de perfil nao depende de timeout temporario', () => {
  const config = {...defaults(),immuneRoles:['staff']};
  const member = {id:'u',user:{bot:false},guild:{ownerId:'o'},moderatable:true,roles:{cache:new Set(['staff'])},isCommunicationDisabled:()=>true};
  assert.deepEqual(immunity(member,config),{roles:['staff'],automatic:false});
  assert.equal(immunity({...member,moderatable:false},config).automatic,true);
  assert.equal(immunity({...member,id:'o'},config).automatic,true);
  assert.equal(immunity({...member,user:{bot:true}},config).automatic,true);
});
test('perfil e leaderboard com dados e paginas', () => {
  const config = {...defaults(),immuneRoles:['staff'],stats:Object.fromEntries(Array.from({length:12},(_,i)=>[String(i+1),{points:(12-i)*10,bombs:i+1}]))};
  const member = {id:'1',displayName:'Jogador',displayAvatarURL:()=> 'https://example.com/avatar.png',user:{bot:false},guild:{ownerId:'o'},moderatable:true,roles:{cache:new Set(['staff'])}};
  const profile = profileEmbed(member,config,{'1':{messages:5},'2':{messages:10}},{'1':{messages:2}});
  assert.equal(profile.title,'Jogador');
  assert.equal(profile.fields[1].value,'120');
  assert.equal(profile.fields[2].name,'Rank XP servidor');
  assert.equal(profile.fields[2].value,'#1');
  assert.equal(profile.fields[4].value,'#2');
  assert.equal(profile.fields[3].value,'<@&staff>');
  const second = leaderboardEmbed(config,2);
  assert.match(second.description,/11\.\*\* <@11>/);
  assert.match(second.footer.text,/2\/2/);
  assert.equal(leaderboardEmbed(defaults()).description,'Ninguém recebeu uma bomba ainda.');
});
