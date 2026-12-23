'use strict';
const {Events,PermissionFlagsBits:P,ChannelType,AuditLogEvent:A,escapeMarkdown}=require('discord.js');
const {translator,locale}=require('./i18n');
const {renderLog,previewData,avatarPreview}=require('./log-card');
const {LogImageCache}=require('./log-image-cache');
const {enabledLog}=require('./log-options');
const {auditChangeFields,categoryTitle}=require('./audit-changes');
const {layoutLog}=require('./log-layout');
const {WorkQueue}=require('./work-queue');
const {count}=require('./performance');
const logQueue=new WorkQueue({concurrency:2,maxPending:256,waitMs:0,onOverflow:()=>{count('logOverflow');console.error('Fila de logs lotada; evento não entregue');return false;}});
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
function sendLog(guild,store,payload,category){
  const cfg=store.get(guild.id);
  if(!enabledLog(cfg,category)||!logChannel(guild,cfg.logChannelId))return Promise.resolve(false);
  return logQueue.run(()=>deliverLog(guild,store,payload,category),guild.id);
}
async function deliverLog(guild,store,payload,category){
  const cfg=store.get(guild.id);
  if(!enabledLog(cfg,category))return false;
  const channel=logChannel(guild,cfg.logChannelId);
  if(!channel)return false;
  let delivered=0;
  try{
    for(const page of layoutLog(payload,cfg,category)){await channel.send(page);delivered++;}
    return true;
  }catch(error){
    if(delivered){console.error('Falha ao enviar continuação do log:',error.message);return false;}
    // If attachment upload fails, retain the event using the same V2 layout.
    if(payload.files){
      try{
        const embeds=payload.embeds?.map(({image,...e})=>e);
        for(const page of layoutLog({embeds},cfg,category))await channel.send(page);return true;
      }catch{}
    }
    // Compatibility fallback for a rejected Components V2 payload.
    if(error.code===50035&&payload.embeds){
      try{
        const embeds=payload.embeds.map(({timestamp,...e},index)=>index===0?{...e,description:(e.description?e.description+'\n\n':'')+'<t:'+Math.floor(Date.now()/1000)+':f>'}:e);
        await channel.send({embeds, ...(payload.files?{files:payload.files}:{}),allowedMentions:{parse:[]}});return true;
      }catch{}
    }
    console.error('Falha ao enviar log:',error.message);return false;
  }
}
function userEmbed(user,id,color){
  return {color, ...(user?{author:{name:limit('@'+user.username,256),icon_url:user.displayAvatarURL({size:64})}}:{}),footer:{text:'ID: '+(id||user?.id||'?')}};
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
  [A.RoleCreate,'Cargo criado'],[A.RoleUpdate,'Cargo alterado'],[A.RoleDelete,'Cargo excluído'],[A.GuildUpdate,'Servidor alterado'],
  [A.InviteCreate,'Convite criado'],[A.InviteUpdate,'Convite alterado'],[A.InviteDelete,'Convite excluído'],
  [A.ThreadCreate,'Tópico criado'],[A.ThreadUpdate,'Tópico alterado'],[A.ThreadDelete,'Tópico excluído'],
  [A.EmojiCreate,'Emoji criado'],[A.EmojiUpdate,'Emoji alterado'],[A.EmojiDelete,'Emoji excluído'],[A.StickerCreate,'Figurinha criada'],[A.StickerUpdate,'Figurinha alterada'],[A.StickerDelete,'Figurinha excluída'],
  [A.MessagePin,'Mensagem fixada'],[A.MessageUnpin,'Mensagem desafixada']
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
const auditGroups=new Map([
  ['ban',[A.MemberBanAdd]],['unban',[A.MemberBanRemove]],['kick',[A.MemberKick,A.MemberPrune]],
  ['voice_mod',[A.MemberMove,A.MemberDisconnect]],['member_roles',[A.MemberRoleUpdate]],
  ['message_delete',[A.MessageDelete]],['message_bulk',[A.MessageBulkDelete]],
  ['channels',[A.ChannelCreate,A.ChannelUpdate,A.ChannelDelete,A.MessagePin,A.MessageUnpin]],
  ['permissions',[A.ChannelOverwriteCreate,A.ChannelOverwriteUpdate,A.ChannelOverwriteDelete]],
  ['roles',[A.RoleCreate,A.RoleUpdate,A.RoleDelete]],['server',[A.GuildUpdate]],
  ['invites',[A.InviteCreate,A.InviteUpdate,A.InviteDelete]],['threads',[A.ThreadCreate,A.ThreadUpdate,A.ThreadDelete]],
  ['expressions',[A.EmojiCreate,A.EmojiUpdate,A.EmojiDelete,A.StickerCreate,A.StickerUpdate,A.StickerDelete]]
].flatMap(([key,actions])=>actions.filter(a=>a!==undefined).map(a=>[a,key])));
function auditCategory(entry){
  if(entry.action===A.MemberUpdate){
    if(entry.changes?.some(c=>c.key==='communication_disabled_until'))return 'timeout';
    if(entry.changes?.some(c=>c.key==='mute'||c.key==='deaf'))return 'voice_mod';
  }
  return auditGroups.get(entry.action);
}
async function auditLog(entry,guild,store){
  const baseTitle=auditTitle(entry,guild.client.user?.id);if(!baseTitle)return;
  const title=categoryTitle(entry,baseTitle,guild);
  const cfg=store.get(guild.id),t=translator(cfg);
  const category=auditCategory(entry);
  if(!enabledLog(cfg,category)||!logChannel(guild,cfg.logChannelId))return;
  const channelId=entry.extra?.channel?.id||entry.extra?.channelId;
  if(channelId===cfg.logChannelId)return;
  const fields=[];
  const memberAction=[A.MemberUpdate,A.MemberBanAdd,A.MemberBanRemove,A.MemberKick,A.MemberRoleUpdate,A.MessageDelete].includes(entry.action);
  if(entry.targetId){
    const targetName=entry.target?.name||entry.changes?.find(c=>c.key==='name')?.new||entry.changes?.find(c=>c.key==='name')?.old;
    const channelAction=[A.ChannelCreate,A.ChannelUpdate,A.ChannelDelete,A.ThreadCreate,A.ThreadUpdate,A.ThreadDelete].includes(entry.action);
    const roleAction=[A.RoleCreate,A.RoleUpdate,A.RoleDelete].includes(entry.action);
    const ref=memberAction?'<@'+entry.targetId+'>':channelAction?'<#'+entry.targetId+'>':roleAction?'<@&'+entry.targetId+'>':String(entry.targetId);
    fields.push({name:t('Alvo'),value:limit((targetName&&!memberAction?safe(targetName)+'\n':'')+ref,1024),inline:true});
  }
  if(channelId)fields.push({name:t('Canal de texto'),value:'<#'+channelId+'>',inline:true});
  if(entry.extra?.count)fields.push({name:t('Quantidade'),value:String(entry.extra.count),inline:true});
  if(entry.executorId)fields.push({name:t('Responsável'),value:'<@'+entry.executorId+'>',inline:true});
  if(entry.reason)fields.push({name:t('Motivo'),value:safe(entry.reason)});
  const changes=auditChangeFields(entry,guild,cfg);
  // Discord limits an embed payload to 6000 characters. Split large changes
  // into separate messages rather than silently dropping changed fields.
  const chunks=[[]];let size=fields.reduce((n,f)=>n+f.name.length+f.value.length,0);
  for(const change of changes){
    const length=change.name.length+change.value.length;
    if(size+length>5000||fields.length+chunks.at(-1).length>=25){chunks.push([]);size=fields.reduce((n,f)=>n+f.name.length+f.value.length,0);}
    chunks.at(-1).push(change);size+=length;
  }
  for(const [index,chunk] of chunks.entries()){
    const page=chunks.length>1?' ('+(index+1)+'/'+chunks.length+')':'';
    await sendLog(guild,store,{embeds:[{...userEmbed(null,entry.targetId,RED),title:t(title)+page,fields:[...fields,...chunk]}]},category);
  }
}
async function deleted(message,store,category='message_delete',imageCache=new LogImageCache()){
  const guild=message.guild;if(!guild)return;
  const cfg=store.get(guild.id),channel=logChannel(guild,cfg.logChannelId);
  if(!enabledLog(cfg,category)||!channel||message.channelId===channel.id||message.system){imageCache.forget(message.id);return;}
  const t=translator(cfg);
  const content=typeof message.content==='string'&&message.content.trim()?message.content:'';
  const attachments=[...(message.attachments?.values()||[])];
  const names=attachments.map(a=>a.name||'attachment');
  const images=imageCache.available(message);
  for(const a of images)if(a.name&&!names.includes(a.name))names.push(a.name);
  const embed={...userEmbed(message.author,message.author?.id,RED),title:t(images.length?'Imagem excluída':'Mensagem de texto deletada'),description:'**'+t('Canal de texto')+':** <#'+message.channelId+'>'+(content?'\n\n**'+t('Mensagem')+':**\n'+limit(content,2000):'')+(names.length?'\n\n**'+t('Arquivos anexados')+':**\n'+limit(names.map(s=>safe(s)).join('\n'),1000):''),fields:[{name:'ID',value:message.id}]};
  const files=[],embeds=[embed];
  let recovered=[];
  try{recovered=await imageCache.recover(message);}catch(error){console.error('Falha ao recuperar imagem:',error.message);}
  if(images.length>recovered.length)embed.description+='\n\n'+t('Uma ou mais imagens não estão mais disponíveis ou excedem o limite de recuperação.');
  try{
    const preview=recovered.map(previewData).find(Boolean),avatar=await avatarPreview(message.member,message.author);
    const png=await renderLog({heading:embed.title,channel:'#'+(message.channel?.name||message.channelId),name:message.member?.displayName||message.author?.globalName||message.author?.username||t('Desconhecido'),content,attachments:names,preview,avatar,date:new Date(message.createdTimestamp||Date.now()).toLocaleString(locale(cfg)),id:message.id});
    if(png.length<=8*1024*1024){files.push({attachment:png,name:'mensagem.png'});embed.image={url:'attachment://mensagem.png'};}
  }catch(error){console.error('Falha ao recriar mensagem apagada:',error.message);}
  for(const [index,image] of recovered.entries()){
    const ext=({'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp'})[image.type];
    if(!ext)continue;
    const name='imagem-'+(index+1)+'.'+ext;
    files.push({attachment:image.buffer,name});
    embeds.push({description:t('Imagem original')+' '+(index+1),image:{url:'attachment://'+name}});
  }
  await sendLog(guild,store,{embeds,...(files.length?{files}:{})},category);
}
function registerLogs(client,store){
  const imageCache=new LogImageCache();
  const timer=setInterval(()=>imageCache.prune(),60000);timer.unref();
  const on=(event,fn)=>client.on(event,(...args)=>{void Promise.resolve().then(()=>fn(...args)).catch(error=>console.error('Falha no evento de log:',error.message));});
  on(Events.VoiceStateUpdate,async(oldState,state)=>{
    if(oldState.channelId===state.channelId||state.member?.user.bot)return;
    const guild=state.guild,cfg=store.get(guild.id);if(!logChannel(guild,cfg.logChannelId))return;
    const t=translator(cfg),id=state.id,user=state.member?.user||oldState.member?.user;
    const category=oldState.channelId&&state.channelId?'voice_move':state.channelId?'voice_join':'voice_leave';
    if(!enabledLog(cfg,category))return;
    const title=oldState.channelId&&state.channelId?'Mudou de canal de voz':state.channelId?'Entrou no canal de voz':'Saiu do canal de voz';
    const description='<@'+id+'>\n'+(oldState.channelId?t('De')+': <#'+oldState.channelId+'>\n':'')+(state.channelId?t('Para')+': <#'+state.channelId+'>':'');
    await sendLog(guild,store,{embeds:[{...userEmbed(user,id,GREEN),title:t(title),description}]},category);
  });
  function rememberImages(m){
    if(!m.guild||m.system)return;
    const cfg=store.get(m.guild.id);
    if(m.channelId===cfg.logChannelId||!logChannel(m.guild,cfg.logChannelId)||(!enabledLog(cfg,'message_delete')&&!enabledLog(cfg,'message_bulk')))return;
    imageCache.remember(m);
  }
  on(Events.MessageCreate,rememberImages);
  on(Events.MessageUpdate,(_old,m)=>rememberImages(m));
  on(Events.MessageDelete,m=>deleted(m,store,'message_delete',imageCache));
  on(Events.MessageBulkDelete,async(messages,channel)=>{
    if(!channel.guild)return;
    const cfg=store.get(channel.guild.id);if(!enabledLog(cfg,'message_bulk')||!logChannel(channel.guild,cfg.logChannelId)||channel.id===cfg.logChannelId)return;
    const t=translator(cfg),list=[...messages.values()].filter(m=>!m.system);
    await sendLog(channel.guild,store,{embeds:[{title:t('Mensagens apagadas em massa'),color:RED,description:'<#'+channel.id+'>\n'+list.length+' '+t('mensagens')+'\n'+t('Até 20 mensagens detalhadas por exclusão em massa.'),timestamp:stamp()}]},'message_bulk');
    for(const message of list.slice(0,20))await deleted(message,store,'message_bulk',imageCache);
    for(const message of list.slice(20))imageCache.forget(message.id);
  });
  on(Events.GuildMemberUpdate,async(oldMember,member)=>{
    if(member.user.bot)return;
    const guild=member.guild,cfg=store.get(guild.id);if(!logChannel(guild,cfg.logChannelId))return;
    const t=translator(cfg);
    if(enabledLog(cfg,'nickname')&&!oldMember.partial&&oldMember.nickname!==member.nickname)await sendLog(guild,store,{embeds:[{...userEmbed(member.user,member.id,GREEN),title:t('Nickname alterado'),fields:[{name:t('Antigo nickname'),value:safe(oldMember.nickname||t('Nenhum apelido'))},{name:t('Novo nickname'),value:safe(member.nickname||t('Nenhum apelido'))}]}]},'nickname');
    if(enabledLog(cfg,'avatar')&&!oldMember.partial&&oldMember.avatar!==member.avatar)await avatars(guild,store,oldMember,member);
  });
  on(Events.UserUpdate,async(oldUser,user)=>{
    if(user.bot||oldUser.partial)return;
    for(const guild of client.guilds.cache.values()){
      if(!guild.members.cache.has(user.id))continue;
      const cfg=store.get(guild.id),t=translator(cfg);
      if(!logChannel(guild,cfg.logChannelId))continue;
      if(enabledLog(cfg,'avatar')&&oldUser.avatar!==user.avatar)await avatars(guild,store,oldUser,user);
      if(enabledLog(cfg,'username')&&(oldUser.username!==user.username||oldUser.globalName!==user.globalName))await sendLog(guild,store,{embeds:[{...userEmbed(user,user.id,BLUE),title:t('Nome de usuário alterado'),fields:[{name:t('Antes'),value:safe(oldUser.username+' / '+(oldUser.globalName||oldUser.username))},{name:t('Depois'),value:safe(user.username+' / '+(user.globalName||user.username))}]}]},'username');
    }
  });
  on(Events.MessageUpdate,async(before,after)=>{
    const guild=after.guild;if(!guild||after.author?.bot||after.webhookId||after.system||before.partial||after.partial||typeof before.content!=='string'||typeof after.content!=='string'||before.content===after.content)return;
    const cfg=store.get(guild.id);if(!enabledLog(cfg,'message_edit')||after.channelId===cfg.logChannelId||!logChannel(guild,cfg.logChannelId))return;
    const t=translator(cfg);
    await sendLog(guild,store,{embeds:[{...userEmbed(after.author,after.author?.id,BLUE),title:t('Mensagem editada'),description:'<#'+after.channelId+'> [ID '+after.id+']',fields:[{name:t('Antes'),value:limit(before.content||t('Sem texto.'),1000)},{name:t('Depois'),value:limit(after.content||t('Sem texto.'),1000)}]}]},'message_edit');
  });
  on(Events.GuildMemberAdd,async member=>{
    if(member.user.bot)return;
    const cfg=store.get(member.guild.id),t=translator(cfg);
    if(!enabledLog(cfg,'member_join'))return;
    await sendLog(member.guild,store,{embeds:[{...userEmbed(member.user,member.id,GREEN),title:t('Membro entrou no servidor'),description:'<@'+member.id+'>',fields:[{name:t('Conta criada em'),value:'<t:'+Math.floor(member.user.createdTimestamp/1000)+':F>'}]}]},'member_join');
  });
  on(Events.GuildMemberRemove,async member=>{
    if(member.user.bot)return;
    const cfg=store.get(member.guild.id),t=translator(cfg);
    if(!enabledLog(cfg,'member_leave'))return;
    await sendLog(member.guild,store,{embeds:[{...userEmbed(member.user,member.id,RED),title:t('Membro saiu do servidor'),description:'<@'+member.id+'>'}]},'member_leave');
  });
  on(Events.GuildAuditLogEntryCreate,(entry,guild)=>auditLog(entry,guild,store));
}
async function avatars(guild,store,oldUser,user){
  const t=translator(store.get(guild.id));
  const u=user.user||user;
  await sendLog(guild,store,{embeds:[{...userEmbed(u,user.id,BLUE),title:t('Avatar alterado'),description:t('Avatar anterior'),image:{url:oldUser.displayAvatarURL({size:256,extension:'png'})}},{color:BLUE,description:t('Novo avatar'),image:{url:user.displayAvatarURL({size:256,extension:'png'})}}]},'avatar');
}
module.exports={registerLogs,sendLog,logChannel,isBombAudit,auditTitle,auditCategory,deleted};
