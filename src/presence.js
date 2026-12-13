'use strict';
const {ActivityType}=require('discord.js');
const {randomInt}=require('node:crypto');
const INTERVAL_MS=5*60*1000;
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
function startPresence(client){
  const next=createRotation();
  const update=()=>{
    if(!client.isReady())return;
    try{client.user.setPresence({status:'online',activities:[next()]});}
    catch(error){console.error('Falha ao atualizar atividade da Kiana:',error.message);}
  };
  update();
  const timer=setInterval(update,INTERVAL_MS);timer.unref();
  return ()=>clearInterval(timer);
}
module.exports={games,shows,createRotation,startPresence,INTERVAL_MS};
