'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {frames,unlocked}=require('./profile-frames');
const run=promisify(execFile);
const directory=path.join(__dirname,'..','assets','profile-backgrounds');
let busy=false, warned=false;
function backgroundId(data){
  const frame=frames.find(f=>f[0]===(data.background||data.frame));
  return frame&&unlocked(frame,data)?frame[0]:'classica';
}
function assetPath(id){
  if(!frames.some(f=>f[0]===id))return null;
  return path.join(directory,id+'.webp');
}
function isWebp(buffer){
  return buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP';
}
// The image is fitted without stretching, keeping all visible parts of the animation.
// A single job at a time protects the low-memory Termux host.
async function animateProfile(data,overlay){
  if(busy||process.env.PROFILE_ANIMATED==='0')return null;
  busy=true;
  let temp;
  try{
    const src=path.join(directory,backgroundId(data)+'.webp');
    await fs.access(src);
    temp=await fs.mkdtemp(path.join(os.tmpdir(),'kiana-profile-'));
    const png=path.join(temp,'overlay.png'),output=path.join(temp,'profile.webp');
    await fs.writeFile(png,overlay);
    const w=overlay.readUInt32BE(16), h=overlay.readUInt32BE(20);
    const scale=Math.min(1,800/Math.max(w,h));
    const size=Math.round(w*scale)+'x'+Math.round(h*scale);
    const color=/^#[0-9a-f]{6}$/i.test(data.color||'')?data.color:'#1b182b';
    await run('magick',[
      '-limit','thread','2','-limit','memory','128MiB','-limit','map','256MiB','-limit','disk','2500MiB',
      src,'-coalesce','-resize',size,'-gravity','center','-background','#151323','-extent',size,
      '-fill',color,'-colorize','12',
      'null:',png,'-resize',size,'-gravity','center','-compose','over','-layers','Composite',
      '-define','webp:method=2','-quality','84','-loop','0',output
    ],{timeout:120000,maxBuffer:1024*1024,env:{...process.env,MAGICK_TEMPORARY_PATH:temp}});
    const result=await fs.readFile(output);
    if(isWebp(result)&&result.length<=8*1024*1024&&result.includes(Buffer.from('ANMF')))return result;
    return null;
  }catch(error){
    if(!warned){warned=true;console.warn('Background animado indisponível; usando PNG:',error.message);}
    return null;
  }finally{
    if(temp)await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});
    busy=false;
  }
}
module.exports={backgroundId,assetPath,isWebp,animateProfile};
