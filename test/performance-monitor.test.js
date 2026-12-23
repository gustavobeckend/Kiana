'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {monitor,count,timed}=require('../src/performance');

test('performance monitor emits real event-loop utilization without crashing',async()=>{
  const entries=[],warnings=[];
  let resolve;
  const samples=new Promise(r=>resolve=r),timeout=setTimeout(()=>resolve(),1200);
  const stop=monitor({interval:15,log:line=>{entries.push(JSON.parse(line));if(entries.length>=2)resolve();},warn:message=>warnings.push(message)});
  try{
    count('regression-count');
    await timed('regression-time',async()=>{});
    await samples;
    assert.ok(entries.length>=2);
    assert.equal(warnings.length,0);
    const sample=entries.find(e=>e.operations['regression-count']);
    assert.equal(sample.operations['regression-count'].count,1);
    assert.equal(sample.operations['regression-time'].count,1);
    for(const entry of entries){assert.equal(entry.event,'performance');assert.ok(Number.isFinite(entry.eventLoopUtilization));assert.ok(entry.eventLoopUtilization>=0&&entry.eventLoopUtilization<=1);}
  }finally{clearTimeout(timeout);stop();}
});

test('an exception in telemetry stops the monitor without terminating the bot',async()=>{
  let attempts=0;const warnings=[];
  const stop=monitor({interval:10,log:()=>{attempts++;throw Error('simulated output failure');},warn:message=>warnings.push(message)});
  try{
    await delay(100);
    assert.equal(attempts,1);
    assert.equal(warnings.length,1);
    assert.match(warnings[0],/simulated output failure/);
    assert.equal(await timed('still-alive',async()=>42),42);
  }finally{stop();}
});
