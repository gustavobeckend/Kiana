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
function modelFor(guild,owner,name){return own(modelsFor(guild,owner),name);}
function messagesFor(guild,owner){userId(owner);return Object.fromEntries(Object.entries(guild?.messages||{}).filter(([,message])=>message?.owner===owner));}
function messageFor(guild,owner,id){userId(owner);const message=own(guild?.messages,id);return message?.owner===owner?message:undefined;}
function validateTargets(guild,owner,d){
  userId(owner);
  for(const link of d.links||[])if(link.action&&link.action!=='role'&&!modelFor(guild,owner,link.destination))throw Error('Modelo inexistente nas suas opções');
}
function register(guild,d,owner){
  userId(owner);guild.actions??={};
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
module.exports={modelName,modelsFor,modelFor,messagesFor,messageFor,validateTargets,register,actionFor,targetModel};
