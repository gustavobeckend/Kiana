'use strict';
// Substitui os comandos da própria aplicação; não toca em comandos de outros bots.
async function syncCommands(client,commands,targetGuild){
  const entries=commands.map(c=>c.toJSON());
  if(targetGuild){
    const guild=client.guilds.cache.get(targetGuild);
    if(!guild)throw new Error('DISCORD_GUILD_ID não está disponível.');
    await guild.commands.set(entries);
    await client.application.commands.set([]);
  }else await client.application.commands.set(entries);
  for(const guild of client.guilds.cache.values()){
    if(guild.id===targetGuild||guild.available===false)continue;
    try{await guild.commands.set([]);}catch(error){console.error('Falha ao limpar comandos antigos do servidor '+guild.id+':',error.message);}
  }
}
module.exports={syncCommands};
