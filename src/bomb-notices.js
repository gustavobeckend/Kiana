'use strict';
const {randomInt}=require('node:crypto');
const {translator}=require('./i18n');
const phrases=[
  "Não sei, algo mudou, mas não sei o que é.",
  "A partir de agora, isso vai virar uma festa!",
  "Bom, não sei que adm vocês irritaram, mas acho que ele veio devolver o favor.",
  "Vish... nem digo nada, melhor eu até parar de digitar...",
  "Imagina o quão legal seria se tudo explodisse?!",
  "Tá tudo tão tranquilo por aqui... até demais.",
  "Se eu fosse vocês, pensaria duas vezes antes de mandar a próxima mensagem.",
  "Acabei de ouvir um clique estranho. Deve ser impressão minha...",
  "Nada de suspeito acontecendo por aqui. Absolutamente nada.",
  "Espero que vocês tenham sorte hoje. Acho que vão precisar."
];
function noticePlan(ids,config,random=randomInt){
  const t=translator(config),result=[];
  let remaining=[],last=null;
  for(const id of new Set(ids)){
    if(!remaining.length)remaining=[...phrases];
    // Avoid the same phrase on adjacent channels even across a cycle boundary.
    let candidates=remaining.filter(p=>p!==last);
    if(!candidates.length)candidates=remaining;
    const phrase=candidates[random(candidates.length)];
    remaining.splice(remaining.indexOf(phrase),1);
    result.push({id,content:t(phrase)});last=phrase;
  }
  return result;
}
function newlyActiveChannels(previous,next){
  if(!next.enabled)return [];
  const existing=new Set(previous.enabled?previous.channelIds||[]:[]);
  return [...new Set(next.channelIds||[])].filter(id=>!existing.has(id));
}
async function announceActivation(guild,previous,next,store){
  const plan=noticePlan(newlyActiveChannels(previous,next),next);
  let sent=0,failed=0;
  await Promise.all(plan.map(async({id,content})=>{
    const latest=store.get(guild.id);
    if(!latest.enabled||!latest.channelIds.includes(id))return;
    const channel=guild.channels.cache.get(id);
    try{
      if(!channel||typeof channel.send!=='function')throw Error('Canal indisponível');
      await channel.send({content,allowedMentions:{parse:[]}});sent++;
    }catch(error){failed++;console.error('Falha no aviso de ativação das bombas no canal '+id+':',error.message);}
  }));
  return {sent,failed};
}
module.exports={phrases,noticePlan,newlyActiveChannels,announceActivation};
