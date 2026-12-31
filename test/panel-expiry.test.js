const {test}=require('node:test'),assert=require('node:assert/strict');
const {PanelExpiry}=require('../src/panel-expiry');
const MIN=60000,T0=1800000000000;
const page=(id='painel:1')=>[{type:1,components:[{type:2,style:2,label:'Próxima',custom_id:id},{type:2,style:5,label:'Site',url:'https://x.test'}]}];
const off=c=>c[0].components.map(b=>!!b.disabled);
function setup(t){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:T0});
  const expiry=new PanelExpiry(id=>id.startsWith('painel:'),()=>'Venceu.'),edits=[];
  const flush=async()=>{for(let n=0;n<4;n++)await Promise.resolve();};
  const make=(id,extra={})=>({id,createdTimestamp:Date.now(),deferred:false,replied:false,isMessageComponent:()=>false,isModalSubmit:()=>false,log:[],
    async reply(p){this.log.push(['reply',p]);},async deferReply(){this.log.push(['deferReply']);},async editReply(p){this.log.push(['editReply',p]);edits.push([id,p]);},
    async update(p){this.log.push(['update',p]);},async deferUpdate(){this.log.push(['deferUpdate']);},async followUp(p){this.log.push(['followUp',p]);},...extra});
  // command: id do comando que criou a mensagem.
  const click=(command,{customId='painel:2',id='k'+Math.random(),message={}}={})=>make(id,{customId,isMessageComponent:()=>true,
    message:{id:'m',interactionMetadata:command?{id:command}:null,createdTimestamp:T0,editedTimestamp:null,components:page(customId),...message}});
  const run=async(i,handler)=>{if(await expiry.open(i))return true;await handler(i);expiry.settle(i);return false;};
  return {expiry,edits,make,click,run,wait:async ms=>{t.mock.timers.tick(ms);await flush();}};
}
test('os botões da resposta de um comando desligam depois de 5 minutos, e o link continua',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),i=>i.reply({components:page()}));
  await s.wait(5*MIN-1);assert.equal(s.edits.length,0);
  await s.wait(1);assert.equal(s.edits[0][0],'cmd');assert.deepEqual(off(s.edits[0][1].components),[true,false]);
});
test('vale também para resposta adiada',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),async i=>{await i.deferReply();await i.editReply({components:page()});});
  s.edits.length=0;await s.wait(5*MIN);assert.equal(s.edits.length,1);
});
test('usar o painel conta 5 minutos de novo, sem desligar duas vezes',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),i=>i.reply({components:page()}));await s.wait(4*MIN);
  assert.equal(await s.run(s.click('cmd',{id:'c1'}),i=>i.update({components:page('painel:3')})),false);
  await s.wait(4*MIN);assert.equal(s.edits.length,0);await s.wait(MIN);
  assert.deepEqual(s.edits.map(e=>e[0]),['c1']);assert.equal(s.edits[0][1].components[0].components[0].custom_id,'painel:3');
});
test('um clique respondido à parte renova o prazo e desliga o painel, não a resposta',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),i=>i.reply({components:page()}));await s.wait(4*MIN);
  await s.run(s.click('cmd',{id:'c1'}),i=>i.reply({content:'só para você'}));
  await s.wait(4*MIN);assert.equal(s.edits.length,0);await s.wait(MIN);assert.deepEqual(s.edits.map(e=>e[0]),['cmd']);
});
test('clique em painel vencido avisa e não executa nada, mesmo depois de reiniciar o bot',async t=>{
  const s=setup(t);await s.wait(6*MIN);const i=s.click('cmd');let ran=false;
  assert.equal(await s.run(i,async()=>{ran=true;}),true);assert.equal(ran,false);
  assert.deepEqual(off(i.log.find(l=>l[0]==='update')[1].components),[true,false]);assert.equal(i.log.find(l=>l[0]==='followUp')[1].content,'Venceu.');
});
test('depois de reiniciar, conta da última edição da mensagem',async t=>{
  const s=setup(t);await s.wait(6*MIN);
  assert.equal(await s.run(s.click('cmd',{message:{editedTimestamp:T0+3*MIN}}),i=>i.deferUpdate()),false);
});
test('resposta a comando por mensagem também vence',async t=>{
  const s=setup(t);await s.wait(6*MIN);
  assert.equal(await s.run(s.click(null,{message:{reference:{messageId:'x'}}}),i=>i.deferUpdate()),true);
});
test('placar fixo e painel publicado no canal nunca vencem',async t=>{
  const s=setup(t);await s.wait(90*24*60*MIN);
  assert.equal(await s.run(s.click(null),i=>i.deferUpdate()),false);
  assert.equal(await s.run(s.click('cmd',{customId:'cargo:1'}),i=>i.deferUpdate()),false);
});
test('resposta sem botões do bot não cria espera',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),i=>i.reply({content:'oi',components:[{type:1,components:[{type:2,style:5,url:'https://x.test',label:'Site'}]}]}));
  await s.wait(10*MIN);assert.equal(s.edits.length,0);
});
test('falha ao desligar os botões não derruba o bot',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),async i=>{await i.reply({components:page()});});
  const j=s.make('b');j.editReply=async()=>{throw Error('Unknown Message');};await s.run(j,i=>i.reply({components:page()}));
  await s.wait(5*MIN);assert.equal(s.edits.length,1);
});
test('comando por mensagem (k.) desliga os botões editando a resposta',async t=>{
  const s=setup(t),edits=[],i=s.make('msg',{fromMessage:true,sent:null,async reply(p){this.sent={id:'m'};},async editReply(p){edits.push(p);}});
  await s.run(i,x=>x.reply({components:page()}));await s.wait(4*MIN);
  await s.run(s.click(null,{id:'c1',message:{reference:{messageId:'msg'}}}),x=>x.reply({content:'à parte'}));
  await s.wait(4*MIN);assert.equal(edits.length,0);await s.wait(MIN);assert.deepEqual(off(edits[0].components),[true,false]);
});
test('uma edição que chega depois, como o fim de um prazo próprio, não é desfeita',async t=>{
  const s=setup(t),i=s.make('cmd');await s.run(i,x=>x.reply({components:page()}));
  await s.wait(MIN);await i.editReply({components:[]});s.edits.length=0;await s.wait(20*MIN);assert.equal(s.edits.length,0);
});
test('depois de desligar, não volta a editar',async t=>{
  const s=setup(t);await s.run(s.make('cmd'),x=>x.reply({components:page()}));await s.wait(5*MIN);await s.wait(30*MIN);assert.equal(s.edits.length,1);
});
