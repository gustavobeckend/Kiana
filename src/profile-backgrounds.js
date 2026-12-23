'use strict';
const fs=require('node:fs/promises');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {frames,unlocked}=require('./profile-frames');
const {streamWebp,preparedPortrait}=require('./profile-webp');
const run=promisify(execFile);
const directory=path.join(__dirname,'..','assets','profile-backgrounds');
const {WorkQueue}=require('./work-queue');
const {timed,count}=require('./performance');
const animationQueue=new WorkQueue({maxPending:3,waitMs:45000,onOverflow:()=>{count('animationFallbackBusy');return null;}});
let warned=false, streamWarned=false, streamAvailable=true;
function backgroundId(data){
  const frame=frames.find(f=>f[0]===(data.background||data.frame));
  return frame&&unlocked(frame,data)?frame[0]:'classica';
}
function portraitLayout(layout){return layout==='classic'||layout==='minimal';}
function assetPath(id,layout){
  if(!frames.some(f=>f[0]===id))return null;
  return portraitLayout(layout)?path.join(directory,'portrait',id+'.webp'):path.join(directory,id+'.webp');
}
const stillCache=new Map();
// Remember oversized render attempts briefly; avoid re-encoding the same oversized
// background/layout at every command. Expiration permits higher quality again.
const sizeHints=new Map();
function stillBackground(data){
  const id=backgroundId(data),folder=portraitLayout(data.layout)?'portrait-still':'still',key=folder+'/'+id;
  if(!stillCache.has(key)){
    try{stillCache.set(key,'data:image/jpeg;base64,'+readFileSync(path.join(directory,folder,id+'.jpg')).toString('base64'));}catch{return null;}
  }
  return stillCache.get(key);
}
function isGif(buffer){return buffer.length>=6&&/^GIF8[79]a$/.test(buffer.toString('ascii',0,6));}
function isWebp(buffer){
  return buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP';
}
// Portrait variants extend the scenery behind the original composition. All layouts use full bleed.
// A single job at a time protects the low-memory Termux host.
function animateProfile(data,overlay,options={}){
  if(process.env.PROFILE_ANIMATED==='0'||!Buffer.isBuffer(overlay)||(options.prewarm&&!animationIdle()))return Promise.resolve(null);
  return animationQueue.run(()=>timed('animation',()=>composeProfile(data,overlay,options)));
}
async function composeProfile(data,overlay,{format='webp'}={}){
  let temp;
  try{
    const id=backgroundId(data);
    const original=assetPath(id);
    const portrait=portraitLayout(data.layout);
    const prepared=portrait&&process.env.PROFILE_PREPARED==="1"?await preparedPortrait(original,path.join(__dirname,'..','data','profile-prepared',id+'.webp')):null;
    const src=prepared||original;
    const extendPortrait=portrait&&!prepared;
    await fs.access(src);
    temp=await fs.mkdtemp(path.join(os.tmpdir(),'kiana-profile-'));
    const png=path.join(temp,'overlay.png'),output=path.join(temp,format==='gif'?'profile.gif':'profile.webp');
    await fs.writeFile(png,overlay);
    const w=overlay.readUInt32BE(16), h=overlay.readUInt32BE(20);
    const max= format==='gif'?960:1200;
    const started=Date.now(),env={...process.env,MAGICK_TEMPORARY_PATH:temp};
    const hintKey=JSON.stringify([id,data.layout,w,h,format]);
    const hint=sizeHints.get(hintKey);
    const limits=(format==='gif'?[max,640,480,360]:[max,800,640]).filter(limit=>!hint||hint.until<=Date.now()||limit<=hint.limit);
    function accepted(result,limit){
      if(limit<max&&(!hint||hint.until<=Date.now()||limit<hint.limit)){
        if(sizeHints.size>=64)sizeHints.delete(sizeHints.keys().next().value);
        sizeHints.set(hintKey,{limit,until:Date.now()+300000});
      }
      return result;
    }
    for(const limit of limits){
      if(Date.now()-started>=90000)return null;
      const scale=Math.min(1,limit/Math.max(w,h));
      const width=Math.round(w*scale),height=Math.round(h*scale),size=width+'x'+height;
      if(streamAvailable&&process.env.PROFILE_STREAM_WEBP!=='0'){
        try{
          const remaining=90000-(Date.now()-started);
          if(remaining<=0)return null;
          const result=await streamWebp(src,png,output,width,height,env,remaining,{portrait:extendPortrait,format});
          if(result.length<=8*1024*1024)return accepted(result,limit);
          if(format==='webp'&&result.length<=10*1024*1024&&Date.now()-started<45000){
            const smaller=await streamWebp(src,png,output,width,height,env,90000-(Date.now()-started),{portrait:extendPortrait,format,quality:84});
            if(smaller.length<=8*1024*1024)return accepted(smaller,limit);
          }
          continue;
        }catch(error){
          if(error.code==='ENOENT')streamAvailable=false;
          if(!streamWarned){streamWarned=true;console.warn('Compositor rápido indisponível:',error.message);}
          if(Date.now()-started>30000)return null;
        }
      }
      if(extendPortrait)return null; // Do not silently replace the full-speed portrait with the reduced preview.
      await run('magick',[
        '-limit','thread','2','-limit','memory','128MiB','-limit','map','256MiB','-limit','disk','2500MiB',
        src,'-coalesce','-resize',size+'^','-gravity','center','-extent',size,
        'null:',png,'-resize',size,'-gravity','center','-compose','over','-layers','Composite',
        ...(format==='gif'?['+dither','-treedepth','5','-colors','256','-layers','OptimizeTransparency']:['-define','webp:method=2','-quality','88']),'-loop','0',output
      ],{timeout:Math.max(1000,90000-(Date.now()-started)),maxBuffer:1024*1024,env});
      const result=await fs.readFile(output);
      if(result.length<=8*1024*1024&&(format==='gif'?isGif(result):isWebp(result)&&result.includes(Buffer.from('ANMF'))))return accepted(result,limit);
      if(result.length<=8*1024*1024)break;
    }
    console.warn('Background do perfil excedeu o tamanho permitido ou não foi animado:',id);
    return null;
  }catch(error){
    if(!warned){warned=true;console.warn('Background animado indisponível; usando PNG:',error.message);}
    return null;
  }finally{
    if(temp)await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});

  }
}
const animationIdle=()=>!animationQueue.active&&!animationQueue.pending.length;
module.exports={backgroundId,assetPath,portraitLayout,isWebp,isGif,stillBackground,animateProfile,animationIdle};
