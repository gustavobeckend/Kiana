'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,MessageFlags,ChannelType}=require('discord.js');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const command=new SlashCommandBuilder().setName('embed').setDescription('Gerenciar embeds e perfis de webhook').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false);
const colors=[['Vermelho','ED4245'],['Azul','3498DB'],['Verde','57F287'],['Amarelo','FEE75C'],['Laranja','E67E22'],['Roxo','9B59B6'],['Rosa','EB459E'],['Ciano','00FFFF'],['Branco','FFFFFF'],['Preto','000000']];
const sessions=new Map(), locks=new Map();
const uploads=['avatar','authorIcon','thumbnail','image','footerIcon'];
const uploadLabels=['Avatar do webhook','Imagem do autor','Thumbnail','Imagem principal','Imagem do rodapé'];
const file=path.resolve('data/embed-manager.json');
function load(){try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code==='ENOENT')return {};throw e;}}
function save(data){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600});fs.renameSync(file+'.tmp',file);}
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
 const e={};for(const k of ['title','description'])if(d[k])e[k]=d[k];
 if(d.title&&d.url)e.url=url(d.url);
 if(d.hex)e.color=parseInt(d.hex,16);
 if(d.authorName)e.author={name:d.authorName,icon_url:url(d.authorIcon),url:url(d.authorUrl)};
 if(d.footer)e.footer={text:d.footer,icon_url:url(d.footerIcon)};
 if(d.image)e.image={url:url(d.image)};if(d.thumbnail)e.thumbnail={url:url(d.thumbnail)};
 if(d.timestamp){const t=new Date(d.timestamp==='agora'?Date.now():d.timestamp);if(!Number.isFinite(+t))throw Error('Data inválida.');e.timestamp=t.toISOString();}
 if(d.fields?.length)e.fields=d.fields;
 const has=!!(e.title||e.description||e.author||e.footer||e.image||e.thumbnail||e.fields);
 const total=[e.title,e.description,e.author?.name,e.footer?.text,...(e.fields||[]).flatMap(f=>[f.name,f.value])].reduce((n,v)=>n+(v?.length||0),0);
 if(total>6000)throw Error('O embed excede 6000 caracteres.');
 const components=[];for(let j=0;j<(d.links||[]).length;j+=5)components.push(row(...d.links.slice(j,j+5).map(l=>({type:2,style:5,label:l.label,url:url(l.url),...(l.emoji?{emoji:{name:l.emoji}}:{})}))));
 return {content:d.content||'',embeds:has?[e]:[],components,allowedMentions:{parse:[]}};
}
function panel(s){
 const d=s.d;let preview;try{preview=payload(d).embeds;}catch{preview=[];}
 const options=[['profile','Perfil do webhook'],['text','Título e descrição'],['author','Autor'],['images','Imagens'],['footer','Rodapé e data'],['field','Adicionar campo'],['link','Adicionar botão'],['model','Salvar modelo'],['upload','Enviar imagem ou GIF']];
 const components=[row({type:3,custom_id:'ke:'+s.id+':edit',placeholder:'Personalizar embed',options:options.map(([value,label])=>({value,label}))}),row({type:3,custom_id:'ke:'+s.id+':color',placeholder:'Selecionar cor',options:[...colors.map(([label,value])=>({label,value,description:'#'+value})),{label:'HEX personalizado',value:'custom'}]}),row({type:8,custom_id:'ke:'+s.id+':channel',placeholder:'Canal de publicação',channel_types:[ChannelType.GuildText,ChannelType.GuildAnnouncement]}),row(button(s,'publish',s.target?'Atualizar':'Publicar',3),button(s,'manage','Publicados'),button(s,'models','Modelos'),{type:2,style:5,label:'Color Picker',url:'https://htmlcolorcodes.com/color-picker/'}),row(button(s,'clearfield','Remover último campo'),button(s,'clearlink','Remover último botão'),button(s,'new','Novo'),button(s,'delete','Excluir',4))];
 return {content:'**Editor de embeds**\nPerfil: '+(d.name||'Kiana')+(s.channel?' | Canal: <#'+s.channel+'>':'')+(d.content?'\n'+d.content.slice(0,1000):''),embeds:preview,components,allowedMentions:{parse:[]}};
}
function arm(s){clearTimeout(s.timer);s.timer=setTimeout(()=>sessions.delete(s.id),300000);s.timer.unref();}
function modal(s,kind){return {title:kind==='hex'?'Cor personalizada':'Personalizar embed',custom_id:'ke:'+s.id+':modal-'+kind,components:fields[kind].map(([key,label,max,style])=>row({type:4,custom_id:key,label,style:style||1,max_length:max,required:false,...(s.d[key]?{value:String(s.d[key]).slice(0,max)}:{})}))};}
async function hook(channel,client){const hooks=await channel.fetchWebhooks();return hooks.find(h=>h.owner?.id===client.user.id&&h.name==='Kiana Embed')||await channel.createWebhook({name:'Kiana Embed',reason:'Gerenciador de embeds'});}
async function handleEmbed(i){
 const slash=i.isChatInputCommand()&&i.commandName==='embed';
 if(!slash&&!i.customId?.startsWith('ke:'))return false;
 if(!i.inGuild()||!i.memberPermissions?.has(PermissionFlagsBits.Administrator)){if(slash)await i.reply({content:'Permissão necessária: Administrador.',flags:64});else await i.deferUpdate().catch(()=>{});return true;}
 if(slash){const s={id:randomUUID(),owner:i.user.id,guild:i.guildId,d:{hex:'5865F2'},channel:i.channelId};sessions.set(s.id,s);arm(s);await i.reply({...panel(s),flags:MessageFlags.Ephemeral});return true;}
 const [,id,a]=i.customId.split(':');const s=sessions.get(id);
 if(!s||s.owner!==i.user.id||s.guild!==i.guildId||s.busy){await i.deferUpdate().catch(()=>{});return true;}
 s.busy=true;arm(s);
 try{
 if(a==='edit'){if(i.values[0]==='link'){await i.update({content:'**Tipo de botão**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':linktype',options:[{label:'URL externa',value:'url'},{label:'Canal do Discord',value:'channel'},{label:'Mensagem do Discord',value:'message'}]}),row(button(s,'back','Voltar'))]});return true;}if(i.values[0]==='upload'){await i.update({content:'**Enviar imagem ou GIF**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':uploadpick',options:uploads.map((value,n)=>({value,label:uploadLabels[n]}))}),row(button(s,'back','Voltar'))]});return true;}await i.showModal(modal(s,i.values[0]));return true;}
 if(a==='linktype'){s.linkType=i.values[0];if(s.linkType==='channel'){await i.update({content:'**Selecione o canal de destino**',embeds:[],components:[row({type:8,custom_id:'ke:'+s.id+':linkchannel',placeholder:'Canal de destino'}),row(button(s,'back','Voltar'))]});return true;}await i.showModal(modal(s,'link'));return true;}
 if(a==='linkchannel'){s.linkDestination='https://discord.com/channels/'+s.guild+'/'+i.values[0];const m=modal(s,'link');m.components=m.components.filter(r=>r.components[0].custom_id!=='linkUrl');await i.showModal(m);return true;}
 if(a==='uploadpick'){const key=i.values[0];if(!uploads.includes(key))throw Error('Área inválida.');await i.showModal({title:'Enviar imagem ou GIF',custom_id:'ke:'+s.id+':upload-'+key,components:[{type:18,label:'Imagem ou GIF',component:{type:19,custom_id:'file',min_values:1,max_values:1,required:true}}]});return true;}
 if(a.startsWith('upload-')){const key=a.slice(7);if(!uploads.includes(key))throw Error('Área inválida.');const files=i.fields.getUploadedFiles('file');const attachment=files.first();if(!attachment||!/^image\/(png|jpeg|gif|webp)$/i.test(attachment.contentType||''))throw Error('Envie PNG, JPG, WEBP ou GIF.');if(attachment.size>10*1024*1024)throw Error('Limite de 10 MB por imagem.');await i.deferUpdate();s.d[key]=attachment.url;await i.editReply(panel(s));return true;}
 if(a.startsWith('modal-')){
 const kind=a.slice(6),v={};for(const [k] of fields[kind])v[k]=kind==='link'&&k==='linkUrl'&&s.linkType==='channel'?s.linkDestination:i.fields.getTextInputValue(k).trim();
 const next=structuredClone(s.d);
 if(kind==='hex'){const h=v.hex.replace(/^#/,'');if(!/^[0-9a-f]{6}$/i.test(h))throw Error('HEX inválido.');next.hex=h.toUpperCase();}
 else if(kind==='field'){if(!v.fieldName||!v.fieldValue)throw Error('Preencha título e conteúdo.');next.fields??=[];if(next.fields.length>=25)throw Error('Limite de 25 campos.');next.fields.push({name:v.fieldName,value:v.fieldValue,inline:v.inline.toLowerCase()==='sim'});}
 else if(kind==='link'){if(!v.linkLabel||!v.linkUrl)throw Error('Preencha texto e URL.');url(v.linkUrl);if(s.linkType==='message'&&!/^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/.test(v.linkUrl))throw Error('Informe o link de uma mensagem do Discord.');next.links??=[];if(next.links.length>=25)throw Error('Limite de 25 botões.');next.links.push({label:v.linkLabel,url:v.linkUrl,emoji:v.linkEmoji});}
 else if(kind==='model'){if(!v.modelName)throw Error('Informe o nome do modelo.');const db=load();const g=db[s.guild]??={models:{},messages:{}};g.models[v.modelName]=next;save(db);}
 else {for(const [k,val] of Object.entries(v)){if(/url|icon|avatar|thumbnail|^image$/i.test(k)&&val)url(val);next[k]=val;}}
 payload(next);s.d=next;
 }else if(a==='color'){if(i.values[0]==='custom'){await i.showModal(modal(s,'hex'));return true;}s.d.hex=i.values[0];}
 else if(a==='channel'){if(s.target)throw Error('Não é possível mover uma mensagem publicada.');s.channel=i.values[0];}
 else if(a==='clearfield')s.d.fields?.pop();
 else if(a==='clearlink')s.d.links?.pop();
 else if(a==='new'){s.d={hex:'5865F2'};s.target=null;}
 else if(a==='manage'||a==='models'){
 const g=load()[s.guild]||{models:{},messages:{}};const entries=Object.entries(a==='manage'?g.messages:g.models).slice(-25);
 if(!entries.length)throw Error('Nenhum registro encontrado.');
 await i.update({content:a==='manage'?'**Embeds publicados**':'**Modelos salvos**',embeds:[],components:[row({type:3,custom_id:'ke:'+s.id+':'+(a==='manage'?'pickmsg':'pickmodel'),options:entries.map(([k,v],n)=>({label:(a==='manage'?(v.d.title||v.d.name||'Embed')+' '+k:k).slice(0,100),value:String(n)}))}),row(button(s,'back','Voltar'))]});s.choices=entries;return true;
 }else if(a==='pickmsg'||a==='pickmodel'){const [k,v]=s.choices[Number(i.values[0])];s.d=structuredClone(a==='pickmsg'?v.d:v);s.target=a==='pickmsg'?k:null;if(s.target)s.channel=v.channel;}
 else if(a==='publish'||a==='delete'){
 await i.deferUpdate();
 const previous=locks.get(s.channel)||Promise.resolve();let release;const gate=new Promise(r=>release=r);const queued=previous.then(()=>gate);locks.set(s.channel,queued);await previous;
 try{
 const channel=await i.guild.channels.fetch(s.channel);if(!channel||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type))throw Error('Selecione um canal de texto.');
 if(!channel.permissionsFor(i.guild.members.me)?.has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.SendMessages]))throw Error('Kiana precisa de acesso ao canal e Gerenciar Webhooks.');
 const db=load(),g=db[s.guild]??={models:{},messages:{}};
 if(a==='delete'){if(!s.target||!g.messages[s.target])throw Error('Selecione um embed publicado.');const old=g.messages[s.target];const hooks=await channel.fetchWebhooks();const h=hooks.get(old.hook);if(!h||h.owner?.id!==i.client.user.id)throw Error('Webhook indisponível.');await h.deleteMessage(s.target);delete g.messages[s.target];s.target=null;s.d={hex:'5865F2'};}
 else {const p=payload(s.d);if(!p.content&&!p.embeds.length)throw Error('Adicione conteúdo antes de publicar.');const old=s.target&&g.messages[s.target];let h;if(old){h=(await channel.fetchWebhooks()).get(old.hook);if(!h||h.owner?.id!==i.client.user.id)throw Error('Webhook indisponível.');if((old.d.name||'')!==(s.d.name||'')||(old.d.avatar||'')!==(s.d.avatar||''))throw Error('Para alterar o perfil de uma mensagem publicada, crie uma nova publicação.');await h.editMessage(s.target,p);}else{h=await hook(channel,i.client);const m=await h.send({...p,username:s.d.name||'Kiana',avatarURL:url(s.d.avatar)||i.client.user.displayAvatarURL()});s.target=m.id;}g.messages[s.target]={channel:channel.id,hook:h.id,d:s.d};}
 save(db);await i.editReply(panel(s));return true;
 }finally{release();if(locks.get(s.channel)===queued)locks.delete(s.channel);}
 }
 await i.update(panel(s));return true;
 }catch(e){const msg={content:e.message?.startsWith('Invalid')?'Dados inválidos.':String(e.message||'Falha na operação.').slice(0,300),flags:64};if(i.deferred||i.replied)await i.followUp(msg).catch(()=>{});else await i.reply(msg).catch(()=>{});return true;}
 finally{s.busy=false;arm(s);}
}
module.exports={command,handleEmbed,colors,payload};
