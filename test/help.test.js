'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {helpComponents,commandSyntax,categories,HELP_IDLE_MS,handleHelp}=require('../src/help');
test('ajuda usa Components V2, categorias e nomes localizados',()=>{
  const [c]=helpComponents({lang:'pt-br'},'123','abc',1,'pt-BR',1000000);
  assert.equal(c.type,17);
  assert.equal(c.components[0].content,'# Bombas');
  assert.ok(c.components.some(x=>x.content?.includes('/bombas')));
  const menu=c.components.at(-2).components[0];
  assert.equal(menu.options.length,9);
  assert.equal(menu.options[1].default,true);
  assert.equal(c.components.at(-1).components[0].disabled,false);
  const [disabled]=helpComponents({lang:'en'},'123','abc',2,'en-US',1000000,true);
  assert.equal(disabled.components[0].content,'# Activity and XP');
  assert.ok(disabled.components.some(x=>x.content?.includes('/profile')));
  assert.ok(disabled.components.filter(x=>x.type===1).flatMap(x=>x.components).every(x=>x.disabled));
  assert.equal(commandSyntax(categories[2].items[0],'pt-BR').syntax,'/perfil [usuario]');
  assert.equal(HELP_IDLE_MS,300000);
});
test('help rejeita interação sem sessão sem enviar aviso',async()=>{
  let ack=0;
  const i={isChatInputCommand:()=>false,isButton:()=>true,isStringSelectMenu:()=>false,customId:'kh:123:old:1:0',user:{id:'123'},deferUpdate:async()=>{ack++;}};
  assert.equal(await handleHelp(i,{}),true);
  assert.equal(ack,1);
});

test('ajuda lista todos os comandos, permissões e informações atuais',()=>{
  const names=categories.flatMap(c=>c.items.map(i=>commandSyntax(i,'pt-BR').name));
  assert.deepEqual([...new Set(names)].sort(),['bombas','leaderboard-bomb','perfil','leaderboard-xp','leaderboard-call','leaderboard-messages','leaderboard-global-xp','leaderboard-global-bomb','background','moldura','layout','rep','casar','divorciar','xp','placar','lang','reset-user','reset-server','log','help','site','embed','loja','banco','daily','missoes','emprego','pay','trocar','demitir','apostar','21','slots','roleta','loteria','roubar','inventario','vender'].sort());
  const page=n=>helpComponents({lang:'pt-br'},'123','abc',n,'pt-BR',1000000)[0].components.map(x=>x.content||'').join('\n');
  assert.match(page(3),/\/background/);assert.match(page(3),/Duality/);
  assert.match(page(4),/Gerenciar Servidor e Gerenciar Cargos/);
  assert.match(page(5),/Configura os logs pelo Duality/);assert.match(page(5),/Administrador/);
  assert.doesNotMatch(page(2),/Os rankings de XP, call e mensagens exigem|3 XP por mensagem/);
  assert.match(page(6),/\/embed/);assert.match(page(6),/Administrador/);
  assert.match(page(7),/\/loja[^]*\/pay <usuario> <valor>[^]*Cargo de mercador/);assert.doesNotMatch(page(8),/Os status de jogos|2 horas/);
});

test('ajuda marca o membro como obrigatório em rep e casar',()=>{
  const syntax=name=>commandSyntax(categories.flatMap(c=>c.items).find(i=>i[0]===name),'pt-BR');
  assert.deepEqual(syntax('rep'),{name:'rep',syntax:'/rep <usuario>',example:'/rep usuario:@user'});
  assert.equal(syntax('casar').syntax,'/casar <usuario>');
  for(const lang of ['en','es'])for(let n=0;n<categories.length;n++)assert.doesNotMatch(helpComponents({lang},'1','a',n,'en-US',1)[0].components.map(x=>x.content||'').join(''),/uma vez a cada|onde ficam/);
});

test('ajuda abre nas novidades, com comandos e textos no idioma do servidor',()=>{
  const text=(lang,locale)=>helpComponents({lang},'1','a',0,locale,1)[0].components.map(x=>x.content||'').join('\n');
  const pt=text('pt-br','pt-BR');
  assert.match(pt,/^# Novidades/);
  for(const name of ['missoes','trocar','demitir','loja','banco','emprego'])assert.ok(pt.includes('`/'+name+'`'),name);
  assert.match(text('en','en-US'),/# What's new[^]*`\/missions`/);
  for(const lang of ['en','es'])for(const [title,description] of categories[0].news){
    if(title!=='Editar perfil'||lang==='en')assert.ok(!text(lang,'en-US').includes('## '+title+'\n'),lang+': '+title);
    assert.ok(!text(lang,'en-US').includes(description),lang+': '+description);
  }
});
