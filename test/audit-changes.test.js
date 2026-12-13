'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {AuditLogEvent,ChannelType,PermissionFlagsBits}=require('discord.js');
const {auditChangeFields,categoryTitle}=require('../src/audit-changes');
test('nome anterior e novo de categoria e demais alterações',()=>{
  const guild={channels:{cache:new Map([['cat',{type:ChannelType.GuildCategory,name:'Novo nome'}]])}};
  const entry={action:AuditLogEvent.ChannelUpdate,targetId:'cat',changes:[{key:'name',old:'Antigo nome',new:'Novo nome'},{key:'nsfw',old:false,new:true}]};
  const fields=auditChangeFields(entry,guild,{});
  assert.equal(categoryTitle(entry,'Canal alterado',guild),'Categoria alterada');
  assert.equal(fields[0].name,'Nome');
  assert.match(fields[0].value,/Antes:\*\* Antigo nome/);
  assert.match(fields[0].value,/Depois:\*\* Novo nome/);
  assert.match(fields[1].value,/Não/);assert.match(fields[1].value,/Sim/);
});
test('permissões legíveis, cores, deltas de cargos e ausência de dados',()=>{
  const fields=auditChangeFields({changes:[
    {key:'permissions',old:String(PermissionFlagsBits.ViewChannel),new:String(PermissionFlagsBits.ViewChannel|PermissionFlagsBits.SendMessages)},
    {key:'color',old:0,new:0xff00ff},
    {key:'$add',new:[{id:'123',name:'Veterano'}]},
    {key:'$remove',new:[{id:'123',name:'Veterano'}]},
    {key:'topic',old:null,new:''},
    {key:'unknown',new:false},
    {key:'description',old:'x'.repeat(2000),new:'y'.repeat(2000)}
  ]},{},{});
  assert.match(fields[0].value,/Ver canal/);assert.match(fields[0].value,/Enviar mensagens/);
  assert.match(fields[1].value,/#FF00FF/);assert.match(fields[2].value,/Não possuía/);assert.match(fields[2].value,/Veterano/);
  assert.match(fields[3].value,/Removido/);assert.match(fields[4].value,/Nenhum/);assert.match(fields[4].value,/Vazio/);
  assert.match(fields[5].value,/Valor não informado pelo Discord/);
  assert.ok(fields[6].value.length<=1024);assert.match(fields[6].value,/Depois:/);
});
