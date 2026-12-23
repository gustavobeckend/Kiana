'use strict';
const path=require('node:path');
const {frames}=require('../src/profile-frames');
const {preparePortrait}=require('../src/profile-webp');
const ids=process.argv.slice(2);
(async()=>{
  for(const id of ids)if(!frames.some(f=>f[0]===id))throw Error('Fundo desconhecido: '+id);
  for(const [id] of frames){
    if(ids.length&&!ids.includes(id))continue;
    try{
      await preparePortrait(path.join(__dirname,'..','assets','profile-backgrounds',id+'.webp'),path.join(__dirname,'..','data','profile-prepared',id+'.webp'));
      console.log('Preparado:',id);
    }catch(error){console.error('Usando original:',id,error.message);process.exitCode=1;}
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
