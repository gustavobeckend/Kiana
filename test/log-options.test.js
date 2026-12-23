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
test('painel legado permanece inativo: configurações de logs agora são feitas no Duality',async()=>{
  let cfg={logChannelId:'log',logEvents:['voice_join']},view,deferred=0;
  const store={get:()=>cfg,set:(_,c)=>(cfg=c)};
  const i={guildId:'g',user:{id:'a'},inGuild:()=>true,memberPermissions:{has:p=>p===PermissionFlagsBits.Administrator},isChatInputCommand:()=>true,commandName:'set-log',isButton:()=>false,reply:async p=>{view=p;},deferUpdate:async()=>{deferred++;}};
  assert.equal(await handleAdmin(i,store,{}),false);
  assert.equal(view,undefined);
  const select={...i,isChatInputCommand:()=>false,isStringSelectMenu:()=>true,isChannelSelectMenu:()=>false,customId:'kl:a:events',values:['ban','message_edit','unknown']};
  assert.equal(await handleAdmin(select,store,{}),true);
  assert.equal(deferred,1);
  assert.deepEqual(cfg.logEvents,['voice_join']);
  // A configuração visual antiga ainda filtra os 25 eventos conhecidos.
  assert.equal(logPanel(cfg,'a').components[1].components[0].options.length,25);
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
