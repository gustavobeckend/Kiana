'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ProfileCache}=require('../src/profile-cache');
const {webpTimeline,restoreTimeline}=require('../src/profile-webp');
const {renderProfile}=require('../src/profile-card');
const fs=require('node:fs'),path=require('node:path');
test('cache limitado, expiração e deduplicação simultânea',async()=>{
  let now=0,calls=0;
  const cache=new ProfileCache(10,3,100,()=>now);
  let release;
  const load=()=>{calls++;return new Promise(resolve=>release=resolve)};
  const a=cache.load('a',load),b=cache.load('a',load);
  await Promise.resolve();assert.equal(calls,1);release(Buffer.from('1234'));
  assert.strictEqual(await a,await b);assert.equal(cache.bytes,4);
  cache.set('b',Buffer.alloc(7));assert.equal(cache.get('a'),undefined);assert.equal(cache.bytes,7);
  now=101;assert.equal(cache.get('b'),undefined);assert.equal(cache.bytes,0);
  await cache.load('failed',async()=>null,{cacheIf:v=>v!==null});
  assert.equal(cache.get('failed'),undefined);
});
test('cache de perfil usa avatar uma vez e invalida por dados ou fundo alterado',async()=>{
  const oldFetch=global.fetch;let downloads=0,avatar='a';
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
  global.fetch=async()=>{downloads++;return new Response(bytes,{headers:{'content-type':'image/png'}})};
  const member={id:'cache-test',displayName:'Perfil',user:{username:'profile-cache-test'},guild:{id:'g',ownerId:'owner'},moderatable:true,roles:{cache:new Map()},displayAvatarURL:()=>`https://cdn.discordapp.com/avatars/cache-test/${avatar}.png`};
  const config={immuneRoles:[],profileCustom:{'cache-test':{layout:'minimal',background:'neon'}}};
  try{
    const a=await renderProfile(member,config,{}, {staticOnly:true}),b=await renderProfile(member,config,{}, {staticOnly:true});
    assert.strictEqual(a,b);assert.equal(downloads,1);
    const c=await renderProfile(member,config,{'cache-test':{messages:20}},{staticOnly:true});
    assert.notDeepEqual(a,c);assert.equal(downloads,1);
    config.profileCustom['cache-test'].background='dupla';
    const d=await renderProfile(member,config,{'cache-test':{messages:20}},{staticOnly:true});
    assert.notDeepEqual(c,d);avatar='b';
    await renderProfile(member,config,{}, {staticOnly:true});assert.equal(downloads,2);
  }finally{global.fetch=oldFetch;}
});
test('mux WebP preserva cada duração e total do loop',()=>{
  const input=fs.readFileSync(path.join(__dirname,'../assets/profile-backgrounds/runtime/level10.webp'));
  const t=webpTimeline(input);assert.ok(t.frames.length>1);assert.ok(t.width>0);assert.ok(t.height>0);
  const output=Buffer.from(input);
  for(const f of webpTimeline(output).frames)output.writeUIntLE(100,f.offset,3);
  const restored=restoreTimeline(output,t);
  assert.deepEqual(webpTimeline(restored).frames.map(f=>f.duration),t.frames.map(f=>f.duration));
});
