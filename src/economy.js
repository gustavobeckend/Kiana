'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomInt}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {PermissionFlagsBits:P}=require('discord.js');
const {safeRole}=require('./xp-roles');
const {Privileged,JOBS}=require('./privileged');
const {colorOf}=require('./cards');

const MINUTE=60000,HOUR=60*MINUTE,DAY=24*HOUR;
// O dia do /daily e das missões vira à meia-noite de Brasília.
const DAY_SHIFT=3*HOUR;
const RULES={
  messageCooldown:MINUTE,missionMessageGap:5000,levelReward:20,
  // Sorteio do /daily: chance em mil e faixa de cada prêmio. A média é de cerca de 475 mimos.
  daily:[{chance:700,min:200,max:400},{chance:230,min:401,max:800},{chance:54,min:801,max:2000},{chance:14,min:2001,max:4000},{chance:2,min:4001,max:5800}],
  // Quanto vale o prêmio do /daily em cada conta, da grátis à Infinite. Os itens de daily multiplicam em cima disso.
  dailyTimes:[1,2,4,6,10],
  // accounts: a conta que a pessoa compra troca limit e yieldUpTo pelos dela. Os Cofres somam em todas.
  // yieldUpTo: só essa parte do saldo rende. Sem isso, um banco de 5 milhões pagaria 25.000 por dia.
  // extra: pontos somados ao rendimento do servidor. Com 0,5% ao dia, a Infinite rende 4%, que é o teto (maxRate).
  bank:{limit:100000,yieldUpTo:100000,accounts:[
    {id:'gold',limit:250000,yieldUpTo:150000,extra:0.5},
    {id:'platinum',limit:1000000,yieldUpTo:200000,extra:1.5},
    {id:'black',limit:3500000,yieldUpTo:300000,extra:2.5},
    {id:'infinite',limit:5000000,yieldUpTo:400000,extra:3.5}
  ],maxRate:4,vault:10000,maxVaults:10,maxIdleDays:30},
  // Carteira pequena perde 5%, até 500. Da grande vão 3%, até 60.000 por dia, somando bombas e roubos.
  // insured: quanto o Seguro de bomba cobre em cada uma.
  bomb:{percent:5,max:500,rich:3,richMax:60000,insured:2000},
  // Quem lucra goal em apostas ganha o cargo, que sobe a aposta máxima. Do menor para o maior.
  // accounts: quantas vezes esse máximo sobe em cada conta, da grátis à Infinite.
  bet:{max:1000,accounts:[1,1.5,2,3,5],cooldown:5000,tiers:[
    {name:'Apostador',goal:50000,max:5000},
    {name:'Apostador Experiente',goal:200000,max:15000},
    {name:'Grande Apostador',goal:500000,max:30000}
  ]},
  // Pé de coelho, em %: quanto o lucro cresce ao ganhar e quanto da aposta volta ao perder. Só vale sobre os primeiros maxBet da aposta:
  // sem isso, uma aposta de 150.000 pagaria o preço dele várias vezes.
  luck:{bonus:50,back:35,maxBet:30000},
  // Prêmios em vezes a aposta. No longo prazo a máquina devolve cerca de 90%.
  slots:{symbols:['mimo','coracao','estrela','raio','pata','caixa'],jackpot:20,three:8,two:1.5},
  roulette:{number:36,even:2},
  // Semanal, domingo às 20h de Brasília. O prêmio é o que foi pago nos bilhetes, mais o valor inicial. shares: % para quem acerta 3 e 4;
  // quem acerta os 5 leva o resto, e sem ganhador ele acumula.
  // levels: a normal e a de cada conta do banco, na ordem. Cada uma tem o próprio prêmio. O valor inicial são 200 bilhetes: assim, quem
  // compra os 10 sozinho recebe de volta, na média, cerca de metade do que pagou.
  lottery:{pick:5,from:30,maxTickets:10,shares:{3:10,4:30},levels:[{price:100,seed:20000},{price:500,seed:100000},{price:1500,seed:300000},{price:5000,seed:1000000},{price:10000,seed:2000000}]},
  // Carteira pequena: de min a max %, até cap. Da grande vão rich %, até richMax (ou gloveRich com a Luva), e a multa de quem falha é
  // richFine % do que levaria. O que passa da multa comum some: se fosse para a vítima, daria para mandar mimos sem limite.
  // shielded: quanto o Escudo cobre de cada roubo. perDay: o máximo que um ladrão leva por dia.
  rob:{rich:2,richMax:30000,gloveRich:10000,richFine:50,shielded:2000,perDay:30000,chance:50,gloveChance:95,gloveCap:2000,trapFine:3,min:10,max:25,cap:1000,victimMin:50,cooldown:HOUR,protection:3*HOUR,finePercent:10,fineMin:50,fineMax:500},
  // Quem some do servidor deixa de acumular salário depois de 7 dias.
  // capPerDay: soma de todos os empregos da pessoa. overtimePerDay: o máximo que a Hora extra soma. max: o maior salário que o site aceita em cada forma de pagar.
  salary:{maxDays:7,capPerDay:5000,percentCapPerDay:2500,overtimePerDay:2000,max:{fixed:{hour:208,day:5000},percent:{day:1,month:30,year:100}}},
  // rare: uma caixa em mil traz o Pé de coelho.
  box:{rare:1000,nothing:30,power:20,jackpot:5,jackpotPrize:1000,min:50,max:400},
  // crates: nada ou o prêmio grande, em %; o resto são mimos, de min a max vezes o preço de fábrica.
  // item: dos prêmios em mimos, quantos pontos vêm com um usável da mesma loja junto.
  // Só a Caixa de luxo traz Pé de coelho. Contando os itens, todas devolvem em média de 80% a 90% do preço.
  crates:{nothing:10,item:30,luxo:{luck:12,jackpot:6,min:.1,max:.4},others:{luck:0,jackpot:8,min:.25,max:.6}},
  missions:{bonus:100},
  maxPrice:10000000,
  // Quanto cada pessoa pode mandar, e quanto pode receber, de outros membros por semana: /pay, trocas e lojas de mercadores.
  // Um valor por conta, da grátis à Infinite.
  weekTransfer:{sent:[100000,150000,200000,300000,500000],received:[150000,225000,300000,450000,750000]},merchantItems:10,serverItems:50
};
// week: compras por semana. hold: quantos dá para juntar; nos que valem por tempo, conta o tempo que falta.
// Sem week, a conta já não fecha a favor de quem junta: o preço cobre o ganho.
const POWERS={
  bomb:{price:500,ms:DAY,week:3,hold:2},
  xp:{price:800,ms:HOUR,week:7,hold:3},
  // Custa o mesmo que o maior roubo de uma carteira pequena. Das grandes, só cobre uma parte (RULES.rob.shielded).
  shield:{price:1000,ms:12*HOUR,week:4,hold:2},
  // Soma um prêmio da conta grátis. Três dias pegam até quatro: cerca de 1.900 a mais, em média.
  daily:{price:2000,ms:3*DAY},
  // Vale para a próxima aposta, ganhando ou perdendo. Empate não gasta.
  // O preço cobre o ganho médio na maior aposta (cerca de 23.600, um número na roleta com 30.000).
  luck:{price:24000,ms:null,hold:1},
  glove:{price:1500,ms:null,week:5,hold:1},
  trap:{price:600,ms:null,hold:1},
  overtime:{price:1200,ms:DAY,week:3,hold:2},
  insurance:{price:700,ms:null,uses:3,hold:1},
  // As três missões novas pagam de 1.100 a 1.550, com o bônus.
  refresh:{price:1000,ms:null,week:3,hold:3,weekUses:3},
  vault:{price:1500,instant:true},
  // Contas do banco: compradas em ordem e pagas com carteira e banco juntos.
  // Cada uma custa o que a anterior guarda mais uma parte que tem de ser juntada fora do banco: 20% na Gold, 80% nas outras.
  gold:{price:120000,instant:true,shop:1},
  platinum:{price:450000,instant:true,shop:2},
  black:{price:1800000,instant:true,shop:3},
  infinite:{price:6300000,instant:true,shop:4},
  // As lojas das contas: shop é a conta que abre, 1 é a Gold. Itens da mesma family não somam, vale o melhor.
  // value: caixa, prêmio grande; agenda, bônus; daily e radar, multiplicador; renda, mimos por dia;
  // bomba e roubo, % a menos de perda; cofre, espaço no banco; xp, % a mais.
  // Os preços seguem o que se ganha por dia em cada conta: cerca de 15.000 na Platinum, 50.000 na Black e 100.000 na Infinite.
  // Agenda e renda se pagam em menos de um ano de uso diário.
  luxo:{price:10000,shop:1,family:'caixa',value:60000,instant:true},
  agenda:{price:120000,shop:1,family:'agenda',value:2000,slots:1,forever:true},
  reforcado:{price:60000,shop:1,family:'daily',value:1.5,forever:true},
  poupanca:{price:45000,shop:1,family:'renda',value:300,forever:true},
  capacete:{price:30000,shop:1,family:'bomba',value:25,forever:true},
  alarme:{price:40000,shop:1,family:'roubo',value:25,forever:true},
  cofregold:{price:60000,shop:1,family:'cofre',value:50000,forever:true},
  xpgold:{price:50000,shop:1,family:'xp',value:10,forever:true},
  caixaplatinum:{price:50000,shop:2,family:'caixa',value:300000,instant:true},
  agendaplatinum:{price:500000,shop:2,family:'agenda',value:4000,slots:2,forever:true},
  diario:{price:300000,shop:2,family:'daily',value:2,forever:true},
  renda:{price:300000,shop:2,family:'renda',value:1200,forever:true},
  colete:{price:200000,shop:2,family:'bomba',value:50,forever:true},
  cao:{price:250000,shop:2,family:'roubo',value:50,forever:true},
  cofreplatinum:{price:300000,shop:2,family:'cofre',value:200000,forever:true},
  xpplatinum:{price:250000,shop:2,family:'xp',value:25,forever:true},
  caixablack:{price:200000,shop:3,family:'caixa',value:1200000,instant:true},
  agendablack:{price:1400000,shop:3,family:'agenda',value:7000,slots:3,forever:true},
  dailyblack:{price:900000,shop:3,family:'daily',value:3,forever:true},
  fundo:{price:1500000,shop:3,family:'renda',value:5000,forever:true},
  radar:{price:1500000,shop:3,family:'radar',value:2,forever:true},
  bunker:{price:1000000,shop:3,family:'bomba',value:75,forever:true},
  seguranca:{price:1200000,shop:3,family:'roubo',value:75,forever:true},
  cofreblack:{price:1000000,shop:3,family:'cofre',value:500000,forever:true},
  caixainfinite:{price:500000,shop:4,family:'caixa',value:3000000,instant:true},
  agendainfinite:{price:3000000,shop:4,family:'agenda',value:12000,slots:4,forever:true},
  dailyinfinite:{price:1800000,shop:4,family:'daily',value:4,forever:true},
  holding:{price:3500000,shop:4,family:'renda',value:10000,forever:true},
  satelite:{price:4000000,shop:4,family:'radar',value:3,forever:true},
  seguro:{price:3000000,shop:4,family:'bomba',value:100,forever:true},
  guardacostas:{price:2500000,shop:4,family:'roubo',value:90,forever:true},
  cofreinfinite:{price:2000000,shop:4,family:'cofre',value:1000000,forever:true},
  // Usáveis das lojas das contas, também em ordem de shop. O bilhete custa mais do que rende em média, para qualquer conta;
  // o resto tem limite por semana. passe, missões completadas; bilhete, prêmios da conta grátis; turbo, multiplicador; blindagem, horas.
  passegold:{price:1000,shop:1,use:true,family:'passe',value:1,ms:null,week:2,hold:1},
  bilhetegold:{price:2400,shop:1,use:true,family:'bilhete',value:6,ms:null,hold:1},
  turbogold:{price:600,shop:1,use:true,family:'turbo',value:2,ms:3*HOUR,week:3,hold:1},
  elixirgold:{price:2000,shop:1,use:true,family:'elixir',value:2,ms:4*HOUR,week:2,hold:1},
  blindagemgold:{price:2500,shop:1,use:true,family:'blindagem',value:24,ms:24*HOUR,week:1,hold:1},
  passeplatinum:{price:3000,shop:2,use:true,family:'passe',value:2,ms:null,week:2,hold:1},
  bilheteplatinum:{price:9500,shop:2,use:true,family:'bilhete',value:20,ms:null,hold:1},
  turboplatinum:{price:2500,shop:2,use:true,family:'turbo',value:5,ms:3*HOUR,week:3,hold:1},
  elixirplatinum:{price:8000,shop:2,use:true,family:'elixir',value:2.5,ms:6*HOUR,week:2,hold:1},
  blindagemplatinum:{price:6000,shop:2,use:true,family:'blindagem',value:36,ms:36*HOUR,week:1,hold:1},
  passeblack:{price:6000,shop:3,use:true,family:'passe',value:3,ms:null,week:2,hold:1},
  bilheteblack:{price:17000,shop:3,use:true,family:'bilhete',value:36,ms:null,hold:1},
  turboblack:{price:5500,shop:3,use:true,family:'turbo',value:10,ms:3*HOUR,week:3,hold:1},
  elixirblack:{price:20000,shop:3,use:true,family:'elixir',value:3,ms:8*HOUR,week:2,hold:1},
  blindagemblack:{price:10000,shop:3,use:true,family:'blindagem',value:48,ms:48*HOUR,week:1,hold:1},
  passeinfinite:{price:12000,shop:4,use:true,family:'passe',value:5,ms:null,week:2,hold:1},
  bilheteinfinite:{price:38000,shop:4,use:true,family:'bilhete',value:80,ms:null,hold:1},
  turboinfinite:{price:12000,shop:4,use:true,family:'turbo',value:20,ms:3*HOUR,week:3,hold:1},
  elixirinfinite:{price:50000,shop:4,use:true,family:'elixir',value:4,ms:12*HOUR,week:2,hold:1},
  blindageminfinite:{price:20000,shop:4,use:true,family:'blindagem',value:72,ms:72*HOUR,week:1,hold:1},
  box:{price:350,instant:true}
};
// O nome de cada conta, que é também o da loja dela.
const SHOPS=['Gold','Platinum','Black','Infinite'];
const ROULETTE={red:n=>colorOf(n)==='red',black:n=>colorOf(n)==='black',even:n=>n%2===0,odd:n=>n%2===1,low:n=>n<19,high:n=>n>18};
// Conta Black custou 50.000 por pouco tempo, quando era a única.
const LEVEL_PRICES={bomb:300,xp:500,glove:800,overtime:900,box:300,black:50000};
const ACCOUNT_PRICES={gold:25000,platinum:75000,black:250000,infinite:1000000};
const LIFETIME_PRICES={seguro:50000,diario:60000};
// Os primeiros preços das lojas Platinum, Black e Infinite.
const SHOP_PRICES={caixaplatinum:30000,agendaplatinum:250000,diario:200000,renda:200000,colete:90000,cao:150000,cofreplatinum:200000,xpplatinum:150000,caixablack:100000,agendablack:450000,dailyblack:400000,fundo:1000000,radar:500000,bunker:300000,seguranca:500000,cofreblack:500000,caixainfinite:300000,agendainfinite:800000,dailyinfinite:700000,holding:2000000,satelite:1500000,seguro:1000000,guardacostas:1200000,cofreinfinite:900000,passeplatinum:1800,bilheteplatinum:2300,turboplatinum:1100,elixirplatinum:4000,blindagemplatinum:4000,passeblack:2600,bilheteblack:4000,turboblack:2200,elixirblack:9000,blindagemblack:6500,passeinfinite:4000,bilheteinfinite:6200,turboinfinite:3800,elixirinfinite:20000,blindageminfinite:10000};
// Antes de o /daily e o roubo crescerem com a conta.
const GAIN_PRICES={glove:1200,bilhetegold:1200,bilheteplatinum:4000,bilheteblack:8000,bilheteinfinite:13500};
const OLD_PRICES={shield:400,box:250},OLD_ITEM_PRICES={glove:400,trap:300,overtime:500,insurance:400,refresh:200};
// O Pé de coelho sai por um sorteio à parte: vale muito mais do que a caixa custa.
const BOX_POWERS=['bomb','xp','shield'];
const FOREVER=8.64e15;
const MISSIONS={
  // Cada meta tem o seu prêmio, de 200 a 800: quanto mais difícil, mais paga.
  messages:{goals:[20,30,50],rewards:[300,450,700]},
  voice:{goals:[20,30,60],rewards:[350,500,800]},
  daily:{goals:[1],rewards:[200]},deposit:{goals:[1],rewards:[200]},rep:{goals:[1],rewards:[250]},bet:{goals:[1],rewards:[250]},
  // Só aparecem nas missões extras da Agenda.
  wager:{goals:[1000,3000],rewards:[300,500]},games:{goals:[5,10],rewards:[300,450]},buy:{goals:[1],rewards:[250]}
};
const PAY={fixed:['hour','day'],percent:['day','month','year']};
const DAYS={day:1,month:30,year:365},PAY_NAMES={fixed:{hour:' mimos por hora',day:' mimos por dia'},percent:{day:'% ao dia',month:'% ao mês',year:'% ao ano'}};
const defaults=()=>({enabled:false,merchantRoleId:null,merchantName:'Mercador',gamblerRoles:[],messageMax:3,voice:1,interest:0.5,jobs:[],powers:{},privileged:{}});

// Erro que a pessoa pode ler: key é traduzida, vars preenchem {n}.
class EconomyError extends Error{constructor(key,vars={}){super(key.replace(/\{(\w+)\}/g,(m,k)=>vars[k]??m));this.key=key;this.vars=vars;}}
const fail=(key,vars)=>{throw new EconomyError(key,vars);};
const dayOf=now=>Math.floor((now-DAY_SHIFT)/DAY);
// Domingo, 23h UTC. O primeiro da época Unix foi em 4 de janeiro de 1970.
const WEEK=7*DAY,DRAW_SHIFT=3*DAY+23*HOUR;
const nextDraw=now=>(Math.floor((now-DRAW_SHIFT)/WEEK)+1)*WEEK+DRAW_SHIFT;
const nextDay=now=>(dayOf(now)+1)*DAY+DAY_SHIFT;
// A semana dos limites vira na segunda-feira, à meia-noite de Brasília. O dia 4 da época Unix foi uma segunda.
const weekOf=now=>Math.floor((dayOf(now)-4)/7);
const nextWeek=now=>((weekOf(now)+1)*7+4)*DAY+DAY_SHIFT;
const stamp=ms=>'<t:'+Math.ceil(ms/1000)+':R>';
const roleIds=member=>member?.roles?.cache||new Map();
const amountOf=(value,max=RULES.weekTransfer.sent.at(-1))=>{if(!Number.isSafeInteger(value)||value<1||value>max)fail('Informe um valor inteiro de 1 a {max}.',{max});return value;};
const clean=(value,max)=>String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,max);

class Economy{
  constructor(store,file=path.join(__dirname,'..','data','economy.sqlite'),{clock=Date.now,random=randomInt}={}){
    Object.assign(this,{store,file,clock,random,lastEarn:new Map(),lastMission:new Map(),lastBet:new Map(),promoting:new Map(),busy:new Set(),sweeping:false});
    fs.mkdirSync(path.dirname(file),{recursive:true});
    if(!fs.existsSync(file))fs.closeSync(fs.openSync(file,'a',0o600));
    this.db=new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=NORMAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS wallet(
        guild TEXT NOT NULL,user TEXT NOT NULL,cash INTEGER NOT NULL DEFAULT 0,bank INTEGER NOT NULL DEFAULT 0,
        vaults INTEGER NOT NULL DEFAULT 0,fraction REAL NOT NULL DEFAULT 0,interest_at INTEGER NOT NULL DEFAULT 0,
        daily_day INTEGER NOT NULL DEFAULT 0,streak INTEGER NOT NULL DEFAULT 0,
        rob_at INTEGER NOT NULL DEFAULT 0,robbed_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS paycheck(guild TEXT NOT NULL,user TEXT NOT NULL,job TEXT NOT NULL,last INTEGER NOT NULL,PRIMARY KEY(guild,user,job));
      CREATE TABLE IF NOT EXISTS power(guild TEXT NOT NULL,user TEXT NOT NULL,power TEXT NOT NULL,until INTEGER NOT NULL,PRIMARY KEY(guild,user,power));
      CREATE TABLE IF NOT EXISTS mission(guild TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,kind TEXT NOT NULL,progress INTEGER NOT NULL,PRIMARY KEY(guild,user,day,kind));
      CREATE TABLE IF NOT EXISTS item(id INTEGER PRIMARY KEY AUTOINCREMENT,guild TEXT NOT NULL,seller TEXT,name TEXT NOT NULL,description TEXT NOT NULL,
        price INTEGER NOT NULL,role TEXT,days INTEGER,stock INTEGER,active INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS item_guild ON item(guild,active);
      CREATE TABLE IF NOT EXISTS inventory(id INTEGER PRIMARY KEY AUTOINCREMENT,guild TEXT NOT NULL,user TEXT NOT NULL,seller TEXT,name TEXT NOT NULL,description TEXT NOT NULL,bought INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS inventory_user ON inventory(guild,user);
      CREATE TABLE IF NOT EXISTS role_grant(guild TEXT NOT NULL,user TEXT NOT NULL,role TEXT NOT NULL,until INTEGER NOT NULL,PRIMARY KEY(guild,user,role));
      CREATE TABLE IF NOT EXISTS stake(guild TEXT NOT NULL,user TEXT NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS gambler(guild TEXT NOT NULL,user TEXT NOT NULL,profit INTEGER NOT NULL,granted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS charge(guild TEXT NOT NULL,user TEXT NOT NULL,power TEXT NOT NULL,left INTEGER NOT NULL,PRIMARY KEY(guild,user,power));
      CREATE TABLE IF NOT EXISTS weekly(guild TEXT NOT NULL,user TEXT NOT NULL,action TEXT NOT NULL,week INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(guild,user,action,week));
      CREATE TABLE IF NOT EXISTS lottery(guild TEXT NOT NULL,level INTEGER NOT NULL,pot INTEGER NOT NULL,draw_at INTEGER NOT NULL,channel TEXT,last TEXT,PRIMARY KEY(guild,level));
      CREATE TABLE IF NOT EXISTS ticket(id INTEGER PRIMARY KEY AUTOINCREMENT,guild TEXT NOT NULL,user TEXT NOT NULL,numbers TEXT NOT NULL,level INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS ticket_guild ON ticket(guild,user);
    `);
    // Antes havia uma loteria só: ela vira a normal, com os bilhetes já comprados, e o prêmio sobe para o novo valor inicial se estava abaixo.
    if(!this.db.prepare('PRAGMA table_info(ticket)').all().some(c=>c.name==='level'))this.tx(()=>this.db.exec(`
      ALTER TABLE ticket ADD COLUMN level INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE lottery RENAME TO lottery_old;
      CREATE TABLE lottery(guild TEXT NOT NULL,level INTEGER NOT NULL,pot INTEGER NOT NULL,draw_at INTEGER NOT NULL,channel TEXT,last TEXT,PRIMARY KEY(guild,level));
      INSERT INTO lottery SELECT guild,0,MAX(pot,${RULES.lottery.levels[0].seed}),draw_at,channel,last FROM lottery_old;
      DROP TABLE lottery_old;`));
    // Quanto foi pago pelo item, para sugerir um preço nas trocas.
    if(!this.db.prepare('PRAGMA table_info(inventory)').all().some(c=>c.name==='price'))this.db.exec('ALTER TABLE inventory ADD COLUMN price INTEGER');
    const columns=this.db.prepare('PRAGMA table_info(wallet)').all().map(c=>c.name);
    if(!columns.includes('account')){
      this.db.exec('ALTER TABLE wallet ADD COLUMN account INTEGER NOT NULL DEFAULT 0');
      // A primeira Conta Black guardava 500.000, menos que a Platinum.
      if(columns.includes('black'))this.db.exec('UPDATE wallet SET account=2 WHERE black=1');
    }
    // withdrawn: o que saiu do banco e ainda está na carteira, desde withdrawn_at.
    if(!columns.includes('withdrawn'))this.db.exec('ALTER TABLE wallet ADD COLUMN withdrawn INTEGER NOT NULL DEFAULT 0;ALTER TABLE wallet ADD COLUMN withdrawn_at INTEGER NOT NULL DEFAULT 0');
    this.statements=new Map();
    this.special=new Privileged(this,dayOf);
  }
  sql(text){let s=this.statements.get(text);if(!s){s=this.db.prepare(text);this.statements.set(text,s);}return s;}
  tx(fn){
    this.db.exec('BEGIN IMMEDIATE');
    let result;
    try{result=fn();this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}
    return result;
  }
  close(){this.db.close();}

  // Configuração
  config(guildId){
    const cfg={...defaults(),...this.store.get(guildId).economy};
    // Empregos salvos antes do limite passam a valer o máximo.
    return {...cfg,jobs:cfg.jobs.map(job=>({...job,amount:Math.min(job.amount,RULES.salary.max[job.pay][job.every])}))};
  }
  enabled(guildId){return this.config(guildId).enabled===true;}
  power(guildId,id){
    const saved=this.config(guildId).powers[id]||{};
    return {id,...POWERS[id],price:saved.price??POWERS[id].price,on:saved.on!==false};
  }
  jobsOf(guildId,member){const roles=roleIds(member);return this.config(guildId).jobs.filter(job=>roles.has(job.roleId));}
  isMerchant(guildId,member){const id=this.config(guildId).merchantRoleId;return !!id&&roleIds(member).has(id);}

  // Carteira
  wallet(guild,user){
    const row=this.sql('SELECT * FROM wallet WHERE guild=? AND user=?').get(guild,user);
    return row?{...row}:{guild,user,cash:0,bank:0,vaults:0,fraction:0,interest_at:this.clock(),daily_day:0,streak:0,rob_at:0,robbed_at:0,account:0,withdrawn:0,withdrawn_at:0};
  }
  save(w){
    this.sql(`INSERT INTO wallet(guild,user,cash,bank,vaults,fraction,interest_at,daily_day,streak,rob_at,robbed_at,account,withdrawn,withdrawn_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(guild,user) DO UPDATE SET cash=excluded.cash,bank=excluded.bank,vaults=excluded.vaults,fraction=excluded.fraction,interest_at=excluded.interest_at,
      daily_day=excluded.daily_day,streak=excluded.streak,rob_at=excluded.rob_at,robbed_at=excluded.robbed_at,account=excluded.account,withdrawn=excluded.withdrawn,withdrawn_at=excluded.withdrawn_at`)
      .run(w.guild,w.user,w.cash,w.bank,w.vaults,w.fraction,w.interest_at,w.daily_day,w.streak,w.rob_at,w.robbed_at,w.account,Math.min(w.withdrawn,w.cash),w.withdrawn_at);
    this.special.balance(w);
  }
  // A conta da pessoa: a de todo mundo, ou a última que comprou.
  plan(w){return RULES.bank.accounts[w.account-1]||RULES.bank;}
  // Rendimento por dia, em %. Zerado no servidor, fica zerado em todas as contas.
  rate(w,plan=this.plan(w)){const base=this.config(w.guild).interest;return base?Math.max(base,Math.min(RULES.bank.maxRate,Math.round((base+(plan.extra||0))*100)/100)):0;}
  // A próxima conta à venda. Uma que o administrador desligou é pulada.
  nextAccount(w){return RULES.bank.accounts.find((a,n)=>n>=w.account&&this.power(w.guild,a.id).on)?.id||null;}
  // Quanto do preço de uma conta tem de vir de fora do banco. Os Cofres não contam: eles cobririam essa parte.
  outside(w,price){return Math.max(0,price-this.plan(w).limit);}
  // A carteira sem o que acabou de sair do banco. Sem isso, bastaria sacar para burlar a regra.
  gathered(w){return w.cash-(this.clock()-w.withdrawn_at<DAY?w.withdrawn:0);}
  canAfford(w,id){const {price}=this.power(w.guild,id);return RULES.bank.accounts.some(a=>a.id===id)?w.cash+w.bank>=price&&this.gathered(w)>=this.outside(w,price):w.cash>=price;}
  bankLimit(w){return this.plan(w).limit+w.vaults*RULES.bank.vault+this.best(w.guild,w.user,'cofre');}
  // O rendimento conta o tempo exato: depositar pouco antes da virada não rende o dia todo.
  accrue(w){
    const now=this.clock(),days=Math.min(RULES.bank.maxIdleDays,Math.max(0,now-w.interest_at)/DAY);
    w.interest_at=now;
    const room=this.bankLimit(w)-w.bank;
    if(room<=0){w.fraction=0;return;}
    w.fraction+=(Math.min(w.bank,this.plan(w).yieldUpTo)*this.rate(w)/100+this.best(w.guild,w.user,'renda'))*days;
    const whole=Math.min(room,Math.floor(w.fraction));
    w.bank+=whole;w.fraction-=whole;
  }
  // Abre a carteira com rendimento e salário em dia.
  open(guild,user,member){
    const w=this.wallet(guild,user);this.accrue(w);
    if(member){Object.defineProperty(w,'member',{value:member});this.salary(w,member);}
    return w;
  }
  account(guild,user,member){return this.tx(()=>{const w=this.open(guild,user,member);this.save(w);return {...w,limit:this.bankLimit(w),plan:this.plan(w)};});}
  // Quanto cada emprego rende por dia. Se a soma passar do limite, todos diminuem na mesma proporção.
  dailyWages(w,jobs){
    const S=RULES.salary,wages=jobs.map(job=>job.pay==='fixed'?job.amount*(job.every==='hour'?24:1):Math.min((w.cash+w.bank)*job.amount/100/DAYS[job.every],S.percentCapPerDay));
    const total=wages.reduce((sum,wage)=>sum+wage,0);
    return total>S.capPerDay?wages.map(wage=>wage*S.capPerDay/total):wages;
  }
  salary(w,member){
    const now=this.clock(),jobs=this.jobsOf(w.guild,member),held=new Set(jobs.map(j=>j.id)),extraUntil=this.powerUntil(w.guild,w.user,'overtime'),wages=this.dailyWages(w,jobs),extra=Math.min(1,RULES.salary.overtimePerDay/wages.reduce((n,x)=>n+x,0));let total=0;
    for(const row of this.sql('SELECT job FROM paycheck WHERE guild=? AND user=?').all(w.guild,w.user))
      if(!held.has(row.job))this.sql('DELETE FROM paycheck WHERE guild=? AND user=? AND job=?').run(w.guild,w.user,row.job);
    for(const [n,job] of jobs.entries()){
      const last=this.sql('SELECT last FROM paycheck WHERE guild=? AND user=? AND job=?').get(w.guild,w.user,job.id)?.last;
      let next=now,pay=0;
      if(last!==undefined){
        const period=job.pay==='fixed'&&job.every==='hour'?HOUR:DAY,max=RULES.salary.maxDays*DAY/period,passed=Math.floor((now-last)/period),units=Math.min(passed,max);
        next=passed>max?now:last+units*period;
        // A soma minúscula evita perder 1 mimo no arredondamento.
        pay=Math.floor(wages[n]*units*period/DAY+1e-6);
        if(!pay&&passed<=max)next=last; // Continua juntando até dar 1 mimo inteiro.
        if(next===last)continue;
        // Hora extra: dobra o que venceu dentro dela, até overtimePerDay a mais.
        if(pay&&extraUntil>last){
          const doubled=Math.min(units,Math.floor((extraUntil-last)/period));
          pay+=Math.floor(wages[n]*extra*doubled*period/DAY+1e-6);
        }
      }
      w.cash+=pay;total+=pay;
      this.sql('INSERT INTO paycheck VALUES(?,?,?,?) ON CONFLICT(guild,user,job) DO UPDATE SET last=excluded.last').run(w.guild,w.user,job.id,next);
    }
    if(extraUntil&&extraUntil<=now)this.dropPower(w.guild,w.user,'overtime');
    return total;
  }

  // Ganhar
  message(message){
    if(!message.guild||!message.author||message.author.bot||message.webhookId||message.system)return;
    const guild=message.guild.id,cfg=this.config(guild);
    if(!cfg.enabled||this.excluded(message.guild,message.channelId))return;
    const user=message.author.id,key=guild+':'+user,now=this.clock();
    const earns=now-(this.lastEarn.get(key)??-Infinity)>=RULES.messageCooldown,counts=now-(this.lastMission.get(key)??-Infinity)>=RULES.missionMessageGap;
    if(!earns&&!counts)return;
    this.special.places.set(key,message.channelId);
    this.tx(()=>{
      const w=this.open(guild,user,message.member);
      if(earns&&cfg.messageMax>0){const coins=this.random(1,cfg.messageMax+1);w.cash+=coins*Math.max(1,this.best(guild,user,'turbo'))+this.special.starBonus(guild,user,coins);}
      if(counts)this.advance(w,'messages');
      this.save(w);
    });
    if(earns)this.lastEarn.set(key,now);
    if(counts)this.lastMission.set(key,now);
  }
  excluded(guild,channelId){
    const list=this.store.get(guild.id).xpExcluded||[];
    return list.includes(channelId)||list.includes(guild.channels?.cache?.get(channelId)?.parentId);
  }
  // Uma vez por minuto: call só conta com pelo menos duas pessoas ouvindo.
  voiceMinute(guild){
    const cfg=this.config(guild.id);
    if(!cfg.enabled||guild.available===false)return;
    const rooms=new Map();
    for(const state of guild.voiceStates.cache.values()){
      if(!state.channelId||state.channelId===guild.afkChannelId||!state.member||state.member.user.bot||state.deaf||this.excluded(guild,state.channelId))continue;
      rooms.set(state.channelId,[...rooms.get(state.channelId)||[],state.member]);
    }
    // O bônus da Estrela pede três pessoas: com uma segunda conta não basta.
    const members=[...rooms.values()].filter(list=>list.length>1).flat(),crowd=new Set([...rooms.values()].filter(list=>list.length>2).flat());
    if(members.length)this.tx(()=>{for(const member of members){const w=this.open(guild.id,member.id,member);w.cash+=cfg.voice*Math.max(1,this.best(guild.id,member.id,'turbo'))+(crowd.has(member)?this.special.starBonus(guild.id,member.id,cfg.voice):0);this.advance(w,'voice');this.save(w);}});
  }
  levelUp(guild,user,before,after){
    if(!this.enabled(guild)||after<=before)return 0;
    let coins=0;for(let level=before+1;level<=after;level++)coins+=level*RULES.levelReward;
    this.tx(()=>{const w=this.open(guild,user);w.cash+=coins;this.save(w);});
    return coins;
  }
  daily(guild,user,member){
    return this.tx(()=>{
      const w=this.open(guild,user,member),now=this.clock(),today=dayOf(now);
      if(w.daily_day===today)fail('Você já pegou o prêmio de hoje. Volte {when}.',{when:'<t:'+nextDay(now)/1000+':R>'});
      w.daily_day=today;
      let roll=this.random(1000);
      const {min,max}=RULES.daily.find(tier=>(roll-=tier.chance)<0),usual=RULES.dailyTimes[w.account]*Math.max(1,this.best(guild,user,'daily'))+(this.hasPower(guild,user,'daily')?1:0),ticket=this.best(guild,user,'bilhete'),times=Math.max(usual,ticket),amount=Math.floor(this.random(min,max+1)*times);
      // O bilhete só é gasto quando vale mais do que a pessoa já tem.
      if(ticket>usual)this.takePower(guild,user,this.owned(guild,user,'bilhete').find(p=>p.value===ticket).id);
      w.cash+=amount;this.advance(w,'daily');this.save(w);
      return {amount,times};
    });
  }

  // Missões
  missionsFor(guild,day=dayOf(this.clock()),user=null){
    // As mesmas para o servidor inteiro, trocando todo dia.
    const seed=Number(BigInt(/^\d+$/.test(guild)?guild:0)%9973n)+day,extra=['daily','deposit','rep'][seed%3];
    // Cada Refresh traz outras três. A terceira é sempre algo que ainda dá para fazer no mesmo dia, e nunca repete a anterior.
    const fresh=user?this.refreshes(guild,user,day):0,again=extra==='deposit'?['deposit','bet']:['bet','deposit'],kinds=['messages','voice',fresh?again[fresh%2]:extra];
    // As extras da Agenda. Depois de um Refresh, só o que dá para fazer mais de uma vez por dia.
    const slots=user?Math.max(0,...this.owned(guild,user,'agenda').map(p=>p.slots)):0,more=(fresh?['deposit','bet','wager','games','buy']:['daily','deposit','rep','bet','wager','games','buy']).filter(kind=>!kinds.includes(kind));
    for(let n=0;n<slots;n++)kinds.push(more[(seed+fresh+n)%more.length]);
    return kinds.map((kind,i)=>{const {goals,rewards}=MISSIONS[kind],n=(seed+i+fresh)%goals.length;return {kind,goal:goals[n],reward:rewards[n]};});
  }
  // Quantas vezes a pessoa trocou as missões do dia.
  refreshes(guild,user,day=dayOf(this.clock())){return this.sql("SELECT progress FROM mission WHERE guild=? AND user=? AND day=? AND kind='refresh'").get(guild,user,day)?.progress||0;}
  refreshMissions(guild,user){
    const now=this.clock(),day=dayOf(now),max=POWERS.refresh.weekUses;
    this.tx(()=>{
      if(!this.hasPower(guild,user,'refresh'))fail('Você não tem Refresh de missão. Compre na loja.');
      if(this.weekly(guild,user,'use:refresh')>=max)fail('Você já usou {n} Refresh nesta semana. Use de novo {when}.',{n:max,when:stamp(nextWeek(now))});
      const times=this.refreshes(guild,user,day)+1;
      this.usePower(guild,user,'refresh');this.countWeekly(guild,user,'use:refresh');
      this.sql('DELETE FROM mission WHERE guild=? AND user=? AND day=?').run(guild,user,day);
      this.sql("INSERT INTO mission VALUES(?,?,?,'refresh',?)").run(guild,user,day,times);
    });
  }
  missions(guild,user){
    const day=dayOf(this.clock()),list=this.missionsFor(guild,day,user).map(m=>({...m,progress:Math.min(m.goal,this.sql('SELECT progress FROM mission WHERE guild=? AND user=? AND day=? AND kind=?').get(guild,user,day,m.kind)?.progress||0)}));
    return {list,all:list.every(m=>m.progress>=m.goal),reset:nextDay(this.clock()),bonus:Math.max(RULES.missions.bonus,this.refreshes(guild,user,day)?0:this.best(guild,user,'agenda'))};
  }
  // Roda dentro de uma transação; o prêmio cai na hora em que a missão completa.
  // Completa na hora as missões que mais pagam, com o melhor passe guardado.
  useMissionPass(guild,user,member){
    return this.tx(()=>{
      const pass=this.owned(guild,user,'passe').sort((a,b)=>b.value-a.value)[0];if(!pass)fail('Você não tem um passe de missão guardado.');
      const day=dayOf(this.clock()),w=this.open(guild,user,member),done=this.missions(guild,user).list.filter(m=>m.progress<m.goal).sort((a,b)=>b.reward-a.reward).slice(0,pass.value),before=w.cash;
      if(!done.length)fail('Você já completou as missões de hoje.');
      this.takePower(guild,user,pass.id);
      for(const m of done)this.progress(w,m.kind,m.goal-m.progress,day);
      this.save(w);return {n:done.length,coins:w.cash-before};
    });
  }
  advance(w,kind){this.special.step(w,kind);this.progress(w,kind);}
  // As jogadas contam para as missões de apostar, jogar e, sozinho, para o total apostado.
  played(w,amount){this.advance(w,'bet');this.progress(w,'games');if(amount)this.progress(w,'wager',amount);}
  progress(w,kind,by=1){
    const day=dayOf(this.clock()),mission=this.missionsFor(w.guild,day,w.user).find(m=>m.kind===kind);if(!mission)return;
    const row=this.sql('SELECT progress FROM mission WHERE guild=? AND user=? AND day=? AND kind=?').get(w.guild,w.user,day,kind)?.progress||0;
    if(row>=mission.goal)return;by=Math.min(by,mission.goal-row);
    this.sql('INSERT INTO mission VALUES(?,?,?,?,?) ON CONFLICT(guild,user,day,kind) DO UPDATE SET progress=progress+excluded.progress').run(w.guild,w.user,day,kind,by);
    if(row+by<mission.goal)return;
    const {all,bonus}=this.missions(w.guild,w.user);w.cash+=mission.reward+(all?bonus:0);
  }
  rep(guild,user){if(this.enabled(guild))this.tx(()=>{const w=this.open(guild,user);this.advance(w,'rep');this.save(w);});}

  // Banco e transferências
  deposit(guild,user,amount,member){
    return this.tx(()=>{
      const w=this.open(guild,user,member),room=this.bankLimit(w)-w.bank;
      if(amount==='all')amount=Math.min(w.cash,room);else amountOf(amount,RULES.maxPrice*10);
      if(room<=0)fail('Seu banco está cheio: ele guarda até {n}. Na loja, as contas e o Cofre maior aumentam esse limite.',{n:this.bankLimit(w)});
      if(amount<1||amount>w.cash)fail('Você só tem {n} na carteira.',{n:w.cash});
      if(amount>room)fail('Só cabem mais {n} no seu banco.',{n:room});
      this.special.moved(w,amount,false);w.cash-=amount;w.bank+=amount;w.withdrawn=Math.max(0,w.withdrawn-amount);this.advance(w,'deposit');this.save(w);return amount;
    });
  }
  withdraw(guild,user,amount,member){
    return this.tx(()=>{
      amountOf(amount,RULES.maxPrice*10);
      const w=this.open(guild,user,member);
      if(amount>w.bank)fail('Você só tem {n} no banco.',{n:w.bank});
      w.withdrawn=(this.clock()-w.withdrawn_at<DAY?Math.min(w.withdrawn,w.cash):0)+amount;w.withdrawn_at=this.clock();w.bank-=amount;w.cash+=amount;this.save(w);return amount;
    });
  }
  pay(guild,from,to,amount,member){
    return this.tx(()=>{
      amountOf(amount);
      if(from===to)fail('Escolha outro membro humano deste servidor.');
      const a=this.open(guild,from,member),b=this.open(guild,to);
      this.handOver(a,b,amount);this.save(a);this.save(b);return amount;
    });
  }
  // Mimos que passam de um membro para outro. Quem chama salva as duas carteiras.
  handOver(a,b,amount){
    if(amount>a.cash)fail('<@{user}> só tem {n} na carteira.',{user:a.user,n:a.cash});
    this.countTransfer(a.guild,a.user,b.user,amount);this.special.moved(a,amount,true);
    a.cash-=amount;b.cash+=amount;this.special.arrived(b,amount);
  }
  countTransfer(guild,from,to,amount){
    this.checkTransfer(guild,from,amount,to,amount);
    this.countWeekly(guild,from,'pay:sent',amount);this.countWeekly(guild,to,'pay:received',amount);
  }
  // Mesa entre pessoas: o que uma perde a outra ganha, então vale o limite de transferências.
  checkTable(guild,users,amount){
    const level=Math.min(...users.map(user=>this.wallet(guild,user).account));
    for(const user of users)this.checkTransfer(guild,user,amount,user,amount*(users.length-1),level);
  }
  // O limite de receber é o da menor conta entre as duas: várias contas grátis juntas não enchem o limite maior de uma Infinite.
  checkTransfer(guild,from,sent,to,received,level=this.wallet(guild,from).account){
    const T=RULES.weekTransfer,own=this.wallet(guild,to).account,max={sent:T.sent[this.wallet(guild,from).account],received:T.received[Math.min(own,level)]},when=stamp(nextWeek(this.clock())),send=Math.max(0,max.sent-this.weekly(guild,from,'pay:sent')),receive=Math.max(0,max.received-this.weekly(guild,to,'pay:received'));
    if(sent>send)fail('<@{user}> só pode mandar mais {n} mimos nesta semana. O limite de {max} volta {when}.',{user:from,n:send,max:max.sent,when});
    if(received>receive&&level<own)fail('<@{user}> só pode receber mais {n} mimos de contas menores nesta semana. O limite de {max} volta {when}.',{user:to,n:receive,max:max.received,when});
    if(received>receive)fail('<@{user}> só pode receber mais {n} mimos nesta semana. O limite de {max} volta {when}.',{user:to,n:receive,max:max.received,when});
  }
  debit(w,amount){if(amount>w.cash)fail('Você só tem {n} na carteira.',{n:w.cash});w.cash-=amount;w.withdrawn=Math.max(0,w.withdrawn-amount);}
  // A carteira primeiro, e o que faltar sai do banco.
  debitAccount(w,amount){
    if(amount>w.cash+w.bank)fail('Você só tem {n}, somando carteira e banco.',{n:w.cash+w.bank});
    const outside=this.outside(w,amount);if(this.gathered(w)<outside)fail('Pelo menos {n} precisam ser juntados fora do banco. O que você sacou nas últimas 24 horas não conta.',{n:outside});
    const cash=Math.min(w.cash,amount);w.cash-=cash;w.bank-=amount-cash;
  }

  // Riscos
  // O maior cargo de apostador que a pessoa tem, de 1 a 3; 0 é nenhum.
  betTier(guildId,member){const held=roleIds(member),ids=this.config(guildId).gamblerRoles;return RULES.bet.tiers.findLastIndex((_,n)=>!!ids[n]&&held.has(ids[n]))+1;}
  // O máximo do cargo de apostador, multiplicado pela conta da pessoa.
  betMax(guild,user,tier){const {tiers,max,accounts}=RULES.bet;return (tier?tiers[tier-1].max:max)*accounts[this.wallet(guild,user).account];}
  betAmount(guild,user,member,amount){
    const tier=this.betTier(guild,member),max=this.betMax(guild,user,tier),next=RULES.bet.tiers[tier];
    if(next&&Number.isSafeInteger(amount)&&amount>max)fail('Você pode apostar até {max}. O cargo {role} sobe para {next}.',{max,role:next.name,next:this.betMax(guild,user,tier+1)});
    return amountOf(amount,max);
  }
  // Lucro em apostas: ganhos menos perdas.
  betProfit(guild,user){return this.sql('SELECT profit FROM gambler WHERE guild=? AND user=?').get(guild,user)?.profit||0;}
  countBet(guild,user,net){
    this.sql('INSERT INTO gambler(guild,user,profit) VALUES(?,?,?) ON CONFLICT(guild,user) DO UPDATE SET profit=profit+excluded.profit').run(guild,user,net);
  }
  // Entrega cada cargo uma vez só: se um administrador tirar, ele não volta. O novo substitui os menores.
  // Devolve o cargo recém-entregue, ou null.
  async promote(guild,member){
    const {tiers}=RULES.bet,due=()=>{
      const row=this.sql('SELECT profit,granted FROM gambler WHERE guild=? AND user=?').get(guild.id,member.id),tier=row?tiers.findLastIndex(x=>row.profit>=x.goal)+1:0;
      return tier>(row?.granted||0)?tier:0;
    };
    if(!due())return null;
    // Um por vez em cada servidor, para não criar cargos repetidos.
    const run=(this.promoting.get(guild.id)||Promise.resolve()).then(async()=>{
      const tier=due();if(!tier)return null;
      try{
        const id=await this.gamblerRole(guild,tier-1);
        await member.roles.add(id,'Kiana: lucro em apostas');
        this.sql('UPDATE gambler SET granted=? WHERE guild=? AND user=?').run(tier,guild.id,member.id);
        for(const old of this.config(guild.id).gamblerRoles.slice(0,tier-1))if(old&&roleIds(member).has(old))
          await member.roles.remove(old,'Kiana: subiu de cargo de apostador').catch(error=>console.error('Falha ao tirar o cargo de apostador anterior:',error.message));
        return {id,...tiers[tier-1],max:this.betMax(guild.id,member.id,tier)};
      }catch(error){console.error('Falha ao entregar o cargo de apostador:',error.message);return null;}
    });
    this.promoting.set(guild.id,run);
    try{return await run;}finally{if(this.promoting.get(guild.id)===run)this.promoting.delete(guild.id);}
  }
  async gamblerRole(guild,index){
    await guild.roles.fetch();
    let role=guild.roles.cache.get(this.config(guild.id).gamblerRoles[index]);
    if(!role){
      if(guild.roles.cache.size>=250)throw Error('O servidor chegou ao limite de 250 cargos.');
      role=await guild.roles.create({name:RULES.bet.tiers[index].name,permissions:[],reason:'Kiana: lucro em apostas'});
      const config=this.config(guild.id),ids=RULES.bet.tiers.map((_,n)=>n===index?role.id:config.gamblerRoles[n]||null);
      this.store.set(guild.id,{...this.store.get(guild.id),economy:{...config,gamblerRoles:ids}});
    }
    if(!safeRole(role,guild))throw Error('o cargo tem permissões de administração ou está acima do cargo da Kiana.');
    return role.id;
  }
  // Aposta que se resolve na hora: play devolve quanto a pessoa recebe.
  wager(guild,user,amount,member,play){
    const key=guild+':'+user,now=this.clock(),until=(this.lastBet.get(key)??-Infinity)+RULES.bet.cooldown;
    if(now<until)fail('Espere uns segundos entre uma aposta e outra.');
    this.betAmount(guild,user,member,amount);
    const result=this.tx(()=>{
      const w=this.open(guild,user,member);this.debit(w,amount);
      const {pay:prize,...rest}=play(),{bonus,back}=this.useLuck(w,amount,prize),pay=prize+bonus;
      w.cash+=pay+back;this.played(w,amount);this.special.bet(w,amount,pay+back);this.save(w);this.countBet(guild,user,pay+back-amount);return {...rest,pay,amount,bonus,back,cash:w.cash};
    });
    this.lastBet.set(key,now);return result;
  }
  useLuck(w,amount,pay){
    const L=RULES.luck;
    if(pay===amount||!this.hasPower(w.guild,w.user,'luck'))return {bonus:0,back:0};
    this.dropPower(w.guild,w.user,'luck');
    const counted=Math.min(amount,L.maxBet);
    return pay>amount?{bonus:Math.floor((pay-amount)*counted/amount*L.bonus/100),back:0}:{bonus:0,back:Math.floor(counted*L.back/100)};
  }
  bet(guild,user,amount,side,member){
    return this.wager(guild,user,amount,member,()=>{const landed=this.random(2)?'heads':'tails',won=landed===side;return {landed,won,pay:won?amount*2:0};});
  }
  slots(guild,user,amount,member){
    const S=RULES.slots;
    return this.wager(guild,user,amount,member,()=>{
      const reels=[0,1,2].map(()=>S.symbols[this.random(S.symbols.length)]),kinds=new Set(reels).size;
      return {reels,pay:Math.floor(amount*(kinds===1?reels[0]===S.symbols[0]?S.jackpot:S.three:kinds===2?S.two:0))};
    });
  }
  // pick: um número de 0 a 36 ou uma das apostas de ROULETTE. O zero perde de todas elas.
  roulette(guild,user,amount,pick,member){
    const number=/^\d+$/.test(pick)?Number(pick):null;
    if(number===null?!Object.hasOwn(ROULETTE,pick):number>36)fail('Escolha uma aposta ou um número, só um dos dois.');
    return this.wager(guild,user,amount,member,()=>{
      const landed=this.random(37),won=number===null?landed>0&&ROULETTE[pick](landed):landed===number;
      return {landed,pay:won?amount*(number===null?RULES.roulette.even:RULES.roulette.number):0};
    });
  }
  // Mesas de cartas: a aposta sai da carteira ao entrar e fica guardada no banco de dados até o fim da partida.
  stake(guild,user,amount,member){
    this.betAmount(guild,user,member,amount);
    this.tx(()=>{
      if(this.sql('SELECT 1 FROM stake WHERE guild=? AND user=?').get(guild,user))fail('Você já está em uma mesa. Termine essa partida primeiro.');
      const w=this.open(guild,user,member);this.debit(w,amount);this.save(w);
      this.sql('INSERT INTO stake VALUES(?,?,?)').run(guild,user,amount);
    });
  }
  // pay: usuário e quanto recebe. Quem não recebe nada perdeu. kianaWon: em grupo, a Kiana está entre as melhores mãos.
  settle(guild,pay,kianaWon=false){
    // Em grupo, só o que saiu de uma pessoa e chegou em outra é transferência; a parte da Kiana fica de fora.
    const solo=pay.size===1,winners=[...pay.values()].filter(Boolean).length,losers=pay.size-winners,shares=winners+(kianaWon?1:0);
    return this.tx(()=>new Map([...pay].map(([user,amount])=>{
      const held=this.sql('SELECT amount FROM stake WHERE guild=? AND user=?').get(guild,user);
      if(!held)return [user,{pay:0,bonus:0,back:0}];
      const w=this.open(guild,user),{bonus,back}=this.useLuck(w,held.amount,amount),pay=amount+bonus;
      w.cash+=pay+back;this.played(w,solo?held.amount:0);
      // Mesa em grupo não conta para o Cassino, a missão rara nem o cargo de apostador: dá para combinar o resultado.
      if(solo){this.special.bet(w,held.amount,pay+back);this.countBet(guild,user,pay+back-held.amount);}
      else if(winners&&losers)this.countWeekly(guild,user,amount?'pay:received':'pay:sent',Math.floor(held.amount*(amount?losers:winners)/shares));
      this.save(w);this.sql('DELETE FROM stake WHERE guild=? AND user=?').run(guild,user);
      return [user,{pay,bonus,back}];
    })));
  }
  refund(guild,user){
    this.tx(()=>{
      const held=this.sql('SELECT amount FROM stake WHERE guild=? AND user=?').get(guild,user);if(!held)return;
      const w=this.open(guild,user);w.cash+=held.amount;this.save(w);this.sql('DELETE FROM stake WHERE guild=? AND user=?').run(guild,user);
    });
  }
  // Bombas e roubos contam juntos no máximo que uma pessoa perde por dia.
  lossDay(){return 'bomb:'+dayOf(this.clock());}
  bomb(guild,user){
    if(!this.enabled(guild))return {lost:0,insured:false};
    return this.tx(()=>{
      if(this.special.is(guild,user,'bombs'))return {lost:0,insured:false};
      const w=this.open(guild,user),B=RULES.bomb,today=this.lossDay(),full=Math.max(Math.min(B.max,Math.floor(w.cash*B.percent/100)),Math.min(B.richMax,Math.floor(w.cash*B.rich/100))),less=this.best(guild,user,'bomba'),lost=less===100?full:Math.min(Math.ceil(full*(100-less)/100),Math.max(0,B.richMax-this.weekly(guild,user,today)));
      const always=less===100,insured=lost>0&&(always||this.hasPower(guild,user,'insurance'));
      if(insured&&!always)this.usePower(guild,user,'insurance');
      const paid=always?0:Math.max(0,lost-(insured?B.insured:0));
      if(paid){w.cash-=paid;this.countWeekly(guild,user,today,paid);this.special.flow(guild,'bombs',user,paid);}
      this.save(w);return {lost:paid,insured};
    });
  }
  canRob(guild,member){return this.special.is(guild,member.id,'boss')||this.jobsOf(guild,member).some(job=>job.canRob);}
  rob(guild,member,victimId){
    const user=member.id,now=this.clock(),R=RULES.rob;
    if(!this.canRob(guild,member))fail('Só quem tem uma profissão que rouba pode usar este comando.');
    if(user===victimId)fail('Escolha outro membro humano deste servidor.');
    return this.tx(()=>{
      const thief=this.open(guild,user,member),victim=this.open(guild,victimId),at=ms=>'<t:'+Math.ceil(ms/1000)+':R>';
      if(now<thief.rob_at+R.cooldown)fail('Você ainda está se escondendo. Tente de novo {when}.',{when:at(thief.rob_at+R.cooldown)});
      const shield=this.hasPower(guild,victimId,'shield')?R.shielded:0,fortune=Math.floor(victim.cash*R.rich/100);
      if(shield&&fortune<=shield)fail('Essa pessoa está com um Escudo contra roubo.');
      if(this.best(guild,victimId,'blindagem'))fail('Essa pessoa está com uma Blindagem.');
      if(this.special.is(guild,victimId,'sheriff'))fail('Ninguém rouba o Delegado.');
      const own=this.special.of(guild,user),boss=own?.job==='boss'?own:null,today='rob:'+dayOf(now),room=boss?this.special.room(boss):R.perDay-this.weekly(guild,user,today);
      if(room<=0)fail('Você já roubou o máximo de hoje.');
      if(now<victim.robbed_at+R.protection)fail('Essa pessoa foi roubada há pouco tempo. Tente de novo {when}.',{when:at(victim.robbed_at+R.protection)});
      if(victim.cash<R.victimMin)fail('Essa pessoa quase não tem mimos fora do banco.');
      const safe=RULES.bomb.richMax-this.weekly(guild,victimId,this.lossDay());if(safe<=0)fail('Essa pessoa já perdeu o máximo de hoje.');
      thief.rob_at=now;
      const glove=this.hasPower(guild,user,'glove'),won=this.random(100)<(glove?R.gloveChance:boss?JOBS.boss.chance:R.chance),rich=Math.min(glove?R.gloveRich:R.richMax,fortune),less=this.best(guild,victimId,'roubo');let amount,got,trapped=false;
      if(glove)this.dropPower(guild,user,'glove');
      if(won){
        amount=Math.max(rich,Math.min(boss?JOBS.boss.take:glove?R.gloveCap:R.cap,Math.floor(victim.cash*this.random(R.min,R.max+1)/100)))-shield;
        got=amount=Math.min(room,safe,Math.ceil(Math.max(1,amount)*(100-less)/100));
        victim.cash-=amount;thief.cash+=amount;victim.robbed_at=now;this.countWeekly(guild,victimId,this.lossDay(),amount);
        if(boss)this.special.count(boss,amount);else this.countWeekly(guild,user,today,amount);
      }else{
        // A multa alcança o banco: esconder tudo lá antes de roubar não livra ninguém.
        const total=thief.cash+thief.bank;
        trapped=this.hasPower(guild,victimId,'trap');if(trapped)this.dropPower(guild,victimId,'trap');
        const times=trapped?R.trapFine:1,common=Math.max(R.fineMin,Math.min(R.fineMax,Math.floor(total*R.finePercent/100))),big=rich>R.cap?Math.floor(Math.max(0,rich-shield)*(100-less)/100*R.richFine/100):0;
        amount=Math.min(total,Math.max(common,big)*times);got=Math.min(amount,common*times);
        const cash=Math.min(amount,thief.cash);thief.cash-=cash;thief.bank-=amount-cash;victim.cash+=got;
      }
      this.save(thief);this.save(victim);return {won,amount,got,glove,trapped};
    });
  }

  // Poderes
  powerUntil(guild,user,power){return this.sql('SELECT until FROM power WHERE guild=? AND user=? AND power=?').get(guild,user,power)?.until||0;}
  // Os itens das lojas das contas que a pessoa tem de um tipo, e o valor do melhor, ou 0.
  owned(guild,user,family){return this.activePowers(guild,user).map(p=>({id:p.power,...POWERS[p.power]})).filter(p=>p.family===family);}
  best(guild,user,family){return Math.max(0,...this.owned(guild,user,family).map(p=>p.value));}
  xpTimes(guild,user){return this.enabled(guild)?Math.max(this.hasPower(guild,user,'xp')?2:1,1+this.best(guild,user,'xp')/100,this.best(guild,user,'elixir')):1;}
  bombProof(guild,user){return this.hasPower(guild,user,'bomb')||this.enabled(guild)&&this.best(guild,user,'blindagem')>0;}
  // A conta que abre a loja do item. Se o administrador desligou essa conta, vale a próxima à venda, ou a maior que houver.
  shopNeeds(guild,shop){const on=RULES.bank.accounts.map((a,n)=>this.power(guild,a.id).on?n+1:0).filter(Boolean);return on.find(n=>n>=shop)??on.at(-1)??0;}
  shopOpen(w,shop){return w.account>=Math.min(shop,this.shopNeeds(w.guild,shop));}
  hasPower(guild,user,power){return this.powerUntil(guild,user,power)>this.clock()&&this.enabled(guild);}
  dropPower(guild,user,power){this.sql('DELETE FROM power WHERE guild=? AND user=? AND power=?').run(guild,user,power);}
  // Usos que ainda restam de um item guardado.
  usesLeft(guild,user,power){return this.sql('SELECT left FROM charge WHERE guild=? AND user=? AND power=?').get(guild,user,power)?.left||1;}
  usePower(guild,user,power){
    const left=this.usesLeft(guild,user,power)-1;
    if(left)this.sql('UPDATE charge SET left=? WHERE guild=? AND user=? AND power=?').run(left,guild,user,power);
    else{this.sql('DELETE FROM charge WHERE guild=? AND user=? AND power=?').run(guild,user,power);this.dropPower(guild,user,power);}
  }
  activePowers(guild,user){return this.sql('SELECT power,until FROM power WHERE guild=? AND user=? AND until>?').all(guild,user,this.clock()).filter(p=>POWERS[p.power]);}
  weekly(guild,user,action){return this.sql('SELECT count FROM weekly WHERE guild=? AND user=? AND action=? AND week=?').get(guild,user,action,weekOf(this.clock()))?.count||0;}
  countWeekly(guild,user,action,by=1){this.sql('INSERT INTO weekly VALUES(?,?,?,?,?) ON CONFLICT(guild,user,action,week) DO UPDATE SET count=count+excluded.count').run(guild,user,action,weekOf(this.clock()),by);}
  // Quantos a pessoa tem guardados. Os usos do Seguro contam como um item só.
  held(guild,user,id){return this.powerUntil(guild,user,id)<=this.clock()?0:POWERS[id].uses?1:this.usesLeft(guild,user,id);}
  // Por que a pessoa não pode ter mais um agora, ou null.
  full(guild,user,id){
    const account=RULES.bank.accounts.findIndex(a=>a.id===id);
    if(account>=0){
      const w=this.wallet(guild,user);
      if(w.account>account)return {key:'Você já tem essa conta, ou uma maior.',vars:{}};
      return this.nextAccount(w)===id?null:{key:'As contas são compradas em ordem, uma de cada vez.',vars:{},locked:true};
    }
    if(POWERS[id].forever&&this.hasPower(guild,user,id))return {key:'Você já tem esse item, e ele é para sempre.',vars:{}};
    const {shop,family,value,forever,use}=POWERS[id];
    if(use&&POWERS[id].ms&&this.best(guild,user,family)>value)return {key:'Você já tem um item melhor que esse.',vars:{}};
    if(forever&&this.best(guild,user,family)>=value)return {key:'Você já tem um item melhor que esse.',vars:{}};
    if(shop&&!this.shopOpen(this.wallet(guild,user),shop))return {key:'Só quem tem a Conta {name} ou uma maior pode comprar.',vars:{name:SHOPS[this.shopNeeds(guild,shop)-1]},locked:true};
    if(POWERS[id].forever)return null;
    if(id==='daily'&&this.best(guild,user,'daily')>=2||id==='insurance'&&this.best(guild,user,'bomba')===100)return {key:'Você já tem a versão que vale para sempre.',vars:{}};
    if(id==='vault'&&this.wallet(guild,user).vaults>=RULES.bank.maxVaults)return {key:'Seu cofre já está no tamanho máximo.',vars:{}};
    const {ms,hold}=POWERS[id],now=this.clock();if(!hold)return null;
    if(ms===null)return this.held(guild,user,id)<hold?null:hold===1?{key:'Você já tem esse item guardado.',vars:{}}:{key:'Você já tem {n} guardados, que é o máximo.',vars:{n:hold}};
    const free=this.powerUntil(guild,user,id)-(hold-1)*ms;
    return free<=now?null:{key:'Você já juntou o máximo. Compre de novo {when}.',vars:{when:stamp(free)}};
  }
  blocked(guild,user,id){
    const {week}=POWERS[id];
    if(week&&this.weekly(guild,user,'buy:'+id)>=week)return {key:'Você já comprou {n} nesta semana. Compre de novo {when}.',vars:{n:week,when:stamp(nextWeek(this.clock()))}};
    return this.full(guild,user,id);
  }
  takePower(guild,user,id){this.sql('DELETE FROM charge WHERE guild=? AND user=? AND power=?').run(guild,user,id);this.dropPower(guild,user,id);}
  // uses: quantos usos ainda tem um item que veio de uma troca.
  givePower(guild,user,id,uses=POWERS[id].uses){
    const {ms,hold}=POWERS[id],left=uses||(ms===null&&hold>1?this.held(guild,user,id)+1:0);
    if(left)this.sql('INSERT OR REPLACE INTO charge VALUES(?,?,?,?)').run(guild,user,id,left);
    const until=ms?Math.max(this.clock(),this.powerUntil(guild,user,id))+ms:FOREVER;
    this.sql('INSERT INTO power VALUES(?,?,?,?) ON CONFLICT(guild,user,power) DO UPDATE SET until=excluded.until').run(guild,user,id,until);
    return until;
  }
  buyPower(guild,user,id,price,member){
    if(!Object.hasOwn(POWERS,id)||!this.power(guild,id).on)fail('Isso não está mais à venda.');
    const power=this.power(guild,id);
    if(price!==power.price)fail('O preço mudou. Abra a loja de novo.');
    return this.tx(()=>{
      const w=this.open(guild,user,member);
      const blocked=this.blocked(guild,user,id);if(blocked)fail(blocked.key,blocked.vars);
      if(id==='glove'&&!this.canRob(guild,member))fail('Só quem tem uma profissão que rouba pode usar a Luva de ladrão.');
      if(id==='overtime'&&!this.jobsOf(guild,member).length)fail('Você precisa de um emprego para fazer Hora extra.');
      const result={id,price},account=RULES.bank.accounts.findIndex(a=>a.id===id);
      if(account>=0)this.debitAccount(w,price);else this.debit(w,price);
      if(id==='vault'||account>=0){if(id==='vault')w.vaults++;else w.account=account+1;result.limit=this.bankLimit(w);}
      else if(POWERS[id].family==='caixa')Object.assign(result,this.openCrate(w,id));
      else if(id==='box')Object.assign(result,this.openBox(w));
      else result.until=this.givePower(guild,user,id);
      if(POWERS[id].week)this.countWeekly(guild,user,'buy:'+id);
      this.special.spend(w,price,id);this.progress(w,'buy');
      this.save(w);result.cash=w.cash;return result;
    });
  }
  openCrate(w,id){
    const B=RULES.crates,{price,value}=POWERS[id],own=B[id]||B.others,{luck,jackpot}=own,roll=this.random(100);
    if(roll<B.nothing)return {prize:'nothing'};
    // Quem já tem um Pé de coelho guardado recebe mimos no lugar.
    if(roll<B.nothing+luck&&!this.full(w.guild,w.user,'luck'))return {prize:'power',power:'luck',until:this.givePower(w.guild,w.user,'luck')};
    if(roll>=100-jackpot){w.cash+=value;return {prize:'coins',coins:value};}
    const coins=this.random(Math.round(price*own.min),Math.round(price*own.max)+1);w.cash+=coins;
    // O item não conta na semana, mas não passa do máximo que dá para guardar. Sem espaço, vêm só os mimos.
    const options=Object.keys(POWERS).filter(x=>POWERS[x].use&&POWERS[x].shop===POWERS[id].shop&&!this.full(w.guild,w.user,x));
    if(roll<B.nothing+luck||roll>=B.nothing+luck+B.item||!options.length)return {prize:'coins',coins};
    const item=options[this.random(options.length)];this.givePower(w.guild,w.user,item);return {prize:'coins',coins,item};
  }
  openBox(w){
    const B=RULES.box,rare=this.random(B.rare)===B.rare-1,roll=this.random(100);
    if(rare&&!this.hasPower(w.guild,w.user,'luck'))return {prize:'power',power:'luck',until:this.givePower(w.guild,w.user,'luck')};
    if(roll<B.nothing)return {prize:'nothing'};
    // O poder da caixa não conta na semana, mas não passa do máximo que dá para juntar. Sem espaço, vêm mimos.
    const options=BOX_POWERS.filter(id=>!this.full(w.guild,w.user,id));
    if(roll<B.nothing+B.power&&options.length){
      const power=options[this.random(options.length)];
      return {prize:'power',power,until:this.givePower(w.guild,w.user,power)};
    }
    const coins=roll>=B.nothing+B.power&&roll<B.nothing+B.power+B.jackpot?B.jackpotPrize:this.random(B.min,B.max+1);
    w.cash+=coins;return {prize:'coins',coins};
  }

  // Loteria
  lotteryRow(guild,level){
    const now=this.clock(),row=this.sql('SELECT * FROM lottery WHERE guild=? AND level=?').get(guild,level)||{guild,level,pot:RULES.lottery.levels[level].seed,draw_at:nextDraw(now),channel:null,last:null};
    // Semana sem bilhete não tem sorteio: só passa para a próxima.
    if(row.draw_at<=now&&!this.sql('SELECT 1 FROM ticket WHERE guild=? AND level=?').get(guild,level))row.draw_at=nextDraw(now);
    return row;
  }
  lottery(guild,user,level=0){
    const row=this.lotteryRow(guild,level);
    return {pot:row.pot,drawAt:row.draw_at,last:row.last?JSON.parse(row.last):null,tickets:this.sql('SELECT numbers FROM ticket WHERE guild=? AND user=? AND level=? ORDER BY id').all(guild,user,level).map(t=>JSON.parse(t.numbers))};
  }
  pickNumbers(){
    const {pick,from}=RULES.lottery,left=Array.from({length:from},(_,n)=>n+1);
    return Array.from({length:pick},()=>left.splice(this.random(left.length),1)[0]).sort((a,b)=>a-b);
  }
  // numbers null: a Kiana escolhe. O resultado sai no canal do último bilhete vendido.
  buyTicket(guild,user,numbers,channel,member,level=0){
    const L=RULES.lottery,{price}=L.levels[level],picked=numbers?[...new Set(numbers)].sort((a,b)=>a-b):this.pickNumbers();
    if(picked.length!==L.pick||picked.some(n=>!Number.isInteger(n)||n<1||n>L.from))fail('Escolha {n} números de 1 a {max}.',{n:L.pick,max:L.from});
    return this.tx(()=>{
      const w=this.open(guild,user,member),row=this.lotteryRow(guild,level);
      if(level&&!this.shopOpen(w,level))fail('Esta loteria abre com a Conta {name}.',{name:SHOPS[this.shopNeeds(guild,level)-1]});
      if(row.draw_at<=this.clock())fail('O sorteio está acontecendo agora. Tente de novo em um minuto.');
      if(this.sql('SELECT count(*) n FROM ticket WHERE guild=? AND user=? AND level=?').get(guild,user,level).n>=L.maxTickets)fail('Você já tem {max} bilhetes para este sorteio.',{max:L.maxTickets});
      this.debit(w,price);this.save(w);
      this.sql('INSERT INTO ticket(guild,user,numbers,level) VALUES(?,?,?,?)').run(guild,user,JSON.stringify(picked),level);
      this.sql('INSERT INTO lottery VALUES(?,?,?,?,?,?) ON CONFLICT(guild,level) DO UPDATE SET pot=excluded.pot,draw_at=excluded.draw_at,channel=excluded.channel').run(guild,level,row.pot+price,row.draw_at,channel,row.last);
      return picked;
    });
  }
  // Devolve o resultado, ou null se ainda não é hora ou ninguém comprou.
  drawLottery(guild,level=0){
    const L=RULES.lottery;
    return this.tx(()=>{
      const row=this.lotteryRow(guild,level),tickets=this.sql('SELECT id,user,numbers FROM ticket WHERE guild=? AND level=? ORDER BY id').all(guild,level);
      if(row.draw_at>this.clock()||!tickets.length)return null;
      const numbers=this.pickNumbers(),groups=new Map();
      for(const t of tickets){const hits=JSON.parse(t.numbers).filter(n=>numbers.includes(n)).length;groups.set(hits,[...groups.get(hits)||[],t.user]);}
      const winners=new Map();let paid=0;
      const share=(hits,amount)=>{
        const list=groups.get(hits);if(!list)return;
        const each=Math.floor(amount/list.length);if(!each)return;
        for(const user of list){const won=winners.get(user)||{user,prize:0,hits:0};won.prize+=each;won.hits=Math.max(won.hits,hits);winners.set(user,won);paid+=each;}
      };
      for(const [hits,percent] of Object.entries(L.shares))share(Number(hits),Math.floor(row.pot*percent/100));
      share(L.pick,row.pot-paid);
      for(const {user,prize} of winners.values()){const w=this.open(guild,user);w.cash+=prize;this.save(w);}
      const jackpot=groups.has(L.pick),result={numbers,pot:row.pot,jackpot,next:jackpot?L.levels[level].seed:row.pot-paid,winners:[...winners.values()].sort((a,b)=>b.prize-a.prize)};
      this.sql('DELETE FROM ticket WHERE guild=? AND level=?').run(guild,level);
      this.sql('UPDATE lottery SET pot=?,draw_at=?,last=? WHERE guild=? AND level=?').run(result.next,nextDraw(this.clock()),JSON.stringify(result),guild,level);
      return {...result,level,channel:row.channel,lastTicket:tickets.at(-1).id};
    });
  }

  // Loja de cargos e itens
  items(guild,kind){
    const filter=kind==='role'?' AND role IS NOT NULL':kind==='custom'?' AND role IS NULL':'';
    return this.sql('SELECT * FROM item WHERE guild=? AND active=1 AND (stock IS NULL OR stock>0)'+filter+' ORDER BY seller IS NOT NULL,price,id').all(guild);
  }
  allItems(guild){return this.sql('SELECT * FROM item WHERE guild=? AND active=1 ORDER BY seller IS NOT NULL,id').all(guild);}
  itemsOf(guild,seller){return this.sql('SELECT * FROM item WHERE guild=? AND active=1 AND seller=? ORDER BY id').all(guild,seller);}
  // seller null: item do próprio servidor, criado por um administrador no site.
  addItem(guild,seller,input){
    const id=guild.id,name=clean(input.name,60),description=clean(input.description,200),price=amountOf(input.price,seller?RULES.weekTransfer.sent.at(-1):RULES.maxPrice);
    const optional=(value,max,key)=>{if(value===null||value===undefined||value==='')return null;if(!Number.isSafeInteger(value)||value<1||value>max)fail(key,{max});return value;};
    const stock=optional(input.stock,100000,'O estoque deve ser de 1 a {max}.'),days=input.role?optional(input.days,365,'A duração deve ser de 1 a {max} dias.'):null;
    if(!name)fail('Informe o nome do item.');
    if(input.role)this.checkRole(guild,seller,guild.roles.cache.get(input.role));
    const count=seller?this.itemsOf(id,seller.id).length:this.allItems(id).filter(x=>!x.seller).length,max=seller?RULES.merchantItems:RULES.serverItems;
    if(count>=max)fail('Limite de {max} itens à venda.',{max});
    if(input.role&&this.allItems(id).some(x=>x.role===input.role))fail('Esse cargo já está à venda.');
    return Number(this.sql('INSERT INTO item(guild,seller,name,description,price,role,days,stock,created) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(id,seller?.id||null,name,description,price,input.role||null,days,stock,this.clock()).lastInsertRowid);
  }
  checkRole(guild,seller,role){
    if(!safeRole(role,guild))fail('Esse cargo não pode ser vendido: ele tem permissões de administração ou está acima do cargo da Kiana.');
    const cfg=this.config(guild.id);
    if(cfg.gamblerRoles.includes(role.id))fail('Cargos de apostador não podem ser vendidos.');
    if(Object.values(cfg.privileged).some(p=>p.roleId===role.id))fail('Cargos de emprego não podem ser vendidos.');
    if(!seller)return;
    if(!roleIds(seller).has(role.id))fail('Você só pode vender um cargo que você tem.');
    if(this.sql('SELECT 1 FROM role_grant WHERE guild=? AND user=? AND role=?').get(guild.id,seller.id,role.id))fail('Esse cargo é temporário, então não pode ser revendido.');
    if(role.id===cfg.merchantRoleId||cfg.jobs.some(j=>j.roleId===role.id))fail('Cargos de emprego não podem ser vendidos.');
    if(opensPrivateChannel(guild,role))fail('Esse cargo abre canais privados. Só um administrador pode vender, pelo site.');
  }
  removeItem(guild,id,seller){
    const done=seller?this.sql('UPDATE item SET active=0 WHERE guild=? AND id=? AND seller=? AND active=1').run(guild,id,seller):this.sql('UPDATE item SET active=0 WHERE guild=? AND id=? AND active=1').run(guild,id);
    return done.changes>0;
  }
  async buyItem(guild,member,id,price){
    const key=guild.id+':'+member.id;
    if(this.busy.has(key))fail('Sua última compra ainda está terminando.');
    this.busy.add(key);
    try{
      const find=()=>this.sql('SELECT * FROM item WHERE guild=? AND id=? AND active=1').get(guild.id,id)||fail('Isso não está mais à venda.');
      let item=find();
      if(item.seller===member.id)fail('Esse item é seu.');
      if(item.seller){
        // Quem saiu do servidor ou perdeu o cargo de mercador para de vender.
        const seller=await guild.members.fetch(item.seller).catch(error=>{if(error.code===10007||error.code===10013)return null;throw error;});
        if(!seller||!this.isMerchant(guild.id,seller)){this.removeItem(guild.id,id);fail('Isso não está mais à venda.');}
        if(item.role)this.checkRole(guild,seller,guild.roles.cache.get(item.role));
      }else if(item.role)this.checkRole(guild,null,guild.roles.cache.get(item.role));
      const grant=item.role&&this.sql('SELECT until FROM role_grant WHERE guild=? AND user=? AND role=?').get(guild.id,member.id,item.role);
      if(item.role&&roleIds(member).has(item.role)&&(!grant||!item.days))fail('Você já tem esse cargo.');
      this.tx(()=>{
        item=find();
        if(item.price!==price)fail('O preço mudou. Abra a loja de novo.');
        if(item.stock===0)fail('O estoque acabou.');
        const w=this.open(guild.id,member.id,member);this.debit(w,price);
        if(item.seller){w.cash+=price;this.countTransfer(guild.id,member.id,item.seller,price);this.special.moved(w,price,true);w.cash-=price;}
        this.save(w);
        if(item.stock!==null)this.sql('UPDATE item SET stock=stock-1 WHERE id=?').run(id);
      });
      if(item.role&&!roleIds(member).has(item.role)){
        try{await member.roles.add(item.role,'Kiana: compra na loja');}
        catch(error){
          this.tx(()=>{const w=this.open(guild.id,member.id);w.cash+=price;this.save(w);if(item.stock!==null)this.sql('UPDATE item SET stock=stock+1 WHERE id=?').run(id);
            if(item.seller){this.special.arrived(w,price);this.countWeekly(guild.id,member.id,'pay:sent',-price);this.countWeekly(guild.id,item.seller,'pay:received',-price);}});
          console.error('Falha ao entregar cargo da loja:',error.message);
          fail('Não consegui entregar o cargo. Seus mimos foram devolvidos.');
        }
      }
      return this.tx(()=>{
        let until=null;
        if(item.role&&item.days){
          until=Math.max(this.clock(),grant?.until||0)+item.days*DAY;
          this.sql('INSERT INTO role_grant VALUES(?,?,?,?) ON CONFLICT(guild,user,role) DO UPDATE SET until=excluded.until').run(guild.id,member.id,item.role,until);
        }else if(item.role)this.sql('DELETE FROM role_grant WHERE guild=? AND user=? AND role=?').run(guild.id,member.id,item.role);
        else this.sql('INSERT INTO inventory(guild,user,seller,name,description,bought,price) VALUES(?,?,?,?,?,?,?)').run(guild.id,member.id,item.seller,item.name,item.description,this.clock(),price);
        // O que um mercador vende só muda de mãos, então não conta para o Magnata.
        if(item.seller){const s=this.open(guild.id,item.seller);s.cash+=price;this.special.arrived(s,price);this.save(s);}
        else this.special.spend({guild:guild.id,user:member.id},price);
        const buyer=this.open(guild.id,member.id);this.progress(buyer,'buy');this.save(buyer);
        return {item,until,cash:this.wallet(guild.id,member.id).cash};
      });
    }finally{this.busy.delete(key);}
  }
  inventory(guild,user){return this.sql('SELECT * FROM inventory WHERE guild=? AND user=? ORDER BY id').all(guild,user);}
  useItem(guild,user,id){
    return this.tx(()=>{
      const item=this.sql('SELECT * FROM inventory WHERE guild=? AND user=? AND id=?').get(guild,user,id);
      if(!item)fail('Você não tem mais esse item.');
      this.sql('DELETE FROM inventory WHERE id=?').run(id);return item;
    });
  }

  // Empregos abertos: a própria pessoa escolhe, um por vez.
  async takeJob(guild,member,id){return this.oneJobChange(guild,member,fresh=>this.changeJob(guild,fresh,id));}
  // Uma troca por vez para cada pessoa, sempre com os cargos que ela tem agora.
  async oneJobChange(guild,member,run){
    const key='job:'+guild.id+':'+member.id;
    if(this.busy.has(key))fail('Sua última troca de emprego ainda está terminando.');
    this.busy.add(key);
    try{return await run(await guild.members.fetch({user:member.id,force:true}));}finally{this.busy.delete(key);}
  }
  async changeJob(guild,member,id){
    const cfg=this.config(guild.id),open=cfg.jobs.filter(j=>j.open),job=id===null?null:open.find(j=>j.id===id);
    if(id!==null&&!job)fail('Essa vaga não existe mais.');
    if(job&&!safeRole(guild.roles.cache.get(job.roleId),guild))fail('Não consigo entregar o cargo desse emprego. Avise um administrador.');
    this.account(guild.id,member.id,member);
    for(const old of open)if(old!==job&&roleIds(member).has(old.roleId)&&old.roleId!==job?.roleId)await member.roles.remove(old.roleId,'Kiana: mudou de emprego');
    if(job&&!roleIds(member).has(job.roleId))await member.roles.add(job.roleId,'Kiana: emprego '+job.name);
    // O salário começa a contar agora.
    if(job)this.sql('INSERT INTO paycheck VALUES(?,?,?,?) ON CONFLICT(guild,user,job) DO NOTHING').run(guild.id,member.id,job.id,this.clock());
    return job;
  }

  // Demissão: os empregos que a pessoa tem, contando o privilegiado.
  heldJobs(guild,member){
    const own=this.special.row(guild,member.id);
    return [...own?[{id:'p:'+own.job,name:JOBS[own.job].name,tier:JOBS[own.job].tier}]:[],...this.jobsOf(guild,member).map(j=>({id:'j:'+j.id,name:j.name}))];
  }
  async resign(guild,member,id){return this.oneJobChange(guild,member,fresh=>this.leaveJob(guild,fresh,id));}
  async leaveJob(guild,member,id){
    const job=this.heldJobs(guild.id,member).find(j=>j.id===id)||fail('Você não tem mais esse emprego.');
    // O salário comum que já venceu cai antes de sair.
    this.account(guild.id,member.id,member);
    const cfg=this.config(guild.id),role=job.tier?cfg.privileged[id.slice(2)]?.roleId:cfg.jobs.find(j=>'j:'+j.id===id).roleId;
    if(role&&roleIds(member).has(role)){
      try{await member.roles.remove(role,'Kiana: pediu demissão');}
      catch(error){if(error.code!==10011){console.error('Falha ao tirar o cargo de quem se demitiu:',error.message);fail('Não consegui tirar o cargo desse emprego, então você continua nele. Avise um administrador.');}}
    }
    if(job.tier)this.special.release(guild.id,member.id);
    else this.sql('DELETE FROM paycheck WHERE guild=? AND user=? AND job=?').run(guild.id,member.id,id.slice(2));
    return job;
  }

  // Tarefas de tempo
  // Quem salvou a página Economia guardou os preços da época. Cada reajuste corrige uma vez só; depois vale o que o administrador escolher.
  reprice(guildId){
    const saved=this.store.get(guildId),eco=saved.economy;if(!eco||eco.luckRepriced&&eco.pricesRevised&&eco.itemsRepriced&&eco.dailyRepriced&&eco.refreshRepriced&&eco.levelsRepriced&&eco.accountsRepriced&&eco.lifetimeRepriced&&eco.shopsRepriced&&eco.gainsRepriced)return;
    const powers=structuredClone(eco.powers||{});
    if(!eco.luckRepriced&&powers.luck)powers.luck.price=Math.max(powers.luck.price||0,POWERS.luck.price);
    if(!eco.dailyRepriced&&powers.daily)powers.daily.price=Math.max(powers.daily.price||0,POWERS.daily.price);
    for(const [id,price] of Object.entries({...!eco.pricesRevised&&OLD_PRICES,...!eco.itemsRepriced&&OLD_ITEM_PRICES,...!eco.levelsRepriced&&LEVEL_PRICES}))if(powers[id]?.price===price)powers[id].price=POWERS[id].price;
    for(const [id,price] of Object.entries({...!eco.accountsRepriced&&ACCOUNT_PRICES,...!eco.shopsRepriced&&SHOP_PRICES,...!eco.gainsRepriced&&GAIN_PRICES,...!eco.lifetimeRepriced&&LIFETIME_PRICES}))if(powers[id]?.price===price)powers[id].price=POWERS[id].price;
    if(!eco.refreshRepriced&&powers.refresh)powers.refresh.price=Math.max(powers.refresh.price||0,POWERS.refresh.price);
    this.store.set(guildId,{...saved,economy:{...eco,powers,luckRepriced:true,pricesRevised:true,itemsRepriced:true,dailyRepriced:true,refreshRepriced:true,levelsRepriced:true,accountsRepriced:true,lifetimeRepriced:true,shopsRepriced:true,gainsRepriced:true}});
  }
  start(client){
    for(const id of client.guilds.cache.keys())this.reprice(id);
    // Partidas que um reinício interrompeu: a aposta volta.
    for(const row of this.sql('SELECT guild,user FROM stake').all())this.refund(row.guild,row.user);
    this.timer=setInterval(()=>{
      for(const guild of client.guilds.cache.values())try{this.voiceMinute(guild);}catch(error){console.error('Falha nos mimos por call:',error.message);}
      void this.sweep(client);
    },MINUTE);
    this.timer.unref();void this.sweep(client);
  }
  stop(){clearInterval(this.timer);}
  async sweep(client){
    if(this.sweeping)return;
    this.sweeping=true;
    try{
      const now=this.clock();
      for(const map of [this.lastEarn,this.lastMission,this.lastBet])for(const [key,at] of map)if(now-at>=RULES.messageCooldown)map.delete(key);
      // A Hora extra só sai depois que o salário dela é pago, em salary().
      this.sql("DELETE FROM power WHERE until<=? AND power<>'overtime'").run(now);
      // As loterias do servidor saem juntas, numa mensagem só.
      const draws=new Map();
      for(const row of this.sql('SELECT guild,level FROM lottery WHERE draw_at<=? ORDER BY level').all(now)){
        const guild=client.guilds.cache.get(row.guild);if(!guild||guild.available===false||!this.enabled(row.guild))continue;
        try{const result=this.drawLottery(row.guild,row.level);if(result)draws.set(guild,[...draws.get(guild)||[],result]);}catch(error){console.error('Falha no sorteio da loteria:',error.message);}
      }
      for(const [guild,results] of draws)try{await this.onDraw?.(guild,results);}catch(error){console.error('Falha ao anunciar a loteria:',error.message);}
      await this.special.sweep(client);
      this.sql('DELETE FROM mission WHERE day<?').run(dayOf(now)-1);
      this.sql('DELETE FROM weekly WHERE week<?').run(weekOf(now));
      for(const row of this.sql('SELECT * FROM role_grant WHERE until<=?').all(now)){
        const guild=client.guilds.cache.get(row.guild);
        if(!guild||guild.available===false)continue;
        try{
          const member=await guild.members.fetch({user:row.user,force:true});
          if(member.roles.cache.has(row.role))await member.roles.remove(row.role,'Kiana: cargo temporário da loja acabou');
        }catch(error){
          // Membro ou cargo que não existe mais: nada a remover. O resto tenta de novo no próximo minuto.
          if(![10007,10011,10013].includes(error.code)){console.error('Falha ao remover cargo temporário:',error.message);continue;}
        }
        // Uma renovação feita durante a remoção não pode ser apagada.
        this.sql('DELETE FROM role_grant WHERE guild=? AND user=? AND role=? AND until=?').run(row.guild,row.user,row.role,row.until);
      }
    }catch(error){console.error('Falha na rotina da economia:',error.message);}
    finally{this.sweeping=false;}
  }

  // Página Economia do site
  describe(guild){
    const cfg=this.config(guild.id);
    return {
      payMax:RULES.salary.max,
      privileged:this.special.describe(guild),
      config:{enabled:cfg.enabled,messageMax:cfg.messageMax,voice:cfg.voice,interest:cfg.interest,jobs:cfg.jobs,privileged:Object.fromEntries(Object.keys(JOBS).map(id=>[id,cfg.privileged[id]?.on===true])),merchantName:guild.roles.cache.get(cfg.merchantRoleId)?.name||cfg.merchantName,
        powers:Object.fromEntries(Object.keys(POWERS).map(id=>{const {price,on}=this.power(guild.id,id);return [id,{price,on}];}))},
      items:this.allItems(guild.id).map(({id,seller,name,description,price,role,days,stock})=>({id,name,description,price,role,days,stock,merchant:!!seller,sellerName:seller?guild.members.cache.get(seller)?.displayName||null:null})),
      roles:guild.roles.cache.filter(r=>r.id!==guild.id).map(r=>({id:r.id,name:r.name,color:r.hexColor,safe:safeRole(r,guild)}))
    };
  }
  async configure(guild,b){
    const number=(value,min,max,what,whole=true)=>{if(typeof value!=='number'||!Number.isFinite(value)||whole&&!Number.isInteger(value)||value<min||value>max)throw Error(what+': use um número de '+min+' a '+max+'.');return value;};
    if(!b||typeof b.enabled!=='boolean'||!Array.isArray(b.jobs)||!b.powers||typeof b.powers!=='object')throw Error('Configuração inválida.');
    const merchantName=clean(b.merchantName,100);if(!merchantName)throw Error('Informe o nome do cargo de mercador.');
    const old=this.config(guild.id),next={...old,luckRepriced:true,pricesRevised:true,itemsRepriced:true,dailyRepriced:true,refreshRepriced:true,levelsRepriced:true,accountsRepriced:true,lifetimeRepriced:true,shopsRepriced:true,gainsRepriced:true,enabled:b.enabled,merchantName,messageMax:number(b.messageMax,0,100,'Mimos por mensagem'),voice:number(b.voice,0,100,'Mimos por minuto em call'),interest:number(b.interest,0,5,'Rendimento do banco',false)};
    if(b.jobs.length>25)throw Error('Máximo de 25 empregos.');
    next.jobs=b.jobs.map(job=>{
      const name=clean(job?.name,60),every=PAY[job?.pay];
      if(!name)throw Error('Informe o nome de cada emprego.');
      if(!every?.includes(job.every))throw Error(name+': escolha como o salário é pago.');
      if(!safeRole(guild.roles.cache.get(job.roleId),guild))throw Error(name+': escolha um cargo sem permissões de administração e abaixo do cargo da Kiana.');
      const max=RULES.salary.max[job.pay][job.every];
      if(job.amount>max)throw Error(name+': o máximo é '+max.toLocaleString('pt-BR')+PAY_NAMES[job.pay][job.every]+'.');
      const amount=job.pay==='fixed'?number(job.amount,1,max,name+', salário'):number(job.amount,0.01,max,name+', porcentagem',false);
      return {id:old.jobs.some(j=>j.id===job.id)?job.id:require('node:crypto').randomUUID().slice(0,8),name,roleId:job.roleId,pay:job.pay,every:job.every,amount,canRob:job.canRob===true,open:job.open===true};
    });
    if(new Set(next.jobs.map(j=>j.roleId)).size!==next.jobs.length||next.jobs.some(j=>j.roleId===old.merchantRoleId))throw Error('Use um cargo diferente para cada emprego.');
    if(next.jobs.some(j=>old.gamblerRoles.includes(j.roleId)))throw Error('Cargos de apostador não podem ser usados em um emprego.');
    if(next.jobs.some(j=>Object.values(old.privileged).some(p=>p.roleId===j.roleId)))throw Error('Cargos de empregos privilegiados não podem ser usados em outro emprego.');
    if(new Set(next.jobs.map(j=>j.id)).size!==next.jobs.length)throw Error('Emprego repetido.');
    next.powers=Object.fromEntries(Object.keys(POWERS).map(id=>[id,{on:b.powers[id]?.on===true,price:number(b.powers[id]?.price,1,RULES.maxPrice,'Preço dos poderes')}]));
    if(next.enabled)next.merchantRoleId=await this.merchantRole(guild,old.merchantRoleId,merchantName);
    // Pode ter sido criado enquanto o cargo de mercador era conferido.
    const current=this.config(guild.id);next.gamblerRoles=current.gamblerRoles;
    // Um site antigo não manda os privilegiados: fica como estava.
    next.privileged=Object.fromEntries(Object.keys(JOBS).map(id=>[id,{...current.privileged[id],on:b.privileged?b.privileged[id]===true:current.privileged[id]?.on===true}]));
    this.store.set(guild.id,{...this.store.get(guild.id),economy:next});
    if(next.enabled)for(const id of Object.keys(JOBS))if(next.privileged[id].on)await this.special.role(guild,id);
  }
  // Criado ao ligar o sistema. Quem renomear no servidor não perde nada: a Kiana guarda o ID.
  async merchantRole(guild,id,name){
    await guild.roles.fetch();
    const role=guild.roles.cache.get(id);
    if(role&&role.name===name)return role.id;
    if(!guild.members.me?.permissions.has(P.ManageRoles))throw Error('A Kiana precisa da permissão Gerenciar Cargos.');
    if(role){
      if(!role.editable)throw Error('O cargo de mercador está acima do cargo da Kiana. Mude o nome dele no servidor.');
      await role.setName(name,'Kiana: nome mudado no Duality');return role.id;
    }
    if(guild.roles.cache.size>=250)throw Error('O servidor chegou ao limite de 250 cargos.');
    return (await guild.roles.create({name,permissions:[],reason:'Kiana: cargo de mercador da economia'})).id;
  }
}
// Vender um cargo desses colocaria qualquer pessoa num canal que o servidor escondeu, ou daria poderes nele.
function opensPrivateChannel(guild,role){
  const common=P.ViewChannel|P.SendMessages|P.ReadMessageHistory|P.AddReactions|P.EmbedLinks|P.AttachFiles|P.UseExternalEmojis|P.UseExternalStickers|P.UseApplicationCommands|P.Connect|P.Speak|P.Stream|P.UseVAD;
  return guild.channels.cache.some(channel=>{
    const overwrites=channel.permissionOverwrites?.cache,allow=overwrites?.get(role.id)?.allow?.bitfield||0n;
    if(!allow)return false;
    const hidden=!channel.permissionsFor?.(guild.id)?.has(P.ViewChannel);
    return (allow&P.ViewChannel)!==0n&&hidden||(allow&~common)!==0n;
  });
}
module.exports={Economy,EconomyError,RULES,POWERS,SHOPS,PAY,dayOf};
