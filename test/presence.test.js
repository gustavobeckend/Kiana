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
  assert.equal(INTERVAL_MS,300000);
  assert.equal(next().type,ActivityType.Playing);
});

test('status personalizado permanece seis horas enquanto a atividade muda',()=>{
  const {createStatusRotation,phrases,STATUS_INTERVAL_MS}=require('../src/presence');
  let now=0;const next=createStatusRotation(()=>0,()=>now);
  const first=next();assert.equal(first.type,ActivityType.Custom);assert.equal(first.state,phrases[0]);
  for(now=300000;now<STATUS_INTERVAL_MS;now+=300000)assert.deepEqual(next(),first);
  assert.equal(next().state,phrases[1]);
  for(let i=2;i<phrases.length;i++){now=i*STATUS_INTERVAL_MS;assert.equal(next().state,phrases[i]);}
  now=phrases.length*STATUS_INTERVAL_MS;assert.notEqual(next().state,phrases.at(-1));
  assert.equal(STATUS_INTERVAL_MS,21600000);
});
