'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { defaults } = require('./bombs');
const {trackStats}=require('./stats');
class Store {
  constructor(file = path.join(__dirname, '..', 'data', 'guilds.json')) {
    this.file = file;
    this.data = new Map();
    this.revisions=new Map();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.data = new Map(Object.entries(parsed).map(([id,c])=>[id,trackStats(c)]));
    }
  }
  global(){return this.data.get('__global')||{stats:{},profileCustom:{},profileRep:{},profileRepCooldown:{},marriages:{}};}
  setGlobal(config){return this.set('__global',config);}
  migrateGlobal(activity){
    if(this.data.has('__global'))return;
    const g=this.global(),weights={},pairs=[];
    for(const [id,c] of this.data){
      for(const [u,s] of Object.entries(c.stats||{})){const p=g.stats[u]||{bombs:0,points:0};g.stats[u]={bombs:p.bombs+s.bombs,points:p.points+s.points};}
      for(const [u,v] of Object.entries(c.profileRep||{}))g.profileRep[u]=(g.profileRep[u]||0)+v;
      for(const [u,v] of Object.entries(c.profileRepCooldown||{}))g.profileRepCooldown[u]=Math.max(g.profileRepCooldown[u]||0,v);
      for(const [u,v] of Object.entries(c.profileCustom||{})){const e=activity.guildData(id)[u]||{},w=(e.messages||0)*3+(e.voiceMs||0)/60000*5;if(weights[u]===undefined||w>weights[u]){weights[u]=w;g.profileCustom[u]=v;}}
      for(const [u,v] of Object.entries(c.marriages||{}))if(u<v.partner&&c.marriages[v.partner]?.partner===u)pairs.push([u,v.partner,v.since]);
    }
    pairs.sort((a,b)=>a[2]-b[2]);for(const [u,v,since] of pairs)if(!g.marriages[u]&&!g.marriages[v]){g.marriages[u]={partner:v,since};g.marriages[v]={partner:u,since};}
    this.setGlobal(g);
  }
  get(id) {
    if (!this.data.has(id)) this.set(id, defaults());
    const config = this.data.get(id);
    // Configurações antigas não podem ativar bombas em canais não autorizados.
    if (!Array.isArray(config.channelIds)) return this.set(id, { ...config, enabled: false, channelIds: [] });
    if (config.enabled && !config.channelIds.length) return this.set(id, { ...config, enabled: false });
    return config;
  }
  revision(id){return this.revisions.get(id)||0;}
  set(id, config) {
    this.setMany([[id,config]]);
    return config;
  }
  setMany(entries) {
    entries=[...entries];
    const next = new Map(this.data);
    for(const [id,config] of entries)next.set(id,trackStats(config));
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(Object.fromEntries(next), null, 2), { mode: 0o600 });
    fs.renameSync(temp, this.file);
    this.data = next;
    for(const [id] of entries)this.revisions.set(id,this.revision(id)+1);
  }
}
module.exports = { Store };
