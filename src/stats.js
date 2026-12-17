'use strict';
const { TOTAL } = require('./bombs');
// 0,1% = 10 pontos. A raiz quadrada valoriza raridade sem inflar demais o ranking.
function pointsForBomb(bomb) {
  if (!Number.isSafeInteger(bomb.units) || bomb.units < 1 || bomb.units > TOTAL) throw new RangeError('Chance inválida.');
  return Math.max(1, Math.round(10 * Math.sqrt(100000 / bomb.units)));
}
function getStats(config, userId) {
  return config.stats?.[userId] || { bombs: 0, points: 0 };
}
function recordBomb(store, guildId, userId, bomb) {
  const config = store.get(guildId);
  const previous = getStats(config, userId);
  const earned = pointsForBomb(bomb);
  const stats = { bombs: previous.bombs + 1, points: previous.points + earned };
  store.set(guildId, { ...config, stats: { ...config.stats, [userId]: stats } });
  const g=store.global(),p=getStats(g,userId);store.setGlobal({...g,stats:{...g.stats,[userId]:{bombs:p.bombs+1,points:p.points+earned}}});
  return { ...stats, earned };
}
function ranking(config) {
  return Object.entries(config.stats || {}).filter(([, s]) => s.bombs > 0)
    .map(([id, s]) => ({ id, bombs: s.bombs, points: s.points }))
    .sort((a,b) => b.points - a.points || b.bombs - a.bombs || a.id.localeCompare(b.id));
}
function immunity(member, config) {
  const roles = config.immuneRoles.filter(id => member.roles.cache.has(id));
  return { roles, automatic: member.user.bot || member.id === member.guild.ownerId || !member.moderatable };
}
module.exports = { pointsForBomb, getStats, recordBomb, ranking, immunity };
