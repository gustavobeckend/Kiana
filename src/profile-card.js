'use strict';
const { getStats, ranking, immunity } = require('./stats');
const { activityStats, activityRanking, voiceTime } = require('./activity');
const { progress } = require('./levels');
const { pngFromSvg } = require('./leaderboard-card');
const { translator, locale, langOf } = require('./i18n');
const {frames,unlocked,art}=require('./profile-frames');
const esc = s => String(s).replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g,' ').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function short(s,n) {
  const chars=Array.from(String(s).replace(/[\r\n\t]/g,' '));
  return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('');
}
function profileData(member, config, activity={}) {
  const t=translator(config);
  const stats=getStats(config,member.id);
  const immune=immunity(member,config);
  const place=ranking(config).findIndex(p=>p.id===member.id)+1;
  const roleNames=immune.roles.map(id=>member.roles.cache.get(id)?.name||t("Cargo imune"));
  return { globalRank:activityRanking(activity).findIndex(p=>p.id===member.id)+1, activity:activityStats(activity,member.id), lang:langOf(config), name:member.displayName, username:member.user.username, bombs:stats.bombs, points:stats.points, place,
    layout:config.profileCustom?.[member.id]?.layout||'classic',marriage:config.marriages?.[member.id],marriageDays:config.marriages?.[member.id]?Math.floor((Date.now()-config.marriages[member.id].since)/86400000):0,frame:config.profileCustom?.[member.id]?.frame||'classica',joined:member.joinedAt?.toLocaleDateString(locale(config))||'',status:config.profileCustom?.[member.id]?.status||'',rep:config.profileRep?.[member.id]||0,bio:config.profileCustom?.[member.id]?.bio||'',color:config.profileCustom?.[member.id]?.color||'',hasRole:roleNames.length>0, roleNames, automatic:immune.automatic };
}
function profileSvg(data) {
  const t=translator(data),fmt=n=>Number(n).toLocaleString(locale(data));
  const bio=Array.from(String(data.bio||'')).slice(0,160).join('').replace(/\s+/g,' ').trim();const W=560,H=(bio?1060:930)+(data.marriage?122:47);
  const rect=(x,y,w,h,r,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" '+extra+'/>';
  const txt=(x,y,s,size=18,color='#f8ecf5',weight=400,anchor='middle',extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'" '+extra+'>'+esc(s)+'</text>';
  const immune=data.hasRole||data.automatic;const rankLabel=({en:'Global Rank',es:'Rango global'})[data.lang]||'Rank Global';const rankText=rankLabel+': '+(data.globalRank?'#'+fmt(data.globalRank):t('Sem rank'));const rankColors=['#ffd76a','#dce7f5','#e7a06b','#f68ab9','#d99af8','#b4a0ff','#86baff','#78d8e9','#80dfb6','#b3d78a'];const rankBadge=(x,y,size,anchor='middle')=>{const color=rankColors[data.globalRank-1];if(!color)return txt(x,y,rankText,size,'#f8ecf5',700,anchor);const width=Math.ceil(Array.from(rankText).length*size*.68)+22,left=anchor==='start'?x-10:x-width/2;return rect(left,y-size-4,width,size+13,(size+13)/2,'#211e2b','stroke="'+color+'" stroke-width="1.7"')+txt(x,y,rankText,size,color,700,anchor);};
  const married=!!data.marriage;
  const marriageBadge=(x,y,w)=>{if(!married)return '';const color=/^#[0-9a-f]{6}$/i.test(data.color||'')?data.color:'#f8a8d0';const start=new Date(Number(data.marriage.since)),now=new Date();let months=0,rest=Math.max(0,now-start);if(Number.isFinite(+start)){months=Math.max(0,(now.getUTCFullYear()-start.getUTCFullYear())*12+now.getUTCMonth()-start.getUTCMonth());const at=n=>{const d=new Date(start);const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);d.setUTCDate(Math.min(day,last.getUTCDate()));return d};while(months>0&&at(months)>now)months--;rest=Math.max(0,now-at(months));}const minutes=Math.floor((rest||0)/60000),en=data.lang==='en',es=data.lang==='es';const units=[[Math.floor(months/12),en?'year':es?'año':'ano',en?'years':es?'años':'anos'],[months%12,en?'month':'mês',en?'months':es?'meses':'meses'],[Math.floor(minutes/1440),en?'day':es?'día':'dia',en?'days':es?'días':'dias']];const parts=units.filter(v=>v[0]).map(v=>v[0]+' '+v[v[0]===1?1:2]);if(Math.floor(minutes/60)%24)parts.push(Math.floor(minutes/60)%24+'h');if(minutes%60||!parts.length)parts.push(minutes%60+'min');const duration=parts.join(', '),name=short(data.name,19)+(en?' and ':es?' y ':' e ')+short(data.partnerName||data.marriage.partner,19)+(en?' have been married for':es?' llevan casados':' são casados há');const ring=x+w-13;return '<path d="M'+(ring-12)+' '+y+' H'+(x+14)+' Q'+x+' '+y+' '+x+' '+(y+14)+' V'+(y+44)+' Q'+x+' '+(y+58)+' '+(x+14)+' '+(y+58)+' H'+(x+w-14)+' Q'+(x+w)+' '+(y+58)+' '+(x+w)+' '+(y+44)+' V'+(y+14)+' Q'+(x+w)+' '+(y+9)+' '+(ring+7)+' '+(y+7)+'" fill="'+color+'" fill-opacity=".045" stroke="'+color+'" stroke-width="1.5" stroke-linecap="round"/><g transform="translate('+ring+' '+y+') rotate(25)"><circle r="9" fill="#261e2d" stroke="'+color+'" stroke-width="2"/><path d="M-5 -8 L-7 -13 L-3 -17 H3 L7 -13 L5 -8 Z M-7 -13 H7 M-3 -17 L0 -8 L3 -17" fill="#261e2d" stroke="'+color+'" stroke-width="1.3" stroke-linejoin="round"/></g>'+txt(x+w/2,y+24,name,Math.min(15,(w-22)/(name.length*.58)),color,700)+txt(x+w/2,y+44,duration,Math.min(13,(w-22)/(duration.length*.58)),'#ead2e2',400);};
  let out='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="DejaVu Sans">';
  out+='<defs><linearGradient id="banner" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6f335f"/><stop offset=".54" stop-color="#b24b7c"/><stop offset="1" stop-color="#ea86ae"/></linearGradient><linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#261e2d"/><stop offset="1" stop-color="#15141f"/></linearGradient><clipPath id="card"><rect x="12" y="12" width="536" height="'+(H-24)+'" rx="32"/></clipPath><clipPath id="avatar"><circle cx="280" cy="190" r="78"/></clipPath><clipPath id="name"><rect x="38" y="291" width="484" height="47"/></clipPath><clipPath id="username"><rect x="38" y="344" width="484" height="24"/></clipPath><clipPath id="roles"><rect x="70" y="581" width="420" height="36"/></clipPath></defs>';
  out+='<g clip-path="url(#card)">'+rect(12,12,536,H-24,32,'url(#body)');
  out+=rect(12,12,536,245,0,'url(#banner)');
  out+='<circle cx="520" cy="5" r="170" fill="#ffffff" opacity=".045"/><circle cx="24" cy="122" r="104" fill="#fbd3ed" opacity=".06"/><path d="M12 224 Q154 263 282 229 T548 225 V269 H12Z" fill="#f2a8cb" opacity=".28"/><path d="M12 241 Q140 277 282 243 T548 241 V280 H12Z" fill="#261e2d"/>';

  const frame=frames.find(f=>f[0]===data.frame);const equipped=frame&&unlocked(frame,data);const frameArt=equipped?art(frame[0]):'';
  out+='<circle cx="280" cy="190" r="88" fill="#261e2d"'+(frameArt?' opacity="0"':'')+'/>'+(frameArt?'':'<circle cx="280" cy="190" r="82" fill="#e78bb6"/>')+'<circle cx="280" cy="190" r="78" fill="#51344f"/>';
  if(typeof data.avatar==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.avatar)){
    out+='<image x="202" y="112" width="156" height="156" clip-path="url(#avatar)" xlink:href="'+data.avatar+'"/>';
  } else {
    out+=txt(280,211,Array.from(data.name||'?')[0]||'?',64,'#f5b4d7',700);
  }
  if(frameArt)out+=frameArt;
  const statusStart=out.length;if(data.status){const chars=Array.from(String(data.status).replace(/\s+/g,' ').trim());const lines=[];while(chars.length&&lines.length<3){let n=Math.min(22,chars.length);if(chars.length>n){const space=chars.slice(0,n).lastIndexOf(' ');if(space>8)n=space;}lines.push(chars.splice(0,n).join('').trim());while(chars[0]===' ')chars.shift();}const h=20+lines.length*15,mid=190+h/2;out+='<path d="M369 '+(mid-7)+' L350 '+mid+' L369 '+(mid+7)+' V'+(190+h-10)+' Q369 '+(190+h)+' 379 '+(190+h)+' H526 Q536 '+(190+h)+' 536 '+(190+h-10)+' V200 Q536 190 526 190 H379 Q369 190 369 200 Z" fill="#342737" stroke="#c9adcb" stroke-width="1.4"/>';lines.forEach((line,j)=>out+=txt(452.5,190+h/2-(lines.length-1)*7.5+j*15+4,line,11,'#f8ecf5',400));}
  out+=txt(280,325,short(data.name,32),30,'#fff4fa',700,'middle','clip-path="url(#name)"');
  const lv=progress(data.activity?.xp||0);
  out+=txt(280,353,t('Nível')+' '+fmt(lv.level),15,'#ffacd3',700);
  out+=txt(280,375,'@'+short(data.username||'',40),12,'#bfa9c5',400);
  if(data.layout!=='horizontal'&&data.layout!=='minimal'){out+=rankBadge(280,410,15);if(married)out+=marriageBadge(70,437,420);out+='<g transform="translate(0 '+(married?122:47)+')">';}
  const cards=[{x:36,label:t("BOMBAS"),value:fmt(data.bombs)},{x:202,label:t("PONTOS"),value:fmt(data.points)},{x:368,label:t("POSIÇÃO"),value:data.place?'#'+fmt(data.place):t("Sem rank")}];
  for(const c of cards){
    out+=rect(c.x,391,156,100,17,'#342737');
    out+=txt(c.x+78,421,c.label,12,'#c9adcb',700);
    const size=c.value.length>12?12:c.value.length>8?17:c.value.length>6?22:30;
    out+=txt(c.x+78,463,c.value,size,'#f8a8d0',700);
  }
  out+=rect(36,512,488,150,19,'#231e2c','stroke="#49374b" stroke-width="1"');
  out+=txt(60,541,t("CARGO IMUNE"),13,'#d4bcd6',700,'start');
  const roleColor=data.hasRole?'#a1ddc1':'#c9b4cc';
  out+=txt(500,541,data.hasRole?t("Possui"):t("Não possui"),16,roleColor,700,'end');
  const roleSummary=data.hasRole?short(data.roleNames.join(', '),44):t("Nenhum cargo imune no perfil");
  out+=txt(280,601,roleSummary,15,'#ded0df',400,'middle','clip-path="url(#roles)"');
  out+=rect(60,554,440,1,0,'#48364b');
  out+=txt(60,642,t("Reputação"),15,'#cdb7d0',400,'start');
  out+=txt(500,642,fmt(data.rep||0),16,'#a1ddc1',700,'end');
  const activity=data.activity||{xp:0,messages:0,voiceMs:0};
  const activityCards=[{label:'XP',value:fmt(activity.xp)},{label:t('MENSAGENS'),value:fmt(activity.messages)},{label:t('CALL'),value:voiceTime(activity.voiceMs)}];
  activityCards.forEach((c,i)=>{const x=36+i*166;out+=rect(x,710,156,96,17,'#342737')+txt(x+78,739,c.label,12,'#c9adcb',700)+txt(x+78,781,c.value,c.value.length>10?13:c.value.length>7?17:24,'#f8a8d0',700);});
  out+=txt(36,836,t('Próximo nível')+' '+fmt(lv.level+1),15,'#f4d7e7',700,'start');
  out+=rect(36,851,488,14,7,'#49364a')+rect(36,851,488*lv.ratio,14,7,'#f16b9f');
  out+=txt(36,890,fmt(lv.current)+' / '+fmt(lv.required)+' XP',15,'#e2c8df',400,'start')+txt(524,890,Math.floor(lv.ratio*100)+'%',15,'#f5acd2',700,'end');
  if(bio){out+=rect(36,912,488,112,17,'#342737')+txt(56,939,({'en':'ABOUT ME','es':'SOBRE MÍ'})[data.lang]||t("SOBRE MIM"),13,'#c9adcb',700,'start');const lines=[];let line='';for(const word of bio.split(' ')){for(const part of (word.match(/.{1,48}/gu)||[])){if(Array.from(line+' '+part).length>48){lines.push(line);line=part}else line+=(line?' ':'')+part;}}if(line)lines.push(line);lines.slice(0,4).forEach((s,i)=>out+=txt(56,959+i*17,s,13,'#f8ecf5',400,'start'));}if(data.layout!=='horizontal'&&data.layout!=='minimal')out+='</g>';let svg=out+'</g></svg>';if(['horizontal','minimal'].includes(data.layout)){const horizontal=data.layout==='horizontal',w=horizontal?1120:560,h=horizontal?650+(data.marriage?65:0):602+(bio?100:0)+(data.marriage?85:0);const defs=svg.slice(svg.indexOf('<defs>'),svg.indexOf('</defs>')+7);const avatarStart=out.indexOf('<circle cx="280" cy="190" r="88"'),avatarEnd=out.indexOf('  impossible marker');const nameStart=out.indexOf('<text x="280" y="325"');const avatar=out.slice(avatarStart,nameStart),avatarOnly=out.slice(avatarStart,statusStart);let s='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" font-family="DejaVu Sans">'+defs+rect(6,6,w-12,h-12,24,'url(#body)');if(horizontal){s+='<path d="M30 6 H1090 Q1114 6 1114 30 V315 Q840 270 560 315 T6 315 V30 Q6 6 30 6Z" fill="url(#banner)"/><path d="M6 290 Q280 350 560 290 T1114 290 V315 Q840 270 560 315 T6 315Z" fill="#f2a8cb" opacity=".3"/>';s+='<g transform="translate(-60 -10)">'+avatar+'</g>'+txt(220,325,short(data.name,32),30,'#fff4fa',700)+txt(220,350,t('Nível')+' '+fmt(lv.level),16,'#ffacd3',700)+txt(220,372,'@'+short(data.username,40),13)+rankBadge(220,407,15)+marriageBadge(36,437,410); }else{s+=rect(26,26,508,4,2,'#f16b9f')+'<g transform="translate(-76 0) scale(.65)">'+avatarOnly+'</g>';if(data.status){const chars=Array.from(String(data.status).trim().replace(/\s+/g,' '));const lines=[];while(chars.length){let n=Math.min(28,chars.length);if(chars.length>n){const p=chars.slice(0,n).lastIndexOf(' ');if(p>10)n=p;}lines.push(chars.splice(0,n).join('').trim());while(chars[0]===' ')chars.shift();}const bh=18+lines.length*18,by=119-bh;const bottom=by+bh,mid=by+bh/2;s+='<path d="M185 '+(mid+9)+' L166 '+mid+' L185 '+(mid-9)+' V'+(by+9)+' Q185 '+by+' 194 '+by+' H516 Q525 '+by+' 525 '+(by+9)+' V'+(bottom-9)+' Q525 '+bottom+' 516 '+bottom+' H194 Q185 '+bottom+' 185 '+(bottom-9)+' Z" fill="#342737" stroke="#c9adcb" stroke-width="1.4"/>';lines.forEach((line,j)=>s+=txt(198,by+19+j*18,line,15,'#f8ecf5',400,'start'));}s+=txt(185,150,short(data.name,28),26,'#fff4fa',700,'start')+txt(185,174,t('Nível')+' '+fmt(lv.level),15,'#ffacd3',700,'start')+txt(185,194,'@'+short(data.username,32),12,'#bfa9c5',400,'start')+rankBadge(185,226,14,'start')+marriageBadge(185,256,340);s+='<g transform="translate(0 '+(married?97:12)+')">';}const x=horizontal?480:30,ww=horizontal?610:500,cw=ww/3,yy=horizontal?60:245;const metrics=[...cards,...activityCards];metrics.forEach((m,i)=>{const xx=x+(i%3)*cw,y=yy+(i>=3?(horizontal?245:70):0);if(horizontal)s+=rect(xx+4,y,cw-8,90,15,'#342737');s+=txt(xx+cw/2,y+25,m.label,12,'#c9adcb',700)+txt(xx+cw/2,y+57,m.value,m.value.length>10?16:24,'#f8a8d0',700);});const ry=horizontal?165:465;if(horizontal)s+=rect(x+4,ry,ww-8,125,15,'#231e2c');s+=txt(x+16,ry+24,t('CARGO IMUNE'),13,'#c9adcb',700,'start')+txt(x+ww-16,ry+24,data.hasRole?t('Possui'):t('Não possui'),14,'#ded0df',700,'end');if(data.hasRole)s+=txt(x+ww/2,ry+50,short(data.roleNames.join(', '),55),13);s+=txt(x+16,ry+(horizontal?95:55),t("Reputação"),14,'#cdb7d0',400,'start')+txt(x+ww-16,ry+(horizontal?95:55),fmt(data.rep||0),15,'#a1ddc1',700,'end');const py=horizontal?430:390;s+=txt(x,py,t('Próximo nível')+' '+fmt(lv.level+1),15,'#f4d7e7',700,'start')+rect(x,py+12,ww,12,6,'#49364a')+rect(x,py+12,ww*lv.ratio,12,6,'#f16b9f')+txt(x,py+43,fmt(lv.current)+' / '+fmt(lv.required)+' XP',13,'#e2c8df',400,'start')+txt(x+ww,py+43,Math.floor(lv.ratio*100)+'%',13,'#f5acd2',700,'end');if(bio){const bx=horizontal?36:30,by=horizontal?(married?517:437):550,bw=horizontal?410:500;if(horizontal)s+=rect(bx,by,bw,150,15,'#342737');s+=txt(bx+12,by+25,t("SOBRE MIM"),13,'#c9adcb',700,'start');const lines=bio.match(/.{1,48}(?:\\s|$)|.{1,48}/gu)||[];lines.slice(0,5).forEach((l,i)=>s+=txt(bx+12,by+47+i*17,l.trim(),13,'#f8ecf5',400,'start'));}if(!horizontal)s+='</g>';svg=s+'</svg>';} if(/^#[0-9a-f]{6}$/i.test(data.color||'')){const rgb=[1,3,5].map(i=>parseInt(data.color.slice(i,i+2),16));const mix=(target,w)=>'#'+rgb.map((v,i)=>Math.round(v*w+target[i]*(1-w)).toString(16).padStart(2,'0')).join('');const palette={'#6f335f':mix([0,0,0],.55),'#b24b7c':mix([0,0,0],.85),'#ea86ae':mix([255,255,255],.65),'#261e2d':mix([18,18,24],.13),'#15141f':mix([12,12,18],.08),'#342737':mix([22,22,28],.20),'#231e2c':mix([18,18,24],.12),'#f16b9f':mix([255,255,255],.75),'#f8a8d0':mix([255,255,255],.45),'#e78bb6':mix([255,255,255],.65),'#ffacd3':mix([255,255,255],.45),'#f2a8cb':mix([255,255,255],.5)};svg=svg.replace(/#[0-9a-f]{6}/gi,m=>palette[m.toLowerCase()]||m);}return svg;
}
async function renderProfile(member,config,activity={}) {
  const data=profileData(member,config,activity);
  if(data.marriage){try{const partner=await member.guild.members.fetch(data.marriage.partner);data.partnerName=partner.displayName;}catch{try{const partner=await member.client.users.fetch(data.marriage.partner);data.partnerName=partner.globalName||partner.username;}catch{}}}
  try{
    const url=member.displayAvatarURL({extension:'png',forceStatic:true,size:256});
    if(new URL(url).hostname==='cdn.discordapp.com'){
      const response=await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
      if(response.ok&&response.headers.get('content-type')?.startsWith('image/png')){
        const bytes=Buffer.from(await response.arrayBuffer());
        if(bytes.length<=1024000) data.avatar='data:image/png;base64,'+bytes.toString('base64');
      }
    }
  }catch{}
  return pngFromSvg(profileSvg(data));
}
module.exports={profileData,profileSvg,renderProfile};
