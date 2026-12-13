'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {MessageFlags}=require('discord.js');
const {layoutLog}=require('../src/log-layout');
test('layout V2 preserva comparação, foto e ID sem timestamp de rodapé',()=>{
  const pages=layoutLog({embeds:[{title:'Categoria alterada',author:{name:'@user',icon_url:'https://cdn.discordapp.com/a.png'},footer:{text:'ID: 123'},fields:[{name:'Nome',value:'**Antes:** Geral\n**Depois:** Comunidade'}]}]}, {}, 'channels',1000);
  assert.equal(pages.length,1);const p=pages[0],c=p.components[0];
  assert.equal(p.flags,MessageFlags.IsComponentsV2);assert.equal(p.embeds,undefined);assert.equal(c.type,17);
  assert.equal(c.components[0].type,9);
  assert.ok(c.components.some(x=>x.content?.includes('-# Antes\nGeral\n-# Depois\nComunidade')));
  assert.ok(c.components.at(-1).content.includes('ID: 123\n-# <t:1:f>'));
});
test('galeria preserva os dois avatares e anexos aparecem somente na página correspondente',()=>{
  const avatar=layoutLog({embeds:[{title:'Avatar alterado',image:{url:'https://cdn.discordapp.com/old.png'}},{image:{url:'https://cdn.discordapp.com/new.png'}}]}, {}, 'avatar')[0];
  assert.equal(avatar.components[0].components.find(c=>c.type===12).items.length,2);
  const file={attachment:Buffer.from('x'),name:'mensagem.png'};
  const pages=layoutLog({embeds:[{title:'Mensagem apagada',description:'x'.repeat(5000),image:{url:'attachment://mensagem.png'}}],files:[file]}, {}, 'message_delete');
  assert.ok(pages.length>1);assert.equal(pages.filter(p=>p.files).length,1);
});
test('grandes logs são divididos sem perder campos',()=>{
  const pages=layoutLog({embeds:[{title:'Servidor alterado',fields:Array.from({length:25},(_,i)=>({name:'Campo '+i,value:'**Antes:** '+('a'.repeat(460))+'\n**Depois:** '+('b'.repeat(460))}))}]}, {}, 'server');
  assert.ok(pages.length>1);
  assert.equal(pages.flatMap(p=>p.components[0].components).filter(c=>c.content?.startsWith('**Campo ')).length,25);
  for(const p of pages){
    const children=p.components[0].components;
    assert.ok(children.reduce((n,c)=>n+(c.content?.length||0),0)<4000);assert.ok(children.length<40);
  }
});

test('comparação de um único lado não exibe rótulo vazio',()=>{
  const pages=layoutLog({embeds:[{title:'Categoria criada',fields:[{name:'Nome',value:'**Depois:** Nova categoria'},{name:'Descrição',value:'**Antes:** Texto antigo'}]}]}, {}, 'channels');
  const content=pages[0].components[0].components.map(c=>c.content||'').join('\n');
  assert.ok(content.includes('**Nome**\n-# Depois\nNova categoria'));
  assert.ok(content.includes('**Descrição**\n-# Antes\nTexto antigo'));
  assert.doesNotMatch(content,/Valor não informado/);
});
