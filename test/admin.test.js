'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PermissionFlagsBits,AuditLogEvent,ChannelType}=require('discord.js');
const {Activity,activityStats}=require('../src/activity');
const {resetStats,handleAdmin}=require('../src/admin');
const {auditTitle,isBombAudit,logChannel}=require('../src/logs');
const {logSvg}=require('../src/log-card');
function fixture(){
  let config={stats:{u:{bombs:2,points:50},v:{bombs:1,points:10}},enabled:true,channelIds:['chat'],xpRoles:{1:['r']}};
  const store={get:()=>config,set:(_,c)=>(config=c)};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-admin-'));
  let now=1000;
  const activity=new Activity(path.join(dir,'activity.json'),()=>now);
  const guild={id:'g',channels:{cache:new Map()},members:{me:{}},roles:{everyone:{}}};
  return {store,activity,guild,advance:ms=>now+=ms,close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('reset por tipo e alvo preserva outros dados e reinicia a sessão de voz',()=>{
  const f=fixture();const {store,activity,guild}=f;
  try{
    activity.add('g','u',100,60000);activity.add('g','v',5);
    for(const id of ['u','amigo'])activity.voice({guild,id,channelId:'voice',member:{user:{bot:false}}});
    f.advance(60000);
    resetStats(store,activity,'g','u','xp');
    assert.equal(store.get('g').stats.u.bombs,2);
    assert.equal(activityStats(activity.guildData('g'),'u').xp,0);
    f.advance(60000);activity.tick();
    assert.equal(activityStats(activity.guildData('g'),'u').xp,5);
    assert.equal(activityStats(activity.guildData('g'),'v').xp,15);
    resetStats(store,activity,'g','u','bomb');
    assert.equal(store.get('g').stats.u,undefined);
    assert.equal(store.get('g').stats.v.bombs,1);
    assert.equal(activityStats(activity.guildData('g'),'u').xp,5);
    resetStats(store,activity,'g',null,'all');
    assert.deepEqual(store.get('g').stats,{});
    assert.deepEqual(activity.guildData('g'),{});
    assert.equal(store.get('g').enabled,true);
    assert.deepEqual(store.get('g').xpRoles,{1:['r']});
  }finally{f.close();}
});
test('reset só executa após confirmação do mesmo administrador, uma única vez',async()=>{
  const f=fixture();const {store,activity,guild}=f;
  try{
    let view,acks=0;
    const i={guild,guildId:'g',user:{id:'admin'},memberPermissions:{has:p=>p===PermissionFlagsBits.Administrator},inGuild:()=>true,isChatInputCommand:()=>true,isButton:()=>false,commandName:'reset-user',options:{getString:()=>'bomb',getUser:()=>({id:'u'})},reply:async p=>{view=p;},editReply:async()=>{},update:async p=>{view=p;},deferUpdate:async()=>{acks++;}};
    await handleAdmin(i,store,activity);
    assert.equal(store.get('g').stats.u.bombs,2);
    const customId=view.components[0].components[0].custom_id;
    const button={...i,isChatInputCommand:()=>false,isButton:()=>true,customId};
    await handleAdmin({...button,user:{id:'other'}},store,activity);
    assert.equal(store.get('g').stats.u.bombs,2);
    await handleAdmin(button,store,activity);
    assert.equal(store.get('g').stats.u,undefined);
    store.get('g').stats.u={bombs:3,points:50};
    await handleAdmin(button,store,activity);
    assert.equal(store.get('g').stats.u.bombs,3);
    assert.equal(acks,2);
  }finally{f.close();}
});
test('log de auditoria ignora apenas bombas da Kiana e registra moderação',()=>{
  const entry={action:AuditLogEvent.MemberUpdate,executorId:'kiana',reason:'Perlica: bomba aleatória'};
  assert.equal(isBombAudit(entry,'kiana'),true);
  assert.equal(auditTitle(entry,'kiana'),null);
  assert.equal(auditTitle({...entry,executorId:'mod',changes:[{key:'communication_disabled_until',new:'2026-12-14'}]},'kiana'),'Membro silenciado');
  assert.equal(auditTitle({action:AuditLogEvent.MemberBanAdd},'kiana'),'Membro banido');
});
test('logs exigem canal privado e permissões do bot',()=>{
  const f=fixture();
  try{
    const guild=f.guild,role=guild.roles.everyone;
    const channel={type:ChannelType.GuildText,permissionsFor:r=>({has:()=>r!==role})};
    guild.channels.cache.set('log',channel);
    assert.equal(logChannel(guild,'log'),channel);
    channel.permissionsFor=()=>({has:()=>true});
    assert.equal(logChannel(guild,'log'),null);
  }finally{f.close();}
});
test('card de mensagem recria texto escapado e anexos',()=>{
  const svg=logSvg({name:'A<&',content:'<hello>\nworld',attachments:['a.png'],id:'123'});
  assert.match(svg,/&lt;hello&gt;/);
  assert.match(svg,/world/);
  assert.match(svg,/a\.png/);
});

test('card de log incorpora avatar circular e usa inicial quando indisponível',()=>{
  const avatar='data:image/png;base64,iVBORw0KGgo=';
  const svg=logSvg({name:'Isnou',content:'teste',avatar});
  assert.match(svg,/clip-path="url\(#authorAvatar\)"/);
  assert.ok(svg.includes(avatar));
  assert.doesNotMatch(logSvg({name:'Isnou',avatar:'https://example.com/avatar.png'}),/authorAvatar/);
});
