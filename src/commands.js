'use strict';
// O gerenciador é exclusivo da aplicação autenticada, globalmente ou no servidor.
const keys=commands=>[...commands.values()].map(c=>(c.type||1)+':'+c.name).sort();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function syncScope(manager,entries,label,log=console.log){
  const expected=keys(entries);
  const previous=await manager.fetch();
  const obsolete=[...previous.values()].filter(c=>!expected.includes((c.type||1)+':'+c.name));
  // Bulk overwrite remove todos os registros obsoletos, inclusive menus de contexto.
  await manager.set(entries);
  let current=await manager.fetch();
  // Se a leitura ainda contiver comandos antigos, exclui pelos IDs retornados pela API.
  const remaining=[...current.values()].filter(c=>!expected.includes((c.type||1)+':'+c.name));
  for(const c of remaining)await manager.delete(c.id);
  if(remaining.length)current=await manager.fetch();
  if(!same(keys(current),expected))throw new Error('Comandos divergentes em '+label+': '+keys(current).join(', '));
  log('[Slash] '+label+' | removidos: '+(obsolete.map(c=>'/'+c.name).join(', ')||'nenhum')+' | ativos: '+([...current.values()].map(c=>'/'+c.name).join(', ')||'nenhum'));
  return current;
}
async function syncGuildCommands(guild,commands,targetGuild,log=console.log){
  if(guild.available===false)return;
  const entries=guild.id===targetGuild?commands.map(c=>c.toJSON()):[];
  return syncScope(guild.commands,entries,'servidor '+guild.id,log);
}
async function syncCommands(client,commands,targetGuild,log=console.log){
  if(targetGuild&&!client.guilds.cache.has(targetGuild))throw new Error('DISCORD_GUILD_ID não está disponível: '+targetGuild);
  const errors=[];
  async function run(fn,label){try{await fn();}catch(error){errors.push(new Error(label+': '+error.message,{cause:error}));}}
  if(targetGuild)await run(()=>syncGuildCommands(client.guilds.cache.get(targetGuild),commands,targetGuild,log),'servidor de teste');
  await run(()=>syncScope(client.application.commands,targetGuild?[]:commands.map(c=>c.toJSON()),'global '+client.application.id,log),'global');
  for(const guild of client.guilds.cache.values()){
    if(guild.id===targetGuild||guild.available===false)continue;
    await run(()=>syncGuildCommands(guild,commands,targetGuild,log),'servidor '+guild.id);
  }
  if(errors.length)throw new AggregateError(errors,errors.map(e=>e.message).join(' | '));
}
module.exports={syncCommands,syncScope,syncGuildCommands};
