'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {assetPath,backgroundId,portraitLayout}=require('./profile-backgrounds');
const {fingerprint}=require('./profile-webp');
let revision;
function rendererVersion(){
  if(revision)return revision;
  revision=(async()=>{
    const hash=createHash('sha256');
    for(const file of ['profile-card.js','profile-frames.js','profile-backgrounds.js','profile-webp.js','render-worker.js','leaderboard-card.js','render-fingerprint.js','i18n.js','levels.js'])
      hash.update(await fs.promises.readFile(path.join(__dirname,file)));
    for(const file of ['@resvg/resvg-wasm/index_bg.wasm','dejavu-fonts-ttf/ttf/DejaVuSans.ttf','dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'])
      hash.update(await fs.promises.readFile(require.resolve(file)));
    return hash.digest('hex');
  })().catch(error=>{revision=null;throw error;});
  return revision;
}
async function renderFingerprint(data,animated){
  const parts=[await rendererVersion()];
  if(animated){
    const src=assetPath(backgroundId(data));
    try{parts.push(await fingerprint(src));}catch{parts.push('missing');}
    const native=path.join(__dirname,'..','tools','profile-webp-decode');
    try{const st=await fs.promises.stat(native);parts.push(st.size,st.mtimeMs);}catch{parts.push('magick');}
    parts.push(process.env.PROFILE_STREAM_WEBP,process.env.PROFILE_PREPARED);
    if(portraitLayout(data.layout)&&process.env.PROFILE_PREPARED==='1'){
      try{parts.push(await fingerprint(path.join(__dirname,'..','data','profile-prepared',backgroundId(data)+'.webp')));}catch{parts.push('no-prepared');}
    }
  }
  return parts;
}
module.exports={renderFingerprint,rendererVersion};
