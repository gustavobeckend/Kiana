const {test,beforeEach,afterEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {backup,restore}=require('../src/backup');
const DAY=86400000,HOUR=3600000,T=Date.UTC(2027,0,10,12);
let dir,quiet;
const at=(...p)=>path.join(dir,...p),write=(name,text)=>fs.writeFileSync(at(name),text),read=name=>fs.readFileSync(at(name),'utf8');
const days=()=>fs.existsSync(at('backup'))?fs.readdirSync(at('backup')).sort():[];
function money(cash){const db=new DatabaseSync(at('economy.sqlite'));db.exec('PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS wallet(cash INTEGER)');db.prepare('INSERT INTO wallet VALUES(?)').run(cash);return db;}
const cash=file=>{const db=new DatabaseSync(file);try{return db.prepare('SELECT cash FROM wallet').all().map(r=>r.cash);}finally{db.close();}};
beforeEach(()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'kiana-backup-'));quiet=console.error;console.error=()=>{};});
afterEach(()=>{console.error=quiet;fs.rmSync(dir,{recursive:true,force:true});});

test('copia configurações, embeds e bancos, mesmo com o banco aberto, e não copia logins',()=>{
  write('guilds.json','{"1":{}}');write('embed-manager.json','{}');write('leaderboards.json','{}');write('duality-sessions.json','{}');const db=money(7);
  assert.equal(backup(dir,T),true);db.close();
  assert.deepEqual(days(),['2027-01-10']);
  assert.deepEqual(fs.readdirSync(at('backup','2027-01-10')).sort(),['economy.sqlite','embed-manager.json','guilds.json','leaderboards.json']);
  assert.deepEqual(cash(at('backup','2027-01-10','economy.sqlite')),[7]);
});
test('renova a cópia do dia a cada 6 horas',()=>{
  write('guilds.json','{"a":1}');backup(dir,T);write('guilds.json','{"a":2}');
  assert.equal(backup(dir,T+HOUR),false);assert.equal(read('backup/2027-01-10/guilds.json'),'{"a":1}');
  assert.equal(backup(dir,T+6*HOUR),true);assert.equal(read('backup/2027-01-10/guilds.json'),'{"a":2}');
});
test('guarda os 7 dias mais recentes',()=>{
  write('guilds.json','{}');for(let n=0;n<9;n++)backup(dir,T+n*DAY);
  assert.equal(days().length,7);assert.equal(days()[0],'2027-01-12');
});
test('arquivo quebrado não substitui uma cópia boa',()=>{
  write('guilds.json','{"a":1}');backup(dir,T);write('guilds.json','{"a":');
  assert.equal(backup(dir,T+6*HOUR),false);assert.equal(read('backup/2027-01-10/guilds.json'),'{"a":1}');assert.deepEqual(days(),['2027-01-10']);
});
test('sem espaço livre não copia nem apaga as cópias antigas',()=>{
  write('guilds.json','{}');backup(dir,T);
  assert.equal(backup(dir,T+DAY,{free:()=>1000}),false);assert.deepEqual(days(),['2027-01-10']);
});
test('ao ligar, troca o arquivo quebrado pela cópia boa mais nova e guarda o original',()=>{
  write('guilds.json','{"a":1}');backup(dir,T);write('guilds.json','{"a":2}');backup(dir,T+DAY);
  write('guilds.json','{"a":');restore(dir,T+2*DAY);
  assert.equal(read('guilds.json'),'{"a":2}');
  const kept=fs.readdirSync(dir).find(n=>n.startsWith('guilds.json.corrupt-'));assert.equal(read(kept),'{"a":');
});
test('arquivo vazio também conta como quebrado',()=>{
  write('guilds.json','{"a":1}');money(7).close();backup(dir,T);write('guilds.json','');write('economy.sqlite','');restore(dir,T);
  assert.equal(read('guilds.json'),'{"a":1}');assert.deepEqual(cash(at('economy.sqlite')),[7]);
});
test('pula uma cópia que também está quebrada',()=>{
  write('guilds.json','{"a":1}');backup(dir,T);backup(dir,T+DAY);write('backup/2027-01-11/guilds.json','{');
  write('guilds.json','{');restore(dir,T+DAY);assert.equal(read('guilds.json'),'{"a":1}');
});
test('banco quebrado volta da cópia, sem misturar com o diário antigo',()=>{
  money(7).close();backup(dir,T);write('economy.sqlite','isto não é um banco'.repeat(500));write('economy.sqlite-wal','lixo');restore(dir,T);
  assert.deepEqual(cash(at('economy.sqlite')),[7]);
});
test('arquivos bons ficam como estão',()=>{
  write('guilds.json','{"a":1}');money(7).close();backup(dir,T);write('guilds.json','{"a":9}');money(8).close();restore(dir,T);
  assert.equal(read('guilds.json'),'{"a":9}');assert.deepEqual(cash(at('economy.sqlite')),[7,8]);
});
test('sem cópia boa, deixa o arquivo quebrado no lugar em vez de começar vazio',()=>{
  write('guilds.json','{');restore(dir,T);assert.equal(read('guilds.json'),'{');assert.deepEqual(fs.readdirSync(dir),['guilds.json']);
});
test('pasta sem dados não dá erro',()=>{restore(at('nada'),T);assert.equal(backup(at('nada'),T),false);});
