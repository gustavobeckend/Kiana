'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {announcement,timeText,langOf,translator}=require('../src/i18n');
const {parseDuration,defaults}=require('../src/bombs');
const {panel}=require('../src/panel');
const {pageData,svgCard}=require('../src/leaderboard-card');
test('anuncios traduzidos com duracao real',()=>{
  assert.equal(announcement('123',1,{}),'<@123> pisou em uma mina terrestre e foi silenciado por 1 minuto!');
  assert.equal(announcement('123',1,{lang:'en'}),'<@123> stepped on a landmine and has been timed out for 1 minute!');
  assert.equal(announcement('123',1,{lang:'es'}),'<@123> pisó una mina terrestre y ha sido silenciado durante 1 minuto!');
  assert.equal(timeText(1440,{lang:'es'}),'1 día');
  assert.equal(timeText(90,{lang:'en'},true),'1 hour and 30 minutes');
  assert.equal(langOf({lang:'unknown'}),'pt-br');
});
test('painel e ranking respeitam idioma',()=>{
  for(const lang of ['pt-br','en','es']){
    const config={...defaults(),lang};
    assert.equal(panel(config).embeds[0].title,translator(config)('Sistema de bombas'));
    assert.ok(svgCard(pageData(config)).includes(translator(config)('Ninguém recebeu uma bomba ainda.')));
  }
});
test('duracoes em tres idiomas',()=>{
  for(const [v,n] of [['1 day',1440],['2 hours',120],['5 minutes',5],['1 día',1440],['2 días',2880],['1h30m',90]])assert.equal(parseDuration(v),n);
});
