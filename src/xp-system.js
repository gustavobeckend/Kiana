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
function levelPayload(config,userId,before,after,avatarUrl){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const p=after.progress;
  const filled=Math.floor(p.ratio*16);
  const bar='█'.repeat(filled)+'░'.repeat(16-filled);
  return {content:'<@'+userId+'>',embeds:[{title:t('Parabéns! Você subiu de nível!'),color:0xf16b9f,
    ...(avatarUrl?{thumbnail:{url:avatarUrl}}:{}),
    fields:[
      {name:t('Nível anterior'),value:fmt(before.progress.level),inline:true},
      {name:t('Novo nível'),value:fmt(p.level),inline:true},
      {name:t('XP total'),value:fmt(after.xp)+' XP',inline:true},
      {name:t('Mensagens'),value:fmt(after.messages),inline:true},
      {name:t('Tempo em call'),value:voiceTime(after.voiceMs),inline:true},
      {name:t('Próximo nível')+' '+fmt(p.level+1),value:'`'+bar+'` '+Math.floor(p.ratio*100)+'%\n'+fmt(p.current)+' / '+fmt(p.required)+' XP\n'+t('XP restante')+': '+fmt(p.remaining)}
    ]}],allowedMentions:{parse:[],users:[userId]}};
}
async function announceLevel(client,store,event){
  const config=store.get(event.guildId);
  if(!xpEnabled(config))return false;
  const guild=client.guilds.cache.get(event.guildId),channel=levelChannel(guild,config.xpChannelId);
  if(!channel)return false;
  const user=guild.members?.cache?.get(event.userId)||client.users?.cache?.get(event.userId);
  let avatarUrl;
  try{avatarUrl=user?.displayAvatarURL({extension:'png',forceStatic:true,size:128});}catch{}
  await channel.send(levelPayload(config,event.userId,event.before,event.after,avatarUrl));return true;
}
module.exports={xpEnabled,levelChannel,levelPayload,announceLevel};
