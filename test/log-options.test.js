'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {AuditLogEvent,ChannelType,PermissionFlagsBits}=require('discord.js');
const {ids,selectedLogs,enabledLog}=require('../src/log-options');
const {logPanel,handleAdmin}=require('../src/admin');
const {sendLog,auditCategory,auditTitle}=require('../src/logs');
test('25 opções, compatibilidade com config antiga e seleção vazia',()=>{
  assert.equal(ids.length,25);
  assert.equal(new Set(ids).size,25);
  assert.ok(selectedLogs({}).includes('message_delete'));
  assert.ok(!selectedLogs({}).includes('message_edit'));
  assert.deepEqual(selectedLogs({logEvents:[]}),[]);
  assert.equal(enabledLog({logEvents:['ban']},'ban'),false);
  assert.equal(enabledLog({logChannelId:'log',logEvents:['ban']},'ban'),true);
  assert.equal(enabledLog({logChannelId:'log',logEvents:['ban']},'timeout'),false);
});
test('painel salva somente eventos conhecidos e só o administrador autor pode interagir',async()=>{
  let cfg={logChannelId:'log',logEvents:['voice_join']},view;
  const store={get:()=>cfg,set:(_,c)=>(cfg=c)};
  const i={guildId:'g',user:{id:'a'},inGuild:()=>true,memberPermissions:{has:p=>p===PermissionFlagsBits.Administrator},isChatInputCommand:()=>true,commandName:'set-log',isButton:()=>false,reply:async p=>{view=p;},update:async p=>{view=p;},deferUpdate:async()=>{}};
  await handleAdmin(i,store,{});
  assert.equal(view.components[1].components[0].options.length,25);
  assert.deepEqual(view.components[1].components[0].options.filter(o=>o.default).map(o=>o.value),['voice_join']);
  const select={...i,isChatInputCommand:()=>false,isStringSelectMenu:()=>true,isChannelSelectMenu:()=>false,customId:'kl:a:events',values:['ban','message_edit','unknown']};
  await handleAdmin(select,store,{});
  assert.deepEqual(cfg.logEvents,['message_edit','ban']);
  await handleAdmin({...select,user:{id:'b'},values:['voice_join']},store,{});
  assert.deepEqual(cfg.logEvents,['message_edit','ban']);
  await handleAdmin({...select,values:[]},store,{});
  assert.deepEqual(cfg.logEvents,[]);
});
test('envio respeita categoria e canal privado',async()=>{
  let cfg={logChannelId:'log',logEvents:['ban']},sent=0;
  const everyone={};
  const c={type:ChannelType.GuildText,permissionsFor:r=>({has:()=>r!==everyone}),send:async()=>{sent++;}};
  const guild={id:'g',channels:{cache:new Map([['log',c]])},members:{me:{}},roles:{everyone}};
  const store={get:()=>cfg};
  assert.equal(await sendLog(guild,store,{content:'test'},'timeout'),false);
  assert.equal(await sendLog(guild,store,{content:'test'},'ban'),true);
  assert.equal(sent,1);
  cfg.logEvents=[];
  assert.equal(await sendLog(guild,store,{content:'test'},'ban'),false);
});
test('categorias de auditoria e exclusão de bombas',()=>{
  assert.equal(auditCategory({action:AuditLogEvent.MemberBanAdd}),'ban');
  assert.equal(auditCategory({action:AuditLogEvent.MemberUpdate,changes:[{key:'communication_disabled_until'}]}),'timeout');
  assert.equal(auditTitle({action:AuditLogEvent.MemberUpdate,executorId:'bot',reason:'Perlica: bomba aleatória'},'bot'),null);
});
