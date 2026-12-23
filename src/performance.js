'use strict';
const {monitorEventLoopDelay,performance}=require('node:perf_hooks');
const metrics=new Map();
function metric(name){let value=metrics.get(name);if(!value){value={count:0,totalMs:0,maxMs:0,failures:0};metrics.set(name,value);}return value;}
function count(name){metric(name).count++;}
async function timed(name,fn){
  const start=performance.now();let failed=false;
  try{return await fn();}catch(error){failed=true;throw error;}finally{const m=metric(name),elapsed=performance.now()-start;m.count++;if(failed)m.failures++;m.totalMs+=elapsed;m.maxMs=Math.max(m.maxMs,elapsed);}
}
function monitor({interval=60000,log=console.log,warn=console.warn}={}){
  let histogram,timer;
  function stop(){clearInterval(timer);histogram?.disable();}
  function failed(error){
    // Telemetry is optional: an unsupported metric or failing output must
    // never become an uncaught exception in the bot's event loop.
    try{stop();}catch{}
    try{warn('[Performance] Monitor desativado: '+String(error?.message||error));}catch{}
  }
  try{
    histogram=monitorEventLoopDelay({resolution:20});histogram.enable();
    const getElu=typeof performance.eventLoopUtilization==='function'?()=>performance.eventLoopUtilization():()=>null;
    let cpu=process.cpuUsage(),start=performance.now(),elu=getElu();
    timer=setInterval(()=>{
      try{
        const next=process.cpuUsage(),now=performance.now(),nextElu=getElu();
        const cpuPercent=(next.user+next.system-cpu.user-cpu.system)/(Math.max(1,now-start)*10);
        const memory=process.memoryUsage();
        const operations=Object.fromEntries([...metrics].map(([key,m])=>[key,{count:m.count,averageMs:Math.round(m.totalMs/Math.max(1,m.count)),maxMs:Math.round(m.maxMs),failures:m.failures}]));
        const utilization=nextElu&&elu?performance.eventLoopUtilization(nextElu,elu).utilization:null;
        log(JSON.stringify({event:'performance',rssMb:Math.round(memory.rss/1048576),heapMb:Math.round(memory.heapUsed/1048576),cpuPercent:Math.round(cpuPercent*10)/10,eventLoopP95Ms:Math.round(histogram.percentile(95)/1e6),eventLoopMaxMs:Math.round(histogram.max/1e6),eventLoopUtilization:utilization,operations}));
        metrics.clear();histogram.reset();cpu=next;start=now;elu=nextElu;
      }catch(error){failed(error);}
    },interval);
    timer.unref();
  }catch(error){failed(error);}
  return stop;
}
module.exports={monitor,timed,count};
