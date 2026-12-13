'use strict';
const {MessageFlags,escapeMarkdown}=require('discord.js');
const {translator}=require('./i18n');
const {categories}=require('./log-options');
const pink=0xf16b9f,purple=0xa96af1;
const accent={voice_join:pink,voice_leave:purple,voice_move:purple,message_delete:0xd95785,message_bulk:0xd95785,message_edit:purple,avatar:pink,nickname:purple,username:purple,member_join:pink,member_leave:purple,ban:0xd95785,unban:pink,kick:0xd95785,timeout:0xd95785,voice_mod:0xd95785,resets:0xd95785};
const display=content=>({type:10,content});
const separator=()=>({type:14,divider:true,spacing:1});
const gallery=items=>({type:12,items});
const media=(url,description)=>({media:{url},...(description?{description:String(description).slice(0,256)}:{})});
function layoutLog(payload,config,category,now=Date.now()){
  const [first,...others]=payload.embeds||[];
  if(!first)return {...payload,allowedMentions:{parse:[]}};
  const t=translator(config);
  const label=categories.find(c=>c.id===category)?.label;
  const heading='-# KIANA | '+t('Registro de atividade')+(label?' / '+t(label):'')+'\n## '+(first.title||t('Registro de atividade'));
  const author=first.author?.name?escapeMarkdown(first.author.name):'';
  const avatar=first.author?.icon_url||first.thumbnail?.url;
  const header=heading+(author?'\n'+author:'');
  const components=[avatar?{type:9,components:[display(header)],accessory:{type:11,media:{url:avatar}}}:display(header),separator()];
  if(first.description&&!(category==='avatar'&&first.image?.url))components.push(display(first.description));
  // Each comparison is a self-contained block. Adjacent metadata fields are
  // grouped to keep the layout compact and the component count bounded.
  const before='**'+t('Antes')+':** ',after='**'+t('Depois')+':** ';
  let metadata=[];
  const flush=()=>{if(metadata.length){components.push(display(metadata.join('\n\n')));metadata=[];}};
  for(const f of first.fields||[]){
    if(f.value.startsWith(before)&&f.value.includes('\n'+after)){
      flush();
      const pos=f.value.indexOf('\n'+after);
      components.push(display('**'+f.name+'**\n-# '+t('Antes')+'\n'+f.value.slice(before.length,pos)+'\n-# '+t('Depois')+'\n'+f.value.slice(pos+1+after.length)));
    }else{
      const block='-# '+f.name+'\n'+f.value;
      if(metadata.join('\n\n').length+block.length>1900)flush();
      metadata.push(block);
    }
  }
  flush();
  if(category==='avatar'&&first.image?.url&&others[0]?.image?.url){
    components.push(display('**'+t('Avatar anterior')+' / '+t('Novo avatar')+'**\n-# '+t('Esquerda: antes. Direita: depois.')));
    components.push(gallery([media(first.image.url,t('Avatar anterior')),media(others[0].image.url,t('Novo avatar'))]));
  }else{
    if(first.image?.url){components.push(display('-# '+t('Imagem do registro')),gallery([media(first.image.url,t('Imagem do registro'))]));}
    for(const e of others){
      if(e.title||e.description)components.push(display([e.title?'**'+e.title+'**':'',e.description].filter(Boolean).join('\n')));
      if(e.image?.url)components.push(gallery([media(e.image.url,e.description)]));
    }
  }
  const ms=first.timestamp?Date.parse(first.timestamp):now;
  const footer=[first.footer?.text,'<t:'+Math.floor((Number.isFinite(ms)?ms:now)/1000)+':f>'].filter(Boolean).join('\n');
  components.push(separator(),display('-# '+footer.replace(/\n/g,'\n-# ')));
  return {flags:MessageFlags.IsComponentsV2,components:[{type:17,accent_color:accent[category]||purple,components}],...(payload.files?.length?{files:payload.files}:{}),allowedMentions:{parse:[]}};
}
module.exports={layoutLog};
