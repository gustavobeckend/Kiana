'use strict';
// Empregos privilegiados: os únicos que passam do limite de salário. Vêm desligados, só se ganham em uma missão rara
// e cada um tem duas vagas por servidor. Os valores são fixos: o site só liga e desliga.
const {safeRole}=require('./xp-roles');
const DAY=24*60*60*1000;
const SEATS=2,CHANCE=500,HOURS=24,LATE_PRIZE=5000,CEILING=35000;
// Contas novas não recebem a missão, para segundas contas não ocuparem as vagas.
const ACCOUNT_DAYS=30,MEMBER_DAYS=7,MAX_DAYS=7;
// hint: a missão só dá uma dica; o emprego é revelado quando ela termina.
// share: parte do que cada pessoa perdeu ou gastou no dia. each: o máximo que uma única pessoa gera por dia.
const JOBS={
  banker:{name:'Banqueiro',hint:'Quem tem paciência colhe sem plantar.',about:'Rende 5% por dia do que você tem, até 35.000.',percent:5,cap:CEILING},
  tycoon:{name:'Empresário',hint:'Do último andar, tudo parece pequeno.',about:'Recebe 20.000 por dia.',fixed:20000},
  boss:{name:'Chefão',hint:'Nem toda porta precisa de chave.',about:'Rouba com 75% de chance, até 10.000 por vez e 35.000 por dia.',chance:75,take:10000,cap:CEILING},
  casino:{name:'Dono do Cassino',hint:'A sorte dos outros tem dono.',about:'Recebe 10% do que os outros perdem em apostas, até 35.000 por dia.',share:.1,each:3500,cap:CEILING},
  magnate:{name:'Magnata da Loja',hint:'Tudo que passa de mão em mão deixa um rastro.',about:'Recebe 20% do que os outros gastam na loja da Kiana, até 25.000 por dia.',share:.2,each:2500,cap:25000},
  sheriff:{name:'Delegado',hint:'Há quem durma de porta aberta.',about:'Ninguém te rouba, e recebe 12.000 por dia.',fixed:12000},
  bombs:{name:'Rei das Bombas',hint:'Cuidado aonde pisa',about:'Não perde mimos em bombas e recebe o que os outros perdem nelas, até 15.000 por dia.',share:1,split:true,each:1500,cap:15000},
  star:{name:'Estrela',hint:'Algumas vozes ecoam mais longe.',about:'Ganha 10 vezes mais por mensagens e call, até 20.000 a mais por dia.',times:10,cap:20000}
};
// Sorteada à parte do emprego, para a tarefa não entregar qual ele é.
const TASKS=[{kind:'messages',goal:400},{kind:'voice',goal:240},{kind:'wager',goal:20000}];
// Devolvem mimos: contar essas compras daria lucro a quem combina com o Magnata.
const REFUNDING=['box','luck','daily'];

class Privileged{
  constructor(economy,dayOf){
    Object.assign(this,{economy,dayOf,news:[],places:new Map(),failed:new Set()});
    economy.db.exec(`
      CREATE TABLE IF NOT EXISTS privileged(guild TEXT NOT NULL,user TEXT NOT NULL,job TEXT NOT NULL,granted INTEGER NOT NULL DEFAULT 0,
        day INTEGER NOT NULL,low INTEGER NOT NULL,last INTEGER NOT NULL DEFAULT 0,count_day INTEGER NOT NULL DEFAULT 0,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS rare(guild TEXT NOT NULL,user TEXT NOT NULL,job TEXT NOT NULL,kind TEXT NOT NULL,goal INTEGER NOT NULL,progress INTEGER NOT NULL,until INTEGER NOT NULL,PRIMARY KEY(guild,user));
      CREATE TABLE IF NOT EXISTS flow(guild TEXT NOT NULL,job TEXT NOT NULL,user TEXT NOT NULL,day INTEGER NOT NULL,amount INTEGER NOT NULL,PRIMARY KEY(guild,job,day,user));
    `);
  }
  sql(text){return this.economy.sql(text);}
  today(){return this.dayOf(this.economy.clock());}
  saved(guild){return this.economy.config(guild).privileged||{};}
  isOn(guild,job){return this.economy.enabled(guild)&&this.saved(guild)[job]?.on===true;}
  active(guild){return Object.keys(JOBS).filter(job=>this.isOn(guild,job));}
  holders(guild,job){return this.sql('SELECT * FROM privileged WHERE guild=? AND job=? ORDER BY rowid').all(guild,job);}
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
      magnate:()=>['bomb','xp','shield','glove','trap','overtime','insurance','refresh','vault'].some(id=>e.power(guild,id).on)||e.allItems(guild).some(item=>!item.seller)
    };
    return this.active(guild).filter(job=>(!works[job]||works[job]())&&this.holders(guild,job).length<SEATS);
  }
  rare(guild,user){
    const row=this.sql('SELECT * FROM rare WHERE guild=? AND user=? AND until>?').get(guild,user,this.economy.clock());
    return row&&this.isOn(guild,row.job)?row:null;
  }
  // Uma vez por dia, e de novo depois do Refresh: um sorteio para cada uma das três missões.
  roll(w){
    const {guild,user,member}=w,e=this.economy,now=e.clock();
    if(!member||!this.active(guild).length)return;
    if(!(now-member.joinedTimestamp>=MEMBER_DAYS*DAY)||!(now-member.user.createdTimestamp>=ACCOUNT_DAYS*DAY))return;
    if(!this.sql("INSERT OR IGNORE INTO mission VALUES(?,?,?,'rare',1)").run(guild,user,this.today()).changes)return;
    if(this.row(guild,user)||this.rare(guild,user))return;
    const jobs=this.available(guild);
    if(!jobs.length||![0,1,2].some(()=>e.random(CHANCE)===CHANCE-1))return;
    const job=jobs[e.random(jobs.length)],{kind,goal}=TASKS[e.random(TASKS.length)];
    this.sql('INSERT OR REPLACE INTO rare VALUES(?,?,?,?,?,0,?)').run(guild,user,job,kind,goal,now+HOURS*60*60*1000);
    this.news.push({type:'found',guild,user,job});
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
    if(this.holders(guild,rare.job).length>=SEATS){w.cash+=LATE_PRIZE;this.news.push({type:'late',guild,user,job:rare.job});return;}
    this.sql('INSERT INTO privileged(guild,user,job,day,low) VALUES(?,?,?,?,?)').run(guild,user,rare.job,this.today()+1,w.cash+w.bank);
  }

  // Ganhos
  // O Banqueiro rende sobre o menor saldo do dia: juntar o dinheiro de outros só na hora de receber não adianta.
  balance(w){this.sql("UPDATE privileged SET low=MIN(low,?) WHERE guild=? AND user=? AND job='banker'").run(w.cash+w.bank,w.guild,w.user);}
  flow(guild,job,user,amount){
    if(amount&&this.isOn(guild,job))this.sql('INSERT INTO flow VALUES(?,?,?,?,?) ON CONFLICT(guild,job,day,user) DO UPDATE SET amount=amount+excluded.amount').run(guild,job,user,this.today(),amount);
  }
  spend(w,amount,power=null){
    if(power&&REFUNDING.includes(power))return;
    this.flow(w.guild,'magnate',w.user,amount);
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
    if(def.fixed)return def.fixed;
    if(def.percent)return Math.min(def.cap,Math.floor(row.low*def.percent/100));
    if(!def.share)return 0;
    const seats=def.split?this.holders(row.guild,row.job).length:1;
    // Só conta o prejuízo do dia: quem perde e ganha de volta não gera nada.
    const sum=this.sql('SELECT amount FROM flow WHERE guild=? AND job=? AND day=? AND user<>? AND amount>0').all(row.guild,row.job,day,row.user)
      .reduce((n,x)=>n+Math.min(def.each,x.amount*def.share/seats),0);
    return Math.min(def.cap,Math.floor(sum));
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
        const role=await this.role(guild,row.job),{granted}=this.row(guild.id,row.user);
        let member=await guild.members.fetch({user:row.user});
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
  describe(guild){return Object.entries(JOBS).map(([id,{name,about}])=>({id,name,about,on:this.saved(guild.id)[id]?.on===true,seats:SEATS,holders:this.holders(guild.id,id).map(row=>guild.members.cache.get(row.user)?.displayName||'Membro')}));}
}
module.exports={Privileged,JOBS,TASKS,SEATS,CHANCE,LATE_PRIZE,CEILING};
