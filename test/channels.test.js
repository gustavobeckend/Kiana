'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType } = require('discord.js');
const { defaults } = require('../src/bombs');
const { handlePanel, channelPanel } = require('../src/panel');
const ids = ['123456789012345678', '234567890123456789'];
test('ativacao exige selecao e confirmacao; edicao e desativacao preservam canais', async () => {
  let config = defaults(), view;
  const store = { get:()=>config, set:(_,v)=>(config=v) };
  const guild={channels:{cache:new Map([[ids[0],{type:ChannelType.GuildText}],[ids[1],{type:ChannelType.GuildAnnouncement}],['voice',{type:ChannelType.GuildVoice}]])}};
  async function act(action, values) {
    const i={guildId:'guild',guild,customId:'bomb:'+action,values,
      inGuild:()=>true,memberPermissions:{has:()=>true},isChatInputCommand:()=>false,isMessageComponent:()=>true,isModalSubmit:()=>false,
      isStringSelectMenu:()=>false,isRoleSelectMenu:()=>false,isChannelSelectMenu:()=>values!==undefined,isButton:()=>values===undefined,
      update:async v=>{view=v;}};
    await handlePanel(i,store);
  }
  await act('toggle');
  assert.equal(config.enabled,false);
  assert.equal(view.components[0].components[0].type,8);
  assert.equal(view.components[1].components[0].disabled,true);
  await act('activate');
  assert.equal(config.enabled,false);
  await act('channel-select',[...ids,'voice']);
  assert.deepEqual(config.channelIds,ids);
  assert.equal(config.enabled,false);
  await act('activate');
  assert.equal(config.enabled,true);
  await act('channels');
  await act('channel-select',[ids[1]]);
  assert.deepEqual(config.channelIds,[ids[1]]);
  assert.equal(config.enabled,true);
  await act('toggle');
  assert.equal(config.enabled,false);
  assert.deepEqual(config.channelIds,[ids[1]]);
  await act('toggle');
  await act('activate');
  await act('channels');
  await act('channel-select',[]);
  assert.equal(config.enabled,false);
});
test('seletor usa idioma e valores anteriores',()=>{
  const view=channelPanel({...defaults(),lang:'en',channelIds:ids});
  assert.equal(view.embeds[0].title,'Bomb channels');
  assert.deepEqual(view.components[0].components[0].default_values,ids.map(id=>({id,type:'channel'})));
});
