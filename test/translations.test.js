'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {categories,commandSyntax,helpComponents}=require('../src/help');
const {translator}=require('../src/i18n');
const general=require('../src/i18n'),economy=require('../src/economy-i18n'),extra=require('../src/extra-i18n');
const {frames}=require('../src/profile-frames');
const src=path.join(__dirname,'../src');
const commands=['admin','profiles','economy-ui'].flatMap(f=>require('../src/'+f).commands).concat(['help','site','embed-manager','xp-roles','leaderboards'].map(f=>require('../src/'+f).command)).map(c=>c.toJSON());
const LOCALES=['en-US','en-GB','es-ES','es-419'];
const known=key=>general.hasText(key);

test('todo comando e toda opção têm descrição em inglês e espanhol',()=>{
  const check=(where,entry,option)=>{
    for(const l of LOCALES)assert.ok(entry.description_localizations?.[l],where+' sem descrição em '+l);
    // "config" se escreve igual nos três idiomas.
    if(option&&entry.name!=='config')for(const l of LOCALES)assert.ok(entry.name_localizations?.[l],where+' sem nome em '+l);
    for(const o of entry.options||[])check(where+' '+o.name,o,true);
  };
  for(const c of commands)check('/'+c.name,c,false);
});

test('a ajuda usa o nome que cada comando tem no idioma da pessoa',()=>{
  const shown=locale=>new Set(categories.flatMap(c=>c.items.map(i=>commandSyntax(i,locale).name)));
  for(const locale of ['pt-BR','en-US','es-ES','es-419']){
    const names=new Set([...commands.map(c=>c.name_localizations?.[locale]||c.name),'lang',locale==='en-US'?'bombs':'bombas']);
    assert.deepEqual([...shown(locale)].sort(),[...names].sort(),locale);
  }
});

test('as opções citadas na ajuda existem no comando',()=>{
  for(const locale of ['pt-BR','en-US','es-ES'])for(const item of categories.flatMap(c=>c.items)){
    const {name,example}=commandSyntax(item,locale),command=commands.find(c=>(c.name_localizations?.[locale]||c.name)===name);
    if(!command)continue;
    const options=(command.options||[]).map(o=>o.name_localizations?.[locale]||o.name);
    for(const [,option] of example.matchAll(/ ([^\s:]+):/g))assert.ok(options.includes(option),locale+' /'+name+' '+option);
  }
});

test('todo texto da ajuda tem tradução',()=>{
  for(const c of categories){
    assert.ok(known(c.name),c.name);
    for(const [title,text] of c.news||[]){assert.ok(known(title),title);assert.ok(known(text),text);}
    for(const item of c.items)assert.ok(known(item[1]),item[1]);
  }
  for(const lang of ['en','es'])for(let n=0;n<categories.length;n++){
    const [box]=helpComponents({lang},'1'.repeat(20),'a'.repeat(32),n,lang==='en'?'en-US':'es-419');
    const text=box.components.map(c=>c.content||'').join('');
    assert.ok(text.length<=4000,lang+' '+categories[n].name+': '+text.length);
    assert.doesNotMatch(text,/Gerenciar|Administrador e|Exibe|servidor\b.*\bdo\b/);
  }
});

test('todo texto traduzido no código existe no dicionário',()=>{
  for(const file of fs.readdirSync(src).filter(f=>f.endsWith('.js')&&!f.endsWith('i18n.js'))){
    const code=fs.readFileSync(path.join(src,file),'utf8');
    for(const [,,a,b] of code.matchAll(/\b(t|tr|say|EconomyError|fail)\((?:'((?:[^'\\]|\\.)+)'|"((?:[^"\\]|\\.)+)")/g)){
      const key=(a??b).replace(/\\(.)/g,'$1');
      assert.ok(known(key),file+': '+key);
    }
  }
  for(const [,name] of frames)assert.ok(known(name),name);
  for(const [,text] of fs.readFileSync(path.join(src,'embed-manager.js'),'utf8').matchAll(/Error\('([^']+)'\)/g))assert.ok(known(text),text);
});

test('as traduções guardam as mesmas partes variáveis',()=>{
  const parts=s=>(s.match(/\{\w+\}/g)||[]).sort().join();
  for(const table of [economy,extra])for(const [pt,{en,es}] of Object.entries(table)){
    assert.equal(parts(en),parts(pt),pt);assert.equal(parts(es),parts(pt),pt);
  }
});

test('o gerenciador de embeds responde no idioma do servidor',async()=>{
  const {handleEmbed}=require('../src/embed-manager');
  const ask=async(lang,customId)=>{
    let sent;
    await handleEmbed({guildId:'1',customId,isButton:()=>!!customId,isChatInputCommand:()=>!customId,commandName:'embed',message:{id:'9'},inGuild:()=>true,memberPermissions:{has:()=>false},reply:async m=>{sent=m;}},{get:()=>({lang})});
    return sent.content;
  };
  assert.equal(await ask('en','kea:x'),'This button is unavailable.');
  assert.equal(await ask('es','kea:x'),'Este botón no está disponible.');
  assert.equal(await ask('pt-br','kea:x'),'Botão indisponível.');
  assert.equal(await ask('en'),translator('en')('Você precisa da permissão Administrador.'));
});
