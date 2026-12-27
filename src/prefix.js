'use strict';
// Comandos por mensagem: k.daily faz o mesmo que /daily. Cada comando continua escrito uma vez só: a mensagem vira
// um objeto com a mesma forma da interação de barra, e quem responde é o código de sempre.
const {randomBytes}=require('node:crypto');
const {ApplicationCommandOptionType:T,MessageFlags,PermissionFlagsBits:P}=require('discord.js');
const {translator,locale}=require('./i18n');
const PREFIX='k.',OPEN='kp:',OPEN_MS=300000,MAX_OWNERS=5000;
const EPHEMERAL=MessageFlags.Ephemeral,none={parse:[]};
// O link do site é pessoal, e o formulário do perfil só abre a partir de um clique: estes abrem por um botão, só para quem pediu.
const isPrivate=(name,values)=>['xp','log','embed','background'].includes(name)||name==='profile'&&['site','disc'].includes(values.config);
// Telas feitas para o canal: outras pessoas também usam, ou o próprio botão já confere quem clicou.
const SHARED=/^(leaderboard:|marriage:|eco:(mesa|troca|bet|spin|wheel):)/;

const plain=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const localized=(entry,config)=>entry.name_localizations?.[locale(config)]||entry.name;
const namesOf=entry=>new Set([entry.name,...Object.values(entry.name_localizations||{})].map(plain));

class UsageError extends Error{constructor(key,vars={}){super(key);this.key=key;this.vars=vars;}}

// Devolve o valor de uma opção, ou undefined quando o texto não serve para ela.
async function read(option,text,guild){
  // Uma menção do tipo certo, ou só o ID.
  const id=mark=>text.match(new RegExp('^(?:<'+mark+'(\\d{15,21})>|(\\d{15,21}))$'))?.slice(1).find(Boolean);
  switch(option.type){
    case T.String:
      if(!option.choices)return text.length<=(option.max_length??6000)?text:undefined;
      return option.choices.find(c=>plain(c.value)===plain(text)||namesOf(c).has(plain(text)))?.value;
    case T.Integer:{
      if(!/^\d{1,3}([.,]\d{3})+$|^\d{1,12}$/.test(text))return undefined;
      const value=Number(text.replace(/[.,]/g,'')),{min_value:min=0,max_value:max=Number.MAX_SAFE_INTEGER}=option;
      if(value<min||value>max)throw new UsageError(max===Number.MAX_SAFE_INTEGER?'O valor mínimo de {name} é {min}.':'{name} vai de {min} a {max}.',{option,min,max});
      return value;
    }
    case T.Boolean:return /^(sim|s|yes|y|si|true)$/.test(plain(text))?true:/^(nao|n|no|false)$/.test(plain(text))?false:undefined;
    case T.User:{const user=id('@!?');return user?(await guild.members.fetch(user).catch(()=>null))?.user:undefined;}
    case T.Channel:{const channel=guild.channels.cache.get(id('#'));return channel&&(!option.channel_types||option.channel_types.includes(channel.type))?channel:undefined;}
    case T.Role:return guild.roles.cache.get(id('@&'));
  }
}
// Aceita os valores em ordem (k.pay @membro 50) ou com nome, como no comando de barra (k.vender nome:VIP preco:500).
async function parse(command,raw,guild){
  const options=command.options||[],values={};
  if(!options.length)return values;
  const labels=[...raw.matchAll(/(^|\s)([\p{L}\p{M}]+):\s*/gu)].map(m=>({option:options.find(o=>namesOf(o).has(plain(m[2]))),start:m.index,end:m.index+m[0].length})).filter(l=>l.option);
  for(const [n,{option,end}] of labels.entries()){
    const text=raw.slice(end,labels[n+1]?.start).trim().replace(/^"(.*)"$/s,'$1');
    if(option.name in values)throw new UsageError();
    const value=text?await read(option,text,guild):undefined;
    if(value===undefined)throw new UsageError();
    values[option.name]=value;
  }
  const words=raw.slice(0,labels[0]?.start).split(/\s+/).filter(Boolean),free=options.filter(o=>o.type===T.String&&!o.choices),rest=[];
  // Com mais de um texto livre não dá para saber onde um acaba e o outro começa.
  if(words.length&&free.length>1)throw new UsageError();
  while(words.length){
    let used=0;
    for(const option of options){
      if(option.name in values||free.includes(option))continue;
      // Uma escolha pode ter mais de uma palavra, como "1 a 18" ou "XP global".
      for(let size=option.choices?Math.min(3,words.length):1;size&&!used;size--){
        const value=await read(option,words.slice(0,size).join(' '),guild);
        if(value!==undefined){values[option.name]=value;used=size;}
      }
      if(used)break;
    }
    if(used)words.splice(0,used);else rest.push(words.shift());
  }
  if(rest.length){
    const [option]=free,value=option&&!(option.name in values)?await read(option,rest.join(' '),guild):undefined;
    if(value===undefined)throw new UsageError();
    values[option.name]=value;
  }
  if(options.some(o=>o.required&&!(o.name in values)))throw new UsageError();
  return values;
}
function usage(command,config){
  const free=(command.options||[]).filter(o=>o.type===T.String&&!o.choices).length>1;
  const parts=(command.options||[]).map(o=>{
    const name=localized(o,config),choices=o.choices?.map(c=>localized(c,config)).join(' | '),text=choices?name+': '+choices:free?name+':...':name;
    return o.required?'<'+text+'>':'['+text+']';
  });
  return [PREFIX+localized(command,config),...parts].join(' ');
}
const optionsOf=values=>{const get=name=>values[name]??null;return {getString:get,getInteger:get,getBoolean:get,getUser:get,getChannel:get,getRole:get};};

// A mensagem com a mesma forma de uma interação de barra. Uma mensagem não pode aparecer só para uma pessoa, então tudo sai no canal.
class MessageCommand{
  constructor(message,member,commandName,values,config,own){
    Object.assign(this,{message,member,commandName,own,id:message.id,user:message.author,client:message.client,guild:message.guild,guildId:message.guild.id,channel:message.channel,channelId:message.channelId,
      memberPermissions:message.channel.permissionsFor(member),locale:locale(config),options:optionsOf(values),fromMessage:true,deferred:false,replied:false,sent:null});
  }
  isChatInputCommand(){return true;}
  isButton(){return false;}
  isStringSelectMenu(){return false;}
  isRoleSelectMenu(){return false;}
  isChannelSelectMenu(){return false;}
  isMessageComponent(){return false;}
  isModalSubmit(){return false;}
  isRepliable(){return true;}
  inGuild(){return true;}
  async send({attachments:_,flags=0,...payload}){
    const sent=await this.message.reply({...payload,flags:Number(flags)&~EPHEMERAL,failIfNotExists:false,allowedMentions:{...none,...payload.allowedMentions,repliedUser:false}});
    this.own(sent,this.user.id);return sent;
  }
  async reply(payload){this.sent=await this.send(payload);this.replied=true;return this.sent;}
  async deferReply(){this.deferred=true;await this.channel.sendTyping().catch(()=>{});}
  async editReply(payload){
    if(!this.sent)return this.reply(payload);
    return this.sent=await this.sent.edit({...payload,allowedMentions:{...none,...payload.allowedMentions}});
  }
  followUp(payload){return this.send(payload);}
}
// O clique no botão "Abrir" vale como o comando de barra: a resposta aparece só para quem clicou.
function asCommand(interaction,commandName,values){
  const changed={commandName,options:optionsOf(values),customId:undefined,isChatInputCommand:()=>true,isButton:()=>false,isMessageComponent:()=>false};
  return new Proxy(interaction,{get(target,key){
    if(Object.hasOwn(changed,key))return changed[key];
    const value=Reflect.get(target,key,target);
    return typeof value==='function'?value.bind(target):value;
  }});
}

class Prefix{
  // commands: os comandos de barra. run: o mesmo caminho que atende uma interação.
  constructor(commands,store,run){
    Object.assign(this,{store,run,names:new Map(),waiting:new Map(),owners:new Map()});
    for(const command of commands.map(c=>c.toJSON()))for(const name of namesOf(command))this.names.set(name,command);
  }
  // Um nome desconhecido fica sem resposta: outro bot pode usar o mesmo prefixo.
  match(message){
    const [,name,raw]=message.content?.match(/^k\.\s?(\S+)([^]*)$/i)||[],command=name&&this.names.get(plain(name));
    return command?{command,raw:raw.trim()}:null;
  }
  own(sent,user){
    if(!sent?.id)return;
    this.owners.set(sent.id,user);
    if(this.owners.size>MAX_OWNERS)this.owners.delete(this.owners.keys().next().value);
  }
  async execute(message,{command,raw}){
    const {guild,channel}=message,config=this.store.get(guild.id),t=translator(config),allowed=channel.permissionsFor(guild.members.me);
    if(!allowed?.has([P.ViewChannel,channel.isThread()?P.SendMessagesInThreads:P.SendMessages]))return;
    // Conferido antes: sem poder responder, um /daily seria gasto sem ninguém ver.
    if(!allowed.has([P.ReadMessageHistory,P.AttachFiles,P.EmbedLinks])){
      await channel.send({content:t('Para responder neste canal, preciso das permissões Ver histórico de mensagens, Anexar arquivos e Inserir links.'),allowedMentions:none});return;
    }
    const member=message.member??await guild.members.fetch(message.author.id);
    const make=values=>new MessageCommand(message,member,command.name,values,config,(sent,user)=>this.own(sent,user));
    let values;
    try{values=await parse(command,raw,guild);}
    catch(error){
      if(!(error instanceof UsageError))throw error;
      const {option,...vars}=error.vars,shown={...vars,name:option&&localized(option,config)};
      const reason=error.key&&t(error.key).replace(/\{(\w+)\}/g,(_,k)=>typeof shown[k]==='number'?shown[k].toLocaleString(locale(config)):shown[k])+'\n';
      await make({}).reply({content:(reason||'')+t('Use assim:')+' `'+usage(command,config)+'`'});return;
    }
    const i=make(values);
    // Sem a permissão do comando, o próprio comando responde que ela falta.
    if(isPrivate(command.name,values)&&i.memberPermissions?.has(BigInt(command.default_member_permissions??0)))return this.offer(i,values);
    return this.run(i);
  }
  async offer(i,values){
    const t=translator(this.store.get(i.guildId)),id=randomBytes(8).toString('hex');
    const sent=await i.reply({content:t('Toque em Abrir. A resposta aparece só para você.'),components:[{type:1,components:[{type:2,style:1,label:t('Abrir'),custom_id:OPEN+id}]}]});
    this.waiting.set(id,{user:i.user.id,guild:i.guildId,name:i.commandName,values});
    setTimeout(()=>{this.waiting.delete(id);sent.delete().catch(()=>{});},OPEN_MS).unref();
  }
  // A resposta a k.comando cita a mensagem de quem pediu, então o dono é conhecido mesmo depois de reiniciar.
  async ownerOf(message){
    const known=this.owners.get(message.id);if(known)return known;
    const author=(await message.fetchReference().catch(()=>null))?.author;
    return author?.bot?null:author?.id??'';
  }
  // Devolve true quando o clique já foi atendido aqui.
  async press(i){
    const id=i.customId;if(!id||!i.guildId)return false;
    const t=translator(this.store.get(i.guildId)),refuse=text=>i.reply({content:t(text),flags:EPHEMERAL,allowedMentions:none});
    if(id.startsWith(OPEN)){
      const call=this.waiting.get(id.slice(OPEN.length));
      if(!call||call.guild!==i.guildId)await refuse('Esse botão venceu. Envie o comando de novo.');
      else if(call.user!==i.user.id)await refuse('Só quem enviou o comando pode usar estes botões.');
      else await this.run(asCommand(i,call.name,call.values));
      return true;
    }
    const message=i.message;
    if(!message?.reference?.messageId||message.author?.id!==i.client.user.id||message.flags?.has(EPHEMERAL)||SHARED.test(id))return false;
    const owner=await this.ownerOf(message);
    if(owner===null||owner===i.user.id)return false;
    await refuse('Só quem enviou o comando pode usar estes botões.');return true;
  }
}
module.exports={Prefix,PREFIX,parse,usage,UsageError};
