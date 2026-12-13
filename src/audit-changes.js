'use strict';
const {PermissionFlagsBits:P,ChannelType,AuditLogEvent:A,escapeMarkdown}=require('discord.js');
const {translator}=require('./i18n');
const labels={
  "name": "Nome",
  "topic": "Descrição do canal",
  "parent_id": "Categoria",
  "position": "Posição",
  "type": "Tipo",
  "color": "Cor",
  "colors": "Cores",
  "hoist": "Exibir cargo separadamente",
  "mentionable": "Cargo mencionável",
  "permissions": "Permissões do cargo",
  "allow": "Permissões permitidas",
  "deny": "Permissões negadas",
  "permission_overwrites": "Permissões específicas do canal",
  "nsfw": "Restrição de idade",
  "rate_limit_per_user": "Modo lento",
  "default_thread_rate_limit_per_user": "Modo lento padrão de tópicos",
  "bitrate": "Taxa de áudio",
  "user_limit": "Limite de usuários",
  "rtc_region": "Região de voz",
  "video_quality_mode": "Qualidade de vídeo",
  "default_auto_archive_duration": "Arquivamento automático padrão",
  "auto_archive_duration": "Arquivamento automático",
  "archived": "Arquivado",
  "locked": "Bloqueado",
  "invitable": "Permitir convites ao tópico",
  "communication_disabled_until": "Silenciamento até",
  "mute": "Microfone silenciado pelo servidor",
  "deaf": "Áudio desativado pelo servidor",
  "nick": "Apelido",
  "avatar_hash": "Avatar",
  "icon_hash": "Ícone",
  "banner_hash": "Banner",
  "splash_hash": "Imagem de convite",
  "discovery_splash_hash": "Imagem de descoberta",
  "description": "Descrição",
  "afk_channel_id": "Canal AFK",
  "afk_timeout": "Tempo para AFK",
  "system_channel_id": "Canal de sistema",
  "rules_channel_id": "Canal de regras",
  "public_updates_channel_id": "Canal de atualizações",
  "safety_alerts_channel_id": "Canal de alertas",
  "widget_channel_id": "Canal do widget",
  "widget_enabled": "Widget ativado",
  "owner_id": "Proprietário",
  "verification_level": "Nível de verificação",
  "default_message_notifications": "Notificações padrão",
  "explicit_content_filter": "Filtro de conteúdo explícito",
  "mfa_level": "Autenticação de dois fatores",
  "preferred_locale": "Idioma preferido",
  "vanity_url_code": "Convite personalizado",
  "max_age": "Validade do convite",
  "max_uses": "Limite de usos",
  "uses": "Usos",
  "temporary": "Associação temporária",
  "code": "Código do convite",
  "channel_id": "Canal",
  "inviter_id": "Criador do convite",
  "roles": "Cargos",
  "available": "Disponível",
  "tags": "Tags",
  "available_tags": "Tags disponíveis",
  "applied_tags": "Tags aplicadas",
  "unicode_emoji": "Emoji Unicode",
  "format_type": "Formato",
  "flags": "Indicadores",
  "$add": "Cargos adicionados",
  "$remove": "Cargos removidos"
};
const permissions={
  "CreateInstantInvite": "Criar convites",
  "KickMembers": "Expulsar membros",
  "BanMembers": "Banir membros",
  "Administrator": "Administrador",
  "ManageChannels": "Gerenciar canais",
  "ManageGuild": "Gerenciar servidor",
  "ViewAuditLog": "Ver registro de auditoria",
  "ViewChannel": "Ver canal",
  "SendMessages": "Enviar mensagens",
  "ManageMessages": "Gerenciar mensagens",
  "ReadMessageHistory": "Ler histórico de mensagens",
  "MentionEveryone": "Mencionar todos",
  "ManageRoles": "Gerenciar cargos",
  "ManageWebhooks": "Gerenciar webhooks",
  "Connect": "Conectar",
  "Speak": "Falar",
  "MuteMembers": "Silenciar membros",
  "DeafenMembers": "Desativar áudio de membros",
  "MoveMembers": "Mover membros",
  "ModerateMembers": "Moderar membros",
  "SendMessagesInThreads": "Enviar mensagens em tópicos",
  "ManageThreads": "Gerenciar tópicos",
  "EmbedLinks": "Inserir links",
  "AttachFiles": "Anexar arquivos",
  "AddReactions": "Adicionar reações"
};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)&&o[k]!==undefined;
const hasValue=v=>v!==undefined&&v!==null&&!(typeof v==='string'&&!v.trim())&&!(Array.isArray(v)&&!v.length);
const cut=(s,n)=>String(s).length<=n?String(s):String(s).slice(0,n-1)+'…';
const text=s=>escapeMarkdown(String(s)).replace(/<(?=[@#])/g,'<\u200b');
const human=k=>String(k).replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2');
function permissionNames(value,t){
  try{
    const bits=BigInt(value);if(bits===0n)return t('Nenhum');
    const names=[],seen=new Set();let known=0n;
    for(const [key,flag] of Object.entries(P)){
      if(typeof flag!=='bigint'||flag<=0n||seen.has(flag))continue;
      seen.add(flag);
      if((bits&flag)===flag){known|=flag;names.push(permissions[key]?t(permissions[key]):human(key));}
    }
    if((bits&~known)!==0n)names.push('0x'+(bits&~known).toString(16));
    return names.join(', ')||String(value);
  }catch{return text(value);}
}
function channelName(guild,id){const c=guild?.channels?.cache?.get(String(id));return c?text(c.name)+' (<#'+id+'>)':'<#'+id+'>';}
function roleName(guild,v){
  const id=typeof v==='object'?v.id:v;
  if(!id)return text(JSON.stringify(v));
  const name=typeof v==='object'?v.name:guild?.roles?.cache?.get(String(id))?.name;
  return (name?text(name)+' ':'')+'(<@&'+id+'>)';
}
function formatValue(key,v,guild,t){
  if(v===undefined)return t('Valor não informado pelo Discord');
  if(v===null)return t('Nenhum');
  if(v==='')return t('Vazio');
  if(typeof v==='boolean')return t(v?'Sim':'Não');
  if(['permissions','allow','deny'].includes(key))return permissionNames(v,t);
  if(['parent_id','channel_id','afk_channel_id','system_channel_id','rules_channel_id','public_updates_channel_id','safety_alerts_channel_id','widget_channel_id'].includes(key))return channelName(guild,v);
  if(['owner_id','inviter_id'].includes(key))return '<@'+v+'>';
  if(key==='communication_disabled_until'){
    const ms=Date.parse(v);return Number.isFinite(ms)?'<t:'+Math.floor(ms/1000)+':F>':text(v);
  }
  if(['color','primary_color','secondary_color','tertiary_color'].includes(key)&&Number.isInteger(v))return '#'+v.toString(16).padStart(6,'0').toUpperCase();
  if(key==='bitrate'&&typeof v==='number')return (v/1000)+' kbps';
  if(['rate_limit_per_user','default_thread_rate_limit_per_user','afk_timeout','max_age'].includes(key)&&typeof v==='number')return v===0?t(key==='max_age'?'Sem expiração':'Desativado'):v+' s';
  if(['user_limit','max_uses'].includes(key)&&v===0)return t('Sem limite');
  if(['auto_archive_duration','default_auto_archive_duration'].includes(key)&&typeof v==='number')return v+' min';
  if(key==='type'&&typeof v==='number')return ChannelType[v]?human(ChannelType[v]):String(v);
  if(Array.isArray(v)){
    if(!v.length)return t('Nenhum');
    if(['$add','$remove','roles'].includes(key))return v.map(x=>roleName(guild,x)).join(', ');
    if(key==='permission_overwrites')return v.map(x=>{
      const who=x.type===0?roleName(guild,x.id):'<@'+x.id+'>';
      return who+' | '+t('Permissões permitidas')+': '+permissionNames(x.allow??0,t)+' | '+t('Permissões negadas')+': '+permissionNames(x.deny??0,t);
    }).join('\n');
    return v.map(x=>typeof x==='object'?text(JSON.stringify(x)):text(x)).join('\n');
  }
  if(typeof v==='object')return text(JSON.stringify(v));
  return text(v);
}
function auditChangeFields(entry,guild,config){
  const t=translator(config),fields=[];
  for(const c of entry.changes||[]){
    if(!c.key)continue;
    const name=cut(labels[c.key]?t(labels[c.key]):human(c.key),256);
    // Member-role changes are deltas, not complete snapshots of a member's roles.
    let before=own(c,'old')&&hasValue(c.old)?formatValue(c.key,c.old,guild,t):null;
    let after=own(c,'new')&&hasValue(c.new)?formatValue(c.key,c.new,guild,t):null;
    if(c.key==='$add'&&after!==null){before=null;}
    if(c.key==='$remove'){
      if(before===null&&after!==null)before=after;
      after=before!==null?t('Removido'):null;
    }
    if(before===null&&after===null)continue;
    // Bound both sides separately so a long previous value cannot hide the new one.
    const half=470;
    const shown=v=>v.length>half?cut(v,half-25)+' ('+t('Valor truncado')+')':v;
    const lines=[];
    if(before!==null)lines.push('**'+t('Antes')+':** '+shown(before));
    if(after!==null)lines.push('**'+t('Depois')+':** '+shown(after));
    fields.push({name,value:cut(lines.join('\n'),1024)});
  }
  return fields;
}
function categoryTitle(entry,title,guild){
  const type=entry.target?.type??guild?.channels?.cache?.get(entry.targetId)?.type??entry.changes?.find(c=>c.key==='type')?.new??entry.changes?.find(c=>c.key==='type')?.old;
  if(type!==ChannelType.GuildCategory)return title;
  if(entry.action===A.ChannelCreate)return 'Categoria criada';
  if(entry.action===A.ChannelUpdate)return 'Categoria alterada';
  if(entry.action===A.ChannelDelete)return 'Categoria excluída';
  return title;
}
module.exports={auditChangeFields,formatValue,categoryTitle};
