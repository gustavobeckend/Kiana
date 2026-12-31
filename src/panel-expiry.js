'use strict';
// Desliga os botões das respostas de comandos depois de 5 minutos sem uso. Só vale para mensagens que responderam a um
// comando: placares fixos, anúncios e painéis publicados pelo site nunca vencem. O mesmo código está na Nyvora.
const {MessageFlags}=require('discord.js');
const PANEL_IDLE_MS=300000,TOKEN_MS=870000; // O Discord aceita editar a resposta de uma interação por 15 minutos.
const INTERACTIVE=[2,3,5,6,7,8]; // Botão e os cinco tipos de menu.
const plain=value=>JSON.parse(JSON.stringify(value??[]));
function controls(node){
  if(Array.isArray(node))return node.flatMap(controls);
  if(!node||typeof node!=='object')return [];
  const inside=controls([...(node.components??[]),node.accessory,node.component]);
  return INTERACTIVE.includes(node.type)&&node.custom_id?[node,...inside]:inside;
}
// Links não têm custom_id e continuam funcionando.
function disabled(components){const copy=plain(components);for(const control of controls(copy))control.disabled=true;return copy;}
const keyOf=message=>message.interactionMetadata?.id??message.id;

class PanelExpiry{
  // expires(customId): o botão é de uma resposta que vence. notice(i): o aviso para quem clica depois.
  constructor(expires,notice){Object.assign(this,{expires,notice,panels:new Map(),seen:new WeakMap()});}
  // Antes de atender a interação. Devolve true quando o painel já venceu e o clique foi respondido aqui.
  async open(i){
    if(i.isMessageComponent?.()&&this.isOver(i)){
      const note={content:this.notice(i),flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
      try{await i.update({components:disabled(i.message.components)});await i.followUp(note);}
      catch{await (i.replied||i.deferred?i.followUp(note):i.reply(note)).catch(()=>{});}
      return true;
    }
    const seen={mode:null,components:undefined,edit:i.editReply?.bind(i)};this.seen.set(i,seen);
    const watch=(name,mode)=>{
      if(typeof i[name]!=='function')return;
      const original=i[name].bind(i);
      i[name]=async payload=>{
        const result=await original(payload);
        if(mode)seen.mode=mode;
        if(payload?.components){seen.components=payload.components;seen.late?.();}
        return result;
      };
    };
    watch('reply','reply');watch('deferReply','reply');watch('update','update');watch('deferUpdate','update');watch('editReply');
    return false;
  }
  // Depois de atender: começa ou renova a contagem do painel.
  settle(i){
    const seen=this.seen.get(i);if(!seen)return;
    this.seen.delete(i);
    const message=i.message&&!i.fromMessage?keyOf(i.message):undefined;
    if(seen.mode!=='update'&&message)this.renew(message);
    if(!seen.mode)return;
    const key=seen.mode==='update'?message:i.fromMessage?i.sent?.id:i.id;
    if(!key)return;
    const limit=i.fromMessage?Infinity:Date.now()+TOKEN_MS,arm=()=>this.arm(key,seen.components,limit,components=>seen.edit({components}));
    if(seen.components===undefined)this.renew(key);else arm();
    // O comando ainda pode mudar a mensagem depois, por exemplo quando acaba um prazo dele.
    seen.late=arm;
  }
  isOver(i){
    const {message}=i;
    if(!this.expires(i.customId)||!(message?.interactionMetadata||message?.reference))return false;
    const panel=this.panels.get(keyOf(message));
    if(panel)return Date.now()>=panel.until;
    // Sem a contagem na memória (a Kiana reiniciou), vale a última mudança da mensagem. As duas horas são do Discord.
    return i.createdTimestamp-(message.editedTimestamp||message.createdTimestamp)>=PANEL_IDLE_MS;
  }
  arm(key,components,limit,edit){
    clearTimeout(this.panels.get(key)?.timer);this.panels.delete(key);
    if(!controls(plain(components)).some(control=>this.expires(control.custom_id)))return;
    const off=disabled(components);this.schedule(key,{limit,disable:()=>edit(off)});
  }
  renew(key){const panel=this.panels.get(key);if(panel){clearTimeout(panel.timer);this.schedule(key,panel);}}
  schedule(key,{limit,disable}){
    const until=Math.min(Date.now()+PANEL_IDLE_MS,limit);
    const timer=setTimeout(()=>{
      this.panels.delete(key);
      // A mensagem pode ter sido apagada. Se os botões ficarem, o clique ainda é recusado.
      void disable().catch(()=>{});
    },Math.max(0,until-Date.now()));
    timer.unref?.();this.panels.set(key,{until,limit,disable,timer});
  }
}
// Mesas de 21 e trocas têm prazo próprio.
const isPanel=id=>/^(leaderboard:|marriage:|profile:frame:|xp:|bomb:|ke:|eco:(?!mesa:|troca:))/.test(id);
module.exports={PanelExpiry,isPanel,PANEL_IDLE_MS};
