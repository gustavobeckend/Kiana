'use strict';
const { SlashCommandBuilder, MessageFlags }=require('discord.js');
const { randomUUID }=require('node:crypto');
const { translator,localizations }=require('./i18n');
const HELP_IDLE_MS=300000;
const command=new SlashCommandBuilder().setName('help').setDescription('Exibe o painel de comandos da Kiana').setDescriptionLocalizations(localizations('Show Kiana command panel','Muestra el panel de comandos de Kiana','Exibe o painel de comandos da Kiana')).setDMPermission(false);
const categories=[
  // Novidade: título, descrição e comandos onde ela aparece.
  {name:'Novidades',items:[],news:[
    ['Contas do banco e itens premium','O banco guarda até 100.000 de todo mundo, e as contas Gold, Platinum, Black e Infinite levam até 5.000.000. Cada conta rende mais e abre a própria loja na aba Premium, com 8 itens e 5 usáveis.',['banco','loja']],
    ['Mais ganhos em cada conta','O prêmio do /daily, a aposta máxima e o quanto dá para mandar por semana sobem com a conta do banco. Carteiras cheias também perdem mais em roubos, até 30.000.',['daily','apostar','pay']],
    ['Loterias das contas','Além da normal, cada conta do banco abre uma loteria: Gold, Platinum, Black e Infinite, com prêmios de 100.000 a 2.000.000. O sorteio é no domingo.',['loteria']],
    ['Comandos com k.','Todo comando também funciona por mensagem, com k. no lugar da barra: k.daily, k.perfil ou k.pay @membro 50. A resposta aparece no canal, para todos.',['daily','profile','pay']],
    ['Marcações com chaves nos textos','No site, digite { nos textos do embed e da Entrada e Saída para marcar pessoas, cargos e canais, ou pôr o nome do servidor, a data e mais.',['embed']],
    ['Trocas entre membros','Troca itens guardados, mimos ou uma missão rara com outro membro. Só vale quando os dois confirmam.',['trocar']],
    ['Empregos privilegiados','Se um administrador ligar, uma missão rara, épica ou lendária pode dar um dos nove empregos que pagam acima do limite. Cada um tem duas vagas.',['missoes','emprego','demitir']],
    ['Loteria e itens novos','Compre bilhetes para o sorteio de domingo. Na loja: Luva de ladrão, Armadilha, Hora extra, Seguro de bomba e Refresh de missão.',['loteria','loja']],
    ['21, caça-níquel e roleta','Jogue 21 contra a Kiana, sozinho ou com até 5 pessoas, gire o caça-níquel ou aposte na roleta.',['21','slots','roleta']],
    ['Cargos de apostador','Lucre em apostas para virar Apostador, Apostador Experiente e Grande Apostador, e apostar até 30.000, ou mais com uma conta do banco.',['apostar','21','slots','roleta']],
    ['Mimos, banco e loja','Ganhe mimos conversando, em call, subindo de nível e nas missões do dia. Guarde no banco ou gaste em cargos, poderes e itens.',['loja','banco','daily','missoes']]
  ]},
  {name:'Bombas',items:[
    ['bombs','Ativa, desativa e configura bombas, durações, chances, canais e cargos imunes.','bombas','bombas','bombs'],
    ['leaderboard-bomb','Exibe a classificação de pontos de bombas do servidor.','leaderboard-bomb','leaderboard-bomb','leaderboard-bomb','page'],
    ['leaderboard-global-bomb','Exibe a classificação global de pontos de bombas.','leaderboard-global-bomb','leaderboard-global-bomb','leaderboard-global-bomb','page']
  ]},
  {name:'Atividade e XP',items:[
    ['profile','Exibe o perfil com bombas, pontos, XP, nível, mensagens e tempo em call. No seu, o botão Editar perfil abre o site.','perfil','perfil','profile','user'],
    ['leaderboard-xp','Exibe o ranking de XP do servidor.','leaderboard-xp','leaderboard-xp','leaderboard-xp','page'],
    ['leaderboard-global-xp','Exibe o ranking global de XP.','leaderboard-global-xp','leaderboard-global-xp','leaderboard-global-xp','page'],
    ['leaderboard-call','Exibe o ranking por tempo em call.','leaderboard-call','leaderboard-call','leaderboard-call','page'],
    ['leaderboard-messages','Exibe o ranking por quantidade de mensagens enviadas.','leaderboard-messages','leaderboard-messages','leaderboard-messages','page']
  ]},
  {name:'Perfil',items:[
    ['profile','Personaliza o perfil.','perfil','perfil','profile','config'],
    ['background','Escolhe o background do perfil pelo Duality.','background','background','background'],
    ['moldura','Exibe ou equipa molduras disponíveis.','moldura','marco','frame','frame'],
    ['layout','Altera o layout do perfil.','layout','diseno','layout','layout'],
    ['rep','Dá reputação a outro membro, uma vez a cada 24 horas.','rep','rep','rep','member'],
    ['casar','Envia um pedido de casamento.','casar','casarse','marry','member'],
    ['divorciar','Encerra o casamento.','divorciar','divorciarse','divorce','confirm']
  ]},
  {name:'Configuração',items:[
    ['xp','Ativa ou desativa o XP, configura cargos por nível e o canal de level-up. Novas patentes por mensagem são anunciadas no chat de origem.','xp','xp','xp'],
    ['placar','Fixa num canal um leaderboard que se atualiza sozinho. Sem canal, desliga.','placar','marcador','scoreboard','board'],
    ['lang','Altera o idioma do bot no servidor.','lang','lang','lang','language']
  ]},
  {name:'Administração',items:[
    ['reset-user','Zera XP, bombas ou ambos.','reset-user','reset-user','reset-user','reset-user'],
    ['reset-server','Zera XP, bombas ou ambos.','reset-server','reset-server','reset-server','reset-server'],
    ['log','Configura os logs pelo Duality.','log','log','log','log']
  ]},
  {name:'Embeds',items:[['embed','Cria e gerencia embeds publicados por webhook, com botões e cargos por reação.','embed','embed','embed']]},
  {name:'Economia',items:[
    ['loja','Abre a loja de cargos temporários, poderes e itens dos mercadores. Na aba Premium, cada conta do banco abre a própria loja.','loja','tienda','shop'],
    ['banco','Mostra sua carteira e seu banco, com botões para depositar e sacar. O banco guarda até 100.000, e as contas da loja levam até 5.000.000. Só a carteira pode ser roubada ou perder mimos na bomba.','banco','banco','bank'],
    ['daily','Sorteia o prêmio do dia, de 200 a 5.800 mimos. Quanto maior, mais raro. As contas do banco multiplicam: Gold 2, Platinum 4, Black 6 e Infinite 10.','daily','daily','daily'],
    ['missoes','Mostra as três missões do dia, o seu progresso e a missão rara, épica ou lendária. É onde você usa o Refresh de missão.','missoes','misiones','missions'],
    ['emprego','Mostra os empregos e salários, os privilegiados, e deixa escolher uma vaga aberta.','emprego','empleo','job'],
    ['pay','Manda mimos para outro membro. Por semana, cada pessoa manda até 100.000 e recebe até 150.000, contando trocas e compras de mercadores. Os limites sobem com a conta do banco, até 500.000 e 750.000.','pay','pay','pay','pay'],
    ['trocar','Troca itens guardados, mimos ou uma missão rara com outro membro. Só vale quando os dois confirmam.','trocar','intercambiar','trade','member'],
    ['demitir','Pede demissão de um emprego seu, com confirmação. Quem sai de um privilegiado volta a receber missões raras, épicas e lendárias.','demitir','renunciar','resign'],
    ['apostar','Aposta até 1.000 mimos no cara ou coroa. O lucro em apostas dá cargos que sobem o limite em todos os jogos: 50.000 para apostar até 5.000, 200.000 para 15.000 e 500.000 para 30.000. As contas do banco multiplicam o limite, até 5 vezes na Infinite.','apostar','apostar','bet','bet'],
    ['21','Abre uma mesa de 21. A Kiana sempre joga e põe a mesma aposta. Com até 5 pessoas, a melhor mão leva tudo. As cartas aparecem só para você.','21','21','21','stake'],
    ['slots','Gira o caça-níquel. Dois iguais pagam 1,5 vez a aposta, três pagam 8, e três Mimos pagam 20.','slots','slots','slots','stake'],
    ['roleta','Aposta na roleta. Cor, par ou ímpar e metade pagam 2 vezes a aposta; acertar o número paga 36.','roleta','ruleta','roulette','wheel'],
    ['loteria','Abre a loteria da semana. Escolha 5 números de 1 a 30: com 5 acertos leva o prêmio acumulado, com 4 ou 3 leva uma parte. Cada conta do banco abre outra loteria, com prêmio maior.','loteria','loteria','lottery'],
    ['roubar','Tenta roubar quem deixou mimos fora do banco. Se falhar, paga multa. Só para profissões que roubam.','roubar','robar','rob','member'],
    ['inventario','Mostra seus poderes ativos e os itens que você comprou.','inventario','inventario','inventory'],
    ['vender','Coloca à venda um item criado por você ou um cargo seu. Sem opções, mostra o que você vende.','vender','vender','sell','sell']
  ]},
  {name:'Ajuda',items:[
    ['help','Exibe este painel de comandos.','help','help','help']
  ]}
];
function commandSyntax(item,clientLocale){
  const lang=clientLocale==='pt-BR'?'pt':clientLocale?.startsWith('es')?'es':'en';
  const name=item[lang==='pt'?2:lang==='es'?3:4];
  const option=item[5];
  const kind=lang==='en'?'type':'tipo',user=lang==='en'?'user':'usuario',channel=lang==='en'?'channel':'canal';
  if(option==='reset-user'||option==='reset-server'){const target=option==='reset-user'?user+':@user ':'';return {name,syntax:'/'+name+' '+target+kind+':<xp|bomb|all>',example:'/'+name+' '+target+kind+':xp'};}
  const amount=lang==='en'?'amount':lang==='es'?'cantidad':'valor',side=lang==='en'?'side':'lado',itemName=lang==='en'?'name':lang==='es'?'nombre':'nome',price=lang==='en'?'price':lang==='es'?'precio':'preco';
  const extra={wheel:['<'+amount+'> ['+(lang==='en'?'bet':lang==='es'?'apuesta':'aposta')+'] ['+(lang==='en'?'number':'numero')+']',amount+':100 '+(lang==='en'?'number':'numero')+':7'],stake:['<'+amount+'>',amount+':100'],pay:['<'+user+'> <'+amount+'>',user+':@user '+amount+':50'],bet:['<'+amount+'> <'+side+'>',amount+':100 '+side+':'+(lang==='en'?'Heads':'Cara')],sell:['['+itemName+'] ['+price+'] [...]',itemName+':VIP '+price+':500'],board:[kind+':<xp|call|...> ['+channel+']',kind+':xp '+channel+':#ranking'],config:['config:<site|disc|cancel>','config:disc'],frame:[lang==='en'?'[name]':lang==='es'?'[nombre]':'[nome]',(lang==='en'?'name':lang==='es'?'nombre':'nome')+':Glacial'],layout:[kind+':<classic|horizontal|minimal>',kind+':horizontal'],member:['<'+user+'>',user+':@user'],confirm:[(lang==='en'?'confirm':'confirmar')+':True',(lang==='en'?'confirm':'confirmar')+':True']};if(extra[option])return {name,syntax:'/'+name+' '+extra[option][0],example:'/'+name+' '+extra[option][1]};
  if(option==='log')return {name,syntax:'/'+name,example:'/'+name};
  const optionName=option==='page'?(lang==='en'?'page':'pagina'):option==='user'?(lang==='en'?'user':'usuario'):option==='language'?(lang==='en'?'language':'idioma'):'';
  const syntax='/'+name+(optionName?' '+(option==='language'?optionName+':<pt-br|en|es>':'['+optionName+']'):'');
  const example='/'+name+(optionName?' '+optionName+':'+(option==='page'?'2':option==='user'?'@user':'pt-br'):'');
  return {name,syntax,example};
}
const requirements={vender:'Cargo de mercador',embed:'Administrador',bombs:'Gerenciar Servidor',lang:'Gerenciar Servidor',placar:'Gerenciar Servidor',xp:'Gerenciar Servidor e Gerenciar Cargos','reset-user':'Administrador','reset-server':'Administrador','log':'Administrador'};
const sessions=new Map();
const display=content=>({type:10,content});
const separator=()=>({type:14,divider:true,spacing:1});
const row=(...components)=>({type:1,components});
function helpComponents(config,owner,id,page=0,clientLocale='pt-BR',expires=Date.now()+HELP_IDLE_MS,disabled=false){
  const t=translator(config),category=categories[page];
  const custom=action=>'kh:'+owner+':'+id+':'+action+':'+expires;
  const components=[display('# '+t(category.name)),separator()];
  for(const [title,text,keys] of category.news||[]){
    const commands=keys.map(key=>'`/'+commandSyntax(categories.flatMap(c=>c.items).find(item=>item[0]===key),clientLocale).name+'`');
    components.push(display(['## '+t(title),t(text),commands.join(' ')].join('\n')));
  }
  for(const item of category.items){
    const {name,syntax,example}=commandSyntax(item,clientLocale);
    const lines=['## /'+name,t(item[1]),'**'+t('Sintaxe')+':** `'+syntax+'`'];
    if(requirements[item[0]])lines.push('-# '+t('Permissão necessária')+': '+t(requirements[item[0]]));
    if(item[5])lines.push('**'+t('Exemplo')+':** `'+example+'`');
    components.push(display(lines.join('\n')));
  }
  components.push(separator(),display('-# Kiana '+t('Categoria')+' '+(page+1)+' '+t('de')+' '+categories.length+'. '+t('Também com k. no lugar da /')));
  components.push(row({type:3,custom_id:custom('select'),placeholder:t('Selecionar categoria'),disabled,min_values:1,max_values:1,options:categories.map((c,n)=>({label:t(c.name),value:String(n),default:n===page}))}));
  components.push(row({type:2,custom_id:custom(String(Math.max(0,page-1))),emoji:{name:'◀️'},style:2,disabled:disabled||page===0},{type:2,custom_id:custom(String(Math.min(categories.length-1,page+1))),emoji:{name:'▶️'},style:2,disabled:disabled||page===categories.length-1}));
  return [{type:17,accent_color:0xf16b9f,components}];
}
function arm(session,i){
  clearTimeout(session.timer);
  const expires=session.expires;
  session.timer=setTimeout(()=>{
    if(sessions.get(session.id)!==session||session.expires!==expires)return;
    sessions.delete(session.id);
    void i.editReply({components:helpComponents(session.config,session.owner,session.id,session.page,session.locale,expires,true)}).catch(()=>{});
  },Math.max(0,expires-Date.now()));
  session.timer.unref();
}
async function handleHelp(i,store){
  const slash=i.isChatInputCommand()&&i.commandName==='help';
  const component=(i.isButton()||i.isStringSelectMenu())&&i.customId.startsWith('kh:');
  if(!slash&&!component)return false;
  if(slash){
    const config=i.guildId?store.get(i.guildId):{};
    const session={id:randomUUID().replace(/-/g,''),owner:i.user.id,guildId:i.guildId,locale:i.locale,config,page:0,expires:Date.now()+HELP_IDLE_MS};
    await i.reply({components:helpComponents(config,session.owner,session.id,0,session.locale,session.expires),flags:MessageFlags.Ephemeral|MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}});
    sessions.set(session.id,session);arm(session,i);return true;
  }
  const [,owner,id,action,expiry]=i.customId.split(':');
  const session=sessions.get(id);
  // Interações expiradas ou de outro usuário são ignoradas sem enviar avisos.
  if(!session||owner!==i.user.id||owner!==session.owner||session.guildId!==i.guildId||Number(expiry)!==session.expires||session.expires<=Date.now()||session.busy){
    await i.deferUpdate().catch(()=>{});return true;
  }
  const page=Number(i.isStringSelectMenu()?i.values[0]:action);
  if(!Number.isInteger(page)||page<0||page>=categories.length){await i.deferUpdate().catch(()=>{});return true;}
  session.busy=true;clearTimeout(session.timer);
  try{
    const config=i.guildId?store.get(i.guildId):{},expires=Math.max(Date.now()+HELP_IDLE_MS,session.expires+1);
    await i.update({components:helpComponents(config,owner,id,page,i.locale,expires),allowedMentions:{parse:[]}});
    Object.assign(session,{config,page,locale:i.locale,expires});arm(session,i);
  }catch(error){arm(session,i);throw error;}
  finally{session.busy=false;}
  return true;
}
module.exports={command,handleHelp,helpComponents,commandSyntax,HELP_IDLE_MS,categories};
