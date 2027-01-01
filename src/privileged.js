'use strict';
// Empregos privilegiados: os únicos que passam do limite de salário. Vêm desligados, só se ganham em uma missão rara, épica ou lendária
// e cada um tem duas vagas por servidor. Os valores são fixos: o site só liga e desliga.
const {safeRole}=require('./xp-roles');
const DAY=24*60*60*1000;
// economy.js carrega este arquivo, então o erro dele só existe na hora de usar.
const fail=(key,vars)=>{const {EconomyError}=require('./economy');throw new EconomyError(key,vars);};
const SEATS=2,HOURS=24,LATE_PRIZE=5000;
// draws: em quantas de cada DRAWS missões sorteadas ela aparece. cap: o máximo por dia dos empregos dela.
// price: o mínimo sugerido para vender a missão. Só a rara pode ser trocada.
const DRAWS=2000;
const TIERS={
  legendary:{name:'Missão lendária',draws:1,cap:75000},
  epic:{name:'Missão épica',draws:2,cap:55000},
  rare:{name:'Missão rara',draws:4,cap:35000,price:50000}
};
const LEGENDARY=TIERS.legendary.cap,EPIC=TIERS.epic.cap,RARE=TIERS.rare.cap;
// Contas novas não recebem a missão, para segundas contas não ocuparem as vagas.
const ACCOUNT_DAYS=30,MEMBER_DAYS=7,MAX_DAYS=7;
// hint: a missão só dá uma dica; o emprego é revelado quando ela termina.
// base: garantido por dia, para os empregos que dependem dos outros valerem também em servidor pequeno.
// share: parte do que cada pessoa perdeu ou gastou no dia. each: o máximo que uma única pessoa gera por dia.
const JOBS={
  bitcoin:{tier:'legendary',name:'Líder do Bitcoin',hint:'Os gráficos estão no topo hoje',about:'Recebe 35.000 por dia, mais 20% do que os outros mandam, trocam ou guardam no banco, até 75.000.',base:35000,share:.2,each:7500,cap:LEGENDARY},
  banker:{tier:'legendary',name:'Banqueiro',hint:'Quem tem paciência colhe sem plantar.',about:'Recebe 35.000 por dia, mais 5% do que você tem, até 75.000.',base:35000,percent:5,cap:LEGENDARY},
  tycoon:{tier:'rare',name:'Empresário',hint:'Do último andar, tudo parece pequeno.',about:'Recebe 20.000 por dia.',base:20000},
  boss:{tier:'epic',name:'Chefão',hint:'Nem toda porta precisa de chave.',about:'Recebe 25.000 por dia e rouba com 75% de chance, até 10.000 por vez e 30.000 por dia.',base:25000,chance:75,take:10000,cap:30000},
  casino:{tier:'epic',name:'Dono do Cassino',hint:'A sorte dos outros tem dono.',about:'Recebe 25.000 por dia, mais 20% do que os outros perdem em apostas, até 55.000.',base:25000,share:.2,each:2500,cap:EPIC},
  magnate:{tier:'rare',name:'Magnata da Loja',hint:'Tudo que passa de mão em mão deixa um rastro.',about:'Recebe 14.000 por dia, mais 30% do que os outros gastam na loja da Kiana, até 35.000.',base:14000,share:.3,each:2500,cap:RARE},
  sheriff:{tier:'rare',name:'Delegado',hint:'Há quem durma de porta aberta.',about:'Ninguém te rouba, e recebe 16.000 por dia.',base:16000},
  bombs:{tier:'rare',name:'Rei das Bombas',hint:'Cuidado aonde pisa',about:'Não perde mimos em bombas e recebe 14.000 por dia, mais o que os outros perdem nelas, até 1.500 por pessoa e 35.000 no total.',base:14000,share:1,split:true,each:1500,cap:RARE},
  star:{tier:'rare',name:'Estrela',hint:'Algumas vozes ecoam mais longe.',about:'Recebe 13.000 por dia e ganha 10 vezes mais por mensagens e call, até 22.000 a mais por dia.',base:13000,times:10,cap:22000}
};
// Sorteada à parte do emprego, para a tarefa não entregar qual ele é.
const TASKS=[{kind:'messages',goal:400},{kind:'voice',goal:240},{kind:'wager',goal:20000}];
// Devolvem mimos: contar essas compras daria lucro a quem combina com o Magnata.
const refunds=id=>{const p=require('./economy').POWERS[id];return ['box','luck','daily'].includes(id)||p?.family==='caixa'||!!p?.use;};

class Privileged{
  constructor(economy,dayOf){
    Object.assign(this,{economy,dayOf,news:[],places:new Map(),failed:new Set()});
    economy.db.exec(`
      CREATE TABLE IF NOT EXISTS privileged(guild TEXT NOT NULL,user TEXT NOT NULL,job TEXT NOT NULL,granted INTEGER NOT NULL DEFAULT 0,
        day INTEGER NOT NULL,low INTEGER NOT NULL,last INTEGER NOT NULL DEFAULT 0,count_day INTEGER NOT NULL DEFAULT 0,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS rare(guild TEXT NOT NULL,user TEXT NOT NULL,job TEXT NOT NULL,kind TEXT NOT NULL,goal INTEGER NOT NULL,progress INTEGER NOT NULL,until INTEGER NOT NULL,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS flow(guild TEXT NOT NULL,job TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(guild,job,day,user));
      CREATE TABLE IF NOT EXISTS counted(guild TEXT NOT NULL,user TEXT NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(guild,user));
    `);
    // sold: a missão veio de uma troca. Não pode ser vendida de novo, e a vaga dela fica guardada.
    if(!economy.db.prepare('PRAGMA table_info(rare)').all().some(c=>c.name==='sold'))economy.db.exec('ALTER TABLE rare ADD COLUMN sold INTEGER NOT NULL DEFAULT 0');
  }
  sql(text){return this.economy.sql(text);}
  today(){return this.dayOf(this.economy.clock());}
  saved(guild){return this.economy.config(guild).privileged||{};}
  isOn(guild,job){return this.economy.enabled(guild)&&this.saved(guild)[job]?.on===true;}
  active(guild){return Object.keys(JOBS).filter(job=>this.isOn(guild,job));}
  holders(guild,job){return this.sql('SELECT * FROM privileged WHERE guild=? AND job=? ORDER BY rowid').all(guild,job);}
  // Vagas ocupadas, mais as guardadas para quem comprou a missão: ninguém paga por uma vaga que some antes de terminar.
  taken(guild,job,except=''){return this.holders(guild,job).length+this.sql('SELECT count(*) n FROM rare WHERE guild=? AND job=? AND sold=1 AND until>? AND user<>?').get(guild,job,this.economy.clock(),except).n;}
  row(guild,user){return this.sql('SELECT * FROM privileged WHERE guild=? AND user=?').get(guild,user);}
  // O emprego que está valendo para a pessoa, ou null.
  of(guild,user){const row=this.row(guild,user);return row&&this.isOn(guild,row.job)?row:null;}
  is(guild,user,job){return this.of(guild,user)?.job===job;}

  // Missão rara
  // Sem o sistema de que o emprego depende, a missão dele não aparece.
  available(guild){
    const e=this.economy,cfg=e.config(guild),server=e.store.get(guild);
    const works={
      bombs:()=>server.enabled===true&&server.bombs?.length>0,
      star:()=>cfg.messageMax>0||cfg.voice>0,
      magnate:()=>Object.keys(require('./economy').POWERS).some(id=>!refunds(id)&&e.power(guild,id).on)||e.allItems(guild).some(item=>!item.seller)
    };
    return this.active(guild).filter(job=>(!works[job]||works[job]())&&this.taken(guild,job)<SEATS);
  }
  rare(guild,user){
    const row=this.sql('SELECT * FROM rare WHERE guild=? AND user=? AND until>?').get(guild,user,this.economy.clock());
    return row&&this.isOn(guild,row.job)?row:null;
  }
  veteran(member){const now=this.economy.clock();return now-member.joinedTimestamp>=MEMBER_DAYS*DAY&&now-member.user.createdTimestamp>=ACCOUNT_DAYS*DAY;}
  // Uma vez por dia, e de novo depois do Refresh: um sorteio para cada uma das três missões. As extras da Agenda não sorteiam, para a missão continuar rara.
  roll(w){
    const {guild,user,member}=w,e=this.economy,now=e.clock();
    if(!member||!this.active(guild).length)return;
    if(!this.veteran(member))return;
    if(!this.sql("INSERT OR IGNORE INTO mission VALUES(?,?,?,'rare',1)").run(guild,user,this.today()).changes)return;
    if(this.row(guild,user)||this.rare(guild,user))return;
    const all=this.available(guild);if(!all.length)return;
    // O Radar e o Satélite aumentam a chance de todas.
    const times=Math.max(1,e.best(guild,user,'radar'));let jobs=[];
    for(let n=0;n<3&&!jobs.length;n++){
      let left=DRAWS-1-e.random(DRAWS);const tier=Object.keys(TIERS).find(id=>(left-=TIERS[id].draws*times)<0);
      jobs=all.filter(job=>JOBS[job].tier===tier);
    }
    if(!jobs.length)return;
    const job=jobs[e.random(jobs.length)],{kind,goal}=TASKS[e.random(TASKS.length)];
    this.sql('INSERT OR REPLACE INTO rare(guild,user,job,kind,goal,progress,until,sold) VALUES(?,?,?,?,?,0,?,0)').run(guild,user,job,kind,goal,now+HOURS*60*60*1000);
    this.news.push({type:'found',guild,user,job});
  }
  // Quem compra a missão numa troca começa do zero, com 24 horas. Roda dentro da transação da troca.
  receive(guild,member,{job,task,goal}){
    const user=member.id;
    if(!this.veteran(member))fail('<@{user}> não pode receber missões: a conta ou a entrada no servidor é recente demais.',{user});
    if(this.row(guild,user))fail('<@{user}> já tem um emprego privilegiado, então não pode receber a missão.',{user});
    if(this.rare(guild,user))fail('<@{user}> já tem uma missão dessas em andamento.',{user});
    if(!this.available(guild).includes(job))fail('Essa missão não pode ser trocada agora: as vagas do emprego dela acabaram ou ele está desligado.');
    this.sql('INSERT OR REPLACE INTO rare(guild,user,job,kind,goal,progress,until,sold) VALUES(?,?,?,?,?,0,?,1)').run(guild,user,job,task,goal,this.economy.clock()+HOURS*60*60*1000);
  }
  // Roda dentro da transação de quem chamou, antes de salvar a carteira.
  step(w,kind,by=1){
    this.roll(w);
    const {guild,user}=w,rare=this.rare(guild,user);
    if(!rare||rare.kind!==kind)return;
    const progress=rare.progress+by;
    if(progress<rare.goal){this.sql('UPDATE rare SET progress=? WHERE guild=? AND user=?').run(progress,guild,user);return;}
    this.sql('DELETE FROM rare WHERE guild=? AND user=?').run(guild,user);
    // Quem termina depois que as vagas acabaram recebe um prêmio em mimos.
    if(this.taken(guild,rare.job,user)>=SEATS){w.cash+=LATE_PRIZE;this.news.push({type:'late',guild,user,job:rare.job});return;}
    this.sql('INSERT INTO privileged(guild,user,job,day,low) VALUES(?,?,?,?,?)').run(guild,user,rare.job,this.today()+1,w.cash+w.bank);
  }

  // Ganhos
  // O Banqueiro rende sobre o menor saldo do dia: juntar o dinheiro de outros só na hora de receber não adianta.
  balance(w){this.sql("UPDATE privileged SET low=MIN(low,?) WHERE guild=? AND user=? AND job='banker'").run(w.cash+w.bank,w.guild,w.user);}
  flow(guild,job,user,amount){
    if(amount&&this.isOn(guild,job))this.sql('INSERT INTO flow VALUES(?,?,?,?,?) ON CONFLICT(guild,job,day,user) DO UPDATE SET amount=amount+excluded.amount').run(guild,job,user,this.today(),amount);
  }
  spend(w,amount,power=null){
    if(power&&refunds(power))return;
    this.sql('UPDATE counted SET amount=MAX(0,amount-?) WHERE guild=? AND user=?').run(amount,w.guild,w.user);
    this.flow(w.guild,'magnate',w.user,amount);
  }
  // Líder do Bitcoin: cada mimo só rende na primeira vez que é movimentado. counted guarda quanto do que a pessoa tem já rendeu,
  // e acompanha o dinheiro quando ele muda de mãos. Sacar e guardar de novo, ou mandar e receber de volta, não gera nada.
  // Perder em apostas não diminui counted, para ganhar de volta também não render. Chame antes de mexer na carteira.
  moved(w,amount,leaving){
    if(!this.isOn(w.guild,'bitcoin'))return;
    const old=this.sql('SELECT amount FROM counted WHERE guild=? AND user=?').get(w.guild,w.user)?.amount||0,fresh=Math.min(amount,Math.max(0,w.cash+w.bank-old));
    this.sql('INSERT OR REPLACE INTO counted VALUES(?,?,?)').run(w.guild,w.user,leaving?old-(amount-fresh):old+fresh);
    this.flow(w.guild,'bitcoin',w.user,fresh);
  }
  arrived(w,amount){
    if(this.isOn(w.guild,'bitcoin'))this.sql('INSERT INTO counted VALUES(?,?,?) ON CONFLICT(guild,user) DO UPDATE SET amount=amount+excluded.amount').run(w.guild,w.user,amount);
  }
  bet(w,amount,received){this.flow(w.guild,'casino',w.user,amount-received);this.step(w,'wager',amount);}
  // Quanto ainda cabe hoje no limite de quem conta na hora: Chefão e Estrela.
  room(row){return JOBS[row.job].cap-(row.count_day===this.today()?row.count:0);}
  count(row,amount){this.sql('UPDATE privileged SET count=?,count_day=? WHERE guild=? AND user=?').run((row.count_day===this.today()?row.count:0)+amount,this.today(),row.guild,row.user);}
  starBonus(guild,user,earned){
    const row=this.of(guild,user);if(row?.job!=='star')return 0;
    const extra=Math.min(this.room(row),earned*(JOBS.star.times-1));
    if(extra>0)this.count(row,extra);
    return Math.max(0,extra);
  }
  // Tudo que é diário cai na virada do dia, para todos no mesmo instante.
  payday(guild){
    const e=this.economy,today=this.today();
    if(!this.sql('SELECT 1 FROM privileged WHERE guild=? AND day<?').get(guild,today))return;
    e.tx(()=>{
      for(const row of this.sql('SELECT * FROM privileged WHERE guild=? AND day<?').all(guild,today)){
        const w=e.open(guild,row.user),total=w.cash+w.bank,def=JOBS[row.job];let paid=0;
        if(this.isOn(guild,row.job)){
          for(let day=Math.max(row.day,today-MAX_DAYS);day<today;day++)paid+=this.earned(row,def,day);
          w.cash+=paid;
        }
        this.sql('UPDATE privileged SET day=?,low=?,last=? WHERE guild=? AND user=?').run(today,total+paid,paid,guild,row.user);
        e.save(w);
      }
    });
  }
  earned(row,def,day){
    if(def.percent)return Math.min(def.cap,def.base+Math.floor(row.low*def.percent/100));
    if(!def.share)return def.base;
    const seats=def.split?this.holders(row.guild,row.job).length:1;
    // Só conta o prejuízo do dia: quem perde e ganha de volta não gera nada.
    const sum=this.sql('SELECT amount FROM flow WHERE guild=? AND job=? AND day=? AND user<>? AND amount>0').all(row.guild,row.job,day,row.user)
      .reduce((n,x)=>n+Math.min(def.each,x.amount*def.share/seats),0);
    return Math.min(def.cap,def.base+Math.floor(sum));
  }

  // Cargos no servidor
  async role(guild,job){
    let role=guild.roles.cache.get(this.saved(guild.id)[job]?.roleId);
    if(!role){
      if(guild.roles.cache.size>=250)throw Error('O servidor chegou ao limite de 250 cargos.');
      role=await guild.roles.create({name:JOBS[job].name,permissions:[],reason:'Kiana: emprego privilegiado'});
      const {store}=this.economy,saved=store.get(guild.id),eco=saved.economy;
      store.set(guild.id,{...saved,economy:{...eco,privileged:{...eco.privileged,[job]:{...eco.privileged?.[job],roleId:role.id}}}});
      this.sql('UPDATE privileged SET granted=0 WHERE guild=? AND job=?').run(guild.id,job);
    }
    if(!safeRole(role,guild))throw Error('o cargo '+role.name+' tem permissões de administração ou está acima do cargo da Kiana.');
    return role;
  }
  // Entrega os cargos novos e libera a vaga de quem saiu do servidor ou perdeu o cargo.
  async sync(guild){
    for(const row of this.sql('SELECT * FROM privileged WHERE guild=?').all(guild.id)){
      if(!this.isOn(guild.id,row.job))continue;
      const key=guild.id+':'+row.user;
      try{
        const role=await this.role(guild,row.job);
        let member=await guild.members.fetch({user:row.user});
        // Pode ter se demitido enquanto o cargo e o membro eram buscados.
        const current=this.row(guild.id,row.user);if(current?.job!==row.job)continue;
        const {granted}=current;
        if(!granted){
          await member.roles.add(role.id,'Kiana: missão rara');
          this.sql('UPDATE privileged SET granted=1 WHERE guild=? AND user=?').run(guild.id,row.user);
          this.failed.delete(key);await this.economy.onPrivileged?.(guild,{type:'won',user:row.user,job:row.job,roleId:role.id,channel:this.place(guild,row.user)});
          continue;
        }
        if(member.roles.cache.has(role.id))continue;
        member=await guild.members.fetch({user:row.user,force:true});
        if(!member.roles.cache.has(role.id))this.release(guild.id,row.user);
      }catch(error){
        if(error.code===10007||error.code===10013){this.release(guild.id,row.user);continue;}
        if(!this.failed.has(key))console.error('Falha no cargo privilegiado:',error.message);
        this.failed.add(key);
      }
    }
  }
  release(guild,user){this.sql('DELETE FROM privileged WHERE guild=? AND user=?').run(guild,user);}
  place(guild,user){return this.places.get(guild.id+':'+user)||guild.voiceStates?.cache.get(user)?.channelId||null;}
  async sweep(client){
    const today=this.today();
    for(const guild of client.guilds.cache.values()){
      if(guild.available===false)continue;
      try{this.payday(guild.id);await this.sync(guild);}catch(error){console.error('Falha nos empregos privilegiados:',error.message);}
    }
    this.sql('DELETE FROM flow WHERE day<?').run(today-MAX_DAYS);
    this.sql('DELETE FROM rare WHERE until<=?').run(this.economy.clock());
    for(const item of this.news.splice(0)){
      const guild=client.guilds.cache.get(item.guild);if(!guild)continue;
      try{await this.economy.onPrivileged?.(guild,{...item,channel:this.place(guild,item.user)});}catch(error){console.error('Falha ao avisar da missão rara:',error.message);}
    }
    if(this.places.size>5000)this.places.clear();
  }

  // Site
  describe(guild){return Object.entries(JOBS).map(([id,{name,about,tier}])=>({id,name,about,tier,on:this.saved(guild.id)[id]?.on===true,seats:SEATS,holders:this.holders(guild.id,id).map(row=>guild.members.cache.get(row.user)?.displayName||'Membro')}));}
}
module.exports={Privileged,JOBS,TASKS,TIERS,DRAWS,SEATS,LATE_PRIZE};
