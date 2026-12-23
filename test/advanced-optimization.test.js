'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {DiskCache}=require('../src/disk-cache');
const {AvatarCache}=require('../src/avatar-cache');
const {RenderQueue}=require('../src/render-queue');
const {ProfilePrewarmer}=require('../src/profile-prewarm');
const {streamWebp,webpTimeline}=require('../src/profile-webp');
const {syncScope}=require('../src/commands');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const temp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'kiana-advanced-'));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
test('cache de disco sobrevive à reinicialização, remove entradas LRU/expiradas e não publica conteúdo parcial',async()=>{
  const dir=temp();let now=Date.now(),calls=0;
  try{
    const options={maxBytes:10,maxEntries:2,ttl:1000,minFree:0,clock:()=>now};
    let cache=new DiskCache(dir,options);
    const a=hash('a'),b=hash('b'),c=hash('c');
    const produce=file=>{calls++;return fs.promises.writeFile(file,'1234');};
    const results=await Promise.all([cache.produce(a,4,produce),cache.produce(a,4,produce)]);
    assert.equal(results[0],results[1]);assert.equal(calls,1);
    cache=new DiskCache(dir,options);
    assert.equal((await cache.get(a)).toString(),'1234');assert.equal(fs.statSync(results[0]).mode&0o777,0o600);
    now+=10;await cache.put(b,Buffer.from('5678'));now+=10;await cache.get(a);
    now+=10;await cache.put(c,Buffer.from('abcde'));
    assert.equal(await cache.get(b),null);assert.equal((await cache.get(a)).toString(),'1234');
    assert.equal(await cache.produce(hash('bad'),4,file=>fs.promises.writeFile(file,'x')),null);
    assert.equal(fs.readdirSync(dir).some(f=>f.endsWith('.partial')),false);
    now+=2000;assert.equal(await cache.get(a),null);await cache.prune();assert.equal(fs.readdirSync(dir).length,0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('cache persistente de perfil evita rasterização em novo processo e invalida XP alterado',()=>{
  const dir=temp(),root=path.resolve(__dirname,'..');
  const script=`
  const crypto=require('node:crypto');
  const {renderProfile}=require('./src/profile-card');
  const {renderQueue}=require('./src/render-queue');
  const member={id:'999',displayName:'Teste',user:{username:'teste'},guild:{id:'g',ownerId:'o'},moderatable:true,roles:{cache:new Map()},displayAvatarURL:()=> 'https://cdn.discordapp.com/avatars/999/a.png'};
  global.fetch=async()=>new Response(Buffer.from('${png.toString('base64')}','base64'),{headers:{'content-type':'image/png'}});
  if(process.env.BLOCK_RENDER==='1')renderQueue.render=()=>{throw Error('não deveria rasterizar');};
  renderProfile(member,{immuneRoles:[]},{'999':{messages:Number(process.env.TEST_MESSAGES)}},{staticOnly:true}).then(b=>console.log(crypto.createHash('sha256').update(b).digest('hex'))).catch(e=>{console.error(e);process.exitCode=1;});
  `;
  function run(messages,block){return spawnSync(process.execPath,['-e',script],{cwd:root,encoding:'utf8',env:{...process.env,KIANA_CACHE_DIR:dir,PROFILE_CARD_CACHE_MB:'16',TEST_MESSAGES:String(messages),BLOCK_RENDER:block?'1':'0'}});}
  try{
    const first=run(1,false),second=run(1,true),changed=run(20,false);
    assert.equal(first.status,0,first.stderr);assert.equal(second.status,0,second.stderr);assert.equal(changed.status,0,changed.stderr);
    assert.equal(first.stdout.trim(),second.stdout.trim());assert.notEqual(first.stdout.trim(),changed.stdout.trim());
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('avatares são deduplicados e revalidados com ETag sem baixar dados de novo',async()=>{
  const url='https://cdn.discordapp.com/avatars/1/a.png';let now=0,calls=0;
  const cache=new AvatarCache({clock:()=>now,ttl:100,fetcher:async(_url,opts)=>{
    calls++;if(calls===2){assert.equal(opts.headers['If-None-Match'],'"a"');return new Response(null,{status:304});}
    if(calls===3)return new Response(null,{status:404});
    return new Response(png,{headers:{'content-type':'image/png','etag':'"a"'}});
  }});
  const [a,b]=await Promise.all([cache.get(url),cache.get(url)]);
  assert.equal(a,b);assert.equal(calls,1);now=101;assert.equal(await cache.get(url),a);assert.equal(calls,2);
  now=202;assert.equal(await cache.get(url),null);assert.equal(calls,3);
  assert.equal(await cache.get('http://cdn.discordapp.com/avatars/1/a.png'),null);
});
test('pool reaproveita workers, deduplica SVG idêntico e libera o segundo quando ocioso',async()=>{
  const queue=new RenderQueue({maxWorkers:2,canScale:()=>true,idleMs:20});
  const svg=color=>'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"><rect width="32" height="24" fill="'+color+'"/></svg>';
  const promises=[queue.render(svg('red')),queue.render(svg('blue')),queue.render(svg('red'))];
  await Promise.resolve();assert.equal(queue.workers.size,2);
  const [a,b,c]=await Promise.all(promises);assert.strictEqual(a,c);assert.notDeepEqual(a,b);
  await new Promise(r=>setTimeout(r,60));assert.equal(queue.workers.size,1);
  assert.strictEqual(await queue.render(svg('red')),a);
});
test('prewarm só aquece perfis populares com fila ociosa e cooldown',async()=>{
  let now=0,ready=false,calls=[];
  const warm=new ProfilePrewarmer({clock:()=>now,canWork:()=>ready,mode:'full',idleMs:90,cooldown:120,windowMs:600});
  for(let i=0;i<3;i++)warm.note('a',mode=>calls.push(mode));
  warm.note('b',mode=>calls.push(mode));now=91;
  assert.equal(await warm.tick(),false);ready=true;
  assert.equal(await warm.tick(),true);assert.deepEqual(calls,['full']);assert.equal(await warm.tick(),false);
  now=700;assert.equal(await warm.tick(),false);assert.equal(warm.entries.size,0);
});
test('sincronização não sobrescreve definições iguais, mas altera opções e descrição',async()=>{
  const {Client,ApplicationCommand,SlashCommandBuilder}=require('discord.js');
  const client=new Client({intents:[]});
  const build=(description)=>new SlashCommandBuilder().setName('test').setDescription(description).setDMPermission(false).addStringOption(o=>o.setName('arg').setDescription('arg').setRequired(true)).toJSON();
  const make=e=>new ApplicationCommand(client,{id:'123456789012345678',application_id:'123456789012345678',version:'123456789012345678',integration_types:[0],contexts:[0],...e});
  let current=new Map([['id',make(build('Descrição'))]]),writes=0;
  const manager={fetch:async options=>{assert.equal(options.withLocalizations,true);return current;},set:async entries=>{writes++;current=new Map([['id',make(entries[0])]]);}};
  try{
    await syncScope(manager,[build('Descrição')],'global',()=>{});
    assert.equal(writes,0);
    await syncScope(manager,[build('Outra descrição')],'global',()=>{});
    assert.equal(writes,1);
  }finally{client.destroy();}
});
test('cache de frames gera GIF e WebP idênticos ao compositor sem cache',async t=>{
  if(spawnSync('ffmpeg',['-version']).status!==0||(spawnSync('magick',['-version']).status!==0&&!fs.existsSync(path.join(__dirname,'../tools/profile-webp-decode'))))return t.skip('compositor indisponível');
  const dir=temp();
  try{
    const asset=path.join(__dirname,'../assets/profile-backgrounds/minimalista.webp'),overlay=path.join(dir,'overlay.png');
    fs.writeFileSync(overlay,await require('../src/leaderboard-card').pngFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200"><rect width="160" height="200" fill="#111424" opacity=".27"/></svg>'));
    const cache=new DiskCache(path.join(dir,'raw'),{maxBytes:32*1024**2,minFree:0});
    const render=(format,frameCache)=>streamWebp(asset,overlay,path.join(dir,'out.'+format),160,200,process.env,30000,{portrait:true,format,frameCache});
    const gif=await render('gif',null),cold=await render('gif',cache),warm=await render('gif',cache);
    assert.deepEqual(cold,gif);assert.deepEqual(warm,gif);
    assert.equal(fs.readdirSync(cache.directory).filter(f=>f.endsWith('.cache')).length,1);
    const webp=await render('webp',null),cached=await render('webp',cache);
    assert.deepEqual(cached,webp);
    const expected=webpTimeline(fs.readFileSync(asset)).frames.reduce((sum,f)=>sum+f.duration,0);
    assert.equal(webpTimeline(cached).frames.reduce((sum,f)=>sum+f.duration,0),expected);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('GIF completo em cache é idêntico após reiniciar sem executar o renderizador',t=>{
  if(spawnSync('ffmpeg',['-version']).status!==0||(spawnSync('magick',['-version']).status!==0&&!fs.existsSync(path.join(__dirname,'../tools/profile-webp-decode'))))return t.skip('compositor indisponível');
  const dir=temp(),root=path.resolve(__dirname,'..');
  const script=`
    const {renderProfile}=require('./src/profile-card');
    const {renderQueue}=require('./src/render-queue');
    const {isGif}=require('./src/profile-backgrounds');
    const crypto=require('node:crypto');
    const member={id:'bench',displayName:'Teste',user:{username:'teste'},guild:{id:'g',ownerId:'o'},moderatable:true,roles:{cache:new Map()},displayAvatarURL:()=>'https://cdn.discordapp.com/avatars/1/a.png'};
    global.fetch=async()=>new Response(null,{status:404});
    if(process.env.BLOCK_RENDER==='1')renderQueue.render=()=>{throw Error('render após reinício');};
    renderProfile(member,{immuneRoles:[],profileCustom:{bench:{layout:'classic',background:'minimalista'}}},{},{format:'gif'}).then(buf=>{if(!isGif(buf))throw Error('esperado GIF');console.log(crypto.createHash('sha256').update(buf).digest('hex'));}).catch(e=>{console.error(e);process.exitCode=1;});
  `;
  try{
    const run=block=>spawnSync(process.execPath,['-e',script],{cwd:root,encoding:'utf8',timeout:120000,env:{...process.env,KIANA_CACHE_DIR:dir,PROFILE_ANIMATED:'1',PROFILE_PREPARED:'0',PROFILE_STREAM_WEBP:'1',PROFILE_FRAME_CACHE_MB:'0',PROFILE_CARD_CACHE_MB:'16',BLOCK_RENDER:block?'1':'0'}});
    const cold=run(false),warm=run(true);
    assert.equal(cold.status,0,cold.stderr);assert.equal(warm.status,0,warm.stderr);
    assert.equal(cold.stdout.trim(),warm.stdout.trim());
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
