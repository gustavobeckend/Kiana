'use strict';
const path=require('node:path');
const { translator }=require('./i18n');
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
module.exports={editProfileRow,siteUrl};
