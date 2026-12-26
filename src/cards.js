'use strict';
// Regras do 21 e os desenhos dos jogos: cartas e roleta. Cada carta é um número de 0 a 51.
const {renderQueue}=require('./render-queue');
const RANKS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const SUITS=['de copas','de ouros','de paus','de espadas'];
const rank=card=>card%13,suit=card=>Math.floor(card/13);
function deck(random){
  const cards=Array.from({length:52},(_,n)=>n);
  for(let i=51;i>0;i--){const j=random(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];}
  return cards;
}

// 21: figuras valem 10, e o ás vale 11 ou 1.
function points(cards){
  let sum=0,aces=0;
  for(const c of cards){const r=rank(c);if(r===12){aces++;sum+=11;}else sum+=Math.min(10,r+2);}
  while(sum>21&&aces){sum-=10;aces--;}
  return sum;
}
const natural=cards=>cards.length===2&&points(cards)===21;
// Estourou vale 0, e 21 nas duas primeiras cartas ganha de 21 com mais cartas.
const strength=cards=>natural(cards)?22:points(cards)>21?0:points(cards);

const WIDTH=820,HEIGHT=250,W=146,H=206;
const SHAPES=[
  '<path d="M0 44C-50 10-52-16-44-30-34-48-10-46 0-24 10-46 34-48 44-30 52-16 50 10 0 44Z"/>',
  '<path d="M0-48 36 0 0 48-36 0Z"/>',
  '<circle cx="0" cy="-23" r="21"/><circle cx="-23" cy="10" r="21"/><circle cx="23" cy="10" r="21"/><path d="M-7-8H7C7 20 10 34 20 46H-20C-10 34-7 20-7-8Z"/>',
  '<path d="M0-48C8-28 46-8 46 14 46 34 18 38 6 22 8 34 12 40 20 48H-20C-12 40-8 34-6 22-18 38-46 34-46 14-46-8-8-28 0-48Z"/>'
];
const INK=['#e5337a','#e5337a','#33203a','#33203a'];
// Topo e altura de cada desenho acima: todo naipe sai com a mesma altura e centralizado no ponto pedido.
const BOX=[[-42.2,86.2],[-48,96],[-44,90],[-48,96]];
const mark=(s,x,y,height)=>{const [top,full]=BOX[s],k=height/full;return '<g transform="translate('+x+' '+(y-(top+full/2)*k).toFixed(2)+') scale('+k.toFixed(4)+')" fill="'+INK[s]+'">'+SHAPES[s]+'</g>';};
const label=(s,value,x,y,size)=>'<text x="'+x+'" y="'+y+'" font-family="Inter" font-weight="900" font-size="'+size+'" text-anchor="middle" fill="'+INK[s]+'"'+(value==='10'?' letter-spacing="-3" dx="1.5"':'')+'>'+value+'</text>';
function drawCard(card,x,y){
  const at='<g transform="translate('+x.toFixed(1)+' '+y+')">',base='<rect x="0" y="4" width="'+W+'" height="'+H+'" rx="16" fill="#000" opacity=".3"/>';
  if(card===null)return at+base+'<rect width="'+W+'" height="'+H+'" rx="16" fill="#fff6fa"/><rect x="8" y="8" width="'+(W-16)+'" height="'+(H-16)+'" rx="10" fill="#f16b9f"/><g fill="none" stroke="#ffb3cf" stroke-width="5"><rect x="20" y="20" width="'+(W-40)+'" height="'+(H-40)+'" rx="6"/></g><g transform="translate('+W/2+' '+(H/2-.6)+') scale(.67)" fill="#fff6fa">'+SHAPES[0]+'</g></g>';
  const s=suit(card),r=rank(card),name=RANKS[r],corner=label(s,name,28,43,36)+mark(s,28,63,24);
  return at+base+'<rect width="'+W+'" height="'+H+'" rx="16" fill="#fff9fc"/>'+corner+'<g transform="rotate(180 '+W/2+' '+H/2+')">'+corner+'</g>'+mark(s,W/2,H/2,58)+'</g>';
}
function handSvg(cards){
  const step=Math.min(W+10,(WIDTH-40-W)/Math.max(1,cards.length-1)),left=(WIDTH-W-step*(cards.length-1))/2;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+WIDTH+'" height="'+HEIGHT+'" viewBox="0 0 '+WIDTH+' '+HEIGHT+'"><rect width="'+WIDTH+'" height="'+HEIGHT+'" rx="22" fill="#4a1f38"/>'+cards.map((c,i)=>drawCard(c,left+step*i,20)).join('')+'</svg>';
}

// Roleta europeia, na ordem da roda.
const WHEEL=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const RED=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const colorOf=n=>!n?'green':RED.has(n)?'red':'black';
const PAINT={green:'#2f9e6b',red:'#e5337a',black:'#33203a'};
function wheelSvg(number){
  const slice=Math.PI*2/37,at=(angle,r)=>(Math.sin(angle)*r).toFixed(1)+' '+(-Math.cos(angle)*r).toFixed(1);
  let pockets='';
  WHEEL.forEach((n,i)=>{
    const angle=i*slice;
    pockets+='<path d="M'+at(angle-slice/2,176)+'A176 176 0 0 1 '+at(angle+slice/2,176)+'L'+at(angle+slice/2,112)+'A112 112 0 0 0 '+at(angle-slice/2,112)+'Z" fill="'+PAINT[colorOf(n)]+'" stroke="#ffd6e6" stroke-width="1.5"/>'
      +'<text transform="rotate('+(i*360/37).toFixed(2)+') translate(0 -154)" font-family="Inter" font-weight="700" font-size="17" text-anchor="middle" fill="#fff">'+n+'</text>';
  });
  const ball=at(WHEEL.indexOf(number)*slice,130).split(' ');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="820" height="420" viewBox="0 0 820 420"><rect width="820" height="420" rx="22" fill="#4a1f38"/><g transform="translate(230 210)"><circle r="190" fill="#f16b9f"/><circle r="180" fill="#fff6fa"/>'+pockets
    +'<circle r="112" fill="#f16b9f"/><circle r="100" fill="#5d2847"/><circle r="26" fill="#f16b9f"/><circle cx="'+ball[0]+'" cy="'+ball[1]+'" r="10" fill="#fff" stroke="#2b0f20" stroke-width="3"/></g>'
    +'<rect x="500" y="100" width="220" height="220" rx="30" fill="'+PAINT[colorOf(number)]+'" stroke="#ffd6e6" stroke-width="6"/><text x="610" y="253" font-family="Inter" font-weight="900" font-size="122" text-anchor="middle" fill="#fff">'+number+'</text></svg>';
}
const handImage=cards=>renderQueue.render(handSvg(cards)),wheelImage=number=>renderQueue.render(wheelSvg(number));
module.exports={RANKS,SUITS,rank,suit,deck,points,natural,strength,colorOf,handSvg,wheelSvg,handImage,wheelImage};
