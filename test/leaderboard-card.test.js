'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pageData, svgCard, pngFromSvg } = require('../src/leaderboard-card');
const config = {stats:Object.fromEntries(Array.from({length:21},(_,i)=>[String(i+1),{points:1000-i,bombs:21-i}]))};
test('top 3 permanece em todas as páginas sem repetir posições da lista',()=>{
  const places=n=>{const d=pageData(config,n);assert.deepEqual(d.podium.map(p=>p.id),['1','2','3']);return d.rows.map(p=>p.place);};
  assert.deepEqual(places(1),[4,5,6,7,8,9,10]);assert.deepEqual(places(2),[11,12,13,14,15,16,17]);assert.deepEqual(places(3),[18,19,20,21]);
  assert.equal(pageData(config,99).current,3);assert.equal(pageData(config,NaN).current,1);
  const few=pageData({stats:{a:{points:1,bombs:1}}});
  assert.equal(few.pages,1);assert.equal(few.podium.length,1);assert.deepEqual(few.rows,[]);
});
test('svg escapa nomes e preserva estado vazio',()=>{
  const empty=pageData({},1);
  assert.deepEqual(empty.podium,[]);
  assert.match(svgCard(empty),/Ninguém recebeu uma bomba ainda/);
  const data=pageData(config,1);
  data.podium[0].name='A<&"';
  assert.match(svgCard(data),/A&lt;&amp;&quot;/);
});
test('nome comprido é cortado para não passar por cima da pontuação',()=>{
  const data=pageData(config,1);
  for(const p of [...data.podium,...data.rows])p.name='W'.repeat(60);
  const names=[...svgCard(data).matchAll(/>(W+)…</g)].map(m=>m[1].length);
  assert.equal(names.length,10);assert.ok(names.every(n=>n<20));
});
test('renderiza PNG real com dimensoes corretas, com lista cheia, pódio incompleto e vazio',async()=>{
  const size=async data=>{const png=await pngFromSvg(svgCard(data));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');return [png.readUInt32BE(16),png.readUInt32BE(20)];};
  assert.deepEqual(await size(pageData(config,2)),[1600,1010]);
  assert.deepEqual(await size(pageData({stats:{a:{points:1,bombs:1}}})),[1600,514]);
  assert.deepEqual(await size(pageData({})),[1600,420]);
});
test('rankings de call e mensagens ordenam somente pela própria métrica',()=>{
  const data={a:{messages:100,voiceMs:60000},b:{messages:2,voiceMs:3600000},c:{messages:50,voiceMs:0},d:{messages:0,voiceMs:120000}};
  const call=pageData({},1,'call',data),messages=pageData({},1,'messages',data);
  assert.deepEqual(call.podium.map(p=>p.id),['b','d','a']);assert.deepEqual(messages.podium.map(p=>p.id),['a','c','b']);
  assert.match(svgCard(call),/>Call</);assert.match(svgCard(call),/>1h 00min</);assert.match(svgCard(messages),/>Mensagens</);
  assert.deepEqual(pageData({},1,'call',{a:{messages:100,voiceMs:0}}).podium,[]);
});
