const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
// The manager keeps its data under the current folder, so the test runs in an empty one.
const here=process.cwd(),folder=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-records-'));process.chdir(folder);
const manager=require('../src/embed-manager'),ownership=require('../src/embed-ownership');
process.chdir(here);test.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
const file=path.join(folder,'data/embed-manager.json'),A='123456789012345678';
const put=db=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(db));};
const read=()=>JSON.parse(fs.readFileSync(file,'utf8')),stamp=()=>fs.statSync(file,{bigint:true}).mtimeNs;
const link=id=>({id,action:'switch',destination:'Alvo',label:'Ir'});
const message=(links=[],channel='c')=>({channel,hook:'h',owner:A,d:{title:'T',links}});
beforeEach(()=>fs.rmSync(file,{force:true}));

test('mensagem apagada no Discord sai do arquivo com os botões dela',()=>{
  put({g:{messages:{m:message([link('a')]),n:message([link('b')])},actions:{a:link('a'),b:link('b')},userModels:{}}});
  manager.forget('g',['m','desconhecida']);assert.deepEqual(Object.keys(read().g.messages),['n']);assert.deepEqual(Object.keys(read().g.actions),['b']);
});
test('os botões de modelos salvos continuam, com autor ou antigos',()=>{
  put({g:{messages:{m:message([link('a')])},actions:{a:link('a'),u:link('u'),l:link('l')},userModels:{[A]:{M:{links:[link('u')]}}},models:{L:{links:[link('l')]}}}});
  manager.forget('g',['m']);assert.deepEqual(Object.keys(read().g.actions).sort(),['l','u']);assert.ok(read().g.userModels[A].M);
});
test('canal apagado leva as publicações dele',()=>{
  put({g:{messages:{m:message(),o:message([],'c2')},actions:{},userModels:{}}});
  manager.forgetChannel('g','c2');assert.deepEqual(Object.keys(read().g.messages),['m']);
});
test('apagar uma mensagem comum não regrava o arquivo',()=>{
  manager.forget('g',['x']);assert.equal(fs.existsSync(file),false);
  put({g:{messages:{m:message()},actions:{},userModels:{}}});const before=stamp();
  manager.forget('g',['x']);manager.forget('outro',['x']);manager.forget(null,['m']);manager.forgetChannel('g','z');assert.equal(stamp(),before);
});
test('os eventos do Discord fazem a limpeza',()=>{
  put({g:{messages:{a:message(),b:message(),c:message(),d:message([],'c2'),e:message()},actions:{},userModels:{}}});
  const client=new EventEmitter();manager.watch(client);
  client.emit('messageDelete',{id:'a',guildId:'g'});client.emit('messageDeleteBulk',new Map([['b',{}],['c',{}]]),{guildId:'g'});client.emit('channelDelete',{id:'c2',guildId:'g'});client.emit('channelDelete',{id:'dm'});
  assert.deepEqual(Object.keys(read().g.messages),['e']);
});
const fails=code=>async()=>{throw Object.assign(Error('x'),{code});};
test('ao ligar, tira o que foi apagado com a Kiana desligada e mantém o que não deu para conferir',async()=>{
  put({g:{messages:{viva:message(),apagada:message(),semcanal:message([],'fora'),negada:message([],'fechado'),lenta:message([],'instavel')},actions:{},userModels:{}},saiu:{messages:{x:message()}}});
  const asked=[],channels={c:{messages:{fetch:async({message:id})=>{asked.push(id);if(id==='apagada')await fails(10008)();}}},fechado:{messages:{fetch:fails(50001)}},instavel:{messages:{fetch:fails('ETIMEDOUT')}}};
  const client={guilds:{cache:new Map([['g',{id:'g'}]])},channels:{fetch:async id=>channels[id]||fails(10003)()}};
  await manager.checkAll(client,0);
  assert.deepEqual(Object.keys(read().g.messages),['viva','negada','lenta']);assert.ok(read().saiu.messages.x);assert.deepEqual(asked,['viva','apagada']);
});
test('um servidor guarda até 500 publicações; atualizar uma existente continua possível',()=>{
  const g={messages:Object.fromEntries(Array.from({length:500},(_,n)=>['m'+n,message()]))};
  assert.throws(()=>ownership.checkRoom(g),/500 publicações/);delete g.messages.m0;ownership.checkRoom(g);ownership.checkRoom(undefined);
});
