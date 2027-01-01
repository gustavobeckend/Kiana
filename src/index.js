'use strict';
const { Client, Events, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');
const embedManager=require('./embed-manager'),{command:embedCommand,handleEmbed}=embedManager;
const { Store } = require('./store');
const {startPresence}=require('./presence');
const { Activity,activityStats } = require('./activity');
const { progress } = require('./levels');
const {xpEnabled,announceLevel,announceReward}=require('./xp-system');
const { command:xpCommand,handleXp,Rewards } = require('./xp-roles');
const { syncCommands,syncGuildCommands } = require('./commands');
const { command:helpCommand,handleHelp }=require('./help');
const { commands:adminCommands,handleAdmin }=require('./admin');
const { registerLogs }=require('./logs');
const { eligible, drawBomb, duration } = require('./bombs');
const { handlePanel } = require('./panel');
const { Prefix } = require('./prefix');
const { PanelExpiry,isPanel } = require('./panel-expiry');
const { recordBomb } = require('./stats');
const { translator, locale, langOf, languages, announcement, localizations } = require('./i18n');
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
const { Economy }=require('./economy');
const { EconomyUI,commands:economyCommands,loadEmojis,coin }=require('./economy-ui');
const { Leaderboards,command:boardCommand }=require('./leaderboards');
const { commands: profileCommands, handleProfiles } = require('./profiles');
const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error('Defina DISCORD_TOKEN no arquivo .env.');
const client = new Client(require('./client-options'));
const {monitor,timed}=require('./performance');
const {startCacheMaintenance}=require('./disk-cache');
const {profilePrewarmer}=require('./profile-prewarm');
const stopCacheMaintenance=startCacheMaintenance(),stopPrewarm=profilePrewarmer.start();
const stopMonitor=process.env.KIANA_PERFORMANCE==='0'?()=>{}:monitor();
const dataDir=require('node:path').join(__dirname,'..','data'),backups=require('./backup');
backups.restore(dataDir);
const store = new Store();
registerLogs(client,store);
const economy=new Economy(store),economyUI=new EconomyUI(economy,store);
const activity = new Activity(undefined,Date.now,{config:id=>store.get(id),isEnabled:id=>xpEnabled(store.get(id)),onLevelUp:event=>{
  let coins=0;
  try{coins=economy.levelUp(event.guildId,event.userId,event.before.progress.level,event.after.progress.level);}catch(error){console.error('Falha nos mimos por nível:',error.message);}
  return announceLevel(client,store,{...event,coins:coins?'+'+coins+' '+coin():''},rewards);
},boost:(guildId,userId)=>Math.max(economy.hasPower(guildId,userId,'xp')?2:1,1+economy.best(guildId,userId,'xp')/100)});
store.migrateGlobal(activity);
const rewards=new Rewards(store,activity);
const leaderboards=new Leaderboards(client,store,activity);
const checkReward=(member,channelId)=>rewards.check(member).then(ids=>ids.length?announceReward(store,member,ids,channelId):false).catch(error=>console.error('Falha no XP:',error.message));
// Nível e XP de um membro no servidor, para as mensagens de entrada e saída do Duality.
const memberLevel=(guildId,userId)=>{const {xp}=activityStats(activity.guildData(guildId),userId);return {xp:Math.floor(xp),level:progress(xp).level};};
const commandList = () => [command, languageCommand, xpCommand, boardCommand, helpCommand, embedCommand, ...profileCommands, ...economyCommands, ...adminCommands];
let activityReady=false;
let stopPresence=()=>{};
const pausedShards=new Set();
const flushActivity=()=>{try{activity.tick();activity.flush();}catch(error){console.error('Falha ao salvar atividade:',error.message);}};
const activityTimer=setInterval(()=>{flushActivity();for(const s of activity.sessions.values()){const guild=client.guilds.cache.get(s.guildId);if(guild)void checkReward(guild.voiceStates.cache.get(s.userId)?.member||guild.members.cache.get(s.userId));}},30000);activityTimer.unref();
function pauseShard(id){pausedShards.add(id);activity.pauseShard(id);}
function resumeShard(id){pausedShards.delete(id);if(activityReady)for(const guild of client.guilds.cache.values())if(guild.shardId===id)activity.syncGuild(guild);}
client.on(Events.ShardDisconnect,(_event,id)=>pauseShard(id));
client.on(Events.ShardReconnecting,pauseShard);
client.on(Events.ShardResume,resumeShard);
client.on(Events.ShardReady,resumeShard);
client.on(Events.GuildUnavailable,guild=>activity.pauseGuild(guild.id));
client.on(Events.GuildDelete,guild=>activity.pauseGuild(guild.id));
client.on(Events.GuildAvailable,guild=>{if(activityReady&&!pausedShards.has(guild.shardId))activity.syncGuild(guild);if(activityReady)void syncGuildCommands(guild,commandList(),process.env.DISCORD_GUILD_ID).catch(error=>console.error('Falha ao sincronizar comandos do servidor:',error.message));});
client.on(Events.GuildCreate,async guild=>{if(activityReady&&!pausedShards.has(guild.shardId))activity.syncGuild(guild);if(activityReady){try{await syncGuildCommands(guild,commandList(),process.env.DISCORD_GUILD_ID);}catch(error){console.error('Falha ao sincronizar comandos do servidor:',error.message);}}});
client.on(Events.VoiceStateUpdate,(_old,state)=>{if(activityReady&&!pausedShards.has(state.guild.shardId)){activity.voice(state);void checkReward(state.member);}});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{clearInterval(activityTimer);stopPresence();stopMonitor();stopCacheMaintenance();stopPrewarm();stopBackups();flushActivity();leaderboards.stop();economy.stop();try{economy.close();}catch(error){console.error('Falha ao fechar a economia:',error.message);}try{activity.close();}catch(error){console.error("Falha ao fechar XP:",error.message);}client.destroy();process.exit(0);});
const stopBackups=backups.start(dataDir);
embedManager.watch(client);
const pending = new Set();
const command = new SlashCommandBuilder().setName('bombas').setNameLocalizations(localizations('bombs','bombas','bombas')).setDescription('Configurar o sistema de bombas').setDescriptionLocalizations(localizations('Configure the bomb system','Configurar el sistema de bombas','Configurar o sistema de bombas')).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).setDMPermission(false);
client.once(Events.ClientReady, async ready => {
  activityReady=true;
  if(process.env.DUALITY_URL && process.env.DUALITY_CLIENT_SECRET && process.env.DUALITY_PATH){
    try { require(require('node:path').resolve(process.env.DUALITY_PATH,'server.js')).start(ready,require('./embed-manager'),{store,activity,leaderboards,economy,memberLevel,xp:require('./xp-system'),safeRole:require('./xp-roles').safeRole,logs:require('./log-options'),logChannel:require('./logs').logChannel,profileCard:require('./profile-card'),profileFrames:require('./profile-frames'),profileBackgrounds:require('./profile-backgrounds'),bombs:require('./bombs'),announceActivation:require('./bomb-notices').announceActivation}); }
    catch(e){console.error('Duality indisponível:',e.message);}
  }
  stopPresence=startPresence(ready);
  leaderboards.start();
  economy.start(ready);
  void embedManager.checkAll(ready).catch(error=>console.error('Falha ao conferir os embeds publicados:',error.message));
  loadEmojis(ready).catch(error=>console.error('Emojis da economia indisponíveis:',error.message));
  for(const guild of ready.guilds.cache.values())if(!pausedShards.has(guild.shardId))activity.syncGuild(guild);
  try {
    await syncCommands(ready, commandList(), process.env.DISCORD_GUILD_ID);
    console.log('Kiana online: ' + ready.user.tag + ' | aplicação: ' + ready.application.id);
  } catch (error) { console.error('Falha ao registrar comandos:', error); }
});
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot || message.webhookId || message.system) return;
  // Um comando não é conversa: não dá XP nem mimos, não conta em missões e não sorteia bomba.
  const call = prefix().match(message);
  if (call) { await prefix().execute(message, call).catch(error => console.error('Falha no comando por mensagem:', error.message)); return; }
  activity.message(message);
  try{economy.message(message);}catch(error){console.error('Falha na economia:',error.message);}
  void checkReward(message.member,message.channelId);
  const key = message.guild.id + ':' + message.author.id;
  if (pending.has(key)) return;
  try {
    const config = store.get(message.guild.id);
    if (!eligible(message, config) || economy.hasPower(message.guild.id, message.author.id, 'bomb')) return;
    const bomb = drawBomb(config.bombs);
    if (!bomb) return;
    pending.add(key);
    try {
      // A verificação precede o sorteio; revalida imediatamente antes da punição.
      if (!eligible(message, store.get(message.guild.id))) return;
      await message.member.timeout(bomb.minutes * 60_000, 'Perlica: bomba aleatória');
      const stats = recordBomb(store, message.guild.id, message.author.id, bomb);
      console.log(JSON.stringify({ event: 'bomb', earned: stats.earned, guild: message.guild.id, user: message.author.id, message: message.id, minutes: bomb.minutes, date: new Date().toISOString() }));
      let lost=0,insured=false;
      try{({lost,insured}=economy.bomb(message.guild.id,message.author.id));}catch(error){console.error('Falha nos mimos da bomba:',error.message);}
      try {
        const config=store.get(message.guild.id);
        const payload = { content: announcement(message.author.id,bomb.minutes,config)+(lost?'\n'+translator(config)('Mimos perdidos na explosão')+': **'+lost.toLocaleString(locale(config))+'** '+coin():'')+(insured?'\n'+translator(config)('O Seguro de bomba protegeu seus mimos.'):''), allowedMentions: { parse: [], users: [message.author.id] } };
        const file = explosionFile();
        if(file) payload.files=[file];
        try { await message.channel.send(payload); } catch(error) { if(!file) throw error; delete payload.files; await message.channel.send(payload); }
      } catch (error) { console.error('Bomba aplicada, mas o anúncio falhou:', error.message); }
    } finally { pending.delete(key); }
  } catch (error) { console.error('Falha no sistema de bombas:', error.message); }
});
// Atende comandos de barra, botões e os comandos por mensagem (k.), que chegam com a mesma forma.
const panels=new PanelExpiry(isPanel,i=>translator(i.guildId?store.get(i.guildId):{})('Este painel venceu depois de 5 minutos sem uso. Use o comando de novo.'));
async function answer(interaction) {
  if(await panels.open(interaction))return;
  try{await attend(interaction);}finally{panels.settle(interaction);}
}
async function attend(interaction) {
  try { await timed('interaction',async()=>{if (!await handleEmbed(interaction,store) && !await handleAdmin(interaction,store,activity) && !await handleHelp(interaction,store) && !await handleLanguage(interaction,store) && !await handleXp(interaction,store,activity,pausedShards) && !await leaderboards.handle(interaction) && !await economyUI.handle(interaction) && !await handleProfiles(interaction, store, activity, economy)) await handlePanel(interaction, store);}); }
  catch (error) {
    console.error('Falha no painel:', error.message);
    if (interaction.isRepliable() && interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: translator(interaction.guildId?store.get(interaction.guildId):{})('Não foi possível concluir a operação.') }).catch(() => {});
    } else if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: translator(interaction.guildId?store.get(interaction.guildId):{})('Não foi possível concluir a operação.'), flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
}
// Criado no primeiro uso, quando a lista de comandos já existe.
let prefixCommands;
const prefix=()=>prefixCommands??=new Prefix(commandList(),store,answer);
client.on(Events.InteractionCreate, async interaction => {
  try { if (await prefix().press(interaction)) return; }
  catch (error) { console.error('Falha no botão de um comando por mensagem:', error.message); return; }
  await answer(interaction);
});
client.login(token).catch(error => { console.error('Falha no login:', error.message); process.exitCode = 1; });
