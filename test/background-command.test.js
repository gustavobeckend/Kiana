'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {commands,handleProfiles}=require('../src/profiles');
test('background abre o Duality com ticket privado no módulo correto',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-bg-test-'));
  const oldPath=process.env.DUALITY_PATH,oldUrl=process.env.DUALITY_URL;
  try{
    fs.writeFileSync(path.join(dir,'server.js'),"exports.isReady=()=>true;exports.link=(i,c,m)=>'https://example.test/'+m+'/'+i.user.id+'/'+c;");
    process.env.DUALITY_PATH=dir;process.env.DUALITY_URL='https://example.test';
    const command=commands.find(c=>c.name==='background').toJSON();
    assert.equal(command.options.length,0);
    let reply;
    const i={guildId:'g',guild:{},user:{id:'u'},channelId:'c',commandName:'background',isChatInputCommand:()=>true,isButton:()=>false,isStringSelectMenu:()=>false,isModalSubmit:()=>false,inGuild:()=>true,reply:async r=>{reply=r}};
    const store={get:()=>({lang:'pt-br'}),global:()=>({})};
    assert.equal(await handleProfiles(i,store),true);
    assert.equal(reply.components[0].components[0].url,'https://example.test/background/u/c');
    assert.equal(reply.flags,64);
    delete process.env.DUALITY_PATH;assert.equal(await handleProfiles(i,store),true);assert.equal(reply.content,'Site indisponível.');
  }finally{
    if(oldPath===undefined)delete process.env.DUALITY_PATH;else process.env.DUALITY_PATH=oldPath;
    if(oldUrl===undefined)delete process.env.DUALITY_URL;else process.env.DUALITY_URL=oldUrl;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
