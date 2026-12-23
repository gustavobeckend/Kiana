'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Activity,activityStats,activityRanking,voiceTime}=require('../src/activity');
const {syncCommands}=require('../src/commands');
const {pageData,svgCard}=require('../src/leaderboard-card');
const {defaults}=require('../src/bombs');
test('atividade de texto e voz persiste por servidor e nao conta bots ou AFK',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-xp-'));
  try{
    const file=path.join(dir,'activity.json');let now=0;
    const a=new Activity(file,()=>now),guild={id:'g',shardId:0,afkChannelId:'afk'};
    const message={guild,author:{id:'u',bot:false}};
    a.message(message);a.message(message);a.message({...message,author:{id:'b',bot:true}});a.message({...message,webhookId:'w'});
    const state={guild,id:'u',channelId:'voice',member:{user:{bot:false}}};
    a.voice(state);now=45000;a.voice({...state,channelId:'voice2'});now=90000;a.voice({...state,channelId:'afk'});
    now=120000;a.tick();
    assert.deepEqual(activityStats(a.guildData('g'),'u'),{messages:2,voiceMs:90000,xp:11});
    a.voice(state);now=150000;a.pauseShard(0);now=180000;a.tick();
    assert.equal(activityStats(a.guildData('g'),'u').xp,16);
    a.flush();const loaded=new Activity(file,()=>now);
    assert.deepEqual(activityStats(loaded.guildData('g'),'u'),{messages:2,voiceMs:120000,xp:16});
    assert.equal(activityStats(loaded.guildData('other'),'u').xp,0);
    assert.equal(voiceTime(3660000),'1h 01min');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('ranking de XP e card separados do ranking de bombas',()=>{
  const data={a:{messages:4,voiceMs:0},b:{messages:1,voiceMs:120000}};
  assert.equal(activityRanking(data)[0].id,'b');
  const cfg=defaults(),page=pageData(cfg,1,'xp',data);
  assert.equal(page.champion.xp,13);assert.match(svgCard(page),/Leaderboard de XP/);
  assert.equal(pageData(cfg).champion,null);
});
test('sincronizacao substitui comandos antigos globais e locais',async()=>{
  const calls=[],manager=id=>{
    let current=new Map([['old',{id:'old',type:1,name:'queue'}]]);
    return {fetch:async()=>current,set:async entries=>{calls.push([id,entries.map(e=>e.name)]);current=new Map(entries.map(e=>[e.name,{...e,id:e.name}]));},delete:async id=>current.delete(id)};
  };
  const guilds=new Map(['a','b'].map(id=>[id,{id,commands:manager(id)}]));
  const client={guilds:{cache:guilds},application:{id:'app',commands:manager('global')}};
  const entries=['profile','leaderboard-bomb','leaderboard-xp'].map(name=>({toJSON:()=>({name})}));
  const logs=[];
  await syncCommands(client,entries,undefined,s=>logs.push(s));
  assert.deepEqual(calls,[['global',['profile','leaderboard-bomb','leaderboard-xp']],['a',[]],['b',[]]]);
  assert.ok(logs.every(s=>s.includes('/queue')));
  calls.length=0;await syncCommands(client,entries,'a',()=>{});
  assert.deepEqual(calls,[['a',['profile','leaderboard-bomb','leaderboard-xp']],['global',[]]]);
});
test('comandos locais sao limpos mesmo se sincronizacao global falhar',async()=>{
  let cleared=false;const remaining=new Map([['old',{id:'old',name:'old'}]]);
  const client={application:{id:'app',commands:{fetch:async()=>{throw Error('global indisponivel');}}},guilds:{cache:new Map([['g',{id:'g',commands:{fetch:async()=>remaining,set:async()=>{cleared=true;remaining.clear();}}}]])}};
  await assert.rejects(()=>syncCommands(client,[],undefined,()=>{}),/global indisponivel/);
  assert.equal(cleared,true);
});
test('exclui por ID comando obsoleto que sobreviva ao overwrite',async()=>{
  const {syncScope}=require('../src/commands');
  const current=new Map([['old',{id:'old',name:'queue',type:1}],['keep',{id:'keep',name:'help',type:1}]]);
  const deleted=[];
  await syncScope({fetch:async()=>current,set:async()=>{},delete:async id=>{deleted.push(id);current.delete(id);}},[{name:'help',type:1}],'test',()=>{});
  assert.deepEqual(deleted,['old']);
});
