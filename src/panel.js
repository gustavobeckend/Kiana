'use strict';
const { ChannelType, MessageFlags, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { duration, chanceText, totalUnits, validateBomb, MAX_BOMBS } = require('./bombs');
const { translator, langOf, timeText } = require('./i18n');
const {announceActivation}=require('./bomb-notices');
const P = 'bomb:';
const row = (...components) => ({ type: 1, components });
const button = (action, label, style = 2, disabled = false) => ({ type: 2, custom_id: P + action, label, style, disabled });
const privateMessage = content => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
function panel(config, selectedId = '', notice = '', confirm = false) {
  const t=translator(config);
  const bombs = [...config.bombs].sort((a,b) => a.minutes - b.minutes || b.units - a.units);
  const selected = bombs.find(b => b.id === selectedId);
  const percent = units => (langOf(config)==='en'?chanceText(units):chanceText(units).replace('.', ',')) + '%';
  const time = minutes => timeText(minutes,config);
  const description = [
    '**'+t('Status')+':** ' + (config.enabled ? t("Ativado") : t("Desativado")),
    '**'+t('Bombas')+':** ' + bombs.length + '/' + MAX_BOMBS,
    '**'+t('Chance total por mensagem')+':** ' + percent(totalUnits(bombs)),
    '',
    '**'+t('Canais selecionados')+'**',
    config.channelIds?.length ? config.channelIds.map(id => '<#' + id + '>').join(', ') : t('Nenhum canal selecionado.'),
    '',
    '**'+t('Cargos imunes a bombas')+'**',
    config.immuneRoles.length ? config.immuneRoles.map(id => '<@&' + id + '>').join(', ') : t("Nenhum cargo adicional.")
  ];
  if (!bombs.length) description.push('', t("Nenhuma bomba cadastrada."));
  if (selected) description.push('', '**'+t('Selecionada: Bomba')+' ' + (bombs.indexOf(selected) + 1) + '**', t('Tempo')+': ' + time(selected.minutes), t('Chance')+': ' + percent(selected.units));
  if (selected && confirm) description.push('', '**'+t('Confirma a exclusão desta bomba?')+'**');
  if (notice) description.push('', notice);
  const embed = {
    title: t("Sistema de bombas"),
    color: 0x5865F2,
    description: description.join('\n'),
    fields: bombs.map((b, index) => ({
      name: t('Bomba')+' ' + (index + 1),
      value: t('Tempo')+': ' + time(b.minutes) + '\n'+t('Chance')+': ' + percent(b.units),
      inline: true
    }))
  };
  const components = [];
  if (bombs.length) components.push(row({ type: 3, custom_id: P + 'select', placeholder: t("Selecione uma bomba"), min_values: 1, max_values: 1, options: bombs.map((b, index) => ({ label: t('Bomba')+' ' + (index + 1), description: t('Tempo')+': ' + time(b.minutes) + ' | '+t('Chance')+': ' + percent(b.units), value: b.id, default: selected?.id === b.id })) }));
  if (selected && confirm) components.push(row(button('confirm:' + selected.id, t("Confirmar exclusão"), 4), button('cancel:' + selected.id, t("Cancelar"))));
  components.push(row(button('new', t("Criar bomba"), 3, bombs.length >= MAX_BOMBS), button('edit:' + (selected?.id || '-'), t("Editar"), 1, !selected), button('delete:' + (selected?.id || '-'), t("Excluir"), 4, !selected), button('toggle', config.enabled ? t("Desativar") : t("Ativar"), config.enabled ? 4 : 3), button('channels', t('Canais'), 2, !config.enabled)));
  components.push(row({ type: 6, custom_id: P + 'roles', placeholder: t("Definir cargos imunes"), min_values: 0, max_values: 25, default_values: config.immuneRoles.map(id => ({ id, type: 'role' })) }));
  return { embeds: [embed], components, allowedMentions: { parse: [] } };
}
function channelPanel(config, notice = '') {
  const t = translator(config);
  const ids = config.channelIds || [];
  const description = [
    t(config.enabled ? 'Escolha os canais onde as bombas podem acontecer.' : 'Escolha os canais e confirme a ativação.'),
    '',
    '**'+t('Canais selecionados')+'**',
    ids.length ? ids.map(id => '<#'+id+'>').join(', ') : t('Nenhum canal selecionado.')
  ];
  if (notice) description.push('', notice);
  const components = [row({ type: 8, custom_id: P+'channel-select', placeholder: t('Selecione os canais de texto'), channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement], min_values: 0, max_values: 25, default_values: ids.map(id => ({id, type:'channel'})) })];
  components.push(row(...(config.enabled ? [] : [button('activate', t('Confirmar ativação'), 3, !ids.length)]), button('channel-back', t('Voltar'))));
  return { embeds: [{ title: t('Canais das bombas'), color: 0x5865F2, description: description.join('\n') }], components, allowedMentions: { parse: [] } };
}
function validChannelIds(guild, ids) {
  return [...new Set(ids)].filter(id => {
    const channel = guild.channels.cache.get(id);
    return channel && [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type);
  }).slice(0,25);
}
function form(bomb,config) {
  const t=translator(config);
  const modal = new ModalBuilder().setCustomId(P + 'save:' + (bomb?.id || 'new')).setTitle(bomb ? t("Editar bomba") : t("Criar bomba"));
  const minutes = new TextInputBuilder().setCustomId('minutes').setLabel(t("Duração (1min a 28 dias)")).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40).setPlaceholder(t("Ex.: 5min, 1h, 1h30m ou 1d"));
  const chance = new TextInputBuilder().setCustomId('chance').setLabel(t("Chance em % (até 6 casas decimais)")).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(10).setPlaceholder(langOf(config)==='en'?'0.01':'0,01');
  if (bomb) { minutes.setValue(duration(bomb.minutes).replace(' dia(s)', 'd')); chance.setValue(langOf(config)==='en'?chanceText(bomb.units):chanceText(bomb.units).replace('.', ',')); }
  return modal.addComponents(new ActionRowBuilder().addComponents(minutes), new ActionRowBuilder().addComponents(chance));
}
function authorized(i) { return i.inGuild() && i.memberPermissions?.has(PermissionFlagsBits.ManageGuild); }
async function handlePanel(i, store) {
  const command = i.isChatInputCommand() && i.commandName === 'bombas';
  const component = (i.isMessageComponent() || i.isModalSubmit()) && i.customId.startsWith(P);
  if (!command && !component) return;
  const config = i.guildId?store.get(i.guildId):{};
  const t=translator(config);
  if (!authorized(i)) return i.reply(privateMessage(t('Você precisa da permissão Gerenciar Servidor.')));
  if (command) return i.reply({ ...panel(config), flags: MessageFlags.Ephemeral });
  if (i.message?.flags.has(MessageFlags.IsComponentsV2)) return i.reply({ ...panel(config), flags: MessageFlags.Ephemeral });
  const [action, id] = i.customId.slice(P.length).split(':');
  const update = (cfg, selected, note, confirm) => i.update(panel(cfg, selected, note, confirm));
  if (i.isStringSelectMenu() && action === 'select') return update(config, i.values[0]);
  if (i.isRoleSelectMenu() && action === 'roles') {
    const next = store.set(i.guildId, { ...config, immuneRoles: i.values.filter(id => id !== i.guildId) });
    return update(next, '', t("Cargos imunes atualizados."));
  }
  if (i.isChannelSelectMenu() && action === 'channel-select') {
    const channelIds = validChannelIds(i.guild, i.values);
    const next = store.set(i.guildId, { ...config, channelIds, enabled: config.enabled && channelIds.length > 0 });
    await i.update(channelPanel(next, t('Canais atualizados.')));
    await announceActivation(i.guild,config,next,store);
    return;
  }
  if (i.isButton()) {
    if (action === 'channel-back') return update(config);
    if (action === 'channels') {
      const channelIds = validChannelIds(i.guild, config.channelIds || []);
      const next = store.set(i.guildId, { ...config, channelIds, enabled: config.enabled && channelIds.length > 0 });
      return i.update(channelPanel(next));
    }
    if (action === 'activate') {
      const channelIds = validChannelIds(i.guild, config.channelIds || []);
      const next = store.set(i.guildId, { ...config, channelIds, enabled: channelIds.length > 0 });
      if (!next.enabled) return i.update(channelPanel(next, t('Selecione pelo menos um canal.')));
      await update(next, '', t('Sistema ativado.'));
      await announceActivation(i.guild,config,next,store);
      return;
    }
    const bomb = config.bombs.find(b => b.id === id);
    if (action === 'new') {
      if (config.bombs.length >= MAX_BOMBS) return i.reply(privateMessage(t("Limite de bombas atingido.")));
      return i.showModal(form(undefined,config));
    }
    if (action === 'toggle') {
      if (!config.enabled) {
        const channelIds = validChannelIds(i.guild, config.channelIds || []);
        const next = store.set(i.guildId, { ...config, channelIds, enabled: false });
        return i.update(channelPanel(next));
      }
      const next = store.set(i.guildId, { ...config, enabled: false });
      return update(next, '', t("Sistema desativado."));
    }
    if (!bomb) return update(config, '', t("Essa bomba não existe mais."));
    if (action === 'edit') return i.showModal(form(bomb,config));
    if (action === 'delete') return update(config, id, '', true);
    if (action === 'cancel') return update(config, id);
    if (action === 'confirm') {
      const next = store.set(i.guildId, { ...config, bombs: config.bombs.filter(b => b.id !== id) });
      return update(next, '', t("Bomba excluída."));
    }
  }
  if (i.isModalSubmit() && action === 'save') {
    let bomb;
    try { bomb = validateBomb(i.fields.getTextInputValue('minutes'), i.fields.getTextInputValue('chance'), config.bombs, id === 'new' ? undefined : id); }
    catch (error) { return i.reply(privateMessage(t(error.message))); }
    const bombs = id === 'new' ? [...config.bombs, bomb] : config.bombs.map(b => b.id === id ? bomb : b);
    const next = store.set(i.guildId, { ...config, bombs });
    if (i.isFromMessage()) return update(next, bomb.id, t("Bomba salva com sucesso."));
    return i.reply({ ...panel(next, bomb.id, t("Bomba salva com sucesso.")), flags: MessageFlags.Ephemeral });
  }
}
module.exports = { handlePanel, panel, channelPanel };
