'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getStats, ranking, immunity } = require('./stats');
const { renderLeaderboard } = require('./leaderboard-card');
const { renderProfile } = require('./profile-card');
const { translator, locale, localizations } = require('./i18n');
const commands = [
  new SlashCommandBuilder().setName('profile').setNameLocalizations(localizations('profile','perfil','perfil')).setDescription('Mostra o perfil de bombas de um membro').setDescriptionLocalizations(localizations('Show a member bomb profile','Muestra el perfil de bombas de un miembro','Mostra o perfil de bombas de um membro')).setDMPermission(false)
    .addUserOption(o => o.setName('usuario').setNameLocalizations(localizations('user','usuario','usuario')).setDescription('Membro que deseja consultar').setDescriptionLocalizations(localizations('Member to look up','Miembro que deseas consultar','Membro que deseja consultar')).setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard').setNameLocalizations(localizations('leaderboard','clasificacion','ranking')).setDescription('Ranking de pontos das bombas neste servidor').setDescriptionLocalizations(localizations('Bomb points leaderboard in this server','Clasificación de puntos de bombas del servidor','Ranking de pontos das bombas neste servidor')).setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setNameLocalizations(localizations('page','pagina','pagina')).setDescription('Página do ranking').setDescriptionLocalizations(localizations('Leaderboard page','Página de la clasificación','Página do ranking')).setMinValue(1).setRequired(false))
];
function profileEmbed(member, config) {
  const t=translator(config),format=n=>n.toLocaleString(locale(config));
  const stats = getStats(config, member.id);
  const immune = immunity(member, config);
  const place = ranking(config).findIndex(s => s.id === member.id) + 1;
  const roleText = immune.roles.length ? immune.roles.map(id => '<@&' + id + '>').join(', ') : t("Não possui");
  return {
    color: 0x5865F2,
    title: member.displayName,
    thumbnail: { url: member.displayAvatarURL({ size: 256 }) },
    fields: [
      { name: t("Bombas recebidas"), value: format(stats.bombs), inline: true },
      { name: t("Pontos"), value: format(stats.points), inline: true },
      { name: t("Posição"), value: place ? '#' + format(place) : t("Sem classificação"), inline: true },
      { name: t("Cargo imune"), value: roleText },
      { name: t("Imunidade automática"), value: immune.automatic ? t("Sim") : t("Não") }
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
async function handleProfiles(i, store) {
  if (!i.isChatInputCommand() || !['profile','leaderboard'].includes(i.commandName)) return false;
  const config=i.guildId?store.get(i.guildId):{};
  const t=translator(config);
  if (!i.inGuild() || !i.guild) {
    await i.reply({ content: t("Use este comando em um servidor."), flags: MessageFlags.Ephemeral });
    return true;
  }
  const allowedMentions = { parse: [] };
  if (i.commandName === 'leaderboard') {
    const page = i.options.getInteger('pagina') || 1;
    await i.deferReply();
    try {
      const png = await renderLeaderboard(i.guild, config, page);
      await i.editReply({ files: [{ attachment: png, name: 'leaderboard.png', description: t("Ranking de bombas do servidor") }], allowedMentions });
    } catch (error) {
      console.error('Falha ao renderizar leaderboard:', error.message);
      await i.editReply({ embeds: [leaderboardEmbed(config, page)], allowedMentions });
    }
    return true;
  }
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
  try {
    const png = await renderProfile(member, currentConfig);
    await i.editReply({ files: [{ attachment: png, name: 'profile.png', description: t('Perfil de bombas de')+' ' + member.displayName }], allowedMentions });
  } catch (error) {
    console.error('Falha ao renderizar profile:', error.message);
    await i.editReply({ embeds: [profileEmbed(member, currentConfig)], allowedMentions });
  }
  return true;
}
module.exports = { commands, profileEmbed, leaderboardEmbed, handleProfiles };
