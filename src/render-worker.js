'use strict';
const {parentPort}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path');
let init,fontBuffers;
parentPort.on('message',async({id,svg})=>{
  try{
    const {initWasm,Resvg}=require('@resvg/resvg-wasm');
    init??=initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
    await init;
    fontBuffers??=['DejaVuSans.ttf','DejaVuSans-Bold.ttf'].map(name=>fs.readFileSync(require.resolve('dejavu-fonts-ttf/ttf/'+name)))
      .concat(['Inter-Bold.ttf','Inter-Black.ttf'].map(name=>fs.readFileSync(path.join(__dirname,'..','assets','fonts',name))));
    const renderer=new Resvg(svg,{font:{fontBuffers,defaultFontFamily:'DejaVu Sans'}});
    let image;
    try{
      image=renderer.render();
      const png=Uint8Array.from(image.asPng());
      parentPort.postMessage({id,png},[png.buffer]);
    }finally{image?.free();renderer.free();}
  }catch(error){parentPort.postMessage({id,error:error.message});}
});
