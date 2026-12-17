'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {progress}=require('./levels');
const MESSAGE_XP=3, VOICE_XP=5, MINUTE=60000;
function activityStats(data,id) {
  const entry=data?.[id]||{};
  const messages=entry.messages||0, voiceMs=entry.voiceMs||0;
  return {messages,voiceMs,xp:Math.floor(entry.earnedXp??(messages*MESSAGE_XP+Math.floor(voiceMs/MINUTE)*VOICE_XP))};
}
function activityRanking(data,mode='xp') {
  return Object.keys(data||{}).map(id=>({id,...activityStats(data,id)}))
    .filter(e=>mode==='call'?e.voiceMs>0:mode==='messages'?e.messages>0:e.messages>0||e.voiceMs>0)
    .sort((a,b)=>(mode==='call'?b.voiceMs-a.voiceMs:mode==='messages'?b.messages-a.messages:b.xp-a.xp||b.voiceMs-a.voiceMs||b.messages-a.messages)||a.id.localeCompare(b.id));
}
function voiceTime(ms) {
  const min=Math.floor(ms/MINUTE), h=Math.floor(min/60);
  return h ? h+'h '+String(min%60).padStart(2,'0')+'min' : min+'min';
}
class Activity {
  constructor(file=path.join(__dirname,'..','data','activity.json'),clock=Date.now,options={}) {
    this.config=options.config||(()=>({}));this.isEnabled=options.isEnabled||(()=>true);this.onLevelUp=options.onLevelUp;
    this.file=file;this.clock=clock;this.data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};this.sessions=new Map();this.dirty=false;if(!this.data.__global){const g=this.data.__global={};for(const [id,rows] of Object.entries(this.data)){if(id==='__global')continue;for(const [u,e] of Object.entries(rows)){const p=g[u]??={messages:0,voiceMs:0};p.messages+=e.messages||0;p.voiceMs+=e.voiceMs||0;}}this.dirty=true;this.flush();}
  }
  globalData(){return this.data.__global;}
  guildData(guildId){return this.data[guildId]||{};}
  add(guildId,userId,messages=0,voiceMs=0,channelId=null,member=null){
    if((!messages&&!voiceMs)||!this.isEnabled(guildId))return;
    const guild=this.data[guildId]??=(Object.create(null));
    const entry=guild[userId]??={messages:0,voiceMs:0};
    const before=activityStats(guild,userId);before.progress=progress(before.xp);
    const cfg=this.config(guildId),blocked=(cfg.xpExcluded||[]).includes(channelId)||(cfg.xpExcluded||[]).includes(member?.guild?.channels?.cache?.get(channelId)?.parentId);const boost=Math.max(1,...Object.entries(cfg.xpBoosts||{}).filter(([id])=>member?.roles?.cache?.has(id)).map(([,v])=>Number(v)||1));if(!blocked){const g=this.data.__global[userId]??={messages:0,voiceMs:0};g.messages+=messages;g.voiceMs+=voiceMs;if(cfg.xpMessageRate===undefined&&cfg.xpVoiceRate===undefined&&entry.earnedXp===undefined&&!Object.keys(cfg.xpBoosts||{}).length&&!cfg.xpExcluded?.length){}else{entry.earnedXp??=before.xp;entry.earnedXp+=(messages*(cfg.xpMessageRate??MESSAGE_XP)+voiceMs/MINUTE*(cfg.xpVoiceRate??VOICE_XP))*boost;}}else entry.earnedXp??=before.xp;entry.messages+=messages;entry.voiceMs+=voiceMs;this.dirty=true;
    const after=activityStats(guild,userId);after.progress=progress(after.xp);
    if(after.progress.level>before.progress.level&&this.onLevelUp){
      // Só em cruzamentos reais de XP, nunca ao carregar dados antigos.
      try{Promise.resolve(this.onLevelUp({guildId,userId,before,after,channelId})).catch(error=>console.error('Falha ao anunciar nível:',error.message));}catch(error){console.error('Falha ao anunciar nível:',error.message);}
    }
  }
  message(message){
    if(!message.guild||!message.author||message.author.bot||message.webhookId||message.system)return;
    this.add(message.guild.id,message.author.id,1,0,message.channelId||message.channel?.id||null,message.member);
  }
  settle(key,now){
    const s=this.sessions.get(key);if(!s)return;
    this.add(s.guildId,s.userId,0,Math.max(0,now-s.since),s.channelId,s.member);s.since=now;
  }
  voice(state,now=this.clock()){
    const guild=state.guild,userId=state.id,key=guild.id+':'+userId;
    this.settle(key,now);this.sessions.delete(key);
    if(this.isEnabled(guild.id)&&guild.available!==false&&state.channelId&&state.channelId!==guild.afkChannelId&&state.member?.user&&!state.member.user.bot){
      this.sessions.set(key,{guildId:guild.id,userId,shardId:guild.shardId,channelId:state.channelId,member:state.member,since:now});
    }
  }
  tick(now=this.clock()){for(const key of this.sessions.keys())this.settle(key,now);}
  pauseShard(shardId,now=this.clock()){
    for(const [key,s] of this.sessions)if(s.shardId===shardId){this.settle(key,now);this.sessions.delete(key);}
  }
  pauseGuild(guildId,now=this.clock()){
    for(const [key,s] of this.sessions)if(s.guildId===guildId){this.settle(key,now);this.sessions.delete(key);}
  }
  syncGuild(guild,now=this.clock()){
    this.pauseGuild(guild.id,now);
    if(this.isEnabled(guild.id)&&guild.available!==false)for(const state of guild.voiceStates.cache.values())this.voice(state,now);
  }
  reset(guildId,userId,now=this.clock()){
    this.tick(now);
    // Sessões em andamento recomeçam a contar exatamente no momento do reset.
    for(const s of this.sessions.values())if(s.guildId===guildId&&(!userId||s.userId===userId))s.since=now;
    if(userId){if(this.data[guildId])delete this.data[guildId][userId];}else delete this.data[guildId];
    this.dirty=true;this.flush();
  }
  flush(){
    if(!this.dirty)return;
    fs.mkdirSync(path.dirname(this.file),{recursive:true});
    const temp=this.file+'.tmp';
    fs.writeFileSync(temp,JSON.stringify(this.data),{mode:0o600});fs.renameSync(temp,this.file);this.dirty=false;
  }
}
module.exports={Activity,activityStats,activityRanking,voiceTime,MESSAGE_XP,VOICE_XP};
