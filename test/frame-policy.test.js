'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {FramePolicy,chooseMethod,policyKey}=require('../src/frame-policy');

test('resultado do Termux mantém streaming, cache só com ganho amortizado',()=>{
  assert.equal(chooseMethod([7447],14569,[12215]),'direct');
  assert.equal(chooseMethod([5000,5100],4800,[1200,1300]),'cache');
  assert.equal(chooseMethod([5000],40000,[1000]),'direct');
  assert.equal(chooseMethod([5000],4200,[4400]),'direct');
  assert.equal(chooseMethod([5000],null,[1000]),'direct');
});
test('aprende de renders comparáveis e restaura decisão após reinício',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'frame-policy-'));
  try{
    const file=path.join(dir,'policy.json'),p=new FramePolicy(file),key='a'.repeat(64);
    for(const [method,mode,ms] of [['direct','direct',7000],['direct','direct',7400],['cache','cold',14000],['cache','warm',12000]]){
      const plan=await p.plan(key,'same');assert.equal(plan.method,method);assert.equal(plan.trial,true);
      assert.equal((await p.plan(key,'other')).trial,false);
      assert.equal((await p.plan(key,'same')).trial,false);
      await p.finish(key,plan,mode,ms);
    }
    assert.deepEqual(await new FramePolicy(file).plan(key,'other'),{method:'direct',trial:false});
    assert.equal(await p.calibrate(key,[5000,4900],4200,[1000,1100]),'cache');
    assert.deepEqual(await new FramePolicy(file).plan(key,'other'),{method:'cache',trial:false});
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('tentativas sem cache real não são consideradas ganho; expira decisão',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'frame-policy-'));
  try{
    let now=10000000;
    const file=path.join(dir,'policy.json'),p=new FramePolicy(file,{clock:()=>now}),key='b'.repeat(64);
    for(let i=0;i<5;i++){
      const plan=await p.plan(key,'same');
      await p.finish(key,plan,'direct',i<2?5000:100);
    }
    assert.deepEqual(await p.plan(key,'same'),{method:'direct',trial:false});
    now+=31*86400000;
    assert.equal((await p.plan(key,'same')).trial,true);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('decisões de GIF, WebP, orientação e backend ficam separadas',async()=>{
  const decoder={command:'magick',pixel:'rgb24'};
  const values=await Promise.all([policyKey(decoder,'gif',true),policyKey(decoder,'gif',false),policyKey(decoder,'webp',true),policyKey({command:'other',pixel:'rgba'},'gif',true)]);
  assert.equal(new Set(values).size,4);
});
