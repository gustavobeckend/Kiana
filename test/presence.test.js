'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ActivityType}=require('discord.js');
const {createRotation,games,shows,INTERVAL_MS}=require('../src/presence');
test('alterna jogos e transmissões sem repetir títulos até esgotar cada lista',()=>{
  const next=createRotation(()=>0);
  const activities=Array.from({length:16},()=>next());
  assert.deepEqual(activities.filter((_,i)=>i%2===0).map(a=>a.name),games);
  assert.deepEqual(activities.filter((_,i)=>i%2===1).map(a=>a.name),shows);
  assert.ok(activities.every((a,i)=>a.type===(i%2===0?ActivityType.Playing:ActivityType.Streaming)));
  assert.ok(activities.filter(a=>a.type===ActivityType.Streaming).every(a=>a.url.startsWith('https://www.twitch.tv/')));
  assert.equal(INTERVAL_MS,7200000);
  assert.equal(next().type,ActivityType.Playing);
});

test('alterna uma única atividade entre jogo, frase, transmissão e frase a cada duas horas',()=>{
  const {createPresenceRotation,phrases,INTERVAL_MS}=require('../src/presence');
  const next=createPresenceRotation(()=>0);
  const sequence=Array.from({length:26},()=>next());
  assert.equal(INTERVAL_MS,7200000);
  assert.ok(sequence.every((a,i)=>a.type===[ActivityType.Playing,ActivityType.Custom,ActivityType.Streaming,ActivityType.Custom][i%4]));
  assert.deepEqual(sequence.filter(a=>a.type===ActivityType.Custom).map(a=>a.state),phrases);
  next();assert.notEqual(next().state,phrases.at(-1));
});
