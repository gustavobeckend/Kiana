'use strict';
// Versão em texto dos leaderboards, usada quando a imagem falha.
const { ranking } = require('./stats');
const { activityRanking, voiceTime } = require('./activity');
const { progress } = require('./levels');
const { translator, locale } = require('./i18n');
const { pageData } = require('./leaderboard-card');
function leaderboardEmbed(config, page = 1) {
  const t=translator(config),format=n=>n.toLocaleString(locale(config));
  const ranked = ranking(config);
  const size = 10, pages = Math.max(1, Math.ceil(ranked.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    title: t("Leaderboard de bombas"),
    color: 0x5865F2,
    description: ranked.length ? ranked.slice(start,start+size).map((s,i) =>
      '**' + (start+i+1) + '.** <@' + s.id + '>\n' + format(s.points) + ' '+t('pontos')+' | ' + format(s.bombs) + (s.bombs === 1 ? ' '+t('bomba') : ' '+t('bombas'))
    ).join('\n\n') : t("Ninguém recebeu uma bomba ainda."),
    footer: { text: t('Página')+' ' + current + '/' + pages + ' | ' + format(ranked.length) + ' '+t('participantes') }
  };
}
function xpEmbed(config, activity, page=1) {
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config));
  const ranked=activityRanking(activity),pages=Math.max(1,Math.ceil(ranked.length/10));
  const current=Math.min(Math.max(1,page),pages),start=(current-1)*10;
  return {title:t('Leaderboard de XP'),color:0x5865F2,
    description:ranked.length?ranked.slice(start,start+10).map((s,i)=>'**'+(start+i+1)+'.** <@'+s.id+'>\n'+t('Nível')+' '+progress(s.xp).level+'\n'+fmt(s.xp)+' XP\n'+fmt(s.messages)+' '+t('mensagens')+'\n'+voiceTime(s.voiceMs)+'\n'+fmt(progress(s.xp).current)+' / '+fmt(progress(s.xp).required)+' XP').join('\n\n'):t('Nenhuma atividade registrada.'),
    footer:{text:t('Página')+' '+current+'/'+pages}};
}
function simpleEmbed(config,activity,page,mode){
  const t=translator(config),fmt=n=>n.toLocaleString(locale(config)),data=pageData(config,page,mode,activity);
  const metric=p=>mode==='call'?voiceTime(p.voiceMs):fmt(p.messages)+' '+t('mensagens');
  const line=p=>'**#'+p.place+'** <@'+p.id+'>\n'+metric(p);
  return {title:t(mode==='call'?'Leaderboard de call':'Leaderboard de mensagens'),color:0x9f4678,
    description:data.champion?'**'+t('PRIMEIRO COLOCADO')+'**\n'+line(data.champion)+(data.rows.length?'\n\n'+data.rows.map(line).join('\n'):''):t('Nenhuma atividade registrada.'),
    footer:{text:t('Página')+' '+data.current+'/'+data.pages}};
}
module.exports = { leaderboardEmbed, xpEmbed, simpleEmbed };
