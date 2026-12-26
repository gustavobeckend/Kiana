'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {ChannelType,PermissionFlagsBits}=require('discord.js');
const {Activity,activityStats}=require('../src/activity');
const {xpEnabled,announceLevel}=require('../src/xp-system');
const {handleXp}=require('../src/xp-roles');
test('XP opt-in, canal obrigatório, anúncio único e pausa sem perda de progresso',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-xp-system-'));
  try{
    let cfg={},now=0,view;const sent=[];
    const guild={id:'g',shardId:0,members:{me:{}},channels:{cache:new Map()},voiceStates:{cache:new Map()}};
    guild.channels.cache.set('log',{id:'log',type:ChannelType.GuildText,permissionsFor:()=>({has:()=>true}),send:async p=>{sent.push(p);}});
    for(const id of ['u','amigo'])guild.voiceStates.cache.set(id,{guild,id,channelId:'voice',member:{user:{bot:false}}});
    const store={get:()=>cfg,set:(_,c)=>(cfg=c)},client={guilds:{cache:new Map([['g',guild]])}};
    const activity=new Activity(path.join(dir,'activity.json'),()=>now,{isEnabled:()=>xpEnabled(cfg),onLevelUp:e=>announceLevel(client,store,e)});
    const i={guild,guildId:'g',user:{id:'admin'},memberPermissions:{has:p=>p===(PermissionFlagsBits.ManageGuild|PermissionFlagsBits.ManageRoles)},inGuild:()=>true,isChatInputCommand:()=>true,isMessageComponent:()=>false,isModalSubmit:()=>false,commandName:'xp',reply:async p=>{view=p;},update:async p=>{view=p;}};
    const act=(action,extra={})=>handleXp({...i,isChatInputCommand:()=>false,isMessageComponent:()=>true,customId:'xp:'+action,isButton:()=>true,isChannelSelectMenu:()=>false,...extra},store,activity);
    const xp=()=>activityStats(activity.guildData('g'),'u').xp;
    await handleXp(i,store,activity);assert.equal(view.components[1].components[0].disabled,true);
    activity.add('g','u',100);assert.equal(xp(),0);
    await act('enable');assert.equal(xpEnabled(cfg),false);
    await act('channel',{isButton:()=>false,isChannelSelectMenu:()=>true,values:['log']});
    await act('enable');assert.equal(xpEnabled(cfg),true);assert.equal(activity.sessions.size,2);
    assert.doesNotMatch(view.embeds[0].description,/O sistema está contabilizando a atividade|Level-up por mensagem/);
    activity.add('g','u',33);assert.equal(sent.length,0);
    activity.add('g','u',1);assert.equal(sent.length,1);assert.equal(sent[0].embeds[0].fields[1].value,'1');
    activity.add('g','u',1);assert.equal(sent.length,1);
    now=60000;activity.tick();assert.equal(xp(),110);
    await act('disable');assert.equal(activity.sessions.size,0);
    now=3600000;activity.tick();activity.add('g','u',10);assert.equal(xp(),110);
    await act('enable');now+=60000;activity.tick();assert.equal(xp(),115);assert.equal(sent.length,1);
    activity.reset('g','u');activity.add('g','u',100);assert.equal(sent.length,2);assert.equal(sent[1].embeds[0].fields[1].value,'2');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('anúncio mantém foto do membro como thumbnail',()=>{
  const {levelPayload}=require('../src/xp-system');
  const {progress}=require('../src/levels');
  const before={xp:99,progress:progress(99)},after={xp:102,progress:progress(102),messages:34,voiceMs:0};
  const avatar='https://cdn.discordapp.com/avatars/123/avatar.png';
  const payload=levelPayload({},'123',before,after,avatar);
  assert.equal(payload.embeds[0].thumbnail.url,avatar);
  assert.equal(levelPayload({},'123',before,after).embeds[0].thumbnail,undefined);
});

test('level-up usa chat de origem e só anuncia patente após concessão real',async()=>{
  const {Rewards}=require('../src/xp-roles');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-xp-origin-'));
  try{
    const cfg={xpEnabled:true,xpChannelId:'backup',xpRoles:{1:['r1'],2:['r2']}},store={get:()=>cfg},sent=[],added=[],tasks=[];
    const guild={id:'g',members:{me:{},cache:new Map()},channels:{cache:new Map()},roles:{cache:new Map()}};
    for(const id of ['chat','backup'])guild.channels.cache.set(id,{id,type:ChannelType.GuildText,permissionsFor:()=>({has:()=>true}),send:async p=>{sent.push({id,p});}});
    for(const id of ['r1','r2'])guild.roles.cache.set(id,{id,editable:true,managed:false,permissions:{bitfield:0n}});
    const member={id:'u',guild,user:{bot:false},roles:{cache:new Map(),add:async id=>{added.push(id);}}};guild.members.cache.set('u',member);
    const client={guilds:{cache:new Map([['g',guild]])}};
    const activity=new Activity(path.join(dir,'activity.json'),()=>0,{onLevelUp:e=>{const task=announceLevel(client,store,e,rewards);tasks.push(task);return task;}});
    const rewards=new Rewards(store,activity);
    activity.add('g','u',33);activity.message({guild,author:{id:'u'},channelId:'chat'});await Promise.all(tasks);
    assert.deepEqual(added,['r1']);assert.equal(sent[0].id,'chat');assert.match(sent[0].p.embeds[0].title,/nova patente/);
    assert.equal(sent[0].p.embeds[0].fields.find(f=>f.name==='Cargo recebido').value,'<@&r1>');
    assert.deepEqual(await rewards.check(member),[]);
    activity.add('g','u',0,40*60000);await Promise.all(tasks);assert.deepEqual(added,['r1','r2']);assert.equal(sent[1].id,'backup');
    activity.add('g','u',100,0,'chat');await Promise.all(tasks);assert.equal(sent[2].id,'backup');assert.match(sent[2].p.embeds[0].title,/subiu de nível/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
