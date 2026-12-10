// Préférences du joueur (RAM, compte…) stockées dans le dossier de l'application.
const fs = require('fs');
const path = require('path');

class Settings {
  constructor(file, defaults) {
    this.file = file;
    this.data = { ...defaults };
    try { Object.assign(this.data, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {}
  }
  get(key) { return this.data[key]; }
  set(key, value) {
    if (value === undefined) delete this.data[key];
    else this.data[key] = value;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
}

module.exports = { Settings };
