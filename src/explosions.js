'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
function explosionFile(dir=path.join(__dirname,'..','assets','explosions')){
  try {
    const files=fs.readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&/\.(gif|png|webp|jpe?g)$/i.test(f.name)).map(f=>f.name).filter(name=>fs.statSync(path.join(dir,name)).size<=8*1024*1024);
    if(!files.length)return null;
    const name=files[randomInt(files.length)];
    return {attachment:path.join(dir,name),name};
  }catch{return null;}
}
module.exports={explosionFile};
