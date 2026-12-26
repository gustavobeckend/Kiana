const {test}=require('node:test'),assert=require('node:assert/strict');
const ownership=require('../src/embed-ownership');
const A='123456789012345678',B='223456789012345678';
const link=(id,destination='Comum')=>({id,action:'switch',destination});
test('models and publications are private by authenticated Discord ID within the server',()=>{
 const g={models:{Antigo:{title:'Sem dono'}},messages:{old:{d:{title:'Antigo'}},a:{owner:A,d:{title:'A'}},b:{owner:B,d:{title:'B'}}},actions:{}};
 ownership.modelsFor(g,A,true).Comum={title:'A'};
 ownership.modelsFor(g,B,true).Comum={title:'B'};
 ownership.modelsFor(g,B,true).Exclusivo={title:'B only'};
 assert.deepEqual(Object.keys(ownership.modelsFor(g,A)),['Comum']);
 assert.equal(ownership.modelFor(g,A,'Comum').title,'A');
 assert.equal(ownership.modelFor(g,B,'Comum').title,'B');
 assert.equal(ownership.modelFor(g,A,'Exclusivo'),undefined);
 assert.equal(ownership.modelFor(g,A,'Antigo'),undefined);
 assert.deepEqual(Object.keys(ownership.messagesFor(g,A)),['a']);
 assert.equal(ownership.messageFor(g,A,'b'),undefined);
 assert.equal(ownership.messageFor(g,A,'old'),undefined);
 assert.throws(()=>ownership.validateTargets(g,A,{links:[link('x','Exclusivo')]}),/Modelo inexistente/);
 assert.throws(()=>ownership.modelsFor(g,'__proto__',true),/inválido/);
 assert.throws(()=>ownership.modelName('__proto__'),/inválido/);
 assert.equal(g.models.Antigo.title,'Sem dono');
});
test('published buttons resolve only their creator model; legacy public buttons keep working',()=>{
 const g={models:{Comum:{title:'Legacy'}},messages:{},actions:{}};
 ownership.modelsFor(g,A,true).Comum={title:'A'};
 ownership.modelsFor(g,B,true).Comum={title:'B'};
 const a={owner:A,d:{links:[link('a')]}},b={owner:B,d:{links:[link('b')]}};
 const legacy={d:{links:[link('legacy')]}};
 ownership.register(g,a.d,A);ownership.register(g,b.d,B);g.actions.legacy=link('legacy');
 assert.equal(ownership.targetModel(g,a,ownership.actionFor(g,a,'a').destination).title,'A');
 assert.equal(ownership.targetModel(g,b,ownership.actionFor(g,b,'b').destination).title,'B');
 assert.equal(ownership.actionFor(g,a,'b'),undefined);
 assert.equal(ownership.actionFor(g,{owner:A,d:b.d},'b'),undefined);
 assert.throws(()=>ownership.register(g,b.d,A),/outro usuário/);
 assert.equal(ownership.actionFor(g,legacy,'a'),undefined);
 assert.equal(ownership.targetModel(g,legacy,ownership.actionFor(g,legacy,'legacy').destination).title,'Legacy');
 const restored=JSON.parse(JSON.stringify(g));assert.equal(ownership.modelFor(restored,A,'Comum').title,'A');
});
test('modelos têm limite por pessoa, e salvar por cima continua possível',()=>{
  const g={},me='123456789012345678',d=n=>({title:String(n),links:[{id:'l'+n,action:'role',destination:'1'}]});
  const save=(name,x)=>{ownership.register(g,x,me);ownership.saveModel(g,me,name,x);};
  for(let n=0;n<50;n++)save('m'+n,d(n));
  assert.throws(()=>ownership.saveModel(g,me,'outro',d(99)),/já tem 50 modelos/);
  g.messages={1:{d:d(1)}};save('m0',d(100));save('m1',d(101));
  // O botão da versão trocada some, menos o que ainda está em uma mensagem publicada.
  assert.deepEqual([!!g.actions.l0,!!g.actions.l1,!!g.actions.l100,!!g.actions.l101],[false,true,true,true]);
  assert.throws(()=>ownership.register(g,{title:'x'.repeat(70000)},me),/grande demais/);
});
