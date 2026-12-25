'use strict';
const dict = {
  "Anterior": {"en":"Previous","es":"Anterior"},
  "Próxima": {"en":"Next","es":"Siguiente"},
  "Placar fixo": {"en":"Live leaderboard","es":"Marcador fijo"},
  "Deixa um leaderboard num canal, que se atualiza sozinho.": {"en":"Keeps a leaderboard in a channel that updates itself.","es":"Deja una clasificación en un canal que se actualiza sola."},
  "Setas e páginas nos leaderboards": {"en":"Arrows and pages on leaderboards","es":"Flechas y páginas en las clasificaciones"},
  "Setas mostram quem subiu ou desceu, e botões trocam a página.": {"en":"Arrows show who went up or down, and buttons change the page.","es":"Las flechas muestran quién subió o bajó, y los botones cambian la página."},
  "Fixa num canal um leaderboard que se atualiza sozinho. Sem canal, desliga.": {"en":"Keeps a leaderboard in a channel that updates itself. Without a channel, turns it off.","es":"Fija en un canal una clasificación que se actualiza sola. Sin canal, la desactiva."},
  "Placar fixo desligado.": {"en":"Live leaderboard turned off.","es":"Marcador fijo desactivado."},
  "Placar fixo publicado em": {"en":"Live leaderboard posted in","es":"Marcador fijo publicado en"},
  "Escolha um canal de texto em que eu possa ver, enviar mensagens e anexar arquivos.": {"en":"Choose a text channel where I can view, send messages and attach files.","es":"Elige un canal de texto donde pueda ver, enviar mensajes y adjuntar archivos."},
  "Novidades": {"en":"What's new","es":"Novedades"},
  "Exibe o perfil com bombas, pontos, XP, nível, mensagens e tempo em call. No seu, o botão Editar perfil abre o site.": {"en":"Shows a profile with bombs, points, XP, level, messages and voice time. On yours, the Edit profile button opens the website.","es":"Muestra el perfil con bombas, puntos, XP, nivel, mensajes y tiempo en voz. En el tuyo, el botón Editar perfil abre el sitio."},
  "Cria e gerencia embeds publicados por webhook, com botões e cargos por reação.": {"en":"Create and manage embeds published through webhooks, with buttons and reaction roles.","es":"Crea y gestiona embeds publicados por webhook, con botones y roles por reacción."},
  "Botão no seu próprio perfil que abre a personalização no site.": {"en":"Button on your own profile that opens customization on the website.","es":"Botón en tu propio perfil que abre la personalización en el sitio."},
  "Perfil por servidor": {"en":"Profile per server","es":"Perfil en cada servidor"},
  "No site, administradores tocam na foto da Kiana para mudar o apelido, a foto, o banner e a bio dela só no servidor escolhido.": {"en":"On the website, administrators tap Kiana's picture to change her nickname, picture, banner and bio only in the chosen server.","es":"En el sitio, los administradores tocan la foto de Kiana para cambiar su apodo, foto, banner y bio solo en el servidor elegido."},
  "Botão do site": {"en":"Website button","es":"Botón del sitio"},
  "Abrir site": {"en":"Open website","es":"Abrir sitio"},
  "Envia no canal um botão que abre o site.": {"en":"Sends a button to the channel that opens the website.","es":"Envía al canal un botón que abre el sitio."},
  "Cargos por reação": {"en":"Reaction roles","es":"Roles por reacción"},
  "Quem reage a um embed recebe o cargo escolhido. Configure ao montar o embed no Duality.": {"en":"Whoever reacts to an embed gets the chosen role. Set it up while building the embed on Duality.","es":"Quien reacciona a un embed recibe el rol elegido. Configúralo al crear el embed en Duality."},
  "Criar cargo por nível": {"en":"Create level roles","es":"Crear rol por nivel"},
  "Ao configurar uma recompensa de nível no Duality, a Kiana pode criar o cargo na hora.": {"en":"When you set up a level reward on Duality, Kiana can create the role on the spot.","es":"Al configurar una recompensa de nivel en Duality, Kiana puede crear el rol al instante."},
  "Escolhe o background do perfil pelo Duality.": {"en":"Choose your profile background on Duality.","es":"Elige el fondo de perfil en Duality."},
  "Editar perfil": {"en":"Edit profile","es":"Editar perfil"},
  "Envia um botão que abre o site, onde ficam Level, Entrada e Saída, Auto-role, Logs, Bombas, Embeds, Perfil e as páginas da Nyvora.": {"en":"Sends a button that opens the website, home to Level, Welcome and Farewell, Auto-role, Logs, Bombs, Embeds, Profile and Nyvora's pages.","es":"Envía un botón que abre el sitio, donde están Nivel, Entrada y Salida, Auto-role, Registros, Bombas, Embeds, Perfil y las páginas de Nyvora."},
  "Dá reputação a outro membro, uma vez a cada 24 horas.": {"en":"Give reputation to another member, once every 24 hours.","es":"Da reputación a otro miembro, una vez cada 24 horas."},
  "Escolher background": {"en":"Choose background","es":"Elegir fondo"},
  "Site indisponível.": {"en":"Website unavailable.","es":"Sitio no disponible."},
  "Imagem excluída": {"en":"Image deleted","es":"Imagen eliminada"},
  "Imagem original": {"en":"Original image","es":"Imagen original"},
  "Uma ou mais imagens não estão mais disponíveis ou excedem o limite de recuperação.": {"en":"One or more images are no longer available or exceed the recovery limit.","es":"Una o más imágenes ya no están disponibles o superan el límite de recuperación."},
  "Zera XP, bombas ou ambos.": {"en":"Reset XP, bombs or both.","es":"Reinicia XP, bombas o ambos."},
  "Configura o canal privado de logs.": {"en":"Set the private log channel.","es":"Configura el canal privado de registros."},
  "Ativa ou desativa o XP, configura cargos por nível e o canal de level-up. Novas patentes por mensagem são anunciadas no chat de origem.": {"en":"Enable or disable XP, configure level roles and set the level-up channel. New ranks earned through messages are announced in the original chat.","es":"Activa o desactiva XP, configura roles por nivel y el canal de subida de nivel. Los nuevos rangos obtenidos por mensajes se anuncian en el chat de origen."},
  "Exibe o perfil com bombas, pontos, XP, nível, mensagens e tempo em call.": {"en":"Shows a profile with bombs, points, XP, level, messages and voice time.","es":"Muestra el perfil con bombas, puntos, XP, nivel, mensajes y tiempo en voz."},
  "Ativa ou desativa o XP, configura cargos por nível e o canal de avisos de nível para call e reserva.": {"en":"Enable or disable XP, configure level roles and set the level-up channel for voice and fallback.","es":"Activa o desactiva XP, configura roles por nivel y el canal de avisos de nivel para voz y respaldo."},
  "Ativa, desativa e configura bombas, durações, chances, canais e cargos imunes.": {"en":"Enable, disable and configure bombs, durations, chances, channels and immune roles.","es":"Activa, desactiva y configura bombas, duraciones, probabilidades, canales y roles inmunes."},
  "Permissão necessária": {"en":"Required permission","es":"Permiso necesario"},
  "Gerenciar Servidor e Gerenciar Cargos": {"en":"Manage Server and Manage Roles","es":"Gestionar servidor y gestionar roles"},
  "Registro de atividade": {"en":"Activity log","es":"Registro de actividad"},
  "Esquerda: antes. Direita: depois.": {"en":"Left: before. Right: after.","es":"Izquierda: antes. Derecha: después."},
  "Imagem do registro": {"en":"Log image","es":"Imagen del registro"},
  "Nome": {"en":"Name","es":"Nombre"},
  "Descrição do canal": {"en":"Channel topic","es":"Descripción del canal"},
  "Categoria": {"en":"Category","es":"Categoría"},
  "Posição": {"en":"Position","es":"Posición"},
  "Tipo": {"en":"Type","es":"Tipo"},
  "Cor": {"en":"Color","es":"Color"},
  "Cores": {"en":"Colors","es":"Colores"},
  "Exibir cargo separadamente": {"en":"Display role separately","es":"Mostrar rol por separado"},
  "Cargo mencionável": {"en":"Mentionable role","es":"Rol mencionable"},
  "Permissões do cargo": {"en":"Role permissions","es":"Permisos del rol"},
  "Permissões permitidas": {"en":"Allowed permissions","es":"Permisos permitidos"},
  "Permissões negadas": {"en":"Denied permissions","es":"Permisos denegados"},
  "Permissões específicas do canal": {"en":"Channel permission overwrites","es":"Permisos específicos del canal"},
  "Restrição de idade": {"en":"Age restriction","es":"Restricción de edad"},
  "Modo lento": {"en":"Slowmode","es":"Modo lento"},
  "Modo lento padrão de tópicos": {"en":"Default thread slowmode","es":"Modo lento predeterminado de hilos"},
  "Taxa de áudio": {"en":"Audio bitrate","es":"Tasa de audio"},
  "Limite de usuários": {"en":"User limit","es":"Límite de usuarios"},
  "Região de voz": {"en":"Voice region","es":"Región de voz"},
  "Qualidade de vídeo": {"en":"Video quality","es":"Calidad de vídeo"},
  "Arquivamento automático padrão": {"en":"Default auto archive","es":"Archivado automático predeterminado"},
  "Arquivamento automático": {"en":"Auto archive duration","es":"Duración de archivado automático"},
  "Arquivado": {"en":"Archived","es":"Archivado"},
  "Bloqueado": {"en":"Locked","es":"Bloqueado"},
  "Permitir convites ao tópico": {"en":"Allow thread invites","es":"Permitir invitaciones al hilo"},
  "Silenciamento até": {"en":"Timeout until","es":"Silenciamiento hasta"},
  "Microfone silenciado pelo servidor": {"en":"Server muted","es":"Micrófono silenciado por el servidor"},
  "Áudio desativado pelo servidor": {"en":"Server deafened","es":"Audio desactivado por el servidor"},
  "Apelido": {"en":"Nickname","es":"Apodo"},
  "Avatar": {"en":"Avatar","es":"Avatar"},
  "Ícone": {"en":"Icon","es":"Icono"},
  "Banner": {"en":"Banner","es":"Banner"},
  "Imagem de convite": {"en":"Invite splash","es":"Imagen de invitación"},
  "Imagem de descoberta": {"en":"Discovery splash","es":"Imagen de descubrimiento"},
  "Descrição": {"en":"Description","es":"Descripción"},
  "Canal AFK": {"en":"AFK channel","es":"Canal AFK"},
  "Tempo para AFK": {"en":"AFK timeout","es":"Tiempo para AFK"},
  "Canal de sistema": {"en":"System channel","es":"Canal del sistema"},
  "Canal de regras": {"en":"Rules channel","es":"Canal de reglas"},
  "Canal de atualizações": {"en":"Updates channel","es":"Canal de actualizaciones"},
  "Canal de alertas": {"en":"Safety alerts channel","es":"Canal de alertas"},
  "Canal do widget": {"en":"Widget channel","es":"Canal del widget"},
  "Widget ativado": {"en":"Widget enabled","es":"Widget activado"},
  "Proprietário": {"en":"Owner","es":"Propietario"},
  "Nível de verificação": {"en":"Verification level","es":"Nivel de verificación"},
  "Notificações padrão": {"en":"Default notifications","es":"Notificaciones predeterminadas"},
  "Filtro de conteúdo explícito": {"en":"Explicit content filter","es":"Filtro de contenido explícito"},
  "Autenticação de dois fatores": {"en":"Two-factor authentication","es":"Autenticación de dos factores"},
  "Idioma preferido": {"en":"Preferred language","es":"Idioma preferido"},
  "Convite personalizado": {"en":"Custom invite","es":"Invitación personalizada"},
  "Validade do convite": {"en":"Invite lifetime","es":"Validez de la invitación"},
  "Limite de usos": {"en":"Usage limit","es":"Límite de usos"},
  "Usos": {"en":"Uses","es":"Usos"},
  "Associação temporária": {"en":"Temporary membership","es":"Membresía temporal"},
  "Código do convite": {"en":"Invite code","es":"Código de invitación"},
  "Canal": {"en":"Channel","es":"Canal"},
  "Criador do convite": {"en":"Inviter","es":"Creador de la invitación"},
  "Cargos": {"en":"Roles","es":"Roles"},
  "Disponível": {"en":"Available","es":"Disponible"},
  "Tags": {"en":"Tags","es":"Etiquetas"},
  "Tags disponíveis": {"en":"Available tags","es":"Etiquetas disponibles"},
  "Tags aplicadas": {"en":"Applied tags","es":"Etiquetas aplicadas"},
  "Emoji Unicode": {"en":"Unicode emoji","es":"Emoji Unicode"},
  "Formato": {"en":"Format","es":"Formato"},
  "Indicadores": {"en":"Flags","es":"Indicadores"},
  "Cargos adicionados": {"en":"Roles added","es":"Roles añadidos"},
  "Cargos removidos": {"en":"Roles removed","es":"Roles eliminados"},
  "Valor não informado pelo Discord": {"en":"Value not provided by Discord","es":"Valor no informado por Discord"},
  "Nenhum": {"en":"None","es":"Ninguno"},
  "Vazio": {"en":"Empty","es":"Vacío"},
  "Não possuía": {"en":"Did not have","es":"No tenía"},
  "Removido": {"en":"Removed","es":"Eliminado"},
  "Sem limite": {"en":"Unlimited","es":"Sin límite"},
  "Sem expiração": {"en":"Never expires","es":"Sin expiración"},
  "Desativado": {"en":"Disabled","es":"Desactivado"},
  "Ativado": {"en":"Enabled","es":"Activado"},
  "Categoria alterada": {"en":"Category updated","es":"Categoría modificada"},
  "Categoria criada": {"en":"Category created","es":"Categoría creada"},
  "Categoria excluída": {"en":"Category deleted","es":"Categoría eliminada"},
  "Detalhes da alteração": {"en":"Change details","es":"Detalles del cambio"},
  "Valor truncado": {"en":"Value truncated","es":"Valor truncado"},
  "Herdado": {"en":"Inherited","es":"Heredado"},
  "Criar convites": {"en":"Create invites","es":"Crear invitaciones"},
  "Expulsar membros": {"en":"Kick members","es":"Expulsar miembros"},
  "Banir membros": {"en":"Ban members","es":"Banear miembros"},
  "Administrador": {"en":"Administrator","es":"Administrador"},
  "Gerenciar canais": {"en":"Manage channels","es":"Gestionar canales"},
  "Gerenciar servidor": {"en":"Manage server","es":"Gestionar servidor"},
  "Ver registro de auditoria": {"en":"View audit log","es":"Ver registro de auditoría"},
  "Ver canal": {"en":"View channel","es":"Ver canal"},
  "Enviar mensagens": {"en":"Send messages","es":"Enviar mensajes"},
  "Gerenciar mensagens": {"en":"Manage messages","es":"Gestionar mensajes"},
  "Ler histórico de mensagens": {"en":"Read message history","es":"Leer historial de mensajes"},
  "Mencionar todos": {"en":"Mention everyone","es":"Mencionar a todos"},
  "Gerenciar cargos": {"en":"Manage roles","es":"Gestionar roles"},
  "Gerenciar webhooks": {"en":"Manage webhooks","es":"Gestionar webhooks"},
  "Conectar": {"en":"Connect","es":"Conectar"},
  "Falar": {"en":"Speak","es":"Hablar"},
  "Silenciar membros": {"en":"Mute members","es":"Silenciar miembros"},
  "Desativar áudio de membros": {"en":"Deafen members","es":"Desactivar audio de miembros"},
  "Mover membros": {"en":"Move members","es":"Mover miembros"},
  "Moderar membros": {"en":"Moderate members","es":"Moderar miembros"},
  "Enviar mensagens em tópicos": {"en":"Send messages in threads","es":"Enviar mensajes en hilos"},
  "Gerenciar tópicos": {"en":"Manage threads","es":"Gestionar hilos"},
  "Inserir links": {"en":"Embed links","es":"Insertar enlaces"},
  "Anexar arquivos": {"en":"Attach files","es":"Adjuntar archivos"},
  "Adicionar reações": {"en":"Add reactions","es":"Añadir reacciones"},
  "Não sei, algo mudou, mas não sei o que é.": {"en":"I don't know, something changed, but I don't know what.","es":"No sé, algo cambió, pero no sé qué."},
  "A partir de agora, isso vai virar uma festa!": {"en":"From now on, this is going to be a party!","es":"¡A partir de ahora, esto se va a convertir en una fiesta!"},
  "Bom, não sei que adm vocês irritaram, mas acho que ele veio devolver o favor.": {"en":"Well, I don't know which admin you annoyed, but I think they're returning the favor.","es":"Bueno, no sé a qué admin molestaron, pero creo que vino a devolverles el favor."},
  "Vish... nem digo nada, melhor eu até parar de digitar...": {"en":"Uh-oh... I'd better say nothing. Maybe I should stop typing...","es":"Uy... mejor no digo nada. Será mejor que deje de escribir..."},
  "Imagina o quão legal seria se tudo explodisse?!": {"en":"Imagine how cool it would be if everything exploded?!","es":"¡¿Imagínense lo genial que sería si todo explotara?!"},
  "Tá tudo tão tranquilo por aqui... até demais.": {"en":"It's so quiet around here... a little too quiet.","es":"Está todo tan tranquilo por aquí... demasiado tranquilo."},
  "Se eu fosse vocês, pensaria duas vezes antes de mandar a próxima mensagem.": {"en":"If I were you, I'd think twice before sending the next message.","es":"Si fuera ustedes, lo pensaría dos veces antes de enviar el próximo mensaje."},
  "Acabei de ouvir um clique estranho. Deve ser impressão minha...": {"en":"I just heard a strange click. Must be my imagination...","es":"Acabo de oír un clic extraño. Debe ser mi imaginación..."},
  "Nada de suspeito acontecendo por aqui. Absolutamente nada.": {"en":"Nothing suspicious happening here. Absolutely nothing.","es":"Nada sospechoso está pasando por aquí. Absolutamente nada."},
  "Espero que vocês tenham sorte hoje. Acho que vão precisar.": {"en":"I hope you're lucky today. I think you'll need it.","es":"Espero que tengan suerte hoy. Creo que la van a necesitar."},
  "Parabéns! Você alcançou uma nova patente!": {"en":"Congratulations! You reached a new rank!","es":"¡Felicidades! ¡Alcanzaste un nuevo rango!"},
  "Cargo recebido": {"en":"Role received","es":"Rol recibido"},
  "Cargos recebidos": {"en":"Roles received","es":"Roles recibidos"},
  "Canal de level-up (call e reserva)": {"en":"Level-up channel (voice and fallback)","es":"Canal de subida de nivel (voz y respaldo)"},
  "Level-up por mensagem aparece no próprio chat. Por call ou sem permissão no chat, usa o canal configurado.": {"en":"Message level-ups appear in the same chat. Voice level-ups or unavailable chats use the configured channel.","es":"Las subidas por mensajes aparecen en el mismo chat. Por voz o sin permisos en el chat, se usa el canal configurado."},
  "Leaderboard de call": {"en":"Voice leaderboard","es":"Clasificación de voz"},
  "Leaderboard de mensagens": {"en":"Messages leaderboard","es":"Clasificación de mensajes"},
  "TEMPO EM CALL": {"en":"VOICE TIME","es":"TIEMPO EN VOZ"},
  "Exibe o ranking por tempo em call.": {"en":"Show the leaderboard by voice time.","es":"Muestra la clasificación por tiempo en voz."},
  "Exibe o ranking por quantidade de mensagens enviadas.": {"en":"Show the leaderboard by messages sent.","es":"Muestra la clasificación por mensajes enviados."},
  "Parabéns! Você subiu de nível!": {"en":"Congratulations! You leveled up!","es":"¡Felicidades! ¡Subiste de nivel!"},
  "Sistema de XP": {"en":"XP system","es":"Sistema de XP"},
  "Canal de level-up": {"en":"Level-up channel","es":"Canal de subida de nivel"},
  "3 XP por mensagem e 5 XP por minuto em call.": {"en":"3 XP per message and 5 XP per minute in voice.","es":"3 XP por mensaje y 5 XP por minuto en voz."},
  "O sistema está contabilizando a atividade.": {"en":"The system is tracking activity.","es":"El sistema está registrando la actividad."},
  "Deseja ativar o sistema de XP? Selecione o canal de level-up antes de ativar.": {"en":"Enable the XP system? Select a level-up channel before enabling.","es":"¿Activar el sistema de XP? Selecciona el canal de subida de nivel antes de activarlo."},
  "O canal de level-up está indisponível ou sem permissões.": {"en":"The level-up channel is unavailable or lacks permissions.","es":"El canal de subida de nivel no está disponible o carece de permisos."},
  "Selecionar canal de level-up": {"en":"Select level-up channel","es":"Seleccionar canal de subida de nivel"},
  "Você precisa das permissões Gerenciar Servidor e Gerenciar Cargos.": {"en":"You need Manage Server and Manage Roles permissions.","es":"Necesitas los permisos Gestionar servidor y Gestionar roles."},
  "Selecione um canal em que a Kiana possa enviar mensagens e embeds.": {"en":"Select a channel where Kiana can send messages and embeds.","es":"Selecciona un canal donde Kiana pueda enviar mensajes e incrustaciones."},
  "Canal de level-up atualizado.": {"en":"Level-up channel updated.","es":"Canal de subida de nivel actualizado."},
  "Selecione primeiro um canal de level-up.": {"en":"Select a level-up channel first.","es":"Selecciona primero un canal de subida de nivel."},
  "Sistema de XP ativado.": {"en":"XP system enabled.","es":"Sistema de XP activado."},
  "Sistema de XP desativado. O progresso foi preservado.": {"en":"XP system disabled. Progress has been preserved.","es":"Sistema de XP desactivado. Se ha conservado el progreso."},
  "Você subiu de nível!": {"en":"You leveled up!","es":"¡Subiste de nivel!"},
  "Parabéns! Sua atividade no servidor desbloqueou um novo nível.": {"en":"Congratulations! Your server activity unlocked a new level.","es":"¡Felicidades! Tu actividad en el servidor desbloqueó un nuevo nivel."},
  "Nível anterior": {"en":"Previous level","es":"Nivel anterior"},
  "Novo nível": {"en":"New level","es":"Nuevo nivel"},
  "XP total": {"en":"Total XP","es":"XP total"},
  "XP restante": {"en":"XP remaining","es":"XP restante"},
  "Ativa ou desativa o XP, define o canal de level-up e configura cargos.": {"en":"Enable or disable XP, set the level-up channel and configure roles.","es":"Activa o desactiva XP, define el canal de subida de nivel y configura roles."},
  "O sistema de XP está desativado neste servidor.": {"en":"The XP system is disabled in this server.","es":"El sistema de XP está desactivado en este servidor."},
  "Entrada em call": {"en":"Voice joins","es":"Entradas a voz"},
  "Saída de call": {"en":"Voice leaves","es":"Salidas de voz"},
  "Troca de call": {"en":"Voice channel changes","es":"Cambios de canal de voz"},
  "Mensagens apagadas": {"en":"Deleted messages","es":"Mensajes eliminados"},
  "Mensagens editadas": {"en":"Edited messages","es":"Mensajes editados"},
  "Exclusões em massa": {"en":"Bulk deletions","es":"Eliminaciones masivas"},
  "Alterações de avatar": {"en":"Avatar changes","es":"Cambios de avatar"},
  "Alterações de nickname": {"en":"Nickname changes","es":"Cambios de apodo"},
  "Alterações de nome de usuário": {"en":"Username changes","es":"Cambios de usuario"},
  "Entrada no servidor": {"en":"Member joins","es":"Entradas al servidor"},
  "Saída do servidor": {"en":"Member leaves","es":"Salidas del servidor"},
  "Banimentos": {"en":"Bans","es":"Baneos"},
  "Desbanimentos": {"en":"Unbans","es":"Desbaneos"},
  "Expulsões": {"en":"Kicks","es":"Expulsiones"},
  "Timeouts e remoções": {"en":"Timeouts and removals","es":"Timeouts y retiradas"},
  "Moderação de voz": {"en":"Voice moderation","es":"Moderación de voz"},
  "Cargos de membros": {"en":"Member role changes","es":"Roles de miembros"},
  "Criação, edição e exclusão de cargos": {"en":"Role management","es":"Gestión de roles"},
  "Criação, edição e exclusão de canais": {"en":"Channel management","es":"Gestión de canales"},
  "Permissões de canais": {"en":"Channel permissions","es":"Permisos de canales"},
  "Configurações do servidor": {"en":"Server settings","es":"Configuración del servidor"},
  "Resets administrativos": {"en":"Administrative resets","es":"Reinicios administrativos"},
  "Criação e exclusão de convites": {"en":"Invite management","es":"Gestión de invitaciones"},
  "Criação, edição e exclusão de tópicos": {"en":"Thread management","es":"Gestión de hilos"},
  "Emojis e figurinhas": {"en":"Emoji and sticker changes","es":"Emojis y pegatinas"},
  "Canal de logs": {"en":"Log channel","es":"Canal de registros"},
  "Eventos selecionados": {"en":"Selected events","es":"Eventos seleccionados"},
  "Selecione o canal e os eventos. As alterações são salvas automaticamente.": {"en":"Select a channel and events. Changes are saved automatically.","es":"Selecciona el canal y los eventos. Los cambios se guardan automáticamente."},
  "Configuração de logs": {"en":"Log settings","es":"Configuración de registros"},
  "Selecionar canal de logs": {"en":"Select log channel","es":"Seleccionar canal de registros"},
  "Selecionar eventos de log": {"en":"Select log events","es":"Seleccionar eventos de registro"},
  "Selecionar todos": {"en":"Select all","es":"Seleccionar todos"},
  "Limpar seleção": {"en":"Clear selection","es":"Limpiar selección"},
  "Desativar logs": {"en":"Disable logs","es":"Desactivar registros"},
  "Configuração salva.": {"en":"Settings saved.","es":"Configuración guardada."},
  "Mensagem editada": {"en":"Message edited","es":"Mensaje editado"},
  "Nome de usuário alterado": {"en":"Username changed","es":"Nombre de usuario modificado"},
  "Antes": {"en":"Before","es":"Antes"},
  "Depois": {"en":"After","es":"Después"},
  "Membro entrou no servidor": {"en":"Member joined server","es":"Miembro entró al servidor"},
  "Membro saiu do servidor": {"en":"Member left server","es":"Miembro salió del servidor"},
  "Conta criada em": {"en":"Account created","es":"Cuenta creada"},
  "Convite criado": {"en":"Invite created","es":"Invitación creada"},
  "Convite alterado": {"en":"Invite updated","es":"Invitación modificada"},
  "Convite excluído": {"en":"Invite deleted","es":"Invitación eliminada"},
  "Tópico criado": {"en":"Thread created","es":"Hilo creado"},
  "Tópico alterado": {"en":"Thread updated","es":"Hilo modificado"},
  "Tópico excluído": {"en":"Thread deleted","es":"Hilo eliminado"},
  "Emoji criado": {"en":"Emoji created","es":"Emoji creado"},
  "Emoji alterado": {"en":"Emoji updated","es":"Emoji modificado"},
  "Emoji excluído": {"en":"Emoji deleted","es":"Emoji eliminado"},
  "Figurinha criada": {"en":"Sticker created","es":"Pegatina creada"},
  "Figurinha alterada": {"en":"Sticker updated","es":"Pegatina modificada"},
  "Figurinha excluída": {"en":"Sticker deleted","es":"Pegatina eliminada"},
  "Mensagem fixada": {"en":"Message pinned","es":"Mensaje fijado"},
  "Mensagem desafixada": {"en":"Message unpinned","es":"Mensaje desfijado"},
  "Configurações e cargos já concedidos serão mantidos.": {"en":"Settings and previously awarded roles will be kept.","es":"Se conservarán la configuración y los roles ya otorgados."},
  "Exclusão de mensagem por moderação": {"en":"Moderator message deletion","es":"Eliminación de mensaje por moderación"},
  "Exclusão em massa por moderação": {"en":"Moderator bulk deletion","es":"Eliminación masiva por moderación"},
  "Quantidade": {"en":"Count","es":"Cantidad"},
  "Administração": {"en":"Administration","es":"Administración"},
  "Configura ou desativa o canal privado de logs.": {"en":"Set or disable the private log channel.","es":"Configura o desactiva el canal privado de registros."},
  "XP e bombas": {"en":"XP and bombs","es":"XP y bombas"},
  "Confirmar reset": {"en":"Confirm reset","es":"Confirmar reinicio"},
  "Esta ação zera as estatísticas selecionadas e não pode ser desfeita pelo bot.": {"en":"This resets the selected statistics and cannot be undone by the bot.","es":"Esta acción reinicia las estadísticas seleccionadas y el bot no puede deshacerla."},
  "Alvo": {"en":"Target","es":"Objetivo"},
  "Servidor inteiro": {"en":"Entire server","es":"Servidor entero"},
  "Dados": {"en":"Data","es":"Datos"},
  "Você precisa da permissão Administrador.": {"en":"You need Administrator permission.","es":"Necesitas el permiso Administrador."},
  "Escolha um canal de texto privado, invisível para @everyone, com permissões de envio, embeds e anexos para a Kiana.": {"en":"Choose a private text channel hidden from @everyone where Kiana can send messages, embeds and attachments.","es":"Elige un canal de texto privado oculto para @everyone donde Kiana pueda enviar mensajes, embeds y archivos."},
  "Canal de logs configurado.": {"en":"Log channel configured.","es":"Canal de registros configurado."},
  "Restrinja o acesso à equipe de moderação e informe os membros sobre os logs.": {"en":"Restrict access to moderation staff and inform members about logging.","es":"Restringe el acceso al equipo de moderación e informa a los miembros sobre los registros."},
  "Logs desativados.": {"en":"Logging disabled.","es":"Registros desactivados."},
  "Reset cancelado.": {"en":"Reset cancelled.","es":"Reinicio cancelado."},
  "Estatísticas zeradas.": {"en":"Statistics reset.","es":"Estadísticas reiniciadas."},
  "Reset administrativo": {"en":"Administrative reset","es":"Reinicio administrativo"},
  "Responsável": {"en":"Moderator","es":"Responsable"},
  "Motivo": {"en":"Reason","es":"Motivo"},
  "Alterações": {"en":"Changes","es":"Cambios"},
  "Até": {"en":"Until","es":"Hasta"},
  "Membro banido": {"en":"Member banned","es":"Miembro baneado"},
  "Banimento removido": {"en":"Member unbanned","es":"Baneo eliminado"},
  "Membro expulso": {"en":"Member kicked","es":"Miembro expulsado"},
  "Cargos de membro alterados": {"en":"Member roles changed","es":"Roles del miembro modificados"},
  "Limpeza de membros": {"en":"Member prune","es":"Limpieza de miembros"},
  "Membro movido de call": {"en":"Member moved in voice","es":"Miembro movido de voz"},
  "Membro desconectado da call": {"en":"Member disconnected from voice","es":"Miembro desconectado de voz"},
  "Canal criado": {"en":"Channel created","es":"Canal creado"},
  "Canal alterado": {"en":"Channel updated","es":"Canal modificado"},
  "Canal excluído": {"en":"Channel deleted","es":"Canal eliminado"},
  "Permissões de canal alteradas": {"en":"Channel permissions changed","es":"Permisos de canal modificados"},
  "Cargo criado": {"en":"Role created","es":"Rol creado"},
  "Cargo alterado": {"en":"Role updated","es":"Rol modificado"},
  "Cargo excluído": {"en":"Role deleted","es":"Rol eliminado"},
  "Servidor alterado": {"en":"Server updated","es":"Servidor modificado"},
  "Membro silenciado": {"en":"Member timed out","es":"Miembro silenciado"},
  "Silenciamento removido": {"en":"Timeout removed","es":"Silenciamiento eliminado"},
  "Mute de voz alterado": {"en":"Voice mute changed","es":"Silencio de voz modificado"},
  "Áudio de voz alterado": {"en":"Voice deafening changed","es":"Ensordecimiento modificado"},
  "Conteúdo indisponível no cache.": {"en":"Content unavailable in cache.","es":"Contenido no disponible en caché."},
  "Sem texto.": {"en":"No text.","es":"Sin texto."},
  "Mensagem de texto deletada": {"en":"Text message deleted","es":"Mensaje de texto eliminado"},
  "Canal de texto": {"en":"Text channel","es":"Canal de texto"},
  "Mensagem": {"en":"Message","es":"Mensaje"},
  "Arquivos anexados": {"en":"Attachments","es":"Archivos adjuntos"},
  "Mudou de canal de voz": {"en":"Moved voice channel","es":"Cambió de canal de voz"},
  "Entrou no canal de voz": {"en":"Joined voice channel","es":"Entró al canal de voz"},
  "Saiu do canal de voz": {"en":"Left voice channel","es":"Salió del canal de voz"},
  "De": {"en":"From","es":"De"},
  "Para": {"en":"To","es":"A"},
  "Mensagens apagadas em massa": {"en":"Bulk message deletion","es":"Mensajes eliminados en masa"},
  "Até 20 mensagens detalhadas por exclusão em massa.": {"en":"Up to 20 detailed messages per bulk deletion.","es":"Hasta 20 mensajes detallados por eliminación masiva."},
  "Nickname alterado": {"en":"Nickname changed","es":"Apodo modificado"},
  "Antigo nickname": {"en":"Old nickname","es":"Apodo anterior"},
  "Novo nickname": {"en":"New nickname","es":"Nuevo apodo"},
  "Nenhum apelido": {"en":"No nickname","es":"Sin apodo"},
  "Avatar alterado": {"en":"Avatar changed","es":"Avatar modificado"},
  "Avatar anterior": {"en":"Previous avatar","es":"Avatar anterior"},
  "Novo avatar": {"en":"New avatar","es":"Nuevo avatar"},
  "Atividade e XP": {"en":"Activity and XP","es":"Actividad y XP"},
  "Configuração": {"en":"Configuration","es":"Configuración"},
  "Ajuda": {"en":"Help","es":"Ayuda"},
  "Configurar bombas, chances, canais e cargos imunes.": {"en":"Configure bombs, chances, channels and immune roles.","es":"Configura bombas, probabilidades, canales y roles inmunes."},
  "Exibe a classificação de pontos de bombas.": {"en":"Shows the bomb points leaderboard.","es":"Muestra la clasificación de puntos de bombas."},
  "Exibe o perfil com bombas, XP, nível e tempo em call.": {"en":"Shows the profile with bombs, XP, level and voice time.","es":"Muestra el perfil con bombas, XP, nivel y tiempo en voz."},
  "Exibe o ranking de XP e a progressão dos níveis.": {"en":"Shows the XP leaderboard and level progress.","es":"Muestra la clasificación de XP y el progreso de niveles."},
  "Define os cargos automáticos por nível de XP.": {"en":"Sets automatic roles by XP level.","es":"Define los roles automáticos por nivel de XP."},
  "Altera o idioma do bot no servidor.": {"en":"Changes the bot language in the server.","es":"Cambia el idioma del bot en el servidor."},
  "Exibe este painel de comandos.": {"en":"Shows this command panel.","es":"Muestra este panel de comandos."},
  "Sintaxe": {"en":"Syntax","es":"Sintaxis"},
  "Exemplo": {"en":"Example","es":"Ejemplo"},
  "Categoria": {"en":"Category","es":"Categoría"},
  "de": {"en":"of","es":"de"},
  "Selecionar categoria": {"en":"Select category","es":"Seleccionar categoría"},
  "Nível": {"en":"Level","es":"Nivel"},
  "Próximo nível": {"en":"Next level","es":"Siguiente nivel"},
  "Cargos por XP": {"en":"XP roles","es":"Roles por XP"},
  "Nenhum cargo por XP configurado.": {"en":"No XP roles configured.","es":"No hay roles por XP configurados."},
  "Selecione os cargos para este nível. Limpe a seleção para excluir a regra.": {"en":"Select roles for this level. Clear the selection to delete the rule.","es":"Selecciona roles para este nivel. Vacía la selección para eliminar la regla."},
  "Selecione os cargos": {"en":"Select roles","es":"Selecciona roles"},
  "Selecione um nível": {"en":"Select a level","es":"Selecciona un nivel"},
  "Definir nível": {"en":"Set level","es":"Definir nivel"},
  "Nível (1 a 10000)": {"en":"Level (1 to 10000)","es":"Nivel (1 a 10000)"},
  "Informe um nível válido de 1 a 10000.": {"en":"Enter a valid level from 1 to 10000.","es":"Introduce un nivel válido de 1 a 10000."},
  "Limite de 25 níveis com cargos.": {"en":"Limit of 25 reward levels.","es":"Límite de 25 niveles con roles."},
  "Você precisa da permissão Gerenciar Cargos.": {"en":"You need the Manage Roles permission.","es":"Necesitas el permiso Gestionar roles."},
  "Selecione apenas cargos comuns abaixo do seu cargo e do cargo da Kiana.": {"en":"Select only ordinary roles below your role and Kiana's role.","es":"Selecciona solo roles comunes por debajo de tu rol y el de Kiana."},
  "Cargos por XP atualizados.": {"en":"XP roles updated.","es":"Roles por XP actualizados."},
  "Leaderboard de XP": {"en":"XP leaderboard","es":"Clasificación de XP"},
  "Nenhuma atividade registrada.": {"en":"No activity recorded yet.","es":"Aún no hay actividad registrada."},
  "Mensagens": {"en":"Messages","es":"Mensajes"},
  "mensagens": {"en":"messages","es":"mensajes"},
  "MENSAGENS": {"en":"MESSAGES","es":"MENSAJES"},
  "Tempo em call": {"en":"Voice time","es":"Tiempo en voz"},
  "CALL": {"en":"VOICE TIME","es":"TIEMPO EN VOZ"},
  "PERFIL DO SERVIDOR": {"en":"SERVER PROFILE","es":"PERFIL DEL SERVIDOR"},
  "Canais selecionados": {"en":"Selected channels","es":"Canales seleccionados"},
  "Nenhum canal selecionado.": {"en":"No channels selected.","es":"Ningún canal seleccionado."},
  "Canais": {"en":"Channels","es":"Canales"},
  "Escolha os canais onde as bombas podem acontecer.": {"en":"Choose the channels where bombs can occur.","es":"Elige los canales donde pueden ocurrir las bombas."},
  "Escolha os canais e confirme a ativação.": {"en":"Choose the channels and confirm activation.","es":"Elige los canales y confirma la activación."},
  "Selecione os canais de texto": {"en":"Select text channels","es":"Selecciona los canales de texto"},
  "Confirmar ativação": {"en":"Confirm activation","es":"Confirmar activación"},
  "Voltar": {"en":"Back","es":"Volver"},
  "Canais das bombas": {"en":"Bomb channels","es":"Canales de bombas"},
  "Canais atualizados.": {"en":"Channels updated.","es":"Canales actualizados."},
  "Selecione pelo menos um canal.": {"en":"Select at least one channel.","es":"Selecciona al menos un canal."},
  "Status": { "en": "Status", "es": "Estado" },
  "Sistema de bombas": {
    "en": "Bomb system",
    "es": "Sistema de bombas"
  },
  "Ativado": {
    "en": "Enabled",
    "es": "Activado"
  },
  "Desativado": {
    "en": "Disabled",
    "es": "Desactivado"
  },
  "Bombas": {
    "en": "Bombs",
    "es": "Bombas"
  },
  "Chance total por mensagem": {
    "en": "Total chance per message",
    "es": "Probabilidad total por mensaje"
  },
  "Cargos imunes a bombas": {
    "en": "Bomb-immune roles",
    "es": "Roles inmunes a bombas"
  },
  "Nenhum cargo adicional.": {
    "en": "No additional roles.",
    "es": "Ningún rol adicional."
  },
  "Nenhuma bomba cadastrada.": {
    "en": "No bombs configured.",
    "es": "No hay bombas configuradas."
  },
  "Selecionada: Bomba": {
    "en": "Selected: Bomb",
    "es": "Seleccionada: Bomba"
  },
  "Bomba": {
    "en": "Bomb",
    "es": "Bomba"
  },
  "Tempo": {
    "en": "Time",
    "es": "Tiempo"
  },
  "Chance": {
    "en": "Chance",
    "es": "Probabilidad"
  },
  "Confirma a exclusão desta bomba?": {
    "en": "Delete this bomb?",
    "es": "¿Eliminar esta bomba?"
  },
  "Selecione uma bomba": {
    "en": "Select a bomb",
    "es": "Selecciona una bomba"
  },
  "Confirmar exclusão": {
    "en": "Confirm deletion",
    "es": "Confirmar eliminación"
  },
  "Cancelar": {
    "en": "Cancel",
    "es": "Cancelar"
  },
  "Criar bomba": {
    "en": "Create bomb",
    "es": "Crear bomba"
  },
  "Editar": {
    "en": "Edit",
    "es": "Editar"
  },
  "Excluir": {
    "en": "Delete",
    "es": "Eliminar"
  },
  "Desativar": {
    "en": "Disable",
    "es": "Desactivar"
  },
  "Ativar": {
    "en": "Enable",
    "es": "Activar"
  },
  "Definir cargos imunes": {
    "en": "Set immune roles",
    "es": "Definir roles inmunes"
  },
  "Editar bomba": {
    "en": "Edit bomb",
    "es": "Editar bomba"
  },
  "Duração (1min a 28 dias)": {
    "en": "Duration (1min to 28 days)",
    "es": "Duración (1min a 28 días)"
  },
  "Ex.: 5min, 1h, 1h30m ou 1d": {
    "en": "E.g. 5min, 1h, 1h30m or 1d",
    "es": "Ej.: 5min, 1h, 1h30m o 1d"
  },
  "Chance em % (até 6 casas decimais)": {
    "en": "Chance in % (up to 6 decimals)",
    "es": "Probabilidad % (hasta 6 decimales)"
  },
  "Você precisa da permissão Gerenciar Servidor.": {
    "en": "You need the Manage Server permission.",
    "es": "Necesitas el permiso Gestionar servidor."
  },
  "Cargos imunes atualizados.": {
    "en": "Immune roles updated.",
    "es": "Roles inmunes actualizados."
  },
  "Limite de bombas atingido.": {
    "en": "Bomb limit reached.",
    "es": "Límite de bombas alcanzado."
  },
  "Sistema ativado.": {
    "en": "System enabled.",
    "es": "Sistema activado."
  },
  "Sistema desativado.": {
    "en": "System disabled.",
    "es": "Sistema desactivado."
  },
  "Essa bomba não existe mais.": {
    "en": "This bomb no longer exists.",
    "es": "Esta bomba ya no existe."
  },
  "Bomba excluída.": {
    "en": "Bomb deleted.",
    "es": "Bomba eliminada."
  },
  "Bomba salva com sucesso.": {
    "en": "Bomb saved.",
    "es": "Bomba guardada."
  },
  "Informe uma duração válida, como 5min, 1h, 1h30m ou 1d.": {
    "en": "Enter a valid duration, e.g. 5min, 1h, 1h30m or 1d.",
    "es": "Introduce una duración válida, como 5min, 1h, 1h30m o 1d."
  },
  "A duração deve ser de 1 minuto a 28 dias.": {
    "en": "Duration must be between 1 minute and 28 days.",
    "es": "La duración debe estar entre 1 minuto y 28 días."
  },
  "Informe uma porcentagem com até 6 casas decimais.": {
    "en": "Enter a percentage with up to 6 decimal places.",
    "es": "Introduce un porcentaje con hasta 6 decimales."
  },
  "A chance deve ser de 0,000001% a 100%.": {
    "en": "Chance must be between 0.000001% and 100%.",
    "es": "La probabilidad debe estar entre 0,000001% y 100%."
  },
  "Limite de 25 bombas por servidor.": {
    "en": "Limit of 25 bombs per server.",
    "es": "Límite de 25 bombas por servidor."
  },
  "A soma das chances não pode ultrapassar 100%.": {
    "en": "Total chance cannot exceed 100%.",
    "es": "La probabilidad total no puede superar el 100%."
  },
  "Bombas recebidas": {
    "en": "Bombs received",
    "es": "Bombas recibidas"
  },
  "Pontos": {
    "en": "Points",
    "es": "Puntos"
  },
  "Posição": {
    "en": "Position",
    "es": "Posición"
  },
  "Sem classificação": {
    "en": "Unranked",
    "es": "Sin clasificación"
  },
  "Cargo imune": {
    "en": "Immune role",
    "es": "Rol inmune"
  },
  "Não possui": {
    "en": "None",
    "es": "No tiene"
  },
  "Imunidade automática": {
    "en": "Automatic immunity",
    "es": "Inmunidad automática"
  },
  "Sim": {
    "en": "Yes",
    "es": "Sí"
  },
  "Não": {
    "en": "No",
    "es": "No"
  },
  "Leaderboard de bombas": {
    "en": "Bomb leaderboard",
    "es": "Clasificación de bombas"
  },
  "pontos": {
    "en": "points",
    "es": "puntos"
  },
  "bomba": {
    "en": "bomb",
    "es": "bomba"
  },
  "bombas": {
    "en": "bombs",
    "es": "bombas"
  },
  "Ninguém recebeu uma bomba ainda.": {
    "en": "Nobody has received a bomb yet.",
    "es": "Nadie ha recibido una bomba todavía."
  },
  "Página": {
    "en": "Page",
    "es": "Página"
  },
  "participantes": {
    "en": "participants",
    "es": "participantes"
  },
  "Use este comando em um servidor.": {
    "en": "Use this command in a server.",
    "es": "Usa este comando en un servidor."
  },
  "Esse usuário não é membro deste servidor.": {
    "en": "This user is not a member of this server.",
    "es": "Este usuario no es miembro del servidor."
  },
  "Ranking de bombas do servidor": {
    "en": "Server bomb ranking",
    "es": "Clasificación de bombas del servidor"
  },
  "Perfil de bombas de": {
    "en": "Bomb profile of",
    "es": "Perfil de bombas de"
  },
  "PERFIL DE BOMBAS": {
    "en": "BOMB PROFILE",
    "es": "PERFIL DE BOMBAS"
  },
  "BOMBAS": {
    "en": "BOMBS",
    "es": "BOMBAS"
  },
  "PONTOS": {
    "en": "POINTS",
    "es": "PUNTOS"
  },
  "POSIÇÃO": {
    "en": "POSITION",
    "es": "POSICIÓN"
  },
  "Rank XP servidor": {
    "en": "Server XP rank",
    "es": "Rango XP servidor"
  },
  "Rank Global": {
    "en": "Global Rank",
    "es": "Rango global"
  },
  "Sem rank": {
    "en": "Unranked",
    "es": "Sin rango"
  },
  "CARGO IMUNE": {
    "en": "IMMUNE ROLE",
    "es": "ROL INMUNE"
  },
  "Possui": {
    "en": "Has role",
    "es": "Tiene rol"
  },
  "Nenhum cargo imune no perfil": {
    "en": "No immune role",
    "es": "Sin rol inmune"
  },
  "Protegido contra bombas": {
    "en": "Protected from bombs",
    "es": "Protegido contra bombas"
  },
  "Sem imunidade a bombas": {
    "en": "Not immune to bombs",
    "es": "Sin inmunidad a bombas"
  },
  "RANKING DO SERVIDOR": {
    "en": "SERVER RANKING",
    "es": "CLASIFICACIÓN DEL SERVIDOR"
  },
  "Desconhecido": {
    "en": "Unknown",
    "es": "Desconocido"
  },
  "PRIMEIRO COLOCADO": {
    "en": "FIRST PLACE",
    "es": "PRIMER PUESTO"
  },
  "NOME": {
    "en": "NAME",
    "es": "NOMBRE"
  },
  "Ainda não há outros classificados.": {
    "en": "No other ranked players yet.",
    "es": "Aún no hay otros clasificados."
  },
  "Usuário": {
    "en": "User",
    "es": "Usuario"
  },
  "Não foi possível concluir a operação.": {
    "en": "Could not complete the operation.",
    "es": "No se pudo completar la operación."
  },
  "Idioma alterado para Português (Brasil).": {
    "en": "Language changed to English.",
    "es": "Idioma cambiado a Español."
  },
  "Idioma atual": {
    "en": "Current language",
    "es": "Idioma actual"
  }
};
Object.assign(dict,{"Pedido indisponível para você.":{"en":"This request is unavailable to you.","es":"Esta solicitud no está disponible para ti."},"Casamento confirmado!":{"en":"Marriage confirmed!","es":"¡Matrimonio confirmado!"},"Pedido recusado.":{"en":"Request declined.","es":"Solicitud rechazada."},"Pedido indisponível.":{"en":"Request unavailable.","es":"Solicitud no disponible."},"Moldura indisponível.":{"en":"Frame unavailable.","es":"Marco no disponible."},"Moldura equipada: ":{"en":"Frame equipped: ","es":"Marco equipado: "},"Perfil atualizado.":{"en":"Profile updated.","es":"Perfil actualizado."},"Layout atualizado.":{"en":"Layout updated.","es":"Diseño actualizado."},"Nenhum divórcio confirmado.":{"en":"No divorce confirmed.","es":"Ningún divorcio confirmado."},"Casamento encerrado.":{"en":"Marriage ended.","es":"Matrimonio terminado."},"Minhas molduras":{"en":"My frames","es":"Mis marcos"},"Escolher moldura":{"en":"Choose frame","es":"Elegir marco"}," (Equipada)":{"en":" (Equipped)","es":" (Equipado)"},"Sobre mim":{"en":"About me","es":"Sobre mí"},"Cor do perfil (HEX)":{"en":"Profile color (HEX)","es":"Color del perfil (HEX)"},"Status personalizado":{"en":"Custom status","es":"Estado personalizado"},"Personalizar perfil":{"en":"Customize profile","es":"Personalizar perfil"},"Aceitar":{"en":"Accept","es":"Aceptar"},"Recusar":{"en":"Decline","es":"Rechazar"},"Reputação":{"en":"Reputation","es":"Reputación"},"Entrada no servidor":{"en":"Joined server","es":"Entrada al servidor"},"ENTRADA NO SERVIDOR":{"en":"JOINED SERVER","es":"ENTRADA AL SERVIDOR"},"Entrada em ":{"en":"Joined on ","es":"Entrada el "},"CASAMENTO":{"en":"MARRIAGE","es":"MATRIMONIO"},"SOBRE MIM":{"en":"ABOUT ME","es":"SOBRE MÍ"}," dias":{"en":" days","es":" días"},"Perfil":{"en":"Profile","es":"Perfil"},"Personaliza o perfil.":{"en":"Customize your profile.","es":"Personaliza tu perfil."},"Exibe ou equipa molduras disponíveis.":{"en":"View or equip available frames.","es":"Muestra o equipa marcos disponibles."},"Altera o layout do perfil.":{"en":"Change your profile layout.","es":"Cambia el diseño del perfil."},"Envia um pedido de casamento.":{"en":"Send a marriage proposal.","es":"Envía una propuesta de matrimonio."},"Encerra o casamento.":{"en":"End your marriage.","es":"Termina el matrimonio."}});
const languages = ['pt-br','en','es'];
function langOf(config) { return languages.includes(config?.lang) ? config.lang : 'pt-br'; }
function translator(config) { const lang=typeof config==='string'?langOf({lang:config}):langOf(config); return key=>dict[key]?.[lang]||key; }
function locale(config) { return ({'pt-br':'pt-BR',en:'en-US',es:'es-ES'})[langOf(typeof config==='string'?{lang:config}:config)]; }
function timeText(minutes, config, long=false) {
  const lang=langOf(config);
  if (!long) return minutes%1440===0 ? (minutes/1440)+(lang==='en'?'d':lang==='es'?(minutes===1440?' día':' días'):(minutes===1440?' dia':' dias')) : minutes%60===0 ? (minutes/60)+'h' : minutes+'min';
  const units=lang==='en'?[[1440,'day','days'],[60,'hour','hours'],[1,'minute','minutes']]:lang==='es'?[[1440,'día','días'],[60,'hora','horas'],[1,'minuto','minutos']]:[[1440,'dia','dias'],[60,'hora','horas'],[1,'minuto','minutos']];
  const parts=[]; for(const [scale,singular,plural] of units){const n=Math.floor(minutes/scale);minutes%=scale;if(n)parts.push(n+' '+(n===1?singular:plural));}
  return parts.join(lang==='en'?' and ':lang==='es'?' y ':' e ');
}
function announcement(userId,minutes,config) {
  const user='<@'+userId+'>', time=timeText(minutes,config,true);
  if(langOf(config)==='en') return user+' stepped on a landmine and has been timed out for '+time+'!';
  if(langOf(config)==='es') return user+' pisó una mina terrestre y ha sido silenciado durante '+time+'!';
  return user+' pisou em uma mina terrestre e foi silenciado por '+time+'!';
}
function localizations(en,es,pt){return {'en-US':en,'en-GB':en,'es-ES':es,'pt-BR':pt};}
module.exports={languages,langOf,translator,locale,timeText,announcement,localizations};
