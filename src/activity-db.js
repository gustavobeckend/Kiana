'use strict';
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
// SQLite is built into Node 22+, including Termux's current nodejs package.
class ActivityDB {
  constructor(file){
    this.file=file.replace(/\.json$/i,'')+'.sqlite';
    fs.mkdirSync(path.dirname(this.file),{recursive:true});
    // The legacy JSON is retained untouched as a backup.
    if(!fs.existsSync(this.file))fs.closeSync(fs.openSync(this.file,'a',0o600));
    this.db=new DatabaseSync(this.file);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS activity (
        guild TEXT NOT NULL, user TEXT NOT NULL, messages INTEGER NOT NULL,
        voice_ms INTEGER NOT NULL, earned_xp REAL, xp INTEGER NOT NULL,
        PRIMARY KEY(guild,user)
      );
      CREATE INDEX IF NOT EXISTS activity_xp ON activity(guild,xp DESC,voice_ms DESC,messages DESC,user);
      CREATE INDEX IF NOT EXISTS activity_messages ON activity(guild,messages DESC,user);
      CREATE INDEX IF NOT EXISTS activity_voice ON activity(guild,voice_ms DESC,user);
      CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT);
    `);
    this.upsert=this.db.prepare('INSERT INTO activity VALUES (?,?,?,?,?,?) ON CONFLICT(guild,user) DO UPDATE SET messages=excluded.messages,voice_ms=excluded.voice_ms,earned_xp=excluded.earned_xp,xp=excluded.xp');
    this.remove=this.db.prepare('DELETE FROM activity WHERE guild=? AND user=?');
    this.removeGuild=this.db.prepare('DELETE FROM activity WHERE guild=?');
    if(!this.db.prepare("SELECT 1 FROM metadata WHERE key='initialized'").get()){
      const legacy=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
      // Match the original migration for installations without a global ledger.
      if(!legacy.__global){
        const g=legacy.__global={};
        for(const [id,rows] of Object.entries(legacy)){
          if(id==='__global')continue;
          for(const [u,e] of Object.entries(rows)){
            const p=g[u]??={messages:0,voiceMs:0};
            p.messages+=e.messages||0;p.voiceMs+=e.voiceMs||0;
          }
        }
      }
      this.transaction(()=>{
        for(const [guild,rows] of Object.entries(legacy))for(const [user,e] of Object.entries(rows))this.write(guild,user,e);
        this.db.prepare("INSERT INTO metadata VALUES ('initialized','1')").run();
      });
    }
  }
  transaction(fn){
    this.db.exec('BEGIN IMMEDIATE');
    try{fn();this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  write(guild,user,e){
    if(!e){this.remove.run(guild,user);return;}
    const messages=e.messages||0,voice=e.voiceMs||0,earned=e.earnedXp??null;
    this.upsert.run(guild,user,messages,voice,earned,Math.floor(earned??(messages*3+Math.floor(voice/60000)*5)));
  }
  load(){
    const result=Object.create(null);result.__global=Object.create(null);
    for(const row of this.db.prepare('SELECT * FROM activity').iterate()){
      const guild=result[row.guild]??=Object.create(null);
      guild[row.user]={messages:row.messages,voiceMs:row.voice_ms,...(row.earned_xp===null?{}:{earnedXp:row.earned_xp})};
    }
    return result;
  }
  flush(data,changes,resets){
    this.transaction(()=>{
      for(const guild of resets)this.removeGuild.run(guild);
      for(const [guild,users] of changes)for(const user of users)this.write(guild,user,data[guild]?.[user]);
    });
  }
  close(){this.db.close();}
}
module.exports={ActivityDB};
