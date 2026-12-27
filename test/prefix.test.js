'use strict';
const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict');
const {ChannelType,MessageFlags,PermissionFlagsBits:P,PermissionsBitField,Collection,SlashCommandBuilder}=require('discord.js');
const {Prefix,parse,usage}=require('../src/prefix');
const {hasText}=require('../src/i18n');
const modules=['admin','profiles','economy-ui'].flatMap(f=>require('../src/'+f).commands).concat(['help','embed-manager','xp-roles','leaderboards'].map(f=>require('../src/'+f).command));
const commands=modules.concat(new SlashCommandBuilder().setName('bombas').setDescription('x'));
const find=name=>commands.find(c=>c.name===name).toJSON();
const A='100000000000000001',B='100000000000000002',CHANNEL='100000000000000003',ROLE='100000000000000004';
let guild,channel,sent,config,store,runs,prefix,allowed,mine,messages;
const user=id=>({id,bot:false});
function posted(payload,reference){
  const m={id:'m'+sent.length,author:{id:'kiana'},payload,reference:reference&&{messageId:reference},flags:new PermissionsBitField(0n),edits:[],deleted:false,
    edit:async p=>{m.edits.push(p);return m;},delete:async()=>{m.deleted=true;},fetchReference:async()=>{const x=messages.get(reference);if(!x)throw Error('Unknown Message');return x;}};
  m.flags={has:f=>!!(Number(payload.flags||0)&f)};sent.push(m);return m;
}
function write(content,author=A){
  const m={id:'c'+messages.size,content,author:user(author),guild,channel,channelId:CHANNEL,client:{user:{id:'kiana'}},member:guild.members.cache.get(author)};
  m.reply=async p=>posted(p,m.id);messages.set(m.id,m);return m;
}
async function say(content,author){const m=write(content,author),call=prefix.match(m);if(call)await prefix.execute(m,call);return m;}
function click(message,customId,by=A){
  const out=[];
  return {out,i:{customId,message,user:user(by),member:guild.members.cache.get(by),guild,guildId:'1',channelId:CHANNEL,client:{user:{id:'kiana'}},deferred:false,replied:false,inGuild:()=>true,isButton:()=>true,isMessageComponent:()=>true,isChatInputCommand:()=>false,isModalSubmit:()=>false,isStringSelectMenu:()=>false,isChannelSelectMenu:()=>false,
    memberPermissions:new PermissionsBitField(P.Administrator),reply:async p=>{out.push(p);},showModal:async m=>{out.push(m);}}};
}
beforeEach(()=>{
  sent=[];runs=[];messages=new Map();config={lang:'pt-br'};allowed=new PermissionsBitField(PermissionsBitField.All);mine=new PermissionsBitField(P.Administrator);
  const cache=new Collection([A,B].map(id=>[id,{id,user:user(id)}]));
  channel={id:CHANNEL,name:'geral',type:ChannelType.GuildText,isThread:()=>false,permissionsFor:who=>who==='kiana'?allowed:mine,sendTyping:async()=>{},send:async p=>posted(p)};
  guild={id:'1',members:{me:'kiana',cache,fetch:async id=>{const m=cache.get(id);if(!m)throw Error('Unknown Member');return m;}},channels:{cache:new Collection([[CHANNEL,channel]])},roles:{cache:new Collection([[ROLE,{id:ROLE,name:'VIP'}]])}};
  store={get:()=>config,global:()=>({})};
  prefix=new Prefix(commands,store,async i=>{runs.push(i);});
});

test('reconhece o comando em qualquer idioma, com ou sem acento, e ignora o resto',()=>{
  const name=text=>prefix.match({content:text})?.command.name;
  for(const [text,expected] of [['k.daily','daily'],['K.Daily','daily'],['K. daily','daily'],['k.missões','missoes'],['k.missions','missoes'],['k.perfil','profile'],['k.21 100','21'],['k.leaderboard-xp 2','leaderboard-xp']])assert.equal(name(text),expected,text);
  for(const text of ['k.nada','ok.daily','k daily','oi k.daily','k.','',undefined])assert.equal(name(text),undefined,String(text));
});
test('nenhum nome serve para dois comandos',()=>{
  const owner=new Map();
  for(const c of commands.map(c=>c.toJSON()))for(const n of new Set([c.name,...Object.values(c.name_localizations||{})])){assert.ok(!owner.has(n)||owner.get(n)===c.name,n);owner.set(n,c.name);}
});
test('lê os valores em ordem ou pelo nome',async()=>{
  const ok=async(name,raw,expected)=>{const v=await parse(find(name),raw,guild);assert.deepEqual(Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x?.id??x])),expected,name+' '+raw);};
  const no=async(name,raw)=>assert.rejects(parse(find(name),raw,guild),{name:'Error'},name+' '+raw);
  await ok('pay','<@'+B+'> 50',{usuario:B,valor:50});await ok('pay','1.500 <@!'+B+'>',{usuario:B,valor:1500});await ok('pay','user:'+B+' amount: 50',{usuario:B,valor:50});
  await ok('apostar','100 cara',{valor:100,lado:'heads'});await ok('apostar','100 Tails',{valor:100,lado:'tails'});
  await ok('roleta','100 vermelho',{valor:100,aposta:'red'});await ok('roleta','100 7',{valor:100,numero:7});await ok('roleta','19 19 a 36',{valor:19,aposta:'high'});await ok('roleta','100 ímpar',{valor:100,aposta:'odd'});
  await ok('moldura','Aliança eterna',{nome:'Aliança eterna'});await ok('moldura','',{});await ok('divorciar','sim',{confirmar:true});
  await ok('vender','nome:"VIP ouro" preço:500 descricao:Obs: vale muito cargo:<@&'+ROLE+'>',{nome:'VIP ouro',preco:500,descricao:'Obs: vale muito',cargo:ROLE});await ok('vender','',{});
  await ok('placar','xp global <#'+CHANNEL+'>',{tipo:'global-xp',canal:CHANNEL});await ok('reset-user','<@'+B+'> ambos',{usuario:B,tipo:'all'});await ok('profile','<@'+B+'>',{usuario:B});await ok('daily','por favor',{});
  for(const [name,raw] of [['pay',''],['pay','50'],['pay','<@'+B+'> 1.5'],['pay','<@'+B+'> -5'],['pay','<@'+B+'> 5 6'],['pay','<@&'+ROLE+'> 5'],['pay','<@999999999999999999> 5'],['pay','valor:5 valor:6'],['pay','<@'+B+'> 99999999999'],['apostar','100 lua'],['roleta','19 a 36'],['roleta','100 40'],['vender','Caixa 3 500'],['vender','nome:'],['divorciar','']])await no(name,raw);
});
test('entrega ao comando a mesma forma de uma interação de barra',async()=>{
  await say('k.pay <@'+B+'> 50');const [i]=runs;
  assert.equal(i.commandName,'pay');assert.equal(i.options.getUser('usuario',true).id,B);assert.equal(i.options.getInteger('valor'),50);assert.equal(i.options.getString('nada'),null);
  assert.ok(i.isChatInputCommand()&&i.inGuild()&&!i.isButton());assert.equal(i.locale,'pt-BR');
  await i.reply({content:'oi',flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral});
  assert.equal(sent[0].payload.flags,MessageFlags.IsComponentsV2);assert.deepEqual(sent[0].payload.allowedMentions,{parse:[],repliedUser:false});
  await i.editReply({content:'novo'});assert.equal(sent.length,1);assert.equal(sent[0].edits[0].content,'novo');
  runs=[];await say('k.perfil');const p=runs[0];await p.deferReply();assert.equal(sent.length,1);await p.editReply({content:'x',attachments:[]});assert.equal(sent.length,2);assert.ok(!('attachments' in sent[1].payload));
});
test('comando incompleto não roda e ensina a usar, no idioma do servidor',async()=>{
  await say('k.pay 50');assert.equal(runs.length,0);assert.equal(sent[0].payload.content,'Use assim: `k.pay <usuario> <valor>`');
  await say('k.roleta 100 40');assert.match(sent[1].payload.content,/^numero vai de 0 a 36\.\nUse assim: `k\.roleta/);
  config={lang:'en'};await say('k.bet 5');assert.equal(sent[2].payload.content,'Use it like this: `k.bet <amount> <side: Heads | Tails>`');
  assert.equal(usage(find('vender'),{}).startsWith('k.vender [nome:...] [preco:...]'),true);
});
test('sem permissão no canal, nada é gasto',async()=>{
  allowed=new PermissionsBitField(P.ViewChannel);await say('k.daily');assert.equal(sent.length,0);
  allowed=new PermissionsBitField([P.ViewChannel,P.SendMessages]);await say('k.daily');assert.equal(sent.length,1);assert.match(sent[0].payload.content,/preciso das permissões/);assert.equal(runs.length,0);
});
test('os botões de uma tela são só de quem pediu, mesmo depois de reiniciar',async()=>{
  await say('k.banco');await runs[0].reply({components:[]});const [bank]=sent;
  for(const restarted of [false,true]){
    if(restarted)prefix=new Prefix(commands,store,async()=>{});
    const other=click(bank,'eco:deposit',B);assert.equal(await prefix.press(other.i),true);assert.equal(other.out[0].flags,64);assert.match(other.out[0].content,/Só quem enviou/);
    assert.equal(await prefix.press(click(bank,'eco:deposit').i),false);
  }
  messages.clear();prefix=new Prefix(commands,store,async()=>{});assert.equal(await prefix.press(click(bank,'eco:deposit',B).i),true);
  // Mesa, troca, casamento e ranking são para mais gente; respostas de barra não citam mensagem.
  for(const id of ['eco:mesa:x:join','eco:troca:x:itens','marriage:yes:a:b:1','leaderboard:xp:2'])assert.equal(await prefix.press(click(bank,id,B).i),false,id);
  assert.equal(await prefix.press(click(posted({}),'eco:bank',B).i),false);
});
test('links pessoais abrem por um botão, só para quem pediu',async()=>{
  for(const text of ['k.xp','k.log','k.embed','k.background','k.perfil site','k.perfil disc']){
    sent=[];runs=[];await say(text);assert.equal(runs.length,0,text);
    const id=sent[0].payload.components[0].components[0].custom_id,other=click(sent[0],id,B);
    await prefix.press(other.i);assert.equal(runs.length,0);assert.equal(other.out[0].flags,64);
    const own=click(sent[0],id);assert.equal(await prefix.press(own.i),true);const [i]=runs;
    assert.ok(i.isChatInputCommand()&&!i.isButton()&&i.customId===undefined);await i.reply({content:'link'});assert.equal(own.out[0].content,'link');
  }
  assert.equal(runs[0].options.getString('config'),'disc');
  const gone=click(sent[0],'kp:outro');await prefix.press(gone.i);assert.match(gone.out[0].content,/venceu/);
  // Sem a permissão, o próprio comando recusa.
  mine=new PermissionsBitField(0n);runs=[];await say('k.log');assert.equal(runs.length,1);
});
test('os comandos de verdade respondem pela mensagem',async()=>{
  const {handleAdmin}=require('../src/admin'),{handleHelp}=require('../src/help'),{handleEmbed}=require('../src/embed-manager'),{handlePanel}=require('../src/panel'),{defaults}=require('../src/bombs'),{handleProfiles}=require('../src/profiles');
  config={...defaults(),lang:'pt-br'};
  prefix=new Prefix(commands,store,async i=>{if(!await handleEmbed(i,store)&&!await handleAdmin(i,store,{})&&!await handleHelp(i,store)&&!await handleProfiles(i,store))await handlePanel(i,store);});
  const last=()=>JSON.stringify(sent.at(-1).payload);
  await say('k.help');assert.match(last(),/Novidades/);assert.match(last(),/k\.daily/);
  await say('k.bombas');assert.match(last(),/Sistema de bombas/);
  await say('k.reset-user <@'+B+'> xp');assert.match(last(),/Confirmar reset/);
  await say('k.casar <@'+B+'>');assert.match(last(),/aceita o pedido/);assert.deepEqual(sent.at(-1).payload.allowedMentions,{parse:[],users:[B],repliedUser:false});
  await say('k.embed');const own=click(sent.at(-1),sent.at(-1).payload.components[0].components[0].custom_id);own.i.client.user.displayAvatarURL=()=>'https://x/a.png';await prefix.press(own.i);assert.equal(own.out[0].flags,64);
  await say('k.perfil disc');const form=click(sent.at(-1),sent.at(-1).payload.components[0].components[0].custom_id);await prefix.press(form.i);assert.equal(form.out[0].data.custom_id,'profile:config');
  mine=new PermissionsBitField(0n);await say('k.reset-server xp');assert.match(last(),/permissão Administrador/);await say('k.bombas');assert.match(last(),/Gerenciar Servidor/);
});
test('os textos do prefixo têm tradução',()=>{
  const code=require('node:fs').readFileSync(require.resolve('../src/prefix'),'utf8');
  for(const [,text] of code.matchAll(/(?:refuse\(|Error\(.*?[?:]|Error\()'([^']+)'/g))assert.ok(hasText(text),text);
});
