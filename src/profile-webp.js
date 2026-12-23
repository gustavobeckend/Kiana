'use strict';
const {spawn}=require('node:child_process');
const {readFile,writeFile,access}=require('node:fs/promises');
const path=require('node:path');
const {constants}=require('node:fs');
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
const nativeDecoder=path.join(__dirname,'..','tools','profile-webp-decode');
async function streamWebp(src,png,output,w,h,env,timeout=90000,{portrait=false,format='webp',quality=88}={}){
  const timeline=webpTimeline(await readFile(src));
  let native=false;
  try{await access(nativeDecoder,constants.X_OK);native=true;}catch{}
  const decoder=native?[src]:['-limit','thread','2','-limit','memory','64MiB','-limit','map','128MiB','-limit','disk','2500MiB',src,'-coalesce','-depth','8','rgb:-'];
  let filter,extra=[];
  if(portrait){
    // Use the original composition, with a blurred extension above and below.
    // Blur at low resolution to avoid running a large Gaussian on every frame.
    const height=Math.max(2,Math.round(timeline.height*480/timeline.width/2)*2);
    const feather=Math.max(1,Math.floor(height/6)),mask=path.join(path.dirname(output),'mask.pgm');
    const pixels=Buffer.alloc(480*height);
    for(let y=0;y<height;y++)pixels.fill(Math.min(255,Math.round(255*Math.min(y,height-1-y)/feather)),y*480,(y+1)*480);
    await writeFile(mask,Buffer.concat([Buffer.from('P5\n480 '+height+'\n255\n'),pixels]));
    extra=['-i',mask];
    filter=`[0:v]split[base][front];[base]scale=96:120:force_original_aspect_ratio=increase,crop=96:120,gblur=sigma=4.8,eq=brightness=-0.065,scale=480:600[back];[front]scale=480:${height},format=rgb24[fg];[2:v]format=gray[mask];[fg][mask]alphamerge[sharp];[back][sharp]overlay=(W-w)/2:(H-h)/2[scene];[scene]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[bg];`;
  }else filter=`[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[bg];`;
  filter+=`[1:v]scale=${w}:${h},format=rgba[card];[bg][card]overlay=0:0:format=auto`;
  const input=['-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-filter_complex_threads','2','-f','rawvideo','-pixel_format',native?'rgba':'rgb24','-video_size',timeline.width+'x'+timeline.height,'-framerate','10','-i','pipe:0','-i',png,...extra];
  const command=native?nativeDecoder:'magick';
  const started=Date.now();
  if(format==='gif'){
    // One global palette, sampled across the whole animation. Per-frame palettes
    // make GIFs much larger and introduce flicker; sample before scaling/compositing.
    const palette=path.join(path.dirname(output),'palette.png');
    const step=Math.max(1,Math.floor(timeline.frames.length/24));
    const sampled=`[0:v]select='not(mod(n,${step}))'[sample];`+filter.replace('[0:v]','[sample]');
    await processPair(command,decoder,[...input,'-filter_complex',sampled+',palettegen=stats_mode=full[out]','-map','[out]','-frames:v','1','-update','1',palette],env,timeout);
    const palIndex=portrait?3:2;
    filter+=`[sceneout];[sceneout][${palIndex}:v]paletteuse=dither=none[out]`;
    input.push('-i',palette);
  }else filter+=',format=yuv420p[out]';
  const encoder=[...input,'-filter_complex',filter,'-map','[out]','-an','-frames:v',String(timeline.frames.length),...(format==='gif'?['-c:v','gif','-loop','0']:['-c:v','libwebp_anim','-quality',String(quality),'-compression_level','1','-threads','2','-loop','0']),output];
  await processPair(command,decoder,encoder,env,Math.max(1000,timeout-(Date.now()-started)));
  const bytes=await readFile(output);
  return format==='gif'?restoreGifTimeline(bytes,timeline):restoreTimeline(bytes,timeline);
}
module.exports={webpTimeline,restoreTimeline,restoreGifTimeline,streamWebp};
