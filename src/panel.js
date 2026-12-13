'use strict';
const { MessageFlags, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { duration, chanceText, totalUnits, validateBomb, MAX_BOMBS } = require('./bombs');
const P = 'bomb:';
const row = (...components) => ({ type: 1, components });
const button = (action, label, style = 2, disabled = false) => ({ type: 2, custom_id: P + action, label, style, disabled });
const privateMessage = content => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
function panel(config, selectedId = '', notice = '', confirm = false) {
  const bombs = [...config.bombs].sort((a,b) => a.minutes - b.minutes || b.units - a.units);
  const selected = bombs.find(b => b.id === selectedId);
  const percent = units => chanceText(units).replace('.', ',') + '%';
  const time = minutes => minutes === 1440 ? '1 dia' : duration(minutes);
  const description = [
    '**Status:** ' + (config.enabled ? 'Ativado' : 'Desativado'),
    '**Bombas:** ' + bombs.length + '/' + MAX_BOMBS,
    '**Chance total por mensagem:** ' + percent(totalUnits(bombs)),
    '',
    '**Cargos imunes a bombas**',
    config.immuneRoles.length ? config.immuneRoles.map(id => '<@&' + id + '>').join(', ') : 'Nenhum cargo adicional.'
  ];
  if (!bombs.length) description.push('', 'Nenhuma bomba cadastrada.');
  if (selected) description.push('', '**Selecionada: Bomba ' + (bombs.indexOf(selected) + 1) + '**', 'Tempo: ' + time(selected.minutes), 'Chance: ' + percent(selected.units));
  if (selected && confirm) description.push('', '**Confirma a exclusão desta bomba?**');
  if (notice) description.push('', notice);
  const embed = {
    title: 'Sistema de bombas',
    color: 0x5865F2,
    description: description.join('\n'),
    fields: bombs.map((b, index) => ({
      name: 'Bomba ' + (index + 1),
      value: 'Tempo: ' + time(b.minutes) + '\nChance: ' + percent(b.units),
      inline: true
    }))
  };
  const components = [];
  if (bombs.length) components.push(row({ type: 3, custom_id: P + 'select', placeholder: 'Selecione uma bomba', min_values: 1, max_values: 1, options: bombs.map((b, index) => ({ label: 'Bomba ' + (index + 1), description: 'Tempo: ' + time(b.minutes) + ' | Chance: ' + percent(b.units), value: b.id, default: selected?.id === b.id })) }));
  if (selected && confirm) components.push(row(button('confirm:' + selected.id, 'Confirmar exclusão', 4), button('cancel:' + selected.id, 'Cancelar')));
  components.push(row(button('new', 'Criar bomba', 3, bombs.length >= MAX_BOMBS), button('edit:' + (selected?.id || '-'), 'Editar', 1, !selected), button('delete:' + (selected?.id || '-'), 'Excluir', 4, !selected), button('toggle', config.enabled ? 'Desativar' : 'Ativar', config.enabled ? 4 : 3)));
  components.push(row({ type: 6, custom_id: P + 'roles', placeholder: 'Definir cargos imunes', min_values: 0, max_values: 25, default_values: config.immuneRoles.map(id => ({ id, type: 'role' })) }));
  return { embeds: [embed], components, allowedMentions: { parse: [] } };
}
function form(bomb) {
  const modal = new ModalBuilder().setCustomId(P + 'save:' + (bomb?.id || 'new')).setTitle(bomb ? 'Editar bomba' : 'Criar bomba');
  const minutes = new TextInputBuilder().setCustomId('minutes').setLabel('Duração (1min a 28 dias)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40).setPlaceholder('Ex.: 5min, 1h, 1h30m ou 1d');
  const chance = new TextInputBuilder().setCustomId('chance').setLabel('Chance em % (até 6 casas decimais)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(10).setPlaceholder('0,01');
  if (bomb) { minutes.setValue(duration(bomb.minutes).replace(' dia(s)', 'd')); chance.setValue(chanceText(bomb.units).replace('.', ',')); }
  return modal.addComponents(new ActionRowBuilder().addComponents(minutes), new ActionRowBuilder().addComponents(chance));
}
function authorized(i) { return i.inGuild() && i.memberPermissions?.has(PermissionFlagsBits.ManageGuild); }
async function handlePanel(i, store) {
  const command = i.isChatInputCommand() && i.commandName === 'bombas';
  const component = (i.isMessageComponent() || i.isModalSubmit()) && i.customId.startsWith(P);
  if (!command && !component) return;
  if (!authorized(i)) return i.reply(privateMessage('Você precisa da permissão Gerenciar Servidor.'));
  const config = store.get(i.guildId);
  if (command) return i.reply({ ...panel(config), flags: MessageFlags.Ephemeral });
  if (i.message?.flags.has(MessageFlags.IsComponentsV2)) return i.reply({ ...panel(config), flags: MessageFlags.Ephemeral });
  const [action, id] = i.customId.slice(P.length).split(':');
  const update = (cfg, selected, note, confirm) => i.update(panel(cfg, selected, note, confirm));
  if (i.isStringSelectMenu() && action === 'select') return update(config, i.values[0]);
  if (i.isRoleSelectMenu() && action === 'roles') {
    const next = store.set(i.guildId, { ...config, immuneRoles: i.values.filter(id => id !== i.guildId) });
    return update(next, '', 'Cargos imunes atualizados.');
  }
  if (i.isButton()) {
    const bomb = config.bombs.find(b => b.id === id);
    if (action === 'new') {
      if (config.bombs.length >= MAX_BOMBS) return i.reply(privateMessage('Limite de bombas atingido.'));
      return i.showModal(form());
    }
    if (action === 'toggle') {
      const next = store.set(i.guildId, { ...config, enabled: !config.enabled });
      return update(next, '', next.enabled ? 'Sistema ativado.' : 'Sistema desativado.');
    }
    if (!bomb) return update(config, '', 'Essa bomba não existe mais.');
    if (action === 'edit') return i.showModal(form(bomb));
    if (action === 'delete') return update(config, id, '', true);
    if (action === 'cancel') return update(config, id);
    if (action === 'confirm') {
      const next = store.set(i.guildId, { ...config, bombs: config.bombs.filter(b => b.id !== id) });
      return update(next, '', 'Bomba excluída.');
    }
  }
  if (i.isModalSubmit() && action === 'save') {
    let bomb;
    try { bomb = validateBomb(i.fields.getTextInputValue('minutes'), i.fields.getTextInputValue('chance'), config.bombs, id === 'new' ? undefined : id); }
    catch (error) { return i.reply(privateMessage(error.message)); }
    const bombs = id === 'new' ? [...config.bombs, bomb] : config.bombs.map(b => b.id === id ? bomb : b);
    const next = store.set(i.guildId, { ...config, bombs });
    if (i.isFromMessage()) return update(next, bomb.id, 'Bomba salva com sucesso.');
    return i.reply({ ...panel(next, bomb.id, 'Bomba salva com sucesso.'), flags: MessageFlags.Ephemeral });
  }
}
module.exports = { handlePanel, panel };
