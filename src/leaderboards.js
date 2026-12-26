'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {SlashCommandBuilder,PermissionFlagsBits:P,ChannelType,MessageFlags}=require('discord.js');
const {ranking}=require('./stats');
const {activityRanking}=require('./activity');
const {xpEnabled}=require('./xp-system');
const {pageData,leaderboardSvg,pngFromSvg}=require('./leaderboard-card');
const {leaderboardEmbed,xpEmbed,simpleEmbed}=require('./leaderboard-embeds');
const {translator,localizations}=require('./i18n');

const NAMES=['xp','call','messages','bomb','global-xp','global-bomb'];
const TITLES={xp:'Leaderboard de XP',bomb:'Ranking de bombas do servidor',call:'Leaderboard de call',messages:'Leaderboard de mensagens'};
const BUTTON='leaderboard:';
const REFRESH_MS=600000;
// Por quanto tempo a seta de quem subiu ou desceu continua aparecendo.
const MOVE_MS=7*86400000;
const MAX_POSITIONS=500;
const UNKNOWN_MESSAGE=10008;
const allowedMentions={parse:[]};
const CHANNELS=[ChannelType.GuildText,ChannelType.GuildAnnouncement];

const choice=(value,pt,en,es)=>({name:pt,name_localizations:localizations(en,es,pt),value});
const command=new SlashCommandBuilder().setName('placar').setNameLocalizations(localizations('scoreboard','marcador','placar'))
  .setDescription('Fixa num canal um leaderboard que se atualiza sozinho').setDescriptionLocalizations(localizations('Keep a leaderboard in a channel that updates itself','Fija en un canal una clasificación que se actualiza sola','Fixa num canal um leaderboard que se atualiza sozinho'))
  .setDefaultMemberPermissions(P.ManageGuild).setDMPermission(false)
  .addStringOption(o=>o.setName('tipo').setNameLocalizations(localizations('type','tipo','tipo')).setDescription('Leaderboard').setDescriptionLocalizations(localizations('Leaderboard','Clasificación','Leaderboard')).setRequired(true).addChoices(
    choice('xp','XP','XP','XP'),choice('call','Call','Voice','Voz'),choice('messages','Mensagens','Messages','Mensajes'),choice('bomb','Bombas','Bombs','Bombas'),
    choice('global-xp','XP global','Global XP','XP global'),choice('global-bomb','Bombas global','Global bombs','Bombas global')))
  .addChannelOption(o=>o.setName('canal').setNameLocalizations(localizations('channel','canal','canal')).setDescription('Canal do placar. Deixe vazio para desligar').setDescriptionLocalizations(localizations('Leaderboard channel. Leave empty to turn off','Canal del marcador. Déjalo vacío para desactivar','Canal do placar. Deixe vazio para desligar')).addChannelTypes(...CHANNELS).setRequired(false));

const isGlobal=name=>name.startsWith('global-');
const modeOf=name=>isGlobal(name)?name.slice(7):name;

// Cada posição é [lugar, lugar anterior, quando mudou]. Subidas seguidas se somam até a pessoa descer, e vice-versa.
function moveOf(position,now){return position?.length===3&&now-position[2]<=MOVE_MS?position[1]-position[0]:0;}
function updatePositions(old={},ranked,now){
  let changed=false;const next={};
  ranked.slice(0,MAX_POSITIONS).forEach(({id},i)=>{
    const place=i+1,previous=old[id];
    if(previous?.[0]===place){next[id]=previous;return;}
    changed=true;
    if(!previous){next[id]=[place];return;}
    const move=moveOf(previous,now),same=move!==0&&move>0===previous[0]>place;
    next[id]=[place,same?previous[1]:previous[0],now];
  });
  return changed||Object.keys(old).length!==Object.keys(next).length?next:old;
}
function pageButtons(t,name,{current,pages}){
  if(pages<2)return [];
  const button=(label,page)=>({type:2,style:2,label:t(label),custom_id:BUTTON+name+':'+page,disabled:page<1||page>pages});
  return [{type:1,components:[button('Anterior',current-1),button('Próxima',current+1)]}];
}

class Leaderboards{
  constructor(client,store,activity,file=path.join(__dirname,'..','data','leaderboards.json')){
    Object.assign(this,{client,store,activity,file,dirty:false,shown:new Map(),queue:new Map(),refreshing:false});
    this.positions={};
    try{this.positions=JSON.parse(fs.readFileSync(file,'utf8'));}
    catch(error){if(error.code!=='ENOENT')console.error('Falha ao ler as posições dos leaderboards:',error.message);}
  }
  start(){
    void this.refresh();
    this.timer=setInterval(()=>void this.refresh(),REFRESH_MS);this.timer.unref();
  }
  stop(){clearInterval(this.timer);this.save();}
  save(){
    if(!this.dirty)return;
    try{
      fs.mkdirSync(path.dirname(this.file),{recursive:true});
      fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.positions),{mode:0o600});fs.renameSync(this.file+'.tmp',this.file);
      this.dirty=false;
    }catch(error){console.error('Falha ao salvar as posições dos leaderboards:',error.message);}
  }
  available(guildId,name){return isGlobal(name)||name==='bomb'||xpEnabled(this.store.get(guildId));}
  source(guildId,name){
    const local=this.store.get(guildId),global=isGlobal(name);
    return {mode:modeOf(name),config:global?{...this.store.global(),lang:local.lang,immuneRoles:[]}:local,
      activity:(global?this.activity.globalData():this.activity.guildData(guildId))||{}};
  }
  // Confere quem mudou de lugar desde a última vez.
  track(guildId,name){
    const {mode,config,activity}=this.source(guildId,name),key=(isGlobal(name)?'global':guildId)+':'+mode;
    const old=this.positions[key],next=updatePositions(old,mode==='bomb'?ranking(config):activityRanking(activity,mode),Date.now());
    if(next!==old&&(old||Object.keys(next).length)){this.positions[key]=next;this.dirty=true;}
    return next;
  }
  async draw(guild,name,page=1){
    this.activity.tick();
    const {mode,config,activity}=this.source(guild.id,name),positions=this.track(guild.id,name),now=Date.now();
    const {current,pages}=pageData(config,page,mode,activity);
    const svg=await leaderboardSvg(guild,config,page,mode,activity,id=>moveOf(positions[id],now));
    return {mode,config,activity,current,pages,svg};
  }
  // Vai completo, com as partes vazias, porque também substitui a página anterior.
  async payload(name,{mode,config,activity,current,pages,svg}){
    const t=translator(config),message={content:'',embeds:[],files:[],attachments:[],components:pageButtons(t,name,{current,pages}),allowedMentions};
    try{message.files.push({attachment:await pngFromSvg(svg),name:'leaderboard-'+mode+'.png',description:t(TITLES[mode])});}
    catch(error){
      console.error('Falha ao renderizar leaderboard:',error.message);
      message.embeds.push(mode==='xp'?xpEmbed(config,activity,current):mode==='bomb'?leaderboardEmbed(config,current):simpleEmbed(config,activity,current,mode));
    }
    return message;
  }

  board(guildId,name){return this.store.get(guildId).boards?.[name];}
  setBoardRecord(guildId,name,record){
    const config=this.store.get(guildId),boards={...config.boards};
    if(record)boards[name]=record;else delete boards[name];
    this.store.set(guildId,{...config,boards});
  }
  // Publica na hora, para que um problema de permissão apareça para quem está configurando.
  async setBoard(guild,name,channelId){
    const t=translator(this.store.get(guild.id));
    if(!NAMES.includes(name))throw Error('Leaderboard inválido.');
    if(channelId){
      if(!this.boardChannel(guild,channelId))throw Error(t('Escolha um canal de texto em que eu possa ver, enviar mensagens e anexar arquivos.'));
      if(!this.available(guild.id,name))throw Error(t('O sistema de XP está desativado neste servidor.'));
    }
    const old=this.board(guild.id,name);
    if(channelId&&old?.channelId===channelId)return this.update(guild,name,true);
    const next=channelId?{channelId}:undefined;
    this.setBoardRecord(guild.id,name,next);
    if(next){
      try{await this.update(guild,name,true);}
      catch(error){if(this.board(guild.id,name)?.channelId===channelId)this.setBoardRecord(guild.id,name,old);throw error;}
    }
    if(old)await this.remove(guild,old);
  }
  boardChannel(guild,id){
    const channel=guild.channels.cache.get(id),me=guild.members.me;
    return channel&&me&&CHANNELS.includes(channel.type)&&channel.permissionsFor(me)?.has([P.ViewChannel,P.SendMessages,P.AttachFiles])?channel:null;
  }
  // Uma atualização por vez em cada placar.
  update(guild,name,force=false){
    const key=guild.id+':'+name,next=(this.queue.get(key)||Promise.resolve()).catch(()=>{}).then(()=>this.publish(guild,name,force));
    this.queue.set(key,next);
    const clear=()=>{if(this.queue.get(key)===next)this.queue.delete(key);};
    next.then(clear,clear);return next;
  }
  async publish(guild,name,force){
    const board=this.board(guild.id,name);
    if(!board||!this.available(guild.id,name))return;
    const channel=this.boardChannel(guild,board.channelId);
    if(!channel)throw Error('canal do placar indisponível ou sem permissão');
    const drawn=await this.draw(guild,name),key=guild.id+':'+name,hash=createHash('sha256').update(drawn.svg).digest('hex');
    let id=board.messageId;
    try{
      if(id&&!force&&this.shown.get(key)===hash){await channel.messages.fetch({message:id,force:true});return;}
      if(id)await channel.messages.edit(id,await this.payload(name,drawn));
    }catch(error){if(error.code!==UNKNOWN_MESSAGE)throw error;id=undefined;}
    if(!id){
      const sent={channelId:board.channelId,messageId:(await channel.send(await this.payload(name,drawn))).id};
      // Desligado ou trocado de canal enquanto a mensagem era enviada.
      if(this.board(guild.id,name)!==board)return this.remove(guild,sent);
      this.setBoardRecord(guild.id,name,sent);
    }
    this.shown.set(key,hash);
  }
  async remove(guild,{channelId,messageId}){
    if(messageId)await guild.channels.cache.get(channelId)?.messages?.delete(messageId).catch(()=>{});
  }
  async refresh(){
    if(this.refreshing)return;
    this.refreshing=true;
    try{
      this.activity.tick();
      for(const guild of this.client.guilds.cache.values()){
        if(guild.available===false)continue;
        for(const name of NAMES){
          if(!this.available(guild.id,name))continue;
          this.track(guild.id,name);
          if(this.board(guild.id,name))await this.update(guild,name).catch(error=>console.error('Falha ao atualizar o placar fixo:',error.message));
        }
      }
    }catch(error){console.error('Falha ao atualizar os leaderboards:',error.message);}
    finally{this.refreshing=false;this.save();}
  }

  async handle(i){
    const slash=i.isChatInputCommand(),button=i.isButton()&&i.customId.startsWith(BUTTON);
    const isBoard=slash&&i.commandName==='placar';
    if(!button&&!isBoard&&!(slash&&i.commandName.startsWith('leaderboard-')))return false;
    const t=translator(i.guildId?this.store.get(i.guildId):{}),refuse=text=>i.reply({content:t(text),flags:MessageFlags.Ephemeral,allowedMentions});
    if(!i.inGuild()||!i.guild){await refuse('Use este comando em um servidor.');return true;}
    if(isBoard){
      if(!i.memberPermissions?.has(P.ManageGuild)){await refuse('Você precisa da permissão Gerenciar Servidor.');return true;}
      const name=i.options.getString('tipo',true),channelId=i.options.getChannel('canal')?.id;
      await i.deferReply({flags:MessageFlags.Ephemeral});
      let content;
      try{await this.setBoard(i.guild,name,channelId);content=channelId?t('Placar fixo publicado em')+' <#'+channelId+'>.':t('Placar fixo desligado.');}
      catch(error){content=error.message;}
      await i.editReply({content,allowedMentions});return true;
    }
    const [name,raw]=button?i.customId.slice(BUTTON.length).split(':'):[i.commandName.slice('leaderboard-'.length)];
    if(!NAMES.includes(name))return false;
    if(!this.available(i.guildId,name)){await refuse('O sistema de XP está desativado neste servidor.');return true;}
    // No placar fixo a página abre só para quem clicou.
    if(!button)await i.deferReply();
    else if(i.message.id===this.board(i.guildId,name)?.messageId)await i.deferReply({flags:MessageFlags.Ephemeral});
    else await i.deferUpdate();
    const page=button?Number(raw):i.options.getInteger('pagina')||1;
    await i.editReply(await this.payload(name,await this.draw(i.guild,name,page)));
    return true;
  }
}
module.exports={Leaderboards,command,NAMES,updatePositions,moveOf};
