'use strict';
const {Options,GatewayIntentBits,Partials}=require('discord.js');

// ReactionManager fica sem cache, então Partials.Reaction é obrigatório: sem ele o
// discord.js descarta reações removidas e reações em mensagens anteriores ao início do bot.
module.exports={
  makeCache:Options.cacheWithLimits({...Options.DefaultMakeCacheSettings,ReactionManager:0,ReactionUserManager:0,PresenceManager:0}),
  intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildMessageReactions,GatewayIntentBits.GuildVoiceStates,GatewayIntentBits.GuildMembers,GatewayIntentBits.MessageContent,GatewayIntentBits.GuildModeration],
  partials:[Partials.Channel,Partials.Message,Partials.Reaction,Partials.User,Partials.GuildMember]
};
