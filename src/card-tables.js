'use strict';
// Mesas de 21: a mesa fica no canal, e as cartas de cada pessoa aparecem ali só para ela.
const {randomBytes}=require('node:crypto');
const {MessageFlags}=require('discord.js');
const {EconomyError,RULES}=require('./economy');
const cards=require('./cards');
const V2=MessageFlags.IsComponentsV2,EPHEMERAL=MessageFlags.Ephemeral,none={parse:[]};
const PLAYERS=5,LOBBY=120000,PLAY=180000,DEALER_STOPS=17;
const fail=(key,vars)=>{throw new EconomyError(key,vars);};

class CardTables{
  // kit: peças de tela da economia (textos, botões e ícones).
  constructor(economy,kit,{image=cards.handImage}={}){Object.assign(this,{economy,kit,image,games:new Map()});}

  // Abrir e entrar
  async open(i,amount,member){
    this.economy.stake(i.guildId,member.id,amount,member);
    const game={id:randomBytes(6).toString('hex'),guild:i.guildId,amount,host:member.id,state:'lobby',players:[],kiana:null,i,queue:Promise.resolve()};
    this.seat(game,member,i);this.games.set(game.id,game);
    this.timer(game,LOBBY,()=>game.players.length>1?this.start(game):this.cancel(game));
    try{await i.reply({components:(await this.table(game)).components,flags:V2,allowedMentions:none});}
    catch(error){this.cancel(game,false);throw error;}
  }
  seat(game,member,i){game.players.push({id:member.id,member,i,hand:[],done:false,views:[],queue:Promise.resolve()});}
  timer(game,ms,fn){
    clearTimeout(game.timer);
    game.until=Date.now()+ms;
    game.timer=setTimeout(()=>{try{fn();}catch(error){console.error('Falha na mesa de cartas:',error.message);}},ms);game.timer.unref();
  }
  cancel(game,draw=true){
    clearTimeout(game.timer);game.state='cancelled';this.games.delete(game.id);
    for(const p of game.players)this.economy.refund(game.guild,p.id);
    if(draw)this.redraw(game);
  }

  async press(i){
    const [,,id,action]=i.customId.split(':'),game=this.games.get(id),{t,say}=this.kit.tools(game?.guild??i.guildId);
    try{
      if(!game)fail('Essa mesa já acabou.');
      const player=game.players.find(p=>p.id===i.user.id);
      if(action==='join'){
        if(game.state!=='lobby')fail('Essa mesa já começou.');
        if(player)fail('Você já está nesta mesa.');
        if(game.players.length>=PLAYERS)fail('Essa mesa está cheia.');
        if(!this.economy.enabled(game.guild))fail('A economia está desligada neste servidor. Um administrador liga no site, na página Economia.');
        this.economy.checkTable(game.guild,[...game.players.map(p=>p.id),i.user.id],game.amount);
        this.economy.stake(game.guild,i.user.id,game.amount,i.member);this.seat(game,i.member,i);
        // As cartas saem por esta interação, então ela precisa ser confirmada antes.
        await i.deferUpdate();
        if(game.state==='lobby'&&game.players.length===PLAYERS)return this.start(game);
        return this.redraw(game);
      }
      if(!player)fail('Você não está nesta mesa.');
      if(action==='leave'||action==='start'){
        if(game.state!=='lobby')fail('Essa mesa já começou.');
        if(action==='start'&&player.id!==game.host)fail('Só quem abriu a mesa pode começar.');
        if(action==='start'){
          // Uma mesa aberta por mensagem (k.21) não tem como mandar cartas só para uma pessoa; este clique tem.
          if(player.i.fromMessage){await i.deferUpdate();if(game.state!=='lobby')return;player.i=i;}
          this.start(game);
        }
        else if(player.id===game.host)this.cancel(game);
        else{this.economy.refund(game.guild,player.id);game.players.splice(game.players.indexOf(player),1);this.redraw(game);}
        return i.deferred||i.deferUpdate();
      }
      if(game.state!=='playing')fail('Essa mesa já acabou.');
      if(action==='hand'){
        await i.deferReply({flags:EPHEMERAL});
        player.views.push(p=>i.editReply({...p,flags:V2}));return this.refresh(game,player);
      }
      if(player.done)fail('Você já jogou. Espere os outros.');
      if(action==='hit'){player.hand.push(game.deck.pop());player.done=cards.points(player.hand)>=21;}
      else if(action==='stand')player.done=true;
      else return i.deferUpdate();
      const ended=this.check(game);
      await i.deferUpdate();
      if(!ended){await this.refresh(game,player);if(player.done)await this.redraw(game);}
    }catch(error){
      if(!(error instanceof EconomyError))throw error;
      const body={components:this.kit.card(this.kit.text(say(error.key,error.vars))),flags:V2|EPHEMERAL,allowedMentions:none};
      await(i.deferred||i.replied?i.followUp(body):i.reply(body));
    }
  }

  // Partida
  start(game){
    game.state='playing';game.deck=cards.deck(this.economy.random);
    const deal=()=>game.deck.splice(-2);
    for(const p of game.players){p.hand=deal();p.done=cards.natural(p.hand);}
    game.kiana=deal();
    this.timer(game,PLAY,()=>{for(const p of game.players)p.done=true;this.check(game);});
    game.delivery=Promise.all(game.players.map(p=>this.deliver(game,p)));
    if(!this.check(game))this.redraw(game);
  }
  async deliver(game,player){
    // Começou sozinha, sem clique de quem abriu por mensagem: as cartas ficam no botão "Ver minhas cartas".
    if(player.i.fromMessage)return;
    try{
      const message=await player.i.followUp({...await this.hand(game,player),flags:V2|EPHEMERAL});
      player.views.push(p=>player.i.webhook.editMessage(message.id,p));
    }catch(error){console.error('Falha ao entregar as cartas:',error.message);}
    // Algo pode ter mudado enquanto a mensagem era enviada.
    if(player.done||player.hand.length!==2)await this.refresh(game,player);
  }
  check(game){
    if(game.state!=='playing'||!game.players.every(p=>p.done))return false;
    clearTimeout(game.timer);game.state='done';this.games.delete(game.id);
    const {strength}=cards,pay=new Map();
    // A Kiana joga por último. Se todos estouraram, ou se contra uma pessoa só ela já tem 21 de primeira, não precisa pedir carta.
    const solo=game.players.length===1,bust=game.players.every(p=>!strength(p.hand));
    if(!bust&&!(solo&&cards.natural(game.players[0].hand)))while(cards.points(game.kiana)<DEALER_STOPS)game.kiana.push(game.deck.pop());
    if(solo){
      const [p]=game.players;
      const d=bust?-1:strength(p.hand)-strength(game.kiana);
      pay.set(p.id,d<0?0:!d?game.amount:game.amount*2+(cards.natural(p.hand)?Math.floor(game.amount/2):0));
    }else{
      // Em grupo a Kiana é mais uma na mesa: põe a mesma aposta e pode levar tudo. Empate na melhor mão divide.
      const hands=game.players.map(p=>strength(p.hand)),best=Math.max(strength(game.kiana),...hands);
      const winners=game.players.filter((_,n)=>hands[n]===best),pot=game.amount*(game.players.length+1);
      game.kianaWon=strength(game.kiana)===best;
      const shares=winners.length+(game.kianaWon?1:0);
      for(const p of game.players)pay.set(p.id,0);
      winners.forEach((p,n)=>pay.set(p.id,Math.floor(pot/shares)+(n<pot%shares?1:0)));
    }
    game.result=this.economy.settle(game.guild,pay,game.kianaWon);
    void this.redraw(game).then(async()=>{for(const p of game.players)await this.kit.celebrate(game.i,p.member);}).catch(error=>console.error('Falha ao anunciar o cargo:',error.message));
    void game.delivery.then(()=>Promise.all(game.players.map(p=>this.refresh(game,p)))).catch(error=>console.error('Falha ao mostrar o resultado:',error.message));
    return true;
  }

  // Telas. As edições de cada mensagem saem em ordem, sempre com o estado mais novo.
  redraw(game){
    return game.queue=game.queue.then(async()=>{const body=await this.table(game);await game.i.editReply({...body,attachments:[],allowedMentions:none});}).catch(error=>console.error('Falha ao atualizar a mesa:',error.message));
  }
  refresh(game,player){
    return player.queue=player.queue.then(async()=>{
      const body={...await this.hand(game,player),attachments:[]};
      await Promise.all(player.views.map(edit=>edit(body).catch(error=>console.error('Falha ao atualizar as cartas:',error.message))));
    });
  }
  cardNames(guild,hand){const {t}=this.kit.tools(guild);return hand.map(c=>c===null?t('carta virada'):cards.RANKS[cards.rank(c)]+' '+t(cards.SUITS[cards.suit(c)])).join(', ');}
  // A imagem da mão; se o desenho falhar, os nomes das cartas.
  async picture(game,hand,files,name){
    const names=this.cardNames(game.guild,hand);
    try{files.push({attachment:await this.image(hand),name:name+'.png'});return {type:12,items:[{media:{url:'attachment://'+name+'.png'},description:names}]};}
    catch(error){console.error('Falha ao desenhar as cartas:',error.message);return this.kit.text(names);}
  }
  outcome(game,id){
    const {say,money}=this.kit.tools(game.guild),r=game.result.get(id),net=r.pay+r.back-game.amount;
    return (net>0?say('ganhou {money}',{money:money(net)}):net?say('perdeu {money}',{money:money(-net)}):say('empatou e recebeu a aposta de volta'))
      +this.kit.luckLine(game.guild,r);
  }
  async table(game){
    const {t,say,money}=this.kit.tools(game.guild),{text,line,row,button,card,icon,when}=this.kit,files=[],id=action=>'mesa:'+game.id+':'+action;
    const title=text('## '+icon('cartas')+'21'),stake=text(say('Aposta de {money} por pessoa.',{money:money(game.amount)}));
    if(game.state==='cancelled')return {components:card(title,text(t('Mesa cancelada. A aposta voltou para a carteira.'))),files};
    if(game.state==='lobby'){
      const alone=game.players.length===1;
      return {components:card(title,stake,line(),text('**'+t('Na mesa')+'**\n'+['Kiana',...game.players.map(p=>'<@'+p.id+'>')].join('\n')+'\n-# '+say(alone?'A mesa fecha {when}.':'Começa {when}.',{when:when(game.until)})),
        row(button(id('join'),t('Entrar'),3,{disabled:game.players.length>=PLAYERS}),button(id('start'),t(alone?'Jogar contra a Kiana':'Começar'),1),button(id('leave'),t('Sair')))),files};
    }
    if(game.state==='playing'){
      const list=game.players.map(p=>'<@'+p.id+'> · '+(p.done?icon('feito')+t('pronto'):t('jogando')));
      const shown=await this.picture(game,[game.kiana[0],null],files,'kiana');
      return {components:card(title,stake,line(),text('**Kiana**'),shown,text(list.join('\n')+'\n-# '+say('Acaba {when}.',{when:when(game.until)})),
        row(button(id('hand'),t('Ver minhas cartas')))),files};
    }
    const rows=[];
    const won=game.kianaWon?Math.floor(game.amount*(game.players.length+1)/([...game.result.values()].filter(r=>r.pay).length+1))-game.amount:0;
    rows.push(text('**Kiana** · **'+cards.points(game.kiana)+'**'+(won?' · '+say('ganhou {money}',{money:money(won)}):'')),await this.picture(game,game.kiana,files,'kiana-final'));
    for(const [n,p] of game.players.entries())rows.push(text('<@'+p.id+'> · **'+cards.points(p.hand)+'** · '+this.outcome(game,p.id)),await this.picture(game,p.hand,files,'mao-'+n));
    return {components:card(title,stake,line(),rows),files};
  }
  async hand(game,player){
    const {t,say}=this.kit.tools(game.guild),{text,line,row,button,card,icon}=this.kit,files=[],id=action=>'mesa:'+game.id+':'+action,hand=player.hand;
    const parts=[text('## '+icon('cartas')+t('Suas cartas')),await this.picture(game,hand,files,'cartas-'+hand.join('-')),text('**'+cards.points(hand)+'**')];
    if(game.state==='done'){
      parts.push(text('Kiana · **'+cards.points(game.kiana)+'**'),await this.picture(game,game.kiana,files,'kiana-final'));
      parts.push(line(),text('<@'+player.id+'> '+this.outcome(game,player.id)));
    }else if(player.done)parts.push(text(t('Pronto. Agora é esperar os outros.')));
    else{
      parts.push(text(say('A Kiana mostra {card}.',{card:'**'+this.cardNames(game.guild,[game.kiana[0]])+'**'})));
      parts.push(row(button(id('hit'),t('Pedir carta'),3),button(id('stand'),t('Parar'))));
    }
    return {components:card(parts),files,allowedMentions:none};
  }
}
module.exports={CardTables,PLAYERS,LOBBY,PLAY};
