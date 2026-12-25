'use strict';
const { SlashCommandBuilder, MessageFlags }=require('discord.js');
const path=require('node:path');
const { translator,localizations }=require('./i18n');
const command=new SlashCommandBuilder().setName('site').setDescription('Envia um botão que abre o site da Kiana e da Nyvora').setDescriptionLocalizations(localizations('Send a button that opens the Kiana and Nyvora website','Envía un botón que abre el sitio de Kiana y Nyvora','Envia um botão que abre o site da Kiana e da Nyvora')).setDMPermission(false);
// Null while the site is not configured or not running.
function siteUrl(route){
  try{
    if(!process.env.DUALITY_PATH||!process.env.DUALITY_URL)return null;
    if(!require(path.resolve(process.env.DUALITY_PATH,'server.js')).isReady())return null;
    return new URL(route,process.env.DUALITY_URL).href;
  }catch{return null;}
}
const linkRow=(label,url)=>[{type:1,components:[{type:2,style:5,label,url}]}];
// The profile message is public and stays in the channel, so its button uses the
// regular login link: a personal ticket would expire and only work for one person.
function editProfileRow(config){
  const url=siteUrl('/api/login?module=profile');
  return url?linkRow(translator(config)('Editar perfil'),url):[];
}
async function handleSite(i,store){
  if(!i.isChatInputCommand()||i.commandName!=='site')return false;
  const url=siteUrl('/'),t=translator(i.guildId?store.get(i.guildId):{});
  if(url)await i.reply({components:linkRow(t('Abrir site'),url)});
  else await i.reply({content:t('Site indisponível.'),flags:MessageFlags.Ephemeral});
  return true;
}
module.exports={command,handleSite,editProfileRow,siteUrl};
