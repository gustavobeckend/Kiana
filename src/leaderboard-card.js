'use strict';
const fs = require('node:fs');
const { ranking } = require('./stats');
const { activityRanking, voiceTime } = require('./activity');
const { progress } = require('./levels');
const { translator, locale, langOf } = require('./i18n');
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const short = (s,n) => { const a=Array.from(String(s).replace(/[\r\n\t]/g,' ')); return a.length>n?a.slice(0,n-1).join('')+'…':a.join(''); };
const palette = ['#ff70ac','#c6a4ff','#e0a47c','#8ecbff','#91e2d2','#b8d89b'];
function pageData(config, page=1, mode='bomb',activity={}) {
  const ranked=mode==='bomb'?ranking(config):activityRanking(activity,mode), pages=Math.max(1,Math.ceil(ranked.length/10));
  const current=Math.min(Math.max(1,Math.floor(page)||1),pages);
  const start=(current-1)*10;
  return { lang:langOf(config),mode,current,pages,total:ranked.length, champion:ranked[0] ? {...ranked[0],place:1}:null,
    rows:ranked.slice(start+(current===1?1:0),start+10).map((s,i)=>({...s,place:start+(current===1?2:1)+i})) };
}
function simpleCard(data){
  const t=translator(data),fmt=n=>Number(n).toLocaleString(locale(data)),call=data.mode==='call';
  const title=t(call?'Leaderboard de call':'Leaderboard de mensagens');
  const metric=p=>call?voiceTime(p.voiceMs):fmt(p.messages);
  const label=t(call?'TEMPO EM CALL':'MENSAGENS');
  const W=1200,step=56,H=Math.max(400,352+data.rows.length*step);
  const rect=(x,y,w,h,r,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" '+extra+'/>';
  const txt=(x,y,s,size=18,color='#f8ecf5',weight=400,anchor='start',extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'" '+extra+'>'+esc(s)+'</text>';
  const avatar=(p,x,y,r,key)=>{
    const url=typeof p.avatar==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.avatar)?p.avatar:null;
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#403044"/>'+(url?'<clipPath id="av'+key+'"><circle cx="'+x+'" cy="'+y+'" r="'+r+'"/></clipPath><image x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" clip-path="url(#av'+key+')" xlink:href="'+url+'"/>':txt(x,y+r*.29,Array.from(p.name||'?')[0]||'?',r*.9,'#e9bdd9',700,'middle'));
  };
  let out='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="DejaVu Sans">';
  out+='<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#20151f"/><stop offset="1" stop-color="#100f1a"/></linearGradient><linearGradient id="pink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f16b9f"/><stop offset="1" stop-color="#a96af1"/></linearGradient><linearGradient id="header" x1="0%" y1="0%" x2="100%" y2="0%"><stop stop-color="#46253e"/><stop offset="0.5" stop-color="#713d62"/><stop offset="1" stop-color="#432b65"/></linearGradient><clipPath id="simpleChampName"><rect x="246" y="143" width="578" height="42"/></clipPath><clipPath id="simpleRowName"><rect x="175" y="270" width="650" height="'+(H-300)+'"/></clipPath></defs>';
  out+=rect(0,0,W,H,24,'url(#bg)')+rect(28,18,1144,68,16,'url(#header)');
  out+=txt(600,40,'KIANA',14,'#f7bfdf',700,'middle','letter-spacing="3"')+txt(600,71,title,29,'#fff4fa',700,'middle');
  const champ=data.champion;
  if(!champ){
    out+=rect(28,100,1144,H-168,20,'#231d2b')+txt(600,100+(H-168)/2+10,t('Nenhuma atividade registrada.'),26,'#f4e4f1',700,'middle');
  }else{
    out+=rect(28,100,1144,126,22,'#261d2b','stroke="#71415e" stroke-width="1.5"');
    out+=rect(48,146,68,32,16,'url(#pink)')+txt(82,168,'#1',19,'#241323',700,'middle');
    out+='<circle cx="177" cy="173" r="39" fill="#f77bad"/>'+avatar(champ,177,173,36,'champ');
    out+='<path d="M154 125 L150 108 L165 116 L177 101 L189 116 L204 108 L200 125 Z" fill="url(#pink)"/><rect x="154" y="128" width="46" height="4" rx="2" fill="#ff91bd"/>';
    out+=txt(246,139,t('PRIMEIRO COLOCADO'),13,'#ff96c2',700)+txt(246,177,short(champ.name||t('Desconhecido'),38),25,'#fff0f9',700,'start','clip-path="url(#simpleChampName)"');
    out+=rect(850,124,294,78,14,'url(#pink)')+txt(997,149,label,13,'#241323',700,'middle')+txt(997,180,metric(champ),30,'#241323',700,'middle');
    out+=rect(28,242,1144,H-288,20,'#201c29')+rect(40,254,1120,39,12,'#9f4678');
    out+=txt(80,279,'POS.',14,'#fff3f8',700,'middle')+txt(175,279,t('NOME'),14,'#fff3f8',700)+txt(1136,279,label,14,'#fff3f8',700,'end');
    data.rows.forEach((p,i)=>{
      const y=301+i*step,color=palette[Math.min(p.place-1,palette.length-1)]||'#b8d89b';
      out+=rect(40,y,1120,step-6,10,i%2?'#262130':'#2e2635');
      out+=rect(54,y+9,52,32,12,color)+txt(80,y+31,fmt(p.place),15,'#211a27',700,'middle')+avatar(p,141,y+25,19,'row'+i);
      out+=txt(175,y+32,short(p.name||t('Desconhecido'),43),19,'#f5e9f4',700,'start','clip-path="url(#simpleRowName)"');
      out+=txt(1136,y+33,metric(p),22,color,700,'end');
    });
    if(!data.rows.length)out+=txt(600,340,t('Ainda não há outros classificados.'),20,'#c5b2c9',400,'middle');
  }
  return out+txt(1172,H-23,t('Página')+' '+data.current+'/'+data.pages,15,'#f2b5d8',700,'end')+'</svg>';
}
function svgCard(data) {
  if(data.mode==='call'||data.mode==='messages')return simpleCard(data);
  const t=translator(data),fmt=n=>Number(n).toLocaleString(locale(data));
  const xp=data.mode==='xp';
  const step=54;
  const W=1200,H=Math.max(536,230+data.rows.length*step);
  const bottom=H-64, champ=data.champion;
  const rect=(x,y,w,h,rx,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'" '+extra+'/>';
  const txt=(x,y,s,size=18,color='#f8ecf5',weight=400,anchor='start',extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'" '+extra+'>'+esc(s)+'</text>';
  // O preenchimento usa o mesmo gradiente do card de pontos, mas avança
  // apenas a fração de XP conquistada no nível atual.
  const xpBar=(x,y,w,h,r,ratio,key,labels)=>{
    const width=w*Math.min(1,Math.max(0,ratio));
    const id='xpFill'+key;
    const textLayer=color=>labels.map(l=>txt(l.x,l.y,l.text,l.size,color,l.weight||400,l.anchor||'start')).join('');
    let result=rect(x,y,w,h,r,'#342535');
    if(width>0)result+='<clipPath id="'+id+'">'+rect(x,y,width,h,r,'#fff')+'</clipPath><g clip-path="url(#'+id+')">'+rect(x,y,w,h,r,'url(#pink)')+'</g>';
    result+=textLayer('#fff1fa');
    if(width>0)result+='<g clip-path="url(#'+id+')">'+textLayer('#241323')+'</g>';
    return result;
  };
  const avatar=(p,x,y,r,key)=>{
    const url=typeof p.avatar==='string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.avatar)?p.avatar:null;
    return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#403044"/>'+ (url?'<clipPath id="av'+key+'"><circle cx="'+x+'" cy="'+y+'" r="'+r+'"/></clipPath><image x="'+(x-r)+'" y="'+(y-r)+'" width="'+r*2+'" height="'+r*2+'" clip-path="url(#av'+key+')" xlink:href="'+url+'"/>':txt(x,y+r*.29,Array.from(p.name||'?')[0]||'?',r*.9,'#e9bdd9',700,'middle'));
  };
  const rankColor=n=>palette[Math.min(n-1,palette.length-1)]||'#b8d89b';
  let out='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="DejaVu Sans">';
  out+='<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#20151f"/><stop offset="1" stop-color="#100f1a"/></linearGradient><linearGradient id="pink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f16b9f"/><stop offset="1" stop-color="#a96af1"/></linearGradient><linearGradient id="header" x1="0%" y1="0%" x2="100%" y2="0%"><stop stop-color="#46253e"/><stop offset="0.5" stop-color="#713d62"/><stop offset="1" stop-color="#432b65"/></linearGradient><clipPath id="champName"><rect x="42" y="277" width="286" height="40"/></clipPath><clipPath id="rowName"><rect x="478" y="118" width="312" height="'+(H-165)+'"/></clipPath></defs>';
  out+=rect(0,0,W,H,24,'url(#bg)')+rect(28,18,1144,68,16,'url(#header)');
  out+=txt(600,40,'KIANA',14,'#f7bfdf',700,'middle','letter-spacing="3"')+txt(600,71,t(xp?"Leaderboard de XP":"Leaderboard de bombas"),29,'#fff4fa',700,'middle');
  if(!champ) {
    out+=rect(28,100,1144,H-168,20,'#231d2b')+txt(600,100+(H-168)/2+10,t(xp?"Nenhuma atividade registrada.":"Ninguém recebeu uma bomba ainda."),28,'#f4e4f1',700,'middle');
  }else{
    out+=rect(28,100,314,bottom-100,22,'#261d2b','stroke="#71415e" stroke-width="1.5"');
    out+=rect(44,117,68,32,16,'url(#pink)')+txt(78,139,'#1',19,'#241323',700,'middle');
    out+='<path d="M146 155 L139 127 L168 142 L185 116 L202 142 L231 127 L224 155 Z" fill="url(#pink)"/><rect x="146" y="160" width="78" height="6" rx="3" fill="#ff91bd"/>';
    out+='<circle cx="185" cy="226" r="57" fill="#f77bad"/>'+avatar(champ,185,226,52,'champ');
    out+=txt(185,304,short(champ.name||t("Desconhecido"),22),22,'#fff0f9',700,'middle','clip-path="url(#champName)"');
    if(xp){
      const p=progress(champ.xp);
      out+=txt(185,329,t('Nível')+' '+fmt(p.level),16,'#ff96c2',700,'middle');
      out+=rect(48,349,274,53,11,'#342535');
      out+=txt(62,369,t('Mensagens'),13,'#d6bcd4')+txt(308,369,fmt(champ.messages),15,'#fff1fa',700,'end');
      out+=txt(62,390,t('Tempo em call'),13,'#d6bcd4')+txt(308,390,voiceTime(champ.voiceMs),15,'#fff1fa',700,'end');
      out+=xpBar(48,411,274,50,11,p.ratio,'champ',[
        {x:62,y:432,text:'XP '+Math.floor(p.ratio*100)+'%',size:12,weight:700},
        {x:308,y:434,text:fmt(champ.xp),size:23,weight:700,anchor:'end'},
        {x:62,y:452,text:t('Próximo nível')+' '+fmt(p.level+1),size:10},
        {x:308,y:452,text:fmt(p.current)+' / '+fmt(p.required)+' XP',size:11,anchor:'end'}
      ]);
    }else{
      out+=txt(185,327,t("PRIMEIRO COLOCADO"),12,'#ff96c2',700,'middle');
      out+=rect(48,349,274,53,11,'#342535')+txt(62,381,t("Bombas recebidas"),16,'#d6bcd4')+txt(308,381,fmt(champ.bombs),20,'#fff1fa',700,'end');
      out+=rect(48,411,274,50,11,'url(#pink)')+txt(62,441,t("PONTOS"),13,'#241323',700)+txt(308,444,fmt(champ.points),25,'#241323',700,'end');
    }
    out+=rect(360,100,812,bottom-100,20,'#201c29');
    out+=rect(372,112,788,39,12,'#9f4678')+txt(408,137,'POS.',14,'#fff3f8',700,'middle')+txt(478,137,t("NOME"),14,'#fff3f8',700)+(xp?txt(850,137,t("MENSAGENS"),12,'#fff3f8',700,'end')+txt(1000,137,t("CALL"),12,'#fff3f8',700,'end')+txt(1138,137,'XP',14,'#fff3f8',700,'end'):txt(907,137,t("BOMBAS"),14,'#fff3f8',700,'end')+txt(1138,137,t("PONTOS"),14,'#fff3f8',700,'end'));
    data.rows.forEach((p,i)=>{
      const y=158+i*step, color=rankColor(p.place),center=24;
      out+=rect(372,y,788,step-6,10,i%2?'#262130':'#2e2635');
      out+=rect(382,y+center-16,52,32,12,color)+txt(408,y+center+6,fmt(p.place),15,'#211a27',700,'middle');
      out+=avatar(p,455,y+center,18,'row'+i);
      out+=txt(482,y+(xp?20:30),short(p.name||t("Desconhecido"),xp?23:29),17,'#f5e9f4',700,'start','clip-path="url(#rowName)"');
      if(xp){
        const lv=progress(p.xp);
        out+=txt(482,y+37,t('Nível')+' '+fmt(lv.level),12,'#f2acd1',700);
        out+=txt(850,y+30,fmt(p.messages),16,'#e4d2e5',400,'end')+txt(1000,y+30,voiceTime(p.voiceMs),15,'#e4d2e5',400,'end');
        out+=xpBar(1015,y+8,133,32,10,lv.ratio,'row'+i,[
          {x:1136,y:y+29,text:fmt(p.xp),size:18,weight:700,anchor:'end'}
        ]);
      }else out+=txt(907,y+31,fmt(p.bombs),18,'#e4d2e5',400,'end')+txt(1138,y+31,fmt(p.points),20,color,700,'end');
    });
    if(!data.rows.length)out+=txt(766,230,t("Ainda não há outros classificados."),20,'#c5b2c9',400,'middle');
  }
  out+=txt(1172,H-23,t('Página')+' '+data.current+'/'+data.pages,15,'#f2b5d8',700,'end')+'</svg>';
  return out;
}
let init, fontBuffers;
async function pngFromSvg(svg) {
  const { initWasm, Resvg } = require('@resvg/resvg-wasm');
  if(!init) init=initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  await init;
  fontBuffers ||= ['DejaVuSans.ttf','DejaVuSans-Bold.ttf'].map(name=>fs.readFileSync(require.resolve('dejavu-fonts-ttf/ttf/'+name)));
  const renderer=new Resvg(svg,{font:{fontBuffers,defaultFontFamily:'DejaVu Sans'}});
  let image;
  try { image=renderer.render(); return Buffer.from(image.asPng()); }
  finally { image?.free(); renderer.free(); }
}
async function enrich(guild, entry,config) {
  const t=translator(config);
  let user,member;
  try { member=guild.members.cache.get(entry.id)||await guild.members.fetch(entry.id); user=member.user; }
  catch { try { user=await guild.client.users.fetch(entry.id); } catch {} }
  const name=member?.displayName||user?.globalName||user?.username||(t('Usuário')+' '+entry.id);
  let avatar;
  try {
    const url=(member||user)?.displayAvatarURL({extension:'png',forceStatic:true,size:128});
    if(url && new URL(url).hostname==='cdn.discordapp.com') {
      const response=await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
      if(response.ok && response.headers.get('content-type')?.startsWith('image/png')){
        const bytes=Buffer.from(await response.arrayBuffer());
        if(bytes.length<=512000) avatar='data:image/png;base64,'+bytes.toString('base64');
      }
    }
  }catch{}
  return {...entry,name,avatar};
}
async function renderLeaderboard(guild,config,page,mode='bomb',activity={}) {
  const data=pageData(config,page,mode,activity);
  const entries=await Promise.all([data.champion?enrich(guild,data.champion,config):null,...data.rows.map(p=>enrich(guild,p,config))]);
  return pngFromSvg(svgCard({...data,champion:entries[0],rows:entries.slice(1)}));
}
module.exports={pageData,svgCard,pngFromSvg,renderLeaderboard};
