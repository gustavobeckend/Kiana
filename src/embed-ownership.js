'use strict';
// Shared JSON schema used by Duality and the legacy /embed editor.
// Never infer ownership from a server administrator or client-provided data.
const own=(obj,key)=>obj!=null&&Object.hasOwn(obj,key)?obj[key]:undefined;
function userId(id){if(typeof id!=='string'||!/^\d{17,20}$/.test(id))throw Error('Usuário Discord inválido');return id;}
function modelName(value){const name=String(value||'').trim();if(!name||name.length>80||['__proto__','constructor','prototype'].includes(name))throw Error('Nome inválido');return name;}
function modelsFor(guild,owner,create=false){
  userId(owner);
  if(create){guild.userModels??={};return guild.userModels[owner]??={};}
  return own(guild?.userModels,owner)||{};
}
const MODELS_USER=50,MODELS_GUILD=200,DRAFT_MAX=65536;
function saveModel(guild,owner,name,d){
  const models=modelsFor(guild,owner,true),old=own(models,name);
  if(!old){
    if(Object.keys(models).length>=MODELS_USER)throw Error('Você já tem '+MODELS_USER+' modelos neste servidor. Salve por cima de um deles');
    if(Object.values(guild.userModels).reduce((n,m)=>n+Object.keys(m).length,0)>=MODELS_GUILD)throw Error('Este servidor já tem '+MODELS_GUILD+' modelos salvos');
  }
  models[name]=d;
  // The buttons of the version that was replaced, unless a published message still has them.
  const used=new Set([...Object.values(guild.messages||{}).map(m=>m.d),d].flatMap(x=>x?.links||[]).map(l=>l.id));
  for(const link of old?.links||[])if(link.action&&!used.has(link.id))delete guild.actions?.[link.id];
}
function modelFor(guild,owner,name){return own(modelsFor(guild,owner),name);}
function messagesFor(guild,owner){userId(owner);return Object.fromEntries(Object.entries(guild?.messages||{}).filter(([,message])=>message?.owner===owner));}
function messageFor(guild,owner,id){userId(owner);const message=own(guild?.messages,id);return message?.owner===owner?message:undefined;}
function validateTargets(guild,owner,d){
  userId(owner);
  for(const link of d.links||[])if(link.action&&link.action!=='role'&&!modelFor(guild,owner,link.destination))throw Error('Modelo inexistente nas suas opções');
}
function register(guild,d,owner){
  userId(owner);guild.actions??={};
  if(JSON.stringify(d).length>DRAFT_MAX)throw Error('Embed grande demais');
  for(const link of d.links||[])if(link.action){const current=own(guild.actions,link.id);if(current&&current.owner!==owner)throw Error('Botão pertence a outro usuário');guild.actions[link.id]={...link,owner};}
}
function actionFor(guild,record,id){
  if(!record)return undefined;
  const action=own(guild?.actions,id),link=record.d?.links?.find(l=>l.id===id&&l.action);
  if(!action||!link||action.action!==link.action||action.destination!==link.destination)return undefined;
  return (action.owner??null)===(record.owner??null)?action:undefined;
}
function targetModel(guild,record,name){
  if(!record)return undefined;
  // Old publications may continue serving the models they previously linked.
  // They're never listed in an authenticated user's editor.
  if(record.owner==null)return own(guild?.models,name);
  return modelFor(guild,record.owner,name);
}
// Buttons that no published message and no saved model has any more.
function dropOrphans(guild){
  const drafts=[...Object.values(guild.messages||{}).map(m=>m.d),...[guild.models,...Object.values(guild.userModels||{})].flatMap(m=>Object.values(m||{}))];
  const used=new Set(drafts.flatMap(d=>d?.links||[]).map(l=>l.id));
  for(const id of Object.keys(guild.actions||{}))if(!used.has(id))delete guild.actions[id];
}
// Publications never expire. The limit is only for new ones, and deleting a message on Discord also makes room.
const MESSAGES_GUILD=500;
function checkRoom(guild){if(Object.keys(guild?.messages||{}).length>=MESSAGES_GUILD)throw Error('Este servidor já tem '+MESSAGES_GUILD+' publicações. Exclua uma que não usa mais');}
module.exports={checkRoom,dropOrphans,modelName,modelsFor,modelFor,saveModel,messagesFor,messageFor,validateTargets,register,actionFor,targetModel};
