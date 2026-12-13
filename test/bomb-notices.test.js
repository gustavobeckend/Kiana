'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {phrases,noticePlan,newlyActiveChannels,announceActivation}=require('../src/bomb-notices');
test('aviso único por canal e sem repetição até esgotar as dez frases',()=>{
  const ids=Array.from({length:25},(_,i)=>String(i));
  const plan=noticePlan([...ids,ids[0]],{},()=>0);
  assert.equal(phrases.length,10);
  assert.equal(plan.length,25);
  assert.equal(new Set(plan.slice(0,10).map(p=>p.content)).size,10);
  assert.equal(new Set(plan.slice(10,20).map(p=>p.content)).size,10);
  assert.notEqual(plan[9].content,plan[10].content);
  assert.notEqual(plan[19].content,plan[20].content);
  assert.notEqual(noticePlan(['a'],{lang:'en'},()=>0)[0].content,phrases[0]);
});
test('avisa somente canais recém-ativados, inclusive reativação',()=>{
  const prev={enabled:true,channelIds:['a','b']};
  assert.deepEqual(newlyActiveChannels(prev,{enabled:true,channelIds:['b','c']}),['c']);
  assert.deepEqual(newlyActiveChannels(prev,prev),[]);
  assert.deepEqual(newlyActiveChannels(prev,{enabled:false,channelIds:['a']}),[]);
  assert.deepEqual(newlyActiveChannels({...prev,enabled:false},prev),['a','b']);
});
test('falha de envio não interrompe os outros avisos nem altera config',async()=>{
  const prev={enabled:false,channelIds:['a','b']},next={enabled:true,channelIds:['a','b']};
  const sent=[],guild={id:'g',channels:{cache:new Map([['a',{send:async()=>{throw Error('sem permissão');}}],['b',{send:async p=>{sent.push(p);}}]])}};
  const result=await announceActivation(guild,prev,next,{get:()=>next});
  assert.deepEqual(result,{sent:1,failed:1});assert.equal(sent.length,1);
  assert.deepEqual(sent[0].allowedMentions,{parse:[]});assert.equal(next.enabled,true);
});
