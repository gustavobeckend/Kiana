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
  if(!first)return [{...payload,allowedMentions:{parse:[]}}];
  const t=translator(config);
  const label=categories.find(c=>c.id===category)?.label;
  const heading='-# KIANA\n## '+(first.title||t('Registro de atividade'))+(label?'\n-# '+t(label):'');
  const author=first.author?.name?escapeMarkdown(first.author.name):'';
  const avatar=first.author?.icon_url||first.thumbnail?.url;
  const header=heading+(author?'\n'+author:'');
  const headerComponent=avatar?{type:9,components:[display(header)],accessory:{type:11,media:{url:avatar}}}:display(header);
  const components=[];
  if(first.description&&!(category==='avatar'&&first.image?.url))components.push(display(first.description));
  // Each comparison is a self-contained block. Adjacent metadata fields are
  // grouped to keep the layout compact and the component count bounded.
  const before='**'+t('Antes')+':** ',after='**'+t('Depois')+':** ';
  let metadata=[];
  const flush=()=>{if(metadata.length){components.push(display(metadata.join('\n\n')));metadata=[];}};
  for(const f of first.fields||[]){
    if(f.value.startsWith(before)||f.value.startsWith(after)){
      flush();
      const pos=f.value.startsWith(before)?f.value.indexOf('\n'+after):-1;
      const oldValue=f.value.startsWith(before)?f.value.slice(before.length,pos<0?undefined:pos):null;
      const newValue=pos>=0?f.value.slice(pos+1+after.length):f.value.startsWith(after)?f.value.slice(after.length):null;
      const lines=['**'+f.name+'**'];
      if(oldValue!==null)lines.push('-# '+t('Antes'),oldValue);
      if(newValue!==null)lines.push('-# '+t('Depois'),newValue);
      components.push(display(lines.join('\n')));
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
  const footerComponent=display('-# '+footer.replace(/\n/g,'\n-# '));
  // Discord permits 4000 text characters and 40 total components per message.
  // Keep a margin for metadata and split long logs into independently readable cards.
  const budget=3700-header.length-footerComponent.content.length;
  const pages=[[]];let size=0,fileBytes=0;
  const sizes=new Map((payload.files||[]).map(f=>[f.name,f.attachment?.length||0]));
  function append(c){
    const length=c.content?.length||0;
    const bytes=c.type===12?c.items.reduce((n,i)=>n+(sizes.get(i.media.url.replace(/^attachment:\/\//,''))||0),0):0;
    if(size+length>budget||pages.at(-1).length>=30||(fileBytes+bytes>8*1024*1024&&pages.at(-1).length)){pages.push([]);size=0;fileBytes=0;}
    pages.at(-1).push(c);size+=length;fileBytes+=bytes;
  }
  for(const c of components){
    if(c.type!==10||c.content.length<=budget){append(c);continue;}
    let remaining=c.content;
    while(remaining.length>budget){
      let at=remaining.lastIndexOf('\n',budget);
      if(at<budget/2)at=budget;
      if(/[\uD800-\uDBFF]/.test(remaining.charAt(at-1)))at--;
      append(display(remaining.slice(0,at)));remaining=remaining.slice(at).replace(/^\n/,'');
    }
    if(remaining)append(display(remaining));
  }
  return pages.map(body=>{
    const names=new Set(body.filter(c=>c.type===12).flatMap(c=>c.items.map(i=>i.media.url)).filter(url=>url.startsWith('attachment://')).map(url=>url.slice('attachment://'.length)));
    const files=(payload.files||[]).filter(f=>names.has(f.name));
    return {flags:MessageFlags.IsComponentsV2,components:[{type:17,accent_color:accent[category]||purple,components:[headerComponent,separator(),...body,separator(),footerComponent]}],
      ...(files.length?{files}:{}),allowedMentions:{parse:[]}};
  });
}
module.exports={layoutLog};
