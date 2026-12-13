'use strict';
const { randomInt, randomUUID } = require('node:crypto');
const SCALE = 1_000_000; // unidades por ponto percentual
const TOTAL = 100 * SCALE;
const MAX_BOMBS = 25;
const DEFAULTS = [[3,0.1],[5,0.01],[7,0.008],[10,0.006],[15,0.004],[30,0.002],[45,0.0015],[60,0.001],[120,0.0005],[360,0.0002],[1440,0.0001]];
function defaults() {
  return { enabled: false, channelIds: [], immuneRoles: [], bombs: DEFAULTS.map(([minutes, chance]) => ({ id: randomUUID(), minutes, units: Math.round(chance * SCALE) })) };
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
function parseDuration(input) {
  const value = String(input).trim().toLowerCase();
  const invalid = () => new Error('Informe uma duração válida, como 5min, 1h, 1h30m ou 1d.');
  const range = () => new Error('A duração deve ser de 1 minuto a 28 dias.');
  let minutes = 0;
  if (/^\d+$/.test(value)) {
    minutes = Number(value);
  } else {
    const units = { d: 1440, dia: 1440, dias: 1440, 'día':1440, 'días':1440, day:1440, days:1440, h: 60, hr: 60, hrs: 60, hora: 60, horas: 60, hour:60, hours:60, m: 1, min: 1, mins: 1, minuto: 1, minutos: 1, minute:1, minutes:1 };
    const part = /\s*(\d+)\s*(d[ií]as?|days?|d|horas?|hours?|hrs?|h|minutos?|minutes?|mins?|m)/y;
    let offset = 0;
    let previous = Infinity;
    while (offset < value.length) {
      part.lastIndex = offset;
      const match = part.exec(value);
      if (!match) throw invalid();
      const multiplier = units[match[2]];
      if (multiplier >= previous) throw invalid();
      previous = multiplier;
      minutes += Number(match[1]) * multiplier;
      if (!Number.isSafeInteger(minutes) || minutes > 40320) throw range();
      offset = part.lastIndex;
    }
  }
  if (!value) throw invalid();
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 40320) throw range();
  return minutes;
}
function validateBomb(minutesText, chanceInput, existing, id) {
  const c = String(chanceInput).trim().replace(',', '.');
  const minutes = parseDuration(minutesText);
  if (!/^\d+(?:\.\d{1,6})?$/.test(c)) throw new Error('Informe uma porcentagem com até 6 casas decimais.');
  const units = Math.round(Number(c) * SCALE);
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
  if (!Array.isArray(config.channelIds) || !config.channelIds.includes(message.channelId)) return false;
  const member = message.member;
  if (!member || member.id === message.guild.ownerId || !member.moderatable || member.isCommunicationDisabled()) return false;
  if (config.immuneRoles.some(id => member.roles.cache.has(id))) return false;
  return true;
}
module.exports = { defaults, duration, chanceText, totalUnits, parseDuration, validateBomb, drawBomb, eligible, TOTAL, MAX_BOMBS };
