'use strict';
const { SlashCommandBuilder, PermissionFlagsBits:P, ChannelType, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder }=require('discord.js');
const { translator,localizations,locale }=require('./i18n');
const { activityStats }=require('./activity');
const { progress,levelThreshold }=require('./levels');
const { xpEnabled,levelChannel }=require('./xp-system');
const PREFIX='xp:';
const command=new SlashCommandBuilder().setName('xp').setDescription('Configurar sistema de XP e cargos').setDescriptionLocalizations(localizations('Configure XP system and roles','Configurar sistema de XP y roles','Configurar sistema de XP e cargos')).setDefaultMemberPermissions(P.ManageGuild|P.ManageRoles).setDMPermission(false);
const row=(...components)=>({type:1,components});
const button=(action,label,style=2)=>({type:2,custom_id:PREFIX+action,label,style});
const allowedMentions={parse:[]};
const privateReply=content=>({content,flags:MessageFlags.Ephemeral,allowedMentions});
// Somente permissões comuns de participação; cargos administrativos não são recompensas.
const safeFlags=['ViewChannel','ReadMessageHistory','SendMessages','SendMessagesInThreads','CreatePublicThreads','CreatePrivateThreads','EmbedLinks','AttachFiles','AddReactions','UseExternalEmojis','UseExternalStickers','UseApplicationCommands','Connect','Speak','Stream','UseVAD','RequestToSpeak','UseSoundboard','UseExternalSounds','SendVoiceMessages','SendPolls','UseExternalApps','ChangeNickname'];
const safeMask=safeFlags.reduce((mask,name)=>mask|(P[name]||0n),0n);
function safeRole(role,guild){
  return !!role&&role.id!==guild.id&&!role.managed&&role.editable&&(role.permissions.bitfield&~safeMask)===0n;
}
function canConfigure(i,role){
  if(!safeRole(role,i.guild))return false;
  return i.user.id===i.guild.ownerId||!!i.member?.roles?.highest&&i.member.roles.highest.comparePositionTo(role)>0;
}
function entries(config){return Object.entries(config.xpRoles||{}).map(([level,roles])=>[Number(level),roles]).filter(([level,roles])=>Number.isInteger(level)&&level>0&&Array.isArray(roles)&&roles.length).sort((a,b)=>a[0]-b[0]);}
function systemPanel(config,guild,notice=''){
  const t=translator(config),active=xpEnabled(config),valid=levelChannel(guild,config.xpChannelId);
  const description=[
    '**'+t('Status')+':** '+t(active?'Ativado':'Desativado'),
    '**'+t('Canal de level-up')+':** '+(config.xpChannelId?'<#'+config.xpChannelId+'>':t('Nenhum canal selecionado.')),
    '',t('3 XP por mensagem e 5 XP por minuto em call.')
  ];
  if(config.xpChannelId&&!valid)description.push('',t('O canal de level-up está indisponível ou sem permissões.'));
  if(notice)description.push('',notice);
  const toggle=button(active?'disable':'enable',t(active?'Desativar':'Ativar'),active?4:3);
  if(!active&&!valid)toggle.disabled=true;
  return {embeds:[{title:t('Sistema de XP'),color:0xf16b9f,description:description.join('\n')}],components:[
    row({type:8,custom_id:PREFIX+'channel',placeholder:t('Selecionar canal de level-up'),channel_types:[ChannelType.GuildText,ChannelType.GuildAnnouncement],min_values:1,max_values:1,default_values:valid?[{id:config.xpChannelId,type:'channel'}]:[]}),
    row(toggle,button('reward-panel',t('Cargos por XP')))
  ],allowedMentions};
}
function panel(config,level=0,notice=''){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const rules=entries(config);
  const description=[rules.length?rules.map(([n,ids])=>'**'+t('Nível')+' '+n+'** ('+fmt(levelThreshold(n))+' XP)\n'+ids.map(id=>'<@&'+id+'>').join(', ')).join('\n\n'):t('Nenhum cargo por XP configurado.')];
  if(level)description.push('', '**'+t('Nível')+' '+level+'**',t('Selecione os cargos para este nível. Limpe a seleção para excluir a regra.'));
  if(notice)description.push('',notice);
  const components=[];
  if(level)components.push(row({type:6,custom_id:PREFIX+'roles:'+level,placeholder:t('Selecione os cargos'),min_values:0,max_values:5,default_values:(config.xpRoles?.[level]||[]).map(id=>({id,type:'role'}))}));
  if(rules.length)components.push(row({type:3,custom_id:PREFIX+'select',placeholder:t('Selecione um nível'),min_values:1,max_values:1,options:rules.map(([n])=>({label:t('Nível')+' '+n,value:String(n),default:n===level}))}));
  components.push(row(button('new',t('Definir nível'),3),button(level?'back':'system',t('Voltar'))));
  return {embeds:[{title:t('Cargos por XP'),color:0x5865F2,description:description.join('\n')}],components,allowedMentions};
}
async function handleXp(i,store,activity,pausedShards=new Set()){
  const slash=i.isChatInputCommand()&&i.commandName==='xp';
  const component=(i.isMessageComponent()||i.isModalSubmit())&&i.customId.startsWith(PREFIX);
  if(!slash&&!component)return false;
  const config=i.guildId?store.get(i.guildId):{},t=translator(config);
  if(!i.inGuild()||!i.memberPermissions?.has(P.ManageGuild|P.ManageRoles)){
    await i.reply(privateReply(t('Você precisa das permissões Gerenciar Servidor e Gerenciar Cargos.')));return true;
  }
  const [action,raw]=slash?['open']:i.customId.slice(PREFIX.length).split(':');
  const level=Number(raw);
  if(action==='open'){
    // Botões de rankings antigos não podem abrir a configuração.
    if(!slash){await i.deferUpdate().catch(()=>{});return true;}
    if(process.env.DUALITY_PATH&&process.env.DUALITY_URL){const web=require(require('node:path').resolve(process.env.DUALITY_PATH,'server.js'));if(web.isReady()){await i.reply({content:'Configure o sistema de XP no Kiana Studio.',components:[row({type:2,style:5,label:'Configurar XP',url:web.link(i,config.xpChannelId||i.channelId,'xp')})],flags:MessageFlags.Ephemeral});return true;}}await i.reply({...systemPanel(config,i.guild),flags:MessageFlags.Ephemeral});return true;
  }
  if(action==='system'&&i.isButton()){await i.update(systemPanel(config,i.guild));return true;}
  if(action==='reward-panel'&&i.isButton()){await i.update(panel(config));return true;}
  if(action==='channel'&&i.isChannelSelectMenu()){
    const id=i.values[0];
    if(!levelChannel(i.guild,id)){await i.reply(privateReply(t('Selecione um canal em que a Kiana possa enviar mensagens e embeds.')));return true;}
    const next=store.set(i.guildId,{...config,xpChannelId:id});
    await i.update(systemPanel(next,i.guild,t('Canal de level-up atualizado.')));return true;
  }
  if(action==='enable'&&i.isButton()){
    if(!levelChannel(i.guild,config.xpChannelId)){await i.update(systemPanel(config,i.guild,t('Selecione primeiro um canal de level-up.')));return true;}
    if(!xpEnabled(config)){
      const next=store.set(i.guildId,{...config,xpEnabled:true});
      if(!pausedShards.has(i.guild.shardId))activity.syncGuild(i.guild);
      await i.update(systemPanel(next,i.guild,t('Sistema de XP ativado.')));
    }else await i.update(systemPanel(config,i.guild));
    return true;
  }
  if(action==='disable'&&i.isButton()){
    if(xpEnabled(config)){
      activity.pauseGuild(i.guildId);activity.flush();
      const next=store.set(i.guildId,{...config,xpEnabled:false});
      await i.update(systemPanel(next,i.guild,t('Sistema de XP desativado. O progresso foi preservado.')));
    }else await i.update(systemPanel(config,i.guild));
    return true;
  }
  if(action==='new'&&i.isButton()){
    const modal=new ModalBuilder().setCustomId(PREFIX+'level').setTitle(t('Definir nível'));
    const input=new TextInputBuilder().setCustomId('level').setLabel(t('Nível (1 a 10000)')).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(5);
    await i.showModal(modal.addComponents(new ActionRowBuilder().addComponents(input)));return true;
  }
  if(action==='level'&&i.isModalSubmit()){
    const n=Number(i.fields.getTextInputValue('level'));
    if(!Number.isInteger(n)||n<1||n>10000){await i.reply(privateReply(t('Informe um nível válido de 1 a 10000.')));return true;}
    if(!config.xpRoles?.[n]&&entries(config).length>=25){await i.reply(privateReply(t('Limite de 25 níveis com cargos.')));return true;}
    const payload=panel(config,n);
    if(i.isFromMessage())await i.update(payload);else await i.reply({...payload,flags:MessageFlags.Ephemeral});
    return true;
  }
  if(action==='select'&&i.isStringSelectMenu()){await i.update(panel(config,Number(i.values[0])));return true;}
  if(action==='back'&&i.isButton()){await i.update(panel(config));return true;}
  if(action==='roles'&&i.isRoleSelectMenu()&&Number.isInteger(level)&&level>=1&&level<=10000){
    const ids=[...new Set(i.values)];
    if(ids.length>5||ids.some(id=>!canConfigure(i,i.guild.roles.cache.get(id)))){await i.reply(privateReply(t('Selecione apenas cargos comuns abaixo do seu cargo e do cargo da Kiana.')));return true;}
    if(ids.length&&!config.xpRoles?.[level]&&entries(config).length>=25){await i.reply(privateReply(t('Limite de 25 níveis com cargos.')));return true;}
    const xpRoles={...config.xpRoles};
    if(ids.length)xpRoles[level]=ids;else delete xpRoles[level];
    const next=store.set(i.guildId,{...config,xpRoles});
    await i.update(panel(next,0,t('Cargos por XP atualizados.')));return true;
  }
  await i.reply(privateReply(t('Não foi possível concluir a operação.')));return true;
}
function earnedRoles(config,level){return [...new Set(entries(config).filter(([n])=>n<=level).flatMap(([,ids])=>ids))];}
class Rewards{
  constructor(store,activity){this.store=store;this.activity=activity;this.pending=new Map();this.retry=new Map();this.recent=new Map();this.rules=new Map();this.nextPrune=0;}
  rolesAt(guildId,cfg,level){
    if(typeof this.store.revision!=='function')return earnedRoles(cfg,level);
    const version=this.store.revision(guildId);
    let cached=this.rules.get(guildId);
    if(!cached||cached.version!==version){
      cached={version,levels:new Map(),rules:entries(cfg)};this.rules.set(guildId,cached);
      if(this.rules.size>256)this.rules.delete(this.rules.keys().next().value);
    }
    if(!cached.levels.has(level)){
      if(cached.levels.size>=64)cached.levels.delete(cached.levels.keys().next().value);
      cached.levels.set(level,[...new Set(cached.rules.filter(([n])=>n<=level).flatMap(([,ids])=>ids))]);
    }
    return cached.levels.get(level);
  }
  async check(member,options={}){
    if(!member||member.user?.bot||member.guild.available===false)return [];
    const guild=member.guild,key=guild.id+':'+member.id;
    // Anúncio de nível aguarda uma concessão em curso; verificações comuns não empilham chamadas.
    while(this.pending.has(key)){
      if(!options.wait)return [];
      await this.pending.get(key);
    }
    const config=this.store.get(guild.id);
    if(!xpEnabled(config)||!config.xpRoles||!Object.keys(config.xpRoles).length||(this.retry.get(key)||0)>Date.now())return [];
    const current=progress(activityStats(this.activity.guildData(guild.id),member.id).xp).level;
    const level=Math.min(current,options.level??current);
    const now=Date.now();
    if(now>=this.nextPrune){
      this.nextPrune=now+60000;
      for(const map of [this.recent,this.retry])for(const [k,expiry] of map)if(expiry<=now)map.delete(k);
    }
    const ids=this.rolesAt(guild.id,config,level).filter(id=>!member.roles.cache.has(id)&&!(this.recent.get(key+':'+id)>now)&&safeRole(guild.roles.cache.get(id),guild));
    if(!ids.length)return [];
    const task=this.grant(member,ids,level,key);
    this.pending.set(key,task);
    try{return await task;}finally{if(this.pending.get(key)===task)this.pending.delete(key);}
  }
  async grant(member,ids,level,key){
    const guild=member.guild,granted=[];
    try{
      for(const id of ids){
        const cfg=this.store.get(guild.id),current=progress(activityStats(this.activity.guildData(guild.id),member.id).xp).level;
        if(xpEnabled(cfg)&&earnedRoles(cfg,Math.min(current,level)).includes(id)&&safeRole(guild.roles.cache.get(id),guild)&&!member.roles.cache.has(id)){
          await member.roles.add(id,'Kiana: XP level '+level);granted.push(id);this.recent.set(key+':'+id,Date.now()+15000);
        }
      }
      this.retry.delete(key);
    }catch(error){this.retry.set(key,Date.now()+60000);console.error('Falha ao conceder cargo por XP:',error.message);}
    return granted;
  }
}
module.exports={command,handleXp,panel,systemPanel,earnedRoles,safeRole,Rewards};
