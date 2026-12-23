'use strict';
const {count}=require('./performance');
// Bounded LRU; expired entries are removed on access, no background timers.
class ProfileCache {
  constructor(maxBytes,maxEntries=64,ttl=300000,clock=Date.now){
    this.maxBytes=maxBytes;this.maxEntries=maxEntries;this.ttl=ttl;this.clock=clock;
    this.items=new Map();this.bytes=0;this.pending=new Map();
  }
  delete(key){const old=this.items.get(key);if(old){this.bytes-=old.size;this.items.delete(key);}}
  get(key){
    const e=this.items.get(key);if(!e)return undefined;
    if(e.until<=this.clock()){this.delete(key);return undefined;}
    this.items.delete(key);this.items.set(key,e);return e.value;
  }
  set(key,value,size=Buffer.isBuffer(value)?value.length:Buffer.byteLength(String(value)),ttl=this.ttl){
    this.delete(key);if(size>this.maxBytes)return;
    this.items.set(key,{value,size,until:this.clock()+ttl});this.bytes+=size;
    while(this.bytes>this.maxBytes||this.items.size>this.maxEntries)this.delete(this.items.keys().next().value);
  }
  async load(key,loader,{cacheIf=()=>true,ttl=this.ttl,maxPending=16}={}){
    const existing=this.get(key);if(existing!==undefined){count("cacheHit");return existing;}
    if(this.pending.has(key)){count("cacheCoalesced");return this.pending.get(key);}
    count("cacheMiss");
    if(this.pending.size>=maxPending)return null;
    const promise=Promise.resolve().then(loader).then(value=>{
      if(cacheIf(value))this.set(key,value,undefined,value===null?Math.min(ttl,30000):ttl);
      return value;
    }).finally(()=>this.pending.delete(key));
    this.pending.set(key,promise);return promise;
  }
}
module.exports={ProfileCache};
