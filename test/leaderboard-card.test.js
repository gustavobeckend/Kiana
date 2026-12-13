'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pageData, svgCard, pngFromSvg } = require('../src/leaderboard-card');
const config = {stats:Object.fromEntries(Array.from({length:21},(_,i)=>[String(i+1),{points:1000-i,bombs:21-i}]))};
test('lider global permanece em todas as paginas sem repetir posicoes da lista',()=>{
  const first=pageData(config,1), second=pageData(config,2), last=pageData(config,99);
  assert.equal(first.champion.id,'1');
  assert.deepEqual(first.rows.map(p=>p.place),[2,3,4,5,6,7,8,9,10]);
  assert.equal(second.champion.id,'1');
  assert.deepEqual(second.rows.map(p=>p.place),[11,12,13,14,15,16,17,18,19,20]);
  assert.equal(last.current,3);
  assert.deepEqual(last.rows.map(p=>p.place),[21]);
});
test('svg escapa nomes e preserva estado vazio',()=>{
  const empty=pageData({},1);
  assert.equal(empty.champion,null);
  assert.match(svgCard(empty),/Ninguém recebeu uma bomba ainda/);
  const data=pageData(config,1);
  data.champion.name='A<&"';
  assert.match(svgCard(data),/A&lt;&amp;&quot;/);
});
test('renderiza PNG real com dimensoes corretas',async()=>{
  const data=pageData(config,2);
  data.champion.name='Líder';
  data.rows.forEach(p=>{p.name='Jogador '+p.place;});
  const png=await pngFromSvg(svgCard(data));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),1200);
  assert.equal(png.readUInt32BE(20),770);
});

test('rankings de call e mensagens ordenam somente pela própria métrica e destacam campeão no topo',()=>{
  const data={a:{messages:100,voiceMs:60000},b:{messages:2,voiceMs:3600000},c:{messages:50,voiceMs:0},d:{messages:0,voiceMs:120000}};
  const call=pageData({},1,'call',data),messages=pageData({},1,'messages',data);
  assert.equal(call.champion.id,'b');assert.deepEqual(call.rows.map(p=>p.id),['d','a']);
  assert.equal(messages.champion.id,'a');assert.deepEqual(messages.rows.map(p=>p.id),['c','b']);
  for(const [card,title] of [[call,'Leaderboard de call'],[messages,'Leaderboard de mensagens']]){
    const svg=svgCard(card);assert.ok(svg.includes(title));assert.match(svg,/PRIMEIRO COLOCADO/);assert.doesNotMatch(svg,/xpFill|Próximo nível/);assert.match(svg,/width="1200"/);
  }
  assert.equal(pageData({},1,'call',{a:{messages:100,voiceMs:0}}).champion,null);
});

test('todos os leaderboards usam cabeçalho centralizado em gradiente',()=>{
  for(const mode of ['bomb','xp','call','messages']){
    const svg=svgCard(pageData({},1,mode,{}));
    assert.match(svg,/<linearGradient id="header"/);
    assert.match(svg,/fill="url\(#header\)"/);
    assert.match(svg,/<text x="600" y="40"[^>]*text-anchor="middle"[^>]*>KIANA<\/text>/);
    assert.match(svg,/<text x="600" y="71"[^>]*text-anchor="middle"[^>]*>Leaderboard de /);
    assert.doesNotMatch(svg,/RANKING DO SERVIDOR/);
  }
});
