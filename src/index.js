'use strict';
const { Client, Events, GatewayIntentBits, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');
const { Store } = require('./store');
const { eligible, drawBomb, duration } = require('./bombs');
const { handlePanel } = require('./panel');
const { recordBomb } = require('./stats');
const { translator, langOf, languages, announcement, localizations } = require('./i18n');
const { explosionFile } = require('./explosions');
const languageCommand = new SlashCommandBuilder().setName('lang').setDescription('Alterar o idioma do bot neste servidor').setDescriptionLocalizations(localizations('Change the bot language in this server','Cambiar el idioma del bot en este servidor','Alterar o idioma do bot neste servidor')).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false)
  .addStringOption(o=>o.setName('idioma').setNameLocalizations(localizations('language','idioma','idioma')).setDescription('Idioma do servidor').setDescriptionLocalizations(localizations('Server language','Idioma del servidor','Idioma do servidor')).setRequired(true).addChoices({name:'Português (Brasil)',value:'pt-br'},{name:'English',value:'en'},{name:'Español',value:'es'}));
async function handleLanguage(i,store) {
  if(!i.isChatInputCommand()||i.commandName!=='lang') return false;
  if(!i.inGuild()||!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    const t=translator(i.guildId?store.get(i.guildId):{});
    await i.reply({content:t('Você precisa da permissão Gerenciar Servidor.'),flags:MessageFlags.Ephemeral});return true;
  }
  const lang=i.options.getString('idioma',true);
  if(!languages.includes(lang)) return true;
  store.set(i.guildId,{...store.get(i.guildId),lang});
  await i.reply({content:({'pt-br':'Idioma alterado para Português (Brasil).',en:'Language changed to English.',es:'Idioma cambiado a Español.'})[lang],flags:MessageFlags.Ephemeral});
  return true;
}
const { commands: profileCommands, handleProfiles } = require('./profiles');
const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error('Defina DISCORD_TOKEN no arquivo .env.');
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
const store = new Store();
const pending = new Set();
const command = new SlashCommandBuilder().setName('bombas').setNameLocalizations(localizations('bombs','bombas','bombas')).setDescription('Configurar o sistema de bombas').setDescriptionLocalizations(localizations('Configure the bomb system','Configurar el sistema de bombas','Configurar o sistema de bombas')).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false);
client.once(Events.ClientReady, async ready => {
  try {
    const guildId = process.env.DISCORD_GUILD_ID;
    for (const entry of [command, languageCommand, ...profileCommands]) {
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
        const payload = { content: announcement(message.author.id,bomb.minutes,store.get(message.guild.id)), allowedMentions: { parse: [], users: [message.author.id] } };
        const file = explosionFile();
        if(file) payload.files=[file];
        try { await message.channel.send(payload); } catch(error) { if(!file) throw error; delete payload.files; await message.channel.send(payload); }
      } catch (error) { console.error('Bomba aplicada, mas o anúncio falhou:', error.message); }
    } finally { pending.delete(key); }
  } catch (error) { console.error('Falha no sistema de bombas:', error.message); }
});
client.on(Events.InteractionCreate, async interaction => {
  try { if (!await handleLanguage(interaction,store) && !await handleProfiles(interaction, store)) await handlePanel(interaction, store); }
  catch (error) {
    console.error('Falha no painel:', error.message);
    if (interaction.isRepliable() && interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: translator(interaction.guildId?store.get(interaction.guildId):{})('Não foi possível concluir a operação.') }).catch(() => {});
    } else if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: translator(interaction.guildId?store.get(interaction.guildId):{})('Não foi possível concluir a operação.'), flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});
client.login(token).catch(error => { console.error('Falha no login:', error.message); process.exitCode = 1; });
