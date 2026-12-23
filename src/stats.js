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
  const local={...config,stats:{...config.stats,[userId]:stats}};
  const g=store.global(),p=getStats(g,userId),global={...g,stats:{...g.stats,[userId]:{bombs:p.bombs+1,points:p.points+earned}}};
  if(store.setMany)store.setMany([[guildId,local],['__global',global]]);
  else{store.set(guildId,local);store.setGlobal(global);}
  return { ...stats, earned };
}
const rankingCache=new WeakMap(),managedStats=new WeakSet();
function trackStats(config){if(config?.stats&&typeof config.stats==='object')managedStats.add(config.stats);return config;}
function ranking(config) {
  const source=config.stats;
  if(source&&managedStats.has(source)&&rankingCache.has(source))return rankingCache.get(source);
  const rows=Object.entries(source || {}).filter(([, s]) => s.bombs > 0)
    .map(([id, s]) => ({ id, bombs: s.bombs, points: s.points }))
    .sort((a,b) => b.points - a.points || b.bombs - a.bombs || a.id.localeCompare(b.id));
  if(source&&managedStats.has(source))rankingCache.set(source,rows);
  return rows;
}
function immunity(member, config) {
  const roles = config.immuneRoles.filter(id => member.roles.cache.has(id));
  return { roles, automatic: member.user.bot || member.id === member.guild.ownerId || !member.moderatable };
}
module.exports = { pointsForBomb, getStats, recordBomb, ranking, immunity, trackStats };
