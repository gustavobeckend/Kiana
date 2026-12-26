'use strict';
// Embed V2: the same message, built with Discord's Components V2 instead of an embed.
// This file is the same in Duality (public/embed-v2.js) and in Kiana (src/embed-v2.js):
// the site uses it to check and preview, the bot to publish. Change both together.
(() => {
  const FLAG=1<<15,TEXT_MAX=4000,PARTS_MAX=40,IMAGES_MAX=10;
  const words=v=>String(v||'').trim(),text=content=>({type:10,content});
  function heading(d){
    const title=words(d.title);if(!title)return '';
    return '## '+(d.url?'['+title.replace(/[[\]]/g,'\\$&')+']('+d.url.replace(/\(/g,'%28').replace(/\)/g,'%29')+')':title);
  }
  function small(d){
    let date='';
    if(d.timestamp){const t=['agora','now','ahora'].includes(d.timestamp)?Date.now():+new Date(d.timestamp);if(!Number.isFinite(t))throw Error('Data inválida.');date='<t:'+Math.floor(t/1000)+':f>';}
    const line=[words(d.footer),date].filter(Boolean).join(' • ');
    return line&&line.split('\n').filter(l=>l.trim()).map(l=>'-# '+l).join('\n');
  }
  const button=l=>({type:2,style:l.action?l.style||2:5,...(l.label?{label:l.label}:{}),...(l.action?{custom_id:'kea:'+l.id}:{url:l.url}),...(l.emoji?{emoji:{name:l.emoji}}:{})});
  // d is a draft as it is saved in data/embed-manager.json.
  function build(d){
    const inner=[],links=d.links||[],below=links.filter(l=>l.section===undefined),rows=[];
    const main=[heading(d),words(d.description)].filter(Boolean).join('\n'),images=[d.image,...(d.gallery||[])].filter(Boolean);
    const beside=(content,accessory)=>inner.push(accessory?{type:9,components:[text(content)],accessory}:text(content));
    const thumbnail=url=>url?{type:11,media:{url}}:null;
    // A thumbnail only exists beside a text. Alone, it is one more picture.
    if(main)beside(main,thumbnail(d.thumbnail));else if(d.thumbnail)images.unshift(d.thumbnail);
    (d.sections||[]).forEach((s,i)=>{
      const link=links.find(l=>l.section===i);
      if(s.divider&&inner.length)inner.push({type:14,divider:true,spacing:1});
      beside(words(s.text),link?button(link):thumbnail(s.image));
    });
    if(images.length)inner.push({type:12,items:images.map(url=>({media:{url}}))});
    const foot=small(d);if(foot)inner.push(text(foot));
    for(let i=0;i<below.length;i+=5)rows.push({type:1,components:below.slice(i,i+5).map(button)});
    if(!d.buttonsOutside)inner.push(...rows);
    const box={type:17,components:inner};if(d.hex&&!d.noColor)box.accent_color=parseInt(d.hex,16);if(d.spoiler)box.spoiler=true;
    return [...(words(d.content)?[text(words(d.content))]:[]),...(inner.length?[box]:[]),...(d.buttonsOutside?rows:[])];
  }
  // Every component, the nested ones included: that is how Discord counts them.
  const every=components=>(components||[]).flatMap(c=>[c,...every(c.components),...(c.accessory?[c.accessory]:[])]);
  function limit(components){
    const all=every(components),size=all.reduce((n,c)=>n+(c.type===10?c.content.length:0),0);
    if(size>TEXT_MAX)return 'O embed V2 inteiro pode ter até '+TEXT_MAX+' caracteres, com a mensagem de fora. Agora são '+size+'.';
    if(all.some(c=>c.type===12&&c.items.length>IMAGES_MAX))return 'O embed V2 aceita até '+IMAGES_MAX+' imagens na galeria.';
    if(all.length>PARTS_MAX)return 'O embed V2 aceita até '+PARTS_MAX+' partes e este tem '+all.length+'. Remova seções ou botões.';
    return '';
  }
  const empty=components=>!every(components).some(c=>c.type===10||c.type===12);
  // The {url} of each picture, so that uploaded files can be sent along.
  const media=components=>every(components).flatMap(c=>c.type===11?[c.media]:c.type===12?c.items.map(x=>x.media):[]);
  function payload(d){const components=build(d),problem=limit(components);if(problem)throw Error(problem);return {flags:FLAG,components,allowedMentions:{parse:[]}};}
  // Fields do not exist in V2: each one becomes a section.
  const sectionsFrom=fields=>(fields||[]).map((f,i)=>({text:'**'+f.name+'**\n'+f.value,image:'',divider:i===0}));
  // A V2 message never goes back to V1, so a V1 model opened by one of its buttons is shown as V2.
  function fromV1(d){
    const {authorName,authorIcon,authorUrl,footerIcon,fields,...rest}=d;
    return {...rest,version:2,footer:[words(authorName),words(d.footer)].filter(Boolean).join(' • '),sections:sectionsFrom(fields),gallery:[]};
  }
  // What the editor holds, without the parts that the chosen version does not have.
  function forVersion(d){
    if(Number(d.version)===2)return {...d,version:2,author:'',authorIcon:'',authorUrl:'',footerIcon:'',fields:[]};
    return {...d,version:1,sections:[],gallery:[],spoiler:false,noColor:false,buttonsOutside:false,buttons:(d.buttons||[]).filter(b=>b?.section===undefined)};
  }
  // The editor's names turned into the saved ones, for the preview and the checks.
  function fromEditor(d){
    const link=b=>['URL externa','Canal Discord','Mensagem Discord'].includes(b.type);
    return {...d,description:d.desc,thumbnail:d.thumb,hex:String(d.color||'').replace('#',''),timestamp:d.timestamp?'agora':'',links:(d.buttons||[]).map(b=>({label:b.label,emoji:b.emoji,section:b.section,...(link(b)?{url:b.target}:{action:'preview',id:'preview',style:Number(b.style)||2})}))};
  }
  const api={FLAG,IMAGES_MAX,build,limit,empty,media,payload,sectionsFrom,fromV1,forVersion,fromEditor};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else window.EmbedV2=api;
})();
