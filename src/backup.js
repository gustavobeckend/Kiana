'use strict';
// Cópias dos dados da Kiana e do site em data/backup/AAAA-MM-DD, e a volta delas quando um arquivo aparece quebrado ao ligar.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const FILES=['guilds.json','embed-manager.json','leaderboards.json','economy.sqlite','activity.sqlite'];
const EVERY=6*3600000,DAYS=7,SPARE=50*1024*1024;
const isDay=name=>/^\d{4}-\d{2}-\d{2}$/.test(name),isBank=file=>file.endsWith('.sqlite');
const days=root=>fs.existsSync(root)?fs.readdirSync(root).filter(isDay).sort():[];
const free=dir=>{const s=fs.statfsSync(dir);return s.bavail*s.bsize;};
const NOT_A_DATABASE=[11,26]; // SQLITE_CORRUPT e SQLITE_NOTADB
// Só o conteúdo ruim conta como quebrado. Não conseguir ler (permissão, banco ocupado) é outro erro e segue adiante.
function broken(file){
  if(!fs.statSync(file).size)return true;
  if(!isBank(file)){
    const text=fs.readFileSync(file,'utf8');
    try{const value=JSON.parse(text);return !value||typeof value!=='object';}catch{return true;}
  }
  let db;
  try{db=new DatabaseSync(file);return db.prepare('PRAGMA quick_check(1)').get().quick_check!=='ok';}
  catch(error){if(NOT_A_DATABASE.includes(error.errcode&255))return true;throw error;}
  finally{db?.close();}
}
function copy(from,to){
  if(isBank(from)){
    // Cópia coerente mesmo com o banco em uso, já com o que ainda está no diário (-wal).
    const db=new DatabaseSync(from);
    try{db.exec('PRAGMA busy_timeout=5000');db.prepare('VACUUM INTO ?').run(to);}finally{db.close();}
  }else fs.copyFileSync(from,to);
  fs.chmodSync(to,0o600);
  const handle=fs.openSync(to,'r+');try{fs.fsyncSync(handle);}finally{fs.closeSync(handle);}
}
// Devolve true quando fez uma cópia nova. As antigas só saem depois que a nova está pronta.
function backup(dir,now=Date.now(),{free:room=free}={}){
  const root=path.join(dir,'backup'),name=new Date(now).toISOString().slice(0,10),target=path.join(root,name),temp=path.join(root,'.tmp');
  const files=FILES.filter(f=>fs.existsSync(path.join(dir,f)));
  if(!files.length)return false;
  const last=fs.statSync(target,{throwIfNoEntry:false});
  if(last&&Math.abs(now-last.mtimeMs)<EVERY)return false;
  const size=files.reduce((n,f)=>n+[f,f+'-wal'].reduce((m,x)=>m+(fs.statSync(path.join(dir,x),{throwIfNoEntry:false})?.size||0),0),0);
  if(room(dir)<size*2+SPARE){console.error('Cópia de segurança adiada: pouco espaço livre no aparelho.');return false;}
  fs.rmSync(temp,{recursive:true,force:true});fs.mkdirSync(temp,{recursive:true,mode:0o700});
  try{
    let good=0;
    for(const file of files){
      const from=path.join(dir,file),to=path.join(temp,file);
      if(!broken(from)){copy(from,to);good++;continue;}
      console.error('Cópia de segurança: '+file+' está quebrado; fica a cópia anterior dele.');
      if(fs.existsSync(path.join(target,file)))fs.copyFileSync(path.join(target,file),to);
    }
    if(!good)return false;
    fs.rmSync(target,{recursive:true,force:true});fs.renameSync(temp,target);fs.utimesSync(target,now/1000,now/1000);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
  for(const old of days(root).slice(0,-DAYS))fs.rmSync(path.join(root,old),{recursive:true,force:true});
  return true;
}
// Roda antes de abrir os dados. Sem cópia boa, o arquivo quebrado fica no lugar: começar vazio apagaria tudo.
function restore(dir,now=Date.now()){
  const root=path.join(dir,'backup');
  for(const file of FILES){
    const at=path.join(dir,file);
    if(!fs.existsSync(at)||!broken(at))continue;
    const from=days(root).reverse().map(day=>path.join(root,day,file)).find(f=>fs.existsSync(f)&&!broken(f));
    if(!from){if(fs.statSync(at).size||!isBank(at))console.error(file+' está quebrado e não há cópia de segurança dele.');continue;}
    const ready=at+'.tmp',kept=at+'.corrupt-'+now;
    fs.copyFileSync(from,ready);fs.renameSync(at,kept);
    if(isBank(at))for(const end of ['-wal','-shm'])if(fs.existsSync(at+end))fs.renameSync(at+end,kept+end);
    fs.renameSync(ready,at);
    console.error(file+' estava quebrado. Voltei a cópia de '+path.basename(path.dirname(from))+' e guardei o original em '+path.basename(kept)+'.');
  }
}
function start(dir){
  const run=()=>{try{backup(dir);}catch(error){console.error('Falha na cópia de segurança:',error.message);}};
  run();const timer=setInterval(run,3600000);timer.unref();return ()=>clearInterval(timer);
}
module.exports={backup,restore,start};
