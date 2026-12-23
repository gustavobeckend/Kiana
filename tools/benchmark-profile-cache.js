'use strict';
// Run on the actual hosting phone to compare the same native pipeline with and
// without the exact raw-frame cache. All temporary files are removed.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {frames}=require('../src/profile-frames');
const {streamWebp,webpTimeline}=require('../src/profile-webp');
const {DiskCache}=require('../src/disk-cache');
const {pngFromSvg}=require('../src/leaderboard-card');
(async()=>{
  const id=process.argv[2]||'level10',format=process.argv[3]||'gif';
  if(!frames.some(f=>f[0]===id)||!['gif','webp'].includes(format))throw Error('Uso: node tools/benchmark-profile-cache.js [id] [gif|webp]');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kiana-benchmark-'));
  try{
    const source=path.join(__dirname,'..','assets','profile-backgrounds',id+'.webp'),overlay=path.join(dir,'overlay.png');
    const input=webpTimeline(await fs.readFile(source));
    console.log(JSON.stringify({background:id,format,frames:input.frames.length,durationMs:input.frames.reduce((sum,f)=>sum+f.duration,0)}));
    // The benchmark uses at most 384 MiB, just like the default runtime cache.
    const cache=new DiskCache(path.join(dir,'raw'),{maxBytes:384*1024**2,minFree:512*1024**2});
    await fs.writeFile(overlay,await pngFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600"><rect width="480" height="600" fill="#111424" opacity=".27"/><text x="20" y="40" font-size="32" fill="white">Kiana</text></svg>'));
    let baseline;
    for(const [label,frameCache] of [['sem cache',null],['cache frio',cache],['cache quente',cache],...(format==='webp'?[['cache quente 2',cache]]:[])]){
      const start=performance.now();
      const result=await streamWebp(source,overlay,path.join(dir,'out.'+format),320,400,process.env,90000,{portrait:true,format,frameCache});
      baseline??=result;
      console.log(JSON.stringify({label,ms:Math.round(performance.now()-start),bytes:result.length,identical:baseline.equals(result)}));
      if(!baseline.equals(result))throw Error('Saída divergente');
    }
  }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
