'use strict';
// Versão em texto dos leaderboards, usada quando a imagem falha.
const { voiceTime } = require('./activity');
const { progress } = require('./levels');
const { translator, locale } = require('./i18n');
const { pageData } = require('./leaderboard-card');
// Mesmas páginas da imagem: o top 3 abre a primeira.
const listed=data=>data.current===1?[...data.podium,...data.rows]:data.rows;
function embed(config,activity,page,mode,{title,color,empty,line,footer=()=>''}){
  const t=translator(config),data=pageData(config,page,mode,activity);
  return {title:t(title),color,description:listed(data).map(line).join('\n\n')||t(empty),footer:{text:t('Página')+' '+data.current+'/'+data.pages+footer(data)}};
}
function leaderboardEmbed(config,page=1){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  return embed(config,{},page,'bomb',{title:'Leaderboard de bombas',color:0x5865F2,empty:'Ninguém recebeu uma bomba ainda.',
    line:p=>'**'+p.place+'.** <@'+p.id+'>\n'+fmt(p.points)+' '+t('pontos')+' | '+fmt(p.bombs)+' '+t(p.bombs===1?'bomba':'bombas'),
    footer:data=>' | '+fmt(data.total)+' '+t('participantes')});
}
function xpEmbed(config,activity,page=1){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  return embed(config,activity,page,'xp',{title:'Leaderboard de XP',color:0x5865F2,empty:'Nenhuma atividade registrada.',
    line:p=>{const lv=progress(p.xp);return '**'+p.place+'.** <@'+p.id+'>\n'+t('Nível')+' '+lv.level+'\n'+fmt(p.xp)+' XP\n'+fmt(p.messages)+' '+t('mensagens')+'\n'+voiceTime(p.voiceMs)+'\n'+fmt(lv.current)+' / '+fmt(lv.required)+' XP';}});
}
function simpleEmbed(config,activity,page,mode){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  return embed(config,activity,page,mode,{title:mode==='call'?'Leaderboard de call':'Leaderboard de mensagens',color:0x9f4678,empty:'Nenhuma atividade registrada.',
    line:p=>'**'+p.place+'.** <@'+p.id+'>\n'+(mode==='call'?voiceTime(p.voiceMs):fmt(p.messages)+' '+t('mensagens'))});
}
module.exports = { leaderboardEmbed, xpEmbed, simpleEmbed };
