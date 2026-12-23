'use strict';
const {spareResources,renderQueue}=require('./render-queue');
const {animationIdle}=require('./profile-backgrounds');
const {count}=require('./performance');
// Only recently requested profiles qualify. No guild-wide scans, no synthetic XP,
// and never store member snapshots: factories read current data when invoked.
class ProfilePrewarmer{
  constructor({clock=Date.now,canWork=()=>spareResources()&&animationIdle()&&!renderQueue.active&&!renderQueue.pending.length,mode=process.env.PROFILE_PREWARM||'overlay',windowMs=600000,idleMs=90000,cooldown=120000,maxEntries=16}={}){
    this.clock=clock;this.canWork=canWork;this.mode=mode;this.windowMs=windowMs;this.idleMs=idleMs;this.cooldown=cooldown;this.maxEntries=maxEntries;this.entries=new Map();this.lastWork=-Infinity;this.lastRequest=-Infinity;this.busy=false;
  }
  note(key,factory){
    if(this.mode==='0')return;
    const now=this.clock(),old=this.entries.get(key);
    this.lastRequest=now;
    this.entries.delete(key);
    this.entries.set(key,{factory,last:now,hits:old&&now-old.last<this.windowMs?old.hits+1:1,warmed:false});
    while(this.entries.size>this.maxEntries)this.entries.delete(this.entries.keys().next().value);
  }
  async tick(){
    const now=this.clock();
    for(const [key,item] of this.entries)if(now-item.last>this.windowMs)this.entries.delete(key);
    if(this.mode==='0'||this.busy||now-this.lastWork<this.cooldown||now-this.lastRequest<this.idleMs||!this.canWork())return false;
    const candidate=[...this.entries.values()].filter(e=>e.hits>=3&&!e.warmed).sort((a,b)=>b.hits-a.hits||b.last-a.last)[0];
    if(!candidate)return false;
    candidate.warmed=true;this.busy=true;this.lastWork=now;
    try{await candidate.factory(this.mode==='full'?'full':'overlay');count('profilePrewarm');return true;}
    catch{return false;}finally{this.busy=false;}
  }
  start(){
    const timer=setInterval(()=>{void this.tick();},30000);timer.unref();return ()=>clearInterval(timer);
  }
}
const profilePrewarmer=new ProfilePrewarmer();
module.exports={ProfilePrewarmer,profilePrewarmer};
