'use strict';
const {SlashCommandBuilder,PermissionFlagsBits:P,MessageFlags,ChannelType}=require('discord.js');
const {randomUUID}=require('node:crypto');
const {translator,localizations}=require('./i18n');
const {logChannel,sendLog}=require('./logs');
const {categories,ids,selectedLogs}=require('./log-options');
const allowedMentions={parse:[]};
const prefix='ka:',ttl=120000, pending=new Map();
const admin=(name,pt,en,es)=>new SlashCommandBuilder().setName(name).setDescription(pt).setDescriptionLocalizations(localizations(en,es,pt)).setDefaultMemberPermissions(P.Administrator).setDMPermission(false);
const scope=o=>o.setName('tipo').setNameLocalizations(localizations('type','tipo','tipo')).setDescription('Estatísticas a zerar').setDescriptionLocalizations(localizations('Statistics to reset','Estadísticas a reiniciar','Estatísticas a zerar')).setRequired(true)
  .addChoices({name:'XP',value:'xp'},{name:'Bombas',name_localizations:localizations('Bombs','Bombas','Bombas'),value:'bomb'},{name:'Ambos',name_localizations:localizations('Both','Ambos','Ambos'),value:'all'});
const commands=[
  admin('reset-user','Zera as estatísticas de um membro','Reset a member statistics','Reinicia las estadísticas de un miembro').addUserOption(o=>o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro do servidor').setRequired(true)).addStringOption(scope),
  admin('reset-server','Zera as estatísticas de todo o servidor','Reset server statistics','Reinicia las estadísticas del servidor').addStringOption(scope),
  admin('set-log','Configura o canal privado de logs','Set the private log channel','Configura el canal privado de registros')
];
function resetStats(store,activity,guildId,userId,kind){
  if(!['xp','bomb','all'].includes(kind))throw Error('invalid reset scope');
  if(kind==='bomb'||kind==='all'){
    const config=store.get(guildId),stats={...config.stats};
    if(userId)delete stats[userId];
    store.set(guildId,{...config,stats:userId?stats:{}});
  }
  if(kind==='xp'||kind==='all')activity.reset(guildId,userId);
}
const reply=(i,content)=>i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions});
const label=(t,kind)=>kind==='all'?t('XP e bombas'):kind==='xp'?'XP':t('Bombas');
function confirmation(t,id,kind,userId){
  return {embeds:[{title:t('Confirmar reset'),color:0xed4245,description:t('Esta ação zera as estatísticas selecionadas e não pode ser desfeita pelo bot.')+'\n'+t('Configurações e cargos já concedidos serão mantidos.')+'\n\n**'+t('Alvo')+':** '+(userId?'<@'+userId+'>':t('Servidor inteiro'))+'\n**'+t('Dados')+':** '+label(t,kind)}],components:[{type:1,components:[{type:2,custom_id:prefix+id+':yes',label:t('Confirmar reset'),style:4},{type:2,custom_id:prefix+id+':no',label:t('Cancelar'),style:2}]}],allowedMentions};
}
function logPanel(cfg,owner,notice=''){
  const t=translator(cfg),selected=selectedLogs(cfg),prefix='kl:'+owner+':';
  const description=['**'+t('Canal de logs')+':** '+(cfg.logChannelId?'<#'+cfg.logChannelId+'>':t('Desativado')),
    '**'+t('Eventos selecionados')+':** '+selected.length+'/'+ids.length,'',
    t('Selecione o canal e os eventos. As alterações são salvas automaticamente.'),
    '',...categories.map(c=>(selected.includes(c.id)?'✓ ':'○ ')+t(c.label))];
  if(notice)description.push('',notice);
  return {embeds:[{title:t('Configuração de logs'),color:0xf16b9f,description:description.join('\n')}],components:[
    {type:1,components:[{type:8,custom_id:prefix+'channel',placeholder:t('Selecionar canal de logs'),channel_types:[ChannelType.GuildText],min_values:1,max_values:1,default_values:cfg.logChannelId?[{id:cfg.logChannelId,type:'channel'}]:[]}]},
    {type:1,components:[{type:3,custom_id:prefix+'events',placeholder:t('Selecionar eventos de log'),min_values:0,max_values:ids.length,options:categories.map(c=>({label:t(c.label),value:c.id,default:selected.includes(c.id)}))}]},
    {type:1,components:[{type:2,custom_id:prefix+'all',label:t('Selecionar todos'),style:3},{type:2,custom_id:prefix+'none',label:t('Limpar seleção'),style:2},{type:2,custom_id:prefix+'off',label:t('Desativar logs'),style:4}]}
  ],allowedMentions};
}
async function handleAdmin(i,store,activity){
  const slash=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
  const component=i.isButton()&&i.customId.startsWith(prefix);
  const logComponent=!!i.customId?.startsWith('kl:')&&(i.isButton()||i.isStringSelectMenu()||i.isChannelSelectMenu());
  if(!slash&&!component&&!logComponent)return false;
  const cfg=i.guildId?store.get(i.guildId):{},t=translator(cfg);
  if(!i.inGuild()||!i.memberPermissions?.has(P.Administrator)){await reply(i,t('Você precisa da permissão Administrador.'));return true;}
  if(slash&&i.commandName==='set-log'){
    await i.reply({...logPanel(cfg,i.user.id),flags:MessageFlags.Ephemeral});return true;
  }
  if(logComponent){
    const [,owner,action]=i.customId.split(':');
    if(owner!==i.user.id){await i.deferUpdate();return true;}
    let next;
    if(action==='channel'&&i.isChannelSelectMenu()){
      const id=i.values[0];
      if(!logChannel(i.guild,id)){await reply(i,t('Escolha um canal de texto privado, invisível para @everyone, com permissões de envio, embeds e anexos para a Kiana.'));return true;}
      next={...cfg,logChannelId:id};
    }else if(action==='events'&&i.isStringSelectMenu())next={...cfg,logEvents:ids.filter(id=>i.values.includes(id))};
    else if(action==='all'&&i.isButton())next={...cfg,logEvents:[...ids]};
    else if(action==='none'&&i.isButton())next={...cfg,logEvents:[]};
    else if(action==='off'&&i.isButton())next={...cfg,logChannelId:null};
    else{await i.deferUpdate();return true;}
    store.set(i.guildId,next);await i.update(logPanel(next,owner,t('Configuração salva.')));return true;
  }
  if(slash){
    const kind=i.options.getString('tipo',true);
    if(!['xp','bomb','all'].includes(kind)){await reply(i,t('Não foi possível concluir a operação.'));return true;}
    const userId=i.commandName==='reset-user'?i.options.getUser('usuario',true).id:null;
    const id=randomUUID().replace(/-/g,'');
    const p={owner:i.user.id,guildId:i.guildId,kind,userId,expires:Date.now()+ttl};
    pending.set(id,p);
    await i.reply({...confirmation(t,id,kind,userId),flags:MessageFlags.Ephemeral});
    const timer=setTimeout(()=>{if(pending.get(id)!==p)return;pending.delete(id);void i.editReply({components:[]}).catch(()=>{});},ttl);timer.unref();
    return true;
  }
  const [,id,action]=i.customId.split(':');const p=pending.get(id);
  if(!p||p.expires<=Date.now()||p.owner!==i.user.id||p.guildId!==i.guildId||!['yes','no'].includes(action)){await i.deferUpdate();return true;}
  pending.delete(id);
  if(action==='no'){await i.update({content:t('Reset cancelado.'),embeds:[],components:[],allowedMentions});return true;}
  // Consome a confirmação antes de qualquer await; impede execução duplicada.
  resetStats(store,activity,p.guildId,p.userId,p.kind);
  await i.update({content:t('Estatísticas zeradas.')+' '+label(t,p.kind),embeds:[],components:[],allowedMentions});
  await sendLog(i.guild,store,{embeds:[{title:t('Reset administrativo'),color:0xed4245,description:'**'+t('Alvo')+':** '+(p.userId?'<@'+p.userId+'>':t('Servidor inteiro'))+'\n**'+t('Dados')+':** '+label(t,p.kind)+'\n**'+t('Responsável')+':** <@'+i.user.id+'>',timestamp:new Date().toISOString()}]},'resets');
  return true;
}
module.exports={commands,handleAdmin,resetStats,confirmation,logPanel};
