'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {count}=require('./performance');
const MiB=1024*1024;
function mbSetting(name,fallback,max){
  const n=Number(process.env[name]??fallback);
  return Number.isFinite(n)&&n>=0?Math.min(max,Math.floor(n))*MiB:fallback*MiB;
}
const root=()=>process.env.KIANA_CACHE_DIR||path.join(__dirname,'..','data','render-cache');
// Local private disposable disk cache. One Kiana process owns its directory.
// Files are atomic and access time is persisted via mtime (idle expiration/LRU).
class DiskCache{
  constructor(directory,{maxBytes=128*MiB,maxEntries=256,ttl=86400000,minFree=256*MiB,clock=Date.now}={}){
    this.directory=directory;this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.ttl=ttl;this.minFree=minFree;this.clock=clock;
    this.pending=new Map();this.writeChain=Promise.resolve();
  }
  filename(key){
    if(!/^[a-f0-9]{64}$/.test(key))throw Error('Chave de cache inválida');
    return path.join(this.directory,key+'.cache');
  }
  async init(){await fs.mkdir(this.directory,{recursive:true,mode:0o700});}
  async discard(key){await fs.rm(this.filename(key),{force:true}).catch(()=>{});}
  async getPath(key,expected){
    if(!this.maxBytes)return null;
    const file=this.filename(key);
    try{
      const st=await fs.lstat(file),now=this.clock();
      if(!st.isFile()||st.size<=0||st.size>this.maxBytes||now-st.mtimeMs>this.ttl||(expected!==undefined&&st.size!==expected)){
        await this.discard(key);return null;
      }
      await fs.utimes(file,now/1000,now/1000).catch(()=>{});
      return file;
    }catch{return null;}
  }
  async get(key){
    const file=await this.getPath(key);
    if(!file)return null;
    try{return await fs.readFile(file);}catch{return null;}
  }
  serialize(fn){
    const promise=this.writeChain.then(fn);
    this.writeChain=promise.catch(()=>{});
    return promise;
  }
  async prune(extra=0,entries=0){
    await this.init();
    const now=this.clock(),items=[];
    for(const name of await fs.readdir(this.directory)){
      const file=path.join(this.directory,name);
      if(!/^[a-f0-9]{64}\.cache$/.test(name)&&!name.endsWith('.partial'))continue;
      try{
        const st=await fs.lstat(file);
        if(!st.isFile())continue;
        if(name.endsWith('.partial')){if(now-st.mtimeMs>3600000)await fs.rm(file,{force:true});continue;}
        if(now-st.mtimeMs>this.ttl||st.size>this.maxBytes){await fs.rm(file,{force:true});continue;}
        items.push({file,bytes:st.size,mtime:st.mtimeMs});
      }catch{}
    }
    items.sort((a,b)=>a.mtime-b.mtime);
    let bytes=items.reduce((sum,i)=>sum+i.bytes,0);
    while(items.length&&(bytes+extra>this.maxBytes||items.length+entries>this.maxEntries)){
      const item=items.shift();await fs.rm(item.file,{force:true});bytes-=item.bytes;
    }
    const free=await fs.statfs(this.directory);
    return bytes+extra<=this.maxBytes&&items.length+entries<=this.maxEntries&&free.bavail*free.bsize>=this.minFree+extra;
  }
  // Producer writes to an exclusive temp file, never exposing a partial frame/card.
  async produce(key,size,producer){
    if(!this.maxBytes||size<=0||size>this.maxBytes)return null;
    const hit=await this.getPath(key,size);if(hit)return hit;
    if(this.pending.has(key))return this.pending.get(key);
    const promise=this.serialize(async()=>{
      const again=await this.getPath(key,size);if(again)return again;
      let tmp;
      try{
        if(!await this.prune(size,1))return null;
        tmp=path.join(this.directory,randomUUID()+'.partial');
        await fs.writeFile(tmp,Buffer.alloc(0),{mode:0o600,flag:'wx'});
        await producer(tmp);
        if((await fs.stat(tmp)).size!==size)throw Error('Tamanho de cache divergente');
        await fs.rename(tmp,this.filename(key));
        const now=this.clock()/1000;await fs.utimes(this.filename(key),now,now).catch(()=>{});
        return this.filename(key);
      }catch{count('diskCacheError');return null;}
      finally{if(tmp)await fs.rm(tmp,{force:true}).catch(()=>{});}
    }).finally(()=>this.pending.delete(key));
    this.pending.set(key,promise);return promise;
  }
  put(key,buffer){return this.produce(key,buffer.length,file=>fs.writeFile(file,buffer));}
}
const cardDisk=new DiskCache(path.join(root(),'cards'),{maxBytes:mbSetting('PROFILE_CARD_CACHE_MB',128,1024)});
const frameDisk=new DiskCache(path.join(root(),'frames'),{maxBytes:mbSetting('PROFILE_FRAME_CACHE_MB',384,2048),maxEntries:8,ttl:7*86400000,minFree:512*MiB});
function startCacheMaintenance(){
  const sweep=()=>{for(const cache of [cardDisk,frameDisk])if(cache.maxBytes)void cache.serialize(()=>cache.prune()).catch(()=>{});};
  sweep();const timer=setInterval(sweep,3600000);timer.unref();return ()=>clearInterval(timer);
}
module.exports={DiskCache,cardDisk,frameDisk,mbSetting,MiB,startCacheMaintenance};
