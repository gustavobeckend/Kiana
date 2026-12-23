'use strict';
const {spawn}=require('node:child_process');
const {readFile,writeFile,access,stat,rename,mkdir,mkdtemp,rm,open}=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const {constants}=require('node:fs');
const {frameDisk}=require('./disk-cache');
const {framePolicy,policyKey,hash}=require('./frame-policy');
const {count}=require('./performance');
// Read the canvas and per-frame delays directly from the WebP RIFF container.
function webpTimeline(bytes){
  if(bytes.length<12||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('WebP inválido');
  let width=0,height=0,frames=[];
  for(let p=12;p+8<=bytes.length;){
    const tag=bytes.toString('ascii',p,p+4),size=bytes.readUInt32LE(p+4),start=p+8;
    if(start+size>bytes.length)throw Error('WebP truncado');
    if(tag==='VP8X'&&size>=10){width=bytes.readUIntLE(start+4,3)+1;height=bytes.readUIntLE(start+7,3)+1;}
    if(tag==='ANMF'&&size>=16)frames.push({offset:start+12,duration:bytes.readUIntLE(start+12,3)});
    p=start+size+(size&1);
  }
  if(!width||!height||!frames.length)throw Error('WebP sem animação');
  return {width,height,frames};
}
// FFmpeg gets a constant-rate raw stream. Restore the original per-frame delays
// without re-encoding; libwebp can merge identical adjacent frames.
function restoreTimeline(encoded,source){
  const out=webpTimeline(encoded),original=source.frames;
  let at=0;
  for(const f of out.frames){
    const count=out.frames.length===original.length?1:Math.max(1,Math.round(f.duration/100));
    if(at+count>original.length)throw Error('Duração WebP inconsistente');
    const duration=original.slice(at,at+count).reduce((sum,v)=>sum+v.duration,0);
    encoded.writeUIntLE(Math.min(0xffffff,duration),f.offset,3);at+=count;
  }
  if(at!==original.length)throw Error('Quadros WebP inconsistentes');
  return encoded;
}
function processPair(decoderCommand,decoderArgs,ffmpegArgs,env,timeout){
  return new Promise((resolve,reject)=>{
    let error='',settled=false;
    const decoder=spawn(decoderCommand,decoderArgs,{stdio:['ignore','pipe','pipe'],env});
    const encoder=spawn('ffmpeg',ffmpegArgs,{stdio:['pipe','ignore','pipe'],env});
    const done=(err)=>{if(settled)return;settled=true;clearTimeout(timer);if(err){decoder.kill('SIGKILL');encoder.kill('SIGKILL');reject(err);}else resolve();};
    const timer=setTimeout(()=>done(Error('Tempo limite do compositor')),timeout);timer.unref();
    let decoded=false,encoded=false;
    function close(which,code){if(code!==0)return done(Error(which+' saiu '+code+': '+error.slice(-1000)));if(which==='magick')decoded=true;else encoded=true;if(decoded&&encoded)done();}
    for(const proc of [decoder,encoder]){proc.on('error',done);proc.stderr.on('data',v=>{error=(error+v).slice(-4096);});}
    decoder.stdout.on('error',done);encoder.stdin.on('error',done);
    decoder.stdout.pipe(encoder.stdin);
    decoder.on('close',code=>close('magick',code));encoder.on('close',code=>close('ffmpeg',code));
  });
}
// GIF stores delay in centiseconds in each graphic control extension.
function restoreGifTimeline(encoded,source){
  const frames=[];let p=13,gce=-1;
  if(encoded.length<13||!/^GIF8[79]a$/.test(encoded.toString('ascii',0,6)))throw Error('GIF inválido');
  if(encoded[10]&128)p+=3*(1<<((encoded[10]&7)+1));
  function skipBlocks(){while(p<encoded.length){const n=encoded[p++];if(n===0)return;p+=n;}throw Error('GIF truncado');}
  while(p<encoded.length){
    const tag=encoded[p++];
    if(tag===0x3b)break;
    if(tag===0x21){
      const label=encoded[p++];
      if(label===0xf9){if(encoded[p]!==4||p+5>=encoded.length)throw Error('GIF inválido');gce=p+2;}
      skipBlocks();
    }else if(tag===0x2c){
      if(gce<0||p+9>encoded.length)throw Error('GIF sem duração');
      frames.push(gce);gce=-1;const flags=encoded[p+8];p+=9;
      if(flags&128)p+=3*(1<<((flags&7)+1));
      p++;skipBlocks();
    }else throw Error('GIF inválido');
  }
  if(frames.length!==source.frames.length)throw Error('Quadros GIF inconsistentes');
  frames.forEach((offset,i)=>encoded.writeUInt16LE(Math.max(1,Math.min(65535,Math.round(source.frames[i].duration/10))),offset));
  return encoded;
}
const timelines=new Map(),masks=new Map();
async function sourceTimeline(src){
  const info=await stat(src),key=src+'|'+info.mtimeMs+'|'+info.size;
  if(timelines.has(key))return timelines.get(key);
  const value=webpTimeline(await readFile(src));
  if(timelines.size>=32)timelines.delete(timelines.keys().next().value);
  timelines.set(key,value);return value;
}
function portraitMask(height){
  if(masks.has(height))return masks.get(height);
  const feather=Math.max(1,Math.floor(height/6)),pixels=Buffer.alloc(480*height);
  for(let y=0;y<height;y++)pixels.fill(Math.min(255,Math.round(255*Math.min(y,height-1-y)/feather)),y*480,(y+1)*480);
  const mask=Buffer.concat([Buffer.from('P5\n480 '+height+'\n255\n'),pixels]);
  if(masks.size>=4)masks.delete(masks.keys().next().value);
  masks.set(height,mask);return mask;
}
const nativeDecoder=path.join(__dirname,'..','tools','profile-webp-decode');
// Keep portrait preprocessing outside the request path. Generate from the
// original scene; never use the reduced-FPS web previews for Discord.
function portraitFilter(height,maskInput){
  return `[0:v]split[base][front];[base]scale=96:120:force_original_aspect_ratio=increase,crop=96:120,gblur=sigma=4.8,eq=brightness=-0.065,scale=480:600[back];[front]scale=480:${height},format=rgb24[fg];[${maskInput}:v]format=gray[mask];[fg][mask]alphamerge[sharp];[back][sharp]overlay=(W-w)/2:(H-h)/2[scene];`;
}
async function decoderFor(src){
  try{await access(nativeDecoder,constants.X_OK);return {command:nativeDecoder,args:[src],pixel:'rgba'};}catch{}
  return {command:'magick',args:['-limit','thread','2','-limit','memory','64MiB','-limit','map','128MiB','-limit','disk','2500MiB',src,'-coalesce','-depth','8','rgb:-'],pixel:'rgb24'};
}
const fingerprintCache=new Map();
async function fingerprint(src){
  const st=await stat(src),key=src+'|'+st.size+'|'+st.mtimeMs;
  if(fingerprintCache.has(key))return fingerprintCache.get(key);
  const hash=createHash('sha256').update(await readFile(src)).digest('hex');
  if(fingerprintCache.size>=32)fingerprintCache.delete(fingerprintCache.keys().next().value);
  fingerprintCache.set(key,hash);return hash;
}
async function preparedPortrait(src,output){
  try{
    const meta=JSON.parse(await readFile(output+'.json','utf8'));
    if(meta.version!==1||meta.source!==await fingerprint(src))return null;
    const [original,prepared]=await Promise.all([sourceTimeline(src),sourceTimeline(output)]);
    if(prepared.width!==480||prepared.height!==600||prepared.frames.length!==original.frames.length||prepared.frames.some((f,i)=>f.duration!==original.frames[i].duration))return null;
    return output;
  }catch{return null;}
}
async function preparePortrait(src,output){
  if(await preparedPortrait(src,output))return output;
  const timeline=await sourceTimeline(src),decoder=await decoderFor(src);
  const height=Math.max(2,Math.round(timeline.height*480/timeline.width/2)*2);
  const dir=await mkdtemp(path.join(os.tmpdir(),'kiana-preprocess-'));
  await mkdir(path.dirname(output),{recursive:true});
  const tmp=output+'.tmp.webp',meta=output+'.tmp.json';
  try{
    const mask=path.join(dir,'mask.pgm');
    await writeFile(mask,portraitMask(height));
    const args=['-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-filter_complex_threads','2','-f','rawvideo','-pixel_format',decoder.pixel,'-video_size',timeline.width+'x'+timeline.height,'-framerate','10','-i','pipe:0','-i',mask,'-filter_complex',portraitFilter(height,1)+'[scene]format=bgra[out]','-map','[out]','-an','-frames:v',String(timeline.frames.length),'-c:v','libwebp_anim','-lossless','1','-compression_level','1','-threads','2','-loop','0',tmp];
    await processPair(decoder.command,decoder.args,args,{...process.env,MAGICK_TEMPORARY_PATH:dir},300000);
    const bytes=restoreTimeline(await readFile(tmp),timeline);
    const prepared=webpTimeline(bytes);
    if(bytes.length>64*1024*1024||prepared.frames.length!==timeline.frames.length||prepared.frames.some((f,i)=>f.duration!==timeline.frames[i].duration))throw Error('Pré-processamento não preservou todos os quadros');
    await writeFile(tmp,bytes);
    await writeFile(meta,JSON.stringify({version:1,source:await fingerprint(src)}));
    await rename(tmp,output);await rename(meta,output+'.json');return output;
  }finally{await Promise.all([rm(dir,{recursive:true,force:true}),rm(tmp,{force:true}),rm(meta,{force:true})]);}
}
// Decode once to a bounded, disposable raw file. FFmpeg reads it directly in
// both passes; there is no array of decoded frames in the Node heap.
function runNative(command,args,env,timeout,stdout='ignore'){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:['ignore',stdout,'pipe'],env});
    let error='',finished=false;
    const timer=setTimeout(()=>{child.kill('SIGKILL');},Math.max(1,timeout));timer.unref();
    function done(err){if(finished)return;finished=true;clearTimeout(timer);if(err)reject(err);else resolve();}
    child.stderr.on('data',chunk=>{error=(error+chunk).slice(-4096);});
    child.once('error',done);
    child.once('close',(code,signal)=>done(code===0?null:Error(command+' saiu '+(code??signal)+': '+error.slice(-1000))));
  });
}
const recentlyDecoded=new Map();
async function reusableFrames(src,timeline,decoder,env,timeout,format,cache=frameDisk,{force=false,onMode=()=>{}}={}){
  const bytes=timeline.width*timeline.height*timeline.frames.length*(decoder.pixel==='rgba'?4:3);
  if(!cache||bytes>cache.maxBytes||!cache.maxBytes)return null;
  const key=createHash('sha256').update(JSON.stringify(['frames-v1',await fingerprint(src),decoder.pixel,decoder.command,timeline.width,timeline.height,timeline.frames.length])).digest('hex');
  const existing=await cache.getPath(key,bytes);
  if(existing){count('frameDiskHit');onMode('warm');return existing;}
  const now=Date.now(),recent=recentlyDecoded.get(key);recentlyDecoded.delete(key);recentlyDecoded.set(key,now);
  if(recentlyDecoded.size>32)recentlyDecoded.delete(recentlyDecoded.keys().next().value);
  // GIF needs two passes already. For WebP, only cache on repeat demand.
  if(!force&&format!=='gif'&&(!recent||now-recent>15*60000))return null;
  if(timeout<5000)return null;
  const cached=await cache.produce(key,bytes,async file=>{
    const handle=await open(file,'w');
    try{await runNative(decoder.command,decoder.args,env,Math.min(30000,timeout/2),handle.fd);}
    finally{await handle.close();}
  });
  if(cached){count('frameDiskCreated');onMode('cold');}
  return cached;
}
async function streamWebp(src,png,output,w,h,env,timeout=90000,{portrait=false,format='webp',quality=88,frameCache=undefined,onFrameCache=()=>{},forceFrameCache=false}={}){
  const started=Date.now(),measured=performance.now();
  const timeline=await sourceTimeline(src);
  const decoder=await decoderFor(src);
  let plan,key,mode='direct',cache=frameCache,force=forceFrameCache;
  const setting=process.env.PROFILE_FRAME_CACHE_MODE||'auto';
  if(frameCache===undefined){
    cache=null;
    const size=timeline.width*timeline.height*timeline.frames.length*(decoder.pixel==='rgba'?4:3);
    if(frameDisk.maxBytes>=size&&setting==='on')cache=frameDisk;
    else if(frameDisk.maxBytes>=size&&setting==='auto'&&timeout>=30000){
      try{
        key=await policyKey(decoder,format,portrait);
        plan=await framePolicy.plan(key,hash([await fingerprint(src),w,h,quality]));
        if(plan.method==='cache'){cache=frameDisk;force=true;}
      }catch{}
    }
  }
  try{
    const raw=await reusableFrames(src,timeline,decoder,env,timeout,format,cache,{force,onMode:value=>{mode=value;}}).catch(()=>null);
    const remaining=()=>Math.max(1,timeout-(Date.now()-started));
    let filter,extra=[];
    if(portrait){
      // Use the original composition, with a blurred extension above and below.
      // Blur at low resolution to avoid running a large Gaussian on every frame.
      const height=Math.max(2,Math.round(timeline.height*480/timeline.width/2)*2);
      const mask=path.join(path.dirname(output),'mask.pgm');
      await writeFile(mask,portraitMask(height));
      extra=['-i',mask];
      filter=portraitFilter(height,2)+`[scene]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[bg];`;
    }else filter=`[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[bg];`;
    filter+=`[1:v]scale=${w}:${h},format=rgba[card];[bg][card]overlay=0:0:format=auto`;
    const input=['-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-filter_complex_threads','2','-f','rawvideo','-pixel_format',decoder.pixel,'-video_size',timeline.width+'x'+timeline.height,'-framerate','10','-i',raw||'pipe:0','-i',png,...extra];
    const encode=(args)=>raw?runNative('ffmpeg',args,env,remaining()):processPair(decoder.command,decoder.args,args,env,remaining());
    if(format==='gif'){
      // One global palette, sampled across the whole animation. Per-frame palettes
      // make GIFs much larger and introduce flicker; sample before scaling/compositing.
      const palette=path.join(path.dirname(output),'palette.png');
      const step=Math.max(1,Math.floor(timeline.frames.length/24));
      const sampled=`[0:v]select='not(mod(n,${step}))'[sample];`+filter.replace('[0:v]','[sample]');
      await encode([...input,'-filter_complex',sampled+',palettegen=stats_mode=full[out]','-map','[out]','-frames:v','1','-update','1',palette]);
      const palIndex=portrait?3:2;
      filter+=`[sceneout];[sceneout][${palIndex}:v]paletteuse=dither=none[out]`;
      input.push('-i',palette);
    }else filter+=',format=yuv420p[out]';
    const encoder=[...input,'-filter_complex',filter,'-map','[out]','-an','-frames:v',String(timeline.frames.length),...(format==='gif'?['-c:v','gif','-loop','0']:['-c:v','libwebp_anim','-quality',String(quality),'-compression_level','1','-threads','2','-loop','0']),output];
    await encode(encoder);
    const bytes=await readFile(output);
    const result=format==='gif'?restoreGifTimeline(bytes,timeline):restoreTimeline(bytes,timeline);
    const elapsed=performance.now()-measured;
    onFrameCache(mode);
    if(plan?.trial){await framePolicy.finish(key,plan,mode,elapsed).catch(()=>{});plan=null;}
    return result;
  }finally{
    if(plan?.trial)await framePolicy.finish(key,plan,'failed',NaN).catch(()=>{});
  }
}
module.exports={webpTimeline,restoreTimeline,restoreGifTimeline,streamWebp,preparePortrait,preparedPortrait,fingerprint,reusableFrames,decoderFor};
