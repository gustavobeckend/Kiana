'use strict';
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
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
function processPair(magickArgs,ffmpegArgs,env,timeout){
  return new Promise((resolve,reject)=>{
    let error='',settled=false;
    const decoder=spawn('magick',magickArgs,{stdio:['ignore','pipe','pipe'],env});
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
async function streamWebp(src,png,output,w,h,env,timeout=90000){
  const timeline=webpTimeline(await readFile(src));
  const decoder=['-limit','thread','2','-limit','memory','64MiB','-limit','map','128MiB','-limit','disk','1024MiB',src,'-coalesce','-depth','8','rgb:-'];
  // The static overlay is scaled once, then reused by the framesync filter.
  const filter=`[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[bg];[1:v]scale=${w}:${h},format=rgba[card];[bg][card]overlay=0:0:format=auto,format=yuv420p[out]`;
  const encoder=['-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-filter_complex_threads','2','-f','rawvideo','-pixel_format','rgb24','-video_size',timeline.width+'x'+timeline.height,'-framerate','10','-i','pipe:0','-i',png,'-filter_complex',filter,'-map','[out]','-an','-c:v','libwebp_anim','-quality','88','-compression_level','2','-threads','2','-loop','0',output];
  await processPair(decoder,encoder,env,timeout);
  return restoreTimeline(await readFile(output),timeline);
}
module.exports={webpTimeline,restoreTimeline,streamWebp};
