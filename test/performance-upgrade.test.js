'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Activity,activityStats,activityRanking,activityRank}=require('../src/activity');
const {WorkQueue}=require('../src/work-queue');
const {RenderQueue}=require('../src/render-queue');
const {Store}=require('../src/store');
const {recordBomb,ranking}=require('../src/stats');
test('SQLite migra JSON uma vez, mantém XP fracionário, índices, resets e dados globais',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-sqlite-')),file=path.join(dir,'activity.json');
  const original=JSON.stringify({g:{a:{messages:5,voiceMs:120000,earnedXp:29.5},b:{messages:2,voiceMs:0}},__global:{a:{messages:7,voiceMs:120000},b:{messages:2,voiceMs:0}}});
  fs.writeFileSync(file,original);
  let a;
  try{
    a=new Activity(file);
    assert.equal(activityStats(a.guildData('g'),'a').xp,29);
    assert.equal(activityStats(a.globalData(),'a').xp,31);
    const first=activityRanking(a.guildData('g'));
    assert.strictEqual(activityRanking(a.guildData('g')),first);
    a.add('g','b',10);
    assert.equal(activityRank(a.guildData('g'),'b'),1);
    assert.notStrictEqual(activityRanking(a.guildData('g')),first);
    assert.equal(activityRank(a.guildData('g'),'a'),2);
    assert.equal(a.changes.get('g').size,1);
    a.flush();
    assert.equal(a.storage.db.prepare('SELECT COUNT(*) n FROM activity WHERE guild=?').get('g').n,2);
    assert.equal(a.storage.db.prepare('SELECT earned_xp FROM activity WHERE guild=? AND user=?').get('g','a').earned_xp,29.5);
    assert.ok(a.storage.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='activity_xp'").get());
    a.reset('g','a');a.close();a=null;
    assert.equal(fs.readFileSync(file,'utf8'),original);
    a=new Activity(file);
    assert.equal(activityStats(a.guildData('g'),'a').xp,0);
    assert.equal(activityStats(a.guildData('g'),'b').xp,36);
    assert.equal(activityStats(a.globalData(),'a').xp,31);
    a.reset('g');a.close();a=null;
    a=new Activity(file);
    assert.equal(Object.keys(a.guildData('g')).length,0);
    assert.equal(activityStats(a.globalData(),'b').xp,36);
  }finally{a?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('migração global legada sem __global e rank não cacheia objetos externos mutáveis',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-sqlite-global-')),file=path.join(dir,'activity.json');
  fs.writeFileSync(file,JSON.stringify({g:{a:{messages:5,voiceMs:120000}},h:{a:{messages:2,voiceMs:0}}}));
  const a=new Activity(file);
  try{
    assert.equal(activityStats(a.globalData(),'a').xp,31);
    const raw={a:{messages:5},b:{messages:3}};
    assert.equal(activityRank(raw,'a'),1);raw.b.messages=8;
    assert.equal(activityRank(raw,'a'),2);
  }finally{a.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('fila limita concorrência, mantém ordem por servidor e sinaliza excesso',async()=>{
  const q=new WorkQueue({concurrency:2,maxPending:2,waitMs:0,onOverflow:()=>false});
  const order=[];let release;
  const a=q.run(()=>new Promise(r=>{order.push('a');release=r;}),'g');
  const b=q.run(()=>{order.push('b');return true;},'g');
  const c=q.run(()=>{order.push('c');return true;},'g');
  assert.equal(await q.run(()=>true,'g'),false);
  const other=q.run(()=>{order.push('other');return true;},'h');
  assert.equal(await other,false); // saturated queue never accepts unbounded work
  assert.deepEqual(order,['a']);release(true);
  assert.deepEqual(await Promise.all([a,b,c]),[true,true,true]);assert.deepEqual(order,['a','b','c']);
});
test('fila animada expira só o pedido em espera e não cancela o ativo',async()=>{
  const q=new WorkQueue({maxPending:2,waitMs:20});
  let release;const a=q.run(()=>new Promise(r=>release=r));
  const b=q.run(()=>{throw Error('não deveria executar');});
  await Promise.resolve();assert.equal(await b,null);release(1);assert.equal(await a,1);
});
test('worker rasteriza PNG em sequência e libera erro sem bloquear próxima tarefa',async()=>{
  const queue=new RenderQueue();
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"><rect width="32" height="24" fill="red"/></svg>';
  const [a,b]=await Promise.all([queue.render(svg),queue.render(svg)]);
  assert.deepEqual(a,b);assert.equal(a.readUInt32BE(16),32);
  await assert.rejects(queue.render('malformed'));
  assert.equal((await queue.render(svg)).readUInt32BE(20),24);
});
test('bombas persistem local/global em uma operação e invalidam ranking',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-bomb-opt-')),file=path.join(dir,'guilds.json');
  try{
    const store=new Store(file);store.get('g');
    let calls=0;const original=store.setMany.bind(store);store.setMany=entries=>{calls++;return original(entries);};
    const prior=ranking(store.get('g'));
    recordBomb(store,'g','a',{units:100});
    assert.equal(calls,1);assert.equal(ranking(store.get('g'))[0].id,'a');
    assert.notStrictEqual(prior,ranking(store.get('g')));
    const reload=new Store(file);assert.deepEqual(reload.get('g').stats,reload.global().stats);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
