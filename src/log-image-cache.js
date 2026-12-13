'use strict';
const {downloadImage,imageType,MAX_IMAGE_BYTES}=require('./log-card');
const TTL=15*60*1000,MAX_BYTES=32*1024*1024,MAX_ENTRIES=64,MAX_PENDING=3,MAX_IMAGES=4;
function imageAttachments(message){
  const items=[...(message.attachments?.values()||[])];
  // Images in Discord-hosted embeds can also be recovered. Never fetch
  // arbitrary third-party image URLs.
  for(const embed of message.embeds||[]){
    for(const img of [embed.image,embed.thumbnail]){
      if(!img?.url)continue;
      const url=img.url,proxyURL=img.proxyURL||img.proxy_url;
      try{
        const u=new URL(url);
        if(!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)||u.protocol!=='https:')continue;
        const name=decodeURIComponent(u.pathname.split('/').pop()||'imagem');
        items.push({url,proxyURL,name,size:0});
      }catch{}
    }
  }
  const seen=new Set();
  return items.filter(a=>{
    if(!imageType(a)||a.size>MAX_IMAGE_BYTES||!a.url||seen.has(a.url))return false;
    seen.add(a.url);return true;
  }).slice(0,MAX_IMAGES);
}
class LogImageCache{
  constructor({download=downloadImage,clock=Date.now}={}){
    this.download=download;this.clock=clock;this.entries=new Map();this.pending=0;this.bytes=0;
  }
  remove(key){
    const e=this.entries.get(key);if(!e)return;
    this.entries.delete(key);this.bytes-=e.bytes;
  }
  prune(){
    const now=this.clock();
    for(const [key,e] of this.entries)if(now>=e.expires)this.remove(key);
    while(this.bytes>MAX_BYTES||this.entries.size>MAX_ENTRIES)this.remove(this.entries.keys().next().value);
  }
  remember(message){
    this.prune();
    const id=message.id;
    if(!id)return;
    const attachments=imageAttachments(message);
    if(!message.partial){const urls=new Set(attachments.map(a=>a.url));for(const [key,e] of this.entries)if(key.startsWith(id+':')&&!urls.has(e.attachment.url))this.remove(key);}
    for(const a of attachments){
      const key=id+':'+a.url;
      if(this.entries.has(key)||this.pending>=MAX_PENDING)continue;
      const e={attachment:a,expires:this.clock()+TTL,bytes:0,promise:null};
      this.entries.set(key,e);this.pending++;
      e.promise=Promise.resolve().then(()=>this.download(a)).catch(()=>null).then(image=>{
        if(this.entries.get(key)===e){
          if(image){e.bytes=image.buffer.length;this.bytes+=e.bytes;}else this.remove(key);
          this.prune();
        }
        return image;
      }).finally(()=>{this.pending--;});
      this.prune();
    }
  }
  available(message){
    this.prune();
    const items=imageAttachments(message),seen=new Set(items.map(a=>a.url));
    for(const [key,e] of this.entries){
      if(key.startsWith(message.id+':')&&!seen.has(e.attachment.url)){items.push(e.attachment);seen.add(e.attachment.url);}
    }
    return items.slice(0,MAX_IMAGES);
  }
  async recover(message){
    const result=[];
    // Limit simultaneous requests: no unbounded downloads on bulk deletion.
    for(const a of this.available(message)){
      const key=message.id+':'+a.url;
      const e=this.entries.get(key);
      const image=(e?await e.promise:null)||await this.download(a);
      this.remove(key);
      if(image)result.push(image);
    }
    this.forget(message.id);
    return result;
  }
  forget(id){
    for(const key of this.entries.keys())if(key.startsWith(id+':'))this.remove(key);
  }
}
module.exports={LogImageCache,imageAttachments,TTL,MAX_BYTES,MAX_IMAGES};
