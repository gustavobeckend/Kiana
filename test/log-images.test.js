'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {LogImageCache,TTL}=require('../src/log-image-cache');
const {logSvg}=require('../src/log-card');
const {layoutLog}=require('../src/log-layout');
test('cache recupera anexo de mensagem parcial mesmo após CDN indisponível',async()=>{
  let now=0,calls=0;
  const image={type:'image/png',buffer:Buffer.from('image')};
  const cache=new LogImageCache({clock:()=>now,download:async()=>{calls++;return calls===1?image:null;}});
  const m={id:'123',attachments:new Map([['a',{url:'https://cdn.discordapp.com/attachments/a.png',name:'a.png',contentType:'image/png',size:5}]])};
  cache.remember(m);
  assert.deepEqual(await cache.recover({id:'123',partial:true}),[image]);
  assert.equal(calls,1);assert.equal(cache.entries.size,0);assert.equal(cache.bytes,0);
  cache.remember(m);now=TTL+1;cache.prune();assert.equal(cache.entries.size,0);
});
test('mensagem sem texto não cria placeholder na imagem',()=>{
  const svg=logSvg({name:'Kiana',content:'',attachments:['a.png']});
  assert.doesNotMatch(svg,/Sem texto|Conteúdo indisponível/);
});
test('galerias preservam os anexos correspondentes em páginas separadas',()=>{
  const files=[{name:'mensagem.png',attachment:Buffer.alloc(5*1024*1024)},{name:'imagem-1.png',attachment:Buffer.alloc(5*1024*1024)}];
  const pages=layoutLog({embeds:[{title:'Imagem excluída',image:{url:'attachment://mensagem.png'}},{image:{url:'attachment://imagem-1.png'}}],files},{},'message_delete');
  assert.deepEqual(pages.flatMap(p=>(p.files||[]).map(f=>f.name)),files.map(f=>f.name));
  assert.ok(pages.every(p=>(p.files||[]).reduce((n,f)=>n+f.attachment.length,0)<=8*1024*1024));
});
