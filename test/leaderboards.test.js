'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Collection,ChannelType}=require('discord.js');
const {Leaderboards,command,NAMES,updatePositions,moveOf}=require('../src/leaderboards');
const {svgCard}=require('../src/leaderboard-card');
const DAY=86400000;
function setup({people=23,xpEnabled=true,can=true}={}){
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'kiana-')),'leaderboards.json');
  const rows=Object.fromEntries(Array.from({length:people},(_,i)=>['u'+String(i).padStart(2,'0'),{messages:100-i,voiceMs:60000*(50-i)}]));
  const stats=Object.fromEntries(Object.keys(rows).map((id,i)=>[id,{bombs:1,points:100-i}]));
  let config={xpEnabled,stats,lang:'pt-br'};
  const store={get:()=>config,set:(_id,c)=>{config=c;return c;},global:()=>({stats})},activity={tick(){},globalData:()=>rows,guildData:()=>rows};
  const log=[],messages=new Map();let next=1;
  const channel=id=>({id,type:ChannelType.GuildText,permissionsFor:()=>({has:()=>can}),send:async m=>{const mid='m'+next++;messages.set(mid,m);log.push('send '+id);return {id:mid};},
    messages:{fetch:async({message})=>{if(!messages.has(message))throw Object.assign(Error('x'),{code:10008});log.push('fetch');},edit:async(id,m)=>{if(!messages.has(id))throw Object.assign(Error('x'),{code:10008});messages.set(id,m);log.push('edit '+id);},delete:async id=>{messages.delete(id);log.push('delete '+id);}}});
  const guild={id:'g',channels:{cache:new Collection([['1',channel('1')],['2',channel('2')]])},members:{me:{},cache:new Collection(),fetch:async()=>{throw Error('x');}},client:{users:{fetch:async()=>{throw Error('x');}}}};
  const boards=new Leaderboards({guilds:{cache:new Collection([['g',guild]])}},store,activity,file);
  const run=async(i)=>{const calls=[];const done=await boards.handle({guildId:'g',guild,inGuild:()=>true,isChatInputCommand:()=>false,isButton:()=>false,memberPermissions:{has:()=>true},
    reply:async m=>calls.push(['reply',m.content]),deferReply:async o=>calls.push(['defer',!!o?.flags]),deferUpdate:async()=>calls.push(['update']),editReply:async m=>calls.push(['edit',m]),...i});return {done,calls};};
  const slash=(commandName,options={},extra={})=>run({isChatInputCommand:()=>true,commandName,options:{getInteger:()=>options.pagina??null,getString:()=>options.tipo,getChannel:()=>options.canal?{id:options.canal}:null},...extra});
  const click=(customId,messageId='x')=>run({isButton:()=>true,customId,message:{id:messageId}});
  return {boards,guild,rows,log,messages,slash,click,file,store,activity,config:()=>config};
}
const ids=m=>m.components[0]?.components.map(b=>[b.custom_id,b.disabled]);

test('setas: somam na mesma direção, viram quando a pessoa volta e somem em 7 dias',()=>{
  const list=s=>[...s].map(id=>({id}));let p=updatePositions(undefined,list('abc'),0);
  assert.equal(moveOf(p.a,0),0);assert.equal(updatePositions(p,list('abc'),1),p);
  p=updatePositions(p,list('acb'),1);p=updatePositions(p,list('cab'),2);assert.deepEqual(['a','b','c'].map(id=>moveOf(p[id],2)),[-1,-1,2]);
  p=updatePositions(p,list('acbd'),3);assert.deepEqual(['a','c','d','z'].map(id=>moveOf(p[id],3)),[1,-1,0,0]);
  assert.equal(moveOf(p.c,4+7*DAY),0);
  assert.equal(Object.keys(updatePositions({},Array.from({length:900},(_,i)=>({id:'x'+i})),0)).length,500);
  for(const mode of ['xp','call','messages','bomb']){
    const person=(id,place,move)=>({id,place,move,name:id,xp:10,messages:1,voiceMs:60000,bombs:1,points:1}),data={mode,current:1,pages:1,podium:[person('a',1,2),person('b',2,-1)],rows:[]};
    assert.match(svgCard(data),/Z" fill="#b8e89b"\/>/,mode);assert.match(svgCard(data),/Z" fill="#ffb199"\/>/,mode);
    assert.doesNotMatch(svgCard({...data,podium:[person('a',1,0)],rows:[]}),/Z" fill="#(b8e89b|ffb199)"/,mode);
  }
});
test('todos os leaderboards têm botões de página',async()=>{
  const s=setup();
  for(const name of NAMES){
    const {calls}=await s.slash('leaderboard-'+name);
    assert.deepEqual(calls[0],['defer',false]);assert.equal(calls[1][1].files.length,1,name);
    assert.deepEqual(ids(calls[1][1]),[['leaderboard:'+name+':0',true],['leaderboard:'+name+':2',false]]);
    const last=await s.click('leaderboard:'+name+':3');
    assert.deepEqual(last.calls[0],['update']);assert.deepEqual(ids(last.calls[1][1]),[['leaderboard:'+name+':2',false],['leaderboard:'+name+':4',true]]);
  }
  assert.deepEqual((await setup({people:3}).slash('leaderboard-xp')).calls[1][1].components,[]);
  assert.equal((await s.click('leaderboard:outro:1')).done,false);assert.equal((await s.click('profile:frame:1')).done,false);assert.equal((await s.slash('profile')).done,false);
});
test('XP desativado: só os rankings de bomba e os globais funcionam',async()=>{
  const s=setup({xpEnabled:false});
  for(const name of ['xp','call','messages']){assert.match((await s.slash('leaderboard-'+name)).calls[0][1],/desativado/);assert.match((await s.click('leaderboard:'+name+':2')).calls[0][1],/desativado/);}
  assert.equal((await s.slash('leaderboard-bomb')).calls[1][0],'edit');
  assert.match((await s.slash('placar',{tipo:'call',canal:'1'})).calls[1][1].content,/desativado/);assert.equal(s.config().boards?.call,undefined);
});
test('placar fixo: publica, atualiza só quando muda, repõe, troca de canal e desliga',async()=>{
  const s=setup();const reply=await s.slash('placar',{tipo:'xp',canal:'1'});
  assert.match(reply.calls[1][1].content,/publicado em <#1>/);assert.deepEqual(s.config().boards,{xp:{channelId:'1',messageId:'m1'}});
  assert.deepEqual((await s.click('leaderboard:xp:2','m1')).calls[0],['defer',true]);
  await s.boards.refresh();assert.deepEqual(s.log,['send 1','fetch']);
  s.rows.u05.messages=900;await s.boards.refresh();assert.equal(s.log.at(-1),'edit m1');
  s.messages.delete('m1');await s.boards.refresh();assert.equal(s.config().boards.xp.messageId,'m2');
  await s.slash('placar',{tipo:'xp',canal:'2'});assert.deepEqual(s.config().boards,{xp:{channelId:'2',messageId:'m3'}});assert.equal(s.log.at(-1),'delete m2');
  await s.slash('placar',{tipo:'xp'});assert.deepEqual(s.config().boards,{});assert.equal(s.messages.size,0);
  const saved=JSON.parse(fs.readFileSync(s.file,'utf8'));assert.deepEqual(saved['g:xp'].u05.slice(0,2),[1,6]);
  const again=new Leaderboards({guilds:{cache:new Collection()}},s.store,s.activity,s.file);assert.equal(moveOf(again.track('g','xp').u05,Date.now()),5);
});
test('placar fixo: exige Gerenciar Servidor e um canal que a Kiana possa usar',async()=>{
  const s=setup({can:false});
  assert.match((await s.slash('placar',{tipo:'xp',canal:'1'},{memberPermissions:{has:()=>false}})).calls[0][1],/Gerenciar Servidor/);
  assert.match((await s.slash('placar',{tipo:'xp',canal:'1'})).calls[1][1].content,/anexar arquivos/);assert.equal(s.config().boards,undefined);
  assert.deepEqual(command.toJSON().options[0].choices.map(c=>c.value).sort(),[...NAMES].sort());
});
