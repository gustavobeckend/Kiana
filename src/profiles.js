'use strict';
const { SlashCommandBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getStats, ranking, immunity } = require('./stats');
const { activityStats, activityRanking, activityRank, voiceTime } = require('./activity');
const { progress } = require('./levels');
const {xpEnabled}=require('./xp-system');
const { renderLeaderboard,pageData } = require('./leaderboard-card');
const { renderProfile,prewarmProfile } = require('./profile-card');
const {profilePrewarmer}=require('./profile-prewarm');
const { translator, locale, localizations } = require('./i18n');
const {frames,unlocked}=require('./profile-frames');
const {editProfileRow}=require('./site');
const {profileData}=require('./profile-card');
const commands = [
...['xp','bomb'].map(mode=>new SlashCommandBuilder().setName('leaderboard-global-'+mode).setDescription('Ranking global de '+mode).setDescriptionLocalizations(localizations('Global '+mode+' leaderboard','Clasificación global de '+mode,'Ranking global de '+mode)).setDMPermission(false).addIntegerOption(o=>o.setName('pagina').setDescription('Página').setMinValue(1))),
new SlashCommandBuilder().setName('casar').setNameLocalizations(localizations('marry','casarse','casar')).setDescriptionLocalizations(localizations('Propose marriage to a member','Proponer matrimonio a un miembro','Pedir um membro em casamento')).setDescription('Pedir um membro em casamento').addUserOption(o=>o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro').setRequired(true)),
new SlashCommandBuilder().setName('divorciar').setNameLocalizations(localizations('divorce','divorciarse','divorciar')).setDescriptionLocalizations(localizations('End your marriage','Terminar el matrimonio','Encerrar casamento')).setDescription('Encerrar casamento').addBooleanOption(o=>o.setName('confirmar').setNameLocalizations(localizations('confirm','confirmar','confirmar')).setDescription('Confirmar divórcio').setRequired(true)),
new SlashCommandBuilder().setName('layout').setNameLocalizations(localizations('layout','diseno','layout')).setDescriptionLocalizations(localizations('Choose profile layout','Elegir diseño del perfil','Escolher layout do perfil')).setDescription('Escolher layout do perfil').addStringOption(o=>o.setName('tipo').setNameLocalizations(localizations('type','tipo','tipo')).setDescription('Layout').setRequired(true).addChoices({name:'Clássico',name_localizations:localizations('Classic','Clásico','Clássico'),value:'classic'},{name:'Horizontal',value:'horizontal'},{name:'Minimalista',name_localizations:localizations('Minimalist','Minimalista','Minimalista'),value:'minimal'})),
new SlashCommandBuilder().setName('background').setDescription('Escolher o background do perfil pelo Duality').setDescriptionLocalizations(localizations('Choose your profile background on Duality','Elegir el fondo de perfil en Duality','Escolher o background do perfil pelo Duality')).setDMPermission(false),
new SlashCommandBuilder().setName('moldura').setNameLocalizations(localizations('frame','marco','moldura')).setDescriptionLocalizations(localizations('View or equip your frames','Ver o equipar tus marcos','Exibir ou equipar suas molduras')).setDescription('Exibir ou equipar suas molduras').setDMPermission(false).addStringOption(o=>o.setName('nome').setNameLocalizations(localizations('name','nombre','nome')).setDescription('Nome da moldura que você possui').setRequired(false)),
 new SlashCommandBuilder().setName('rep').setNameLocalizations(localizations('rep','rep','rep')).setDescriptionLocalizations(localizations('Give reputation to a member','Dar reputación a un miembro','Dar reputação a um membro')).setDescription('Dar reputação a um membro').setDMPermission(false).addUserOption(o=>o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro').setRequired(true)),
  new SlashCommandBuilder().setName('profile').setNameLocalizations(localizations('profile','perfil','perfil')).setDescription('Mostra o perfil de atividade e bombas de um membro').setDescriptionLocalizations(localizations('Show a member activity and bomb profile','Muestra el perfil de actividad y bombas de un miembro','Mostra o perfil de atividade e bombas de um membro')).setDMPermission(false)
    .addStringOption(o=>o.setName('config').setDescription('Personalizar seu perfil').setRequired(false).addChoices({name:'site',value:'site'},{name:'disc',value:'disc'},{name:'cancel',value:'cancel'}))
    .addUserOption(o => o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro que deseja consultar').setDescriptionLocalizations(localizations('Member to look up','Miembro que deseas consultar','Membro que deseja consultar')).setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard-bomb').setDescription('Ranking de pontos das bombas neste servidor').setDescriptionLocalizations(localizations('Bomb points leaderboard in this server','Clasificación de puntos de bombas del servidor','Ranking de pontos das bombas neste servidor')).setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setNameLocalizations(localizations('page','pagina','pagina')).setDescription('Página do ranking').setDescriptionLocalizations(localizations('Leaderboard page','Página de la clasificación','Página do ranking')).setMinValue(1).setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard-xp').setDescription('Ranking de XP de atividade neste servidor').setDescriptionLocalizations(localizations('Activity XP leaderboard in this server','Clasificación de XP de actividad del servidor','Ranking de XP de atividade neste servidor')).setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setNameLocalizations(localizations('page','pagina','pagina')).setDescription('Página do ranking').setDescriptionLocalizations(localizations('Leaderboard page','Página de la clasificación','Página do ranking')).setMinValue(1).setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard-call').setDescription('Ranking de tempo em call neste servidor').setDescriptionLocalizations(localizations('Voice time leaderboard in this server','Clasificación de tiempo en voz del servidor','Ranking de tempo em call neste servidor')).setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setNameLocalizations(localizations('page','pagina','pagina')).setDescription('Página do ranking').setDescriptionLocalizations(localizations('Leaderboard page','Página de la clasificación','Página do ranking')).setMinValue(1).setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard-messages').setDescription('Ranking de mensagens enviadas neste servidor').setDescriptionLocalizations(localizations('Messages sent leaderboard in this server','Clasificación de mensajes enviados del servidor','Ranking de mensagens enviadas neste servidor')).setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setNameLocalizations(localizations('page','pagina','pagina')).setDescription('Página do ranking').setDescriptionLocalizations(localizations('Leaderboard page','Página de la clasificación','Página do ranking')).setMinValue(1).setRequired(false))
];
function profileEmbed(member, config, activity = {}, guildActivity = {}) {
  const t=translator(config),format=n=>n.toLocaleString(locale(config));
  const stats = getStats(config, member.id);
  const xp=activityStats(activity,member.id);
  const immune = immunity(member, config);
  const place = activityRank(guildActivity,member.id);
  const globalPlace = activityRank(activity,member.id);
  const roleText = immune.roles.length ? immune.roles.map(id => '<@&' + id + '>').join(', ') : t("Não possui");
  return {
    color: /^#[0-9a-f]{6}$/i.test(config.profileCustom?.[member.id]?.color||'')?parseInt(config.profileCustom[member.id].color.slice(1),16):0x5865F2,
    ...(config.profileCustom?.[member.id]?.bio?{description:config.profileCustom[member.id].bio}:{}),
    title: member.displayName,
    thumbnail: { url: member.displayAvatarURL({ size: 256 }) },
    fields: [
      { name: t("Bombas recebidas"), value: format(stats.bombs), inline: true },
      { name: t("Pontos"), value: format(stats.points), inline: true },
      { name: t("Rank XP servidor"), value: place ? '#' + format(place) : t("Sem rank"), inline: true },
      { name: t("Cargo imune"), value: roleText },
      { name: t("Rank Global"), value: globalPlace ? '#' + format(globalPlace) : t("Sem rank"), inline: true },
      {name:'Reputação',value:String(config.profileRep?.[member.id]||0),inline:true},{name:'Entrada no servidor',value:member.joinedAt?.toLocaleDateString(locale(config))||'Não disponível'},{name:'Status',value:config.profileCustom?.[member.id]?.status||'Não definido'},
      { name:'XP',value:format(xp.xp),inline:true },
      { name:t('Nível'),value:format(progress(xp.xp).level),inline:true },
      { name:t('Próximo nível'),value:format(progress(xp.xp).current)+' / '+format(progress(xp.xp).required)+' XP',inline:true },
      { name:t('Mensagens'),value:format(xp.messages),inline:true },
      { name:t('Tempo em call'),value:voiceTime(xp.voiceMs),inline:true }
    ]
  };
}
function leaderboardEmbed(config, page = 1) {
  const t=translator(config),format=n=>n.toLocaleString(locale(config));
  const ranked = ranking(config);
  const size = 10, pages = Math.max(1, Math.ceil(ranked.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    title: t("Leaderboard de bombas"),
    color: 0x5865F2,
    description: ranked.length ? ranked.slice(start,start+size).map((s,i) =>
      '**' + (start+i+1) + '.** <@' + s.id + '>\n' + format(s.points) + ' '+t('pontos')+' | ' + format(s.bombs) + (s.bombs === 1 ? ' '+t('bomba') : ' '+t('bombas'))
    ).join('\n\n') : t("Ninguém recebeu uma bomba ainda."),
    footer: { text: t('Página')+' ' + current + '/' + pages + ' | ' + format(ranked.length) + ' '+t('participantes') }
  };
}
function xpEmbed(config, activity, page=1) {
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const ranked=activityRanking(activity),pages=Math.max(1,Math.ceil(ranked.length/10));
  const current=Math.min(Math.max(1,page),pages),start=(current-1)*10;
  return {title:t('Leaderboard de XP'),color:0x5865F2,
    description:ranked.length?ranked.slice(start,start+10).map((s,i)=>'**'+(start+i+1)+'.** <@'+s.id+'>\n'+t('Nível')+' '+progress(s.xp).level+'\n'+fmt(s.xp)+' XP\n'+fmt(s.messages)+' '+t('mensagens')+'\n'+voiceTime(s.voiceMs)+'\n'+fmt(progress(s.xp).current)+' / '+fmt(progress(s.xp).required)+' XP').join('\n\n'):t('Nenhuma atividade registrada.'),
    footer:{text:t('Página')+' '+current+'/'+pages}};
}
function simpleEmbed(config,activity,page,mode){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config)),data=pageData(config,page,mode,activity);
  const metric=p=>mode==='call'?voiceTime(p.voiceMs):fmt(p.messages)+' '+t('mensagens');
  const line=p=>'**#'+p.place+'** <@'+p.id+'>\n'+metric(p);
  return {title:t(mode==='call'?'Leaderboard de call':'Leaderboard de mensagens'),color:0x9f4678,
    description:data.champion?'**'+t('PRIMEIRO COLOCADO')+'**\n'+line(data.champion)+(data.rows.length?'\n\n'+data.rows.map(line).join('\n'):''):t('Nenhuma atividade registrada.'),
    footer:{text:t('Página')+' '+data.current+'/'+data.pages}};
}
async function handleProfiles(i, store, activityTracker) {
  const tr=translator(i.guildId?store.get(i.guildId):{});
  if(i.isStringSelectMenu()&&i.customId.startsWith('profile:frame:')){if(!i.guildId||i.customId!=='profile:frame:'+i.user.id)return false;activityTracker?.tick();const cfg={...store.global(),lang:store.get(i.guildId).lang,immuneRoles:[]},d=profileData(i.member,cfg,activityTracker?.globalData()||{}),f=frames.find(f=>f[0]===i.values[0]);if(!f||!unlocked(f,d)){await i.reply({content:tr("Moldura indisponível."),flags:MessageFlags.Ephemeral});return true;}store.setGlobal({...cfg,profileCustom:{...cfg.profileCustom,[i.user.id]:{...cfg.profileCustom?.[i.user.id],frame:f[0]}}});await i.update({content:tr("Moldura equipada: ")+f[1],embeds:[],components:[]});return true;}
  if(i.isButton()&&i.customId.startsWith('marriage:')){const [,action,from,to,expiry]=i.customId.split(':');if(i.user.id!==to||!i.guildId||Date.now()>Number(expiry)){await i.reply({content:tr("Pedido indisponível para você."),flags:MessageFlags.Ephemeral});return true;}const cfg={...store.global(),lang:store.get(i.guildId).lang,immuneRoles:[]},m={...cfg.marriages};if(action==='yes'&&!m[from]&&!m[to]){const since=Date.now();m[from]={partner:to,since};m[to]={partner:from,since};store.setGlobal({...cfg,marriages:m});await i.update({content:tr("Casamento confirmado!"),components:[]});}else await i.update({content:action==='no'?tr('Pedido recusado.'):tr('Pedido indisponível.'),components:[]});return true;}
  if(i.isModalSubmit()&&i.customId==='profile:config'){if(!i.inGuild())return false;const status=i.fields.getTextInputValue('status').trim(),bio=i.fields.getTextInputValue('bio').trim(),color=i.fields.getTextInputValue('color').trim();if(status.length>48||bio.length>160||(color&&!/^#[0-9a-f]{6}$/i.test(color))){await i.reply({content:'Use até 160 caracteres e uma cor hexadecimal válida, como #5865F2.',flags:MessageFlags.Ephemeral});return true;}const cfg={...store.global(),lang:store.get(i.guildId).lang,immuneRoles:[]};store.setGlobal({...cfg,profileCustom:{...cfg.profileCustom,[i.user.id]:{...cfg.profileCustom?.[i.user.id],bio,color,status}}});await i.reply({content:tr("Perfil atualizado."),flags:MessageFlags.Ephemeral});return true;}
  if (!i.isChatInputCommand() || !['casar','divorciar','layout','moldura','background','rep','profile','leaderboard-bomb','leaderboard-xp','leaderboard-call','leaderboard-messages','leaderboard-global-xp','leaderboard-global-bomb'].includes(i.commandName)) return false;
  const local=i.guildId?store.get(i.guildId):{};const config=i.commandName.startsWith('leaderboard-')&&!i.commandName.startsWith('leaderboard-global-')?local:{...store.global(),lang:local.lang,immuneRoles:[]};
  const t=translator(config);
  if (!i.inGuild() || !i.guild) {
    await i.reply({ content: t("Use este comando em um servidor."), flags: MessageFlags.Ephemeral });
    return true;
  }
  const allowedMentions = { parse: [] };
  if(i.commandName==='background'){
    let web;
    try{if(process.env.DUALITY_PATH&&process.env.DUALITY_URL)web=require(require('node:path').resolve(process.env.DUALITY_PATH,'server.js'));}catch{}
    if(!web?.isReady()){await i.reply({content:t('Site indisponível.'),flags:MessageFlags.Ephemeral});return true;}
    await i.reply({components:[{type:1,components:[{type:2,style:5,label:t('Escolher background'),url:web.link(i,i.channelId,'background')}]}],flags:MessageFlags.Ephemeral});
    return true;
  }
  if(i.commandName==='layout'){const layout=i.options.getString('tipo');if(!['classic','horizontal','minimal'].includes(layout))return false;store.setGlobal({...config,profileCustom:{...config.profileCustom,[i.user.id]:{...config.profileCustom?.[i.user.id],layout}}});await i.reply({content:tr("Layout atualizado."),flags:MessageFlags.Ephemeral});return true;}
  if(i.commandName==='casar'){const u=i.options.getUser('usuario');if(!u||u.bot||u.id===i.user.id||config.marriages?.[i.user.id]||config.marriages?.[u.id]||!await i.guild.members.fetch(u.id).catch(()=>null)){await i.reply({content:tr("Pedido indisponível."),flags:MessageFlags.Ephemeral});return true;}const expiry=Date.now()+300000;await i.reply({content:'<@'+u.id+'>, aceita o pedido de casamento de <@'+i.user.id+'>?',allowedMentions:{users:[u.id]},components:[{type:1,components:[{type:2,style:3,label:tr("Aceitar"),custom_id:'marriage:yes:'+i.user.id+':'+u.id+':'+expiry},{type:2,style:4,label:tr("Recusar"),custom_id:'marriage:no:'+i.user.id+':'+u.id+':'+expiry}]}]});return true;}
  if(i.commandName==='divorciar'){const m={...config.marriages},p=m[i.user.id];if(!p||!i.options.getBoolean('confirmar')){await i.reply({content:tr("Nenhum divórcio confirmado."),flags:MessageFlags.Ephemeral});return true;}delete m[i.user.id];if(m[p.partner]?.partner===i.user.id)delete m[p.partner];store.setGlobal({...config,marriages:m});await i.reply({content:tr("Casamento encerrado."),flags:MessageFlags.Ephemeral});return true;}
  if(i.commandName==='moldura'){activityTracker?.tick();const d=profileData(i.member,config,activityTracker?.globalData()||{});const available=frames.filter(f=>unlocked(f,d));const nome=i.options.getString('nome');if(nome){const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();const aliases={'celestial':'level30','admirada':'admirada','inseparavel':'inseparavel','alianca eterna':'alianca'};const f=available.find(f=>norm(f[1])===norm(nome)||f[0]===aliases[norm(nome)]);if(!f){await i.reply({content:tr("Moldura indisponível."),flags:MessageFlags.Ephemeral});return true;}const cfg={...store.global(),lang:store.get(i.guildId).lang,immuneRoles:[]};store.setGlobal({...cfg,profileCustom:{...cfg.profileCustom,[i.user.id]:{...cfg.profileCustom?.[i.user.id],frame:f[0]}}});await i.reply({content:tr("Moldura equipada: ")+f[1],flags:MessageFlags.Ephemeral});return true;}await i.reply({embeds:[{title:tr("Minhas molduras"),description:available.map(f=>f[1]+(d.frame===f[0]?tr(' (Equipada)'):'')).join('\n'),color:0xF16B9F}],components:[{type:1,components:[{type:3,custom_id:'profile:frame:'+i.user.id,placeholder:tr("Escolher moldura"),options:available.map(f=>({label:f[1],value:f[0]}))}]}],flags:MessageFlags.Ephemeral});return true;}
  if(i.commandName==='rep'){const u=i.options.getUser('usuario');if(!u||u.bot||u.id===i.user.id||!await i.guild.members.fetch(u.id).catch(()=>null)){await i.reply({content:'Escolha outro membro humano deste servidor.',flags:MessageFlags.Ephemeral});return true;}const cfg={...store.global(),lang:store.get(i.guildId).lang,immuneRoles:[]},now=Date.now(),until=(cfg.profileRepCooldown?.[i.user.id]||0)+86400000;if(now<until){await i.reply({content:'Você poderá dar reputação novamente <t:'+Math.ceil(until/1000)+':R>.',flags:MessageFlags.Ephemeral});return true;}store.setGlobal({...cfg,profileRep:{...cfg.profileRep,[u.id]:(cfg.profileRep?.[u.id]||0)+1},profileRepCooldown:{...cfg.profileRepCooldown,[i.user.id]:now}});await i.reply({content:'Você deu 1 ponto de reputação para <@'+u.id+'>.',allowedMentions});return true;}
  if (i.commandName.startsWith('leaderboard-')) {
    const global=i.commandName.startsWith('leaderboard-global-'),mode=i.commandName.slice(global?'leaderboard-global-'.length:'leaderboard-'.length),xp=mode==='xp';
    if(!global&&mode!=='bomb'&&!xpEnabled(config)){await i.reply({content:t('O sistema de XP está desativado neste servidor.'),flags:MessageFlags.Ephemeral,allowedMentions});return true;}
    activityTracker?.tick();
    const activity=(global?activityTracker?.globalData():activityTracker?.guildData(i.guildId))||{};
    const page = i.options.getInteger('pagina') || 1;
    await i.deferReply();
    try {
      const png = await renderLeaderboard(i.guild, config, page, mode,activity);
      await i.editReply({ files: [{ attachment: png, name: 'leaderboard-'+mode+'.png', description: t(({xp:'Leaderboard de XP',bomb:'Ranking de bombas do servidor',call:'Leaderboard de call',messages:'Leaderboard de mensagens'})[mode]) }], allowedMentions });
    } catch (error) {
      console.error('Falha ao renderizar leaderboard:', error.message);
      await i.editReply({ embeds: [xp?xpEmbed(config,activity,page):mode==='bomb'?leaderboardEmbed(config,page):simpleEmbed(config,activity,page,mode)], allowedMentions });
    }
    return true;
  }
  const mode=i.options.getString('config');if(mode==='cancel'){await i.reply({content:({'en':'Cancelled.','es':'Cancelado.'})[config.lang]||'Cancelado.',flags:MessageFlags.Ephemeral});return true;}if(mode==='site'){let web;try{if(process.env.DUALITY_PATH&&process.env.DUALITY_URL)web=require(require('node:path').resolve(process.env.DUALITY_PATH,'server.js'));}catch{}if(!web?.isReady()){await i.reply({content:({'en':'Website unavailable.','es':'Sitio no disponible.'})[config.lang]||'Site indisponível.',flags:MessageFlags.Ephemeral});return true;}await i.reply({components:[{type:1,components:[{type:2,style:5,label:({'en':'Customize profile','es':'Personalizar perfil'})[config.lang]||'Personalizar perfil',url:web.link(i,i.channelId,'profile')}]}],flags:MessageFlags.Ephemeral});return true;}if(mode==='disc'){const p=config.profileCustom?.[i.user.id]||{};const bio=new TextInputBuilder().setCustomId('bio').setLabel(tr("Sobre mim")).setStyle(TextInputStyle.Paragraph).setMaxLength(160).setRequired(false);const color=new TextInputBuilder().setCustomId('color').setLabel(tr("Cor do perfil (HEX)")).setStyle(TextInputStyle.Short).setMaxLength(7).setRequired(false).setPlaceholder('#F16B9F');const status=new TextInputBuilder().setCustomId('status').setLabel(tr("Status personalizado")).setStyle(TextInputStyle.Short).setMaxLength(48).setRequired(false);if(p.status)status.setValue(p.status);if(p.bio)bio.setValue(p.bio);if(p.color)color.setValue(p.color);await i.showModal(new ModalBuilder().setCustomId('profile:config').setTitle(tr("Personalizar perfil")).addComponents(new ActionRowBuilder().addComponents(bio),new ActionRowBuilder().addComponents(color),new ActionRowBuilder().addComponents(status)));return true;}
  const user = i.options.getUser('usuario') || i.user;
  await i.deferReply();
  let member;
  try { member = i.guild.members.cache?.get(user.id) || await i.guild.members.fetch({ user: user.id, force: true }); }
  catch (error) {
    if (error.code === 10007 || error.code === 10013) {
      await i.editReply({ content: t("Esse usuário não é membro deste servidor."), allowedMentions });
      return true;
    }
    throw error;
  }
  const currentConfig = {...store.global(),lang:local.lang,immuneRoles:[]};
  activityTracker?.tick();
  const activity=activityTracker?.globalData()||{};
  const guildActivity=activityTracker?.guildData(i.guildId)||{};
  // The site only edits the profile of whoever opens it.
  const components=member.id===i.user.id?editProfileRow(currentConfig):[];
  try {
    const png = await renderProfile(member, currentConfig, activity,{guildActivity,format:process.env.PROFILE_DISCORD_FORMAT==='webp'?'webp':'gif'});
    const {isWebp,isGif}=require('./profile-backgrounds');
    const name = isGif(png)?'profile.gif':isWebp(png)?'profile.webp':'profile.png';
    await i.editReply({ files: [{ attachment: png, name, description: t('Perfil de bombas de')+' ' + member.displayName }], components, allowedMentions });
    if(activityTracker&&process.env.PROFILE_ANIMATED!=='0'){
      const guild=i.guild,memberId=member.id,format=process.env.PROFILE_DISCORD_FORMAT==='webp'?'webp':'gif';
      profilePrewarmer.note(guild.id+':'+memberId+':'+format,async mode=>{
        const live=guild.members.cache.get(memberId);
        if(!live||guild.available===false||[...(activityTracker.sessions?.values()||[])].some(s=>s.userId===memberId))return;
        const cfg={...store.global(),lang:store.get(guild.id).lang,immuneRoles:[]};
        const opts={guildActivity:activityTracker.guildData(guild.id),format,prewarm:true};
        if(mode==='full')await renderProfile(live,cfg,activityTracker.globalData(),opts);
        else await prewarmProfile(live,cfg,activityTracker.globalData(),opts);
      });
    }

  } catch (error) {
    console.error('Falha ao renderizar profile:', error.message);
    await i.editReply({ embeds: [profileEmbed(member, currentConfig, activity,guildActivity)], components, allowedMentions });
  }
  return true;
}
module.exports = { commands, profileEmbed, leaderboardEmbed, xpEmbed, simpleEmbed, handleProfiles };
