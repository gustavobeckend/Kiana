'use strict';
const { randomInt, randomUUID } = require('node:crypto');
const SCALE = 1_000_000; // unidades por ponto percentual
const TOTAL = 100 * SCALE;
const MAX_BOMBS = 25;
const DEFAULTS = [[3,0.1],[5,0.01],[7,0.008],[10,0.006],[15,0.004],[30,0.002],[45,0.0015],[60,0.001],[120,0.0005],[360,0.0002],[1440,0.0001]];
function defaults() {
  return { enabled: false, immuneRoles: [], bombs: DEFAULTS.map(([minutes, chance]) => ({ id: randomUUID(), minutes, units: Math.round(chance * SCALE) })) };
}
function duration(minutes) {
  if (minutes % 1440 === 0) return (minutes / 1440) + ' dia(s)';
  if (minutes % 60 === 0) return (minutes / 60) + 'h';
  return minutes + 'min';
}
function chanceText(units) {
  return (units / SCALE).toFixed(6).replace(/\.?0+$/, '') || '0';
}
function totalUnits(bombs) { return bombs.reduce((sum, bomb) => sum + bomb.units, 0); }
function validateBomb(minutesText, chanceInput, existing, id) {
  const m = String(minutesText).trim();
  const c = String(chanceInput).trim().replace(',', '.');
  if (!/^\d+$/.test(m) || !/^\d+(?:\.\d{1,6})?$/.test(c)) throw new Error('Informe minutos inteiros e uma porcentagem com até 6 casas decimais.');
  const minutes = Number(m), units = Math.round(Number(c) * SCALE);
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 40320) throw new Error('A duração deve ser de 1 a 40320 minutos (28 dias).');
  if (!Number.isSafeInteger(units) || units < 1 || units > TOTAL) throw new Error('A chance deve ser de 0,000001% a 100%.');
  if (id && !existing.some(b => b.id === id)) throw new Error('Essa bomba não existe mais.');
  if (!id && existing.length >= MAX_BOMBS) throw new Error('Limite de 25 bombas por servidor.');
  if (totalUnits(existing.filter(b => b.id !== id)) + units > TOTAL) throw new Error('A soma das chances não pode ultrapassar 100%.');
  return { id: id || randomUUID(), minutes, units };
}
function drawBomb(bombs, roll = randomInt(TOTAL)) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= TOTAL) throw new RangeError('Sorteio fora do intervalo.');
  let end = 0;
  for (const bomb of bombs) {
    end += bomb.units;
    if (roll < end) return bomb;
  }
  return null;
}
function eligible(message, config) {
  if (!config.enabled || !message.guild || !message.author || message.author.bot || message.webhookId || message.system) return false;
  const member = message.member;
  if (!member || member.id === message.guild.ownerId || !member.moderatable || member.isCommunicationDisabled()) return false;
  if (config.immuneRoles.some(id => member.roles.cache.has(id))) return false;
  return true;
}
module.exports = { defaults, duration, chanceText, totalUnits, validateBomb, drawBomb, eligible, TOTAL, MAX_BOMBS };
