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
    a.message(message);now=30000;a.message(message);now=0;a.message({...message,author:{id:'b',bot:true}});a.message({...message,webhookId:'w'});
    const state={guild,id:'u',channelId:'voice',member:{user:{bot:false}}};
    const friend={guild,id:'f',member:state.member};
    a.voice(state);a.voice({...friend,channelId:'voice'});now=45000;a.voice({...friend,channelId:'voice2'});a.voice({...state,channelId:'voice2'});now=90000;a.voice({...state,channelId:'afk'});
    now=120000;a.tick();
    assert.deepEqual(activityStats(a.guildData('g'),'u'),{messages:2,voiceMs:90000,xp:11});
    a.voice(state);a.voice({...friend,channelId:'voice'});now=150000;a.pauseShard(0);now=180000;a.tick();
    assert.equal(activityStats(a.guildData('g'),'u').xp,16);
    a.flush();const loaded=new Activity(file,()=>now);
    assert.deepEqual(activityStats(loaded.guildData('g'),'u'),{messages:2,voiceMs:120000,xp:16});
    assert.equal(activityStats(loaded.guildData('other'),'u').xp,0);
    assert.equal(voiceTime(3660000),'1h 01min');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('mensagens seguidas contam no total, mas só uma a cada 30 segundos dá XP',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-xp-'));let now=0;
  const a=new Activity(path.join(dir,'activity.json'),()=>now),send=(id,g='g')=>a.message({guild:{id:g},author:{id,bot:false}});
  try{
    for(let n=0;n<100;n++)send('u');send('v');
    assert.deepEqual(activityStats(a.guildData('g'),'u'),{messages:100,voiceMs:0,xp:3});assert.equal(activityStats(a.guildData('g'),'v').xp,3);
    assert.deepEqual(activityStats(a.globalData(),'u'),{messages:100,voiceMs:0,xp:3});
    now=29999;send('u');assert.equal(activityStats(a.guildData('g'),'u').xp,3);now=30000;send('u');assert.equal(activityStats(a.guildData('g'),'u').xp,6);
    now=60000;a.flush();assert.equal(a.lastMessage.size,0);
  }finally{a.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('call sozinho soma tempo, mas só dá XP com companhia, contada no minuto certo',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-xp-'));let now=0;const M=60000,file=path.join(dir,'activity.json'),a=new Activity(file,()=>now);
  const guild={id:'g',shardId:0,afkChannelId:'afk'},go=(id,channelId,bot=false)=>a.voice({guild,id,channelId,member:{user:{bot}}}),xp=id=>activityStats(a.guildData('g'),id).xp;
  try{
    go('u','v');go('robo','v',true);now=10*M;go('x','v');assert.equal(xp('u'),0);
    now=13*M;go('x','outra');assert.equal(xp('u'),15);assert.equal(xp('x'),15);
    now=20*M;a.tick();assert.equal(xp('u'),15);assert.equal(activityStats(a.guildData('g'),'u').voiceMs,20*M);
    go('x','v');now=21*M;a.pauseGuild('g');assert.equal(xp('u'),20);assert.equal(xp('x'),20);assert.equal(activityStats(a.globalData(),'u').xp,20);
    a.flush();const b=new Activity(file,()=>now);assert.equal(activityStats(b.guildData('g'),'u').xp,20);b.close();
  }finally{a.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('ranking de XP e card separados do ranking de bombas',()=>{
  const data={a:{messages:4,voiceMs:0},b:{messages:1,voiceMs:120000}};
  assert.equal(activityRanking(data)[0].id,'b');
  const cfg=defaults(),page=pageData(cfg,1,'xp',data);
  assert.equal(page.podium[0].xp,13);assert.match(svgCard(page),/>XP</);
  assert.deepEqual(pageData(cfg).podium,[]);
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
