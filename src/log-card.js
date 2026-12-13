'use strict';
const {pngFromSvg}=require('./leaderboard-card');
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function wrap(value,width=72){
  const rows=[];for(const line of String(value||'').split(/\r?\n/)){
    let rest=Array.from(line);
    if(!rest.length){rows.push('');continue;}
    while(rest.length){let cut=Math.min(width,rest.length);if(cut<rest.length){const space=rest.slice(0,cut).lastIndexOf(' ');if(space>width/2)cut=space+1;}rows.push(rest.splice(0,cut).join(''));}
  }return rows;
}
function logSvg(data){
  const rows=String(data.content||'').trim()?wrap(data.content).slice(0,42):[];
  const names=(data.attachments||[]).slice(0,10).map(s=>Array.from(s).slice(0,80).join(''));
  const preview=typeof data.preview==='string'&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(data.preview)?data.preview:null;
  const avatar=typeof data.avatar==='string'&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(data.avatar)?data.avatar:null;
  const h=190+rows.length*25+names.length*23+(preview?300:0),w=900;
  const txt=(x,y,s,size=17,color='#dbdee1',weight=400)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'">'+esc(s)+'</text>';
  let out='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+w+'" height="'+h+'" font-family="DejaVu Sans">';
  out+='<rect width="900" height="'+h+'" rx="14" fill="#202225"/><rect x="16" y="16" width="868" height="'+(h-32)+'" rx="10" fill="#313338"/>';
  out+=txt(34,46,data.heading||'KIANA',15,'#f2a5ce',700)+txt(34,76,data.channel||'',15,'#b5bac1')+'<circle cx="57" cy="116" r="22" fill="#79516e"/>';
  if(avatar)out+='<defs><clipPath id="authorAvatar"><circle cx="57" cy="116" r="22"/></clipPath></defs><image x="35" y="94" width="44" height="44" clip-path="url(#authorAvatar)" xlink:href="'+avatar+'"/>';
  else out+=txt(49,123,Array.from(data.name||'?')[0]||'?',19,'#fff',700);
  out+=txt(91,112,Array.from(data.name||'?').slice(0,52).join(''),19,'#fff',700)+txt(91,136,data.date||'',13,'#b5bac1');
  let y=166;for(const line of rows){out+=txt(91,y,line,17);y+=25;}
  for(const name of names){out+=txt(91,y,'[ '+name+' ]',14,'#b3b7ff');y+=23;}
  if(preview){out+='<image x="91" y="'+y+'" width="620" height="275" preserveAspectRatio="xMinYMin meet" xlink:href="'+preview+'"/>';y+=300;}
  return out+txt(34,h-27,'KIANA  /  '+(data.id||''),12,'#a8aab0')+'</svg>';
}
const imageTypes=['image/png','image/jpeg','image/gif','image/webp'];
const MAX_IMAGE_BYTES=8*1024*1024;
function imageType(attachment){
  const type=attachment?.contentType?.split(';')[0]?.toLowerCase();
  if(imageTypes.includes(type))return type;
  const ext=String(attachment?.name||'').toLowerCase().split('.').pop();
  return ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'})[ext]||null;
}
async function downloadImage(attachment,maxBytes=MAX_IMAGE_BYTES){
  if(!attachment||!imageType(attachment)||attachment.size>maxBytes)return null;
  for(const source of [...new Set([attachment.url,attachment.proxyURL].filter(Boolean))]){
    try{
      const url=new URL(source);
      if(url.protocol!=='https:'||url.port||url.username||url.password||!['cdn.discordapp.com','media.discordapp.net'].includes(url.hostname))continue;
      const response=await fetch(url,{signal:AbortSignal.timeout(3500),redirect:'error'});
      const type=response.headers.get('content-type')?.split(';')[0]?.toLowerCase();
      if(!response.ok||!imageTypes.includes(type)||!response.body){await response.body?.cancel().catch(()=>{});continue;}
      if(Number(response.headers.get('content-length'))>maxBytes){await response.body.cancel();continue;}
      const reader=response.body.getReader(),chunks=[];let size=0,tooLarge=false;
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes){await reader.cancel();tooLarge=true;break;}chunks.push(Buffer.from(value));}
      if(!tooLarge&&size>0)return {type,buffer:Buffer.concat(chunks)};
    }catch{}
  }
  return null;
}
function previewData(image){
  if(!image||!['image/png','image/jpeg'].includes(image.type)||image.buffer.length>2*1024*1024)return null;
  return 'data:'+image.type+';base64,'+image.buffer.toString('base64');
}
async function imagePreview(attachment){
  return previewData(await downloadImage(attachment,2*1024*1024));
}
async function avatarPreview(member,user){
  try{
    const url=(member||user)?.displayAvatarURL({extension:'png',forceStatic:true,size:128});
    if(!url)return null;
    return await imagePreview({url,contentType:'image/png',size:0});
  }catch{return null;}
}
async function renderLog(data){return pngFromSvg(logSvg(data));}
module.exports={logSvg,renderLog,imagePreview,avatarPreview,wrap,downloadImage,previewData,imageType,MAX_IMAGE_BYTES};
