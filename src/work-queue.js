'use strict';
// Bounded FIFO. Jobs that have not started can expire without interrupting active jobs.
class WorkQueue{
  constructor({concurrency=1,maxPending=4,waitMs=45000,onOverflow=()=>null}={}){
    this.concurrency=concurrency;this.maxPending=maxPending;this.waitMs=waitMs;this.onOverflow=onOverflow;
    this.pending=[];this.active=0;
  }
  run(fn,key){
    if(this.pending.length>=this.maxPending)return Promise.resolve().then(this.onOverflow);
    return new Promise((resolve,reject)=>{
      const item={fn,key,resolve,reject};
      this.pending.push(item);
      if(this.waitMs>0){item.timer=setTimeout(()=>{
        const i=this.pending.indexOf(item);if(i<0)return;
        this.pending.splice(i,1);Promise.resolve().then(this.onOverflow).then(resolve,reject);
      },this.waitMs);}
      this.drain();
    });
  }
  drain(){
    while(this.active<this.concurrency&&this.pending.length){
      const i=this.pending.findIndex(item=>item.key===undefined||!this.activeKeys?.has(item.key));
      if(i<0)return;
      const item=this.pending.splice(i,1)[0];clearTimeout(item.timer);
      this.active++;this.activeKeys??=new Set();if(item.key!==undefined)this.activeKeys.add(item.key);
      Promise.resolve().then(item.fn).then(item.resolve,item.reject).finally(()=>{
        this.active--;this.activeKeys.delete(item.key);this.drain();
      });
    }
  }
}
module.exports={WorkQueue};
