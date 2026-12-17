'use strict';
const { SlashCommandBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getStats, ranking, immunity } = require('./stats');
const { activityStats, activityRanking, voiceTime } = require('./activity');
const { progress } = require('./levels');
const {xpEnabled}=require('./xp-system');
const { renderLeaderboard,pageData } = require('./leaderboard-card');
const { renderProfile } = require('./profile-card');
const { translator, locale, localizations } = require('./i18n');
const {frames,unlocked}=require('./profile-frames');
const {profileData}=require('./profile-card');
const commands = [
new SlashCommandBuilder().setName('moldura').setDescription('Escolher moldura do perfil').setDMPermission(false).addStringOption(o=>o.setName('nome').setDescription('Moldura').setRequired(true).addChoices(...frames.map(f=>({name:f[1]+(f[2]?' ('+f[3]+' '+({level:'nível',bombs:'bombas',rep:'reputações',hours:'horas',marriage:'dias de casamento',messages:'mensagens'})[f[2]]+')':''),value:f[0]})))),
 new SlashCommandBuilder().setName('rep').setDescription('Dar reputação a um membro').setDMPermission(false).addUserOption(o=>o.setName('usuario').setDescription('Membro').setRequired(true)),
  new SlashCommandBuilder().setName('profile').setNameLocalizations(localizations('profile','perfil','perfil')).setDescription('Mostra o perfil de atividade e bombas de um membro').setDescriptionLocalizations(localizations('Show a member activity and bomb profile','Muestra el perfil de actividad y bombas de un miembro','Mostra o perfil de atividade e bombas de um membro')).setDMPermission(false)
    .addBooleanOption(o=>o.setName('config').setDescription('Personalizar seu perfil').setRequired(false))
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
function profileEmbed(member, config, activity = {}) {
  const t=translator(config),format=n=>n.toLocaleString(locale(config));
  const stats = getStats(config, member.id);
  const xp=activityStats(activity,member.id);
  const immune = immunity(member, config);
  const place = ranking(config).findIndex(s => s.id === member.id) + 1;
  const roleText = immune.roles.length ? immune.roles.map(id => '<@&' + id + '>').join(', ') : t("Não possui");
  return {
    color: /^#[0-9a-f]{6}$/i.test(config.profileCustom?.[member.id]?.color||'')?parseInt(config.profileCustom[member.id].color.slice(1),16):0x5865F2,
    ...(config.profileCustom?.[member.id]?.bio?{description:config.profileCustom[member.id].bio}:{}),
    title: member.displayName,
    thumbnail: { url: member.displayAvatarURL({ size: 256 }) },
    fields: [
      { name: t("Bombas recebidas"), value: format(stats.bombs), inline: true },
      { name: t("Pontos"), value: format(stats.points), inline: true },
      { name: t("Posição"), value: place ? '#' + format(place) : t("Sem classificação"), inline: true },
      { name: t("Cargo imune"), value: roleText },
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
  if(i.isModalSubmit()&&i.customId==='profile:config'){if(!i.inGuild())return false;const status=i.fields.getTextInputValue('status').trim(),bio=i.fields.getTextInputValue('bio').trim(),color=i.fields.getTextInputValue('color').trim();if(status.length>48||bio.length>160||(color&&!/^#[0-9a-f]{6}$/i.test(color))){await i.reply({content:'Use até 160 caracteres e uma cor hexadecimal válida, como #5865F2.',flags:MessageFlags.Ephemeral});return true;}const cfg=store.get(i.guildId);store.set(i.guildId,{...cfg,profileCustom:{...cfg.profileCustom,[i.user.id]:{...cfg.profileCustom?.[i.user.id],bio,color,status}}});await i.reply({content:'Perfil atualizado.',flags:MessageFlags.Ephemeral});return true;}
  if (!i.isChatInputCommand() || !['moldura','rep','profile','leaderboard-bomb','leaderboard-xp','leaderboard-call','leaderboard-messages'].includes(i.commandName)) return false;
  const config=i.guildId?store.get(i.guildId):{};
  const t=translator(config);
  if (!i.inGuild() || !i.guild) {
    await i.reply({ content: t("Use este comando em um servidor."), flags: MessageFlags.Ephemeral });
    return true;
  }
  const allowedMentions = { parse: [] };
  if(i.commandName==='moldura'){const f=frames.find(x=>x[0]===i.options.getString('nome'));const cfg=store.get(i.guildId);activityTracker?.tick();const d=profileData(i.member,cfg,activityTracker?.guildData(i.guildId)||{});if(!f||!unlocked(f,d)){await i.reply({content:'Moldura bloqueada. Complete o requisito para equipar.',flags:MessageFlags.Ephemeral});return true;}store.set(i.guildId,{...cfg,profileCustom:{...cfg.profileCustom,[i.user.id]:{...cfg.profileCustom?.[i.user.id],frame:f[0]}}});await i.reply({content:'Moldura equipada: '+f[1],flags:MessageFlags.Ephemeral});return true;}
  if(i.commandName==='rep'){const u=i.options.getUser('usuario');if(!u||u.bot||u.id===i.user.id||!await i.guild.members.fetch(u.id).catch(()=>null)){await i.reply({content:'Escolha outro membro humano deste servidor.',flags:MessageFlags.Ephemeral});return true;}const cfg=store.get(i.guildId),now=Date.now(),until=(cfg.profileRepCooldown?.[i.user.id]||0)+86400000;if(now<until){await i.reply({content:'Você poderá dar reputação novamente <t:'+Math.ceil(until/1000)+':R>.',flags:MessageFlags.Ephemeral});return true;}store.set(i.guildId,{...cfg,profileRep:{...cfg.profileRep,[u.id]:(cfg.profileRep?.[u.id]||0)+1},profileRepCooldown:{...cfg.profileRepCooldown,[i.user.id]:now}});await i.reply({content:'Você deu 1 ponto de reputação para <@'+u.id+'>.',allowedMentions});return true;}
  if (i.commandName.startsWith('leaderboard-')) {
    const mode=i.commandName.slice('leaderboard-'.length),xp=mode==='xp';
    if(mode!=='bomb'&&!xpEnabled(config)){await i.reply({content:t('O sistema de XP está desativado neste servidor.'),flags:MessageFlags.Ephemeral,allowedMentions});return true;}
    activityTracker?.tick();
    const activity=activityTracker?.guildData(i.guildId)||{};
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
  if(i.options.getBoolean('config')){const p=config.profileCustom?.[i.user.id]||{};const bio=new TextInputBuilder().setCustomId('bio').setLabel('Sobre mim').setStyle(TextInputStyle.Paragraph).setMaxLength(160).setRequired(false);const color=new TextInputBuilder().setCustomId('color').setLabel('Cor do perfil (HEX)').setStyle(TextInputStyle.Short).setMaxLength(7).setRequired(false).setPlaceholder('#F16B9F');const status=new TextInputBuilder().setCustomId('status').setLabel('Status personalizado').setStyle(TextInputStyle.Short).setMaxLength(48).setRequired(false);if(p.status)status.setValue(p.status);if(p.bio)bio.setValue(p.bio);if(p.color)color.setValue(p.color);await i.showModal(new ModalBuilder().setCustomId('profile:config').setTitle('Personalizar perfil').addComponents(new ActionRowBuilder().addComponents(bio),new ActionRowBuilder().addComponents(color),new ActionRowBuilder().addComponents(status)));return true;}
  const user = i.options.getUser('usuario') || i.user;
  await i.deferReply();
  let member;
  try { member = await i.guild.members.fetch({ user: user.id, force: true }); }
  catch (error) {
    if (error.code === 10007 || error.code === 10013) {
      await i.editReply({ content: t("Esse usuário não é membro deste servidor."), allowedMentions });
      return true;
    }
    throw error;
  }
  const currentConfig = store.get(i.guildId);
  activityTracker?.tick();
  const activity=activityTracker?.guildData(i.guildId)||{};
  try {
    const png = await renderProfile(member, currentConfig, activity);
    await i.editReply({ files: [{ attachment: png, name: 'profile.png', description: t('Perfil de bombas de')+' ' + member.displayName }], allowedMentions });
  } catch (error) {
    console.error('Falha ao renderizar profile:', error.message);
    await i.editReply({ embeds: [profileEmbed(member, currentConfig, activity)], allowedMentions });
  }
  return true;
}
module.exports = { commands, profileEmbed, leaderboardEmbed, xpEmbed, simpleEmbed, handleProfiles };
