'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { profileData, profileSvg } = require('../src/profile-card');
const { pngFromSvg } = require('../src/leaderboard-card');
function member(overrides={}) {
  return { id:'1',displayName:'Isnou <&>',user:{username:'isnou',bot:false},guild:{ownerId:'owner'},moderatable:true,
    roles:{cache:new Map([['staff',{name:'Staff'}]])},...overrides };
}
test('perfil preserva estatisticas, ranking e cargo imune',()=>{
  const config={immuneRoles:['staff'],stats:{'1':{bombs:17,points:846},'2':{bombs:20,points:1240}}};
  const data=profileData(member(),config);
  assert.equal(data.bombs,17);
  assert.equal(data.points,846);
  assert.equal(data.place,2);
  assert.equal(data.hasRole,true);
  assert.deepEqual(data.roleNames,['Staff']);
  assert.equal(data.automatic,false);
  const svg=profileSvg(data);
  assert.match(svg,/Isnou &lt;&amp;&gt;/);
  assert.match(svg,/Protegido contra bombas/);
});
test('perfil sem historico e imunidade automatica',()=>{
  const config={immuneRoles:[]};
  const data=profileData(member({moderatable:false}),config);
  assert.equal(data.bombs,0);
  assert.equal(data.points,0);
  assert.equal(data.place,0);
  assert.equal(data.hasRole,false);
  assert.equal(data.automatic,true);
  assert.match(profileSvg(data),/Sem rank/);
  assert.match(profileSvg(data),/Protegido contra bombas/);
  assert.match(profileSvg(profileData(member(),config)),/Sem imunidade a bombas/);
});
test('perfil renderiza PNG vertical',async()=>{
  const data=profileData(member(),{immuneRoles:['staff']},{'1':{messages:10,voiceMs:120000}});
  assert.equal(data.activity.xp,40);
  assert.match(profileSvg(data),/MENSAGENS/);
  const png=await pngFromSvg(profileSvg(data));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),560);
  assert.equal(png.readUInt32BE(20),940);
});
