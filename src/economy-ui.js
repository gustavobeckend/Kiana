'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {SlashCommandBuilder,MessageFlags,ModalBuilder,TextInputBuilder,TextInputStyle,ActionRowBuilder,escapeMarkdown}=require('discord.js');
const {translator,locale,localizations}=require('./i18n');
const {EconomyError,RULES,POWERS,SHOPS}=require('./economy');
const {JOBS,TIERS,SEATS,LATE_PRIZE}=require('./privileged');
const {siteUrl}=require('./site');
const {CardTables}=require('./card-tables');
const {Trades}=require('./trades');
const {colorOf,handImage,wheelImage}=require('./cards');
const PREFIX='eco:',PER_PAGE=7,MAX_BET=RULES.bet.tiers.at(-1).max*RULES.bet.accounts.at(-1),MAX_SENT=RULES.weekTransfer.sent.at(-1),COLOR=0xf16b9f;
const RESIGN_TIME=60000;
// O cartão de cada raridade de missão.
const TIER_LOOK={rare:{color:0x4aa8ff,icon:'estrela'},epic:{color:0xa45cff,icon:'diamante'},legendary:{color:0xffc93c,icon:'coroa'}};
// O texto de cada tipo de item das lojas das contas, com o valor do item no lugar de {n}.
const FAMILY_TEXT={
  caixa:'Pode vir até {n} mimos, com ou sem um usável desta loja, ou nada.',
  agenda:'Missões extras por dia: {slots}. Completar todas dá {n} de bônus, que não vale depois de um Refresh.',
  daily:'O /daily vem multiplicado por {n}, para sempre.',
  renda:'Seu banco rende mais {n} por dia, para sempre.',
  bomba:'Você perde {n}% menos mimos em bombas, para sempre.',
  roubo:'Ladrões levam {n}% menos mimos de você, para sempre.',
  cofre:'Seu banco guarda mais {n}, para sempre.',
  xp:'Você ganha {n}% mais XP, para sempre.',
  radar:'Multiplica por {n} a chance de missões raras, épicas e lendárias, para sempre.',
  passe:'Completa na hora missões do dia. Quantidade: {n}.',
  bilhete:'Seu próximo /daily vale {n} vezes o prêmio da conta grátis.',
  turbo:'Os mimos de mensagens e call são multiplicados por {n}. Dura {hours} horas.',
  elixir:'Seu XP é multiplicado por {n}. Dura {hours} horas.',
  blindagem:'Nenhum roubo ou bomba te atinge por {n} horas.'
};
const POWER_TEXT={
  bomb:['bomba','Imunidade a bomba','Nenhuma bomba te pega por 24 horas.'],
  xp:['xp','XP em dobro','Todo o seu XP no servidor vale o dobro por 1 hora.'],
  shield:['escudo','Escudo contra roubo','Ninguém te rouba por 12 horas. Com mais de 100.000 na carteira, cobre 2.000 de cada roubo.'],
  daily:['raio','Daily turbinado','O /daily rende o dobro por 3 dias. Nas contas da loja, soma um prêmio da conta grátis.'],
  luck:['pata','Pé de coelho','Na próxima aposta, o lucro vem 1,5 vez maior se ganhar, e 35% da aposta volta se perder. Vale sobre os primeiros 30.000.'],
  glove:['luva','Luva de ladrão','Seu próximo roubo tem 95% de chance e leva até 2.000, ou até 10.000 de carteiras cheias.'],
  trap:['armadilha','Armadilha','O próximo que falhar ao te roubar paga multa tripla.'],
  overtime:['relogio','Hora extra','Seu salário vem em dobro por 24 horas, até 2.000 a mais.'],
  insurance:['seguro','Seguro de bomba','Cobre até 2.000 mimos em cada uma das próximas 3 bombas.'],
  refresh:['refresh','Refresh de missão','Troca suas três missões de hoje por outras. Use em /missoes, até 3 vezes por semana.'],
  vault:['cofre','Cofre maior','Seu banco guarda mais 10.000 para sempre.'],
  gold:['contablack','Conta Gold'],
  platinum:['contablack','Conta Platinum'],
  black:['contablack','Conta Black'],
  infinite:['contablack','Conta Infinite'],
  luxo:['diamante','Caixa de luxo','Pode vir até 60.000 mimos, um usável desta loja, um Pé de coelho ou nada.'],
  agenda:['calendario','Agenda de ouro'],
  reforcado:['raio','Daily reforçado'],
  poupanca:['fundo','Poupança'],
  capacete:['seguro','Capacete'],
  alarme:['escudo','Alarme'],
  cofregold:['cofre','Cofre Gold'],
  xpgold:['xp','Impulso Gold'],
  caixaplatinum:['diamante','Caixa Platinum'],
  agendaplatinum:['calendario','Agenda Platinum'],
  diario:['raio','Daily vitalício'],
  renda:['fundo','Renda fixa'],
  colete:['seguro','Colete antibomba'],
  cao:['escudo','Cão de guarda'],
  cofreplatinum:['cofre','Cofre Platinum'],
  xpplatinum:['xp','Impulso Platinum'],
  caixablack:['diamante','Caixa Black'],
  agendablack:['calendario','Agenda Black'],
  dailyblack:['raio','Daily Black'],
  fundo:['fundo','Fundo de investimento'],
  radar:['radar','Radar de missões'],
  bunker:['seguro','Bunker'],
  seguranca:['escudo','Segurança particular'],
  cofreblack:['cofre','Cofre Black'],
  caixainfinite:['diamante','Caixa Infinite'],
  agendainfinite:['calendario','Agenda Infinite'],
  dailyinfinite:['raio','Daily Infinite'],
  holding:['fundo','Holding'],
  satelite:['radar','Satélite de missões'],
  seguro:['seguro','Seguro vitalício','Você nunca mais perde mimos em bombas.'],
  guardacostas:['escudo','Guarda-costas'],
  cofreinfinite:['cofre','Cofre Infinite'],
  passegold:['missao','Passe Gold'],
  bilhetegold:['bilhete','Bilhete de daily Gold'],
  turbogold:['conversa','Turbo Gold'],
  elixirgold:['xp','Elixir Gold'],
  blindagemgold:['escudo','Blindagem Gold'],
  passeplatinum:['missao','Passe Platinum'],
  bilheteplatinum:['bilhete','Bilhete de daily Platinum'],
  turboplatinum:['conversa','Turbo Platinum'],
  elixirplatinum:['xp','Elixir Platinum'],
  blindagemplatinum:['escudo','Blindagem Platinum'],
  passeblack:['missao','Passe Black'],
  bilheteblack:['bilhete','Bilhete de daily Black'],
  turboblack:['conversa','Turbo Black'],
  elixirblack:['xp','Elixir Black'],
  blindagemblack:['escudo','Blindagem Black'],
  passeinfinite:['missao','Passe Infinite'],
  bilheteinfinite:['bilhete','Bilhete de daily Infinite'],
  turboinfinite:['conversa','Turbo Infinite'],
  elixirinfinite:['xp','Elixir Infinite'],
  blindageminfinite:['escudo','Blindagem Infinite'],
  box:['caixa','Caixa surpresa','Pode vir mimos, um poder ou nada.']
};
const MISSION_TEXT={messages:['conversa','Mande {n} mensagens'],voice:['call','Fique {n} minutos em call com alguém'],daily:['calendario','Pegue o /daily'],deposit:['banco','Deposite mimos no banco'],rep:['estrela','Dê reputação a alguém com /rep'],bet:['aposta','Faça uma aposta'],wager:['aposta','Aposte {n} mimos no total'],games:['cartas','Jogue {n} vezes nos jogos de aposta'],buy:['loja','Compre algo na loja']};
const RARE_TEXT={messages:MISSION_TEXT.messages[1],voice:MISSION_TEXT.voice[1],wager:'Aposte {n} mimos, sem contar o 21 com outras pessoas'};
const PRIVILEGED_ICONS={bitcoin:'bitcoin',banker:'banco',tycoon:'emprego',boss:'roubo',casino:'slots',magnate:'loja',sheriff:'escudo',bombs:'bomba',star:'estrela'};
// Itens guardados até a hora de usar.
const STORED_TEXT={luck:'próxima aposta',glove:'seu próximo roubo',trap:'próxima tentativa de te roubar',insurance:'próxima bomba'};
// Os usáveis das lojas das contas que também ficam guardados.
const STORED_FAMILY={passe:'use em /missoes',bilhete:'próximo /daily'};
const PAY_TEXT={hour:'{n} por hora',day:'{n} por dia'},PERCENT_TEXT={day:'{n}% ao dia',month:'{n}% ao mês',year:'{n}% ao ano'};

// A página da aba Premium em que o item está.
const shopPage=id=>{const p=POWERS[id];return p?.shop?p.shop+(p.use?10:0):0;};
const ROULETTE_TEXT={red:['Vermelho','Red','Rojo'],black:['Preto','Black','Negro'],even:['Par','Even','Par'],odd:['Ímpar','Odd','Impar'],low:['1 a 18','1 to 18','1 a 18'],high:['19 a 36','19 to 36','19 a 36']};

const names=(en,es,pt)=>localizations(en,es,pt);
const build=(pt,en,es,text,textEn,textEs)=>new SlashCommandBuilder().setName(pt).setNameLocalizations(names(en,es,pt)).setDescription(text).setDescriptionLocalizations(names(textEn,textEs,text)).setDMPermission(false);
const opt=(o,pt,en,es,text,textEn,textEs)=>o.setName(pt).setNameLocalizations(names(en,es,pt)).setDescription(text).setDescriptionLocalizations(names(textEn,textEs,text));
const userOption=o=>opt(o,'usuario','user','usuario','Membro','Member','Miembro').setRequired(true);
const amountOption=max=>o=>opt(o,'valor','amount','cantidad','Quantidade de mimos','Amount of mimos','Cantidad de mimos').setRequired(true).setMinValue(1).setMaxValue(max);
const commands=[
  build('loja','shop','tienda','Abre a loja da Kiana','Open the Kiana shop','Abre la tienda de Kiana'),
  build('banco','bank','banco','Mostra sua carteira e seu banco','Show your wallet and bank','Muestra tu cartera y tu banco'),
  build('daily','daily','daily','Pega o prêmio de hoje',"Claim today's reward",'Reclama el premio de hoy'),
  build('missoes','missions','misiones','Mostra as missões de hoje',"Show today's missions",'Muestra las misiones de hoy'),
  build('emprego','job','empleo','Mostra os empregos e os salários','Show jobs and salaries','Muestra los empleos y los salarios'),
  build('demitir','resign','renunciar','Pede demissão de um emprego seu','Resign from one of your jobs','Renuncia a uno de tus empleos'),
  build('pay','pay','pay','Manda mimos para outro membro','Send mimos to another member','Envía mimos a otro miembro').addUserOption(userOption).addIntegerOption(amountOption(MAX_SENT)),
  build('trocar','trade','intercambiar','Troca itens, mimos ou uma missão com outro membro','Trade items, mimos or a mission with another member','Intercambia objetos, mimos o una misión con otro miembro').addUserOption(userOption),
  build('apostar','bet','apostar','Aposta mimos no cara ou coroa','Bet mimos on a coin flip','Apuesta mimos a cara o cruz').addIntegerOption(amountOption(MAX_BET))
    .addStringOption(o=>opt(o,'lado','side','lado','Cara ou coroa','Heads or tails','Cara o cruz').setRequired(true).addChoices({name:'Cara',name_localizations:names('Heads','Cara','Cara'),value:'heads'},{name:'Coroa',name_localizations:names('Tails','Cruz','Coroa'),value:'tails'})),
  build('21','21','21','Joga 21 valendo mimos','Play 21 for mimos','Juega al 21 por mimos').addIntegerOption(amountOption(MAX_BET)),
  build('slots','slots','slots','Gira o caça-níquel','Spin the slot machine','Gira la tragaperras').addIntegerOption(amountOption(MAX_BET)),
  build('roleta','roulette','ruleta','Aposta na roleta: numa cor, num grupo ou num número','Bet on roulette: a color, a group or a number','Apuesta en la ruleta: un color, un grupo o un número').addIntegerOption(amountOption(MAX_BET))
    .addStringOption(o=>opt(o,'aposta','bet','apuesta','Paga 2 vezes','Pays 2 times','Paga 2 veces').addChoices(...Object.entries(ROULETTE_TEXT).map(([value,[pt,en,es]])=>({name:pt,name_localizations:names(en,es,pt),value}))))
    .addIntegerOption(o=>opt(o,'numero','number','numero','De 0 a 36. Paga 36 vezes','From 0 to 36. Pays 36 times','De 0 a 36. Paga 36 veces').setMinValue(0).setMaxValue(36)),
  build('loteria','lottery','loteria','Compra bilhetes da loteria da semana','Buy tickets for the weekly lottery','Compra boletos de la lotería semanal'),
  build('roubar','rob','robar','Tenta roubar os mimos que alguém deixou fora do banco','Try to steal mimos someone left outside the bank','Intenta robar los mimos que alguien dejó fuera del banco').addUserOption(userOption),
  build('inventario','inventory','inventario','Mostra seus poderes e itens','Show your powers and items','Muestra tus poderes y objetos'),
  build('vender','sell','vender','Mercadores: coloca um item ou cargo à venda','Merchants: put an item or role up for sale','Mercaderes: pone a la venta un objeto o rol')
    .addStringOption(o=>opt(o,'nome','name','nombre','Nome do item','Item name','Nombre del objeto').setMaxLength(60))
    .addIntegerOption(o=>opt(o,'preco','price','precio','Preço em mimos','Price in mimos','Precio en mimos').setMinValue(1).setMaxValue(MAX_SENT))
    .addStringOption(o=>opt(o,'descricao','description','descripcion','O que é o item','What the item is','Qué es el objeto').setMaxLength(200))
    .addIntegerOption(o=>opt(o,'estoque','stock','existencias','Quantos tem. Vazio: sem limite','How many. Empty: no limit','Cuántos hay. Vacío: sin límite').setMinValue(1).setMaxValue(100000))
    .addRoleOption(o=>opt(o,'cargo','role','rol','Um cargo seu, para vender o cargo','One of your roles, to sell the role','Un rol tuyo, para vender el rol'))
    .addIntegerOption(o=>opt(o,'dias','days','dias','Por quantos dias o cargo vale. Vazio: para sempre','How many days the role lasts. Empty: forever','Cuántos días dura el rol. Vacío: para siempre').setMinValue(1).setMaxValue(365))
];

// Os emojis pertencem à aplicação da Kiana, então aparecem em qualquer servidor. Ao iniciar, ela cadastra os que faltam
// e troca os que mudaram de desenho: basta trocar o PNG. O arquivo de estado guarda qual desenho cada emoji tem.
const ASSETS=path.join(__dirname,'..','assets','economy');
const COIN={name:'mimo',fallback:'🎁'};
const ICONS=['loja','contablack','radar','fundo','bomba','xp','escudo','raio','pata','cofre','caixa','banco','conversa','call','calendario','estrela','missao','feito','emprego','mochila','banca','aposta','coracao','roubo','cartas','slots','roleta','luva','armadilha','relogio','seguro','refresh','bilhete','coroa','troca','diamante','bitcoin','voltar','avancar'];
let coinId=null;
const iconIds=new Map();
const EMOJI_STATE=path.join(__dirname,'..','data','emojis.json');
function readState(file){try{const state=JSON.parse(fs.readFileSync(file,'utf8'));return state&&typeof state==='object'?state:{};}catch{return {};}}
async function loadEmojis(client,{assets=ASSETS,file=EMOJI_STATE}={}){
  const api=client.application.emojis,found=new Map([...(await api.fetch()).values()].map(e=>[e.name,e.id])),state=readState(file);
  const remember=(name,hash)=>{state[name]=hash;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(state));fs.renameSync(file+'.tmp',file);};
  const load=async(name,image)=>{
    const attachment=fs.readFileSync(image),hash=createHash('sha256').update(attachment).digest('hex'),old=name+'_old';
    // Sobra de uma troca interrompida: se o novo não chegou a existir, o antigo volta a valer.
    if(found.has(old)){
      if(found.has(name))await api.delete(found.get(old));
      else{await api.edit(found.get(old),{name});found.set(name,found.get(old));}
    }
    const id=found.get(name);
    // Sem registro, o emoji veio de uma versão anterior a este controle, com o mesmo desenho.
    if(id&&(!state[name]||state[name]===hash)){if(!state[name])remember(name,hash);return id;}
    if(!id){const made=await api.create({attachment,name});remember(name,hash);return made.id;}
    // O antigo só é apagado depois que o novo existe.
    await api.edit(id,{name:old});
    let made;
    try{made=await api.create({attachment,name});}
    catch(error){await api.edit(id,{name});console.error('Emoji '+name+' continua com o desenho antigo:',error.message);return id;}
    remember(name,hash);
    await api.delete(id).catch(error=>console.error('Emoji antigo '+name+' não foi apagado:',error.message));
    return made.id;
  };
  // Um emoji que falha não impede os outros; sem o ícone, a tela mostra só o texto.
  const attempt=async(name,image,use)=>{try{use(await load(name,image));}catch(error){console.error('Emoji '+name+' indisponível:',error.message);}};
  await attempt(COIN.name,path.join(assets,'mimo.png'),id=>{coinId=id;});
  for(const name of ICONS)await attempt('eco_'+name,path.join(assets,'icons',name+'.png'),id=>iconIds.set(name,id));
}
const icon=name=>iconIds.has(name)?'<:eco_'+name+':'+iconIds.get(name)+'> ':'';
const arrow=(name,fallback)=>iconIds.has(name)?{label:undefined,emoji:{id:iconIds.get(name),name:'eco_'+name}}:{label:fallback};
const coin=()=>coinId?'<:'+COIN.name+':'+coinId+'>':COIN.fallback;
const coinButton=()=>coinId?{id:coinId,name:COIN.name}:{name:COIN.fallback};

const text=content=>({type:10,content});
const line=()=>({type:14,divider:true,spacing:1});
const row=(...components)=>({type:1,components});
const button=(id,label,style=2,extra={})=>({type:2,custom_id:PREFIX+id,label,style,...extra});
const section=(content,accessory)=>({type:9,components:[text(content)],accessory});
const card=(...components)=>[{type:17,accent_color:COLOR,components:components.flat().filter(Boolean)}];
const safe=value=>escapeMarkdown(String(value)).replace(/([<\[\]@])/g,'\\$1');
const fill=(string,vars)=>string.replace(/\{(\w+)\}/g,(m,k)=>vars[k]??m);
const when=(ms,style='R')=>'<t:'+Math.floor(ms/1000)+':'+style+'>';

class EconomyUI{
  constructor(economy,store,{image=handImage,wheel=wheelImage}={}){this.economy=economy;this.resigning=new Map();this.store=store;this.wheel=wheel;economy.onDraw=(guild,result)=>this.announceDraw(guild,result);economy.onPrivileged=(guild,news)=>this.announcePrivileged(guild,news);this.tables=new CardTables(economy,{tools:id=>this.tools(id),text,line,row,button,card,icon,when,luckLine:(id,r)=>this.luckLine(id,r),celebrate:(i,member)=>this.celebrate(i,member)},{image});
    this.trades=new Trades(economy,{tools:id=>this.tools(id),text,line,row,button,card,icon,when,safe,powerName:(t,id)=>this.powerName(t,id),task:(id,p)=>this.tools(id).say(RARE_TEXT[p.task],{n:p.goal})});}
  tools(guildId){
    const config=this.store.get(guildId),t=translator(config),n=value=>typeof value==='number'?value.toLocaleString(locale(config)):value;
    const say=(key,vars={})=>fill(t(key),Object.fromEntries(Object.entries(vars).map(([k,v])=>[k,n(v)])));
    return {t,n,say,money:value=>'**'+n(value)+'** '+coin()};
  }
  powerName(t,id){const [image,name]=POWER_TEXT[id];return icon(image)+t(name);}

  bank(guildId,member,notice){
    const {t,say,money}=this.tools(guildId),e=this.economy,w=e.account(guildId,member.id,member),cfg=e.config(guildId),profit=e.betProfit(guildId,member.id),next=RULES.bet.tiers[e.betTier(guildId,member)];
    return card(text('## '+coin()+' '+t('Seus mimos')),notice&&text(notice),line(),
      text('**'+t('Carteira')+'**\n'+money(w.cash)),
      text('**'+t('Banco')+'**\n'+money(w.bank)+'\n-# '+(w.plan.id?t(POWER_TEXT[w.plan.id][1])+'. ':'')+say('Guarda até {n} e rende {rate}% ao dia, sobre até {max}.',{n:w.limit,rate:e.rate(w),max:w.plan.yieldUpTo})),
      profit>0&&next&&text('-# '+say('Lucro em apostas: {n} de {goal}',{n:profit,goal:next.goal})),line(),
      row(button('deposit',t('Depositar'),3,{disabled:!w.cash}),button('depositall',t('Depositar tudo'),2,{disabled:!w.cash||w.bank>=w.limit}),button('withdraw',t('Sacar'),2,{disabled:!w.bank})),
      row(button('shop:roles:0',t('Loja')),button('missions',t('Missões')),button('bag',t('Inventário'))));
  }
  shop(guildId,member,tab='roles',page=0,notice){
    const {t,n,say,money}=this.tools(guildId),e=this.economy,w=e.account(guildId,member.id,member);
    const price=(value,ask,can=w.cash>=value)=>({type:2,custom_id:PREFIX+ask+':'+value,label:n(value),emoji:coinButton(),style:can?3:2,disabled:!can});
    // A aba Premium tem uma loja por conta, e page é a loja, mais 10 nos usáveis. Sem escolher, abre a da conta que a pessoa tem.
    const usable=tab==='premium'&&page>10,chosen=usable?page-10:page,tier=tab==='premium'?chosen>=1&&chosen<=SHOPS.length?chosen:Math.max(1,w.account):0,account=e.nextAccount(w),shown=p=>p.on&&(p.shop||0)===tier&&!!p.use===usable;if(tier)page=0;
    const about=p=>p.family&&!POWER_TEXT[p.id][2]?say(FAMILY_TEXT[p.family],{n:p.value,slots:p.slots,hours:p.ms/36e5}):t(POWER_TEXT[p.id][2]);
    const list=tab==='powers'||tab==='premium'
      ?Object.keys(POWER_TEXT).map(id=>e.power(guildId,id)).filter(shown).map(p=>{
        const plan=RULES.bank.accounts.find(a=>a.id===p.id),held=p.id===account?w.plan:RULES.bank.accounts[p.shop-2]||RULES.bank,outside=plan?Math.max(0,p.price-held.limit):0,blocked=e.blocked(guildId,member.id,p.id),buy=price(p.price,'ask:power:'+p.id,e.canAfford(w,p.id)),week=p.week?' '+say('Comprados na semana: {n} de {max}.',{n:e.weekly(guildId,member.id,'buy:'+p.id),max:p.week}):outside?' '+say('Junte {n} fora do banco.',{n:outside}):'';
        return section('**'+this.powerName(t,p.id)+'**\n-# '+(blocked&&!blocked.locked?say(blocked.key,blocked.vars):plan?say('Guarda até {n} e rende {rate}% ao dia, sobre até {max}.',{n:plan.limit,rate:e.rate(w,plan),max:plan.yieldUpTo})+week:about(p)+week),blocked?{...buy,style:2,disabled:true}:buy);
      })
      :e.items(guildId,tab==='roles'?'role':'custom').map(item=>{
        const details=[item.role&&(item.days?say(item.days===1?'Vale por {n} dia':'Vale por {n} dias',{n:item.days}):t('Para sempre')),item.stock!==null&&say(item.stock===1?'Resta {n}':'Restam {n}',{n:item.stock}),item.seller&&say('Vendido por {user}',{user:'<@'+item.seller+'>'})].filter(Boolean).join('. ');
        return section('**'+(item.role?'<@&'+item.role+'>':safe(item.name))+'**'+(item.description?'\n'+safe(item.description):'')+(details?'\n-# '+details:''),price(item.price,'ask:item:'+item.id));
      });
    const size=tier?list.length||1:PER_PAGE,pages=Math.max(1,Math.ceil(list.length/size));page=Math.max(0,Math.min(pages-1,page||0));
    const empty={roles:'Nenhum cargo à venda ainda.',items:'Nenhum item à venda ainda. Mercadores criam itens com /vender.',powers:'Nenhum poder à venda.',premium:'Nenhum item premium à venda.'}[tab];
    const tabs=[['roles','Cargos'],['powers','Poderes'],['premium','Premium'],['items','Itens']].map(([id,name])=>button('shop:'+id+':0',t(name),id===tab?1:2,{disabled:id===tab}));
    return card(text('## '+icon('loja')+(tier?say('Loja {name}',{name:SHOPS[tier-1]})+(usable?', '+t('Usáveis').toLowerCase():''):t('Lojinha da Kiana'))),text((notice?notice+'\n':'')+(tab==='premium'?say('Você tem {money} na carteira e {bank} no banco. As contas usam os dois.',{money:money(w.cash),bank:money(w.bank)})+(e.shopOpen(w,tier)?'':'\n'+say('Esta loja abre com a Conta {name}.',{name:'**'+SHOPS[e.shopNeeds(guildId,tier)-1]+'**'})):say('Você tem {money} na carteira.',{money:money(w.cash)}))),line(),
      list.length?list.slice(page*size,(page+1)*size):text(t(empty)),line(),
      tier&&row({type:3,custom_id:PREFIX+'tier',placeholder:t('Escolher uma loja'),options:SHOPS.map((name,n)=>({label:say('Loja {name}',{name}),value:String(n+1),default:n+1===tier}))}),
      row(...tabs,...(tier?[button('shop:premium:'+(usable?tier:tier+10),t(usable?'Loja {name}':'Usáveis').replace('{name}',SHOPS[tier-1]),1)]:[])),
      pages>1&&row(button('shop:'+tab+':'+(page-1)+':previous',undefined,2,{...arrow('voltar','‹'),disabled:page===0}),button('page',(page+1)+' / '+pages,2,{disabled:true}),button('shop:'+tab+':'+(page+1)+':next',undefined,2,{...arrow('avancar','›'),disabled:page===pages-1})),
      (!tier||usable)&&row(button('bank',t('Banco')),button('bag',t('Inventário')),button('lottery',t('Loteria'))));
  }
  confirm(guildId,kind,id,price){
    const {t,say,money}=this.tools(guildId);let name,tab,page=0;
    if(kind==='power'){if(!Object.hasOwn(POWER_TEXT,id))throw new EconomyError('Isso não está mais à venda.');name=this.powerName(t,id);page=shopPage(id);tab=page?'premium':'powers';}
    else{const item=this.economy.items(guildId).find(x=>x.id===Number(id));if(!item)throw new EconomyError('Isso não está mais à venda.');name=item.role?'<@&'+item.role+'>':safe(item.name);tab=item.role?'roles':'items';}
    return card(text('## '+t('Confirmar compra')),text(say('Comprar {name} por {money}?',{name:'**'+name+'**',money:money(price)})),
      row(button(['buy',kind,id,price].join(':'),t('Comprar'),3),button('shop:'+tab+':'+page,t('Voltar'))));
  }
  powerResult(guildId,r){
    const {t,say,money}=this.tools(guildId);
    if(r.prize)return icon(POWER_TEXT[r.id][0])+(r.prize==='nothing'?t('A caixa estava vazia. Mais sorte na próxima!'):r.item?say('A caixa tinha {money} e {name}!',{money:money(r.coins),name:'**'+this.powerName(t,r.item)+'**'}):r.prize==='coins'?say('A caixa tinha {money}!',{money:money(r.coins)}):say('A caixa tinha {name}!',{name:'**'+this.powerName(t,r.power)+'**'}));
    if(r.limit)return icon(POWER_TEXT[r.id][0])+say('Seu banco agora guarda até {n}.',{n:r.limit});
    if(r.id==='refresh')return icon('refresh')+t('Refresh de missão guardado. Use em /missoes.');
    if(POWERS[r.id].forever)return say('{name} é seu para sempre.',{name:'**'+this.powerName(t,r.id)+'**'});
    const stored=STORED_FAMILY[POWERS[r.id].family];if(stored)return say('{name} guardado: {next}.',{name:'**'+this.powerName(t,r.id)+'**',next:t(stored)});
    if(STORED_TEXT[r.id])return say('{name} guardado: {next}.',{name:'**'+this.powerName(t,r.id)+'**',next:this.storedText(guildId,r.id,POWERS[r.id].uses)});
    return say('{name} vale até {when}.',{name:'**'+this.powerName(t,r.id)+'**',when:when(r.until,'f')});
  }
  refreshButton(guildId,member){
    const n=this.economy.hasPower(guildId,member.id,'refresh')&&this.economy.held(guildId,member.id,'refresh');
    return n?[button('refresh',this.tools(guildId).say('Usar Refresh ({n})',{n}))]:[];
  }
  passButton(guildId,member){
    const {t}=this.tools(guildId),e=this.economy,pass=e.owned(guildId,member.id,'passe').sort((a,b)=>b.value-a.value)[0];
    return pass&&!e.missions(guildId,member.id).all?[button('pass',t('Usar')+' '+t(POWER_TEXT[pass.id][1]),3)]:[];
  }
  missions(guildId,member,notice){
    const {t,n,say,money}=this.tools(guildId),{list,all,reset,bonus}=this.economy.missions(guildId,member.id);
    return [...this.rareCard(guildId,member),...card(text('## '+icon('missao')+t('Missões de hoje')),notice&&text(notice),line(),
      list.map(m=>text((m.progress>=m.goal?icon('feito')+'~~':icon(MISSION_TEXT[m.kind][0])+'**')+say(MISSION_TEXT[m.kind][1],{n:m.goal})+(m.progress>=m.goal?'~~':'**')+'\n-# '+n(m.progress)+' / '+n(m.goal)+', +'+n(m.reward)+' '+coin())),line(),
      text((all?icon('feito'):'')+say('Complete todas e ganhe mais {money}.',{money:money(bonus)})+'\n-# '+say('Novas missões {when}.',{when:when(reset)})),
      row(...this.passButton(guildId,member),...this.refreshButton(guildId,member),button('bank',t('Banco')),button('shop:roles:0',t('Loja'))))];
  }
  // A missão rara, épica ou lendária fica em um cartão próprio, acima das outras.
  rareCard(guildId,member){
    const {t,n,say}=this.tools(guildId),rare=this.economy.special.rare(guildId,member.id);if(!rare)return [];
    const filled=Math.min(10,Math.floor(rare.progress/rare.goal*10)),{tier}=JOBS[rare.job],look=TIER_LOOK[tier];
    return [{type:17,accent_color:look.color,components:[text('# '+icon(look.icon)+t(TIERS[tier].name)),
      text('**'+say(RARE_TEXT[rare.kind],{n:rare.goal})+'**\n`'+'█'.repeat(filled)+'░'.repeat(10-filled)+'` '+n(rare.progress)+' / '+n(rare.goal)),line(),
      text('*'+t(JOBS[rare.job].hint)+'*\n-# '+say('Acaba {when}.',{when:when(rare.until)}))]}];
  }
  privilegedName(t,job){return icon(PRIVILEGED_ICONS[job])+t(JOBS[job].name);}
  privileged(guildId,member){
    const {t,say,money}=this.tools(guildId),s=this.economy.special,own=s.of(guildId,member.id);
    return card(text('## '+icon('coroa')+t('Empregos privilegiados')),text(t('Só dá para ganhar em uma missão rara, épica ou lendária.')),line(),
      text(s.active(guildId).map(job=>'**'+this.privilegedName(t,job)+'**'+(own?.job===job?' '+icon('feito').trim():'')+'\n'+t(JOBS[job].about)+'\n-# '+t(TIERS[JOBS[job].tier].name)+'. '+say('Vagas livres: {n} de {max}.',{n:Math.max(0,SEATS-s.holders(guildId,job).length),max:SEATS})).join('\n')||t('Nenhum está ligado neste servidor.')),
      own?.last>0&&text(say('Seu último pagamento: {money}',{money:money(own.last)})),row(button('jobs',t('Empregos'))));
  }
  async announcePrivileged(guild,{type,user,job,roleId,channel}){
    const target=channel&&guild.channels.cache.get(channel);if(!target?.send)return;
    const {t,say,money}=this.tools(guild.id),{tier}=JOBS[job],look=TIER_LOOK[tier],title=t(TIERS[tier].name),mission='**'+title+'**';
    const body={found:()=>[title,say('<@{user}>, esta missão apareceu para você: {mission}!',{user,mission})+'\n*'+t(JOBS[job].hint)+'*'],
      won:()=>[t('Emprego privilegiado'),say('<@{user}> completou a {mission} e agora é {name}!',{user,mission,name:icon(PRIVILEGED_ICONS[job])+'<@&'+roleId+'>'})+'\n'+t(JOBS[job].about)],
      late:()=>[title,say('<@{user}> completou a {mission}, mas outra pessoa chegou antes. O prêmio foi {money}.',{user,mission,money:money(LATE_PRIZE)})]}[type]();
    await target.send({components:[{type:17,accent_color:look.color,components:[text('## '+icon(look.icon)+body[0]),text(body[1]),...(type==='found'?[row(button('raremission',t('Ver missão'),3))]:[])]}],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:[user]}});
  }
  wage(guildId,job){const {say}=this.tools(guildId);return job.pay==='fixed'?say(PAY_TEXT[job.every],{n:job.amount})+' '+coin():say(PERCENT_TEXT[job.every],{n:job.amount})+' '+this.tools(guildId).t('do que você tem');}
  jobs(guildId,member,notice){
    const {t}=this.tools(guildId),e=this.economy;e.account(guildId,member.id,member);
    const jobs=e.config(guildId).jobs,has=job=>member.roles.cache.has(job.roleId),open=jobs.filter(j=>j.open);
    const lines=jobs.map(job=>'**'+safe(job.name)+'**'+(member.guild.roles.cache.get(job.roleId)?.name===job.name?'':' <@&'+job.roleId+'>')+(has(job)?' '+icon('feito').trim():'')+'\n-# '+this.wage(guildId,job)+(job.canRob?'. '+t('Pode roubar'):'')+(job.open?'':'. '+t('Só um administrador contrata')));
    // Um só texto por grupo: o Discord aceita no máximo 40 componentes por mensagem.
    const groups=[];for(let i=0;i<lines.length;i+=5)groups.push(text(lines.slice(i,i+5).join('\n')));
    const current=open.find(has),options=open.map(j=>({label:j.name,value:j.id,default:j===current}));
    return card(text('## '+icon('emprego')+t('Empregos')),notice&&text(notice),line(),jobs.length?groups:text(t('Nenhum emprego criado ainda. Um administrador cria no site, na página Economia.')),
      open.length>0&&row({type:3,custom_id:PREFIX+'job',placeholder:t('Escolher um emprego'),options}),(current||e.special.active(guildId).length>0)&&row(...(current?[button('quit',t('Sair do emprego'),4)]:[]),...(e.special.active(guildId).length?[button('privileged',t('Empregos privilegiados'))]:[])));
  }
  // Demissão: só acontece no botão vermelho, em até um minuto. O prazo vai no próprio botão.
  resignation(guildId,member,id){
    const {t,say}=this.tools(guildId),jobs=this.economy.heldJobs(guildId,member),job=id?jobs.find(j=>j.id===id):jobs.length===1&&jobs[0];
    const name=j=>j.tier?this.privilegedName(t,j.id.slice(2)):safe(j.name),until=this.economy.clock()+RESIGN_TIME;
    if(!jobs.length)throw new EconomyError('Você não tem nenhum emprego.');
    if(!job)return card(text('## '+icon('emprego')+t('Pedir demissão')),row({type:3,custom_id:PREFIX+'demitir:qual',placeholder:t('De qual emprego?'),options:jobs.slice(0,25).map(j=>({label:t(j.name).slice(0,100),value:j.id}))}));
    return card(text('## '+icon('emprego')+t('Pedir demissão')),text(say('Sair do emprego {name}?',{name:'**'+name(job)+'**'})+'\n'+t(job.tier?'Não dá para desfazer: sua vaga abre para outra pessoa, o pagamento de hoje se perde e só outra missão dá um emprego desses.':'Não dá para desfazer: para voltar, você precisa ser contratado de novo.')),
      row(button('demitir:sim:'+until+':'+job.id,t('Me demitir'),4),button('demitir:nao',t('Cancelar'))));
  }
  expireResignation(i){
    const key=i.guildId+':'+i.user.id;clearTimeout(this.resigning.get(key));
    const timer=setTimeout(()=>{this.resigning.delete(key);i.editReply({components:card(text(this.tools(i.guildId).t('O tempo acabou. Você continua no emprego.')))}).catch(()=>{});},RESIGN_TIME);timer.unref();this.resigning.set(key,timer);
  }
  bag(guildId,member,notice){
    const {t,say}=this.tools(guildId),e=this.economy,powers=e.activePowers(guildId,member.id).filter(({power:id})=>!POWERS[id].forever||e.best(guildId,member.id,POWERS[id].family)===POWERS[id].value),items=e.inventory(guildId,member.id);
    const grouped=new Map();for(const item of items){const key=JSON.stringify([item.name,item.description,item.seller]);grouped.set(key,{...item,count:(grouped.get(key)?.count||0)+1});}
    const shown=[...grouped.values()].slice(0,15);
    return card(text('## '+icon('mochila')+t('Inventário')),notice&&text(notice),line(),
      text('**'+t('Poderes')+'**\n'+(powers.map(p=>this.powerName(t,p.power)+': '+(STORED_TEXT[p.power]?this.storedText(guildId,p.power,e.usesLeft(guildId,member.id,p.power)):STORED_FAMILY[POWERS[p.power].family]?t(STORED_FAMILY[POWERS[p.power].family]):POWERS[p.power].forever?t('Para sempre').toLowerCase():p.power==='refresh'?say('{n} de {max} guardados',{n:e.held(guildId,member.id,'refresh'),max:POWERS.refresh.hold}):say('acaba {when}',{when:when(p.until)}))).join('\n')||t('Nenhum poder ativo.'))),
      text('**'+t('Itens')+'**\n'+(shown.map(x=>safe(x.name)+(x.count>1?' ×'+x.count:'')+(x.description?'\n-# '+safe(x.description):'')).join('\n')||t('Nenhum item.'))),
      shown.length>0&&row({type:3,custom_id:PREFIX+'use',placeholder:t('Usar um item'),options:shown.map(x=>({label:x.name,value:String(x.id)}))}),
      row(...this.refreshButton(guildId,member),button('bank',t('Banco')),button('shop:powers:0',t('Loja'))));
  }
  selling(guildId,member,notice){
    const {t,n}=this.tools(guildId),items=this.economy.itemsOf(guildId,member.id);
    return card(text('## '+icon('banca')+t('Sua banca')),notice&&text(notice),line(),
      text(items.map(x=>(x.role?'<@&'+x.role+'>':'**'+safe(x.name)+'**')+': '+n(x.price)+' '+coin()+(x.stock===null?'':', '+t('estoque')+' '+n(x.stock))).join('\n')||t('Você não está vendendo nada. Use /vender com nome e preço.')),
      items.length>0&&row({type:3,custom_id:PREFIX+'unsell',placeholder:t('Tirar da loja'),options:items.map(x=>({label:x.name,value:String(x.id)}))}));
  }
  storedText(guildId,power,n){
    const {t,say}=this.tools(guildId);
    return n>1?say('próximas {n} bombas',{n}):t(STORED_TEXT[power]);
  }
  numbers(list){return list.map(n=>'`'+String(n).padStart(2,'0')+'`').join(' ');}
  lotteryName(t,level){return t('Loteria {name}').replace('{name}',level?SHOPS[level-1]:t('Normal'));}
  // Sem escolher, abre a maior loteria que a conta da pessoa alcança.
  lottery(guildId,member,level,notice){
    const {t,n,say,money}=this.tools(guildId),L=RULES.lottery,e=this.economy,w=e.account(guildId,member.id,member),open=x=>!x||e.shopOpen(w,x),levels=L.levels.map((_,x)=>x);
    if(!L.levels[level])level=levels.filter(open).at(-1);
    const {price}=L.levels[level],{pot,drawAt,last,tickets}=e.lottery(guildId,member.id,level),locked=!open(level),off=locked||w.cash<price||tickets.length>=L.maxTickets;
    const mine=last?.winners.find(x=>x.user===member.id);
    return card(text('## '+icon('bilhete')+this.lotteryName(t,level)),notice&&text(notice),text(say('Prêmio acumulado: {money}',{money:money(pot)})+'\n-# '+say('Sorteio {when}.',{when:when(drawAt)})+(locked?'\n'+say('Esta loteria abre com a Conta {name}.',{name:'**'+SHOPS[e.shopNeeds(guildId,level)-1]+'**'}):'')),line(),
      text(say('Acerte os {all} números e leve tudo. Com 4, divide {four}% do prêmio; com 3, divide {three}%.',{all:L.pick,four:L.shares[4],three:L.shares[3]})),
      text('**'+t('Seus bilhetes')+':** '+tickets.length+' / '+L.maxTickets+(tickets.length?'\n'+tickets.map(x=>this.numbers(x)).join('\n'):'')),
      last&&text('**'+t('Último sorteio')+'**\n'+this.numbers(last.numbers)+(mine?'\n'+say('Você ganhou {money}!',{money:money(mine.prize)}):'')),
      text('-# '+say('Cada bilhete custa {n} mimos.',{n:price})),
      row({type:3,custom_id:PREFIX+'lotteries',placeholder:t('Escolher uma loteria'),options:levels.map(x=>({label:this.lotteryName(t,x),description:say('Prêmio {pot}, bilhete {price}',{pot:e.lottery(guildId,member.id,x).pot,price:L.levels[x].price}),value:String(x),default:x===level}))}),
      row(button('ticket:'+level,t('Escolher números'),3,{disabled:off}),button('quick:'+level,t('Números aleatórios'),2,{disabled:off}),button('bank',t('Banco')),button('shop:powers:0',t('Loja'))));
  }
  ticket(i,member,level,numbers){
    const {say}=this.tools(i.guildId),picked=this.economy.buyTicket(i.guildId,member.id,numbers,i.channelId,member,level);
    return this.lottery(i.guildId,member,level,icon('feito')+say('Bilhete comprado: {numbers}',{numbers:this.numbers(picked)}));
  }
  // Uma mensagem para todas as loterias da semana, no canal do último bilhete vendido entre elas.
  async announceDraw(guild,results){
    const channel=[...results].sort((a,b)=>b.lastTicket-a.lastTicket).map(r=>r.channel&&guild.channels.cache.get(r.channel)).find(Boolean);if(!channel)return;
    const {t,say,money}=this.tools(guild.id),max=Math.floor(15/results.length),users=new Set();
    const part=r=>{
      const shown=r.winners.slice(0,max);for(const x of shown)users.add(x.user);
      return text('### '+this.lotteryName(t,r.level)+'\n'+this.numbers(r.numbers)+'\n'+(shown.map(x=>say('<@{user}> acertou {hits} e ganhou {money}.',{user:x.user,hits:x.hits,money:money(x.prize)})).join('\n')+(r.winners.length>shown.length?'\n'+say('E mais {n} ganhadores.',{n:r.winners.length-shown.length}):'')||t('Ninguém ganhou desta vez.'))
        +'\n-# '+(r.jackpot?t('O prêmio principal saiu!')+' ':'')+say('Próximo prêmio: {money}.',{money:money(r.next)}));
    };
    const parts=results.flatMap((r,x)=>x?[line(),part(r)]:[part(r)]);
    await channel.send({components:card(text('## '+icon('bilhete')+t('Resultado da loteria')),line(),...parts,
      row(button('lottery',t('Comprar bilhete'),3))),flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:[...users]}});
  }
  luckLine(guildId,r){
    const {say,money}=this.tools(guildId);if(!r.bonus&&!r.back)return '';
    return '\n'+icon('pata')+(r.bonus?say('O Pé de coelho aumentou o prêmio em {money}.',{money:money(r.bonus)}):say('O Pé de coelho devolveu {money}.',{money:money(r.back)}));
  }
  betCard(guildId,member,r,side){
    const {t,say,money}=this.tools(guildId);
    return card(text('## '+icon('aposta')+t('Cara ou coroa')),text(say(r.landed==='heads'?'Deu **cara**.':'Deu **coroa**.')+' '+say(r.won?'<@{user}> ganhou {money}!':'<@{user}> perdeu {money}.',{user:member.id,money:money(Math.abs(r.pay+r.back-r.amount))})+this.luckLine(guildId,r)),
      row(button(['bet',member.id,r.amount,side].join(':'),t('Apostar de novo'))));
  }
  // Depois de cada aposta: quem chegou à meta recebe o cargo e o canal fica sabendo.
  async celebrate(i,member){
    const role=await this.economy.promote(i.guild,member);if(!role)return;
    const {t,say}=this.tools(i.guildId);
    await i.followUp({components:card(text('## '+icon('estrela')+t(role.name)),text(say('<@{user}> lucrou {goal} em apostas e ganhou o cargo {role}. Agora pode apostar até {max}.',{user:member.id,goal:role.goal,max:role.max,role:'<@&'+role.id+'>'}))),flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:[member.id]}});
  }
  slotsCard(guildId,member,r){
    const {t,say,money}=this.tools(guildId),face=name=>name==='mimo'?coin():icon(name).trim()||name,net=r.pay+r.back-r.amount;
    return card(text('## '+icon('slots')+t('Caça-níquel')),text('# '+r.reels.map(face).join('  ')),
      text(say(net>=0?'<@{user}> ganhou {money}!':'<@{user}> perdeu {money}.',{user:member.id,money:money(Math.abs(net))})+this.luckLine(guildId,r)),
      row(button(['spin',member.id,r.amount].join(':'),t('Girar de novo'))));
  }
  // O sorteio já foi feito quando a roda é desenhada, então a pessoa nunca espera para saber se apostou.
  async roulette(i,member,amount,pick){
    const g=i.guildId,{t,say,money}=this.tools(g),r=this.economy.roulette(g,member.id,amount,pick,member);
    if(i.isChatInputCommand())await i.deferReply();else await i.deferUpdate();
    let wheel=null;try{wheel=await this.wheel(r.landed);}catch(error){console.error('Falha ao desenhar a roleta:',error.message);}
    const color={red:'vermelho',black:'preto',green:'zero'}[colorOf(r.landed)],result=r.landed?r.landed+' '+t(color):'0',net=r.pay+r.back-r.amount;
    const chosen=ROULETTE_TEXT[pick]?t(ROULETTE_TEXT[pick][0]):pick;
    await i.editReply({components:card(text('## '+icon('roleta')+t('Roleta')),wheel&&{type:12,items:[{media:{url:'attachment://roleta.png'},description:result}]},
      text(say('Deu {result}.',{result:'**'+result+'**'})+' '+say(r.pay?'<@{user}> ganhou {money}!':'<@{user}> perdeu {money}.',{user:member.id,money:money(Math.abs(net))})+'\n-# '+say('Apostou {money} em {pick}.',{money:money(r.amount),pick:chosen})+this.luckLine(g,r)),
      row(button(['wheel',member.id,r.amount,pick].join(':'),t('Apostar de novo')))),files:wheel?[{attachment:wheel,name:'roleta.png'}]:[],attachments:[],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}});
    return this.celebrate(i,member);
  }

  async handle(i){
    const slash=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName),component=!slash&&!!i.customId?.startsWith(PREFIX);
    if(!slash&&!component)return false;
    if(i.inGuild()&&i.channelId)this.economy.special.places.set(i.guildId+':'+i.user.id,i.channelId);
    const V2=MessageFlags.IsComponentsV2,none={parse:[]};
    if(!i.inGuild()||!i.guild){await i.reply({content:translator({})('Use este comando em um servidor.'),flags:MessageFlags.Ephemeral});return true;}
    const g=i.guildId,{t,say,money}=this.tools(g),member=i.member,e=this.economy;
    if(component&&i.customId.startsWith(PREFIX+'mesa:')){await this.tables.press(i);return true;}
    if(component&&i.customId.startsWith(PREFIX+'troca:')){await this.trades.press(i);return true;}
    // replied: o que já foi confirmado precisa de editReply em vez de update.
    const show=(components,mentions=none)=>{
      if(i.deferred||i.replied)return i.editReply({components,allowedMentions:mentions,...(slash?{flags:V2}:{})});
      return component&&(!i.isModalSubmit()||i.isFromMessage())?i.update({components,allowedMentions:mentions}):i.reply({components,flags:V2|MessageFlags.Ephemeral,allowedMentions:mentions});
    };
    const open=(components,mentions=none)=>i.reply({components,flags:V2,allowedMentions:mentions});
    try{
      if(!e.enabled(g)){
        const url=i.memberPermissions?.has('Administrator')&&siteUrl('/api/login?module=economy');
        await i.reply({components:card(text(t('A economia está desligada neste servidor. Um administrador liga no site, na página Economia.')),url&&row({type:2,style:5,label:t('Abrir site'),url})),flags:V2|MessageFlags.Ephemeral});return true;
      }
      if(slash)await this.slash(i,{g,member,show,open,t,say,money});
      else await this.component(i,{g,member,show,t,say,money});
    }catch(error){
      if(!(error instanceof EconomyError))throw error;
      const message={components:card(text(say(error.key,error.vars))),allowedMentions:none};
      if(i.deferred&&slash)await i.editReply({...message,flags:V2});
      else if(i.deferred||i.replied)await i.followUp({...message,flags:V2|MessageFlags.Ephemeral});
      else await i.reply({...message,flags:V2|MessageFlags.Ephemeral});
    }
    return true;
  }
  async slash(i,{g,member,show,open,t,say,money}){
    const e=this.economy,person=async()=>{
      const user=i.options.getUser('usuario',true);
      if(user.bot||user.id===member.id||!await i.guild.members.fetch(user.id).catch(()=>null))throw new EconomyError('Escolha outro membro humano deste servidor.');
      return user.id;
    };
    switch(i.commandName){
      case 'loja':return show(this.shop(g,member));
      case 'banco':return show(this.bank(g,member));
      case 'missoes':return show(this.missions(g,member));
      case 'emprego':return show(this.jobs(g,member));
      case 'demitir':await show(this.resignation(g,member));return this.expireResignation(i);
      case 'inventario':return show(this.bag(g,member));
      case 'loteria':return show(this.lottery(g,member));
      case 'daily':{
        const r=e.daily(g,member.id,member);
        return open(card(text('## '+icon('calendario')+t('Prêmio diário')),text(say('<@{user}> ganhou {money}!',{user:member.id,money:money(r.amount)})+(r.times>1?' '+say('Multiplicado por {n}.',{n:r.times}):''))));
      }
      case 'pay':{
        const to=await person(),amount=e.pay(g,member.id,to,i.options.getInteger('valor',true),member);
        return open(card(text('## '+icon('coracao')+t('Que mimo!')),text(say('<@{from}> mandou {money} para <@{to}>.',{from:member.id,to,money:money(amount)}))),{parse:[],users:[to]});
      }
      case 'trocar':return this.trades.begin(i,member.id,await person());
      case 'apostar':{
        const side=i.options.getString('lado',true);
        await open(this.betCard(g,member,e.bet(g,member.id,i.options.getInteger('valor',true),side,member),side));return this.celebrate(i,member);
      }
      case '21':return this.tables.open(i,i.options.getInteger('valor',true),member);
      case 'slots':await open(this.slotsCard(g,member,e.slots(g,member.id,i.options.getInteger('valor',true),member)));return this.celebrate(i,member);
      case 'roleta':{
        const group=i.options.getString('aposta'),number=i.options.getInteger('numero');
        if((group===null)===(number===null))throw new EconomyError('Escolha uma aposta ou um número, só um dos dois.');
        return this.roulette(i,member,i.options.getInteger('valor',true),group??String(number));
      }
      case 'roubar':{
        const victim=await person(),r=e.rob(g,member,victim);
        return open(card(text('## '+icon('roubo')+t(r.won?'Roubo!':'Pego no flagra!')),text(say(r.won?'<@{from}> roubou {money} de <@{to}>.':r.got<r.amount?'<@{from}> tentou roubar <@{to}> e pagou {money} de multa. A vítima ficou com {got}.':'<@{from}> tentou roubar <@{to}> e pagou {money} de multa para a vítima.',{from:member.id,to:victim,money:money(r.amount),got:money(r.got)})+(r.trapped?'\n'+icon('armadilha')+t('Caiu na Armadilha: multa tripla.'):'')+(r.won?'\n-# '+t('No banco, ninguém rouba.'):''))),{parse:[],users:[victim]});
      }
      case 'vender':{
        if(!e.isMerchant(g,member))throw new EconomyError('Só quem tem o cargo de mercador pode vender. Peça a um administrador.');
        const name=i.options.getString('nome'),price=i.options.getInteger('preco'),role=i.options.getRole('cargo');
        if(name===null&&price===null&&!role)return show(this.selling(g,member));
        if(price===null||name===null&&!role)throw new EconomyError('Para vender, informe o preço e o nome do item, ou o preço e um cargo seu.');
        e.addItem(i.guild,member,{name:name??role.name,price,description:i.options.getString('descricao'),stock:i.options.getInteger('estoque'),role:role?.id,days:i.options.getInteger('dias')});
        return show(this.selling(g,member,icon('feito')+t('Já está na loja.')));
      }
    }
  }
  async component(i,{g,member,show,t,say,money}){
    const e=this.economy,[,action,a,b,c]=i.customId.split(':');
    if(i.isModalSubmit()){
      if(action==='ticket')return show(this.ticket(i,member,Number(a||0),(i.fields.getTextInputValue('numbers').match(/\d+/g)||[]).map(Number)));
      const raw=i.fields.getTextInputValue('amount').replace(/[.\s,]/g,''),amount=/^\d{1,12}$/.test(raw)?Number(raw):0;
      if(action==='deposit')return show(this.bank(g,member,icon('feito')+say('Você depositou {money}.',{money:money(e.deposit(g,member.id,amount,member))})));
      if(action==='withdraw')return show(this.bank(g,member,icon('feito')+say('Você sacou {money}.',{money:money(e.withdraw(g,member.id,amount,member))})));
      return;
    }
    switch(action){
      case 'bank':return show(this.bank(g,member));
      case 'lottery':{
        // No anúncio do sorteio, a loteria abre só para quem clicou.
        const own=i.message?.flags?.has?.(MessageFlags.Ephemeral);
        return own?show(this.lottery(g,member)):i.reply({components:this.lottery(g,member),flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
      }
      // São mais números do que um menu do Discord aceita, por isso a pessoa digita.
      case 'ticket':
        return i.showModal(new ModalBuilder().setCustomId(PREFIX+'ticket:'+(a||0)).setTitle(this.lotteryName(t,Number(a||0))).addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('numbers').setLabel(say('{n} números de 1 a {max}',{n:RULES.lottery.pick,max:RULES.lottery.from})).setPlaceholder('3 8 14 21 30').setStyle(TextInputStyle.Short).setMaxLength(40).setRequired(true))));
      case 'lotteries':return show(this.lottery(g,member,Number(i.values[0])));
      case 'quick':return show(this.ticket(i,member,Number(a||0),null));
      case 'missions':return show(this.missions(g,member));
      case 'pass':{const r=e.useMissionPass(g,member.id,member);return show(this.missions(g,member,icon('feito')+say('Missões completadas: {n}. Você ganhou {money}.',{n:r.n,money:money(r.coins)})));}
      case 'refresh':e.refreshMissions(g,member.id);return show(this.missions(g,member,icon('refresh')+t('Missões trocadas.')));
      case 'raremission':return i.reply({components:this.missions(g,member),flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
      case 'jobs':return show(this.jobs(g,member));
      case 'privileged':return show(this.privileged(g,member));
      case 'bag':return show(this.bag(g,member));
      case 'shop':return show(this.shop(g,member,['roles','powers','premium','items'].includes(a)?a:'roles',Number(b)));
      case 'tier':return show(this.shop(g,member,'premium',Number(i.values[0])));
      case 'deposit':case 'withdraw':
        return i.showModal(new ModalBuilder().setCustomId(PREFIX+action).setTitle(t(action==='deposit'?'Depositar':'Sacar')).addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('amount').setLabel(t('Quantos mimos?')).setStyle(TextInputStyle.Short).setMaxLength(12).setRequired(true))));
      case 'depositall':return show(this.bank(g,member,icon('feito')+say('Você depositou {money}.',{money:money(e.deposit(g,member.id,'all',member))})));
      case 'ask':return show(this.confirm(g,a,b,Number(c)));
      case 'buy':{
        if(a==='power')return show(this.shop(g,member,POWERS[b]?.shop?'premium':'powers',shopPage(b),this.powerResult(g,e.buyPower(g,member.id,b,Number(c),member))));
        await i.deferUpdate();
        const {item,until}=await e.buyItem(i.guild,member,Number(b),Number(c));
        const name='**'+(item.role?'<@&'+item.role+'>':safe(item.name))+'**';
        return show(this.shop(g,member,item.role?'roles':'items',0,icon('feito')+(until?say('Você comprou {name}. Vale até {when}.',{name,when:when(until,'f')}):say('Você comprou {name}.',{name}))));
      }
      case 'job':case 'quit':{
        await i.deferUpdate();
        let job;
        try{job=await e.takeJob(i.guild,member,action==='quit'?null:i.values[0]);}
        catch(error){if(error instanceof EconomyError)throw error;console.error('Falha ao trocar de emprego:',error.message);throw new EconomyError('Não consigo entregar o cargo desse emprego. Avise um administrador.');}
        return show(this.jobs(g,await i.guild.members.fetch({user:member.id,force:true}),job?icon('feito')+say('Agora você trabalha como {name}.',{name:'**'+safe(job.name)+'**'}):icon('feito')+t('Você saiu do emprego.')));
      }
      case 'demitir':{
        if(a==='qual'){await show(this.resignation(g,member,i.values[0]));return this.expireResignation(i);}
        const key=g+':'+member.id;
        if(a==='sim'&&e.clock()>Number(b))throw new EconomyError('O tempo acabou. Você continua no emprego.');
        clearTimeout(this.resigning.get(key));this.resigning.delete(key);
        if(a!=='sim')return show(card(text(t('Você continua no emprego.'))));
        await i.deferUpdate();
        const job=await e.resign(i.guild,await i.guild.members.fetch({user:member.id,force:true}),i.customId.split(':').slice(4).join(':'));
        return show(card(text(icon('feito')+say('Você se demitiu do emprego {name}.',{name:'**'+safe(t(job.name))+'**'}))));
      }
      case 'use':{
        const item=e.useItem(g,member.id,Number(i.values[0]));
        await show(this.bag(g,member));
        // Quem vendeu é avisado, porque é quem cumpre o que o item promete.
        return i.followUp({components:card(text(say('<@{user}> usou {name}!',{user:member.id,name:'**'+safe(item.name)+'**'})+(item.description?'\n'+safe(item.description):'')+(item.seller?'\n-# '+say('Vendido por {user}',{user:'<@'+item.seller+'>'}):''))),flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:item.seller?[item.seller]:[]}});
      }
      case 'unsell':e.removeItem(g,Number(i.values[0]),member.id);return show(this.selling(g,member));
      case 'bet':
        // Só quem apostou pode repetir a aposta.
        if(a!==member.id)return i.deferUpdate();
        await show(this.betCard(g,member,e.bet(g,member.id,Number(b),c==='heads'?'heads':'tails',member),c));return this.celebrate(i,member);
      case 'spin':
        if(a!==member.id)return i.deferUpdate();
        await show(this.slotsCard(g,member,e.slots(g,member.id,Number(b),member)));return this.celebrate(i,member);
      case 'wheel':
        if(a!==member.id)return i.deferUpdate();
        return this.roulette(i,member,Number(b),c);
      default:return i.deferUpdate();
    }
  }
}
module.exports={EconomyUI,commands,loadEmojis,coin,ICONS,POWER_TEXT,MISSION_TEXT,RARE_TEXT,PRIVILEGED_ICONS,TIER_LOOK};
