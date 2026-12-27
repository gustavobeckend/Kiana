const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const A='123456789012345678';
// The manager keeps its data under the current folder, so the test runs in an empty one.
const here=process.cwd(),folder=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-embed-'));process.chdir(folder);
const {handleEmbed,payload}=require('../src/embed-manager'),V2=require('../src/embed-v2');
process.chdir(here);test.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
const file=path.join(folder,'data/embed-manager.json');
async function press(record,model,action='switch'){
  const link={id:'b',action,destination:'Alvo',label:'Ir'};
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify({g:{messages:{m:{channel:'c',hook:'h',owner:A,d:{...record,links:[link]}}},actions:{b:{...link,owner:A}},userModels:{[A]:{Alvo:model}}}}));
  const sent={},hook={id:'h',owner:{id:'bot'},editMessage:async(id,p)=>{sent.edit=p;}};
  await handleEmbed({isButton:()=>true,customId:'kea:b',guildId:'g',client:{user:{id:'bot'}},message:{id:'m',webhookId:'h',flags:{has:()=>false}},channel:{fetchWebhooks:async()=>new Map([['h',hook]])},
    async reply(p){sent.reply=p;},async deferUpdate(){this.deferred=true;},async followUp(p){sent.reply=p;}});
  sent.saved=JSON.parse(fs.readFileSync(file,'utf8')).g.messages.m.d;return sent;
}
const one={title:'Um',hex:'112233',authorName:'Ana',fields:[{name:'n',value:'v'}]},two={version:2,title:'Dois',hex:'112233',sections:[{text:'s'}],links:[{label:'Cargo',action:'role',id:'r',style:2,section:0}]};

test('V1 continua igual e V2 vira componentes',()=>{
  assert.equal(payload(one).embeds[0].title,'Um');assert.equal(payload(one).flags,undefined);
  const p=payload(two);assert.equal(p.flags,V2.FLAG);assert.equal(p.embeds,undefined);assert.equal(p.content,undefined);assert.equal(p.components[0].type,17);
});
test('botão que leva de V1 para V2 limpa o embed antigo; de V2 para V1 mostra o modelo em V2',async()=>{
  const up=await press(one,two);assert.equal(up.edit.flags,V2.FLAG);assert.equal(up.edit.content,null);assert.deepEqual(up.edit.embeds,[]);assert.equal(up.saved.version,2);
  const down=await press(two,one);assert.equal(down.edit.flags,V2.FLAG);assert.equal(down.edit.embeds,undefined);assert.equal(down.saved.version,2);assert.equal(down.saved.footer,'Ana');
  const same=await press(one,one);assert.equal(same.edit.embeds.length,1);assert.equal(same.edit.flags,undefined);
});
test('embed privado em V2 vai só para quem clicou, sem botões',async()=>{
  const {reply}=await press(one,two,'private');assert.equal(reply.flags,64|V2.FLAG);assert.ok(!JSON.stringify(reply.components).includes('custom_id'));
  assert.equal((await press(two,one,'private')).reply.flags,64);
});
test('modelo com marcações aparece preenchido e continua guardado com elas',async t=>{
  const site=path.join(folder,'site');fs.mkdirSync(site,{recursive:true});
  fs.writeFileSync(path.join(site,'server.js'),"exports.fillMarks=async d=>({...d,title:d.title.replace('{servidor}','Casa')});");
  process.env.DUALITY_PATH=site;process.env.DUALITY_URL='https://site.test';t.after(()=>{delete process.env.DUALITY_PATH;delete process.env.DUALITY_URL;});
  const model={title:'{servidor}',hex:'112233'},{edit,saved}=await press(one,model);
  assert.equal(edit.embeds[0].title,'Casa');assert.equal(saved.title,'{servidor}');
  assert.equal((await press(one,model,'private')).reply.embeds[0].title,'Casa');
});
