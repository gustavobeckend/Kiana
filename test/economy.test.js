'use strict';
const {test,beforeEach,afterEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PermissionFlagsBits:P,PermissionsBitField,Collection}=require('discord.js');
const {Economy,EconomyError,RULES,POWERS,dayOf}=require('../src/economy');
const {EconomyUI,commands,loadEmojis,ICONS,POWER_TEXT,MISSION_TEXT,RARE_TEXT,PRIVILEGED_ICONS}=require('../src/economy-ui');
const {JOBS,TASKS,TIERS,DRAWS,LATE_PRIZE}=require('../src/privileged');
const dict=require('../src/economy-i18n');
const {ADVICE}=require('../src/trades');
const {Activity,activityStats}=require('../src/activity');
const {Store}=require('../src/store');
const HOUR=3600000,DAY=24*HOUR,START=1766700000000;
let dir,now,rolls,store,eco,guild,members;
function role(id,name,permissions=0n,editable=true){return {id,name,hexColor:'#000000',managed:false,editable,permissions:new PermissionsBitField(permissions),setName(n){this.name=n;return Promise.resolve(this);}};}
function member(id,...roles){
  const cache=new Collection(roles.map(r=>[r,guild.roles.cache.get(r)]));
  const m={id,user:{id,bot:false},displayName:id,guild,roles:{cache,add:async r=>{if(m.refuse)throw Object.assign(Error('Missing Permissions'),{code:50013});cache.set(r,guild.roles.cache.get(r));},remove:async r=>{cache.delete(r);}}};
  members.set(id,m);return m;
}
const setup=economy=>store.set('1',{...store.get('1'),economy:{...eco.config('1'),enabled:true,...economy}});
const give=(user,cash,bank=0)=>eco.tx(()=>{const w=eco.wallet('1',user);w.cash=cash;w.bank=bank;eco.save(w);});
const cash=user=>eco.wallet('1',user).cash;
const job=(id,roleId,extra)=>({id,name:id,roleId,pay:'fixed',every:'hour',amount:10,canRob:false,open:false,...extra});
beforeEach(()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-eco-'));now=START;rolls=[];members=new Collection();
  store=new Store(path.join(dir,'guilds.json'));
  eco=new Economy(store,path.join(dir,'economy.sqlite'),{clock:()=>now,random:(a,b)=>{const [low,high]=b===undefined?[0,a]:[a,b],v=rolls.length?rolls.shift():low;assert.ok(v>=low&&v<high,'sorteio '+v);return v;}});
  const missing=()=>Promise.reject(Object.assign(Error('Unknown Member'),{code:10007}));
  guild={id:'1',available:true,afkChannelId:'afk',channels:{cache:new Collection()},voiceStates:{cache:new Collection()},
    members:{cache:members,me:{permissions:new PermissionsBitField(P.ManageRoles)},fetch:q=>{const m=members.get(q.user||q);return m?Promise.resolve(m):missing();}},
    roles:{cache:new Collection(),fetch:async()=>{},create:async({name,permissions})=>{assert.deepEqual(permissions,[]);const r=role('new'+guild.roles.cache.size,name);guild.roles.cache.set(r.id,r);return r;}}};
  for(const r of [role('vip','VIP'),role('merc','Mercador'),role('work','Padeiro'),role('thief','Ladrão'),role('adm','Admin',P.Administrator),role('mod','Mod',P.KickMembers),role('high','Alto',0n,false)])guild.roles.cache.set(r.id,r);
  setup({merchantRoleId:'merc'});
});
afterEach(()=>{eco.close();fs.rmSync(dir,{recursive:true,force:true});});
const refuses=(fn,pattern)=>assert.throws(fn,e=>e instanceof EconomyError&&pattern.test(e.message));

test('mensagens dão mimos uma vez por minuto e nada com a economia desligada',()=>{
  const send=(extra={})=>eco.message({guild,channelId:'c',author:{id:'a',bot:false},member:member('a'),...extra});
  rolls=[3];send();assert.equal(cash('a'),3);
  now+=30000;send();assert.equal(cash('a'),3);
  now+=30000;rolls=[2];send();assert.equal(cash('a'),5);
  now+=60000;send({author:{id:'b',bot:true}});send({webhookId:'w'});assert.equal(cash('b'),0);
  setup({enabled:false});send();assert.equal(cash('a'),5);
});
test('call paga por minuto só com companhia, fora do AFK',()=>{
  const state=(id,channelId,extra={})=>guild.voiceStates.cache.set(id,{channelId,member:member(id),deaf:false,...extra});
  state('a','v1');eco.voiceMinute(guild);assert.equal(cash('a'),0);
  state('b','v1');state('c','afk');state('d','afk');state('e','v2');state('f','v2',{deaf:true});eco.voiceMinute(guild);
  assert.deepEqual(['a','b','c','d','e','f'].map(cash),[1,1,0,0,0,0]);
});
test('daily: sorteio de 200 a 5.800, mais raro quanto maior, uma vez por dia de Brasília',()=>{
  const D=RULES.daily,claim=(...r)=>{rolls=r;return eco.daily('1','a').amount;};
  assert.equal(claim(0,200),200);refuses(claim,/já pegou/);
  for(const [roll,value] of [[699,400],[700,401],[929,800],[930,801],[983,2000],[984,2001],[997,4000],[998,4001],[999,5800]]){now+=DAY;assert.equal(claim(roll,value),value);}
  eco.givePower('1','a','daily');now+=DAY;assert.equal(claim(0,300),600);
  assert.equal(D.reduce((n,x)=>n+x.chance,0),1000);assert.deepEqual([D[0].min,D.at(-1).max],[200,5800]);
  for(let n=1;n<D.length;n++){assert.equal(D[n].min,D[n-1].max+1);assert.ok(D[n].chance/(D[n].max-D[n].min+1)<D[n-1].chance/(D[n-1].max-D[n-1].min+1));}
  // Turbinado: nem com quatro prêmios em três dias dá lucro garantido.
  assert.ok(4*D.reduce((n,x)=>n+x.chance*(x.min+x.max)/2000,0)<=POWERS.daily.price);
  assert.equal(dayOf(Date.parse('2026-01-02T02:59:59Z'))+1,dayOf(Date.parse('2026-01-02T03:00:00Z')));
});
test('contas do banco: em ordem, até 5 milhões, somando com os Cofres, e só uma parte rende',()=>{
  const A=RULES.bank.accounts,buy=(id,u='a')=>eco.buyPower('1',u,id,POWERS[id].price),a=member('a'),ui=new EconomyUI(eco,store),shelf=n=>ui.shop('1',a,'premium',n).flatMap(flat).filter(c=>c.type===9&&/Conta /.test(c.components[0].content));
  // Quem já tinha os dez Cofres fica com eles.
  give('a',9e6,55000);eco.sql("UPDATE wallet SET vaults=10 WHERE user='a'").run();assert.equal(eco.account('1','a').limit,200000);refuses(()=>buy('vault'),/tamanho máximo/);refuses(()=>buy('infinite'),/em ordem/);
  for(const [n,{id,limit,yieldUpTo}] of A.entries()){
    const now0=shelf(n+1);assert.equal(now0.length,1);assert.match(now0[0].components[0].content,new RegExp(POWER_TEXT[id][1]));
    assert.equal(buy(id).limit,limit+100000);refuses(()=>buy(id),/já tem essa conta/);assert.match(validate(ui.bank('1',a)),new RegExp(POWER_TEXT[id][1]));
    give('a',9e6,limit);now+=DAY;assert.equal(eco.account('1','a').bank,limit+yieldUpTo*[.01,.02,.03,.04][n]);if(n)assert.ok(POWERS[id].price>POWERS[A[n-1].id].price);assert.equal(POWERS[id].price,n?A[n-1].limit*1.8:120000);
  }
  assert.equal(shelf(4)[0].accessory.disabled,true);assert.equal(A.at(-1).limit,5000000);
  // O teto é 4%, e rendimento zerado no servidor vale para todas.
  const top=eco.wallet('1','a');for(const [interest,rate] of [[2,4],[5,5],[0,0]]){setup({interest});assert.equal(eco.rate(top),rate);}setup({interest:0.5});
  // Uma conta que o administrador desligou é pulada.
  setup({powers:{gold:{on:false,price:1}}});give('b',450000);assert.equal(buy('platinum','b').limit,1000000);
});
test('nenhuma tela usa o ponto do meio como separador',()=>{
  const src=path.join(__dirname,'..','src');for(const f of fs.readdirSync(src).filter(f=>f.endsWith('.js')))assert.ok(!fs.readFileSync(path.join(src,f),'utf8').includes('\u00b7'),f);
});
test('contas pagas com carteira e banco juntos, sem gastar a mais, e preço novo uma vez',()=>{
  const ui=new EconomyUI(eco,store),g=member('a'),off=()=>ui.shop('1',g,'premium').flatMap(flat).find(c=>c.type===9&&/Conta /.test(c.components[0].content)).accessory.disabled;
  give('a',40000,79999);assert.equal(off(),true);refuses(()=>eco.buyPower('1','a','gold',120000),/somando carteira e banco/);assert.deepEqual([cash('a'),eco.wallet('1','a').bank],[40000,79999]);
  give('a',30000,100000);assert.equal(off(),false);eco.buyPower('1','a','gold',120000);assert.deepEqual([cash('a'),eco.wallet('1','a').bank,eco.wallet('1','a').account],[0,10000,1]);
  give('a',500000,5000);eco.buyPower('1','a','platinum',450000);assert.deepEqual([cash('a'),eco.wallet('1','a').bank],[50000,5000]);
  // Com Cofres o preço cabe no banco, mas os 20% continuam vindo de fora, e sacar não serve de atalho.
  give('b',0,200000);eco.sql("UPDATE wallet SET vaults=10 WHERE user='b'").run();const gold=()=>eco.buyPower('1','b','gold',120000),can=()=>eco.canAfford(eco.wallet('1','b'),'gold');
  refuses(gold,/20000 precisam/);eco.withdraw('1','b',50000);refuses(gold,/20000 precisam/);assert.equal(can(),false);
  eco.deposit('1','b',50000);eco.tx(()=>{const w=eco.wallet('1','b');w.cash+=20000;eco.save(w);});assert.equal(can(),true);
  eco.withdraw('1','b',20000);assert.equal(can(),true);eco.buyPower('1','b','trap',600);assert.equal(can(),true);
  eco.tx(()=>{const w=eco.wallet('1','b');w.cash=20000;w.withdrawn=20000;eco.save(w);});assert.equal(can(),false);now+=DAY;assert.equal(can(),true);gold();assert.equal(eco.wallet('1','b').account,1);assert.equal(eco.wallet('1','b').vaults,10);
  // Os outros itens continuam saindo só da carteira.
  give('a',0,190000);refuses(()=>eco.buyPower('1','a','agenda',120000),/na carteira/);
  const boot=()=>{eco.start({guilds:{cache:new Collection([['1',guild]])}});eco.stop();},prices=()=>['gold','platinum','black','infinite'].map(id=>eco.power('1',id).price);
  const at=(black,rest)=>setup({...rest,accountsRepriced:undefined,powers:{gold:{on:true,price:25000},platinum:{on:true,price:90000},black:{on:true,price:black},infinite:{on:true,price:1000000}}});
  setup({lifetimeRepriced:undefined,powers:{seguro:{on:true,price:50000},diario:{on:true,price:60000}}});boot();assert.deepEqual(['seguro','diario'].map(id=>eco.power('1',id).price),[3000000,300000]);
  setup({shopsRepriced:undefined,powers:{holding:{on:true,price:2000000},renda:{on:false,price:123}}});boot();assert.deepEqual(['holding','renda'].map(id=>eco.power('1',id).price),[3500000,123]);
  at(250000,{levelsRepriced:true});boot();assert.deepEqual(prices(),[120000,90000,1800000,6300000]);at(50000,{levelsRepriced:undefined});boot();assert.equal(prices()[2],1800000);
});
test('lojas das contas: 8 itens cada, abertas em ordem, e só o melhor de cada tipo vale',()=>{
  const ui=new EconomyUI(eco,store),a=member('a'),A=RULES.bank.accounts,items=n=>Object.keys(POWERS).filter(id=>POWERS[id].shop===n&&POWERS[id].family&&!POWERS[id].use),level=n=>eco.sql("UPDATE wallet SET account=? WHERE user='a'").run(n);
  const rows=n=>ui.shop('1',a,'premium',n).flatMap(flat).filter(c=>c.type===9),buy=id=>{give('a',2e7,0);return eco.buyPower('1','a',id,POWERS[id].price);};give('a',2e7);
  for(const n of [1,2,3,4]){
    assert.equal(items(n).length,8);level(n-1);assert.equal(rows(n).length,9);assert.match(validate(ui.shop('1',a,'premium',n)),/Esta loja abre com a Conta/);assert.ok(rows(n).slice(1).every(r=>r.accessory.disabled));assert.match(rows(n)[0].components[0].content,/Junte .* fora do banco/);assert.match(validate(ui.shop('1',a,'premium',4)),n<4?/Junte 2\.800\.000 fora/:/Conta Infinite/);
    for(const id of items(n))refuses(()=>buy(id),/Só quem tem a Conta/);
    level(n);give('a',2e7);assert.ok(rows(n).slice(1).every(r=>!r.accessory.disabled));assert.doesNotMatch(validate(ui.shop('1',a,'premium')),/Esta loja abre/);
    for(const id of items(n)){const r=buy(id);if(POWERS[id].forever){assert.match(ui.powerResult('1',r),/para sempre/);refuses(()=>buy(id),/para sempre/);}}
    for(const id of items(n).filter(id=>POWERS[id].forever))assert.equal(eco.best('1','a',POWERS[id].family),POWERS[id].value,id);
  }
  // Dentro de cada tipo, o item da conta maior é melhor e mais caro.
  for(const family of new Set(items(1).map(id=>POWERS[id].family))){const list=Object.values(POWERS).filter(p=>p.family===family);for(let n=1;n<list.length;n++)assert.ok(list[n].shop>list[n-1].shop&&list[n].price>list[n-1].price&&list[n].value>list[n-1].value,family);}
  const bag=validate(ui.bag('1',a));assert.match(bag,/Holding: para sempre/);assert.doesNotMatch(bag,/Poupança|acaba/);assert.ok(ui.trades.stock('1','a').every(x=>!POWERS[x.id]?.forever));
  eco.dropPower('1','a','poupanca');refuses(()=>buy('poupanca'),/item melhor/);
  assert.equal(eco.account('1','a').limit,6000000);assert.deepEqual([eco.missions('1','a').bonus,eco.missions('1','a').list.length],[12000,7]);
  // Quem tem um item de uma loja que não abre mais continua com ele.
  level(0);assert.equal(eco.best('1','a','renda'),10000);
  // Conta desligada pelo administrador: a loja dela abre com a próxima, ou com a maior que houver.
  setup({powers:{platinum:{on:false,price:1}}});assert.equal(eco.shopNeeds('1',2),3);setup({powers:{infinite:{on:false,price:1}}});assert.equal(eco.shopNeeds('1',4),3);level(3);assert.equal(eco.shopOpen(eco.wallet('1','a'),4),true);
  setup({powers:Object.fromEntries(A.map(x=>[x.id,{on:false,price:1}]))});level(0);assert.equal(eco.shopOpen(eco.wallet('1','a'),4),true);
});
test('usáveis das contas: 5 por loja, mais fortes a cada uma, e o que cada tipo faz',()=>{
  const ui=new EconomyUI(eco,store),a=member('a'),uses=n=>Object.keys(POWERS).filter(id=>POWERS[id].use&&POWERS[id].shop===n),own=id=>eco.givePower('1','a',id),avg=RULES.daily.reduce((n,x)=>n+x.chance*(x.min+x.max)/2000,0);
  give('a',2e6);
  for(const n of [1,2,3,4]){
    eco.sql("UPDATE wallet SET account=? WHERE user='a'").run(n-1);assert.equal(uses(n).length,5);assert.match(validate(ui.shop('1',a,'premium',10+n)),/Esta loja abre/);for(const id of uses(n))refuses(()=>eco.buyPower('1','a',id,POWERS[id].price),/Só quem tem/);
    eco.sql("UPDATE wallet SET account=? WHERE user='a'").run(n);assert.equal(ui.shop('1',a,'premium',10+n).flatMap(flat).filter(c=>c.type===9).length,5);
    for(const id of uses(n)){const r=eco.buyPower('1','a',id,POWERS[id].price);assert.match(ui.powerResult('1',r),/guardado|vale até/);refuses(()=>eco.buyPower('1','a',id,POWERS[id].price),/já/);validate(ui.confirm('1','power',id,1));}
    if(n>1)for(const id of uses(n)){const old=uses(n-1).find(x=>POWERS[x].family===POWERS[id].family);assert.ok(POWERS[id].value>POWERS[old].value&&POWERS[id].price>POWERS[old].price);if(POWERS[id].ms)assert.ok(eco.full('1','a',old));}
    const ticket=POWERS[uses(n).find(id=>POWERS[id].family==='bilhete')];assert.ok(ticket.price>avg*(ticket.value-1)&&ticket.price<avg*ticket.value*1.1);
  }
  // Os passes dão no máximo o que custam, sem contar o bônus.
  const top=[800,700,500,450,300];for(const p of Object.values(POWERS).filter(p=>p.family==='passe'))assert.ok(top.slice(0,p.value).reduce((n,x)=>n+x,0)<=p.price*1.01);
  validate(ui.bag('1',a));assert.equal(eco.xpTimes('1','a'),4);assert.equal(eco.bombProof('1','a'),true);
  // Conversa e daily, que gasta só o melhor bilhete.
  give('a',0);rolls=[2];eco.message({guild,author:{id:'a',bot:false},member:a,channelId:'c'});assert.equal(cash('a')%20,0);assert.ok(cash('a')>=20);
  rolls=[0,300];assert.equal(eco.daily('1','a').amount,300*80);assert.deepEqual(eco.owned('1','a','bilhete').map(p=>p.value).sort((x,y)=>x-y),[6,20,36]);
  own('dailyinfinite');now+=DAY;rolls=[0,300];assert.equal(eco.daily('1','a').amount,300*40);assert.equal(eco.owned('1','a','bilhete').length,3);
  // Passe: completa as que mais pagam, e o bônus entra com a última.
  own('agendainfinite');give('a',0);const list=eco.missions('1','a').list,left=list.filter(m=>m.progress<m.goal).map(m=>m.reward).sort((x,y)=>y-x);assert.equal(list.length,7);assert.equal(new Set(list.map(m=>m.kind)).size,7);assert.match(JSON.stringify(ui.missions('1',a)),/eco:pass/);
  assert.equal(eco.useMissionPass('1','a',a).coins,left.slice(0,5).reduce((n,x)=>n+x,0));assert.equal(eco.owned('1','a','passe').length,3);
  assert.ok(eco.useMissionPass('1','a',a).coins>=12000);refuses(()=>eco.useMissionPass('1','a',a),/já completou/);validate(ui.missions('1',a));
  for(let d=0;d<9;d++){now+=DAY;assert.equal(new Set(eco.missions('1','a').list.map(m=>m.kind)).size,7);own('refresh');eco.sql('DELETE FROM weekly').run();eco.refreshMissions('1','a');const again=eco.missions('1','a').list.map(m=>m.kind);assert.equal(new Set(again).size,7);assert.ok(!again.includes('daily')&&!again.includes('rep'));}
  // Jogos contam para as três missões de apostar.
  const rows=()=>Object.fromEntries(eco.missions('1','a').list.map(m=>[m.kind,m.progress]));give('a',5000);eco.tx(()=>{const w=eco.wallet('1','a');eco.played(w,700);eco.save(w);});const r=rows();if('wager' in r)assert.equal(r.wager,700);if('games' in r)assert.equal(r.games,1);
});
test('caixas trazem um usável da mesma loja junto dos mimos, respeitando o espaço',()=>{
  const ui=new EconomyUI(eco,store);give('a',0);eco.sql("UPDATE wallet SET account=4 WHERE user='a'").run();
  for(let n=0;n<5;n++){rolls=[10,125000,0];const r=eco.openCrate(eco.wallet('1','a'),'caixainfinite');assert.equal(POWERS[r.item].shop,4);assert.match(ui.powerResult('1',{id:'caixainfinite',...r}),/125\.000.* e /);}
  rolls=[10,125000];assert.equal(eco.openCrate(eco.wallet('1','a'),'caixainfinite').item,undefined);
});
test('bomba: carteira grande perde 3%, até 60.000 por dia, e o Rei das Bombas não ganha mais por isso',()=>{
  const hit=n=>{give('b',n);return eco.bomb('1','b');};
  assert.deepEqual([hit(1000).lost,hit(10000).lost,hit(16000).lost],[50,500,500]);now+=DAY;assert.equal(hit(100000).lost,3000);now+=DAY;assert.equal(hit(2800000).lost,60000);assert.equal(hit(2800000).lost,0);
  now+=DAY;assert.equal(hit(1500000).lost,45000);assert.equal(hit(1500000).lost,15000);
  now+=DAY;eco.givePower('1','b','bunker');assert.equal(hit(2800000).lost,15000);now+=DAY;eco.takePower('1','b','bunker');eco.givePower('1','b','insurance');assert.deepEqual(hit(100000),{lost:1000,insured:true});assert.deepEqual(hit(10000),{lost:0,insured:true});
  assert.equal(JOBS.bombs.each,1500);
});
test('efeitos dos itens das contas: renda, daily, agenda, bomba, roubo e caixas',()=>{
  const own=id=>eco.givePower('1','a',id);
  own('fundo');give('a',0,1000);eco.sql("UPDATE wallet SET interest_at=? WHERE user='a'").run(now);now+=DAY;assert.equal(eco.account('1','a').bank,6005);
  own('reforcado');rolls=[0,301];assert.equal(eco.daily('1','a').amount,451);assert.equal(eco.blocked('1','a','daily'),null);own('daily');now+=DAY;rolls=[0,300];assert.equal(eco.daily('1','a').amount,750);
  own('dailyblack');now+=DAY;rolls=[0,300];assert.equal(eco.daily('1','a').amount,1200);assert.ok(eco.blocked('1','a','daily'));
  const run=()=>{for(const m of eco.missions('1','a').list)eco.tx(()=>{const w=eco.wallet('1','a');for(let i=m.progress;i<m.goal;i++)eco.advance(w,m.kind);eco.save(w);});};
  own('agenda');assert.deepEqual([eco.missions('1','a').bonus,eco.missions('1','a').list.length],[2000,4]);run();own('refresh');eco.refreshMissions('1','a');assert.equal(eco.missions('1','a').bonus,100);
  give('a',10000,0);assert.equal(eco.bomb('1','a').lost,500);own('colete');assert.equal(eco.bomb('1','a').lost,238);assert.equal(eco.blocked('1','a','insurance'),null);
  own('seguro');for(let n=0;n<2;n++)assert.deepEqual(eco.bomb('1','a'),{lost:0,insured:true});assert.ok(eco.blocked('1','a','insurance'));
  const B=RULES.crates,open=(id,...r)=>{eco.dropPower('1','a','luck');give('a',3e5);rolls=r;const w=eco.wallet('1','a');return eco.openCrate(w,id);};
  assert.equal(open('luxo',9).prize,'nothing');assert.equal(open('luxo',21).power,'luck');assert.equal(open('luxo',60,2000).coins,2000);assert.equal(open('luxo',93,4000).coins,4000);assert.equal(open('luxo',94).coins,60000);assert.equal(open('caixablack',60,80000).coins,80000);assert.equal(open('caixainfinite',99).coins,3000000);
  for(const [id,p] of Object.entries(POWERS).filter(([,p])=>p.family==='caixa')){const o=B[id]||B.others,inside=Object.values(POWERS).filter(x=>x.use&&x.shop===p.shop),item=inside.reduce((n,x)=>n+x.price,0)/inside.length,mean=(o.luck*POWERS.luck.price+o.jackpot*p.value+(100-B.nothing-o.luck-o.jackpot)*p.price*(o.min+o.max)/2+B.item*item)/100/p.price;assert.ok(mean>.8&&mean<.9,id+' '+mean);}
});
test('quem comprou a primeira Conta Black vira Platinum',()=>{
  const file=path.join(dir,'antiga.sqlite'),{DatabaseSync}=require('node:sqlite'),first=new Economy(store,file);first.close();
  const db=new DatabaseSync(file);db.exec("ALTER TABLE wallet DROP COLUMN account;ALTER TABLE wallet ADD COLUMN black INTEGER NOT NULL DEFAULT 0;INSERT INTO wallet(guild,user,bank,black) VALUES('1','x',400000,1),('1','y',10,0)");db.close();
  for(let n=0;n<2;n++){const again=new Economy(store,file,{clock:()=>now});assert.deepEqual([again.wallet('1','x').account,again.bankLimit(again.wallet('1','x')),again.wallet('1','y').account],[2,1000000,0]);again.close();}
});
test('banco: limite, cofre maior e rendimento por tempo exato',()=>{
  give('a',104000);
  assert.equal(eco.deposit('1','a','all'),100000);assert.equal(cash('a'),4000+(eco.missionsFor('1').some(m=>m.kind==='deposit')?200:0));
  refuses(()=>eco.deposit('1','a',10),/cheio/);
  give('a',2000,2000);eco.buyPower('1','a','vault',1500);assert.equal(eco.account('1','a').limit,110000);
  now+=DAY;assert.equal(eco.account('1','a').bank,2010);
  // Depositar logo antes da virada não rende o dia inteiro.
  give('b',1000);now+=DAY-60000;eco.deposit('1','b',1000);now+=60000;assert.equal(eco.account('1','b').bank,1000);
  refuses(()=>eco.withdraw('1','b',1001),/só tem 1000 no banco/);
  for(const bad of [0,-5,1.5,NaN])refuses(()=>eco.withdraw('1','b',bad),/valor inteiro/);
});
test('pay move o valor exato e recusa saldo insuficiente',()=>{
  give('a',100);eco.pay('1','a','b',40);assert.deepEqual([cash('a'),cash('b')],[60,40]);
  refuses(()=>eco.pay('1','a','b',61),/só tem 60/);refuses(()=>eco.pay('1','a','b',-1),/valor inteiro/);refuses(()=>eco.pay('1','a','a',1),/outro membro/);
  assert.deepEqual([cash('a'),cash('b')],[60,40]);
});
test('salário fixo, por porcentagem, ausência longa e troca de cargo',()=>{
  setup({jobs:[job('p','work'),job('q','vip',{pay:'percent',every:'month',amount:30})]});
  const a=member('a','work');const get=m=>eco.account('1',m.id,m).cash;
  assert.equal(get(a),0);now+=2.5*HOUR;assert.equal(get(a),20);now+=0.5*HOUR;assert.equal(get(a),30);
  now+=30*DAY;assert.equal(get(a),30+7*24*10);
  a.roles.cache.delete('work');now+=5*HOUR;assert.equal(get(a),1710);
  a.roles.cache.set('work',{});assert.equal(get(a),1710);now+=HOUR;assert.equal(get(a),1720);
  const b=member('b','vip');give('b',1000);get(b);now+=DAY;assert.equal(get(b),1010); // 30% ao mês = 1% ao dia
  const c=member('c','vip');give('c',50);get(c);now+=DAY;assert.equal(get(c),50);now+=DAY;assert.equal(get(c),51);
  const d=member('d','vip');give('d',10000000);get(d);now+=DAY;assert.equal(get(d),10002500);
});
test('aposta paga o dobro, respeita o intervalo e o pé de coelho vale uma vez',()=>{
  give('a',1000);rolls=[1];assert.equal(eco.bet('1','a',200,'heads').won,true);assert.equal(cash('a'),1200);
  refuses(()=>eco.bet('1','a',200,'heads'),/segundos/);now+=5000;
  eco.givePower('1','a','luck');give('a',900);refuses(()=>eco.buyPower('1','a','luck',24000),/já tem/);
  rolls=[0];assert.equal(eco.bet('1','a',200,'heads').back,70);assert.equal(cash('a'),770);
  now+=5000;rolls=[0];assert.equal(eco.bet('1','a',200,'heads').back,0);assert.equal(cash('a'),570);
  // Ganhando, o lucro vem 1,5 vez maior e o poder também é gasto; empate não gasta.
  now+=5000;eco.givePower('1','a','luck');rolls=[1];const lucky=eco.bet('1','a',200,'heads');assert.deepEqual([lucky.pay,lucky.bonus,lucky.back],[500,100,0]);assert.equal(cash('a'),870);assert.ok(!eco.hasPower('1','a','luck'));
  eco.givePower('1','a','luck');eco.stake('1','a',100);eco.settle('1',new Map([['a',100]]));assert.ok(eco.hasPower('1','a','luck'));eco.stake('1','a',100);assert.equal(eco.settle('1',new Map([['a',250]])).get('a').pay,325);assert.equal(cash('a'),1095);give('a',570);
  now+=5000;refuses(()=>eco.bet('1','a',1001,'heads'),/até 1000/);refuses(()=>eco.bet('1','a',700,'heads'),/só tem/);
});
test('roubo: só profissão que rouba, nunca o banco, com escudo, espera e multa',()=>{
  setup({jobs:[job('l','thief',{canRob:true,every:'day'}),job('p','work')]});
  const t=member('t','thief'),v=member('v');give('v',1000,5000);
  refuses(()=>eco.rob('1',member('x','work'),'v'),/profissão/);
  rolls=[0,20];assert.deepEqual(eco.rob('1',t,'v'),{won:true,amount:200,got:200,glove:false,trapped:false});
  assert.deepEqual([cash('t'),cash('v'),eco.wallet('1','v').bank],[200,800,5000]);
  refuses(()=>eco.rob('1',t,'v'),/escondendo/);now+=HOUR;refuses(()=>eco.rob('1',t,'v'),/há pouco tempo/);
  now+=2*HOUR;eco.givePower('1','v','shield');refuses(()=>eco.rob('1',t,'v'),/Escudo/);
  now+=13*HOUR;give('v',800,5000);give('t',10,2000);rolls=[99];assert.deepEqual(eco.rob('1',t,'v'),{won:false,amount:201,got:201,glove:false,trapped:false});
  assert.deepEqual([cash('t'),eco.wallet('1','t').bank,cash('v')],[0,1815,1001]);
  give('v',10,5000);now+=4*HOUR;refuses(()=>eco.rob('1',t,'v'),/fora do banco/);
});
test('bomba leva 5% da carteira, até 500, e não toca no banco',()=>{
  give('a',2450,5000);assert.equal(eco.bomb('1','a').lost,122);assert.equal(eco.wallet('1','a').bank,5000);
  give('a',16000);assert.equal(eco.bomb('1','a').lost,500);assert.equal(eco.bomb('1','ninguem').lost,0);
});
test('poderes: preço conferido, tempo somado, desligados fora da loja',()=>{
  give('a',2600);refuses(()=>eco.buyPower('1','a','xp',1),/preço mudou/);refuses(()=>eco.buyPower('1','a','constructor',1),/à venda/);
  eco.buyPower('1','a','xp',800);eco.buyPower('1','a','xp',800);assert.equal(eco.powerUntil('1','a','xp'),now+2*HOUR);
  now+=2*HOUR;assert.equal(eco.hasPower('1','a','xp'),false);
  setup({powers:{xp:{on:false,price:800},bomb:{on:true,price:7}}});refuses(()=>eco.buyPower('1','a','xp',800),/à venda/);assert.equal(eco.buyPower('1','a','bomb',7).until,now+DAY);
});
test('caixa surpresa: nada, poder, prêmio grande e mimos, sempre abaixo do preço na média',()=>{
  give('a',1050);const open=(...r)=>{rolls=[0,...r];return eco.buyPower('1','a','box',350);};
  assert.equal(open(0).prize,'nothing');assert.deepEqual([open(30,2).power,eco.hasPower('1','a','shield')],['shield',true]);
  assert.equal(open(50).coins,1000);assert.equal(open(99,77).coins,77);assert.equal(cash('a'),727);
  const B=RULES.box,rest=100-B.nothing-B.power-B.jackpot;
  assert.ok((B.jackpot*B.jackpotPrize+rest*(B.min+B.max)/2+B.power*(POWERS.bomb.price+POWERS.xp.price+POWERS.shield.price)/3)/100+POWERS.luck.price/B.rare<=POWERS.box.price);
  give('a',900);rolls=[999,0];assert.equal(eco.buyPower('1','a','box',350).power,'luck');rolls=[999,0];assert.equal(eco.buyPower('1','a','box',350).prize,'nothing');
});
test('XP em dobro vale só no servidor e termina',()=>{
  const a=new Activity(path.join(dir,'activity.json'),()=>now,{boost:(g,u)=>eco.hasPower(g,u,'xp')?2:1}),m={guild:{id:'1'},author:{id:'a',bot:false},content:'bom dia'};
  a.message(m);eco.givePower('1','a','xp');a.message(m);assert.equal(activityStats(a.guildData('1'),'a').xp,9);
  assert.equal(activityStats(a.globalData(),'a').xp,6);now+=HOUR;a.message(m);assert.equal(activityStats(a.guildData('1'),'a').xp,12);a.close();
});
test('subir de nível paga cada nível atravessado',()=>{assert.equal(eco.levelUp('1','a',0,3),120);assert.equal(cash('a'),120);assert.equal(eco.levelUp('1','a',3,3),0);});
test('missões pagam ao completar e o bônus só com as três',()=>{
  const list=eco.missionsFor('1');assert.equal(new Set(list.map(m=>m.kind)).size,3);
  const run=(kind,n)=>eco.tx(()=>{const w=eco.wallet('1','a');for(let i=0;i<n;i++)eco.advance(w,kind);eco.save(w);});
  run(list[0].kind,list[0].goal+5);assert.equal(cash('a'),list[0].reward);run(list[1].kind,list[1].goal);assert.equal(cash('a'),list[0].reward+list[1].reward);
  run(list[2].kind,list[2].goal);assert.equal(cash('a'),list.reduce((n,m)=>n+m.reward,RULES.missions.bonus));run(list[2].kind,1);assert.equal(cash('a'),list.reduce((n,m)=>n+m.reward,RULES.missions.bonus));assert.equal(eco.missions('1','a').all,true);
  now+=DAY;assert.equal(eco.missions('1','a').all,false);
  const kinds=new Set();for(let d=0;d<6;d++)for(const m of eco.missionsFor('1',d))kinds.add(m.kind);for(const k of ['bet','buy','games','wager'])kinds.add(k);assert.deepEqual([...kinds].sort(),Object.keys(MISSION_TEXT).sort());
  for(let d=0;d<6;d++)for(const m of eco.missionsFor('1',d))assert.ok(m.reward>=200&&m.reward<=800);
});
test('mercador vende item próprio, recebe o valor, e o estoque acaba',async()=>{
  const s=member('s','merc'),b=member('b'),c=member('c');give('b',500);give('c',500);
  const id=eco.addItem(guild,s,{name:'Desenho',price:100,description:'Um\ndesenho',stock:1});
  await assert.rejects(eco.buyItem(guild,s,id,100),/seu/);await assert.rejects(eco.buyItem(guild,b,id,1),/preço mudou/);
  const [r1,r2]=await Promise.allSettled([eco.buyItem(guild,b,id,100),eco.buyItem(guild,c,id,100)]);
  assert.deepEqual([r1.status,r2.status],['fulfilled','rejected']);assert.deepEqual(['s','b','c'].map(cash),[100,400,500]);
  const [item]=eco.inventory('1','b');assert.equal(item.description,'Um desenho');eco.useItem('1','b',item.id);refuses(()=>eco.useItem('1','b',item.id),/não tem mais/);
  const other=eco.addItem(guild,s,{name:'X',price:10});s.roles.cache.delete('merc');await assert.rejects(eco.buyItem(guild,b,other,10),/à venda/);assert.equal(eco.items('1').length,0);
});
test('cargo de administração, alto, de emprego, privado ou temporário não pode ser vendido por mercador',()=>{
  setup({jobs:[job('p','work')]});const s=member('s','merc','vip','work','adm','mod','high'),sell=r=>eco.addItem(guild,s,{name:r,price:10,role:r});
  for(const r of ['adm','mod','high'])refuses(()=>sell(r),/não pode ser vendido/);
  refuses(()=>eco.addItem(guild,null,{name:'a',price:10,role:'adm'}),/não pode ser vendido/);
  for(const r of ['merc','work'])refuses(()=>sell(r),/emprego/);refuses(()=>sell('thief'),/que você tem/);
  guild.channels.cache.set('c',{permissionOverwrites:{cache:new Collection([['vip',{allow:new PermissionsBitField(P.ViewChannel)}]])},permissionsFor:()=>new PermissionsBitField(0n)});
  refuses(()=>sell('vip'),/canais privados/);guild.channels.cache.clear();
  eco.sql('INSERT INTO role_grant VALUES(?,?,?,?)').run('1','s','vip',now+DAY);refuses(()=>sell('vip'),/temporário/);
  eco.sql('DELETE FROM role_grant').run();sell('vip');refuses(()=>sell('vip'),/já está à venda/);
});
test('cargo temporário: entrega, renova, sai no prazo, e falha devolve os mimos',async()=>{
  const b=member('b');give('b',1000);const id=eco.addItem(guild,null,{name:'VIP',price:100,role:'vip',days:7,stock:5});
  assert.equal((await eco.buyItem(guild,b,id,100)).until,now+7*DAY);assert.ok(b.roles.cache.has('vip'));
  assert.equal((await eco.buyItem(guild,b,id,100)).until,now+14*DAY);
  const client={guilds:{cache:new Collection([['1',guild]])}};
  now+=13*DAY;await eco.sweep(client);assert.ok(b.roles.cache.has('vip'));now+=DAY;await eco.sweep(client);assert.ok(!b.roles.cache.has('vip'));
  assert.equal(eco.sql('SELECT count(*) n FROM role_grant').get().n,0);
  b.refuse=true;const before=cash('b'),error=console.error;console.error=()=>{};try{await assert.rejects(eco.buyItem(guild,b,id,100),/devolvidos/);}finally{console.error=error;}
  assert.equal(cash('b'),before);assert.equal(eco.items('1')[0].stock,3);
  b.refuse=false;b.roles.cache.set('vip',{});await assert.rejects(eco.buyItem(guild,b,id,100),/já tem/);
});
test('empregos abertos: um por vez, e os fechados não são escolhidos',async()=>{
  setup({jobs:[job('p','work',{open:true}),job('l','thief',{open:true,canRob:true}),job('f','vip')]});const a=member('a');
  await eco.takeJob(guild,a,'p');await eco.takeJob(guild,a,'l');assert.deepEqual([...a.roles.cache.keys()],['thief']);
  await assert.rejects(eco.takeJob(guild,a,'f'),/não existe/);await eco.takeJob(guild,a,null);assert.equal(a.roles.cache.size,0);
});
test('trocar de emprego duas vezes ao mesmo tempo deixa só um',async()=>{
  setup({jobs:[job('p','work',{open:true}),job('l','thief',{open:true,canRob:true})]});const a=member('a'),{add}=a.roles;
  a.roles.add=async r=>{await new Promise(setImmediate);return add(r);};
  const [first,second]=await Promise.allSettled([eco.takeJob(guild,a,'p'),eco.takeJob(guild,a,'l')]);
  assert.equal(first.status,'fulfilled');assert.match(second.reason.message,/ainda está terminando/);assert.deepEqual([...a.roles.cache.keys()],['work']);
  await eco.takeJob(guild,a,'l');assert.deepEqual([...a.roles.cache.keys()],['thief']);
});
test('configurar cria o mercador ao ligar, renomeia, e recusa dados ruins',async()=>{
  const base=()=>{const {config}=eco.describe(guild);return structuredClone(config);};
  setup({enabled:false,merchantRoleId:null});let b=base();b.merchantName='Feirante';await eco.configure(guild,b);assert.equal(eco.config('1').merchantRoleId,null);
  b.enabled=true;await eco.configure(guild,b);const id=eco.config('1').merchantRoleId;assert.equal(guild.roles.cache.get(id).name,'Feirante');
  // Nome mudado direto no servidor aparece no site e é mantido.
  guild.roles.cache.get(id).name='Vendedor';b=base();assert.equal(b.merchantName,'Vendedor');await eco.configure(guild,b);assert.equal(eco.config('1').merchantRoleId,id);
  b.jobs=[{name:'Padeiro',roleId:'work',pay:'fixed',every:'day',amount:50,open:true}];await eco.configure(guild,b);const saved=eco.config('1').jobs[0];assert.equal(saved.canRob,false);
  for(const [pay,every,over,message] of [['fixed','hour',209,/máximo é 208 mimos por hora/],['fixed','day',5001,/5\.000 mimos por dia/],['percent','day',1.1,/1% ao dia/],['percent','month',31,/30% ao mês/],['percent','year',101,/100% ao ano/]]){b=base();Object.assign(b.jobs[0],{pay,every,amount:over});await assert.rejects(eco.configure(guild,b),message);b.jobs[0].amount=RULES.salary.max[pay][every];await eco.configure(guild,b);}
  assert.deepEqual(eco.describe(guild).payMax,RULES.salary.max);
  b=base();Object.assign(b.jobs[0],{pay:'fixed',every:'day'});b.jobs[0].amount=60;await eco.configure(guild,b);assert.equal(eco.config('1').jobs[0].id,saved.id);
  const bad=async(change,pattern)=>{const x=base();change(x);await assert.rejects(eco.configure(guild,x),pattern);};
  await bad(x=>x.jobs[0].roleId='adm',/administração/);await bad(x=>x.jobs[0].every='year',/salário/);await bad(x=>x.jobs[0].amount=0,/salário/);await bad(x=>x.jobs.push({...x.jobs[0]}),/diferente|repetido/);
  await bad(x=>x.interest=50,/Rendimento/);await bad(x=>x.powers.xp.price=0,/Preço/);await bad(x=>x.jobs[0].roleId=id,/diferente/);await bad(x=>x.merchantName=' ',/mercador/);
});

// Discord
const flat=c=>[c,...(c.components||[]).flatMap(flat),...(c.accessory?flat(c.accessory):[])];
function validate(components){
  const all=components.flatMap(flat);assert.ok(all.length<=40,'componentes: '+all.length);
  const ids=all.map(c=>c.custom_id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,'custom_id repetido: '+ids);assert.ok(ids.every(id=>id.length<=100));
  assert.ok(all.filter(c=>c.type===10).every(c=>c.content.length));assert.ok(all.filter(c=>c.type===10).reduce((n,c)=>n+c.content.length,0)<=4000,'texto');
  assert.ok(all.filter(c=>c.type===1).every(c=>c.components.length>=1&&c.components.length<=5));return all.filter(c=>c.type===10).map(c=>c.content).join('\n');
}
function interaction(kind,m,data={}){
  const sent=[],i={guild,guildId:'1',member:m,user:m.user,deferred:false,replied:false,isChatInputCommand:()=>kind==='slash',isModalSubmit:()=>kind==='modal',isFromMessage:()=>true,inGuild:()=>true,memberPermissions:{has:()=>false},
    options:{getUser:()=>data.user||null,getInteger:n=>data[n]??null,getString:n=>data[n]??null,getRole:()=>data.role||null},...data};
  for(const name of ['reply','update','editReply','followUp'])i[name]=async p=>{sent.push([name,p]);if(name!=='followUp')i.replied=true;};
  i.deferUpdate=async()=>{i.deferred=true;};i.showModal=async()=>sent.push(['modal']);return {i,sent};
}
test('emojis: cadastra só os que faltam, um que falha não derruba o resto, e as telas usam os próprios',async()=>{
  const made=[],error=console.error,application={emojis:{fetch:async()=>new Map([['1',{name:'mimo',id:'1'}],['2',{name:'eco_loja',id:'2'}]]),create:async({attachment,name})=>{assert.ok(attachment.length<256*1024);assert.match(name,/^\w{2,32}$/);if(name==='eco_xp'&&!made.failed){made.failed=true;throw new Error('fora do ar');}made.push(name);return {id:'1234567890123456789'};}}};
  setup();const ui=new EconomyUI(eco,store),a=member('a');
  console.error=()=>{};try{await loadEmojis({application},{file:path.join(dir,'emojis.json')});}finally{console.error=error;}
  assert.equal(made.length,ICONS.length-2);assert.ok(!made.includes('mimo')&&!made.includes('eco_loja'));
  assert.match(validate(ui.shop('1',a,'powers')),/<:eco_loja:2>[^]*\*\*XP em dobro/);
  await loadEmojis({application},{file:path.join(dir,'emojis.json')});const all=[ui.bank('1',a),ui.shop('1',a,'powers'),ui.missions('1',a),ui.jobs('1',a),ui.bag('1',a),ui.selling('1',a)].map(validate).join('\n');
  assert.match(all,/<:eco_xp:/);assert.doesNotMatch(all,/\p{Extended_Pictographic}/u);
  const source=fs.readFileSync(path.join(__dirname,'..','src','economy-ui.js'),'utf8');
  for(const name of [...source.matchAll(/(?:icon|arrow)\('(\w+)'/g)].map(m=>m[1]).concat(Object.values({...POWER_TEXT,...MISSION_TEXT}).map(p=>p[0]),Object.values(PRIVILEGED_ICONS)))assert.ok(ICONS.includes(name),name);
});
test('emojis: um desenho trocado substitui só o emoji dele, e uma falha não deixa ninguém sem emoji',async()=>{
  const assets=path.join(dir,'assets'),file=path.join(dir,'emojis.json');fs.cpSync(path.join(__dirname,'..','assets','economy'),assets,{recursive:true});
  const server=new Map();let next=1,down=false,log=[];
  const emojis={fetch:async()=>new Map([...server].map(([id,name])=>[id,{id,name}])),
    create:async({name})=>{if(down)throw new Error('fora do ar');assert.ok(![...server.values()].includes(name),'nome repetido '+name);const id=String(next++);server.set(id,name);log.push('+'+name);return {id};},
    edit:async(id,{name})=>{assert.ok(server.has(id)&&![...server.values()].includes(name));server.set(id,name);},delete:async id=>{log.push('-'+server.get(id));server.delete(id);}};
  const boot=async()=>{log=[];const error=console.error;console.error=()=>{};try{await loadEmojis({application:{emojis}},{assets,file});}finally{console.error=error;}return log;},idOf=name=>[...server].find(e=>e[1]===name)?.[0],draw=text=>fs.writeFileSync(path.join(assets,'icons','loja.png'),text);
  assert.equal((await boot()).length,ICONS.length+1);assert.deepEqual(await boot(),[]);
  // Emojis cadastrados antes deste controle ficam como estão.
  fs.rmSync(file);assert.deepEqual(await boot(),[]);
  const before=idOf('eco_loja');draw('novo');down=true;assert.deepEqual(await boot(),[]);assert.equal(idOf('eco_loja'),before);
  down=false;assert.deepEqual(await boot(),['+eco_loja','-eco_loja_old']);assert.notEqual(idOf('eco_loja'),before);assert.deepEqual(await boot(),[]);assert.equal(server.size,ICONS.length+1);
  // Reinício no meio da troca: antes e depois de criar o novo.
  server.set(idOf('eco_loja'),'eco_loja_old');draw('outro');assert.deepEqual(await boot(),['+eco_loja','-eco_loja_old']);
  server.set('sobra','eco_loja_old');assert.deepEqual(await boot(),['-eco_loja_old']);assert.equal(server.size,ICONS.length+1);
});
test('jogos: caça-níquel e roleta pagam o combinado, e a aposta de mesa fica guardada',()=>{
  give('a',1000);const step=()=>{now+=6000;};
  rolls=[0,0,0];assert.equal(eco.slots('1','a',10).pay,200);step();rolls=[2,2,2];assert.equal(eco.slots('1','a',10).pay,80);step();
  rolls=[1,2,1];assert.equal(eco.slots('1','a',10).pay,15);step();rolls=[1,2,3];assert.equal(eco.slots('1','a',10).pay,0);refuses(()=>eco.slots('1','a',10),/segundos/);step();
  assert.equal(cash('a'),1000+190+70+5-10);
  const spin=(pick,n)=>{step();rolls=[n];return eco.roulette('1','a',10,pick).pay;};
  assert.deepEqual([spin('17',17),spin('17',18),spin('0',0),spin('red',1),spin('red',2),spin('black',2),spin('even',4),spin('odd',4),spin('low',18),spin('high',18),spin('even',0),spin('low',0),spin('black',0)],[360,0,360,20,0,20,20,0,20,0,0,0,0]);
  step();for(const pick of ['37','constructor','','-1'])refuses(()=>eco.roulette('1','a',10,pick),/só um/);
  // O retorno da máquina, em todas as combinações, fica abaixo do que se aposta.
  const S=RULES.slots,k=S.symbols.length;assert.ok((S.jackpot+S.three*(k-1)+S.two*3*k*(k-1))/k**3<.95);
  give('a',100);eco.stake('1','a',60);assert.equal(cash('a'),40);refuses(()=>eco.stake('1','a',10),/mesa/);refuses(()=>eco.stake('1','b',10),/só tem/);
  eco.givePower('1','a','luck');assert.deepEqual(eco.settle('1',new Map([['a',0]])).get('a'),{pay:0,bonus:0,back:21});assert.equal(cash('a'),61);assert.ok(!eco.hasPower('1','a','luck'));
  eco.stake('1','a',61);eco.start({guilds:{cache:new Collection()}});eco.stop();assert.equal(cash('a'),61);eco.refund('1','a');assert.equal(cash('a'),61);
});
test('cargos de apostador: o lucro cria e entrega cada um uma vez, troca o anterior e sobe a aposta',async()=>{
  const a=member('a'),b=member('b');give('a',100000);give('b',100000);const profit=(user,n)=>eco.tx(()=>eco.countBet('1',user,n)),name=r=>guild.roles.cache.get(r.id).name;
  refuses(()=>eco.bet('1','a',1001,'heads',a),/até 1000.*Apostador sobe para 5000/);refuses(()=>eco.stake('1','a',30000,a),/até 1000/);
  rolls=[1];eco.bet('1','a',100,'heads',a);assert.equal(eco.betProfit('1','a'),100);now+=6000;rolls=[0];eco.bet('1','a',300,'heads',a);assert.equal(eco.betProfit('1','a'),-200);
  eco.stake('1','a',50,a);eco.settle('1',new Map([['a',100]]));assert.equal(eco.betProfit('1','a'),-150);
  profit('a',50149);assert.equal(await eco.promote(guild,a),null);profit('a',1);profit('b',50000);
  const [x,y]=await Promise.all([eco.promote(guild,a),eco.promote(guild,b)]);assert.equal(name(x),'Apostador');assert.equal(x.id,y.id);assert.ok(a.roles.cache.has(x.id));assert.equal(await eco.promote(guild,a),null);
  now+=6000;eco.stake('1','a',5000,a);eco.refund('1','a');refuses(()=>eco.bet('1','a',5001,'tails',a),/até 5000.*Experiente sobe para 15000/);
  profit('a',150000);const mid=await eco.promote(guild,a);assert.equal(name(mid),'Apostador Experiente');assert.ok(a.roles.cache.has(mid.id)&&!a.roles.cache.has(x.id));refuses(()=>eco.stake('1','a',15001,a),/até 15000/);
  // Quem pula um degrau recebe só o maior.
  profit('b',450000);const top=await eco.promote(guild,b);assert.equal(name(top),'Grande Apostador');assert.deepEqual([...b.roles.cache.keys()],[top.id]);
  refuses(()=>eco.bet('1','b',30001,'heads',b),/30000/);eco.givePower('1','b','luck');const before=cash('b');rolls=[0];eco.bet('1','b',30000,'heads',b);assert.equal(cash('b'),before-19500);
  b.roles.cache.delete(top.id);assert.equal(await eco.promote(guild,b),null);now+=6000;refuses(()=>eco.bet('1','b',5000,'heads',b),/até 1000/);
  for(const seller of [a,null])refuses(()=>eco.addItem(guild,seller,{name:'x',price:5,role:mid.id}),/não podem ser vendidos/);
  const {config}=eco.describe(guild),ids=eco.config('1').gamblerRoles;await eco.configure(guild,structuredClone(config));assert.deepEqual(eco.config('1').gamblerRoles,ids);assert.deepEqual(ids,[x.id,mid.id,top.id]);
  await assert.rejects(eco.configure(guild,{...structuredClone(config),jobs:[{name:'J',roleId:x.id,pay:'fixed',every:'day',amount:5,open:true}]}),/apostador/);
});
test('cargos de apostador: falha ao entregar não derruba o jogo, e a próxima aposta tenta de novo',async()=>{
  const a=member('a');give('a',5000);const ui=new EconomyUI(eco,store),error=console.error;
  assert.doesNotMatch(validate(ui.bank('1',a)),/Lucro em apostas/);eco.tx(()=>eco.countBet('1','a',49000));assert.match(validate(ui.bank('1',a)),/Lucro em apostas: 49\.000 de 50\.000/);eco.tx(()=>eco.countBet('1','a',600000));
  const play=async()=>{now+=6000;const {i,sent}=interaction('slash',a,{commandName:'slots',valor:10});await ui.handle(i);return sent;};
  a.refuse=true;console.error=()=>{};try{assert.equal((await play()).length,1);}finally{console.error=error;}
  a.refuse=false;const sent=await play();assert.equal(sent[1][0],'followUp');assert.match(validate(sent[1][1].components),/Grande Apostador[^]*lucrou 500\.000[^]*até 30\.000/);assert.deepEqual(sent[1][1].allowedMentions,{parse:[],users:['a']});assert.equal((await play()).length,1);
  assert.equal([...guild.roles.cache.values()].filter(r=>r.name==='Grande Apostador').length,1);
});
test('Pé de coelho: o preço salvo antigo sobe uma vez, e o novo não dá lucro garantido',async()=>{
  const price=()=>eco.power('1','luck').price,client={guilds:{cache:new Collection([['1',guild],['2',{}]])}},boot=()=>{eco.start(client);eco.stop();};
  assert.equal(price(),24000);setup({powers:{luck:{on:false,price:300}}});assert.equal(price(),300);boot();assert.equal(price(),24000);assert.equal(eco.power('1','luck').on,false);
  setup({luckRepriced:true,pricesRevised:undefined,dailyRepriced:undefined,powers:{shield:{on:true,price:400},daily:{on:true,price:500},box:{on:true,price:250},luck:{on:true,price:900}}});boot();assert.deepEqual(['shield','daily','box','luck'].map(id=>eco.power('1',id).price),[1000,2000,350,900]);
  setup({luckRepriced:true,pricesRevised:true,itemsRepriced:undefined,powers:{glove:{on:true,price:400},trap:{on:true,price:350}}});boot();assert.deepEqual(['glove','trap'].map(id=>eco.power('1',id).price),[1500,350]);boot();assert.equal(eco.power('1','trap').price,350);
  assert.equal(store.get('2').economy,undefined);
  const config=structuredClone(eco.describe(guild).config);config.powers.luck.price=900;await eco.configure(guild,config);boot();assert.equal(price(),900);
  // Melhor caso: um número na roleta com a maior aposta.
  const bet=30000,L=RULES.luck,gain=(35*bet*(1+L.bonus/100)-36*bet*(1-L.back/100))/37;assert.ok(gain>20000&&gain<POWERS.luck.price,String(gain));
});
test('itens novos: luva, armadilha, seguro e refresh',()=>{
  setup({jobs:[job('l','thief',{canRob:true,amount:1,every:'day'})]});const t=member('t','thief'),v=member('v');give('t',10000);give('v',10000);const buy=(m,id)=>eco.buyPower('1',m.id,id,POWERS[id].price,m);
  refuses(()=>buy(v,'glove'),/profissão que rouba/);buy(t,'glove');refuses(()=>buy(t,'glove'),/já tem/);
  give('t',10000);give('v',10000);rolls=[94,25];let r=eco.rob('1',t,'v');assert.ok(r.won&&r.glove);assert.equal(r.amount,2000);assert.ok(!eco.hasPower('1','t','glove'));now+=4*HOUR;
  rolls=[50];assert.equal(eco.rob('1',t,'v').won,false);now+=4*HOUR;
  give('t',10000);give('v',10000);buy(v,'trap');const before=cash('v');rolls=[99];r=eco.rob('1',t,'v');assert.deepEqual([r.won,r.trapped,r.amount,cash('t'),cash('v')-before],[false,true,1500,8500,1500]);assert.ok(!eco.hasPower('1','v','trap'));
  give('v',5000);buy(v,'insurance');give('v',5000);assert.match(validate(new EconomyUI(eco,store).bag('1',v)),/próximas 3 bombas/);for(let n=0;n<3;n++)assert.deepEqual(eco.bomb('1','v'),{lost:0,insured:true});assert.equal(cash('v'),5000);assert.deepEqual(eco.bomb('1','v'),{lost:250,insured:false});
  const ui=new EconomyUI(eco,store);assert.match(ui.powerResult('1',{id:'insurance'}),/próximas 3 bombas/);assert.match(ui.powerResult('1',{id:'trap'}),/próxima tentativa/);
  const first=eco.missions('1','v').list,run=()=>{for(const m of eco.missions('1','v').list)eco.tx(()=>{const w=eco.wallet('1','v');for(let i=0;i<m.goal;i++)eco.advance(w,m.kind);eco.save(w);});};
  const worth=list=>list.reduce((n,m)=>n+m.reward,RULES.missions.bonus);
  give('v',0);run();assert.equal(cash('v'),worth(first));refuses(()=>eco.refreshMissions('1','v'),/não tem Refresh/);
  // Três na semana, guardados, e os três podem ser usados no mesmo dia.
  give('v',9000);for(let n=0;n<3;n++)buy(v,'refresh');assert.equal(cash('v'),6000);assert.equal(eco.held('1','v','refresh'),3);assert.deepEqual(eco.missions('1','v').list.map(m=>m.kind),first.map(m=>m.kind));refuses(()=>buy(v,'refresh'),/já comprou 3/);
  assert.match(validate(ui.bag('1',v)),/3 de 3 guardados/);validate(ui.missions('1',v));assert.match(JSON.stringify(ui.missions('1',v)),/Usar Refresh \(3\)/);
  let last=first;for(let n=0;n<3;n++){
    eco.refreshMissions('1','v');const {list}=eco.missions('1','v');assert.ok(list.every(m=>m.progress===0));
    for(let k=0;k<2;k++)assert.notEqual(list[k].goal,last[k].goal);assert.ok(['deposit','bet'].includes(list[2].kind)&&list[2].kind!==last[2].kind);
    give('v',0);run();assert.equal(cash('v'),worth(list));last=list;
  }
  assert.equal(eco.held('1','v','refresh'),0);assert.doesNotMatch(JSON.stringify(ui.missions('1',v)),/Usar Refresh/);assert.deepEqual(eco.missions('1','t').list.map(m=>m.kind),first.map(m=>m.kind));
  eco.givePower('1','v','refresh');refuses(()=>eco.refreshMissions('1','v'),/já usou 3/);assert.equal(eco.held('1','v','refresh'),1);now+=7*DAY;eco.refreshMissions('1','v');assert.equal(eco.held('1','v','refresh'),0);
});
test('botão do Refresh troca as missões de quem clicou',async()=>{
  const a=member('a'),ui=new EconomyUI(eco,store),press=async()=>{const x=interaction('button',a,{customId:'eco:refresh'});await ui.handle(x.i);return x.sent[0][1];};
  eco.givePower('1','a','refresh');const before=eco.missions('1','a').list;assert.match(validate((await press()).components),/Missões trocadas/);assert.notDeepEqual(eco.missions('1','a').list,before);assert.equal(eco.held('1','a','refresh'),0);
  assert.match(JSON.stringify(await press()),/não tem Refresh/);
});
test('limites dos poderes: por semana, junto e na caixa',()=>{
  setup({jobs:[job('l','thief',{canRob:true})]});const m=member('m','thief'),buy=id=>{give('m',90000);return eco.buyPower('1','m',id,POWERS[id].price,m);};
  const shelf=id=>[0,1].flatMap(p=>new EconomyUI(eco,store).shop('1',m,'powers',p)).flatMap(flat).find(c=>c.type===9&&c.components[0].content.includes(POWER_TEXT[id][1]));
  // A semana vira na segunda, 29 de dezembro de 2025, à meia-noite de Brasília.
  const monday=Date.parse('2025-12-29T03:00:00Z');now=monday-3*DAY;
  for(const id of ['bomb','xp','shield','overtime']){
    const {ms,hold,week}=POWERS[id],start=now;for(let n=0;n<hold;n++)buy(id);refuses(()=>buy(id),/já juntou o máximo/);assert.equal(shelf(id).accessory.disabled,true);
    now+=ms;assert.equal(shelf(id).accessory.disabled,false);assert.match(shelf(id).components[0].content,new RegExp('semana: '+hold+' de '+week));
    for(let n=hold;n<week;n++){eco.dropPower('1','m',id);buy(id);}
    eco.dropPower('1','m',id);refuses(()=>buy(id),new RegExp('já comprou '+week+' nesta semana. Compre de novo <t:'+monday/1000+':R>'));now=start;
  }
  for(let n=0;n<5;n++){buy('glove');eco.dropPower('1','m','glove');}refuses(()=>buy('glove'),/já comprou 5/);
  // Quem já tinha mais fica com o que tem, e a caixa não passa do máximo.
  for(const id of ['bomb','xp','shield'])eco.dropPower('1','m',id);
  for(let n=0;n<5;n++)eco.givePower('1','m','shield');const kept=eco.powerUntil('1','m','shield');
  rolls=[0,49,1];assert.equal(buy('box').power,'xp');assert.equal(eco.powerUntil('1','m','shield'),kept);
  for(let n=0;n<3;n++){eco.givePower('1','m','bomb');eco.givePower('1','m','xp');}rolls=[0,49,120];assert.deepEqual([buy('box')].map(r=>[r.prize,r.coins])[0],['coins',120]);
  now=monday-1;refuses(()=>buy('glove'),/já comprou 5/);now=monday;buy('glove');
  for(let n=0;n<9;n++)buy('daily');for(const id of ['trap','insurance','luck']){buy(id);refuses(()=>buy(id),/já tem esse item/);}
});
// Trocas
const loot=(user,extra)=>{const x={seller:null,name:'Espada',description:'',price:1000,...extra};return 'i:'+eco.sql('INSERT INTO inventory(guild,user,seller,name,description,bought,price) VALUES(?,?,?,?,?,?,?)').run('1',user,x.seller,x.name,x.description,now,x.price).lastInsertRowid;};
const everything=()=>JSON.stringify(['wallet','inventory','power','charge','rare','weekly','counted'].map(t=>eco.sql('SELECT * FROM '+t+' ORDER BY rowid').all()));
const holds=user=>eco.inventory('1',user).map(x=>x.name);
const fetcher=async id=>members.get(id);
const rejects=(p,pattern)=>assert.rejects(p,e=>e instanceof EconomyError&&pattern.test(e.message));
test('troca: só muda de mãos quando os dois confirmam a mesma oferta',async()=>{
  setup({interest:0});old('a');old('b');give('a',5000);give('b',5000);const T=new EconomyUI(eco,store).trades,item=loot('a'),ok=(t,u,rev=t.rev)=>T.confirm(t,u,rev,fetcher);
  const t=T.start('1','a','b');refuses(()=>T.start('1','a','b'),/já abriu/);refuses(()=>T.offerPieces(t,'b',[item]),/não tem mais/);refuses(()=>T.offerCoins(t,'b',5001),/só tem/);refuses(()=>T.offerCoins(t,'b',-1),/valor inteiro/);
  T.offerPieces(t,'a',[item]);await rejects(ok(t,'a'),/Os dois precisam oferecer/);T.offerCoins(t,'b',900);const start=everything();
  // Confirmar duas vezes sozinho não fecha, e mudar a oferta derruba a confirmação do outro e o botão antigo.
  assert.equal(await ok(t,'a'),false);assert.equal(await ok(t,'a'),false);assert.equal(everything(),start);
  const stale=t.rev;T.offerCoins(t,'b',1);assert.ok(t.sides.every(s=>!s.ok));await rejects(ok(t,'a',stale),/A oferta mudou/);T.offerCoins(t,'b',900);
  await ok(t,'b');assert.equal(everything(),start);assert.equal(await ok(t,'a'),true);
  assert.deepEqual([cash('a'),cash('b'),holds('a'),holds('b')],[5900,4100,[],['Espada']]);refuses(()=>T.live(t),/acabou/);assert.equal(T.open.size,0);
});
test('troca: quem gasta, usa ou perde o que ofereceu não leva o outro ao prejuízo',async()=>{
  setup({interest:0});const a=old('a'),b=old('b');give('a',5000);give('b',5000);const T=new EconomyUI(eco,store).trades,ok=(t,u)=>T.confirm(t,u,t.rev,fetcher);
  let item=loot('a'),t=T.start('1','a','b');T.offerPieces(t,'a',[item]);T.offerCoins(t,'b',900);await ok(t,'a');eco.useItem('1','a',Number(item.slice(2)));await rejects(ok(t,'b'),/A oferta de <@a> mudou/);
  assert.deepEqual([cash('a'),cash('b'),t.sides[0].pieces.length,t.sides[0].ok,t.state],[5000,5000,0,false,'open']);
  T.offerPieces(t,'a',[item=loot('a')]);await ok(t,'b');give('b',100);await rejects(ok(t,'a'),/não tem mais os mimos/);assert.deepEqual([cash('a'),cash('b'),holds('a')],[5000,100,['Espada']]);assert.equal(t.sides[1].coins,100);
  // Um uso do seguro gasto no meio também conta como mudança.
  give('b',5000);eco.givePower('1','a','insurance');T.offerPieces(t,'a',['p:insurance:0']);T.offerCoins(t,'b',500);await ok(t,'b');eco.bomb('1','a');await rejects(ok(t,'a'),/mudou/);
  assert.equal(t.sides[0].pieces[0].uses,2);await ok(t,'a');assert.equal(await ok(t,'b'),true);assert.equal(eco.usesLeft('1','b','insurance'),2);assert.ok(!eco.hasPower('1','a','insurance'));
  // Saiu do servidor, economia desligada ou duas confirmações ao mesmo tempo.
  t=T.start('1','a','b');T.offerPieces(t,'a',[item]);T.offerCoins(t,'b',10);const before=everything();setup({enabled:false});await rejects(ok(t,'a'),/desligada/);setup({enabled:true});assert.equal(everything(),before);
  await ok(t,'a');const both=await Promise.allSettled([ok(t,'b'),ok(t,'b')]);assert.equal(both.filter(x=>x.status==='fulfilled').length,1);assert.deepEqual([holds('a'),holds('b')],[[],['Espada']]);
  assert.ok(a&&b);
});
test('troca: respeita os limites de compra e de guardar, e só ladrão recebe a Luva',async()=>{
  setup({interest:0,jobs:[job('l','thief',{canRob:true,amount:1,every:'day'})]});old('a','thief');old('b');old('c','thief');for(const u of ['a','b','c'])give(u,90000);const T=new EconomyUI(eco,store).trades;
  const deal=async(x,y,keysX,coinsY,keysY=[])=>{const t=T.start('1',x,y);try{T.offerPieces(t,x,keysX);T.offerCoins(t,y,coinsY);T.offerPieces(t,y,keysY);await T.confirm(t,x,t.rev,fetcher);return await T.confirm(t,y,t.rev,fetcher);}finally{T.close(t,'cancelled');}};
  eco.givePower('1','a','glove');await rejects(deal('a','b',['p:glove:0'],10),/Luva de ladrão/);assert.ok(eco.hasPower('1','a','glove'));
  for(let n=0;n<4;n++)eco.countWeekly('1','c','buy:glove');assert.equal(await deal('a','c',['p:glove:0'],10),true);eco.takePower('1','c','glove');eco.givePower('1','a','glove');await rejects(deal('a','c',['p:glove:0'],10),/passa do que <@c>/);
  // Três Refresh por semana, somando os comprados e os recebidos.
  for(let n=0;n<3;n++)eco.givePower('1','a','refresh');eco.buyPower('1','b','refresh',1000,member('b'));Object.assign(member('b'),old('b'));old('b');
  await rejects(deal('a','b',['p:refresh:0','p:refresh:1','p:refresh:2'],10),/passa do que <@b>/);assert.deepEqual([eco.held('1','a','refresh'),eco.held('1','b','refresh')],[3,1]);
  assert.equal(await deal('a','b',['p:refresh:0','p:refresh:1'],10),true);assert.deepEqual([eco.held('1','a','refresh'),eco.held('1','b','refresh')],[1,3]);
  // Trocar um item por outro igual não esbarra no limite de guardar um.
  eco.givePower('1','a','trap');eco.givePower('1','b','trap');assert.equal(await deal('a','b',['p:trap:0'],0,['p:trap:0']),true);assert.ok(eco.hasPower('1','a','trap')&&eco.hasPower('1','b','trap'));
});
test('troca de missão: só a rara, uma vez, do zero, com a vaga guardada',async()=>{
  setup({privileged:ALL,interest:0,messageMax:0});for(const u of ['a','b','c','d']){old(u);give(u,90000);}const T=new EconomyUI(eco,store).trades,S=eco.special;
  const put=(u,job,progress=300)=>eco.sql('INSERT OR REPLACE INTO rare(guild,user,job,kind,goal,progress,until,sold) VALUES(?,?,?,?,400,?,?,0)').run('1',u,job,'messages',progress,now+HOUR);
  const sell=async(x,y,coins=50000)=>{const t=T.start('1',x,y);try{T.offerPieces(t,x,['m']);T.offerCoins(t,y,coins);await T.confirm(t,x,t.rev,fetcher);return await T.confirm(t,y,t.rev,fetcher);}finally{T.close(t,'cancelled');}};
  for(const job of ['bitcoin','boss']){put('a',job);assert.ok(!T.stock('1','a').some(p=>p.kind==='mission'));await rejects(sell('a','b'),/não tem mais/);}
  put('a','tycoon');hire('b','star');await rejects(sell('a','b'),/já tem um emprego privilegiado/);S.release('1','b');put('b','star');await rejects(sell('a','b'),/em andamento/);eco.sql("DELETE FROM rare WHERE user='b'").run();
  members.get('b').joinedTimestamp=now-DAY;await rejects(sell('a','b'),/recente demais/);members.get('b').joinedTimestamp=now-60*DAY;assert.equal(S.rare('1','a').progress,300);
  hire('x','tycoon');assert.equal(await sell('a','b'),true);assert.deepEqual([cash('a'),cash('b'),S.rare('1','a')],[140000,40000,null]);const got=S.rare('1','b');assert.deepEqual([got.job,got.progress,got.until,got.sold],['tycoon',0,now+DAY,1]);
  await rejects(sell('b','c',10),/não tem mais/);
  // A última vaga é de quem comprou: ninguém mais recebe a missão, e quem termina antes não a ocupa.
  assert.ok(!S.available('1').includes('tycoon'));put('c','tycoon',399);eco.tx(()=>{const w=eco.wallet('1','c');S.step(w,'messages');eco.save(w);});assert.equal(S.row('1','c'),undefined);
  put('d','tycoon');await rejects(sell('d','a',10),/não pode ser trocada agora/);
  eco.sql("UPDATE rare SET progress=399 WHERE user='b'").run();eco.tx(()=>{const w=eco.wallet('1','b');S.step(w,'messages');eco.save(w);});assert.equal(S.row('1','b').job,'tycoon');
});
test('limite semanal entre membros: 100 mil enviados e 150 mil recebidos, em /pay, trocas e mercadores',async()=>{
  setup({interest:0});old('a');old('b');old('c');const s=member('s','merc');for(const u of ['a','b','c'])give(u,900000);const T=new EconomyUI(eco,store).trades;
  eco.pay('1','a','b',60000);const t=T.start('1','a','b');T.offerCoins(t,'a',40001);T.offerPieces(t,'b',[loot('b')]);await rejects(T.confirm(t,'a',t.rev,fetcher),/mandar mais 40000/);T.offerCoins(t,'a',40000);await T.confirm(t,'a',t.rev,fetcher);assert.equal(await T.confirm(t,'b',t.rev,fetcher),true);
  refuses(()=>eco.pay('1','a','c',1),/<@a> só pode mandar mais 0/);refuses(()=>eco.pay('1','c','b',50001),/<@b> só pode receber mais 50000/);eco.pay('1','c','b',50000);
  refuses(()=>eco.addItem(guild,s,{name:'Doação',price:500001}),/500000/);const id=eco.addItem(guild,s,{name:'Quadro',price:50001});await rejects(eco.buyItem(guild,members.get('c'),id,50001),/mandar mais 50000/);await rejects(eco.buyItem(guild,members.get('a'),id,50001),/mandar mais 0/);
  const left=cash('c');assert.equal(left,850000);now+=7*DAY;await eco.buyItem(guild,members.get('c'),id,50001);assert.equal(eco.inventory('1','c')[0].price,50001);assert.equal(eco.weekly('1','s','pay:received'),50001);
});
test('Líder do Bitcoin: cada mimo rende uma vez, e dar voltas com o dinheiro não gera nada',async()=>{
  setup({privileged:ALL,interest:0});for(const id of ['h','a','b','c'])member(id);hire('h','bitcoin');const flow=()=>eco.sql("SELECT coalesce(sum(amount),0) n FROM flow WHERE job='bitcoin'").get().n;
  give('a',5000);eco.deposit('1','a',5000);assert.equal(flow(),5000);for(let n=0;n<5;n++){eco.withdraw('1','a',5000);eco.deposit('1','a',5000);}assert.equal(flow(),5000);
  eco.withdraw('1','a',5000);for(let n=0;n<5;n++){eco.pay('1','a','b',5000);eco.deposit('1','b',5000);eco.withdraw('1','b',5000);eco.pay('1','b','a',5000);}assert.equal(flow(),5000);
  // Em roda de três, e perdendo e ganhando de volta em apostas.
  for(let n=0;n<3;n++){eco.pay('1','a','b',5000);eco.pay('1','b','c',5000);eco.pay('1','c','a',5000);}assert.equal(flow(),5000);
  for(let n=0;n<4;n++){now+=6000;rolls=[1];eco.bet('1','a',1000,'heads');now+=6000;rolls=[0];eco.bet('1','a',1000,'heads');rolls=[];const all=cash('a');eco.deposit('1','a','all');eco.withdraw('1','a',Math.min(all,5000));}
  assert.ok(flow()<=6000,String(flow()));
  // Dinheiro novo rende 20%, cada pessoa gera no máximo 7.500 por dia, e o próprio dono não gera nada para si.
  const at=()=>{now+=DAY;const before=cash('h');eco.special.payday('1');return cash('h')-before;};at();
  give('c',1000);eco.pay('1','c','b',1000);assert.equal(at(),35200);give('d',90000);eco.pay('1','d','b',90000);assert.equal(at(),42500);eco.pay('1','h','a',5000);assert.equal(at(),35000);
});
test('telas da troca: oferta pelo menu e pelo formulário, aviso de prejuízo, e terceiros não mexem',async()=>{
  setup({privileged:ALL,interest:0});const a=old('a'),b=old('b'),c=old('c'),ui=new EconomyUI(eco,store);give('a',90000);give('b',90000);eco.givePower('1','a','glove');const item=loot('a',{name:'*Espada*',description:'corta'});
  eco.sql('INSERT INTO rare(guild,user,job,kind,goal,progress,until) VALUES(?,?,?,?,400,3,?)').run('1','a','tycoon','messages',now+DAY);
  const main=interaction('slash',a,{commandName:'trocar',user:{id:'b'}});await ui.handle(main.i);const [trade]=ui.trades.open.values();clearTimeout(trade.timer);assert.deepEqual(main.sent[0][1].allowedMentions.users,['b']);assert.equal(main.sent[0][1].flags&64,0);validate(main.sent[0][1].components);
  const screen=()=>main.sent.at(-1)[1].components,id=action=>screen().flatMap(flat).find(x=>x.custom_id?.includes(':'+action))?.custom_id;
  const press=async(m,customId,extra={},kind='button')=>{const x=interaction(kind,m,{customId,...extra});await ui.handle(x.i);await trade.queue;return x.sent;};
  assert.match(validate((await press(c,id('itens')))[0][1].components),/outras duas pessoas/);await rejectsScreen(press(b,id('itens')),/não tem nada guardado/);
  const pick=(await press(a,id('itens')))[0][1];assert.equal(pick.flags&64,64);const menu=pick.components.flatMap(flat).find(x=>x.type===3);assert.deepEqual(menu.options.map(o=>[o.label,o.description]),[['Missão rara','sugerido: a partir de 50.000'],['Luva de ladrão','sugerido: a partir de 1.200'],['*Espada*','sugerido: a partir de 800']]);
  await press(a,menu.custom_id,{values:['m',item]});assert.equal((await press(b,id('mimos')))[0][0],'modal');await press(b,id('mimos'),{fields:{getTextInputValue:()=>'10.000'}},'modal');
  let view=validate(screen());assert.match(view,/último andar[^]*400 mensagens[^]*sugerido: a partir de 50\.000/);assert.match(view,/Atenção, <@a>/);assert.doesNotMatch(view,/Empresário|Atenção, <@b>/);
  await press(b,id('mimos'),{fields:{getTextInputValue:()=>'51.000'}},'modal');assert.doesNotMatch(validate(screen()),/Atenção/);
  await press(a,id('ok'));assert.match(validate(screen()),/<@a> oferece[^\n]*Confirmou/);await press(b,id('ok'));assert.match(validate(screen()),/Troca feita/);assert.ok(!id('ok'));assert.deepEqual([cash('a'),cash('b'),holds('b')],[141000,39000,['*Espada*']]);
  assert.match(validate((await press(b,'eco:troca:'+trade.id+':cancelar'))[0][1].components),/já acabou/);
  // Seis itens compridos de cada lado cabem na mensagem.
  const t=ui.trades.start('1','a','b');for(const u of ['a','b'])ui.trades.offerPieces(t,u,Array.from({length:6},()=>loot(u,{name:'_'.repeat(60),description:'*'.repeat(200)})));assert.ok(validate(ui.trades.view(t)));assert.ok(ADVICE<1);
});
const rejectsScreen=async(sent,pattern)=>assert.match(validate((await sent)[0][1].components),pattern);
test('/demitir: confirma antes, vence em um minuto, e libera a vaga e as missões',async()=>{
  setup({privileged:ALL,interest:0,messageMax:0,jobs:[job('p','work')]});const a=old('a','work'),ui=new EconomyUI(eco,store);hire('a','tycoon');await eco.sweep(client());const role=eco.config('1').privileged.tycoon.roleId;assert.ok(a.roles.cache.has(role));
  const run=async(kind,data)=>{const x=interaction(kind,a,data);await ui.handle(x.i);for(const timer of ui.resigning.values())clearTimeout(timer);return x.sent;},buttons=p=>p.components.flatMap(flat).filter(x=>x.type===2);
  // Uma missão nova não aparece para quem já tem um emprego desses.
  now+=DAY;rolls=[];talk(a);assert.equal(eco.special.rare('1','a'),null);
  let [[,p]]=await run('slash',{commandName:'demitir'});assert.equal(p.flags&64,64);const menu=p.components.flatMap(flat).find(x=>x.type===3);assert.deepEqual(menu.options.map(o=>o.label),['Empresário','p']);
  [[,p]]=await run('button',{customId:menu.custom_id,values:['p:tycoon']});assert.match(validate(p.components),/Empresário[^]*Não dá para desfazer/);const [yes,no]=buttons(p);assert.equal(yes.style,4);assert.ok(eco.special.row('1','a'));
  await run('button',{customId:no.custom_id});assert.ok(eco.special.row('1','a'));now+=61000;assert.match(validate((await run('button',{customId:yes.custom_id}))[0][1].components),/O tempo acabou/);assert.ok(eco.special.row('1','a')&&a.roles.cache.has(role));
  [[,p]]=await run('button',{customId:menu.custom_id,values:['p:tycoon']});assert.match(validate((await run('button',{customId:buttons(p)[0].custom_id}))[0][1].components),/Você se demitiu/);assert.equal(eco.special.row('1','a'),undefined);assert.ok(!a.roles.cache.has(role));
  now+=DAY;rolls=[1996,0];talk(a);assert.ok(eco.special.rare('1','a'));rolls=[];
  [[,p]]=await run('slash',{commandName:'demitir'});await run('button',{customId:buttons(p)[0].custom_id});assert.ok(!a.roles.cache.has('work'));assert.match(validate((await run('slash',{commandName:'demitir'}))[0][1].components),/não tem nenhum emprego/);
});
test('limite de salário: 5.000 por dia somando os empregos, também nos que já existiam',()=>{
  const earn=(jobs,time,...roles)=>{setup({jobs,interest:0});const m=member('a',...roles);give('a',0);eco.sql('DELETE FROM paycheck').run();eco.account('1','a',m);now+=time;return eco.account('1','a',m).cash;};
  assert.equal(earn([job('p','work',{amount:10000})],DAY,'work'),208*24);assert.equal(earn([job('p','work',{amount:10000,every:'day'})],DAY,'work'),5000);
  const two=[job('p','work',{amount:208}),job('q','vip',{every:'day',amount:5000})],both=earn(two,DAY,'work','vip');assert.ok(both<=5000&&both>=4990,String(both));
  // Recebendo de hora em hora, o limite é o mesmo.
  setup({jobs:two});const m=member('a','work','vip');give('a',0);eco.sql('DELETE FROM paycheck').run();eco.account('1','a',m);for(let n=0;n<24;n++){now+=HOUR;eco.account('1','a',m);}assert.ok(cash('a')<=5000&&cash('a')>4950,String(cash('a')));
  assert.equal(eco.config('1').jobs[0].amount,208);
  // Um emprego pequeno ao lado de um grande continua rendendo.
  const small=earn([job('p','work',{amount:1}),job('q','vip',{every:'day',amount:5000})],DAY,'work','vip');assert.ok(small>=4990&&small<=5000);
});
// Empregos privilegiados
const ALL=Object.fromEntries(Object.keys(JOBS).map(id=>[id,{on:true,roleId:null}]));
const old=(id,...roles)=>Object.assign(member(id,...roles),{joinedTimestamp:now-60*DAY,user:{id,bot:false,createdTimestamp:now-400*DAY}});
const hire=(user,job)=>eco.sql('INSERT INTO privileged(guild,user,job,day,low) VALUES(?,?,?,?,?)').run('1',user,job,dayOf(now),eco.wallet('1',user).cash+eco.wallet('1',user).bank);
const talk=m=>eco.message({guild,channelId:'ch',author:m.user,member:m});
const client=()=>({guilds:{cache:new Collection([['1',guild]])}});
test('privilegiados: desligados no começo, e cada raridade de missão sai na sua chance, só para contas antigas',()=>{
  const a=old('a'),rare=u=>eco.special.rare('1',u);
  rolls=[1,1999];talk(a);assert.equal(rare('a'),null);assert.deepEqual(eco.special.active('1'),[]);rolls=[];
  setup({privileged:ALL,interest:0});now+=DAY;
  const fresh=member('n');fresh.joinedTimestamp=now-DAY;fresh.user.createdTimestamp=now-400*DAY;rolls=[1];talk(fresh);assert.equal(rare('n'),null);
  rolls=[1,1992,0,0];talk(a);assert.equal(rare('a'),null);assert.equal(rolls.length,0);now+=6000;talk(a);assert.equal(rare('a'),null);
  now+=DAY;rolls=[1,0,1996,0];talk(a);assert.equal(rare('a').job,'tycoon');assert.equal(rare('a').progress,1);
  now+=DAY+1;assert.equal(rare('a'),null);
  // A cada 2.000 sorteios: 1 lendária, 2 épicas e 4 raras.
  const drawn=v=>{eco.sql('DELETE FROM rare').run();now+=DAY;rolls=[1,v,...v<1993?[0,0]:[0]];talk(a);const x=rare('a');return x&&JOBS[x.job].tier;};
  assert.deepEqual([1999,1998,1997,1996,1993,1992].map(drawn),['legendary','epic','epic','rare','rare',null]);assert.equal(DRAWS,2000);
  // O Radar dobra as três.
  eco.givePower('1','a','radar');assert.deepEqual([1999,1998,1997,1994,1993,1986,1985].map(v=>{eco.sql('DELETE FROM rare').run();now+=DAY;rolls=[1,v,0,0];talk(a);const x=rare('a');return x&&JOBS[x.job].tier;}),['legendary','legendary','epic','epic','rare','rare',null]);eco.takePower('1','a','radar');rolls=[];eco.sql('DELETE FROM rare').run();
  assert.deepEqual(Object.keys(JOBS).filter(id=>JOBS[id].tier!=='rare'),['bitcoin','banker','boss','casino']);for(const j of Object.values(JOBS))assert.ok((j.take||j.times?j.base+j.cap:j.cap||j.base)<=TIERS[j.tier].cap);
  // Bombas desligadas, loja vazia e vagas cheias tiram o emprego do sorteio.
  const can=()=>eco.special.available('1');assert.ok(!can().includes('bombs'));store.set('1',{...store.get('1'),enabled:true,channelIds:['c']});assert.ok(can().includes('bombs'));
  setup({messageMax:0,voice:0});assert.ok(!can().includes('star'));setup({messageMax:3});assert.ok(can().includes('star'));
  setup({powers:Object.fromEntries(Object.keys(POWERS).map(id=>[id,{on:false,price:9}]))});assert.ok(!can().includes('magnate'));
  hire('x','banker');assert.ok(can().includes('banker'));hire('y','banker');assert.ok(!can().includes('banker'));
});
test('missão rara: destaque, cargo entregue, prêmio para quem chega tarde e vaga liberada',async()=>{
  setup({privileged:ALL,interest:0,messageMax:0});const ui=new EconomyUI(eco,store),sent=[],a=old('a'),b=old('b');guild.channels.cache.set('ch',{send:async p=>{sent.push(p);}});
  rolls=[1996,0];talk(a);await eco.sweep(client());assert.match(validate(sent[0].components),/apareceu para você: \*\*Missão rara[^]*último andar/);for(const c of [sent[0].components,ui.missions('1',a)])assert.doesNotMatch(validate(c),/Empresário|20\.000/);assert.deepEqual(sent[0].allowedMentions.users,['a']);
  const view=ui.missions('1',a);assert.equal(view.length,2);assert.notEqual(view[0].accent_color,view[1].accent_color);assert.match(validate(view),/^# [^]*Missão rara[^]*400 mensagens[^]*1 \/ 400[^]*último andar[^]*Missões de hoje/);assert.equal(ui.missions('1',b).length,1);
  const finish=m=>{eco.sql('INSERT OR REPLACE INTO rare(guild,user,job,kind,goal,progress,until) VALUES(?,?,?,?,400,399,?)').run('1',m.id,'tycoon','messages',now+DAY);now+=6000;talk(m);};
  a.refuse=true;const error=console.error;console.error=()=>{};finish(a);await eco.sweep(client());console.error=error;assert.ok(eco.special.is('1','a','tycoon'));a.refuse=false;
  await eco.sweep(client());const role=eco.config('1').privileged.tycoon.roleId;assert.ok(a.roles.cache.has(role));assert.match(validate(sent.at(-1).components),/completou a \*\*Missão rara\*\* e agora é/);
  assert.match(validate(ui.privileged('1',a)),/Empresário\*\*[^]*Vagas livres: 1 de 2/);
  hire('x','tycoon');member('x').roles.cache.set(role,{});eco.sql("UPDATE privileged SET granted=1 WHERE user='x'").run();const before=cash('b');finish(b);await eco.sweep(client());assert.equal(eco.special.row('1','b'),undefined);assert.ok(cash('b')-before>=LATE_PRIZE);assert.match(validate(sent.at(-1).components),/chegou antes/);assert.doesNotMatch(validate(sent.at(-1).components),/Empresário/);
  assert.deepEqual(TASKS.map(x=>x.kind).sort(),Object.keys(RARE_TEXT).sort());
  // Quem já tem um não recebe outra missão.
  now+=DAY;rolls=[];talk(a);assert.equal(eco.special.rare('1','a'),null);
  members.delete('x');await eco.sweep(client());assert.equal(eco.special.row('1','x'),undefined);
  a.roles.cache.delete(role);await eco.sweep(client());assert.equal(eco.special.row('1','a'),undefined);
});
test('privilegiados: pagamentos na virada do dia, com os limites',async()=>{
  setup({privileged:ALL,interest:0});const ids=['bi','bk','ty','bo','ca','ma','sh','bb','st'],B=Object.fromEntries(Object.entries(JOBS).map(([id,j])=>[id,j.base]));for(const id of ids)member(id);
  give('bk',5000,195000);Object.keys(JOBS).forEach((job,n)=>hire(ids[n],job));const pay=()=>{now+=DAY;const before=ids.map(cash);eco.special.payday('1');return Object.fromEntries(ids.map((id,n)=>[id,cash(id)-before[n]]));};
  let got=pay();assert.deepEqual([got.bk,got.ty,got.sh,got.ca,got.bo],[B.banker+10000,20000,16000,B.casino,B.boss]);eco.special.payday('1');
  // Banqueiro: emprestar dinheiro só para a virada não conta, e há um teto.
  give('bk',1000);give('bk',5000000);got=pay();assert.equal(got.bk,B.banker+50);got=pay();assert.equal(got.bk,75000);
  // Cassino: só o prejuízo do dia, com limite por pessoa, sem a própria aposta e sem mesas entre pessoas.
  const bet=(user,win,amount=1000)=>{now+=6000;rolls=[win?1:0];eco.bet('1',user,amount,'heads');rolls=[];};
  for(const id of ['p','q','ca'])give(id,90000);bet('p',false);bet('p',true);bet('q',false);bet('q',false);bet('ca',false);
  for(const id of ['p','q'])eco.stake('1',id,1000);eco.settle('1',new Map([['p',0],['q',2000]]));got=pay();assert.equal(got.ca,B.casino+400);
  for(let n=0;n<50;n++)bet('p',false);got=pay();assert.equal(got.ca,B.casino+JOBS.casino.each);
  // Magnata: 30% da loja, menos o que devolve mimos e o que é de mercadores.
  give('p',90000);eco.buyPower('1','p','shield',1000);eco.buyPower('1','p','box',350);eco.buyPower('1','p','luck',24000);
  const merc=member('m','merc');eco.addItem(guild,merc,{name:'Troca',price:5000});await eco.buyItem(guild,member('p'),eco.items('1').at(-1).id,5000);
  eco.addItem(guild,null,{name:'Livro',price:500});await eco.buyItem(guild,member('p'),eco.items('1').find(x=>!x.seller).id,500);got=pay();assert.equal(got.ma,B.magnate+450);
  // Rei das Bombas: não perde, e dois dividem o que os outros perderam.
  give('bb',10000);assert.deepEqual(eco.bomb('1','bb'),{lost:0,insured:false});give('p',2000);assert.equal(eco.bomb('1','p').lost,100);got=pay();assert.equal(got.bb,B.bombs+100);
  hire('b2','bombs');give('p',2000);eco.bomb('1','p');got=pay();assert.equal(got.bb,B.bombs+50);
  // Sem a economia ou com o emprego desligado, os dias parados não se acumulam.
  setup({privileged:{...ALL,tycoon:{on:false}}});got=pay();assert.equal(got.ty,0);setup({privileged:ALL});got=pay();assert.equal(got.ty,20000);
  // O garantido de cada raridade passa o da anterior, e nada passa do teto dela.
  const base=tier=>Object.values(JOBS).filter(j=>j.tier===tier).map(j=>j.base);assert.ok(Math.min(...base('legendary'))>Math.max(...base('epic'))&&Math.min(...base('epic'))>Math.max(...base('rare')));
});
test('Chefão, Delegado e Estrela',()=>{
  setup({privileged:ALL,interest:0});const boss=member('b');give('b',0);hire('b','boss');
  const rob=(victim,...r)=>{now+=61*60000;rolls=r;const x=eco.rob('1',boss,victim);rolls=[];return x;};
  now=(dayOf(now)+1)*DAY+3*HOUR;let stolen=0;for(let n=0;n<3;n++){give('v'+n,100000);const r=rob('v'+n,74,25);assert.ok(r.won);assert.equal(r.amount,10000);stolen+=r.amount;}
  assert.equal(stolen,JOBS.boss.cap);give('v9',100000);refuses(()=>rob('v9'),/máximo de hoje/);now+=DAY;assert.equal(rob('v9',75).won,false);
  hire('d','sheriff');give('d',5000);refuses(()=>rob('d'),/Delegado/);refuses(()=>eco.rob('1',member('z'),'v9'),/profissão que rouba/);
  const star=member('s');hire('s','star');rolls=[3];talk(star);assert.equal(cash('s'),30);
  const state=id=>guild.voiceStates.cache.set(id,{channelId:'v',member:members.get(id)||member(id),deaf:false});
  state('s');state('k');eco.voiceMinute(guild);assert.equal(cash('s'),31);state('w');eco.voiceMinute(guild);assert.equal(cash('s'),41);
  setup({voice:100});for(let n=0;n<40;n++)eco.voiceMinute(guild);assert.equal(eco.special.row('1','s').count,JOBS.star.cap);
});
test('site: privilegiados só ligam e desligam, com cargo próprio que não se vende nem vira emprego',async()=>{
  const {config,privileged}=eco.describe(guild);assert.equal(privileged.length,9);assert.ok(Object.values(config.privileged).every(on=>on===false));
  const b=structuredClone(config);b.privileged.banker=true;b.privileged.outro=true;await eco.configure(guild,b);const saved=eco.config('1').privileged;assert.deepEqual(Object.keys(saved),Object.keys(JOBS));
  const role=saved.banker.roleId;assert.equal(guild.roles.cache.get(role).name,'Banqueiro');assert.equal(saved.boss.roleId,undefined);
  refuses(()=>eco.addItem(guild,null,{name:'x',price:5,role}),/não podem ser vendidos/);
  const c=structuredClone(eco.describe(guild).config);c.jobs=[{name:'J',roleId:role,pay:'fixed',every:'day',amount:5,open:true}];await assert.rejects(eco.configure(guild,c),/privilegiados/);
  c.jobs=[];delete c.privileged;await eco.configure(guild,c);assert.equal(eco.config('1').privileged.banker.on,true);
});
test('Hora extra: dobra só o salário que vence nela, com teto, mesmo que a pessoa volte depois',async()=>{
  const client={guilds:{cache:new Collection([['1',guild]])}},a=member('a','work'),start=(amount,extra)=>{setup({jobs:[job('p','work',{amount,...extra})],interest:0});give('a',5000);eco.sql('DELETE FROM paycheck').run();eco.account('1','a',a);};
  refuses(()=>eco.buyPower('1','z','overtime',1200,member('z')),/emprego|só tem/);
  start(10);eco.buyPower('1','a','overtime',1200,a);now+=2*DAY;await eco.sweep(client);assert.equal(eco.account('1','a',a).cash,3800+480+240);assert.equal(eco.powerUntil('1','a','overtime'),0);now+=HOUR;assert.equal(eco.account('1','a',a).cash,3800+480+240+10);
  start(2000,{every:'day'});now+=DAY/2;eco.buyPower('1','a','overtime',1200,a);now+=DAY;assert.equal(eco.account('1','a',a).cash,3800+2000+2000);
  start(10);eco.buyPower('1','a','overtime',1200,a);for(let n=0;n<5;n++){now+=5*HOUR;eco.account('1','a',a);}assert.equal(cash('a'),3800+250+240);
});
test('loteria: bilhetes, sorteio de domingo, divisão, acúmulo e anúncio',async()=>{
  const sent=[],client={guilds:{cache:new Collection([['1',guild]])}},ui=new EconomyUI(eco,store),list=['a','b','c'].map(id=>member(id)),[a,b,c]=list;guild.channels.cache.set('ch',{send:async p=>{sent.push(p);}});for(const m of list)give(m.id,5000);
  const view=()=>eco.lottery('1','a'),at=new Date(view().drawAt);assert.equal(at.getUTCDay(),0);assert.equal(at.getUTCHours(),23);assert.ok(view().drawAt>now&&view().drawAt<=now+7*DAY);
  for(const bad of [[1,2,3,4],[1,2,3,4,4],[1,2,3,4,31],[0,1,2,3,4],[1,2,3,4,NaN]])refuses(()=>eco.buyTicket('1','a',bad,'ch',a),/5 números/);
  eco.buyTicket('1','a',[5,4,3,2,1],'ch',a);eco.buyTicket('1','b',[1,2,3,4,9],'ch',b);eco.buyTicket('1','c',[1,2,3,8,9],'ch',c);eco.buyTicket('1','c',[1,2,3,10,11],'ch',c);assert.equal(view().pot,20400);assert.equal(cash('c'),4800);assert.equal(eco.drawLottery('1'),null);
  // Sai de 1 a 5: um acerta tudo, um acerta quatro e dois bilhetes acertam três.
  now=view().drawAt;refuses(()=>eco.buyTicket('1','a',[1,2,3,4,5],'ch',a),/acontecendo/);rolls=[0,0,0,0,0];await eco.sweep(client);
  assert.deepEqual(list.map(m=>cash(m.id)),[4900+20400-2040-6120,4900+6120,4800+2040]);assert.equal(view().pot,20000);assert.equal(view().tickets.length,0);assert.ok(view().drawAt>now);
  assert.equal(sent.length,1);assert.match(validate(sent[0].components),/acertou 5[^]*acertou 4[^]*acertou 3[^]*prêmio principal/);assert.deepEqual(sent[0].allowedMentions,{parse:[],users:['a','b','c']});assert.match(validate(ui.lottery('1',a)),/Você ganhou/);
  // Ninguém acerta: acumula. Semana sem bilhete: nada acontece.
  eco.buyTicket('1','a',[11,12,13,14,15],'ch',a);now=view().drawAt;rolls=[0,0,0,0,0];await eco.sweep(client);assert.equal(view().pot,20100);assert.match(validate(sent[1].components),/Ninguém ganhou[^]*Próximo prêmio/);
  now+=8*DAY;await eco.sweep(client);assert.equal(sent.length,2);assert.equal(view().pot,20100);assert.ok(view().drawAt>now);
  for(let n=0;n<10;n++)eco.buyTicket('1','b',null,'ch',b);refuses(()=>eco.buyTicket('1','b',null,'ch',b),/10 bilhetes/);assert.equal(new Set(eco.pickNumbers()).size,5);validate(ui.lottery('1',b));
  // Pelos botões.
  const press=async(customId,extra={})=>{const x=interaction('button',a,{customId,channelId:'ch',...extra});await ui.handle(x.i);return x.sent;};
  const type=async value=>{const x=interaction('modal',a,{customId:'eco:ticket',channelId:'ch',fields:{getTextInputValue:()=>value}});await ui.handle(x.i);return x.sent;};assert.equal((await press('eco:ticket'))[0][0],'modal');assert.match(validate((await type('1 2 3'))[0][1].components),/5 números/);
  assert.match(validate((await type('7, 5 6-30 8'))[0][1].components),/Bilhete comprado: `05` `06` `07` `08` `30`/);const opened=await press('eco:lottery');assert.equal(opened[0][0],'reply');assert.equal(opened[0][1].flags&64,64);
});
test('loterias das contas: acesso, prêmios separados e um anúncio só',async()=>{
  const L=RULES.lottery,sent=[],send=name=>({send:async p=>{sent.push([name,p]);}}),client={guilds:{cache:new Collection([['1',guild]])}},ui=new EconomyUI(eco,store),a=member('a'),b=member('b');
  guild.channels.cache.set('ch',send('ch'));guild.channels.cache.set('x',send('x'));
  const own=(id,account)=>{give(id,200000);eco.tx(()=>{const w=eco.wallet('1',id);w.account=account;eco.save(w);});};own('a',4);own('b',1);
  // Quem compra os 10 sozinho recebe na média menos do que paga, em todas.
  const choose=(n,k)=>k?n*choose(n-1,k-1)/k:1,hit=h=>choose(5,h)*choose(25,5-h)/choose(30,5);
  for(const {price,seed} of L.levels)assert.ok(10*(hit(3)*L.shares[3]/100+hit(4)*L.shares[4]/100+hit(5))*(seed+10*price)<10*price*.6);
  refuses(()=>eco.buyTicket('1','b',null,'ch',b,2),/Conta Platinum/);assert.match(validate(ui.lottery('1',b,2)),/abre com a Conta/);assert.match(validate(ui.lottery('1',b)),/Loteria Gold/);assert.match(validate(ui.lottery('1',a)),/Loteria Infinite/);
  // Sai de 1 a 5 em cada uma. O bilhete e o prêmio de uma não mexem na outra.
  for(let n=0;n<5;n++)eco.buyTicket('1','a',n===4?[1,2,3,4,5]:[11,12,13,14,15],'ch',a,n);eco.buyTicket('1','b',[1,2,3,8,9],'x',b,1);
  assert.deepEqual(L.levels.map((_,n)=>eco.lottery('1','a',n).pot),[20100,101000,301500,1005000,2010000]);assert.equal(cash('a'),200000-17100);assert.equal(eco.lottery('1','b',0).tickets.length,0);
  now=eco.lottery('1','a').drawAt;rolls=Array(25).fill(0);await eco.sweep(client);assert.equal(sent.length,1);assert.equal(sent[0][0],'x');
  assert.match(validate(sent[0][1].components),/Loteria Normal[^]*Loteria Gold[^]*<@b> acertou 3[^]*Loteria Platinum[^]*Loteria Black[^]*Loteria Infinite[^]*<@a> acertou 5/);assert.deepEqual(sent[0][1].allowedMentions.users,['b','a']);
  assert.equal(cash('b'),199500+10100);assert.equal(cash('a'),182900+2010000);assert.deepEqual(L.levels.map((_,n)=>eco.lottery('1','a',n).pot),[20100,90900,301500,1005000,2000000]);
  const x=interaction('button',a,{customId:'eco:quick:3',channelId:'ch'});await ui.handle(x.i);assert.match(validate(x.sent[0][1].components),/Loteria Black[^]*Bilhete comprado/);assert.equal(eco.lottery('1','a',3).tickets.length,1);
});
test('ganhos por conta: daily, aposta máxima e envio semanal sobem, sem abrir brecha',()=>{
  const a=member('a'),b=member('b'),level=(id,n)=>eco.tx(()=>{const w=eco.wallet('1',id);w.account=n;eco.save(w);}),avg=RULES.daily.reduce((n,x)=>n+x.chance*(x.min+x.max)/2000,0);give('a',3e6);give('b',3e6);
  const best=[0,1.5,2,3,4];
  for(const n of [0,1,2,3,4]){
    level('a',n);now+=DAY;rolls=[0,300];assert.equal(eco.daily('1','a').amount,300*[1,2,4,6,10][n]);
    refuses(()=>eco.bet('1','a',[1000,1500,2000,3000,5000][n]+1,'heads',a),/Você pode apostar até/);
    if(n<4)refuses(()=>eco.pay('1','a','b',[100000,150000,200000,300000][n]+1),/mandar mais/);
    // Os itens de daily se pagam em menos de seis meses, e o bilhete nunca dá lucro na média, nem para quem recebe numa troca.
    if(n){const item=Object.values(POWERS).find(p=>p.family==='daily'&&p.shop===n);const days=item.price/(avg*RULES.dailyTimes[n]*(best[n]-1));assert.ok(days>100&&days<180,String(days));}
  }
  // O turbinado soma um prêmio da conta grátis.
  eco.givePower('1','a','daily');now+=DAY;rolls=[0,300];assert.equal(eco.daily('1','a').amount,3300);
  // Contas grátis só enchem os primeiros 150.000 do que uma Infinite recebe.
  eco.countWeekly('1','a','pay:received',100000);eco.pay('1','b','a',50000);refuses(()=>eco.pay('1','b','a',1),/contas menores/);refuses(()=>eco.checkTable('1',['a','b'],1000),/contas menores/);
  level('b',4);eco.pay('1','b','a',400000);refuses(()=>eco.pay('1','b','a',100000),/mandar mais 50000/);
  // Cargo de apostador vezes a conta. O Pé de coelho vale só sobre os primeiros 30.000.
  const id='g3';guild.roles.cache.set(id,role(id,'Grande Apostador'));setup({gamblerRoles:[null,null,id]});a.roles.cache.set(id,1);refuses(()=>eco.bet('1','a',150001,'heads',a),/150000/);
  now+=5000;eco.givePower('1','a','luck');rolls=[1];assert.equal(eco.bet('1','a',150000,'heads',a).bonus,15000);now+=5000;eco.givePower('1','a','luck');rolls=[0];assert.equal(eco.bet('1','a',150000,'heads',a).back,10500);
  const gain=(bet,times,chance)=>{const part=Math.min(bet,30000);return chance*(times-1)*(bet+part/2)-(1-chance)*(bet-part*.35);};for(const bet of [30000,90000,150000])for(const [times,chance] of [[2,.5],[36,1/37],[20,1/216]])assert.ok(gain(bet,times,chance)<POWERS.luck.price);
});
test('roubo de carteira cheia: 2%, multa maior, e limites do dia para a vítima e para o ladrão',()=>{
  setup({interest:0,jobs:[job('l','thief',{canRob:true,every:'day'})]});const ts=['t','u','x','y','z','w'].map(id=>member(id,'thief')),[t,u]=ts;for(const m of ts)give(m.id,0);
  const rob=(thief,to,...r)=>{now+=4*HOUR;rolls=r;const x=eco.rob('1',thief,to);rolls=[];return x;};now=(dayOf(now)+1)*DAY+3*HOUR;
  give('v',40000);assert.equal(rob(t,'v',0,25).amount,1000);give('v',100000);assert.equal(rob(t,'v',0,10).amount,2000);
  now=(dayOf(now)+1)*DAY+3*HOUR;give('v',3e6);assert.equal(rob(t,'v',0,10).amount,30000);give('o',3e6);now+=HOUR;refuses(()=>rob(t,'o',0,10),/Você já roubou o máximo/);
  // Bomba e roubo dividem os mesmos 60.000.
  assert.equal(eco.bomb('1','v').lost,30000);refuses(()=>rob(u,'v',0,10),/já perdeu o máximo/);
  now=(dayOf(now)+1)*DAY+3*HOUR;give('v',3e6);eco.givePower('1','v','seguranca');assert.equal(rob(u,'v',0,10).amount,7500);
  // Escudo cobre 2.000; Luva leva até 10.000; quem falha paga metade, e a vítima só fica com a multa comum.
  give('p',3e6);eco.givePower('1','p','shield');assert.equal(rob(ts[2],'p',0,10).amount,28000);give('q',100000);eco.givePower('1','q','shield');refuses(()=>rob(ts[3],'q'),/Escudo/);
  give('r',3e6);eco.givePower('1','y','glove');assert.equal(rob(ts[3],'r',94,10).amount,10000);
  now=(dayOf(now)+1)*DAY+3*HOUR;give('s',3e6);give('z',100000);let r=rob(ts[4],'s',99);assert.deepEqual([r.amount,r.got,cash('z'),cash('s')],[15000,500,85000,3000500]);
  eco.givePower('1','s','trap');r=rob(ts[4],'s',99);assert.deepEqual([r.amount,r.got,r.trapped],[45000,1500,true]);
});
test('loteria antiga: vira a normal, com os bilhetes e o prêmio guardados',()=>{
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'loteria-')),'e.sqlite'),{DatabaseSync}=require('node:sqlite'),old=new DatabaseSync(file);
  old.exec(`CREATE TABLE lottery(guild TEXT PRIMARY KEY,pot INTEGER NOT NULL,draw_at INTEGER NOT NULL,channel TEXT,last TEXT);
    CREATE TABLE ticket(id INTEGER PRIMARY KEY AUTOINCREMENT,guild TEXT NOT NULL,user TEXT NOT NULL,numbers TEXT NOT NULL);
    INSERT INTO lottery VALUES('1',5300,${now+DAY},'ch',NULL),('2',48000,${now+DAY},'ch',NULL);INSERT INTO ticket(guild,user,numbers) VALUES('1','a','[1,2,3,4,5]');`);old.close();
  for(let n=0;n<2;n++){const e=new Economy(store,file,{clock:()=>now});assert.equal(e.lottery('1','a').pot,20000);assert.deepEqual(e.lottery('1','a').tickets,[[1,2,3,4,5]]);assert.equal(e.lottery('1','a').drawAt,now+DAY);assert.equal(e.lottery('2','a').pot,48000);e.close();}
});
test('21: pontos, ás, e 21 de primeira',()=>{
  const {points,natural,strength,deck}=require('../src/cards');
  assert.equal(points([12,12+13]),12);assert.equal(points([12,11]),21);assert.equal(points([12,11,10]),21);assert.equal(points([9,10,0]),22);
  assert.ok(natural([12,8]));assert.ok(!natural([5,5+13,5+26]));assert.ok(strength([12,8])>strength([5,18,31]));assert.equal(strength([9,10,0]),0);
  assert.equal(new Set(deck(n=>Math.floor(Math.random()*n))).size,52);
});
function table(images=async()=>Buffer.from('x')){
  const ui=new EconomyUI(eco,store,{image:images,wheel:images}),seen={};
  const act=(kind,m,data)=>{const x=interaction(kind,m,data);x.i.deferReply=async()=>{x.i.deferred=true;};x.i.webhook={editMessage:async(id,p)=>{x.sent.push(['private',p]);}};
    const f=x.i.followUp;x.i.followUp=async p=>{assert.ok(x.i.deferred||x.i.replied,'followUp antes da confirmação');await f(p);return {id:'m'};};return x;};
  return {ui,act,open:async(m,valor)=>{const x=act('slash',m,{commandName:'21',valor});await ui.handle(x.i);seen.game=[...ui.tables.games.values()][0];return x;},
    press:async(m,action)=>{const x=act('button',m,{customId:'eco:mesa:'+seen.game.id+':'+action});await ui.handle(x.i);await seen.game.queue;await seen.game.delivery;await new Promise(setImmediate);await new Promise(setImmediate);return x;},seen};
}
test('21 contra a Kiana: cartas só para a pessoa, pedir, parar e pagar',async()=>{
  const a=member('a'),b=member('b');give('a',500);give('b',500);const T=table(),x=await T.open(a,100);
  assert.equal(cash('a'),400);assert.equal(x.sent[0][1].flags&64,0);validate(x.sent[0][1].components);
  assert.match(validate((await T.press(b,'start')).sent[0][1].components),/não está/);
  await T.press(a,'start');const game=T.seen.game;
  const mine=x.sent.find(s=>s[0]==='followUp');assert.equal(mine[1].flags&64,64);assert.match(validate(mine[1].components),/Suas cartas/);
  assert.equal((await T.press(a,'hand')).sent.at(-1)[1].files.length,1);
  game.players[0].hand=[8,3];game.kiana=[8,7];game.deck=[5,0];await T.press(a,'hit');assert.equal(game.state,'playing');assert.match(validate(x.sent.at(-1)[1].components),/\*\*17\*\*/);
  game.players[0].hand=[8,9];await T.press(a,'stand');assert.equal(game.state,'done');assert.equal(cash('a'),600);
  assert.match(validate(x.sent.filter(s=>s[0]==='private').at(-1)[1].components),/ganhou/);assert.match(validate(x.sent.filter(s=>s[0]==='editReply').at(-1)[1].components),/Kiana/);
  assert.match(validate((await T.press(a,'hit')).sent[0][1].components),/já acabou/);assert.equal(T.ui.tables.games.size,0);
});
test('21 em grupo: a Kiana joga junto, a melhor mão leva tudo, empate divide, e sair devolve',async()=>{
  const list=['a','b','c'].map(id=>member(id)),[a,b,c]=list;
  const round=async(hands,kiana)=>{
    for(const m of list)give(m.id,100);const T=table(async()=>{throw new Error('sem imagem');}),error=console.error;console.error=()=>{};
    try{
      await T.open(a,50);await T.press(b,'join');await T.press(c,'join');assert.match(validate((await T.press(b,'join')).sent[0][1].components),/já está/);await T.press(a,'start');
      const game=T.seen.game;assert.equal(game.kiana.length,2);game.kiana=kiana;game.deck=[];game.players.forEach((p,n)=>{p.hand=hands[n];p.done=false;});
      for(const m of list)await T.press(m,'stand');assert.equal(game.state,'done');
    }finally{console.error=error;}
    return list.map(m=>cash(m.id));
  };
  // Quatro apostas de 50 na mesa, contando a da Kiana.
  assert.deepEqual(await round([[8,9],[8,6],[8,5]],[34,33]),[250,50,50]);
  assert.deepEqual(await round([[8,9],[21,22],[8,5]],[34,33]),[150,150,50]);
  assert.deepEqual(await round([[8,6],[8,5],[8,5]],[34,35]),[50,50,50]);
  assert.deepEqual(await round([[8,9],[8,6],[8,5]],[34,35]),[150,50,50]);
  assert.deepEqual(await round([[8,9,3],[8,9,4],[8,9,5]],[34,29]),[50,50,50]);
  const T=table();for(const m of list)give(m.id,100);await T.open(a,50);await T.press(b,'join');assert.equal(cash('b'),50);await T.press(b,'leave');assert.equal(cash('b'),100);await T.press(a,'leave');assert.equal(cash('a'),100);assert.equal(T.ui.tables.games.size,0);
  const many=['a','b','c','d','e'].map(id=>member(id));for(const m of many)give(m.id,100);const F=table();const x=await F.open(many[0],10);for(const m of many.slice(1))await F.press(m,'join');
  assert.equal(F.seen.game.state,'playing');for(const p of F.seen.game.players)p.done=true;F.ui.tables.check(F.seen.game);await F.seen.game.queue;const last=x.sent.filter(s=>s[0]==='editReply').at(-1)[1];validate(last.components);assert.equal(last.files.length,6);
});
test('21 entre pessoas conta no limite semanal e não conta para o cargo de apostador',async()=>{
  const a=member('a'),b=member('b'),play=async(kiana=[34,33])=>{const T=table();await T.open(a,1000);const x=await T.press(b,'join');if(T.seen.game.players.length<2){await T.press(a,'leave');return x;}
    await T.press(a,'start');T.seen.game.players.forEach((p,n)=>{p.hand=n?[8,5]:[8,9];p.done=false;});T.seen.game.kiana=kiana;await T.press(a,'stand');await T.press(b,'stand');};
  give('a',1000);give('b',5000);await play();assert.deepEqual([cash('a'),cash('b')],[3000,4000]);
  assert.deepEqual([eco.weekly('1','b','pay:sent'),eco.weekly('1','a','pay:received'),eco.weekly('1','a','pay:sent')],[1000,1000,0]);
  assert.equal(eco.betProfit('1','a'),0);assert.equal(eco.betProfit('1','b'),0);
  // O que vai para a Kiana ou vem dela não é transferência entre pessoas.
  await play([34,35,0]);assert.equal(eco.weekly('1','b','pay:sent'),2000);await play([34,9]);assert.deepEqual([cash('a'),cash('b')],[5500,2000]);
  assert.deepEqual([eco.weekly('1','b','pay:sent'),eco.weekly('1','a','pay:received')],[2500,2500]);
  await play([34,38]);assert.deepEqual([cash('a'),cash('b')],[4500,1000]);assert.deepEqual([eco.weekly('1','b','pay:sent'),eco.weekly('1','a','pay:sent')],[2500,0]);
  eco.countWeekly('1','b','pay:sent',RULES.weekTransfer.sent[0]-3499);
  assert.match(validate((await play()).sent[0][1].components),/só pode mandar mais 999/);assert.deepEqual([cash('a'),cash('b')],[4500,1000]);
  // Contra a Kiana segue livre.
  const T=table();await T.open(b,1000);await T.press(b,'start');assert.ok(['playing','done'].includes(T.seen.game.state));
  const c=member('c');give('c',1000);eco.countWeekly('1','a','pay:received',RULES.weekTransfer.received[0]-3000);
  const F=table();await F.open(c,1000);assert.match(validate((await F.press(a,'join')).sent[0][1].components),/só pode receber mais 500/);
});
test('roleta e caça-níquel nas telas: pedido inválido explica, e só quem apostou repete',async()=>{
  const a=member('a');give('a',500);const {ui,act}=table(),run=async(kind,m,data)=>{const x=act(kind,m,data);await ui.handle(x.i);return x.sent;};
  assert.match(validate((await run('slash',a,{commandName:'roleta',valor:10}))[0][1].components),/só um/);assert.match(validate((await run('slash',a,{commandName:'roleta',valor:10,aposta:'red',numero:3}))[0][1].components),/só um/);
  rolls=[3];const sent=await run('slash',a,{commandName:'roleta',valor:10,aposta:'red'});assert.match(validate(sent[0][1].components),/3 vermelho[^]*ganhou/);const again=sent[0][1].components.flatMap(flat).find(c=>c.custom_id).custom_id;
  now+=6000;assert.equal((await run('button',member('b'),{customId:again})).length,0);rolls=[0];assert.match(validate((await run('button',a,{customId:again}))[0][1].components),/perdeu/);
  now+=6000;rolls=[1,1,1];const spin=await run('slash',a,{commandName:'slots',valor:10});assert.equal(spin[0][1].flags&64,0);assert.match(validate(spin[0][1].components),/Caça-níquel/);assert.equal(cash('a'),570);
});
test('telas respeitam os limites do Discord e os textos têm tradução',async()=>{
  const ui=new EconomyUI(eco,store),long='*'.repeat(60),desc='_'.repeat(200);
  setup({jobs:Array.from({length:25},(_,n)=>job('Emprego comprido '+n,'work',{open:true,canRob:true}))});
  for(let n=0;n<30;n++)eco.addItem(guild,null,{name:long,price:10+n,description:desc,stock:3});const a=member('a','work','merc');give('a',9e6);
  for(let n=0;n<10;n++)eco.addItem(guild,a,{name:long,price:5,description:desc});
  const buyer=member('b');give('b',9e6);const id=eco.items('1').find(x=>!x.seller).id;await eco.buyItem(guild,buyer,id,eco.items('1').find(x=>x.id===id).price);for(const p of ['bomb','xp','shield','daily','luck'])eco.givePower('1','b',p);
  const texts={};
  for(const lang of ['pt-br','en','es']){
    store.set('1',{...store.get('1'),lang});texts[lang]=[];
    for(const m of [a,buyer])for(const c of [ui.bank('1',m),ui.shop('1',m),ui.shop('1',m,'powers'),ui.shop('1',m,'items',2),ui.shop('1',m,'items',99),ui.missions('1',m),ui.jobs('1',m),ui.bag('1',m),ui.selling('1',m),ui.shop('1',m,'powers',1),ui.lottery('1',m),ui.privileged('1',m),...[1,2,3,4].map(n=>ui.shop('1',m,'premium',n))])texts[lang].push(validate(c));
  }
  assert.match(texts.en[0],/Wallet/);assert.doesNotMatch(texts.en.join('\n'),/Carteira|Missões|Poderes|Vendido por|Ninguém/);
  const source=['economy.js','privileged.js','economy-ui.js','card-tables.js','trades.js'].map(f=>fs.readFileSync(path.join(__dirname,'..','src',f),'utf8')).join('\n');
  const {translator}=require('../src/i18n'),used=[...source.matchAll(/(?:fail|\bt|say|EconomyError)\((?:[^()']*\?)?'([^']{3,})'(?::'([^']{3,})')?/g)].flatMap(m=>[m[1],m[2]]).filter(Boolean);
  assert.ok(used.length>80);for(const key of [...used,...Object.values(POWER_TEXT).flatMap(p=>p.slice(1)),...Object.values(MISSION_TEXT).map(p=>p[1]),...require('../src/cards').SUITS,...Object.values(RARE_TEXT),...Object.values(JOBS).flatMap(j=>[j.name,j.about,j.hint]),...Object.values(TIERS).map(x=>x.name),'vermelho','preto','próximas {n} bombas','seu próximo roubo','próxima tentativa de te roubar','próxima bomba','próxima aposta','O Seguro de bomba protegeu seus mimos.'])assert.ok(dict[key]||translator('en')(key)!==key,'sem tradução: '+key);
  for(const [key,{en,es}] of Object.entries(dict))for(const other of [en,es])assert.deepEqual((other.match(/\{\w+\}/g)||[]).sort(),(key.match(/\{\w+\}/g)||[]).sort(),key);
});
test('comandos: /daily público, /banco privado, /pay avisa só quem recebe, e erro explica',async()=>{
  const ui=new EconomyUI(eco,store),a=member('a'),b=member('b');for(const c of commands)c.toJSON();
  let {i,sent}=interaction('slash',a,{commandName:'daily'});assert.equal(await ui.handle(i),true);assert.equal(sent[0][1].flags&64,0);validate(sent[0][1].components);
  ({i,sent}=interaction('slash',a,{commandName:'banco'}));await ui.handle(i);assert.equal(sent[0][1].flags&64,64);
  ({i,sent}=interaction('slash',a,{commandName:'pay',user:{id:'b'},valor:30}));await ui.handle(i);assert.deepEqual(sent[0][1].allowedMentions,{parse:[],users:['b']});assert.equal(cash('b'),30);
  ({i,sent}=interaction('slash',a,{commandName:'pay',user:{id:'b'},valor:99999}));await ui.handle(i);assert.match(validate(sent[0][1].components),/só tem/);assert.equal(sent[0][1].flags&64,64);
  ({i,sent}=interaction('slash',a,{commandName:'vender',nome:'X',preco:5}));await ui.handle(i);assert.match(validate(sent[0][1].components),/mercador/);
  setup({enabled:false});({i,sent}=interaction('slash',a,{commandName:'loja'}));await ui.handle(i);assert.match(validate(sent[0][1].components),/desligada/);
  ({i}=interaction('slash',a,{commandName:'help'}));assert.equal(await ui.handle(i),false);
});
test('botões: compra com confirmação, depósito pelo formulário, item usado e aposta alheia ignorada',async()=>{
  const ui=new EconomyUI(eco,store),s=member('s','merc'),a=member('a');give('a',2000);
  const press=async(customId,m=a,extra={})=>{const x=interaction('button',m,{customId,...extra});await ui.handle(x.i);return x.sent;};
  const buttons=c=>c.flatMap(flat).filter(x=>x.custom_id).map(x=>x.custom_id);
  let sent=await press('eco:shop:powers:0');const ask=buttons(sent[0][1].components).find(x=>x.startsWith('eco:ask:power:xp'));
  sent=await press(ask);sent=await press(buttons(sent[0][1].components)[0]);assert.match(validate(sent[0][1].components),/vale até/);assert.ok(eco.hasPower('1','a','xp'));
  const id=eco.addItem(guild,s,{name:'Desenho @everyone',price:100});sent=await press('eco:ask:item:'+id+':100');sent=await press(buttons(sent[0][1].components)[0]);assert.equal(sent[0][0],'editReply');assert.match(validate(sent[0][1].components),/Você comprou/);
  sent=await press('eco:use',a,{values:[String(eco.inventory('1','a')[0].id)]});assert.equal(sent[1][0],'followUp');assert.deepEqual(sent[1][1].allowedMentions,{parse:[],users:['s']});
  const form=interaction('modal',a,{customId:'eco:deposit',fields:{getTextInputValue:()=>'1.000'}});await ui.handle(form.i);assert.equal(eco.wallet('1','a').bank,1000);
  sent=await press('eco:bet:outro:50:heads');assert.equal(sent.length,0);
  sent=await press('eco:ask:item:999:1');assert.match(validate(sent[0][1].components),/à venda/);
});
test('21 aberto por mensagem: quem abriu recebe as cartas pelo clique em jogar, ou pelo botão da mesa',async()=>{
  const a=member('a'),b=member('b');give('a',500);give('b',500);
  const T=table(),x=await T.open(a,100);T.seen.game.players[0].i.fromMessage=true;
  const clicked=await T.press(a,'start');assert.equal(clicked.sent.filter(s=>s[0]==='followUp').length,1);assert.equal(x.sent.filter(s=>s[0]==='followUp').length,0);assert.equal(T.seen.game.state,'playing');
  T.seen.game.players[0].hand=[8,9];T.seen.game.kiana=[8,7];await T.press(a,'stand');assert.equal(T.seen.game.state,'done');
  // Começou sem o clique de quem abriu.
  const F=table(),y=await F.open(a,10);F.seen.game.players[0].i.fromMessage=true;await F.press(b,'join');F.ui.tables.start(F.seen.game);await F.seen.game.delivery;
  assert.equal(y.sent.filter(s=>s[0]==='followUp').length,0);assert.equal((await F.press(a,'hand')).sent.at(-1)[1].files.length,1);
});
