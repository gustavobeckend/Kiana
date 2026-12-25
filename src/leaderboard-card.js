'use strict';
const {renderQueue}=require('./render-queue');
const {timed}=require('./performance');
const {avatarCache}=require('./avatar-cache');
const { ranking } = require('./stats');
const { activityRanking, voiceTime } = require('./activity');
const { translator, locale, langOf } = require('./i18n');
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const PODIUM=3,PAGE_ROWS=7;
const theme={bg:['#46203a','#100c16'],text:'#fff4fa',muted:'#d3b3c8',up:'#b8e89b',down:'#ffb199',dim:'#54304a',ink:'#2b0f20',podium:['#ff8fbc','#c6a4ff','#ffb98a'],rows:['#8ecbff','#91e2d2','#f6dc8c','#ff9f9f','#b3b6ff','#bfe68f','#d9b4cf']};
const TITLES={xp:'XP',call:'Call',messages:'Mensagens',bomb:'Bombas'};
// O top 3 aparece em todas as páginas; a lista continua a partir do quarto lugar.
function pageData(config, page=1, mode='bomb',activity={}) {
  const ranked=mode==='bomb'?ranking(config):activityRanking(activity,mode),pages=Math.max(1,Math.ceil((ranked.length-PODIUM)/PAGE_ROWS));
  const current=Math.min(Math.max(1,Math.floor(page)||1),pages),start=PODIUM+(current-1)*PAGE_ROWS;
  const placed=(from,to)=>ranked.slice(from,to).map((s,i)=>({...s,place:from+i+1}));
  return {lang:langOf(config),mode,current,pages,total:ranked.length,podium:placed(0,PODIUM),rows:placed(start,start+PAGE_ROWS)};
}
// Largura das letras da Inter, em centésimos do tamanho da fonte, do espaço ao til.
const ADVANCES={
  700:[24,34,55,65,65,102,67,34,38,38,56,68,33,47,33,39,67,43,63,65,68,62,65,58,65,65,33,34,68,68,68,56,102,75,66,74,72,61,59,75,75,28,58,72,57,93,76,77,65,78,66,65,67,73,75,104,74,73,66,38,39,38,49,48,37,58,63,59,63,60,40,63,62,27,27,58,27,91,62,61,63,63,41,56,37,62,60,85,58,60,57,47,37,47,68],
  900:[20,38,62,66,67,104,70,37,39,39,61,69,37,47,37,41,71,45,65,67,70,65,67,59,68,67,37,38,69,69,69,60,106,79,67,75,72,61,58,75,75,29,60,76,57,96,77,78,66,79,67,67,69,72,79,108,79,78,69,39,41,39,50,49,40,60,65,60,65,61,42,65,65,30,30,61,30,94,65,62,65,65,43,59,40,65,63,88,61,64,59,51,41,51,69]
};
const SPACING=-.035;
const advance=(c,weight)=>ADVANCES[weight][c.codePointAt(0)-32]??(c!=='…'&&c.codePointAt(0)<0x2e80?75:110);
const textWidth=(s,size,weight)=>Array.from(String(s).normalize('NFD')).reduce((sum,c)=>/\p{Mark}/u.test(c)?sum:sum+advance(c,weight)/100+SPACING,0)*size;
// Diminui o texto até o tamanho mínimo e só depois corta.
function fit(value,size,weight,room,min=size){
  const text=String(value).replace(/\s+/g,' ').trim();
  size=Math.max(min,Math.min(size,size*room/Math.max(1,textWidth(text,size,weight))));
  if(textWidth(text,size,weight)<=room+.01)return {text,size};
  const chars=Array.from(text);
  while(chars.length>1&&textWidth(chars.join('')+'…',size,weight)>room)chars.pop();
  return {text:chars.join('').trimEnd()+'…',size};
}
const txt=(x,y,s,size,color,{weight=700,anchor='start',spacing=SPACING}={})=>'<text x="'+x+'" y="'+y+'" font-size="'+size.toFixed(1)+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'" letter-spacing="'+(size*spacing).toFixed(2)+'">'+esc(s)+'</text>';
const circle=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
// Seta de quem subiu ou desceu, com o número de posições.
function moveMark(move,x,y,size){
  if(!move)return '';
  const color=move>0?theme.up:theme.down,k=size*.36,top=y-k*1.5;
  const points=move>0?[[x-k,y],[x,top],[x+k,y]]:[[x-k,top],[x,y],[x+k,top]];
  return '<path d="M'+points.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L')+'Z" fill="'+color+'"/>'+txt((x+k+5).toFixed(1),y+1,Math.abs(move),size,color,{spacing:0});
}
function avatar(p,x,y,r){
  const url=typeof p.avatar==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.avatar)?p.avatar:null,id='avatar'+p.place;
  return circle(x,y,r,theme.dim)+(url?'<clipPath id="'+id+'"><circle cx="'+x+'" cy="'+y+'" r="'+r+'"/></clipPath><image x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" clip-path="url(#'+id+')" xlink:href="'+url+'"/>':txt(x,y+r*.33,Array.from(p.name||'?')[0],r*.95,theme.text,{anchor:'middle',spacing:0}));
}
// Onda de áudio: cada lugar tem o seu desenho, e o comprimento aceso segue a pontuação.
const noise=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
function level(k,seed){
  const i=Math.floor(k/4.2),f=k/4.2-i,u=f*f*(3-2*f),smooth=noise(i,seed)*(1-u)+noise(i+1,seed)*u;
  return .16+.84*Math.pow(smooth,1.25)*(.62+.38*noise(k,seed+9));
}
function wave(place,ratio,color,{x,y,width,height,step,stroke}){
  const count=Math.floor((width-stroke)/step)+1,lit=Math.min(count,Math.max(2,Math.round(count*ratio)));
  let on='',off='';
  for(let k=0;k<count;k++){
    const at='M'+(x+stroke/2+k*step).toFixed(1)+' ',h=Math.max(1,height*level(k,place*3.7));
    if(k<lit)on+=at+(y-h).toFixed(1)+'v'+(2*h).toFixed(1);else off+=at+(y-.5)+'v1';
  }
  const path=(d,c,w)=>d&&'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" fill="none"/>';
  return path(off,theme.dim,stroke*.8)+path(on,color,stroke);
}
function podiumCard(p,ratio,value,y,width){
  const first=p.place===1,color=theme.podium[p.place-1],x=56,height=first?320:232,r=first?90:66,id='card'+p.place;
  const cx=x+30+r,cy=y+(first?120:92),left=cx+r+32,room=x+width-30-left,badge=first?30:25,bx=cx+r*.72,by=cy+r*.72;
  const name=fit(p.name,first?54:44,900,room-(p.move?74:0),first?40:36),score=fit(value,first?78:62,900,room,30);
  return '<linearGradient id="'+id+'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+color+'" stop-opacity=".34"/><stop offset="1" stop-color="'+color+'" stop-opacity=".07"/></linearGradient><rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="30" fill="url(#'+id+')"/>'
    +circle(cx,cy,r+6,color)+avatar(p,cx,cy,r)+circle(bx,by,badge+5,theme.bg[1])+circle(bx,by,badge,color)+txt(bx,by+badge*.52,p.place,badge*1.45,theme.ink,{weight:900,anchor:'middle',spacing:0})
    +txt(left,cy-(first?16:10),name.text,name.size,theme.text,{weight:900})+moveMark(p.move,left+textWidth(name.text,name.size,900)+26,cy-(first?19:12),30)
    +txt(left,cy+(first?62:50),score.text,score.size,color,{weight:900})
    +wave(p.place,ratio,color,{x:x+30,y:y+height-(first?62:38),width:width-60,height:first?42:21,step:first?14:12,stroke:first?8.5:7});
}
function row(p,ratio,value,y){
  const color=theme.rows[(p.place-PODIUM-1)%PAGE_ROWS],left=868,right=1544,score=fit(value,48,900,330,30);
  const place=fit(p.place,50,900,74,20),name=fit(p.name,42,700,right-left-textWidth(score.text,score.size,900)-(p.move?96:24),36);
  return txt(712,y+17,place.text,place.size,color,{weight:900,anchor:'middle'})+avatar(p,800,y,44)
    +txt(left,y-5,name.text,name.size,theme.text)+moveMark(p.move,left+textWidth(name.text,name.size,700)+28,y-7,30)
    +txt(right,y-4,score.text,score.size,color,{weight:900,anchor:'end'})
    +wave(p.place,ratio,color,{x:left,y:y+31,width:right-left,height:18,step:12.5,stroke:7.5});
}
function svgCard(data){
  const t=translator(data),fmt=n=>Number(n).toLocaleString(locale(data)),{mode,podium,rows}=data;
  const amount=p=>mode==='xp'?p.xp:mode==='call'?p.voiceMs:mode==='messages'?p.messages:p.points;
  const value=p=>mode==='call'?voiceTime(p.voiceMs):fmt(amount(p));
  const W=1600,tops=[146,482,730],H=podium.length?[514,762,1010][podium.length-1]:420;
  const people=list=>list.map(p=>({...p,name:p.name||t('Desconhecido')}));
  let out='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="Inter"><defs><radialGradient id="bg" cx=".12" cy="0" r="1.1"><stop stop-color="'+theme.bg[0]+'"/><stop offset="1" stop-color="'+theme.bg[1]+'"/></radialGradient></defs><rect width="'+W+'" height="'+H+'" fill="url(#bg)"/>';
  const title=t(TITLES[mode]);
  out+=txt(56,104,title,72,theme.text,{weight:900})+txt(1544,100,data.current+'/'+data.pages,42,theme.muted,{anchor:'end'});
  if(mode==='bomb')out+=txt(56+textWidth(title,72,900)+22,102,t('pontos'),42,theme.muted);
  if(!podium.length)return out+txt(W/2,270,t(mode==='bomb'?'Ninguém recebeu uma bomba ainda.':'Nenhuma atividade registrada.'),46,theme.text,{anchor:'middle'})+'</svg>';
  const best=Math.max(1,amount(podium[0])),width=rows.length?600:1488;
  people(podium).forEach((p,i)=>{out+=podiumCard(p,amount(p)/best,value(p),tops[i],width);});
  people(rows).forEach((p,i)=>{out+=row(p,amount(p)/Math.max(1,amount(rows[0])),value(p),200+i*119);});
  return out+'</svg>';
}
function pngFromSvg(svg){return timed("png",()=>renderQueue.render(svg));}
async function enrich(guild, entry,config) {
  const t=translator(config);
  let user,member;
  try { member=guild.members.cache.get(entry.id)||await guild.members.fetch(entry.id); user=member.user; }
  catch { try { user=await guild.client.users.fetch(entry.id); } catch {} }
  const name=member?.displayName||user?.globalName||user?.username||(t('Usuário')+' '+entry.id);
  let avatar;
  try {
    const url=(member||user)?.displayAvatarURL({extension:'png',forceStatic:true,size:128});
    if(url)avatar=await avatarCache.get(url);
  }catch{}
  return {...entry,name,avatar};
}
// moves(id) diz quantas posições a pessoa ganhou ou perdeu.
async function leaderboardSvg(guild,config,page,mode='bomb',activity={},moves=()=>0) {
  const data=pageData(config,page,mode,activity);
  const complete=async p=>({...await enrich(guild,p,config),move:moves(p.id)});
  const [podium,rows]=await Promise.all([data.podium,data.rows].map(list=>Promise.all(list.map(complete))));
  return svgCard({...data,podium,rows});
}
module.exports={pageData,svgCard,pngFromSvg,leaderboardSvg};
