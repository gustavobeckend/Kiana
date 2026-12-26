'use strict';
const {ActivityDB}=require('./activity-db');
const path = require('node:path');
const {progress}=require('./levels');
const MESSAGE_XP=3, VOICE_XP=5, MINUTE=60000;
// Mensagens seguidas contam no total, mas só uma a cada intervalo dá XP.
const MESSAGE_COOLDOWN=30000;
function activityStats(data,id) {
  const entry=data?.[id]||{};
  const messages=entry.messages||0, voiceMs=entry.voiceMs||0;
  return {messages,voiceMs,xp:Math.floor(entry.earnedXp??(messages*MESSAGE_XP+Math.floor(voiceMs/MINUTE)*VOICE_XP))};
}
// Cache only data owned by Activity, and invalidate it on every mutation.
const tracked=new WeakMap(),rankCache=new WeakMap();
function track(data){if(!tracked.has(data))tracked.set(data,new Map());return data;}
function invalidate(data){tracked.get(data)?.clear();rankCache.get(data)?.clear();}
function compare(mode,a,b){return (mode==='call'?b.voiceMs-a.voiceMs:mode==='messages'?b.messages-a.messages:b.xp-a.xp||b.voiceMs-a.voiceMs||b.messages-a.messages)||a.id.localeCompare(b.id);}
function included(e,mode){return mode==='call'?e.voiceMs>0:mode==='messages'?e.messages>0:e.messages>0||e.voiceMs>0;}
function activityRanking(data,mode='xp') {
  const cache=data&&tracked.get(data);
  if(cache?.has(mode))return cache.get(mode).rows;
  const rows=Object.keys(data||{}).map(id=>({id,...activityStats(data,id)}))
    .filter(e=>included(e,mode)).sort((a,b)=>compare(mode,a,b));
  if(cache)cache.set(mode,{rows,positions:new Map(rows.map((row,i)=>[row.id,i+1]))});
  return rows;
}
function activityRank(data,id,mode='xp'){
  const cache=data&&tracked.get(data);
  if(cache?.has(mode))return cache.get(mode).positions.get(id)||0;
  const key=mode+":"+id;
  const singles=cache?(rankCache.get(data)||new Map()):null;
  if(singles?.has(key))return singles.get(key);
  const target={id,...activityStats(data,id)};
  if(!included(target,mode))return 0;
  // A single profile needs only a linear scan, not a full sort.
  let place=1;
  for(const user of Object.keys(data||{})){
    if(user===id)continue;
    const row={id:user,...activityStats(data,user)};
    if(included(row,mode)&&compare(mode,row,target)<0)place++;
  }
  if(singles){if(singles.size>=256)singles.delete(singles.keys().next().value);singles.set(key,place);rankCache.set(data,singles);}
  return place;
}
function voiceTime(ms) {
  const min=Math.floor(ms/MINUTE), h=Math.floor(min/60);
  return h ? h+'h '+String(min%60).padStart(2,'0')+'min' : min+'min';
}
class Activity {
  constructor(file=path.join(__dirname,'..','data','activity.json'),clock=Date.now,options={}) {
    this.config=options.config||(()=>({}));this.isEnabled=options.isEnabled||(()=>true);this.onLevelUp=options.onLevelUp;this.boost=options.boost||(()=>1);
    this.file=file;this.clock=clock;this.storage=new ActivityDB(file);this.data=this.storage.load();
    this.sessions=new Map();this.lastMessage=new Map();this.changes=new Map();this.resets=new Set();this.dirty=false;
    for(const rows of Object.values(this.data))track(rows);
  }
  globalData(){return this.data.__global;}
  guildData(guildId){return this.data[guildId]||{};}
  mark(guildId,userId){
    const users=this.changes.get(guildId)||new Set();users.add(userId);this.changes.set(guildId,users);
    if(this.data[guildId])invalidate(this.data[guildId]);this.dirty=true;
  }
  add(guildId,userId,messages=0,voiceMs=0,channelId=null,member=null,earns=true){
    if((!messages&&!voiceMs)||!this.isEnabled(guildId))return;
    const guild=track(this.data[guildId]??=(Object.create(null)));
    const entry=guild[userId]??={messages:0,voiceMs:0};
    const before=activityStats(guild,userId);before.progress=progress(before.xp);
    const cfg=this.config(guildId),blocked=(cfg.xpExcluded||[]).includes(channelId)||(cfg.xpExcluded||[]).includes(member?.guild?.channels?.cache?.get(channelId)?.parentId);const power=this.boost(guildId,userId),boost=power*Math.max(1,...Object.entries(cfg.xpBoosts||{}).filter(([id])=>member?.roles?.cache?.has(id)).map(([,v])=>Number(v)||1));if(!blocked){const g=this.data.__global[userId]??={messages:0,voiceMs:0};const known=g.earnedXp??(earns?undefined:activityStats(this.data.__global,userId).xp);
      g.messages+=messages;g.voiceMs+=voiceMs;if(known!==undefined)g.earnedXp=known+(earns?messages*MESSAGE_XP+voiceMs/MINUTE*VOICE_XP:0);this.mark("__global",userId);
      if(!earns)entry.earnedXp??=before.xp;else if(cfg.xpMessageRate===undefined&&cfg.xpVoiceRate===undefined&&entry.earnedXp===undefined&&!Object.keys(cfg.xpBoosts||{}).length&&!cfg.xpExcluded?.length&&power===1){}else{entry.earnedXp??=before.xp;entry.earnedXp+=(messages*(cfg.xpMessageRate??MESSAGE_XP)+voiceMs/MINUTE*(cfg.xpVoiceRate??VOICE_XP))*boost;}}else entry.earnedXp??=before.xp;entry.messages+=messages;entry.voiceMs+=voiceMs;this.mark(guildId,userId);
    const after=activityStats(guild,userId);after.progress=progress(after.xp);
    if(after.progress.level>before.progress.level&&this.onLevelUp){
      // Só em cruzamentos reais de XP, nunca ao carregar dados antigos.
      try{Promise.resolve(this.onLevelUp({guildId,userId,before,after,channelId})).catch(error=>console.error('Falha ao anunciar nível:',error.message));}catch(error){console.error('Falha ao anunciar nível:',error.message);}
    }
  }
  message(message){
    if(!message.guild||!message.author||message.author.bot||message.webhookId||message.system)return;
    const key=message.guild.id+':'+message.author.id,now=this.clock(),earns=!(now-this.lastMessage.get(key)<MESSAGE_COOLDOWN);
    if(earns)this.lastMessage.set(key,now);
    this.add(message.guild.id,message.author.id,1,0,message.channelId||message.channel?.id||null,message.member,earns);
  }
  // Sozinho na call o tempo conta, mas não dá XP.
  accompanied(s){for(const other of this.sessions.values())if(other!==s&&other.guildId===s.guildId&&other.channelId===s.channelId)return true;return false;}
  // Antes de alguém entrar ou sair, fecha a conta de quem está na call com a companhia que tinha até aqui.
  settleChannel(guildId,channelId,now){for(const [key,s] of this.sessions)if(s.guildId===guildId&&s.channelId===channelId)this.settle(key,now);}
  settle(key,now){
    const s=this.sessions.get(key);if(!s)return;
    this.add(s.guildId,s.userId,0,Math.max(0,now-s.since),s.channelId,s.member,this.accompanied(s));s.since=now;
  }
  voice(state,now=this.clock()){
    const guild=state.guild,userId=state.id,key=guild.id+':'+userId;
    const from=this.sessions.get(key)?.channelId;
    for(const id of new Set([from,state.channelId]))if(id)this.settleChannel(guild.id,id,now);
    this.sessions.delete(key);
    if(this.isEnabled(guild.id)&&guild.available!==false&&state.channelId&&state.channelId!==guild.afkChannelId&&state.member?.user&&!state.member.user.bot){
      this.sessions.set(key,{guildId:guild.id,userId,shardId:guild.shardId,channelId:state.channelId,member:state.member,since:now});
    }
  }
  tick(now=this.clock()){for(const key of this.sessions.keys())this.settle(key,now);}
  pause(match,now){
    const keys=[...this.sessions].filter(([,s])=>match(s)).map(([key])=>key);
    for(const key of keys)this.settle(key,now);
    for(const key of keys)this.sessions.delete(key);
  }
  pauseShard(shardId,now=this.clock()){
    this.pause(s=>s.shardId===shardId,now);
  }
  pauseGuild(guildId,now=this.clock()){
    this.pause(s=>s.guildId===guildId,now);
  }
  syncGuild(guild,now=this.clock()){
    this.pauseGuild(guild.id,now);
    if(this.isEnabled(guild.id)&&guild.available!==false)for(const state of guild.voiceStates.cache.values())this.voice(state,now);
  }
  reset(guildId,userId,now=this.clock()){
    this.tick(now);
    // Sessões em andamento recomeçam a contar exatamente no momento do reset.
    for(const s of this.sessions.values())if(s.guildId===guildId&&(!userId||s.userId===userId))s.since=now;
    if(userId){if(this.data[guildId])delete this.data[guildId][userId];this.mark(guildId,userId);}else{if(this.data[guildId])invalidate(this.data[guildId]);delete this.data[guildId];this.changes.delete(guildId);this.resets.add(guildId);}
    this.dirty=true;this.flush();
  }
  flush(){
    const now=this.clock();for(const [key,at] of this.lastMessage)if(now-at>=MESSAGE_COOLDOWN)this.lastMessage.delete(key);
    if(!this.dirty)return;
    this.storage.flush(this.data,this.changes,this.resets);
    this.changes.clear();this.resets.clear();this.dirty=false;
  }
  close(){this.flush();this.storage.close();}
}
module.exports={Activity,activityStats,activityRanking,activityRank,voiceTime,MESSAGE_XP,VOICE_XP,MESSAGE_COOLDOWN};
