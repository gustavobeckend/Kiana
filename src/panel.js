'use strict';
const { MessageFlags, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { duration, chanceText, totalUnits, validateBomb, MAX_BOMBS } = require('./bombs');
const P = 'bomb:';
const text = content => ({ type: 10, content });
const row = (...components) => ({ type: 1, components });
const button = (action, label, style = 2, disabled = false) => ({ type: 2, custom_id: P + action, label, style, disabled });
const separator = { type: 14, divider: true, spacing: 1 };
const privateMessage = content => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
function panel(config, selectedId = '', notice = '', confirm = false) {
  const bombs = [...config.bombs].sort((a,b) => a.minutes - b.minutes || b.units - a.units);
  const selected = bombs.find(b => b.id === selectedId);
  const components = [
    text('# Sistema de bombas\nPerlica | Gerenciamento de punições aleatórias'),
    separator,
    text('**Status:** ' + (config.enabled ? 'Ativado' : 'Desativado') + '\n**Bombas:** ' + bombs.length + '/' + MAX_BOMBS + '\n**Chance total por mensagem:** ' + chanceText(totalUnits(bombs)) + '%'),
    text(bombs.length ? bombs.map(b => '• **' + duration(b.minutes) + '** — ' + chanceText(b.units) + '%').join('\n') : 'Nenhuma bomba cadastrada.'),
    separator
  ];
  if (notice) components.push(text(notice));
  if (bombs.length) components.push(row({ type: 3, custom_id: P + 'select', placeholder: 'Selecione uma bomba', min_values: 1, max_values: 1, options: bombs.map(b => ({ label: 'Bomba de ' + duration(b.minutes), description: chanceText(b.units) + '% por mensagem', value: b.id, default: selected?.id === b.id })) }));
  if (selected) {
    components.push(text('**Selecionada:** ' + duration(selected.minutes) + ' | ' + chanceText(selected.units) + '%'));
    if (confirm) components.push(text('Confirma a exclusão desta bomba?'), row(button('confirm:' + selected.id, 'Confirmar exclusão', 4), button('cancel:' + selected.id, 'Cancelar')));
  }
  components.push(row(button('new', 'Criar bomba', 3, bombs.length >= MAX_BOMBS), button('edit:' + (selected?.id || '-'), 'Editar', 1, !selected), button('delete:' + (selected?.id || '-'), 'Excluir', 4, !selected), button('toggle', config.enabled ? 'Desativar' : 'Ativar', config.enabled ? 4 : 3)));
  components.push(separator, text('**Cargos imunes a bombas**\n' + (config.immuneRoles.length ? config.immuneRoles.map(id => '<@&' + id + '>').join(', ') : 'Nenhum cargo adicional.')));
  components.push(row({ type: 6, custom_id: P + 'roles', placeholder: 'Definir cargos imunes', min_values: 0, max_values: 25 }));
  return { components: [{ type: 17, accent_color: 0x5865F2, components }], allowedMentions: { parse: [] } };
}
function form(bomb) {
  const modal = new ModalBuilder().setCustomId(P + 'save:' + (bomb?.id || 'new')).setTitle(bomb ? 'Editar bomba' : 'Criar bomba');
  const minutes = new TextInputBuilder().setCustomId('minutes').setLabel('Duração em minutos (1 a 40320)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(5).setPlaceholder('5');
  const chance = new TextInputBuilder().setCustomId('chance').setLabel('Chance em % (até 6 casas decimais)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(10).setPlaceholder('0,01');
  if (bomb) { minutes.setValue(String(bomb.minutes)); chance.setValue(chanceText(bomb.units)); }
  return modal.addComponents(new ActionRowBuilder().addComponents(minutes), new ActionRowBuilder().addComponents(chance));
}
function authorized(i) { return i.inGuild() && i.memberPermissions?.has(PermissionFlagsBits.ManageGuild); }
async function handlePanel(i, store) {
  const command = i.isChatInputCommand() && i.commandName === 'bombas';
  const component = (i.isMessageComponent() || i.isModalSubmit()) && i.customId.startsWith(P);
  if (!command && !component) return;
  if (!authorized(i)) return i.reply(privateMessage('Você precisa da permissão Gerenciar Servidor.'));
  const config = store.get(i.guildId);
  if (command) return i.reply({ ...panel(config), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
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
    return i.reply({ ...panel(next, bomb.id, 'Bomba salva com sucesso.'), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
  }
}
module.exports = { handlePanel, panel };
