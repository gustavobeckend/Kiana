'use strict';
const {ChannelType,PermissionFlagsBits:P}=require('discord.js');
const {translator,locale}=require('./i18n');
const {voiceTime}=require('./activity');
function xpEnabled(config){return config?.xpEnabled===true;}
function levelChannel(guild,id){
  const channel=guild?.channels.cache.get(id);
  if(!channel||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type)||!guild.members.me)return null;
  return channel.permissionsFor(guild.members.me)?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks])?channel:null;
}
function messageLevelChannel(guild,id){
  const c=guild?.channels.cache.get(id);
  if(!c||!guild.members.me)return null;
  if(c.isThread?.()){
    return !c.archived&&!c.locked&&c.permissionsFor(guild.members.me)?.has([P.ViewChannel,P.SendMessagesInThreads,P.EmbedLinks])?c:null;
  }
  // Inclui chats de canais de voz quando suportados pelo Discord.
  if(c.type===ChannelType.GuildVoice||c.type===ChannelType.GuildStageVoice)
    return c.isTextBased?.()&&c.permissionsFor(guild.members.me)?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks])?c:null;
  return levelChannel(guild,id);
}
function announcementChannel(guild,config,id){
  return messageLevelChannel(guild,id)||levelChannel(guild,config.xpChannelId);
}
function rewardFields(t,granted){
  const fields=[];
  for(let i=0;i<granted.length;i+=35)fields.push({name:t(granted.length===1?'Cargo recebido':'Cargos recebidos'),value:granted.slice(i,i+35).map(id=>'<@&'+id+'>').join(', ')});
  return fields;
}
function levelPayload(config,userId,before,after,avatarUrl,granted=[],coins=''){
  const custom=config.xpCustom;if(custom?.enabled){const vars={member:'<@'+userId+'>',level:after.progress.level,previous:before.progress.level,xp:after.xp,messages:after.messages,voice:voiceTime(after.voiceMs),roles:granted.map(id=>'<@&'+id+'>').join(', ')};const fill=s=>String(s||'').replace(/\{(member|level|previous|xp|messages|voice|roles)\}/g,(_,k)=>String(vars[k]));const p={allowedMentions:{parse:[],users:[userId]}};if(custom.mode==='text')p.content=fill(custom.text).slice(0,2000);else{p.embeds=[{title:fill(custom.title).slice(0,256),description:fill(custom.text).slice(0,4096),color:parseInt(custom.color.slice(1),16),...(custom.avatar&&avatarUrl?{thumbnail:{url:avatarUrl}}:{}),...(custom.image?{image:{url:custom.image}}:{})}];if(custom.image&&process.env.DUALITY_PATH&&process.env.DUALITY_URL)require(require('node:path').resolve(process.env.DUALITY_PATH,'server.js')).prepareMedia(p);}return p;}
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const p=after.progress;
  const filled=Math.floor(p.ratio*16);
  const bar='█'.repeat(filled)+'░'.repeat(16-filled);
  return {content:'<@'+userId+'>',embeds:[{title:t(granted.length?'Parabéns! Você alcançou uma nova patente!':'Parabéns! Você subiu de nível!'),color:0xf16b9f,
    ...(avatarUrl?{thumbnail:{url:avatarUrl}}:{}),
    fields:[
      {name:t('Nível anterior'),value:fmt(before.progress.level),inline:true},
      {name:t('Novo nível'),value:fmt(p.level),inline:true},
      {name:t('XP total'),value:fmt(after.xp)+' XP',inline:true},
      {name:t('Mensagens'),value:fmt(after.messages),inline:true},
      {name:t('Tempo em call'),value:voiceTime(after.voiceMs),inline:true},
      ...(coins?[{name:t('Mimos'),value:coins,inline:true}]:[]),
      ...rewardFields(t,granted),
      {name:t('Próximo nível')+' '+fmt(p.level+1),value:'`'+bar+'` '+Math.floor(p.ratio*100)+'%\n'+fmt(p.current)+' / '+fmt(p.required)+' XP\n'+t('XP restante')+': '+fmt(p.remaining)}
    ]}],allowedMentions:{parse:[],users:[userId]}};
}
async function announceLevel(client,store,event,rewards){
  let config=store.get(event.guildId);
  if(!xpEnabled(config))return false;
  const guild=client.guilds.cache.get(event.guildId);
  if(!guild)return false;
  const member=guild.members?.cache?.get(event.userId)||guild.voiceStates?.cache?.get(event.userId)?.member;
  const granted=rewards&&member?await rewards.check(member,{level:event.after.progress.level,wait:true}):[];
  config=store.get(event.guildId);
  if(!xpEnabled(config))return false;
  const channel=config.xpCustom?.enabled?levelChannel(guild,config.xpChannelId):granted.length?announcementChannel(guild,config,event.channelId):levelChannel(guild,config.xpChannelId);
  if(!channel)return false;
  const user=member||client.users?.cache?.get(event.userId);
  let avatarUrl;
  try{avatarUrl=user?.displayAvatarURL({extension:'png',forceStatic:true,size:128});}catch{}
  const payload=levelPayload(config,event.userId,event.before,event.after,avatarUrl,granted,event.coins);
  try{await channel.send(payload);}catch(error){
    const fallback=levelChannel(guild,config.xpChannelId);
    if(!fallback||fallback.id===channel.id)throw error;
    await fallback.send(payload);
  }
  return true;
}
async function announceReward(store,member,granted,channelId){
  if(!granted.length)return false;
  const config=store.get(member.guild.id);
  if(!xpEnabled(config))return false;
  const channel=announcementChannel(member.guild,config,channelId);
  if(!channel)return false;
  const t=translator(config),avatar=member.displayAvatarURL?.({extension:'png',forceStatic:true,size:128});
  const payload={content:'<@'+member.id+'>',embeds:[{title:t('Parabéns! Você alcançou uma nova patente!'),color:0xf16b9f,
    ...(avatar?{thumbnail:{url:avatar}}:{}),fields:rewardFields(t,granted)}],allowedMentions:{parse:[],users:[member.id]}};
  try{await channel.send(payload);}catch(error){
    const fallback=levelChannel(member.guild,config.xpChannelId);
    if(!fallback||fallback.id===channel.id)throw error;
    await fallback.send(payload);
  }
  return true;
}
module.exports={xpEnabled,levelChannel,messageLevelChannel,announcementChannel,levelPayload,announceLevel,announceReward};
