'use strict';
const {Worker}=require('node:worker_threads');
const path=require('node:path');
class RenderQueue{
  constructor({maxPending=8,timeout=30000}={}){
    this.maxPending=maxPending;this.timeout=timeout;this.pending=[];this.current=null;this.worker=null;this.id=0;
  }
  render(svg){
    if(this.pending.length>=this.maxPending)return Promise.reject(Error('Fila de renderização cheia'));
    return new Promise((resolve,reject)=>{this.pending.push({id:++this.id,svg,resolve,reject});this.next();});
  }
  next(){
    if(this.current||!this.pending.length)return;
    const job=this.current=this.pending.shift();
    if(!this.worker){
      const worker=new Worker(path.join(__dirname,'render-worker.js'));
      this.worker=worker;
      worker.on('message',result=>{if(this.worker===worker&&result.id===this.current?.id)this.finish(result.error?Error(result.error):null,result.png);});
      worker.on('error',error=>{if(this.worker===worker)this.fail(error);});
      worker.on('exit',code=>{if(this.worker===worker)this.fail(Error('Render worker encerrou: '+code));});
    }
    this.worker.ref();
    job.timer=setTimeout(()=>this.fail(Error('Tempo limite de rasterização')),this.timeout);
    try{this.worker.postMessage({id:job.id,svg:job.svg});}catch(error){this.fail(error);}
  }
  fail(error){
    const worker=this.worker;this.worker=null;
    if(worker)void worker.terminate().catch(()=>{});
    this.finish(error);
  }
  finish(error,png){
    const job=this.current;this.current=null;
    if(job){clearTimeout(job.timer);if(error)job.reject(error);else job.resolve(Buffer.from(png.buffer,png.byteOffset,png.byteLength));}
    this.worker?.unref();
    this.next();
  }
}
const renderQueue=new RenderQueue();
module.exports={RenderQueue,renderQueue};
