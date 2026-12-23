'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {profileData,profileSvg}=require('../src/profile-card');
const {pngFromSvg}=require('../src/leaderboard-card');
function member(overrides={}) {
  return {id:'1',displayName:'Isnou <&>',user:{username:'isnou',bot:false},guild:{ownerId:'owner'},moderatable:true,
    roles:{cache:new Map([['staff',{name:'Staff'}]])},...overrides};
}
test('perfil preserva estatisticas, ranking, cargo imune e escape XML',()=>{
  const config={immuneRoles:['staff'],stats:{'1':{bombs:17,points:846},'2':{bombs:20,points:1240}}};
  const data=profileData(member(),config);
  assert.equal(data.bombs,17);assert.equal(data.points,846);assert.equal(data.place,2);
  assert.equal(data.hasRole,true);assert.deepEqual(data.roleNames,['Staff']);assert.equal(data.automatic,false);
  const svg=profileSvg(data);assert.match(svg,/Isnou &lt;&amp;&gt;/);assert.match(svg,/Protegido contra bombas/);
});
test('perfil sem historico preserva a indicacao de imunidade automatica',()=>{
  const config={immuneRoles:[]};
  const data=profileData(member({moderatable:false}),config);
  assert.equal(data.bombs,0);assert.equal(data.points,0);assert.equal(data.place,0);
  assert.equal(data.hasRole,false);assert.equal(data.automatic,true);
  assert.match(profileSvg(data),/Sem rank/);assert.match(profileSvg(data),/Protegido contra bombas/);
  assert.match(profileSvg(profileData(member(),config)),/Sem imunidade a bombas/);
});
// Valid 1x1 PNG whose Base64 contains the literal substring NaN.
const avatarWithNaN='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAABHJhTmQANaNALiA9hQAAAAtJREFUeJxj+A8EAAn7A/37XmsrAAAAAElFTkSuQmCC';
const withoutImagePayloads=svg=>svg.replace(/(xlink:href="data:image\/png;base64,)[A-Za-z0-9+/=]+(?=")/g,'$1');
const fixture={lang:'pt',name:'Isnou',username:'snow.iy',frame:'level10',globalRank:3,serverRank:12,bombs:128,points:4820,place:12,
  activity:{xp:29328,messages:6486,voiceMs:(32*60+54)*60000},hasRole:true,roleNames:['Staff'],rep:87,
  status:'Sempre em boa companhia.',bio:'Gosto de conversar, jogar e passar um tempo com quem eu amo.',
  marriage:{since:Date.UTC(2025,9,22),partner:'2'},partnerName:'maivx'};
for(const [layout,width] of [['classic',1052],['horizontal',1628],['minimal',1216]]) {
  test(layout+' renderiza os seis KPIs, casamento, XP, reputacao e bio',async()=>{
    const svg=profileSvg({...fixture,layout});
    for(const term of ['Bombas recebidas','Rank XP servidor','XP global','Mensagens','Tempo em call','Reputação','Staff','maivx','Próximo nível 24','1.728 / 2.400 XP','72%','Sobre mim'])assert.ok(svg.includes(term),term);
    const png=await pngFromSvg(svg);
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),width);assert.ok(png.readUInt32BE(20)>500);
  });
  test(layout+' aceita dados opcionais vazios e status longo sem falhar',async()=>{
    const base={...fixture,layout,marriage:null,bio:'',status:'',hasRole:false,roleNames:[],name:'A'.repeat(80),username:'B'.repeat(80)};
    const empty=profileSvg(base);assert.doesNotMatch(empty,/maivx|Sobre mim/);assert.match(empty,/Não possui/);
    const full=profileSvg({...base,avatar:avatarWithNaN,status:'Uma mensagem de status bem longa que deve ficar dentro do balão sem quebrar o layout',bio:'bio '.repeat(35)});
    assert.ok(full.includes(avatarWithNaN));
    assert.match(full,/NaN/); // The embedded image is not an SVG numeric value.
    assert.doesNotMatch(withoutImagePayloads(full),/NaN|Infinity/);await pngFromSvg(full);
  });
}
test('rotulos EN e ES e preferencias salvas continuam funcionando',()=>{
  const memberData=profileData(member(),{immuneRoles:[],profileCustom:{'1':{layout:'minimal',color:'#123456',status:'hi',bio:'hello'}},lang:'en'});
  assert.equal(memberData.layout,'minimal');assert.equal(memberData.color,'#123456');
  const en=profileSvg({...fixture,lang:'en',layout:'horizontal'});assert.match(en,/Bombs received/);assert.match(en,/Global XP/);assert.match(en,/Server XP rank/);
  const es=profileSvg({...fixture,lang:'es',layout:'minimal'});assert.match(es,/Bombas recibidas/);assert.match(es,/Rango XP servidor/);
});

test('largura dos KPIs, margem do rank e status centralizado nos tres layouts',async()=>{
  for(const layout of ['classic','horizontal','minimal']){
    const data={...fixture,layout,globalRank:123456789,place:0,activity:{xp:42006,messages:577,voiceMs:(134*60+15)*60000},status:'Apenas o melhor'};
    const svg=profileSvg(data);
    const call=svg.match(/<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)"[^>]*>134h 15min<\/text>/);
    assert.ok(call,layout);assert.ok(Number(call[3])<23);
    const rank=svg.match(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="28" rx="14"[^>]*stroke-width=".85"/);
    assert.ok(rank,layout);assert.ok(Number(rank[3])>=190,layout);
    const bubble=svg.match(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" rx="9"[^>]*fill-opacity=".70"/);
    const status=svg.match(/<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)"[^>]*>Apenas o melhor<\/text>/);
    assert.ok(bubble&&status,layout);
    assert.equal(Number(status[1]),Number(bubble[1])+Number(bubble[3])/2);
    assert.equal(Number(status[2]),Number(bubble[2])+Number(bubble[4])/2+3.5);
    assert.match(svg,/M9 0 L17 3 V9 C17 13 13.5 16 9 18/);
    await pngFromSvg(svg);
  }
});

test('fundos animados compartilham os IDs das molduras e respeitam desbloqueio',()=>{
  const {frames}=require('../src/profile-frames');
  const {backgroundId,isWebp}=require('../src/profile-backgrounds');
  const fs=require('node:fs'),path=require('node:path');
  assert.equal(frames.length,24);
  for(const [id] of frames){
    const bytes=fs.readFileSync(path.join(__dirname,'../assets/profile-backgrounds',id+'.webp'));
    assert.ok(isWebp(bytes),id);
    assert.ok(bytes.includes(Buffer.from('ANMF')),id);
  }
  assert.equal(backgroundId({frame:'caos',bombs:1}),'classica');
  assert.equal(backgroundId({frame:'caos',bombs:100}),'caos');
  for(const layout of ['classic','horizontal','minimal']){
    const data={...fixture,layout,frame:'neon'};
    assert.equal(backgroundId(data),'neon');
    const svg=profileSvg(data,{transparent:true});
    assert.doesNotMatch(svg,/fill="url\(#body\)"/);
    assert.match(svg,/XP global/);
    assert.match(svg,/Isnou/);
  }
});

test('background é independente da moldura e respeita requisitos',()=>{
  const {backgroundId,assetPath}=require('../src/profile-backgrounds');
  assert.equal(backgroundId({frame:'neon',background:'dupla'}),'dupla');
  assert.equal(backgroundId({frame:'neon',background:'caos',bombs:1}),'classica');
  assert.equal(backgroundId({frame:'neon'}),'neon');
  assert.equal(assetPath('../secret'),null);
  assert.match(assetPath('dupla'),/dupla\.webp$/);
  const data=profileData(member(),{immuneRoles:[],profileCustom:{'1':{frame:'neon',background:'dupla'}}});
  assert.equal(data.frame,'neon');assert.equal(data.background,'dupla');
});

test('fallback PNG mantém o background equipado nos três layouts sem ImageMagick',async()=>{
  const {stillBackground}=require('../src/profile-backgrounds');
  const {frames}=require('../src/profile-frames');
  for(const [id] of frames){
    const data={...fixture,background:id,activity:{xp:1e12,messages:100000,voiceMs:1e12},bombs:1000,rep:1000,marriageDays:1000};
    assert.match(stillBackground(data),/^data:image\/jpeg;base64,/);
  }
  for(const layout of ['classic','horizontal','minimal']){
    const data={...fixture,layout,background:'neon'};
    const svg=profileSvg(data,{still:true});
    assert.ok(svg.includes(stillBackground(data)));
    assert.doesNotMatch(svg,/fill="url\(#body\)"/);
    const png=await pngFromSvg(svg);
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  }
  const a=profileSvg({...fixture,background:'neon'},{still:true});
  const b=profileSvg({...fixture,background:'dupla'},{still:true});
  assert.notEqual(a,b);
});

test('variantes verticais dos 24 backgrounds e cobertura sem faixas',()=>{
  const fs=require('node:fs');
  const {assetPath,isWebp,stillBackground}=require('../src/profile-backgrounds');
  const {frames}=require('../src/profile-frames');
  for(const [id] of frames){
    const original=assetPath(id,'horizontal'),portrait=assetPath(id,'classic');
    assert.notEqual(original,portrait);
    assert.equal(portrait,assetPath(id,'minimal'));
    const buf=fs.readFileSync(portrait);
    assert.ok(isWebp(buf),id);assert.ok(buf.includes(Buffer.from('ANMF')),id);
    const d={...fixture,background:id,layout:'classic',activity:{xp:1e12,messages:100000,voiceMs:1e12},bombs:1000,rep:1000,marriageDays:1000};
    assert.match(stillBackground(d),/^data:image\/jpeg;base64,/);
  }
  for(const layout of ['classic','horizontal','minimal']){
    const svg=profileSvg({...fixture,layout,background:'neon'},{still:true});
    assert.match(svg,/preserveAspectRatio="xMidYMid slice"/);
  }
});

 test('rank do servidor usa o XP local, não as bombas nem o XP global',()=>{
  const config={immuneRoles:[],stats:{'1':{bombs:9,points:99}}};
  const global={'1':{messages:100},'other':{messages:200},'third':{messages:300}};
  const guild={'1':{messages:10,earnedXp:100},'local':{messages:99,earnedXp:20}};
  const otherGuild={'1':{messages:1},'local':{messages:2}};
  const data=profileData(member(),config,global,guild);
  assert.equal(data.serverRank,1);assert.equal(data.globalRank,3);
  assert.equal(profileData(member(),config,global,otherGuild).serverRank,2);
  assert.equal(profileData(member(),config,global,{}).serverRank,0);
  for(const layout of ['classic','horizontal','minimal']){
    const svg=profileSvg({...data,layout});
    assert.match(svg,/Rank Global: #3/);assert.match(svg,/Rank XP servidor<\/text><text[^>]*>#1<\/text>/);
    assert.doesNotMatch(svg,/Rank bombas/);
    assert.match(profileSvg({...data,layout,serverRank:0}),/Rank XP servidor<\/text><text[^>]*>Sem rank<\/text>/);
  }
});
