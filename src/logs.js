'use strict';
const {Events,PermissionFlagsBits:P,ChannelType,AuditLogEvent:A,escapeMarkdown}=require('discord.js');
const {translator,locale}=require('./i18n');
const {renderLog,imagePreview}=require('./log-card');
const RED=0xed4245,GREEN=0x57f287,BLUE=0x5865f2;
const limit=(v,n)=>Array.from(String(v??'')).slice(0,n).join('');
const safe=v=>escapeMarkdown(limit(v,1000));
const stamp=()=>new Date().toISOString();
function logChannel(guild,id){
  if(!id||!guild)return null;
  const c=guild.channels.cache.get(id),me=guild.members.me;
  if(!c||c.type!==ChannelType.GuildText||!me)return null;
  if(c.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel)!==false)return null;
  if(!c.permissionsFor(me)?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks,P.AttachFiles]))return null;
  return c;
}
async function sendLog(guild,store,payload){
  const channel=logChannel(guild,store.get(guild.id).logChannelId);
  if(!channel)return false;
  try{await channel.send({...payload,allowedMentions:{parse:[]}});return true;}
  catch(error){if(payload.files){try{const embeds=payload.embeds?.map(({image,...e})=>e);await channel.send({embeds,allowedMentions:{parse:[]}});return true;}catch{}}
    console.error('Falha ao enviar log:',error.message);return false;}
}
function userEmbed(user,id,color){
  return {color, ...(user?{author:{name:limit('@'+user.username,256),icon_url:user.displayAvatarURL({size:64})}}:{}),footer:{text:'ID: '+(id||user?.id||'?')},timestamp:stamp()};
}
function isBombAudit(entry,botId){
  return entry.action===A.MemberUpdate&&entry.executorId===botId&&entry.reason==='Perlica: bomba aleatória';
}
const auditNames=new Map([
  [A.MemberBanAdd,'Membro banido'],[A.MemberBanRemove,'Banimento removido'],[A.MemberKick,'Membro expulso'],[A.MemberRoleUpdate,'Cargos de membro alterados'],
  [A.MessageDelete,'Exclusão de mensagem por moderação'],[A.MessageBulkDelete,'Exclusão em massa por moderação'],
  [A.MemberPrune,'Limpeza de membros'],[A.MemberMove,'Membro movido de call'],[A.MemberDisconnect,'Membro desconectado da call'],
  [A.ChannelCreate,'Canal criado'],[A.ChannelUpdate,'Canal alterado'],[A.ChannelDelete,'Canal excluído'],
  [A.ChannelOverwriteCreate,'Permissões de canal alteradas'],[A.ChannelOverwriteUpdate,'Permissões de canal alteradas'],[A.ChannelOverwriteDelete,'Permissões de canal alteradas'],
  [A.RoleCreate,'Cargo criado'],[A.RoleUpdate,'Cargo alterado'],[A.RoleDelete,'Cargo excluído'],[A.GuildUpdate,'Servidor alterado']
].filter(([key])=>key!==undefined));
function auditTitle(entry,botId){
  if(isBombAudit(entry,botId))return null;
  if(entry.action===A.MemberUpdate){
    const changes=entry.changes||[];
    const timeout=changes.find(c=>c.key==='communication_disabled_until');
    if(timeout)return timeout.new?'Membro silenciado':'Silenciamento removido';
    if(changes.some(c=>c.key==='mute'))return 'Mute de voz alterado';
    if(changes.some(c=>c.key==='deaf'))return 'Áudio de voz alterado';
    // Apelidos são registrados pelo evento de atualização de membro.
    return null;
  }
  return auditNames.get(entry.action)||null;
}
async function auditLog(entry,guild,store){
  const title=auditTitle(entry,guild.client.user?.id);if(!title)return;
  const cfg=store.get(guild.id),t=translator(cfg);
  if(!logChannel(guild,cfg.logChannelId))return;
  const channelId=entry.extra?.channel?.id||entry.extra?.channelId;
  if(channelId===cfg.logChannelId)return;
  const fields=[];
  const memberAction=[A.MemberUpdate,A.MemberBanAdd,A.MemberBanRemove,A.MemberKick,A.MemberRoleUpdate,A.MessageDelete].includes(entry.action);
  if(entry.targetId)fields.push({name:t('Alvo'),value:memberAction?'<@'+entry.targetId+'>':String(entry.targetId),inline:true});
  if(channelId)fields.push({name:t('Canal de texto'),value:'<#'+channelId+'>',inline:true});
  if(entry.extra?.count)fields.push({name:t('Quantidade'),value:String(entry.extra.count),inline:true});
  if(entry.executorId)fields.push({name:t('Responsável'),value:'<@'+entry.executorId+'>',inline:true});
  if(entry.reason)fields.push({name:t('Motivo'),value:safe(entry.reason)});
  const changed=(entry.changes||[]).map(c=>c.key).filter(Boolean).join(', ');
  if(changed)fields.push({name:t('Alterações'),value:limit(changed,1024)});
  const timeout=(entry.changes||[]).find(c=>c.key==='communication_disabled_until');
  if(timeout?.new){const ms=Date.parse(timeout.new);if(Number.isFinite(ms))fields.push({name:t('Até'),value:'<t:'+Math.floor(ms/1000)+':F>'});}
  await sendLog(guild,store,{embeds:[{...userEmbed(null,entry.targetId,RED),title:t(title),fields}]});
}
async function deleted(message,store){
  const guild=message.guild;if(!guild)return;
  const cfg=store.get(guild.id),channel=logChannel(guild,cfg.logChannelId);
  if(!channel||message.channelId===channel.id||message.author?.bot||message.webhookId||message.system)return;
  const t=translator(cfg);
  const content=message.partial||typeof message.content!=='string'?t('Conteúdo indisponível no cache.'):message.content||t('Sem texto.');
  const attachments=[...(message.attachments?.values()||[])];
  const names=attachments.map(a=>a.name||'attachment');
  const embed={...userEmbed(message.author,message.author?.id,RED),title:t('Mensagem de texto deletada'),description:'**'+t('Canal de texto')+':** <#'+message.channelId+'>\n\n**'+t('Mensagem')+':**\n'+limit(content,2000)+(names.length?'\n\n**'+t('Arquivos anexados')+':**\n'+limit(names.map(s=>safe(s)).join('\n'),1000):''),fields:[{name:'ID',value:message.id}]};
  let file;
  try{
    const preview=await imagePreview(attachments.find(a=>['image/png','image/jpeg'].includes(a.contentType)));
    const png=await renderLog({heading:t('Mensagem de texto deletada'),channel:'#'+(message.channel?.name||message.channelId),name:message.author?.globalName||message.author?.username||t('Desconhecido'),content,attachments:names,preview,date:new Date(message.createdTimestamp||Date.now()).toLocaleString(locale(cfg)),id:message.id});
    if(png.length<=8*1024*1024){file={attachment:png,name:'mensagem.png'};embed.image={url:'attachment://mensagem.png'};}
  }catch(error){console.error('Falha ao recriar mensagem apagada:',error.message);}
  await sendLog(guild,store,{embeds:[embed],...(file?{files:[file]}:{})});
}
function registerLogs(client,store){
  const on=(event,fn)=>client.on(event,(...args)=>{void Promise.resolve().then(()=>fn(...args)).catch(error=>console.error('Falha no evento de log:',error.message));});
  on(Events.VoiceStateUpdate,async(oldState,state)=>{
    if(oldState.channelId===state.channelId||state.member?.user.bot)return;
    const guild=state.guild,cfg=store.get(guild.id);if(!logChannel(guild,cfg.logChannelId))return;
    const t=translator(cfg),id=state.id,user=state.member?.user||oldState.member?.user;
    const title=oldState.channelId&&state.channelId?'Mudou de canal de voz':state.channelId?'Entrou no canal de voz':'Saiu do canal de voz';
    const description='<@'+id+'>\n'+(oldState.channelId?t('De')+': <#'+oldState.channelId+'>\n':'')+(state.channelId?t('Para')+': <#'+state.channelId+'>':'');
    await sendLog(guild,store,{embeds:[{...userEmbed(user,id,GREEN),title:t(title),description}]});
  });
  on(Events.MessageDelete,m=>deleted(m,store));
  on(Events.MessageBulkDelete,async(messages,channel)=>{
    if(!channel.guild)return;
    const cfg=store.get(channel.guild.id);if(!logChannel(channel.guild,cfg.logChannelId)||channel.id===cfg.logChannelId)return;
    const t=translator(cfg),list=[...messages.values()].filter(m=>!m.author?.bot&&!m.webhookId);
    await sendLog(channel.guild,store,{embeds:[{title:t('Mensagens apagadas em massa'),color:RED,description:'<#'+channel.id+'>\n'+list.length+' '+t('mensagens')+'\n'+t('Até 20 mensagens detalhadas por exclusão em massa.'),timestamp:stamp()}]});
    for(const message of list.slice(0,20))await deleted(message,store);
  });
  on(Events.GuildMemberUpdate,async(oldMember,member)=>{
    if(member.user.bot)return;
    const guild=member.guild,cfg=store.get(guild.id);if(!logChannel(guild,cfg.logChannelId))return;
    const t=translator(cfg);
    if(!oldMember.partial&&oldMember.nickname!==member.nickname)await sendLog(guild,store,{embeds:[{...userEmbed(member.user,member.id,GREEN),title:t('Nickname alterado'),fields:[{name:t('Antigo nickname'),value:safe(oldMember.nickname||t('Nenhum apelido'))},{name:t('Novo nickname'),value:safe(member.nickname||t('Nenhum apelido'))}]}]});
    if(!oldMember.partial&&oldMember.avatar!==member.avatar)await avatars(guild,store,oldMember,member);
  });
  on(Events.UserUpdate,async(oldUser,user)=>{
    if(user.bot||oldUser.partial||oldUser.avatar===user.avatar)return;
    for(const guild of client.guilds.cache.values())if(guild.members.cache.has(user.id)&&logChannel(guild,store.get(guild.id).logChannelId))await avatars(guild,store,oldUser,user);
  });
  on(Events.GuildAuditLogEntryCreate,(entry,guild)=>auditLog(entry,guild,store));
}
async function avatars(guild,store,oldUser,user){
  const t=translator(store.get(guild.id));
  const u=user.user||user;
  await sendLog(guild,store,{embeds:[{...userEmbed(u,user.id,BLUE),title:t('Avatar alterado'),description:t('Avatar anterior'),image:{url:oldUser.displayAvatarURL({size:256,extension:'png'})}},{color:BLUE,description:t('Novo avatar'),image:{url:user.displayAvatarURL({size:256,extension:'png'})}}]});
}
module.exports={registerLogs,sendLog,logChannel,isBombAudit,auditTitle,deleted};
