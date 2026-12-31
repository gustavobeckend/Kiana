'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,MessageFlags,ChannelType}=require('discord.js');
const {randomUUID}=require('node:crypto');
const {translator,localizations}=require('./i18n');
const ownership=require('./embed-ownership');
const V2=require('./embed-v2');
const fs=require('node:fs');
const path=require('node:path');
const command=new SlashCommandBuilder().setName('embed').setDescription('Gerenciar embeds e perfis de webhook').setDescriptionLocalizations(localizations('Manage embeds and webhook profiles','Gestionar embeds y perfiles de webhook','Gerenciar embeds e perfis de webhook')).setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false);
const colors=[['Vermelho','ED4245'],['Azul','3498DB'],['Verde','57F287'],['Amarelo','FEE75C'],['Laranja','E67E22'],['Roxo','9B59B6'],['Rosa','EB459E'],['Ciano','00FFFF'],['Branco','FFFFFF'],['Preto','000000']];
const sessions=new Map(), locks=new Map();
const uploads=['avatar','authorIcon','thumbnail','image','footerIcon'];
const uploadLabels=['Avatar do webhook','Imagem do autor','Thumbnail','Imagem principal','Imagem do rodapé'];
const file=path.resolve('data/embed-manager.json');
function load(){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code==='ENOENT')return {};throw e;}}
let peeked={};
// O arquivo inteiro só é lido de novo quando muda. A cópia evita que uma mensagem montada altere o que ficou na memória.
function cached(){
 let stat;try{stat=fs.statSync(file,{bigint:true});}catch(e){if(e.code==='ENOENT')return {};throw e;}
 const key=[stat.ino,stat.size,stat.mtimeNs].join();if(peeked.key!==key)peeked={key,data:load()};
 return peeked.data;
}
const peek=guild=>structuredClone(cached()[guild]);
function save(data){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600});fs.renameSync(file+'.tmp',file);}
function drop(guild,chosen){
 const messages=cached()[guild]?.messages||{};if(!Object.entries(messages).some(chosen))return;
 const db=load(),g=db[guild];for(const entry of Object.entries(g.messages))if(chosen(entry))delete g.messages[entry[0]];
 ownership.dropOrphans(g);save(db);
}
const forget=(guild,ids)=>{const gone=new Set(ids);drop(guild,([id])=>gone.has(id));};
const forgetChannel=(guild,channel)=>drop(guild,([,m])=>m.channel===channel);
// O que foi apagado com a Kiana desligada. Só sai o que o Discord confirma que não existe mais.
async function checkAll(client,pause=1000){
 for(const guild of client.guilds.cache.keys()){
  const missing=new Set();
  for(const [id,{channel:from}] of Object.entries(cached()[guild]?.messages||{})){
   try{
    if(!missing.has(from)){
     let channel;try{channel=await client.channels.fetch(from);}catch(e){if(e.code!==10003)continue;missing.add(from);forgetChannel(guild,from);continue;}
     await channel?.messages?.fetch({message:id,cache:false,force:true});
     await new Promise(r=>setTimeout(r,pause));
    }
   }catch(e){if(e.code===10008)forget(guild,[id]);}
  }
 }
}
function watch(client){
 const safe=fn=>(...a)=>{try{fn(...a);}catch(e){console.error('Falha na limpeza dos embeds:',e.message);}};
 client.on('messageDelete',safe(m=>forget(m.guildId,[m.id])));
 client.on('messageDeleteBulk',safe((messages,channel)=>forget(channel.guildId,messages.keys())));
 client.on('channelDelete',safe(c=>forgetChannel(c.guildId,c.id)));
}
const row=(...components)=>({type:1,components});
const button=(s,a,label,style=2)=>({type:2,style,label,custom_id:'ke:'+s.id+':'+a});
const fields={
 profile:[['name','Nome do webhook',80],['avatar','URL do avatar',2048]],
 text:[['title','Título',256],['description','Descrição',4000,2],['url','URL do título',2048],['content','Mensagem externa',2000,2]],
 author:[['authorName','Nome do autor',256],['authorIcon','URL da imagem do autor',2048],['authorUrl','URL do autor',2048]],
 images:[['thumbnail','URL da thumbnail',2048],['image','URL da imagem principal',2048]],
 footer:[['footer','Texto do rodapé',2048],['footerIcon','URL da imagem do rodapé',2048],['timestamp','Data ISO ou agora',40]],
 field:[['fieldName','Título do campo',256],['fieldValue','Conteúdo do campo',1024,2],['inline','Lado a lado? sim/não',3]],
 link:[['linkLabel','Texto do botão',80],['linkUrl','URL do botão',2048],['linkEmoji','Emoji Unicode opcional',32]],
 hex:[['hex','Código HEX',7]],model:[['modelName','Nome do modelo',80]]
};
function url(v){if(!v)return undefined;const u=new URL(v);if(!['https:','http:'].includes(u.protocol))throw Error('Use uma URL HTTP ou HTTPS.');return u.href;}
function payload(d){
 if(d.version===2)return V2.payload(d);
 const e={};for(const k of ['title','description'])if(d[k])e[k]=d[k];
 if(d.title&&d.url)e.url=url(d.url);
 if(d.hex)e.color=parseInt(d.hex,16);
 if(d.authorName)e.author={name:d.authorName,icon_url:url(d.authorIcon),url:url(d.authorUrl)};
 if(d.footer)e.footer={text:d.footer,icon_url:url(d.footerIcon)};
 if(d.image)e.image={url:url(d.image)};if(d.thumbnail)e.thumbnail={url:url(d.thumbnail)};
 if(d.timestamp){const t=new Date(['agora','now','ahora'].includes(d.timestamp)?Date.now():d.timestamp);if(!Number.isFinite(+t))throw Error('Data inválida.');e.timestamp=t.toISOString();}
 if(d.fields?.length)e.fields=d.fields;
 const has=!!(e.title||e.description||e.author||e.footer||e.image||e.thumbnail||e.fields);
 const total=[e.title,e.description,e.author?.name,e.footer?.text,...(e.fields||[]).flatMap(f=>[f.name,f.value])].reduce((n,v)=>n+(v?.length||0),0);
 if(total>6000)throw Error('O embed excede 6000 caracteres.');
 const components=[];for(let j=0;j<(d.links||[]).length;j+=5)components.push(row(...d.links.slice(j,j+5).map(l=>({type:2,style:l.action?(l.style||2):5,label:l.label,...(l.action?{custom_id:'kea:'+l.id}:{url:url(l.url)}),...(l.emoji?{emoji:{name:l.emoji}}:{})}))));
 return {content:d.content||'',embeds:has?[e]:[],components,allowedMentions:{parse:[]}};
}
function webPanel(s){
 const {t}=s;
 const components=[row({type:8,custom_id:'ke:'+s.id+':channel',placeholder:t('Escolher chat'),channel_types:[ChannelType.GuildText,ChannelType.GuildAnnouncement],...(s.channel?{default_values:[{id:s.channel,type:'channel'}]}:{})})];
 components.push(row(s.webUrl?{type:2,style:5,label:t('Criar embed'),url:s.webUrl}:{...button(s,'back',t('Criar embed'),1),disabled:true},button(s,'cancel',t('Cancelar'))));
 return {content:'',embeds:[{title:t('Gerenciador de embeds'),description:s.channel?t('Canal selecionado')+': <#'+s.channel+'>':t('Escolha o canal para abrir o Duality.'),color:0x5865F2}],components};
}
function panel(s){
 if(s.web)return webPanel(s);
 const {d,t}=s;let preview;try{preview=payload(d).embeds;}catch{preview=[];}
 const options=[['text','Título e descrição'],['author','Autor'],['images','Imagens'],['footer','Rodapé e data'],['field','Adicionar campo'],['link','Adicionar botão'],['upload','Enviar imagem ou GIF'],['colors','Selecionar cor'],['clearfield','Remover último campo'],['clearlink','Remover último botão'],['model','Salvar modelo'],['delete','Excluir publicação']];
 const components=[row(button(s,'new',t('Criar embed')),button(s,'manage',t('Gerenciar embeds'))),row(button(s,'profile',t('Personalizar perfil')),button(s,'models',t('Modelos salvos'))),row({type:3,custom_id:'ke:'+s.id+':edit',placeholder:t('Personalizar embed'),options:options.map(([value,label])=>({value,label:t(label)}))}),row({type:8,custom_id:'ke:'+s.id+':channel',placeholder:t('Escolher canal'),channel_types:[ChannelType.GuildText,ChannelType.GuildAnnouncement],...(s.channel?{default_values:[{id:s.channel,type:'channel'}]}:{})}),row(button(s,'publish',t(s.target?'Atualizar':'Publicar'),3),{type:2,style:5,label:'Color Picker',url:'https://htmlcolorcodes.com/color-picker/'})];
 const header={title:t('Gerenciador de embeds'),description:t('Crie, personalize e gerencie suas mensagens.'),color:0x5865F2,fields:[{name:t('Perfil do webhook'),value:(d.name||'Kiana')+'\n'+t(d.name||d.avatar?'Perfil personalizado':'Perfil padrão')},{name:t('Canal de publicação'),value:s.channel?'<#'+s.channel+'>':t('Nenhum canal selecionado')}],thumbnail:{url:d.avatar||s.defaultAvatar}};
 if(!header.thumbnail.url)delete header.thumbnail;
 const embeds=[header,...preview];const length=embeds.flatMap(e=>[e.title,e.description,e.author?.name,e.footer?.text,...(e.fields||[]).flatMap(f=>[f.name,f.value])]).reduce((n,v)=>n+(v?.length||0),0);
 return {content:d.content||'',embeds:length<=6000?embeds:preview,components,allowedMentions:{parse:[]}};
}
function arm(s){clearTimeout(s.timer);s.timer=setTimeout(()=>sessions.delete(s.id),300000);s.timer.unref();}
function modal(s,kind){const {t}=s;return {title:t(kind==='hex'?'Cor personalizada':'Personalizar embed'),custom_id:'ke:'+s.id+':modal-'+kind,components:fields[kind].map(([key,label,max,style])=>row({type:4,custom_id:key,label:t(label),style:style||1,max_length:max,required:false,...(s.d[key]?{value:String(s.d[key]).slice(0,max)}:{})}))};}
async function hook(channel,client){const hooks=await channel.fetchWebhooks();return hooks.find(h=>h.owner?.id===client.user.id&&h.name==='Kiana Embed')||await channel.createWebhook({name:'Kiana Embed',reason:'Gerenciador de embeds'});}
// O modelo guarda as marcações, como {servidor}. Quem sabe trocar pelo texto final é o Duality.
async function filled(d,guild,store){
 if(!process.env.DUALITY_PATH||!process.env.DUALITY_URL)return d;
 const {fillMarks}=require(path.resolve(process.env.DUALITY_PATH,'server.js'));return fillMarks?fillMarks(d,guild,store):d;
}
async function handleEmbed(i,store){
 const t=translator(i.guildId&&store?store.get(i.guildId):{});
 if(i.isButton?.()&&i.customId?.startsWith('kea:')){
 const id=i.customId.slice(4),g=peek(i.guildId);const record=g?.messages?.[i.message.id];const a=ownership.actionFor(g,record,id);
 if(!a||!record||!i.message.webhookId||record.hook!==i.message.webhookId){await i.reply({content:t('Botão indisponível.'),flags:64});return true;}
 try{
 if(a.action==='role'){const role=await i.guild.roles.fetch(a.destination);const me=i.guild.members.me;const member=await i.guild.members.fetch(i.user.id);if(!role||role.managed||role.id===i.guildId||!me.permissions.has(PermissionFlagsBits.ManageRoles)||role.position>=me.roles.highest.position||role.permissions.has(PermissionFlagsBits.Administrator)||role.permissions.has(PermissionFlagsBits.ManageGuild)||role.permissions.has(PermissionFlagsBits.ManageRoles)||role.permissions.has(PermissionFlagsBits.ManageWebhooks)||role.permissions.has(PermissionFlagsBits.BanMembers)||role.permissions.has(PermissionFlagsBits.KickMembers)||role.permissions.has(PermissionFlagsBits.ModerateMembers))throw Error('Cargo indisponível ou protegido.');const has=member.roles.cache.has(role.id);await (has?member.roles.remove(role):member.roles.add(role));await i.reply({content:t(has?'Cargo removido.':'Cargo adicionado.'),flags:64});}
 else {const model=ownership.targetModel(g,record,a.destination);if(!model)throw Error('Modelo indisponível.');const hidden=a.action==='private',already=record.d.version===2||!!i.message.flags?.has(V2.FLAG);
 const d=already&&!hidden&&model.version!==2?V2.fromV1(model):model,v2=d.version===2,shown=await filled(d,i.guild,store);if(v2&&V2.limit(V2.build(shown)))throw Error('Este modelo é grande demais para o formato V2.');const p=payload(v2&&hidden?{...shown,links:[]}:shown);if(process.env.DUALITY_PATH&&process.env.DUALITY_URL)require(path.resolve(process.env.DUALITY_PATH,'server.js')).prepareMedia?.(p);if(hidden){await i.reply(v2?{...p,flags:64|V2.FLAG}:{...p,components:[],flags:64});}else{await i.deferUpdate();const h=(await i.channel.fetchWebhooks()).get(record.hook);if(!h||h.owner?.id!==i.client.user.id)throw Error('Webhook indisponível.');await h.editMessage(i.message.id,{...p,attachments:[],...(v2&&!already?{content:null,embeds:[]}:{})});const latest=load(),current=latest[i.guildId];if(current?.messages?.[i.message.id]){current.messages[i.message.id].d={...d,name:record.d.name,avatar:record.d.avatar};current.actions??={};if(record.owner!=null)ownership.register(current,d,record.owner);else for(const l of d.links||[])if(l.action&&!current.actions[l.id]?.owner)current.actions[l.id]=l;save(latest);}}}
 }catch(e){const p={content:t(String(e.message)).slice(0,200),flags:64};if(i.deferred||i.replied)await i.followUp(p).catch(()=>{});else await i.reply(p).catch(()=>{});}return true;
 }
 const slash=i.isChatInputCommand()&&i.commandName==='embed';
 if(!slash&&!i.customId?.startsWith('ke:'))return false;
 if(!i.inGuild()||!i.memberPermissions?.has(PermissionFlagsBits.Administrator)){if(slash)await i.reply({content:t('Você precisa da permissão Administrador.'),flags:64});else await i.deferUpdate().catch(()=>{});return true;}
 if(slash){const s={t,id:randomUUID(),owner:i.user.id,guild:i.guildId,d:{hex:'5865F2'},channel:null,defaultAvatar:i.client.user.displayAvatarURL()};if(process.env.DUALITY_PATH&&process.env.DUALITY_URL&&process.env.DUALITY_CLIENT_SECRET){try{const web=require(path.resolve(process.env.DUALITY_PATH,'server.js'));if(web.isReady?.())s.web=true;}catch{}}
 sessions.set(s.id,s);arm(s);await i.reply({...panel(s),flags:MessageFlags.Ephemeral});return true;}
 const [,id,action]=i.customId.split(':');let a=action;const s=sessions.get(id);
 if(!s||s.owner!==i.user.id||s.guild!==i.guildId||s.busy){await i.deferUpdate().catch(()=>{});return true;}
 s.busy=true;s.t=t;arm(s);
 try{
 if(s.web){if(a==='cancel'){sessions.delete(s.id);clearTimeout(s.timer);await i.update({content:'',embeds:[],components:[]});return true;}if(a==='channel'){s.channel=i.values[0];s.webUrl=require(path.resolve(process.env.DUALITY_PATH,'server.js')).link(i,s.channel);}await i.update(webPanel(s));return true;}
 if(a==='edit'&&['clearfield','clearlink','delete'].includes(i.values[0]))a=i.values[0];
 if(a==='profile'){await i.showModal(modal(s,'profile'));return true;}
 if(a==='edit'&&i.values[0]==='colors'){await i.update({content:'**'+t('Selecionar cor')+'**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':color',placeholder:t('Escolher cor'),options:[...colors.map(([label,value])=>({label:t(label),value,description:'#'+value})),{label:t('HEX personalizado'),value:'custom'}]}),row(button(s,'back',t('Voltar')),{type:2,style:5,label:'Color Picker',url:'https://htmlcolorcodes.com/color-picker/'})]});return true;}
 if(a==='edit'){if(i.values[0]==='link'){await i.update({content:'**'+t('Tipo de botão')+'**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':linktype',options:[{label:t('URL externa'),value:'url'},{label:t('Canal do Discord'),value:'channel'},{label:t('Mensagem do Discord'),value:'message'},{label:t('Alterar embed'),value:'switch'},{label:t('Próxima página'),value:'next'},{label:t('Página anterior'),value:'previous'},{label:t('Embed privado'),value:'private'},{label:t('Adicionar ou remover cargo'),value:'role'}]}),row(button(s,'back',t('Voltar')))]});return true;}if(i.values[0]==='upload'){await i.update({content:'**'+t('Enviar imagem ou GIF')+'**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':uploadpick',options:uploads.map((value,n)=>({value,label:t(uploadLabels[n])}))}),row(button(s,'back',t('Voltar')))]});return true;}await i.showModal(modal(s,i.values[0]));return true;}
 if(a==='linktype'){s.linkType=i.values[0];if(['switch','next','previous','private'].includes(s.linkType)){const models=Object.keys(ownership.modelsFor(load()[s.guild],s.owner)).slice(-25);if(!models.length)throw Error('Salve um modelo de destino primeiro.');s.destinations=models;await i.update({content:'**'+t('Selecione o modelo de destino')+'**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':linkmodel',options:models.map((label,n)=>({label:label.slice(0,100),value:String(n)}))}),row(button(s,'back',t('Voltar')))]});return true;}if(s.linkType==='role'){await i.update({content:'**'+t('Selecione o cargo')+'**',embeds:[],components:[row({type:6,custom_id:'ke:'+s.id+':linkrole'}),row(button(s,'back',t('Voltar')))]});return true;}if(s.linkType==='channel'){await i.update({content:'**'+t('Selecione o canal de destino')+'**',embeds:[],components:[row({type:8,custom_id:'ke:'+s.id+':linkchannel',placeholder:t('Canal de destino')}),row(button(s,'back',t('Voltar')))]});return true;}await i.showModal(modal(s,'link'));return true;}
 if(a==='linkmodel'||a==='linkrole'){s.linkDestination=a==='linkmodel'?s.destinations[Number(i.values[0])]:i.values[0];const m=modal(s,'link');m.components=m.components.filter(r=>r.components[0].custom_id!=='linkUrl');m.components.push(row({type:4,custom_id:'linkStyle',label:t('Cor: azul, cinza, verde ou vermelho'),style:1,required:false,max_length:8}));await i.showModal(m);return true;}
 if(a==='linkchannel'){s.linkDestination='https://discord.com/channels/'+s.guild+'/'+i.values[0];const m=modal(s,'link');m.components=m.components.filter(r=>r.components[0].custom_id!=='linkUrl');await i.showModal(m);return true;}
 if(a==='uploadpick'){const key=i.values[0];if(!uploads.includes(key))throw Error('Área inválida.');await i.showModal({title:t('Enviar imagem ou GIF'),custom_id:'ke:'+s.id+':upload-'+key,components:[{type:18,label:t('Imagem ou GIF'),component:{type:19,custom_id:'file',min_values:1,max_values:1,required:true}}]});return true;}
 if(a.startsWith('upload-')){const key=a.slice(7);if(!uploads.includes(key))throw Error('Área inválida.');const files=i.fields.getUploadedFiles('file');const attachment=files.first();if(!attachment||!/^image\/(png|jpeg|gif|webp)$/i.test(attachment.contentType||''))throw Error('Envie PNG, JPG, WEBP ou GIF.');if(attachment.size>10*1024*1024)throw Error('Limite de 10 MB por imagem.');await i.deferUpdate();s.d[key]=attachment.url;await i.editReply(panel(s));return true;}
 if(a.startsWith('modal-')){
 const kind=a.slice(6),v={};for(const [k] of fields[kind])v[k]=kind==='link'&&k==='linkUrl'&&['channel','switch','next','previous','private','role'].includes(s.linkType)?s.linkDestination:i.fields.getTextInputValue(k).trim();
 const next=structuredClone(s.d);
 if(kind==='hex'){const h=v.hex.replace(/^#/,'');if(!/^[0-9a-f]{6}$/i.test(h))throw Error('HEX inválido.');next.hex=h.toUpperCase();}
 else if(kind==='field'){if(!v.fieldName||!v.fieldValue)throw Error('Preencha título e conteúdo.');next.fields??=[];if(next.fields.length>=25)throw Error('Limite de 25 campos.');next.fields.push({name:v.fieldName,value:v.fieldValue,inline:['sim','yes','sí','si'].includes(v.inline.toLowerCase())});}
 else if(kind==='link'){if(!v.linkLabel||!v.linkUrl)throw Error('Preencha texto e URL.');const internal=['switch','next','previous','private','role'].includes(s.linkType);if(!internal)url(v.linkUrl);if(s.linkType==='message'&&!/^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/.test(v.linkUrl))throw Error('Informe o link de uma mensagem do Discord.');next.links??=[];if(next.links.length>=25)throw Error('Limite de 25 botões.');if(internal){const style={azul:1,blue:1,cinza:2,gray:2,grey:2,gris:2,verde:3,green:3,vermelho:4,red:4,rojo:4}[i.fields.getTextInputValue('linkStyle').trim().toLowerCase()]||2;next.links.push({label:v.linkLabel,emoji:v.linkEmoji,action:s.linkType,destination:v.linkUrl,id:randomUUID(),style});}else next.links.push({label:v.linkLabel,url:v.linkUrl,emoji:v.linkEmoji});}
 else if(kind==='model'){const name=ownership.modelName(v.modelName);payload(next);const db=load(),g=db[s.guild]??={models:{},messages:{},actions:{}};ownership.validateTargets(g,s.owner,next);ownership.register(g,next,s.owner);ownership.saveModel(g,s.owner,name,next);save(db);}
 else {for(const [k,val] of Object.entries(v)){if(/url|icon|avatar|thumbnail|^image$/i.test(k)&&val)url(val);next[k]=val;}}
 payload(next);s.d=next;
 }else if(a==='color'){if(i.values[0]==='custom'){await i.showModal(modal(s,'hex'));return true;}s.d.hex=i.values[0];}
 else if(a==='channel'){if(s.target)throw Error('Não é possível mover uma mensagem publicada.');s.channel=i.values[0];}
 else if(a==='clearfield')s.d.fields?.pop();
 else if(a==='clearlink')s.d.links?.pop();
 else if(a==='new'){s.d={hex:'5865F2',name:s.d.name,avatar:s.d.avatar};s.target=null;}
 else if(a==='manage'||a==='models'){
 const g=load()[s.guild]||{models:{},messages:{}};const entries=Object.entries(a==='manage'?ownership.messagesFor(g,s.owner):ownership.modelsFor(g,s.owner)).slice(-25);
 if(!entries.length)throw Error('Nenhum registro encontrado.');
 await i.update({content:'**'+t(a==='manage'?'Embeds publicados':'Modelos salvos')+'**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':'+(a==='manage'?'pickmsg':'pickmodel'),options:entries.map(([k,v],n)=>({label:(a==='manage'?(v.d.title||v.d.name||'Embed')+' '+k:k).slice(0,100),value:String(n)}))}),row(button(s,'back',t('Voltar')))]});s.choices=entries;return true;
 }else if(a==='pickmsg'||a==='pickmodel'){const choice=s.choices?.[Number(i.values[0])];if(!choice)throw Error('Registro indisponível.');const [k]=choice,g=load()[s.guild];const v=a==='pickmsg'?ownership.messageFor(g,s.owner,k):ownership.modelFor(g,s.owner,k);if(!v)throw Error('Registro indisponível.');if((a==='pickmsg'?v.d:v).version===2)throw Error('Este embed é V2. Edite pelo Duality.');s.d=structuredClone(a==='pickmsg'?v.d:v);s.target=a==='pickmsg'?k:null;if(s.target)s.channel=v.channel;}
 else if(a==='publish'||a==='delete'){
 if(!s.channel)throw Error('Escolha o canal de publicação.');
 await i.deferUpdate();
 const previous=locks.get(s.channel)||Promise.resolve();let release;const gate=new Promise(r=>release=r);const queued=previous.then(()=>gate);locks.set(s.channel,queued);await previous;
 try{
 const channel=await i.guild.channels.fetch(s.channel);if(!channel||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type))throw Error('Selecione um canal de texto.');
 if(!channel.permissionsFor(i.guild.members.me)?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.SendMessages]))throw Error('Kiana precisa de acesso ao canal e Gerenciar Webhooks.');
 const g=load()[s.guild],old=s.target&&ownership.messageFor(g,s.owner,s.target);
 if(s.target&&!old)throw Error('Mensagem indisponível.');
 if(old&&old.channel!==channel.id)throw Error('Canal indisponível.');
 if(a==='delete'){
   if(!old)throw Error('Selecione um embed publicado.');
   const hooks=await channel.fetchWebhooks();const h=hooks.get(old.hook);if(!h||h.owner?.id!==i.client.user.id)throw Error('Webhook indisponível.');
   await h.deleteMessage(s.target);
   const latest=load(),current=latest[s.guild];if(ownership.messageFor(current,s.owner,s.target)){delete current.messages[s.target];ownership.dropOrphans(current);save(latest);}
   s.target=null;s.d={hex:'5865F2'};
 }else{
   ownership.validateTargets(g,s.owner,s.d);
   const p=payload(s.d);if(!p.content&&!p.embeds.length)throw Error('Adicione conteúdo antes de publicar.');
   if(!old)ownership.checkRoom(g);
   let h;if(old){h=(await channel.fetchWebhooks()).get(old.hook);if(!h||h.owner?.id!==i.client.user.id)throw Error('Webhook indisponível.');if((old.d.name||'')!==(s.d.name||'')||(old.d.avatar||'')!==(s.d.avatar||''))throw Error('Para alterar o perfil de uma mensagem publicada, crie uma nova publicação.');await h.editMessage(s.target,p);}
   else{h=await hook(channel,i.client);const m=await h.send({...p,username:s.d.name||'Kiana',avatarURL:url(s.d.avatar)||i.client.user.displayAvatarURL()});s.target=m.id;}
   const latest=load(),current=latest[s.guild]??={models:{},messages:{},actions:{}};current.messages??={};
   ownership.register(current,s.d,s.owner);current.messages[s.target]={channel:channel.id,hook:h.id,d:s.d,owner:s.owner};save(latest);
 }
 await i.editReply(panel(s));return true;
 }finally{release();if(locks.get(s.channel)===queued)locks.delete(s.channel);}
 }
 await i.update(panel(s));return true;
 }catch(e){const msg={content:t(e.message?.startsWith('Invalid')?'Dados inválidos.':String(e.message||'Não foi possível concluir a operação.')).slice(0,300),flags:64};if(i.deferred||i.replied)await i.followUp(msg).catch(()=>{});else await i.reply(msg).catch(()=>{});return true;}
 finally{s.busy=false;arm(s);}
}
module.exports={command,handleEmbed,colors,payload,v2:true,forget,forgetChannel,checkAll,watch};
