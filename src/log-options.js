'use strict';
const categories=[
  {
    "id": "voice_join",
    "label": "Entrada em call",
    "legacy": true
  },
  {
    "id": "voice_leave",
    "label": "Saída de call",
    "legacy": true
  },
  {
    "id": "voice_move",
    "label": "Troca de call",
    "legacy": true
  },
  {
    "id": "message_delete",
    "label": "Mensagens apagadas",
    "legacy": true
  },
  {
    "id": "message_edit",
    "label": "Mensagens editadas",
    "legacy": false
  },
  {
    "id": "message_bulk",
    "label": "Exclusões em massa",
    "legacy": true
  },
  {
    "id": "avatar",
    "label": "Alterações de avatar",
    "legacy": true
  },
  {
    "id": "nickname",
    "label": "Alterações de nickname",
    "legacy": true
  },
  {
    "id": "username",
    "label": "Alterações de nome de usuário",
    "legacy": false
  },
  {
    "id": "member_join",
    "label": "Entrada no servidor",
    "legacy": false
  },
  {
    "id": "member_leave",
    "label": "Saída do servidor",
    "legacy": false
  },
  {
    "id": "ban",
    "label": "Banimentos",
    "legacy": true
  },
  {
    "id": "unban",
    "label": "Desbanimentos",
    "legacy": true
  },
  {
    "id": "kick",
    "label": "Expulsões",
    "legacy": true
  },
  {
    "id": "timeout",
    "label": "Timeouts e remoções",
    "legacy": true
  },
  {
    "id": "voice_mod",
    "label": "Moderação de voz",
    "legacy": true
  },
  {
    "id": "member_roles",
    "label": "Cargos de membros",
    "legacy": true
  },
  {
    "id": "roles",
    "label": "Criação, edição e exclusão de cargos",
    "legacy": true
  },
  {
    "id": "channels",
    "label": "Criação, edição e exclusão de canais",
    "legacy": true
  },
  {
    "id": "permissions",
    "label": "Permissões de canais",
    "legacy": true
  },
  {
    "id": "server",
    "label": "Configurações do servidor",
    "legacy": true
  },
  {
    "id": "resets",
    "label": "Resets administrativos",
    "legacy": true
  },
  {
    "id": "invites",
    "label": "Criação e exclusão de convites",
    "legacy": false
  },
  {
    "id": "threads",
    "label": "Criação, edição e exclusão de tópicos",
    "legacy": false
  },
  {
    "id": "expressions",
    "label": "Emojis e figurinhas",
    "legacy": false
  }
];
const ids=categories.map(c=>c.id);
function selectedLogs(config){return Array.isArray(config.logEvents)?ids.filter(id=>config.logEvents.includes(id)):categories.filter(c=>c.legacy).map(c=>c.id);}
function enabledLog(config,id){return config.logEnabled!==false&&!!config.logChannelId&&selectedLogs(config).includes(id);}
module.exports={categories,ids,selectedLogs,enabledLog};
