'use strict';
const {Worker}=require('node:worker_threads');
const path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {ProfileCache}=require('./profile-cache');
const {count}=require('./performance');
function spareResources(){
  const cpus=os.availableParallelism?.()||os.cpus().length;
  return cpus>=4&&os.loadavg()[0]<cpus*0.85&&os.freemem()>=512*1024*1024&&process.memoryUsage().rss<320*1024*1024;
}
class RenderQueue{
  constructor({maxPending=8,timeout=30000,maxWorkers=2,canScale=spareResources,idleMs=90000}={}){
    this.maxPending=maxPending;this.timeout=timeout;this.maxWorkers=Math.max(1,Math.min(2,Math.floor(maxWorkers)));this.canScale=canScale;this.idleMs=idleMs;
    this.pending=[];this.workers=new Set();this.id=0;
    this.cache=new ProfileCache(8*1024*1024,32,120000);
  }
  get current(){return [...this.workers].find(slot=>slot.job)?.job||null;}
  get active(){return [...this.workers].filter(slot=>slot.job).length;}
  render(svg){
    const key=createHash('sha256').update(svg).digest('hex');
    return this.cache.load(key,()=>this.enqueue(svg),{cacheIf:Buffer.isBuffer,maxPending:this.maxPending+this.maxWorkers}).then(result=>{
      if(!result)throw Error('Fila de renderização cheia');return result;
    });
  }
  enqueue(svg){
    if(this.pending.length>=this.maxPending)return Promise.reject(Error('Fila de renderização cheia'));
    return new Promise((resolve,reject)=>{this.pending.push({id:++this.id,svg,resolve,reject});this.next();});
  }
  create(){
    const worker=new Worker(path.join(__dirname,'render-worker.js'));
    const slot={worker,job:null,idleTimer:null};this.workers.add(slot);
    worker.on('message',result=>{if(this.workers.has(slot)&&result.id===slot.job?.id)this.finish(slot,result.error?Error(result.error):null,result.png);});
    worker.on('error',error=>this.fail(slot,error));
    worker.on('exit',code=>this.fail(slot,Error('Render worker encerrou: '+code)));
    worker.unref();return slot;
  }
  next(){
    while(this.pending.length){
      let slot=[...this.workers].find(s=>!s.job);
      if(!slot){
        if(this.workers.size>=this.maxWorkers||(this.workers.size&&!this.canScale()))return;
        try{slot=this.create();}catch(error){this.pending.shift().reject(error);continue;}
      }
      clearTimeout(slot.idleTimer);
      const job=slot.job=this.pending.shift();
      slot.worker.ref();
      job.timer=setTimeout(()=>this.fail(slot,Error('Tempo limite de rasterização')),this.timeout);
      try{slot.worker.postMessage({id:job.id,svg:job.svg});}catch(error){this.fail(slot,error);}
    }
  }
  fail(slot,error){
    if(!this.workers.delete(slot))return;
    clearTimeout(slot.idleTimer);clearTimeout(slot.job?.timer);
    slot.job?.reject(error);
    void slot.worker.terminate().catch(()=>{});
    this.next();
  }
  finish(slot,error,png){
    const job=slot.job;slot.job=null;
    if(job){clearTimeout(job.timer);if(error)job.reject(error);else job.resolve(Buffer.from(png.buffer,png.byteOffset,png.byteLength));}
    slot.worker.unref();
    this.next();
    if(!slot.job&&this.workers.size>1){
      slot.idleTimer=setTimeout(()=>{
        if(!slot.job&&this.workers.size>1&&this.workers.delete(slot)){void slot.worker.terminate().catch(()=>{});count('workerReleased');}
      },this.idleMs);slot.idleTimer.unref();
    }
  }
}
const requested=Number(process.env.KIANA_RENDER_WORKERS??2);
const renderQueue=new RenderQueue({maxWorkers:Number.isFinite(requested)?requested:2});
module.exports={RenderQueue,renderQueue,spareResources};
