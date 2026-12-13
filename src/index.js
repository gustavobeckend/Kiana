'use strict';
const { Client, Events, GatewayIntentBits, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');
const { Store } = require('./store');
const { eligible, drawBomb, duration } = require('./bombs');
const { handlePanel } = require('./panel');
const { recordBomb } = require('./stats');
const { commands: profileCommands, handleProfiles } = require('./profiles');
const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error('Defina DISCORD_TOKEN no arquivo .env.');
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
const store = new Store();
const pending = new Set();
const command = new SlashCommandBuilder().setName('bombas').setDescription('Configurar o sistema de bombas da Perlica').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false);
client.once(Events.ClientReady, async ready => {
  try {
    const guildId = process.env.DISCORD_GUILD_ID;
    for (const entry of [command, ...profileCommands]) {
      if (guildId) await ready.application.commands.create(entry.toJSON(), guildId);
      else await ready.application.commands.create(entry.toJSON());
    }
    console.log('Perlica online: ' + ready.user.tag);
  } catch (error) { console.error('Falha ao registrar comandos:', error); }
});
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot || message.webhookId || message.system) return;
  const key = message.guild.id + ':' + message.author.id;
  if (pending.has(key)) return;
  try {
    const config = store.get(message.guild.id);
    if (!eligible(message, config)) return;
    const bomb = drawBomb(config.bombs);
    if (!bomb) return;
    pending.add(key);
    try {
      // A verificação precede o sorteio; revalida imediatamente antes da punição.
      if (!eligible(message, store.get(message.guild.id))) return;
      await message.member.timeout(bomb.minutes * 60_000, 'Perlica: bomba aleatória');
      const stats = recordBomb(store, message.guild.id, message.author.id, bomb);
      console.log(JSON.stringify({ event: 'bomb', earned: stats.earned, guild: message.guild.id, user: message.author.id, message: message.id, minutes: bomb.minutes, date: new Date().toISOString() }));
      try {
        await message.channel.send({ content: '💣 BOOM! <@' + message.author.id + '> recebeu uma bomba de **' + duration(bomb.minutes) + '**!\n+' + stats.earned + ' pontos | Total: ' + stats.points + ' pontos', allowedMentions: { users: [message.author.id] } });
      } catch (error) { console.error('Bomba aplicada, mas o anúncio falhou:', error.message); }
    } finally { pending.delete(key); }
  } catch (error) { console.error('Falha no sistema de bombas:', error.message); }
});
client.on(Events.InteractionCreate, async interaction => {
  try { if (!await handleProfiles(interaction, store)) await handlePanel(interaction, store); }
  catch (error) {
    console.error('Falha no painel:', error.message);
    if (interaction.isRepliable() && interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: 'Não foi possível concluir a operação.' }).catch(() => {});
    } else if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Não foi possível concluir a operação.', flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});
client.login(token).catch(error => { console.error('Falha no login:', error.message); process.exitCode = 1; });
