'use strict';
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getStats, ranking, immunity } = require('./stats');
const { renderLeaderboard } = require('./leaderboard-card');
const { renderProfile } = require('./profile-card');
const format = n => n.toLocaleString('pt-BR');
const commands = [
  new SlashCommandBuilder().setName('profile').setDescription('Mostra o perfil de bombas de um membro').setDMPermission(false)
    .addUserOption(o => o.setName('usuario').setDescription('Membro que deseja consultar').setRequired(false)),
  new SlashCommandBuilder().setName('leaderboard').setDescription('Ranking de pontos das bombas neste servidor').setDMPermission(false)
    .addIntegerOption(o => o.setName('pagina').setDescription('Página do ranking').setMinValue(1).setRequired(false))
];
function profileEmbed(member, config) {
  const stats = getStats(config, member.id);
  const immune = immunity(member, config);
  const place = ranking(config).findIndex(s => s.id === member.id) + 1;
  const roleText = immune.roles.length ? immune.roles.map(id => '<@&' + id + '>').join(', ') : 'Não possui';
  return {
    color: 0x5865F2,
    title: member.displayName,
    thumbnail: { url: member.displayAvatarURL({ size: 256 }) },
    fields: [
      { name: 'Bombas recebidas', value: format(stats.bombs), inline: true },
      { name: 'Pontos', value: format(stats.points), inline: true },
      { name: 'Posição', value: place ? '#' + format(place) : 'Sem classificação', inline: true },
      { name: 'Cargo imune', value: roleText },
      { name: 'Imunidade automática', value: immune.automatic ? 'Sim' : 'Não' }
    ]
  };
}
function leaderboardEmbed(config, page = 1) {
  const ranked = ranking(config);
  const size = 10, pages = Math.max(1, Math.ceil(ranked.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    title: 'Leaderboard de bombas',
    color: 0x5865F2,
    description: ranked.length ? ranked.slice(start,start+size).map((s,i) =>
      '**' + (start+i+1) + '.** <@' + s.id + '>\n' + format(s.points) + ' pontos | ' + format(s.bombs) + (s.bombs === 1 ? ' bomba' : ' bombas')
    ).join('\n\n') : 'Ninguém recebeu uma bomba ainda.',
    footer: { text: 'Página ' + current + '/' + pages + ' | ' + format(ranked.length) + ' participantes' }
  };
}
async function handleProfiles(i, store) {
  if (!i.isChatInputCommand() || !['profile','leaderboard'].includes(i.commandName)) return false;
  if (!i.inGuild() || !i.guild) {
    await i.reply({ content: 'Use este comando em um servidor.', flags: MessageFlags.Ephemeral });
    return true;
  }
  const config = store.get(i.guildId);
  const allowedMentions = { parse: [] };
  if (i.commandName === 'leaderboard') {
    const page = i.options.getInteger('pagina') || 1;
    await i.deferReply();
    try {
      const png = await renderLeaderboard(i.guild, config, page);
      await i.editReply({ files: [{ attachment: png, name: 'leaderboard.png', description: 'Ranking de bombas do servidor' }], allowedMentions });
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
      await i.editReply({ content: 'Esse usuário não é membro deste servidor.', allowedMentions });
      return true;
    }
    throw error;
  }
  const currentConfig = store.get(i.guildId);
  try {
    const png = await renderProfile(member, currentConfig);
    await i.editReply({ files: [{ attachment: png, name: 'profile.png', description: 'Perfil de bombas de ' + member.displayName }], allowedMentions });
  } catch (error) {
    console.error('Falha ao renderizar profile:', error.message);
    await i.editReply({ embeds: [profileEmbed(member, currentConfig)], allowedMentions });
  }
  return true;
}
module.exports = { commands, profileEmbed, leaderboardEmbed, handleProfiles };
