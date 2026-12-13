'use strict';
const {ActivityType}=require('discord.js');
const {randomInt}=require('node:crypto');
const INTERVAL_MS=2*60*60*1000;
const phrases=["Nada suspeito por aqui.","Hoje eu tô de boa.","Eu não fiz nada.","Um pouco de caos faz bem.","Que a sorte esteja com vocês.","Só observando.","Nem tudo precisa fazer sentido.","O resto é segredo.","Tô preparando umas coisinhas novas.","Preparei uns fogos meio diferentes pra hoje.","Imagina, só imagina: você anda naturalmente e, do nada, BOOOM!... Ih, morreu...","Bora, a saideira! Essa é impossível perder.","Eu até podia desarmar todas elas, mas que graça teria?"];
const games=['VALORANT','Counter-Strike 2','League of Legends','Overwatch 2','Rainbow Six Siege','Rocket League','Apex Legends','Marvel Rivals'];
const shows=['Attack on Titan','Jujutsu Kaisen','Death Note','Cyberpunk: Edgerunners','Breaking Bad','Dark','Arcane','The Mentalist'];
// ActivityType.Streaming is a cosmetic presence, not a video broadcast.
// Use a supported public platform URL; never claim a real live stream.
const streamUrl='https://www.twitch.tv/directory';
function createRotation(random=randomInt){
  const pools=[games,shows],bags=[[],[]],last=[null,null];let kind=random(2);
  return ()=>{
    if(!bags[kind].length)bags[kind]=[...pools[kind]];
    const available=bags[kind].filter(name=>name!==last[kind]);
    const choices=available.length?available:bags[kind];
    const name=choices[random(choices.length)];
    bags[kind].splice(bags[kind].indexOf(name),1);last[kind]=name;
    const activity=kind===0?{name,type:ActivityType.Playing}:{name,type:ActivityType.Streaming,url:streamUrl};
    kind=1-kind;
    return activity;
  };
}
function createStatusRotation(random=randomInt){
  let bag=[],last=null;
  return ()=>{
    if(!bag.length)bag=[...phrases];
    const choices=bag.filter(x=>x!==last);
    const pool=choices.length?choices:bag;
    last=pool[random(pool.length)];bag.splice(bag.indexOf(last),1);
    return {name:'Custom Status',type:ActivityType.Custom,state:last};
  };
}
function createPresenceRotation(random=randomInt){
  const activity=createRotation(random),phrase=createStatusRotation(random);
  let showPhrase=false;
  return ()=>{
    const next=showPhrase?phrase():activity();
    showPhrase=!showPhrase;
    return next;
  };
}
function startPresence(client){
  const next=createPresenceRotation();
  const update=()=>{
    if(!client.isReady())return;
    try{client.user.setPresence({status:'online',activities:[next()]});}
    catch(error){console.error('Falha ao atualizar atividade da Kiana:',error.message);}
  };
  update();
  const timer=setInterval(update,INTERVAL_MS);timer.unref();
  return ()=>clearInterval(timer);
}
module.exports={games,shows,phrases,createRotation,createStatusRotation,createPresenceRotation,startPresence,INTERVAL_MS};
