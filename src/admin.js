'use strict';
const {SlashCommandBuilder,PermissionFlagsBits:P,MessageFlags,ChannelType}=require('discord.js');
const {randomUUID}=require('node:crypto');
const {translator,localizations}=require('./i18n');
const {logChannel,sendLog}=require('./logs');
const allowedMentions={parse:[]};
const prefix='ka:',ttl=120000, pending=new Map();
const admin=(name,pt,en,es)=>new SlashCommandBuilder().setName(name).setDescription(pt).setDescriptionLocalizations(localizations(en,es,pt)).setDefaultMemberPermissions(P.Administrator).setDMPermission(false);
const scope=o=>o.setName('tipo').setNameLocalizations(localizations('type','tipo','tipo')).setDescription('Estatísticas a zerar').setDescriptionLocalizations(localizations('Statistics to reset','Estadísticas a reiniciar','Estatísticas a zerar')).setRequired(true)
  .addChoices({name:'XP',value:'xp'},{name:'Bombas',name_localizations:localizations('Bombs','Bombas','Bombas'),value:'bomb'},{name:'Ambos',name_localizations:localizations('Both','Ambos','Ambos'),value:'all'});
const commands=[
  admin('reset-user','Zera as estatísticas de um membro','Reset a member statistics','Reinicia las estadísticas de un miembro').addUserOption(o=>o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro do servidor').setRequired(true)).addStringOption(scope),
  admin('reset-server','Zera as estatísticas de todo o servidor','Reset server statistics','Reinicia las estadísticas del servidor').addStringOption(scope),
  admin('set-log','Configura o canal privado de logs','Set the private log channel','Configura el canal privado de registros').addChannelOption(o=>o.setName('canal').setNameLocalizations(localizations('channel','canal','canal')).setDescription('Canal de texto; omita para desativar').addChannelTypes(ChannelType.GuildText).setRequired(false))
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
async function handleAdmin(i,store,activity){
  const slash=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
  const component=i.isButton()&&i.customId.startsWith(prefix);
  if(!slash&&!component)return false;
  const cfg=i.guildId?store.get(i.guildId):{},t=translator(cfg);
  if(!i.inGuild()||!i.memberPermissions?.has(P.Administrator)){await reply(i,t('Você precisa da permissão Administrador.'));return true;}
  if(slash&&i.commandName==='set-log'){
    const channel=i.options.getChannel('canal');
    if(channel&&!logChannel(i.guild,channel.id)){await reply(i,t('Escolha um canal de texto privado, invisível para @everyone, com permissões de envio, embeds e anexos para a Kiana.'));return true;}
    store.set(i.guildId,{...cfg,logChannelId:channel?.id||null});
    await reply(i,channel?t('Canal de logs configurado.')+' <#'+channel.id+'>\n'+t('Restrinja o acesso à equipe de moderação e informe os membros sobre os logs.'):t('Logs desativados.'));
    return true;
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
  await sendLog(i.guild,store,{embeds:[{title:t('Reset administrativo'),color:0xed4245,description:'**'+t('Alvo')+':** '+(p.userId?'<@'+p.userId+'>':t('Servidor inteiro'))+'\n**'+t('Dados')+':** '+label(t,p.kind)+'\n**'+t('Responsável')+':** <@'+i.user.id+'>',timestamp:new Date().toISOString()}]});
  return true;
}
module.exports={commands,handleAdmin,resetStats,confirmation};
