'use strict';
// Run on the actual hosting phone to compare the same native pipeline with and
// without the exact raw-frame cache. All temporary files are removed.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {frames}=require('../src/profile-frames');
const {streamWebp,webpTimeline,decoderFor}=require('../src/profile-webp');
const {framePolicy,policyKey,chooseMethod}=require('../src/frame-policy');
const {DiskCache,frameDisk}=require('../src/disk-cache');
const {pngFromSvg}=require('../src/leaderboard-card');
(async()=>{
  const args=process.argv.slice(2),apply=args.includes('--apply'),portrait=!args.includes('--landscape');
  const positional=args.filter(a=>!a.startsWith('--'));
  const id=positional[0]||'level10',format=positional[1]||'gif';
  if(!frames.some(f=>f[0]===id)||!['gif','webp'].includes(format))throw Error('Uso: node tools/benchmark-profile-cache.js [id] [gif|webp] [--apply] [--landscape]');
  const root=apply?path.dirname(frameDisk.directory):os.tmpdir();
  if(apply){if(!frameDisk.maxBytes)throw Error('Cache de frames desativado (PROFILE_FRAME_CACHE_MB=0)');await fs.mkdir(root,{recursive:true,mode:0o700});}
  const dir=await fs.mkdtemp(path.join(root,'kiana-benchmark-'));
  try{
    const source=path.join(__dirname,'..','assets','profile-backgrounds',id+'.webp'),overlay=path.join(dir,'overlay.png');
    const input=webpTimeline(await fs.readFile(source));
    console.log(JSON.stringify({background:id,format,frames:input.frames.length,durationMs:input.frames.reduce((sum,f)=>sum+f.duration,0)}));
    // The benchmark uses at most 384 MiB, just like the default runtime cache.
    const cache=new DiskCache(path.join(dir,'raw'),{maxBytes:frameDisk.maxBytes,minFree:frameDisk.minFree});
    await fs.writeFile(overlay,await pngFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="#111424" opacity=".27"/><text x="20" y="40" font-size="32" fill="white">Kiana</text></svg>'));
    let baseline;const direct=[],warm=[];let cold=null;
    for(const [label,frameCache] of [['sem cache',null],['cache frio',cache],['cache quente',cache],...(apply?[['sem cache 2',null],['cache quente 2',cache]]:format==='webp'?[['cache quente 2',cache]]:[])]){
      const start=performance.now();let mode='direct';
      const result=await streamWebp(source,overlay,path.join(dir,'out.'+format),320,portrait?400:176,{...process.env,MAGICK_TEMPORARY_PATH:dir},90000,{portrait,format,frameCache,forceFrameCache:true,onFrameCache:value=>{mode=value;}});
      const ms=Math.round(performance.now()-start);
      if(!frameCache&&mode==='direct')direct.push(ms);else if(mode==='cold')cold=ms;else if(mode==='warm')warm.push(ms);
      baseline??=result;
      console.log(JSON.stringify({label,ms,bytes:result.length,identical:baseline.equals(result),mode}));
      if(!baseline.equals(result))throw Error('Saída divergente');
    }
    const method=apply?await framePolicy.calibrate(await policyKey(await decoderFor(source),format,portrait),direct,cold,warm):chooseMethod(direct,cold,warm);
    console.log(JSON.stringify({recommended:method,applied:apply,format,portrait,direct,cold,warm}));
  }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
