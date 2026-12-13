'use strict';
const { SlashCommandBuilder, PermissionFlagsBits:P, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder }=require('discord.js');
const { translator,localizations,locale }=require('./i18n');
const { activityStats }=require('./activity');
const { progress,levelThreshold }=require('./levels');
const PREFIX='xp:';
const command=new SlashCommandBuilder().setName('xp').setDescription('Configurar cargos por XP').setDescriptionLocalizations(localizations('Configure XP roles','Configurar roles por XP','Configurar cargos por XP')).setDefaultMemberPermissions(P.ManageRoles).setDMPermission(false);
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
function panel(config,level=0,notice=''){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const rules=entries(config);
  const description=[rules.length?rules.map(([n,ids])=>'**'+t('Nível')+' '+n+'** ('+fmt(levelThreshold(n))+' XP)\n'+ids.map(id=>'<@&'+id+'>').join(', ')).join('\n\n'):t('Nenhum cargo por XP configurado.')];
  if(level)description.push('', '**'+t('Nível')+' '+level+'**',t('Selecione os cargos para este nível. Limpe a seleção para excluir a regra.'));
  if(notice)description.push('',notice);
  const components=[];
  if(level)components.push(row({type:6,custom_id:PREFIX+'roles:'+level,placeholder:t('Selecione os cargos'),min_values:0,max_values:5,default_values:(config.xpRoles?.[level]||[]).map(id=>({id,type:'role'}))}));
  if(rules.length)components.push(row({type:3,custom_id:PREFIX+'select',placeholder:t('Selecione um nível'),min_values:1,max_values:1,options:rules.map(([n])=>({label:t('Nível')+' '+n,value:String(n),default:n===level}))}));
  components.push(row(button('new',t('Definir nível'),3),...(level?[button('back',t('Voltar'))]:[])));
  return {embeds:[{title:t('Cargos por XP'),color:0x5865F2,description:description.join('\n')}],components,allowedMentions};
}
async function handleXp(i,store){
  const slash=i.isChatInputCommand()&&i.commandName==='xp';
  const component=(i.isMessageComponent()||i.isModalSubmit())&&i.customId.startsWith(PREFIX);
  if(!slash&&!component)return false;
  const config=i.guildId?store.get(i.guildId):{},t=translator(config);
  if(!i.inGuild()||!i.memberPermissions?.has(P.ManageRoles)){
    await i.reply(privateReply(t('Você precisa da permissão Gerenciar Cargos.')));return true;
  }
  const [action,raw]=slash?['open']:i.customId.slice(PREFIX.length).split(':');
  const level=Number(raw);
  if(action==='open'){
    // Botões de rankings antigos não podem abrir a configuração.
    if(!slash){await i.deferUpdate().catch(()=>{});return true;}
    await i.reply({...panel(config),flags:MessageFlags.Ephemeral});return true;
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
  constructor(store,activity){this.store=store;this.activity=activity;this.pending=new Set();this.retry=new Map();}
  async check(member){
    if(!member||member.user?.bot||member.guild.available===false)return;
    const guild=member.guild,config=this.store.get(guild.id);
    if(!config.xpRoles||!Object.keys(config.xpRoles).length)return;
    const level=progress(activityStats(this.activity.guildData(guild.id),member.id).xp).level;
    const key=guild.id+':'+member.id;
    if(this.pending.has(key)||(this.retry.get(key)||0)>Date.now())return;
    const ids=earnedRoles(config,level).filter(id=>!member.roles.cache.has(id)&&safeRole(guild.roles.cache.get(id),guild));
    if(!ids.length)return;
    this.pending.add(key);
    try{
      for(const id of ids){
        // Revalidar configuração e permissões imediatamente antes da concessão.
        if(earnedRoles(this.store.get(guild.id),progress(activityStats(this.activity.guildData(guild.id),member.id).xp).level).includes(id)&&safeRole(guild.roles.cache.get(id),guild)&&!member.roles.cache.has(id))await member.roles.add(id,'Kiana: XP level '+level);
      }
      this.retry.delete(key);
    }catch(error){this.retry.set(key,Date.now()+60000);console.error('Falha ao conceder cargo por XP:',error.message);}
    finally{this.pending.delete(key);}
  }
}
module.exports={command,handleXp,panel,earnedRoles,safeRole,Rewards};
