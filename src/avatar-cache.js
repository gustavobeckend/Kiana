'use strict';
const {ProfileCache}=require('./profile-cache');
const {count}=require('./performance');
// URLs include Discord's avatar hash; revalidate the same URL when it ages.
// Keep stale metadata only in this bounded in-memory cache, not on disk.
class AvatarCache{
  constructor({clock=Date.now,ttl=15*60000,staleTtl=86400000,fetcher=(...args)=>fetch(...args)}={}){
    this.clock=clock;this.ttl=ttl;this.cache=new ProfileCache(8*1024*1024,128,staleTtl,clock);this.fetcher=fetcher;this.pending=new Map();
  }
  async get(url){
    try{const u=new URL(url);if(u.protocol!=='https:'||u.hostname!=='cdn.discordapp.com'||u.username||u.password)return null;}catch{return null;}
    const previous=this.cache.get(url),now=this.clock();
    if(previous?.freshUntil>now){count('avatarHit');return previous.data;}
    if(this.pending.has(url))return this.pending.get(url);
    if(this.pending.size>=12)return previous?.data||null;
    const promise=this.load(url,previous).finally(()=>this.pending.delete(url));
    this.pending.set(url,promise);return promise;
  }
  async load(url,previous){
    const headers={};
    if(previous?.etag)headers['If-None-Match']=previous.etag;
    else if(previous?.modified)headers['If-Modified-Since']=previous.modified;
    let entry;
    try{
      const response=await this.fetcher(url,{signal:AbortSignal.timeout(5000),redirect:'error',headers});
      if(response.status===403||response.status===404)previous=null;
      if(response.status===304&&previous?.data){entry={...previous,freshUntil:this.clock()+this.ttl};count('avatarRevalidated');}
      else{
        if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png')||Number(response.headers.get('content-length'))>1024000){
          await response.body?.cancel().catch(()=>{});throw Error('Avatar inválido');
        }
        let total=0;const chunks=[];
        for await(const chunk of response.body){total+=chunk.length;if(total>1024000)throw Error('Avatar grande');chunks.push(chunk);}
        const png=Buffer.concat(chunks,total);
        if(png.length<8||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Avatar PNG inválido');
        entry={data:'data:image/png;base64,'+png.toString('base64'),etag:response.headers.get('etag'),modified:response.headers.get('last-modified'),freshUntil:this.clock()+this.ttl};
        count('avatarDownload');
      }
    }catch{entry={...(previous||{data:null}),freshUntil:this.clock()+30000};}
    this.cache.set(url,entry,Buffer.byteLength(entry.data||'')+256);
    return entry.data;
  }
}
const avatarCache=new AvatarCache();
module.exports={AvatarCache,avatarCache};
