'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash,randomUUID}=require('node:crypto');
const {frameDisk}=require('./disk-cache');
const {count}=require('./performance');
const TTL=30*86400000;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function policyKey(decoder,format,portrait){
  const binary=path.isAbsolute(decoder.command)?await fs.stat(decoder.command).catch(()=>null):null;
  return hash(['frame-policy-v1',os.hostname(),process.arch,os.release(),decoder.command,decoder.pixel,binary?.size,binary?.mtimeMs,format,portrait]);
}
function average(values){return values.reduce((a,b)=>a+b,0)/values.length;}
function chooseMethod(direct,cold,warm){
  if(!direct.length||!warm.length||!Number.isFinite(cold)||cold<=0||[...direct,...warm].some(n=>!Number.isFinite(n)||n<=0))return 'direct';
  const d=average(direct),w=average(warm);
  // Require a real margin and amortize the extra decoding/write on four renders.
  return w<=d*.85&&cold+3*w<=4*d*.95?'cache':'direct';
}
class FramePolicy{
  constructor(file,{clock=Date.now}={}){
    this.file=file;this.clock=clock;this.records={};this.loading=null;this.writes=Promise.resolve();
  }
  async load(){
    if(!this.loading)this.loading=(async()=>{
      try{
        const data=JSON.parse(await fs.readFile(this.file,'utf8'));
        if(data.version===1&&data.records&&typeof data.records==='object')this.records=data.records;
      }catch{}
    })();
    await this.loading;
  }
  async save(){
    const now=this.clock();
    const entries=Object.entries(this.records).filter(([key,r])=>/^[a-f0-9]{64}$/.test(key)&&r&&now-r.updated<TTL).sort((a,b)=>b[1].updated-a[1].updated).slice(0,24);
    this.records=Object.fromEntries(entries);
    const bytes=JSON.stringify({version:1,records:this.records},(key,value)=>key==='inFlight'?undefined:value);
    const write=async()=>{
      const tmp=this.file+'.'+randomUUID()+'.tmp';
      try{await fs.mkdir(path.dirname(this.file),{recursive:true,mode:0o700});await fs.writeFile(tmp,bytes,{mode:0o600,flag:'wx'});await fs.rename(tmp,this.file);return true;}
      catch{count('framePolicyWriteError');return false;}
      finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
    };
    this.writes=this.writes.then(write,write);return this.writes;
  }
  async plan(key,workload){
    await this.load();
    const now=this.clock();
    let r=this.records[key];
    if(r&&now-r.updated<TTL&&['direct','cache'].includes(r.method))return {method:r.method,trial:false};
    if(!r||now-r.updated>86400000||!Array.isArray(r.direct)||!Array.isArray(r.warm)){
      r=this.records[key]={workload,direct:[],warm:[],cold:null,attempts:0,updated:now};
    }
    // Only compare equivalent backgrounds, layout, size and quality. Other
    // requests continue streaming without generating extra trial renders.
    if(r.workload!==workload||r.inFlight)return {method:'direct',trial:false};
    r.inFlight=true;
    return {method:r.direct.length<2?'direct':'cache',trial:true,record:r};
  }
  async finish(key,plan,mode,ms){
    if(!plan.trial)return;
    const r=plan.record;
    r.inFlight=false;
    if(this.records[key]!==r)return;
    r.updated=this.clock();r.attempts++;
    if(Number.isFinite(ms)&&ms>0){
      if(plan.method==='direct'&&mode==='direct')r.direct.push(ms);
      else if(plan.method==='cache'&&mode==='cold')r.cold=ms;
      else if(plan.method==='cache'&&mode==='warm')r.warm.push(ms);
    }
    if(r.direct.length>=2&&r.cold!==null&&r.warm.length>=1)r.method=chooseMethod(r.direct,r.cold,r.warm);
    // Disk full, missing files, repeated evictions or failures: stop testing.
    else if(r.attempts>=5)r.method='direct';
    if(r.method)count('framePolicy_'+r.method);
    // Never persist a trial lock across restarts.
    delete r.inFlight;
    await this.save();
  }
  async calibrate(key,direct,cold,warm){
    await this.load();
    const method=chooseMethod(direct,cold,warm);
    this.records[key]={method,direct,cold,warm,updated:this.clock()};
    if(!await this.save())throw Error('Não foi possível salvar a calibração');return method;
  }
}
const framePolicy=new FramePolicy(path.join(path.dirname(frameDisk.directory),'frame-policy.json'));
module.exports={FramePolicy,framePolicy,policyKey,chooseMethod,hash};
