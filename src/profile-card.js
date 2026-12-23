'use strict';
const { getStats, ranking, immunity } = require('./stats');
const { activityStats, activityRanking, activityRank, voiceTime } = require('./activity');
const { progress } = require('./levels');
const { pngFromSvg } = require('./leaderboard-card');
const { translator, locale, langOf } = require('./i18n');
const {frames,unlocked,art}=require('./profile-frames');
const {animateProfile,stillBackground,backgroundId,isWebp,isGif}=require('./profile-backgrounds');
const {ProfileCache}=require('./profile-cache');
const {createHash}=require('node:crypto');
const {avatarCache}=require('./avatar-cache');
const {cardDisk}=require('./disk-cache');
const {renderFingerprint}=require('./render-fingerprint');
const {count}=require('./performance');
const overlays=new ProfileCache(8*1024*1024,32,5*60000);
const cards=new ProfileCache(24*1024*1024,24,5*60000);
const partnerNames=new ProfileCache(64*1024,128,60000);
// Advances (1/1000 em) of the regular/bold DejaVu Sans fonts used by the renderer.
const advances=[
[318,401,460,838,636,950,780,275,390,390,500,838,318,361,318,337,636,636,636,636,636,636,636,636,636,636,337,337,838,838,838,531,1000,684,686,698,770,632,575,775,752,295,295,656,557,863,748,787,603,787,695,635,611,732,684,989,685,611,685,390,337,390,838,500,500,613,635,550,635,615,352,635,634,278,278,579,278,974,634,612,635,635,411,521,392,634,592,818,592,592,525,636,337,636,838],
[348,456,521,838,696,1002,872,306,457,457,523,838,380,415,380,365,696,696,696,696,696,696,696,696,696,696,400,400,838,838,838,580,1000,774,762,734,830,683,683,821,837,372,372,775,637,995,837,850,733,850,770,720,682,812,774,1103,771,724,725,457,365,457,838,500,500,675,716,593,716,678,435,716,712,343,343,665,343,1042,712,687,716,716,493,595,478,712,652,924,645,652,582,712,365,712,838]
];
function measureText(s,size,weight=400){
  const widths=advances[weight>=600?1:0];
  return Array.from(String(s).normalize('NFD')).reduce((sum,c)=>{
    if(/\p{Mark}/u.test(c))return sum;
    return sum+(widths[c.codePointAt(0)-32]??1100);
  },0)*size/1000*1.055; // breathing room for glyph overhang and shaping
}
const esc = s => String(s).replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g,' ').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function short(s,n) {
  const chars=Array.from(String(s).replace(/[\r\n\t]/g,' '));
  return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('');
}
function profileData(member, config, activity={}, guildActivity={}) {
  const t=translator(config);
  const stats=getStats(config,member.id);
  const immune=immunity(member,config);
  const place=ranking(config).findIndex(p=>p.id===member.id)+1;
  const roleNames=immune.roles.map(id=>member.roles.cache.get(id)?.name||t("Cargo imune"));
  return { serverRank:activityRank(guildActivity,member.id), globalRank:activityRank(activity,member.id), activity:activityStats(activity,member.id), lang:langOf(config), name:member.displayName, username:member.user.username, bombs:stats.bombs, points:stats.points, place,
    layout:config.profileCustom?.[member.id]?.layout||'classic',marriage:config.marriages?.[member.id],marriageDays:config.marriages?.[member.id]?Math.floor((Date.now()-config.marriages[member.id].since)/86400000):0,frame:config.profileCustom?.[member.id]?.frame||'classica',background:config.profileCustom?.[member.id]?.background||'',joined:member.joinedAt?.toLocaleDateString(locale(config))||'',status:config.profileCustom?.[member.id]?.status||'',rep:config.profileRep?.[member.id]||0,bio:config.profileCustom?.[member.id]?.bio||'',color:config.profileCustom?.[member.id]?.color||'',hasRole:roleNames.length>0, roleNames, automatic:immune.automatic };
}
function profileSvg(data, {transparent=false,still=false}={}) {
  const t=translator(data), fmt=n=>Number(n||0).toLocaleString(locale(data));
  const layout=['horizontal','minimal'].includes(data.layout)?data.layout:'classic';
  const horizontal=layout==='horizontal', minimal=layout==='minimal';
  const W=horizontal?814:minimal?608:526;
  const level=progress(data.activity?.xp||0), ratio=Math.max(0,Math.min(1,level.ratio));
  const married=!!data.marriage;
  const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
  const status=norm(data.status), bio=norm(data.bio);
  const textColor='#f8f7ff', muted='#c9c9df';
  const palette={level10:'#72c7ed',level20:'#e78454',level30:'#9676cf',level40:'#8499e9',level50:'#e5be69',level60:'#a988df',level70:'#ef795b',level80:'#e1d6a9',level90:'#ac78ee',level100:'#bd879f'};
  const frame=frames.find(f=>f[0]===data.frame);
  const equipped=frame&&unlocked(frame,data);
  const color=/^#[0-9a-f]{6}$/i.test(data.color||'')?data.color:(equipped&&palette[frame[0]])||(horizontal?'#8499e9':minimal?'#ac78ee':'#72c7ed');
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const mix=(target,w)=>'#'+rgb.map((v,i)=>Math.round(v*w+target[i]*(1-w)).toString(16).padStart(2,'0')).join('');
  const deep=mix([13,16,29],.17), mid=mix([19,23,37],.40), lit=mix([26,30,48],.58), accent=mix([255,255,255],.65);
  const rect=(x,y,w,h,r,fill,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
  const line=(x,y,X,Y,opacity=.13)=>`<path d="M${x} ${y} L${X} ${Y}" fill="none" stroke="${accent}" stroke-opacity="${opacity}"/>`;
  const measure=measureText;
  const txt=(x,y,s,size=13,fill=textColor,weight=400,anchor='start',max=Infinity)=>{
    size=Math.min(size,Math.max(1,max)/Math.max(0.001,measure(s,1,weight)));
    return `<text x="${x}" y="${y}" font-size="${Math.max(1,size)}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`;
  };
  const wrap=(s,max,limit)=>{
    const chars=Array.from(s), out=[];while(chars.length&&out.length<limit){let n=Math.min(max,chars.length);if(n<chars.length){const k=chars.slice(0,n).lastIndexOf(' ');if(k>max/2)n=k;}out.push(chars.splice(0,n).join('').trim());while(chars[0]===' ')chars.shift();}
    if(chars.length&&out.length)out[out.length-1]=short(out[out.length-1],max-1)+'…';
    return out;
  };
  const loc=(pt,en,es)=>({en,es})[data.lang]||pt;
  const rankText=loc('Rank Global','Global Rank','Rango global')+': '+(data.globalRank?'#'+fmt(data.globalRank):t('Sem rank'));
  const rankColors=['#ffd76a','#dce7f5','#e7b78f','#f68ab9','#d99af8','#b4a0ff','#86baff','#78d8e9','#80dfb6','#b3d78a'];
  const rankColor=rankColors[data.globalRank-1]||accent;
  const rankWidth=Math.min(220,Math.max(100,Math.ceil(measure(rankText,11,700)+32)));
  const rank=(x,y)=>rect(x,y,rankWidth,28,14,'#151928',`fill-opacity=".40" stroke="${rankColor}" stroke-width=".85"`)+txt(x+rankWidth/2,y+18,rankText,11,rankColor,700,'middle',rankWidth-32);
  const levelText=t('Nível')+' '+fmt(level.level);
  function avatar(cx,cy,r){
    const transform=`translate(${cx} ${cy}) scale(${r/78}) translate(-280 -190)`;
    let s=`<g transform="${transform}"><circle cx="280" cy="190" r="78" fill="${mid}"/>`;
    if(typeof data.avatar==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.avatar))s+=`<image x="202" y="112" width="156" height="156" clip-path="url(#avatar)" xlink:href="${data.avatar}"/>`;
    else s+=txt(280,211,Array.from(data.name||'?')[0]||'?',64,accent,700,'middle');
    s+=equipped?art(frame[0]):`<circle cx="280" cy="190" r="82" fill="none" stroke="${accent}" stroke-width="5"/>`;
    return s+'</g>';
  }
  const statusWidth=(min,max)=>Math.min(max,Math.max(min,Math.ceil(measure(status,10.5)+24)));
  const statusLines=w=>{
    const result=[], chars=Array.from(status), max=w-24;
    while(chars.length&&result.length<3){
      let count=1;
      while(count<chars.length&&measure(chars.slice(0,count+1).join(''),10.5)<=max)count++;
      if(count<chars.length){let space=chars.slice(0,count).lastIndexOf(' ');if(space>0)count=space;}
      result.push(chars.splice(0,count).join('').trim());
      while(chars[0]===' ')chars.shift();
    }
    if(chars.length&&result.length){
      let line=Array.from(result.at(-1));
      while(line.length&&measure(line.join('')+'…',10.5)>max)line.pop();
      result[result.length-1]=line.join('')+'…';
    }
    return result;
  };
  function bubble(x,y,w,center=false,alignAvatar=false){
    if(!status)return '';
    const lines=statusLines(w), step=14, h=lines.length*step+18;
    const top=alignAvatar?y-h/2:y;
    let s=rect(x,top,w,h,9,deep,`fill-opacity=".70" stroke="${accent}" stroke-opacity=".30"`);
    lines.forEach((l,i)=>s+=txt(center?x+w/2:x+12,top+h/2+(i-(lines.length-1)/2)*step+3.5,l,10.5,textColor,400,center?'middle':'start',w-24));
    return s;
  }
  function marriageText(){
    const start=new Date(Number(data.marriage.since)),now=new Date();let months=0,rest=Math.max(0,now-start);
    if(Number.isFinite(+start)){months=Math.max(0,(now.getUTCFullYear()-start.getUTCFullYear())*12+now.getUTCMonth()-start.getUTCMonth());
      const at=n=>{const d=new Date(start),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1,0);d.setUTCDate(Math.min(day,last.getUTCDate()));return d;};
      while(months>0&&at(months)>now)months--;rest=Math.max(0,now-at(months));
    }
    const minutes=Math.floor((rest||0)/60000),units=[[Math.floor(months/12),loc('ano','year','año'),loc('anos','years','años')],[months%12,loc('mês','month','mes') ,loc('meses','months','meses')],[Math.floor(minutes/1440),loc('dia','day','día'),loc('dias','days','días')]];
    const parts=units.filter(v=>v[0]).map(v=>v[0]+' '+v[v[0]===1?1:2]);
    if(Math.floor(minutes/60)%24)parts.push(Math.floor(minutes/60)%24+'h');if(minutes%60||!parts.length)parts.push(minutes%60+'min');
    return [short(data.name,19)+loc(' e ',' and ',' y ')+short(data.partnerName||data.marriage.partner,19)+loc(' são casados há',' have been married for',' llevan casados'),parts.join(', ')];
  }
  function marriage(x,y,w,wide=false){
    if(!married)return '';
    const [label,duration]=marriageText(),h=wide?36:54;
    let s=rect(x,y,w,h,10,deep,`fill-opacity=".73" stroke="${accent}" stroke-opacity=".55"`);
    s+=`<g transform="translate(${x+w-17} ${y-2}) rotate(19)"><circle r="6.7" fill="${deep}" stroke="${accent}" stroke-width="1.55"/><path d="M-4 -6 L-5 -10 L-2 -12 H2 L5 -10 L4 -6Z" fill="${deep}" stroke="${accent}" stroke-width="1.1"/></g>`;
    if(wide){const split=w*.57;s+=txt(x+12,y+22,label,11,textColor,400,'start',split-19)+txt(x+w-18,y+22,duration,11,textColor,700,'end',w-split-20);}
    else {s+=txt(x+w/2,y+20,label,10.5,textColor,400,'middle',w-18)+txt(x+w/2,y+39,duration,12,textColor,700,'middle',w-18);}
    return s;
  }
  const activity=data.activity||{};
  const metrics=[
    [t('Bombas recebidas'),fmt(data.bombs)],[t('Pontos'),fmt(data.points)],[t('Rank XP servidor'),data.serverRank?'#'+fmt(data.serverRank):t('Sem rank')],
    [loc('XP global','Global XP','XP global'),fmt(activity.xp)],[t('Mensagens'),fmt(activity.messages)],[t('Tempo em call'),voiceTime(activity.voiceMs||0)]
  ];
  function stats(x,y,w,h,flat=false){
    let s='',cw=w/3,rh=h/2;
    if(!flat){s+=rect(x,y,w,h,15,'#101724',`fill-opacity=".43" stroke="${accent}" stroke-opacity=".18"`); for(let i=1;i<3;i++)s+=line(x+i*cw,y,x+i*cw,y+h,.12);}
    if(flat)s+=line(x,y,x+w,y,.18)+line(x,y+h,x+w,y+h,.18);
    s+=line(x,y+rh,x+w,y+rh,.15);
    metrics.forEach(([label,value],i)=>{
      const pad=flat?12:15, left=x+i%3*cw+pad, cx=horizontal||flat?left:x+(i%3+.5)*cw, yy=y+Math.floor(i/3)*rh, anchor=horizontal||flat?'start':'middle';
      s+=txt(cx,yy+24,label,10.6,muted,400,anchor,cw-2*pad)+txt(cx,yy+50,value,horizontal?23:20,textColor,700,anchor,cw-2*pad);
    });
    return s;
  }
  function extras(x,y,w){
    const role=data.hasRole?short((data.roleNames||[]).join(', '),40):t('Não possui');
    const rep=fmt(data.rep),roleLabel=t('Cargo imune'), repLabel=t('Reputação');
    const repValueW=Math.min(w*.16,Math.max(14,measure(rep,11,700)));
    const repLabelW=Math.min(w*.20,measure(repLabel,10.5));
    const repW=20+8+repLabelW+10+repValueW;
    const roleX=x+26,roleLabelW=Math.min(w*.25,measure(roleLabel,10.5));
    const roleValueX=roleX+roleLabelW+9, repX=x+w-repW;
    const protectedLabel=data.hasRole||data.automatic?t('Protegido contra bombas'):t('Sem imunidade a bombas');
    return `<g transform="translate(${x+1} ${y-14})"><title>${esc(protectedLabel)}</title><path d="M9 0 L17 3 V9 C17 13 13.5 16 9 18 C4.5 16 1 13 1 9 V3 Z" fill="none" stroke="${muted}" stroke-width="1.3" stroke-linejoin="round"/><path d="M5 9 L8 12 L13 6.5" stroke="${muted}" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></g>`+
      txt(roleX,y,roleLabel,10.5,muted,400,'start',roleLabelW)+txt(roleValueX,y,role,11,textColor,700,'start',Math.max(12,repX-roleValueX-16))+
      `<path d="M${repX+10} ${y-15} l3 5.5 6 1 -4.5 4.5 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4.5 6 -1 Z" fill="none" stroke="${muted}" stroke-width="1.2" stroke-linejoin="round"/>`+
      txt(repX+28,y,repLabel,10.5,muted,400,'start',repLabelW)+txt(x+w,y,rep,11,textColor,700,'end',repValueW);
  }
  function xp(x,y,w,flat=false){
    const next=t('Próximo nível')+' '+fmt(level.level+1), value=fmt(level.current)+' / '+fmt(level.required)+' XP', percent=Math.floor(ratio*100)+'%';
    if(flat)return txt(x,y+12,next,12,accent,700,'start',w*.42)+txt(x+w,y+12,value+' '+percent,12,textColor,700,'end',w*.56)+rect(x,y+25,w,5,2.5,'#101724','fill-opacity=".60"')+rect(x,y+25,w*ratio,5,2.5,'url(#xp)');
    const h=43,percentW=43, valueW=w*.45;
    let s=rect(x,y,w,h,11,'#101724','fill-opacity=".80"')+`<clipPath id="xpClip">${rect(x,y,w,h,11,'white')}</clipPath><g clip-path="url(#xpClip)">${rect(x,y,w*ratio,h,4,'url(#xp)')}</g>`;
    s+=txt(x+12,y+26,next,12,textColor,700,'start',w-valueW-percentW-20)+txt(x+w-percentW-5,y+26,value,12,textColor,700,'end',valueW)+txt(x+w-11,y+26,percent,13,textColor,700,'end',percentW-8);
    return s;
  }
  function about(x,y,w){
    if(!bio)return {s:'',h:0};
    const lines=wrap(bio,Math.floor(w/6.6),5), h=34+lines.length*17;
    let s=line(x,y,x+w,y,.18)+txt(x,y+24,t('Sobre mim'),11,accent,700);
    lines.forEach((l,i)=>s+=txt(x,y+47+i*17,l,12,textColor,400,'start',w));
    return {s,h:h+8};
  }
  let H, content='';
  if(horizontal){
    const left=26,right=358,rw=W-right-26;
    content+=avatar(69,70,35)+bubble(126,70,statusWidth(113,Math.min(210,right-126-26)),true,true);
    content+=txt(left,157,short(data.name,32),26,textColor,700,'start',310)+txt(left,180,'@'+short(data.username,40),13,muted,400,'start',310)+rank(left,197);
    content+=txt(left,273,levelText,13,accent,700,'start',70);
    if(married)content+=marriage(92,241,238);
    content+=stats(right,30,rw,161)+extras(right,219,rw)+xp(right,242,rw);
    const section=about(left,316,W-52);content+=section.s;H=section.h?316+section.h+22:316;
  }else if(minimal){
    const x=26,w=W-52;
    content+=avatar(65,81,31)+txt(120,49,short(data.name,32),25,textColor,700,'start',W-145)+txt(120,68,'@'+short(data.username,40),13,muted,400,'start',W-145)+bubble(120,80,statusWidth(113,Math.min(260,W-147)),true);
    const statusRows=status?statusLines(statusWidth(113,Math.min(260,W-147))).length:0;
    const shift=Math.max(0,statusRows-1)*14;
    const levelW=Math.min(105,Math.max(64,measure(levelText,13,700)+10));
    content+=txt(120,137+shift,levelText,13,accent,700,'start',levelW)+rank(120+levelW+10,118+shift);
    let y=163+shift;if(married){content+=marriage(x,y,w,true);y+=54;}
    content+=stats(x,y,w,144,true);y+=172;
    content+=extras(x,y,w);y+=25;content+=xp(x,y,w,true);y+=47;
    const section=about(x,y,w);content+=section.s;H=y+(section.h||0)+22;
  }else{
    const x=26,w=W-52,cx=W/2;
    content+=avatar(cx,114,43)+bubble(cx+65,114,statusWidth(110,Math.min(172,W-(cx+65)-26)),true,true);
    content+=txt(cx,208,short(data.name,32),27,textColor,700,'middle',w)+txt(cx,232,'@'+short(data.username,40),13,muted,400,'middle',w);
    const lvw=measure(levelText,13,700)+14, start=cx-(lvw+rankWidth+10)/2;
    content+=txt(start,267,levelText,13,accent,700,'start',lvw)+rank(start+lvw+10,249);
    let y=291;if(married){content+=marriage(cx-130,y,260);y+=74;}else y+=9;
    content+=stats(x,y,w,140);y+=165;
    content+=extras(x,y,w);y+=22;
    content+=xp(x,y,w);y+=58;
    const section=about(x,y,w);content+=section.s;H=y+(section.h||0)+18;
  }
  // One full-card background, separate from the layout and compatible with a future animated compositor.
  const defs=`<defs><linearGradient id="body" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></linearGradient><radialGradient id="light" cx="38%" cy="9%" r="82%"><stop stop-color="${lit}" stop-opacity=".78"/><stop offset="1" stop-color="${mid}" stop-opacity="0"/></radialGradient><linearGradient id="xp" x1="0%" y1="0%" x2="100%" y2="0%"><stop stop-color="${color}"/><stop offset="1" stop-color="${accent}"/></linearGradient><clipPath id="card"><rect width="${W}" height="${H}" rx="23"/></clipPath><clipPath id="avatar"><circle cx="280" cy="190" r="78"/></clipPath></defs>`;
  const stillUri=still&&!transparent?stillBackground(data):null;
  const backgroundLayer=transparent?rect(0,0,W,H,23,'#111424','fill-opacity=".27"'):stillUri?rect(0,0,W,H,23,'#151323')+`<image x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" xlink:href="${stillUri}"/>`+rect(0,0,W,H,23,'#111424','fill-opacity=".27"'):rect(0,0,W,H,23,'url(#body)')+rect(0,0,W,H,23,'url(#light)');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W*2}" height="${H*2}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans">${defs}<g clip-path="url(#card)">${backgroundLayer}${content}</g></svg>`;
}
async function avatarData(member){
  try{return await avatarCache.get(member.displayAvatarURL({extension:'png',forceStatic:true,size:256}));}catch{return null;}
}
async function spouseName(member,id){
  const cached=member.guild?.members?.cache?.get(id);
  if(cached)return cached.displayName;
  return partnerNames.load((member.guild?.id||'')+':'+id,async()=>{
    try{return (await member.guild.members.fetch(id)).displayName;}
    catch{try{const partner=await member.client.users.fetch(id);return partner.globalName||partner.username;}catch{return null;}}
  });
}
function validCard(buffer,animated,format){
  if(!Buffer.isBuffer(buffer))return false;
  if(animated)return buffer.length<=8*1024*1024&&(format==='gif'?isGif(buffer):isWebp(buffer)&&buffer.includes(Buffer.from('ANMF')));
  return buffer.length>24&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
async function profileRenderData(member,config,activity,options){
  const data=profileData(member,config,activity,options.guildActivity);
  const [avatar,partner]=await Promise.all([avatarData(member),data.marriage?spouseName(member,data.marriage.partner):null]);
  if(avatar)data.avatar=avatar;
  if(partner)data.partnerName=partner;
  return data;
}
function renderOverlay(svg){return overlays.load(createHash('sha256').update(svg).digest('hex'),()=>pngFromSvg(svg),{cacheIf:Buffer.isBuffer});}
async function prewarmProfile(member,config,activity={},options={}){
  if(process.env.PROFILE_ANIMATED==='0')return null;
  const data=await profileRenderData(member,config,activity,options);
  return renderOverlay(profileSvg(data,{transparent:true}));
}
async function renderProfile(member,config,activity={},options={}){
  const data=await profileRenderData(member,config,activity,options);
  const animated=process.env.PROFILE_ANIMATED!=='0'&&!options.staticOnly&&!options.overlayOnly;
  const svg=profileSvg(data,{transparent:!!options.overlayOnly||animated,still:!options.overlayOnly&&!animated});
  // The hash includes every visible datum (including marriage minutes), frame and avatar.
  // Include background and format separately because the overlay itself is transparent.
  const revision=await renderFingerprint(data,animated);
  const key=createHash('sha256').update(JSON.stringify([revision,backgroundId(data),options.overlayOnly?'overlay':animated?(options.format||'webp'):'png'])).update(svg).digest('hex');
  const result=await cards.load(key,async()=>{
    const persistent=!options.overlayOnly;
    if(persistent){
      const cached=await cardDisk.get(key);
      if(cached&&validCard(cached,animated,options.format)){count('cardDiskHit');return cached;}
      if(cached)await cardDisk.discard(key);
    }
    let rendered;
    if(!animated)rendered=await pngFromSvg(svg);
    else try{
      rendered=await animateProfile(data,await renderOverlay(svg),options);
    }catch(error){console.warn('Falha na animação do perfil:',error.message);return null;}
    if(persistent&&validCard(rendered,animated,options.format))await cardDisk.put(key,rendered);
    return rendered;
  },{cacheIf:value=>validCard(value,animated,options.format),maxPending:8});
  // Do not cache a temporary PNG under the animated key when the compositor is busy.
  return result||(options.prewarm?null:pngFromSvg(profileSvg(data,{transparent:!!options.overlayOnly,still:!options.overlayOnly})));
}
module.exports={profileData,profileSvg,renderProfile,prewarmProfile};
