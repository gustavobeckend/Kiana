# BotOfcPerlica / Kiana

Bot Discord em Node.js com sorteio de bombas por mensagem e painel administrativo com Embed tradicional.

## Instalação

Requer Node.js 22 ou superior. No Discord Developer Portal, crie um bot e convide-o com os escopos bot e applications.commands. Conceda Moderar Membros, Ver Canais e Enviar Mensagens (inclusive em threads, se usadas). O cargo do bot precisa estar acima dos membros que podem receber timeout. Não é necessário habilitar o intent privilegiado Message Content, pois o conteúdo das mensagens não é lido.

1. Execute `npm install`.
2. Copie `.env.example` para `.env` e preencha DISCORD_TOKEN. Nunca publique esse token.
3. Opcionalmente, defina DISCORD_GUILD_ID para registrar o comando em um servidor de teste.
4. Execute `npm start`.
5. Use `/bombas` com a permissão Gerenciar Servidor e clique em Ativar.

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

O sistema começa desativado para evitar punições inesperadas. Limites: 25 bombas por servidor, 25 cargos imunes, duração de 1 minuto a 28 dias, chance mínima 0,000001%, soma máxima 100%. As chances iniciais são propostas e podem ser alteradas. Alterações entram em vigor imediatamente. O formulário aceita números inteiros em minutos (ex.: 7), unidades abreviadas (1m, 1min, 1h, 1hr, 1d), por extenso (1 hora, 2 dias) e durações compostas (1h30m, 1d 2h 3min). Use unidades inteiras em ordem decrescente; para uma hora e meia, digite 1h30m.

## Testes

`npm test` testa sorteio, validação, imunidade e persistência. `npm run check` verifica a sintaxe dos módulos. O funcionamento ao vivo depende de token, permissões e teste em servidor Discord.
