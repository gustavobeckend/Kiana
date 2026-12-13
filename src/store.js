'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { defaults } = require('./bombs');
class Store {
  constructor(file = path.join(__dirname, '..', 'data', 'guilds.json')) {
    this.file = file;
    this.data = new Map();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.data = new Map(Object.entries(parsed));
    }
  }
  get(id) {
    if (!this.data.has(id)) this.set(id, defaults());
    const config = this.data.get(id);
    // Configurações antigas não podem ativar bombas em canais não autorizados.
    if (!Array.isArray(config.channelIds)) return this.set(id, { ...config, enabled: false, channelIds: [] });
    if (config.enabled && !config.channelIds.length) return this.set(id, { ...config, enabled: false });
    return config;
  }
  set(id, config) {
    const next = new Map(this.data);
    next.set(id, config);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(Object.fromEntries(next), null, 2), { mode: 0o600 });
    fs.renameSync(temp, this.file);
    this.data = next;
    return config;
  }
}
module.exports = { Store };
