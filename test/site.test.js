'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {command,handleSite}=require('../src/site');
const {handleProfiles}=require('../src/profiles');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-site-test-')),old={DUALITY_PATH:process.env.DUALITY_PATH,DUALITY_URL:process.env.DUALITY_URL};
const store={get:()=>({lang:'pt-br'}),global:()=>({})};
before(()=>{
  fs.writeFileSync(path.join(dir,'server.js'),'let ready=true;exports.isReady=()=>ready;exports.set=v=>{ready=v};');
  process.env.DUALITY_PATH=dir;process.env.DUALITY_URL='https://example.test';
});
after(()=>{
  for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;
  fs.rmSync(dir,{recursive:true,force:true});
});
async function offline(fn){const web=require(path.join(dir,'server.js'));web.set(false);try{await fn();}finally{web.set(true);}}
const interaction=(commandName,extra={})=>({commandName,guildId:'g',channelId:'c',user:{id:'1'},isChatInputCommand:()=>true,isButton:()=>false,isStringSelectMenu:()=>false,isModalSubmit:()=>false,inGuild:()=>true,...extra});
async function profile(target){
  const member=id=>({id,displayName:'Membro',user:{username:'membro'},guild:{id:'g'},roles:{cache:new Map()},permissions:{has:()=>false},displayAvatarURL:()=>'data:,'});
  let reply;
  await handleProfiles(interaction('profile',{
    guild:{id:'g',members:{cache:new Map([['1',member('1')],['2',member('2')]])}},
    options:{getString:()=>null,getUser:()=>target?{id:target}:null},
    deferReply:async()=>{},editReply:async r=>{reply=r;}
  }),store);
  return reply;
}
test('/site envia só um botão para a página inicial, visível para todos',async()=>{
  assert.equal(command.toJSON().name,'site');
  let reply;const i=interaction('site',{reply:async r=>{reply=r;}});
  assert.equal(await handleSite(i,store),true);
  assert.deepEqual(reply,{components:[{type:1,components:[{type:2,style:5,label:'Abrir site',url:'https://example.test/'}]}]});
  await offline(async()=>{await handleSite(i,store);assert.equal(reply.content,'Site indisponível.');assert.equal(reply.flags,64);});
  assert.equal(await handleSite(interaction('perfil'),store),false);
});
test('/perfil traz Editar perfil no próprio perfil, com link que não expira',async()=>{
  const [button]=(await profile()).components[0].components;
  assert.equal(button.label,'Editar perfil');assert.equal(button.style,5);
  assert.equal(button.url,'https://example.test/api/login?module=profile');
});
test('/perfil fica sem o botão no perfil de outra pessoa ou com o site fora do ar',async()=>{
  assert.deepEqual((await profile('2')).components,[]);
  await offline(async()=>assert.deepEqual((await profile()).components,[]));
});
