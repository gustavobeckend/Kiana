'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Client,ChannelType,GatewayIntentBits}=require('discord.js');
const options=require('../src/client-options');

function setup(){
  const client=new Client(options);
  client.user=client.users._add({id:'999',username:'Kiana',bot:true});
  const guild=client.guilds._add({id:'1',name:'g',channels:[{id:'2',type:ChannelType.GuildText,name:'c'}],roles:[],members:[],emojis:[]});
  const events=[];
  client.on('messageReactionAdd',(r,u)=>events.push(['add',r.message.id,r.emoji.name,u.id]));
  client.on('messageReactionRemove',(r,u)=>events.push(['remove',r.message.id,r.emoji.name,u.id]));
  const base={channel_id:'2',guild_id:'1',user_id:'5',emoji:{id:null,name:'🎮'},burst:false,type:0};
  return {client,guild,events,
    add:id=>client.actions.MessageReactionAdd.handle({...base,message_id:id,member:{user:{id:'5',username:'u'},roles:[]}}),
    remove:id=>client.actions.MessageReactionRemove.handle({...base,message_id:id})};
}

test('intents incluem reações em servidores',()=>{
  assert.ok(new Client(options).options.intents.has(GatewayIntentBits.GuildMessageReactions));
});

test('reações chegam em mensagens anteriores ao início do bot',()=>{
  const {events,add,remove}=setup();
  add('10');remove('10');
  assert.deepEqual(events,[['add','10','🎮','5'],['remove','10','🎮','5']]);
});

test('reações chegam em mensagens que já estão no cache',()=>{
  const {guild,events,add,remove}=setup();
  guild.channels.cache.get('2').messages._add({id:'11',channel_id:'2',guild_id:'1',type:0,content:'x',author:{id:'999',username:'Kiana'},embeds:[],attachments:[]});
  add('11');remove('11');
  assert.deepEqual(events.map(e=>e[0]),['add','remove']);
});
