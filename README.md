# BotOfcPerlica / Kiana

Bot Discord em Node.js com sorteio de bombas por mensagem e painel administrativo com Embed tradicional.

## Instalação

Requer Node.js 22 ou superior. No Discord Developer Portal, crie um bot e convide-o com os escopos bot e applications.commands. Conceda Moderar Membros, Ver Canais e Enviar Mensagens (inclusive em threads, se usadas). O cargo do bot precisa estar acima dos membros que podem receber timeout. Para logs de mensagens e perfil, habilite Message Content Intent e Server Members Intent no Developer Portal.

1. Execute `npm install`.
2. Copie `.env.example` para `.env` e preencha DISCORD_TOKEN. Nunca publique esse token.
3. Opcionalmente, defina DISCORD_GUILD_ID para registrar o comando em um servidor de teste.
4. Execute `npm start`.
5. Use `/bombas` com a permissão Gerenciar Servidor clique em Ativar, selecione os canais de texto e confirme a ativação.

## Mecânica

Cada mensagem elegível recebe um sorteio único. Uma mensagem pode gerar no máximo uma bomba. As chances são absolutas por mensagem, não condicionais à ocorrência de outra bomba.

| Duração | Chance inicial |
| --- | ---: |
| 3min | 0,1% |
| 5min | 0,01% |
| 7min | 0,008% |
| 10min | 0,006% |
| 15min | 0,004% |
| 30min | 0,002% |
| 45min | 0,0015% |
| 1h | 0,001% |
| 2h | 0,0005% |
| 6h | 0,0002% |
| 24h | 0,0001% |

Bots, webhooks, mensagens de sistema, dono, administradores, membros não moderáveis, membros já em timeout e cargos imunes configurados são ignorados antes do sorteio. Não é feita requisição REST por mensagem comum. A proteção por membro evita timeouts concorrentes. Após aplicar a punição, o bot anuncia a bomba no canal e registra o evento no console.

## Painel

O comando /bombas abre um painel privado com Embed tradicional e bombas organizadas em campos inline. É possível ativar/desativar, criar, editar duração e chance, excluir com confirmação e escolher cargos imunes. A seleção de cargos substitui a lista anterior; limpe a seleção para remover todas as imunidades adicionais. Cada servidor tem sua configuração em data/guilds.json, persistida localmente. Mantenha esse diretório em um volume persistente no ambiente de hospedagem. Execute apenas uma instância por arquivo de configuração.

O sistema começa desativado para evitar punições inesperadas. As bombas só são sorteadas nos canais selecionados (até 25 canais de texto ou de anúncios). Para ativar, selecione pelo menos um canal e confirme; o botão Canais permite alterar a seleção enquanto ativo. Remover todos os canais desativa o sistema. Configurações anteriores sem seleção são desativadas na primeira leitura, preservando bombas, imunidades e estatísticas. Limites: 25 bombas por servidor, 25 cargos imunes, duração de 1 minuto a 28 dias, chance mínima 0,000001%, soma máxima 100%. As chances iniciais são propostas e podem ser alteradas. Alterações entram em vigor imediatamente. O formulário aceita números inteiros em minutos (ex.: 7), unidades abreviadas (1m, 1min, 1h, 1hr, 1d), por extenso (1 hora, 2 dias) e durações compostas (1h30m, 1d 2h 3min). Use unidades inteiras em ordem decrescente; para uma hora e meia, digite 1h30m.

## Perfil e ranking

- `/profile`: card animado WebP (PNG se necessário) com avatar circular, nome, usuário, bombas recebidas, pontos, posição no ranking, cargos imunes e imunidade automática.
- `/profile usuario:@membro`: consulta outro membro do servidor.
- No próprio perfil, o botão **Editar perfil** abre Meu Perfil no Duality.
- `/background`: abre a seleção de fundos animados no Duality.
- `/leaderboard-bomb`: card PNG horizontal, com o primeiro colocado em destaque à esquerda e a classificação à direita. Ordena por pontos, com desempate por número de bombas e depois ID.
- `/leaderboard-bomb pagina:2`: consulta as páginas seguintes (10 posições por página; o líder global fica em destaque em todas as páginas).

A pontuação é calculada pela fórmula `max(1, round(10 * sqrt(0.1 / chancePercentual)))`. Uma bomba de 0,1% vale 10 pontos; uma de 0,0001% vale 316. O valor é registrado no momento da aplicação bem-sucedida do timeout. Alterações nas chances não modificam pontuações anteriores. Os dados são independentes por servidor, preservados em data/guilds.json e compatíveis com configurações antigas. O histórico começa na instalação desta atualização; não há importação de punições passadas. O ranking conserva participantes que saíram do servidor.

Os cards são produzidos localmente usando SVG, `@resvg/resvg-wasm` e fontes DejaVu instaladas pelo npm. Não depende de canvas nativo nem de serviço externo de renderização. Os avatares são consultados no CDN do Discord, com fallback para iniciais. Se a renderização falhar, o bot envia o perfil ou ranking em embed. Após atualizar, execute `npm install` para instalar as novas dependências.

Os botões **Anterior** e **Próxima** trocam a página de qualquer leaderboard. As setas mostram quantas posições cada pessoa subiu ou desceu na última mudança e somem depois de 7 dias; as posições (até a 500ª) ficam em `data/leaderboards.json` e são conferidas a cada 10 minutos.

`/placar tipo canal` (Gerenciar Servidor) fixa num canal um leaderboard que se atualiza sozinho a cada 10 minutos. Vem desligado, e há um por tipo: bombas, XP, call, mensagens, XP global e bombas globais. Sem canal, desliga e apaga a mensagem. A Kiana precisa ver o canal, enviar mensagens e anexar arquivos. Também dá para configurar no Duality, em Sistema de Level.

## Economia

Vem desligada; um administrador liga no Duality, na página Economia. A moeda é o **Mimo**, e a Kiana cadastra o emoji dela (`assets/economy/mimo.png`) e os ícones das telas (`assets/economy/icons`) na própria aplicação ao iniciar, e troca sozinha o emoji de um PNG que mudou. Os saldos são por servidor e ficam em `data/economy.sqlite`.

- **Ganhar:** 1 a 3 por mensagem (uma por minuto), 1 por minuto em call com mais alguém, `/daily` (sorteio de 200 a 5.800, quanto maior mais raro; vale 2, 4, 6 ou 10 vezes mais nas contas Gold, Platinum, Black e Infinite), 20 × o nível alcançado, três missões por dia, salário do emprego, rendimento do banco (0,5% ao dia), `/pay`, `/apostar` e `/roubar`.
- **Perder:** compras, apostas, `/pay`, roubo e bomba (5% da carteira, até 500; carteiras grandes perdem 3% em bombas e 2% em cada roubo, até 30.000 por roubo e 60.000 por dia somando os dois). O banco nunca é roubado, e guarda 100.000, mais 10.000 por Cofre maior (até 10). As contas da aba Premium da loja, compradas em ordem e pagas com carteira e banco juntos, trocam esse limite: Gold 250.000, Platinum 1.000.000, Black 3.500.000 e Infinite 5.000.000. Só uma parte do saldo rende, de 100.000 a 400.000, conforme a conta (`RULES.bank`). As contas também rendem mais que o rendimento do servidor: 0,5 ponto na Gold, 1,5 na Platinum, 2,5 na Black e 3,5 na Infinite, até 4% ao dia. Cada conta custa o que a anterior guarda mais uma parte (20% na Gold, 80% nas outras) que precisa ser juntada fora do banco: Cofres não aumentam a parte que o banco paga, e mimos sacados há menos de 24 horas não contam. Cada conta abre a própria loja, com 8 itens e 5 usáveis (campo `shop` em `POWERS`); itens do mesmo tipo (`family`) não somam, vale o melhor.
- **Limites dos poderes:** por pessoa, com a semana virando na segunda à meia-noite de Brasília (`POWERS`, em `src/economy.js`). Compras por semana e máximo junto: Refresh de missão 3 e 3 (e 3 usos por semana), Imunidade a bomba 3 e 48 horas, XP em dobro 7 e 3 horas, Escudo 4 e 24 horas, Hora extra 3 e 48 horas, Luva de ladrão 5 e 1. Pé de coelho, Armadilha e Seguro: um de cada vez.
- **Jogos:** `/21` abre uma mesa no canal, e cada pessoa vê as próprias cartas numa mensagem só dela. Sozinho, é contra a Kiana. Com 2 a 5 pessoas, ela é mais uma na mesa: põe a mesma aposta, pede carta até 17 e pode levar tudo; a melhor mão ganha, e empate divide. Em grupo, o que passa de uma pessoa para outra conta no limite semanal de transferências, e o lucro não conta para os cargos de apostador. `/slots` é o caça-níquel e `/roleta`, a roleta. O Pé de coelho vale para a próxima aposta: o lucro vem 1,5 vez maior ou, na derrota, 35% da aposta volta, contando só os primeiros 30.000. A aposta máxima é 1.000, multiplicada pela conta: 1,5 na Gold, 2 na Platinum, 3 na Black e 5 na Infinite, também sobre os cargos abaixo. O lucro em apostas (ganhos menos perdas, por servidor) dá um cargo, criado na primeira vez que alguém chega nele: **Apostador** (50.000, aposta até 5.000), **Apostador Experiente** (200.000, até 15.000) e **Grande Apostador** (500.000, até 30.000). O novo substitui o anterior. Se a Kiana reiniciar no meio de uma partida, a aposta volta.
- **Loteria:** `/loteria` vende bilhetes (5 números de 1 a 30, até 10 por pessoa em cada loteria) para o sorteio de domingo às 20h de Brasília. São cinco, cada uma com o próprio prêmio, que soma tudo que foi pago nela: a normal, para todos (bilhete 100, começa em 20.000), e a de cada conta do banco: Gold (500 e 100.000), Platinum (1.500 e 300.000), Black (5.000 e 1.000.000) e Infinite (10.000 e 2.000.000). Cada conta joga a sua e as de baixo. Quem acerta 3 divide 10%, quem acerta 4 divide 30% e quem acerta 5 leva o resto; sem ganhador, acumula. Os resultados saem juntos, numa mensagem só, no canal do último bilhete vendido.
- **Empregos:** cada um é um cargo com salário por hora, por dia ou em porcentagem do que a pessoa tem (paga dia a dia, até 2.500 por dia). O site aceita no máximo 208 por hora, 5.000 por dia, 1% ao dia, 30% ao mês ou 100% ao ano, e a soma dos empregos de uma pessoa não passa de 5.000 por dia. Quem some para de acumular depois de 7 dias.
- **Trocas:** `/trocar` junta itens guardados, mimos ou uma missão rara (`src/trades.js`). Mudar a oferta zera as confirmações, e tudo muda de mãos numa única transação quando os dois confirmam a mesma versão. Por semana, cada pessoa manda até 100.000 e recebe até 150.000 de outros membros, somando `/pay`, trocas e lojas de mercadores. Os limites sobem com a conta, até 500.000 e 750.000 na Infinite, e o de receber é o da menor conta entre as duas pessoas.
- **Demissão:** `/demitir` sai de um emprego, com confirmação de até um minuto. Quem tem um emprego privilegiado não recebe missões raras, épicas ou lendárias.
- **Empregos privilegiados:** nove, desligados até um administrador ligar no site (`src/privileged.js`). Só se ganham em uma missão rara (0,2% em cada missão diária), épica (0,1%) ou lendária (0,05%), duas vagas por emprego. Só a rara pode ser trocada, uma vez. Tudo que é diário cai na virada do dia de Brasília.
- **Roubo:** só para empregos marcados no site. 50% de chance de levar de 10% a 25% da carteira (até 1.000); se falhar, paga multa. Uma tentativa por hora, e a vítima fica protegida por 3 horas.
- **Mercadores:** quem tem o cargo criado ao ligar o sistema usa `/vender`. Cargos com permissões de administração, de emprego, temporários ou que abrem canais privados são recusados.

Limites e durações ficam em `RULES` e `POWERS`, em `src/economy.js`. A Kiana precisa de Gerenciar Cargos, com o cargo dela acima dos que entrega.

## Testes

`npm test` testa sorteio, validação, imunidade e persistência. `npm run check` verifica a sintaxe dos módulos. O funcionamento ao vivo depende de token, permissões e teste em servidor Discord.

## Idioma e explosões

Use `/lang idioma:pt-br`, `/lang idioma:en` ou `/lang idioma:es` (Gerenciar Servidor). O idioma é salvo por servidor; nomes e opções localizados dos comandos dependem do idioma do cliente Discord. Os anúncios são traduzidos e escolhem uma imagem aleatória de `assets/explosions/` (GIF, PNG, WebP ou JPEG). Extraia o pacote de mídias na raiz do projeto; sem mídia disponível, o anúncio será textual. Conceda Anexar Arquivos ao bot para enviar imagens.

## XP de atividade

`/leaderboard-xp` mostra XP, mensagens e tempo em voz; `/profile` também mostra esses dados. 3 XP por mensagem de membro humano com mais de uma palavra, sem intervalo (as outras contam só no total de mensagens; letra solta, número, emoji, menção e link não são palavras), e 5 XP por minuto completo em voz, acumulando frações entre sessões. Bots, webhooks e mensagens de sistema não contam; o canal AFK do servidor não conta. Voz conta mesmo estando sozinho ou mutado. XP é independente do sistema de bombas. A taxa atual é aplicada também às mensagens e ao tempo de voz já registrados no arquivo de atividade, sem importar atividade anterior à instalação do contador. O armazenamento local data/activity.json é salvo a cada 30 segundos e ao desligar com SIGINT/SIGTERM. Tempo offline não é creditado; quedas abruptas podem perder até o intervalo de gravação. A inicialização sincroniza os slash commands da própria aplicação, removendo registros antigos globais e nos servidores conectados (DISCORD_GUILD_ID mantém o modo de teste restrito ao servidor indicado).

## Níveis e cargos por XP

O nível começa em 0. O XP total necessário para atingir o nível L é 50 × L × (L + 1). Os cartões mostram nível e progresso. Use exclusivamente /xp (painel privado, requer Gerenciar Servidor e Gerenciar Cargos) para ativar/desativar XP, selecionar o canal de level-up e configurar até 25 níveis, com até 5 cargos por nível. Requer Gerenciar Cargos; os cargos precisam estar abaixo da Kiana e do administrador que configura (exceto dono), sem permissões elevadas. Recompensas são cumulativas, aplicadas em mensagens ou verificações de voz, inclusive quando o XP já é suficiente. Remover uma regra não retira cargos já concedidos. O bot precisa de Gerenciar Cargos e posição adequada na hierarquia.

## Ajuda

`/help` abre um painel privado em Components V2, com categorias, seletor e botões de navegação. Somente quem abriu pode interagir. Os controles são desativados após cinco minutos sem interação; cada navegação válida reinicia o prazo. O timeout é exclusivo do help. Os nomes de comandos e opções seguem o idioma do cliente Discord; as descrições seguem o idioma do servidor.

Todo comando também funciona por mensagem, com `k.` no lugar da barra: `k.daily`, `k.perfil`, `k.pay @membro 50`. Os valores vão em ordem ou com nome (`k.vender nome:VIP preco:500`), e o nome do comando vale nos três idiomas. A resposta sai no canal, e os botões dela são só de quem enviou o comando. `k.xp`, `k.log`, `k.embed`, `k.background` e `k.perfil site` ou `disc` respondem com um botão que abre a tela só para a pessoa. Mensagens de comando não dão XP nem mimos e não sorteiam bomba. O código fica em `src/prefix.js`: um comando de barra novo já funciona com `k.`.

A sincronização de comandos verifica os registros reais no Discord, tanto globais quanto por servidor, e registra no console os comandos removidos e ativos. Se uma lista continuar divergente, a falha é exibida no console. Não execute versões antigas com o mesmo token, pois podem recriar comandos removidos. Após sincronização bem-sucedida, recarregue o cliente Discord se a lista visual estiver desatualizada.

## Administração e logs

`/reset-user usuario tipo` e `/reset-server tipo` (Administrador) zeram XP, bombas ou ambos somente após confirmação privada de uso único (2 minutos). Preservam configurações, cargos já entregues e regras de recompensas. Sessões de voz recomeçam a contar no instante do reset. `/set-log` abre um painel privado para selecionar o canal de texto (oculto para @everyone) e até 25 tipos de eventos. Alterações são salvas imediatamente, com botões para selecionar tudo, limpar a seleção ou desativar o canal. Configurações antigas preservam os eventos anteriores; novos eventos são opt-in. Alterações de mensagens e perfis dependem dos dados disponíveis no cache; ações administrativas dependem do registro de auditoria. Bombas nunca são registradas. Restrinja o acesso a moderadores e informe membros sobre o registro de mensagens apagadas. O bot precisa de Ver Registro de Auditoria, Ver Canal, Enviar Mensagens, Inserir Links e Anexar Arquivos, além dos intents privilegiados Message Content e Server Members. O log usa eventos de auditoria para moderação e ignora os timeouts com motivo de bomba da própria Kiana. Mensagens apagadas são reconstruídas como PNG com texto e nomes de anexos; imagens PNG/JPEG de até 2 MiB são incluídas se ainda acessíveis pelo CDN. Não há recuperação retroativa de mensagens não armazenadas em cache nem armazenamento permanente adicional de mensagens. Exclusão em massa detalha até 20 mensagens. Logs não incluem DMs nem o próprio canal de logs.

O sistema de XP inicia desativado por servidor, inclusive em instalações anteriores sem configuração de ativação. O histórico existente é preservado. Selecione um canal de texto ou anúncios onde a Kiana possa enviar mensagens e embeds e clique em Ativar no /xp. Desativar interrompe mensagens, tempo de voz e novas recompensas, sem resetar dados; reativar retoma a contagem sem creditar o intervalo desativado. Anúncios de subida de nível incluem nível anterior e novo, XP total, mensagens, voz e progresso para o próximo nível; são enviados apenas em novas subidas reais, sem replay de níveis antigos. O ranking de XP fica indisponível enquanto desativado. Se o canal de anúncio perder permissões, XP continua contando, mas o anúncio não é enviado até corrigir o canal.

`/leaderboard-call` e `/leaderboard-messages` classificam exclusivamente pelo tempo em voz e pela quantidade de mensagens, respectivamente. Usam a mesma identidade visual dos rankings anteriores, com campeão em destaque horizontal no topo, avatar e métrica única. Aceitam `pagina`, preservam o campeão global nas demais páginas e ficam indisponíveis quando o XP está desativado. Empates na métrica usam ID como desempate; usuários sem atividade na métrica são omitidos.

Subidas de nível comuns são anunciadas no canal configurado no /xp. Quando a subida por mensagem concede um cargo, a nova patente é anunciada no chat de origem (inclusive tópicos com permissão); por voz ou sem acesso ao chat, utiliza o canal configurado. Quando um cargo é realmente concedido, o anúncio identifica a nova patente e menciona os cargos recebidos sem notificá-los. Recompensas concedidas posteriormente por nova tentativa ou regra recém-configurada recebem anúncio separado. Níveis sem cargo mantêm o anúncio normal.

Ao confirmar a ativação das bombas, cada canal selecionado recebe um aviso textual aleatório entre dez frases, localizado no idioma do servidor. Ao adicionar canais com o sistema ativo, apenas os novos canais recebem aviso. As frases não se repetem na mesma rodada até esgotar as dez opções; acima disso, inicia-se outro ciclo. Abrir o painel, editar bombas ou remover canais não gera avisos. Erros de envio não impedem a ativação nem os demais avisos.

Logs de auditoria exibem Antes e Depois para cada propriedade fornecida pelo Discord, incluindo nomes de categorias/canais/cargos, alterações de permissões, cargos adicionados/removidos, configurações e tópicos. Lados ausentes ou vazios são omitidos (campos sem ambos os valores também); valores longos são truncados por lado e grandes conjuntos de alterações são divididos em mensagens. Não há recuperação retroativa de valores indisponíveis.

Logs usam Components V2 com contêiner da Kiana, cabeçalho por evento, metadados compactos, comparações antes/depois, avatar e galeria para imagens. A configuração e filtros de /set-log não mudam. Em caso de rejeição de componentes, há fallback para embed convencional; se o upload falhar, mantém o registro textual.

A presença global da Kiana exibe uma única atividade por vez, alternando a cada duas horas entre jogo, frase personalizada, transmissão e frase personalizada (a primeira atividade pode ser uma transmissão). Cada lista é sorteada sem repetir títulos ou frases até esgotar suas opções. A atividade Streaming é apenas visual e usa um endereço público da Twitch, não transmite conteúdo real. Reiniciar o processo reinicia a rotação.

Exclusões incluem mensagens de bots e webhooks (exceto canal de logs e mensagens de sistema). Com logs de exclusão habilitados, imagens PNG/JPEG/GIF/WebP do CDN do Discord podem ser recuperadas por cache temporário de 15 minutos, limitado a 32 MiB de imagens concluídas e três downloads preventivos simultâneos. Até quatro imagens de até 8 MiB por mensagem podem ser recuperadas; a recriação PNG inclui uma prévia compatível, e as imagens originais recuperadas são anexadas ao log. Não há garantia de recuperação após expiração do CDN/cache ou reinício.

### Fundos animados de perfil

Os 24 fundos WebP em `assets/profile-backgrounds/` podem ser escolhidos
separadamente da moldura com o comando `/background`, que abre o Duality.
Sem uma escolha explícita, o fundo acompanha a moldura equipada. Os requisitos de desbloqueio e os
IDs existentes são mantidos. No Termux, instale o compositor uma única vez:

```sh
pkg install imagemagick ffmpeg clang libwebp
bash tools/build-profile-decoder.sh
```

O compositor lê os WebP **originais**, sem selecionar menos quadros. Um pequeno
decodificador nativo libwebp envia um quadro de cada vez ao FFmpeg, que reutiliza
a camada estática do perfil e restaura as durações originais no arquivo final.
O GIF também preserva as durações, usando uma paleta global. Sem o executável
nativo, o FFmpeg pode receber os quadros via ImageMagick (mais lento).
O Discord recebe GIF por padrão (até 960 pixels no maior lado); use
`PROFILE_DISCORD_FORMAT=webp` para WebP (até 1200 pixels, preferível).
Os layouts clássico e minimalista estendem o fundo original com uma composição
vertical desfocada; o horizontal mantém a composição panorâmica. A qualidade WebP começa em 88; somente se exceder 8 MiB, pode tentar 84
antes de reduzir a resolução. O número de quadros não é limitado. Uma tentativa que exceda o limite é lembrada por cinco minutos para
evitar novas codificações desnecessárias.
A fila de animações aceita três pedidos em espera, executando um por vez.
Após 45 segundos de espera ou fila cheia, compositor indisponível ou arquivo
ainda acima do limite, o PNG inclui um quadro do fundo equipado. O Duality continua usando as
prévias adaptadas para o site. Para desativar a animação use `PROFILE_ANIMATED=0`;
`PROFILE_STREAM_WEBP=0` desativa o fluxo FFmpeg.

O cache de cards é limitado a 24 MiB e 24 entradas, com validade máxima de cinco
minutos. A chave inclui o SVG efetivamente renderizado, o fundo e o formato:
qualquer mudança visual no perfil exige uma nova renderização. Avatares são
reutilizados por URL (até 6 MiB e 15 minutos). Pedidos iguais em andamento
compartilham o mesmo trabalho; apenas uma animação é renderizada por vez.
A camada estática do card é rasterizada num worker reutilizável e tem cache
separado (8 MiB, 32 entradas), compartilhado entre fundos/formatos.
Metadados de duração e máscaras verticais também são reutilizados.

#### Cache persistente e renderização adaptativa

O cache de cards completos em `data/render-cache/cards/` reutiliza a mesma
imagem após reiniciar o bot. A chave inclui o SVG visível, formato, background,
versão do renderizador, fontes e hash do fundo original. Qualquer mudança
visível de XP, posição, personalização ou avatar invalida a imagem. Uma
animação que falhou nunca grava o fallback PNG como se fosse o GIF/WebP.
O cache usa arquivos privados, gravação atômica, LRU e expiração após 24 horas
sem acesso. É descartável e não precisa ser incluído nos backups de dados. Por padrão até 128 MiB; `PROFILE_CARD_CACHE_MB=0` desativa.

O cache de frames em `data/render-cache/frames/` armazena os bytes RGB/RGBA
decodificados **sem recompressão**, para que ambas as passagens do GIF, novas
composições e tentativas de resolução leiam o mesmo arquivo diretamente no
FFmpeg. Para WebP, um frame cache é criado somente quando reaparece a demanda
pelo mesmo fundo no modo forçado. Não carrega todos os frames na RAM e não muda a resolução,
FPS, filtro ou codificador. Tem limite de 384 MiB por padrão e oito entradas,
expiração por sete dias sem acesso e reserva de 512 MiB de espaço livre.
Fundos que não cabem são processados diretamente como antes. Ajuste
`PROFILE_FRAME_CACHE_MB` de 0 a 2048 conforme o espaço do celular.
Por padrão, `PROFILE_FRAME_CACHE_MODE=auto` começa sem cache de frames e mede
renderizações reais equivalentes (mesmo fundo, dimensões e qualidade), sem
duplicar renderizações. Compara duas amostras diretas com cache frio e quente.
Só aceita o cache se o tempo quente for pelo menos 15% menor e a criação se
pagar em quatro renderizações. Guarda a escolha por decodificador, formato
e orientação em `data/render-cache/frame-policy.json` por 30 dias. Se não
conseguir medir em cinco tentativas, mantém o fluxo direto. O cache de cards
completos não é afetado. `on` força o cache, `off` força streaming; limite
de 0 MiB sempre desativa o cache de frames.

O compositor continua nativo (libwebp e FFmpeg, com as otimizações SIMD
disponíveis na arquitetura). O decodificador C utiliza threads internas da
libwebp e streaming com buffer maior. Recompile com
`bash tools/build-profile-decoder.sh` para atualizar o executável local;
sem ele o fluxo original com ImageMagick permanece operacional.

A rasterização usa um pool de até dois workers, com deduplicação de SVGs
idênticos. Mantém um worker aquecido, abre o segundo apenas se houver demanda
e recursos livres, e libera o extra depois de 90 segundos de inatividade.
`KIANA_RENDER_WORKERS=1` força o modo econômico. Avatares em perfil e
leaderboard compartilham cache limitado em memória, com revalidação HTTP
por ETag/Last-Modified quando o conteúdo expira.

Perfis populares (três solicitações recentes) podem ter a camada estática
preparada novamente durante períodos ociosos, sempre consultando dados atuais.
Por padrão, `PROFILE_PREWARM=overlay` evita iniciar animações especulativas
longas. `PROFILE_PREWARM=full` permite preparar o card animado completo,
mas pode consumir CPU e bateria; `PROFILE_PREWARM=0` desativa. Só um perfil
por vez e no máximo um aquecimento a cada dois minutos.

Para medir o ganho no aparelho, sem alterar o bot ou seus dados:
```sh
node tools/benchmark-profile-cache.js level10 gif
```
O script mede o mesmo GIF sem cache, com cache frio e quente, e verifica se
os arquivos são byte a byte iguais. Os tempos dependem do processador,
armazenamento, decodificador instalado e carga atual. Para aplicar a escolha
medida no armazenamento real do bot, execute com o bot parado ou ocioso e
reinicie depois (evita disputar CPU e sobrescrever a escolha):
```sh
node --env-file-if-exists=.env tools/benchmark-profile-cache.js level10 gif --apply
```
Repita com `webp` ou `--landscape` para calibrar outros formatos/orientações.
O benchmark usa uma composição sintética; os ganhos podem variar por fundo
e resolução. Sem `--apply`, o script não muda a escolha do bot.


#### Pré-processamento opcional, sem reduzir FPS

Para gerar a composição vertical em WebP lossless uma única vez, para fundos
selecionados (ou todos, omitindo os IDs):

```sh
node tools/prepare-profile-backgrounds.js level10 level40 level90
```

Os arquivos ficam em `data/profile-prepared/` e são validados contra a origem,
com a mesma quantidade de quadros e atrasos. Eles podem ocupar bastante espaço.
Só use `PROFILE_PREPARED=1` após comparar o desempenho no aparelho; a leitura
lossless pode custar mais que o redimensionamento original. Sem o ajuste, ou se
o fundo não estiver preparado/válido, o bot mantém o compositor original.

### Armazenamento e desempenho

Requer Node.js 22.13+ (SQLite nativo, sem dependência npm adicional). O XP,
mensagens e tempo em call migram automaticamente de `data/activity.json` para
`data/activity.sqlite` na primeira inicialização, em uma transação. O JSON
original não é alterado: mantenha-o como backup. O banco usa WAL, chave por
servidor/usuário e índices de XP, mensagens e voz. Somente os registros
modificados são gravados no lote de 30 segundos e no encerramento normal.
As estatísticas globais e locais, XP personalizado/fracionário e resets
mantêm a semântica anterior. As demais configurações permanecem em
`data/guilds.json`; bombas locais e globais são persistidas juntas.

Os rankings reutilizam resultados enquanto os dados não mudam. As regras de cargos por XP também são reutilizadas até a alteração da configuração, mas a permissão e concessão continuam sendo revalidadas. A sincronização de slash commands consulta as definições e evita sobrescrita quando todas são iguais, preservando a limpeza de comandos antigos. Para consultar
uma posição individual sem ranking pronto, não é mais necessário ordenar toda
a população. Os caches de reações e presença não utilizados foram desativados;
caches de mensagens, membros e canais foram preservados para os logs.
Os envios de logs usam uma fila por servidor, até dois servidores em paralelo.
Acima de 256 pedidos pendentes há aviso explícito de sobrecarga e métrica
`logOverflow` (o evento excedente não é entregue).

A cada minuto o processo registra uma linha JSON `event: performance` com CPU
do Node, RAM, atraso p95/máximo do event loop, uso do loop e contagem/tempo de
interações, PNGs, animações e caches. CPU de subprocessos FFmpeg/ImageMagick
não está incluída na medição do processo Node. Desative com `KIANA_PERFORMANCE=0`.

Para limitar o tamanho dos logs do PM2 no Termux, configure uma vez:

```sh
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
pm2 set pm2-logrotate:compress true
pm2 save
```

Antes de atualizar: pare a Kiana, faça uma cópia da pasta `data/` e confira
`node -v`. Para backup posterior à migração, pare o bot e copie o banco
junto com os arquivos `-wal` e `-shm`, se existirem. Não faça rollback para o
JSON antigo sem exportar os dados mais recentes do SQLite.


Os 14 fundos gratuitos e de conquistas podem ser regenerados pelo script
`tools/generate-profile-backgrounds.cjs` com Node.js, `@napi-rs/canvas` e
FFmpeg disponíveis no ambiente de desenvolvimento (o FFmpeg também é usado
opcionalmente pelo compositor rápido do bot).
Para refazer as versões verticais, rode `bash tools/adapt-profile-backgrounds.sh assets/profile-backgrounds/runtime/*.webp` a partir da raiz do repositório.

### Cópias de segurança
A Kiana copia configurações, embeds, placares, XP e economia para `data/backup/AAAA-MM-DD`. A cópia do dia é refeita a cada 6 horas, e os 7 dias mais recentes ficam guardados. Se um desses arquivos aparecer quebrado ao ligar, ela volta a última cópia boa e guarda o original ao lado, com `.corrupt-` no nome. Sem cópia boa, o arquivo fica como está. Com pouco espaço livre, a cópia é adiada. As imagens enviadas ao site e os logins não entram na cópia, e tudo fica no mesmo aparelho: para se proteger da perda dele, copie a pasta `data/backup` para outro lugar.

### Prazo dos botões
Os botões das respostas de comandos desligam depois de 5 minutos sem uso. Mesas de 21 e trocas têm prazo próprio. Placares fixos e embeds publicados pelo site não vencem.

### Limite de publicações
Cada servidor guarda até 500 embeds publicados. Quando a mensagem ou o canal é apagado no Discord, o registro sai do arquivo.

### Privacidade dos embeds
Modelos e publicações do editor de embeds são vinculados ao ID Discord do autor dentro do servidor, inclusive no editor legado. Registros antigos sem autor ficam preservados, mas ocultos dos editores até uma eventual migração verificável. Botões publicados usam os modelos do autor (ou o destino legado para registros antigos). Atualize o Duality junto com a Kiana.
