'use strict';
// Trocas entre dois membros. Nada sai de ninguém antes da hora: a oferta é só uma lista, e quando os dois confirmam a mesma
// versão dela tudo é conferido de novo e muda de mãos numa única transação. Por isso cancelar, deixar o tempo passar
// ou reiniciar a Kiana não tira nada de ninguém.
const {randomBytes}=require('node:crypto');
const {MessageFlags,ModalBuilder,ActionRowBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
const {EconomyError,RULES,POWERS}=require('./economy');
const {JOBS,TIERS}=require('./privileged');
const V2=MessageFlags.IsComponentsV2,EPHEMERAL=MessageFlags.Ephemeral,none={parse:[]};
// O link de edição de uma resposta vale 15 minutos, então a troca acaba antes. ADVICE: parte do preço que vira o mínimo sugerido.
const LIFE=10*60*1000,PIECES=6,ADVICE=.8;
const fail=(key,vars)=>{throw new EconomyError(key,vars);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

class Trades{
  // kit: peças de tela da economia, e como escrever o nome de um poder e a tarefa de uma missão.
  constructor(economy,kit){Object.assign(this,{economy,kit,open:new Map()});}

  // Tudo que a pessoa pode pôr na troca. low é o mínimo sugerido; high, quanto vale para quem recebe (null: não dá para saber).
  stock(guild,user){
    const e=this.economy,list=[],mission=e.special.rare(guild,user);
    if(mission&&!mission.sold&&JOBS[mission.job].tier==='rare')list.push({key:'m',kind:'mission',job:mission.job,task:mission.kind,goal:mission.goal,until:mission.until,low:TIERS.rare.price,high:null});
    for(const id of Object.keys(POWERS).filter(id=>POWERS[id].ms===null)){
      const {uses}=POWERS[id],{price}=e.power(guild,id),left=uses?e.usesLeft(guild,user,id):null,value=uses?price*left/uses:price;
      for(let n=0;n<e.held(guild,user,id);n++)list.push({key:'p:'+id+':'+n,kind:'power',id,uses:left,low:Math.floor(value*ADVICE),high:Math.ceil(value)});
    }
    for(const x of e.inventory(guild,user))list.push({key:'i:'+x.id,kind:'item',id:x.id,name:x.name,description:x.description,low:x.price===null?null:Math.floor(x.price*ADVICE),high:x.price});
    return list;
  }
  side(trade,user){return trade.sides.find(s=>s.user===user);}
  other(trade,side){return trade.sides[side===trade.sides[0]?1:0];}
  // Quanto a pessoa dá, pelo mínimo sugerido, e quanto recebe, pelo preço cheio.
  gives(side){return side.pieces.reduce((n,p)=>n+(p.low||0),side.coins);}
  gets(side){return side.pieces.some(p=>p.high===null)?Infinity:side.pieces.reduce((n,p)=>n+p.high,side.coins);}

  start(guild,a,b,now=Date.now()){
    for(const t of this.open.values())if(t.guild===guild&&t.sides[0].user===a)fail('Você já abriu uma troca. Termine ou cancele antes de abrir outra.');
    const trade={id:randomBytes(6).toString('hex'),guild,rev:0,state:'open',until:now+LIFE,queue:Promise.resolve(),sides:[a,b].map(user=>({user,coins:0,pieces:[],ok:false}))};
    this.open.set(trade.id,trade);return trade;
  }
  // Qualquer mudança zera as duas confirmações e envelhece os botões de confirmar que já estão na tela.
  touch(trade){trade.rev++;for(const s of trade.sides)s.ok=false;}
  live(trade){
    if(!trade||trade.state==='done')fail('Essa troca já acabou.');
    if(trade.state==='closing')fail('Essa troca está sendo concluída.');
  }
  offerCoins(trade,user,amount){
    this.live(trade);
    if(!Number.isSafeInteger(amount)||amount<0||amount>RULES.weekTransfer.sent.at(-1))fail('Informe um valor inteiro de 0 a {max}.',{max:RULES.weekTransfer.sent.at(-1)});
    const {cash}=this.economy.wallet(trade.guild,user);if(amount>cash)fail('Você só tem {n} na carteira.',{n:cash});
    this.side(trade,user).coins=amount;this.touch(trade);
  }
  offerPieces(trade,user,keys){
    this.live(trade);
    const stock=this.stock(trade.guild,user),pieces=[...new Set(keys)].map(key=>stock.find(p=>p.key===key)||fail('Você não tem mais esse item.'));
    if(pieces.length>PIECES)fail('Uma troca leva até {n} itens de cada lado.',{n:PIECES});
    this.side(trade,user).pieces=pieces;this.touch(trade);
  }
  close(trade,result){clearTimeout(trade.timer);trade.state='done';trade.result=result;this.open.delete(trade.id);}

  // members: os dois membros, na ordem de trade.sides. dry: confere tudo e desfaz.
  settle(trade,members,dry=false){
    const e=this.economy,{guild,sides}=trade,undo=Symbol('undo');
    if(!e.enabled(guild))fail('A economia está desligada neste servidor. Um administrador liga no site, na página Economia.');
    for(const s of sides)if(!s.coins&&!s.pieces.length)fail('Os dois precisam oferecer alguma coisa. Para dar mimos sem receber nada, use /pay.');
    try{
      e.tx(()=>{
        const wallets=sides.map((s,n)=>e.open(guild,s.user,members[n]));
        for(const [n,s] of sides.entries())if(s.coins>wallets[n].cash)fail('<@{user}> não tem mais os mimos que ofereceu.',{user:s.user});
        // Primeiro sai tudo dos dois lados, para uma troca de itens iguais não esbarrar no limite.
        for(const s of sides){
          const now=this.stock(guild,s.user);
          for(const p of s.pieces)if(!same(now.find(x=>x.key===p.key),p))fail('A oferta de <@{user}> mudou. Confiram de novo antes de confirmar.',{user:s.user});
          for(const p of s.pieces)this.take(guild,s.user,p);
        }
        for(const [n,s] of sides.entries())for(const p of s.pieces)this.give(guild,members[1-n],p);
        for(const [n,s] of sides.entries())if(s.coins)e.handOver(wallets[n],wallets[1-n],s.coins);
        for(const w of wallets)e.save(w);
        if(dry)throw undo;
      });
    }catch(error){if(error!==undo)throw error;}
  }
  take(guild,user,p){
    const e=this.economy;
    if(p.kind==='mission')e.sql('DELETE FROM rare WHERE guild=? AND user=?').run(guild,user);
    else if(p.kind==='power'){if(p.id==='refresh')e.usePower(guild,user,p.id);else e.takePower(guild,user,p.id);}
  }
  give(guild,member,p){
    const e=this.economy,user=member.id;
    if(p.kind==='mission')return e.special.receive(guild,member,p);
    if(p.kind==='item')return e.sql('UPDATE inventory SET user=? WHERE guild=? AND id=?').run(user,guild,p.id);
    if(p.id==='glove'&&!e.canRob(guild,member))fail('<@{user}> não pode receber a Luva de ladrão: só quem tem uma profissão que rouba pode usar.',{user});
    // Receber numa troca conta como comprar.
    if(e.blocked(guild,user,p.id))fail('Um dos itens passa do que <@{user}> pode comprar na semana ou guardar.',{user});
    e.givePower(guild,user,p.id,p.uses);if(POWERS[p.id].week)e.countWeekly(guild,user,'buy:'+p.id);
  }
  // Devolve true quando a troca foi feita.
  async confirm(trade,user,rev,fetchMember){
    this.live(trade);
    if(rev!==trade.rev)fail('A oferta mudou. Confira de novo antes de confirmar.');
    trade.state='closing';
    try{
      const members=await Promise.all(trade.sides.map(s=>fetchMember(s.user)));
      const last=this.other(trade,this.side(trade,user)).ok;
      this.settle(trade,members,!last);
      if(last){this.close(trade,'done');return true;}
      this.side(trade,user).ok=true;return false;
    }catch(error){this.refreshPieces(trade);throw error;}
    finally{if(trade.state==='closing')trade.state='open';}
  }
  // Algo não pôde ser trocado: as confirmações caem e o que a pessoa não tem mais sai da oferta.
  refreshPieces(trade){
    for(const s of trade.sides){const now=this.stock(trade.guild,s.user);s.pieces=s.pieces.map(p=>now.find(x=>x.key===p.key)).filter(Boolean);s.coins=Math.min(s.coins,this.economy.wallet(trade.guild,s.user).cash);}
    this.touch(trade);
  }

  // Telas
  async begin(i,from,to){
    const trade=this.start(i.guildId,from,to);trade.i=i;
    trade.timer=setTimeout(()=>{this.close(trade,'expired');void this.redraw(trade);},LIFE);trade.timer.unref();
    try{await i.reply({components:this.view(trade),flags:V2,allowedMentions:{parse:[],users:[to]}});}
    catch(error){this.close(trade,'cancelled');throw error;}
  }
  redraw(trade){
    trade.queue=trade.queue.then(()=>trade.i.editReply({components:this.view(trade),allowedMentions:none})).catch(error=>console.error('Falha ao atualizar a troca:',error.message));
    return trade.queue;
  }
  pieceName(guild,p){
    const {t,say}=this.kit.tools(guild);
    if(p.kind==='mission')return t(TIERS.rare.name);
    if(p.kind==='item')return this.kit.safe(p.name);
    return this.kit.powerName(t,p.id)+(p.uses?' ('+say(p.uses===1?'{n} bomba':'{n} bombas',{n:p.uses})+')':'');
  }
  line(guild,p){
    const {t,say}=this.kit.tools(guild),notes=[p.kind==='mission'&&'*'+t(JOBS[p.job].hint)+'*',p.kind==='mission'&&this.kit.task(guild,p),p.kind==='item'&&p.description&&this.kit.safe(p.description.length>60?p.description.slice(0,59)+'…':p.description),p.low&&say('sugerido: a partir de {n}',{n:p.low})].filter(Boolean);
    return '**'+this.pieceName(guild,p)+'**'+(notes.length?notes.map(x=>'\n-# '+x).join(''):'');
  }
  view(trade){
    const {guild,sides,id,rev}=trade,{t,say,money}=this.kit.tools(guild),{card,text,line,row,button,icon,when}=this.kit,b=(action,label,style,extra)=>button('troca:'+id+':'+action,label,style,extra);
    const offers=sides.map(s=>text(say('<@{user}> oferece',{user:s.user})+(s.ok?' '+icon('feito')+t('Confirmou'):'')+'\n'+([s.coins&&money(s.coins),...s.pieces.map(p=>this.line(guild,p))].filter(Boolean).join('\n')||t('Nada ainda.'))));
    const title=text('## '+icon('troca')+t(trade.result==='done'?'Troca feita':'Troca'));
    if(trade.result==='done')return card(title,line(),...offers);
    if(trade.result)return card(title,text(t(trade.result==='expired'?'O tempo acabou. Nada mudou de mãos.':'Troca cancelada. Nada mudou de mãos.')));
    const full=sides.every(s=>s.coins||s.pieces.length),losing=full?sides.filter(s=>this.gives(s)>this.gets(this.other(trade,s))):[];
    return card(title,line(),offers[0],line(),offers[1],line(),
      losing.map(s=>text('**'+say('Atenção, <@{user}>: pelo valor sugerido, você sai perdendo.',{user:s.user})+'**')),
      text('-# '+say('Só vale quando os dois confirmam. Acaba {when}.',{when:when(trade.until)})),
      row(b('itens',t('Escolher itens')),b('mimos',t('Colocar mimos')),b('ok:'+rev,t('Confirmar'),3,{disabled:!full}),b('cancelar',t('Cancelar'),4)));
  }
  picker(trade,user,notice){
    const {t,say}=this.kit.tools(trade.guild),{card,text,row}=this.kit,chosen=new Set(this.side(trade,user).pieces.map(p=>p.key)),stock=this.stock(trade.guild,user).slice(0,25);
    if(!stock.length)fail('Você não tem nada guardado para trocar. Dá para oferecer mimos.');
    // Num menu os emojis personalizados não aparecem no texto.
    const label=p=>this.pieceName(trade.guild,p).replace(/<a?:\w+:\d+> ?/g,'').replace(/\\(.)/g,'$1').slice(0,100);
    return card(text(notice||t('Escolha o que você oferece.')),row({type:3,custom_id:'eco:troca:'+trade.id+':escolha',placeholder:t('Seus itens'),min_values:0,max_values:Math.min(PIECES,stock.length),
      options:stock.map(p=>({label:label(p),value:p.key,default:chosen.has(p.key),...(p.low?{description:say('sugerido: a partir de {n}',{n:p.low})}:{})}))}));
  }
  async press(i){
    const [,,id,action,arg]=i.customId.split(':'),trade=this.open.get(id),user=i.user.id,{t,say}=this.kit.tools(i.guildId);
    try{
      this.live(trade);
      if(!this.side(trade,user))fail('Essa troca é entre outras duas pessoas.');
      if(action==='itens')return await i.reply({components:this.picker(trade,user),flags:V2|EPHEMERAL,allowedMentions:none});
      if(action==='mimos'){
        if(!i.isModalSubmit())return await i.showModal(new ModalBuilder().setCustomId(i.customId).setTitle(t('Colocar mimos')).addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('amount').setLabel(t('Quantos mimos?')).setStyle(TextInputStyle.Short).setMaxLength(12).setRequired(true))));
        const raw=i.fields.getTextInputValue('amount').replace(/[.\s,]/g,'');
        this.offerCoins(trade,user,/^\d{1,12}$/.test(raw)?Number(raw):-1);
      }else if(action==='escolha'){
        this.offerPieces(trade,user,i.values);
        await i.update({components:this.picker(trade,user,this.kit.icon('feito')+t('Oferta atualizada.')),allowedMentions:none});
        return await this.redraw(trade);
      }else if(action==='cancelar')this.close(trade,'cancelled');
      else if(action==='ok'){
        await i.deferUpdate();
        await this.confirm(trade,user,Number(arg),async id=>{
          try{return await i.guild.members.fetch({user:id,force:true});}
          catch(error){if(error.code===10007||error.code===10013)fail('<@{user}> não está mais no servidor.',{user:id});throw error;}
        });
      }
      if(!i.deferred)await i.deferUpdate();
      await this.redraw(trade);
    }catch(error){
      if(trade?.i&&action==='ok')void this.redraw(trade);
      if(!(error instanceof EconomyError))throw error;
      const body={components:this.kit.card(this.kit.text(say(error.key,error.vars))),flags:V2|EPHEMERAL,allowedMentions:none};
      await(i.deferred||i.replied?i.followUp(body):i.reply(body));
    }
  }
}
module.exports={Trades,LIFE,PIECES,ADVICE};
