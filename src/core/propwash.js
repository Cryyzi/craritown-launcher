// Radiocommande PropWash : écrit le réglage fait dans le launcher dans config/propwash/input.json.
//
// PropWash (0.6.x) range un profil par manette, indexé par le GUID SDL de l'appareil.
// Ce GUID ne peut pas être recalculé depuis le launcher (il contient une empreinte du nom et
// la version du pilote) : on le retrouve donc
//   1. dans un profil déjà créé par le jeu pour la même radio (même USB vendor:product),
//   2. sinon dans les logs du jeu, où PropWash écrit « Controller verbunden: ... | GUID ... | USB vvvv:pppp ».
// Si la radio n'a jamais été branchée pendant une partie, le réglage reste « en attente » et
// le launcher l'applique tout seul dès que le jeu l'a vue une fois (à la fermeture du jeu ou au prochain JOUER).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SWITCH_KEYS = ['arm', 'angle', 'horizon', 'rescue', 'beeper', 'turtle', 'flip_over', 'reset'];
const STICK_MODES = ['MODE_1', 'MODE_2', 'MODE_3', 'MODE_4'];

function configFile(gameDir) {
  return path.join(gameDir, 'config', 'propwash', 'input.json');
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

const hex4 = (n) => (Number(n) & 0xffff).toString(16).padStart(4, '0');

// Octets 4-5 (vendor) et 8-9 (product) du GUID SDL, en petit-boutiste.
function guidUsb(guid) {
  if (!/^[0-9a-f]{32}$/i.test(guid || '')) return null;
  const le = (i) => guid.slice(i + 2, i + 4) + guid.slice(i, i + 2);
  return `${le(8)}:${le(16)}`.toLowerCase();
}

// Dernière ligne « Controller verbunden » des logs du jeu pour ce vendor:product.
function findInLogs(gameDir, usb, name) {
  const dir = path.join(gameDir, 'logs');
  let files = [];
  try {
    files = fs.readdirSync(dir)
      .filter((f) => /^(latest\.log|debug\.log|\d{4}-\d{2}-\d{2}-\d+\.log(\.gz)?)$/.test(f))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)
      .slice(0, 15)
      .map((x) => x.f);
  } catch { return null; }
  const re = /Controller verbunden: "(.*?)" \| GUID ([0-9a-f]{32}) \| (-?\d+) Achsen, (-?\d+) Tasten.*?\| USB ([0-9a-f]{4}):([0-9a-f]{4})/gi;
  for (const f of files) {
    let text;
    try {
      const buf = fs.readFileSync(path.join(dir, f));
      text = (f.endsWith('.gz') ? zlib.gunzipSync(buf) : buf).toString('utf8');
    } catch { continue; }
    let found = null;
    for (const m of text.matchAll(re)) {
      const hit = usb ? `${m[5]}:${m[6]}`.toLowerCase() === usb : norm(m[1]) === name;
      if (hit) found = { guid: m[2].toLowerCase(), name: m[1], axes: +m[3], buttons: +m[4] };
    }
    if (found) return found;
  }
  return null;
}

// Sans identifiant USB (Windows ne le donne pas toujours au launcher) : recherche par nom.
const norm = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function findByName(gameDir, name) {
  const want = norm(name);
  if (!want) return null;
  const cfg = readJson(configFile(gameDir));
  const keys = cfg && cfg.profiles ? Object.keys(cfg.profiles).filter((g) => norm(cfg.profiles[g].name) === want) : [];
  if (keys.length) return { guid: keys[keys.length - 1], name: cfg.profiles[keys[keys.length - 1]].name, axes: null };
  const fromLog = findInLogs(gameDir, null, want);
  return fromLog;
}

function findDevice(gameDir, usb) {
  const cfg = readJson(configFile(gameDir));
  if (cfg && cfg.profiles) {
    // Le plus récent en dernier (PropWash « touche » le profil utilisé)
    const keys = Object.keys(cfg.profiles).filter((g) => guidUsb(g) === usb);
    if (keys.length) {
      const guid = keys[keys.length - 1];
      const fromLog = findInLogs(gameDir, usb);
      return { guid, name: cfg.profiles[guid].name || '', axes: fromLog && fromLog.guid === guid ? fromLog.axes : null };
    }
  }
  return findInLogs(gameDir, usb);
}

const num = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : def);

function channel(c) {
  if (!c || !Number.isInteger(c.axis) || c.axis < 0 || c.axis > 63) return { axis: -1, invert: false, min: -1, center: 0, max: 1 };
  let min = num(c.min, -1.5, 1.5, -1);
  let max = num(c.max, -1.5, 1.5, 1);
  if (max - min < 0.1) { min = -1; max = 1; }
  let center = num(c.center, min, max, (min + max) / 2);
  if (center <= min || center >= max) center = (min + max) / 2;
  return { axis: c.axis, invert: !!c.invert, min, center, max };
}

function switchAssignment(s) {
  if (!s || !Number.isInteger(s.index) || s.index < 0 || s.index > 127) return null;
  if (s.source === 'BUTTON') return { source: 'BUTTON', index: s.index, low: 0.5, high: 1, invert: false, toggle: false, startOn: false };
  if (s.source !== 'AXIS') return null;
  const low = num(s.low, -1.2, 1.2, 0.5);
  const high = num(s.high, -1.2, 1.2, 1);
  return { source: 'AXIS', index: s.index, low: Math.min(low, high), high: Math.max(low, high), invert: false, toggle: false, startOn: false };
}

// Fusionne le réglage du launcher dans input.json, en gardant tout le reste (commandes, addons, souris…).
function writeProfile(gameDir, device, setup) {
  const file = configFile(gameDir);
  const cfg = readJson(file) || {};
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.avant-launcher');

  cfg.profiles = cfg.profiles && typeof cfg.profiles === 'object' ? cfg.profiles : {};
  const prev = cfg.profiles[device.guid] || {};
  const switches = { ...(prev.switches || {}) };
  for (const key of SWITCH_KEYS) {
    const s = switchAssignment(setup.switches && setup.switches[key]);
    if (s) switches[key] = s;
    else if (setup.switches && key in setup.switches) delete switches[key];
  }
  const profile = {
    ...prev,
    name: prev.name || device.name || setup.name || '',
    gamepadLayout: false,
    roll: channel(setup.roll),
    pitch: channel(setup.pitch),
    yaw: channel(setup.yaw),
    throttle: channel(setup.throttle),
    deadband: num(setup.deadband, 0, 0.3, prev.deadband ?? 0.01),
    throttleMode: prev.throttleMode || 'FULL_RANGE',
    throttleRate: prev.throttleRate ?? 0.8,
    switches,
    commands: prev.commands || {},
    addonAxes: prev.addonAxes || {},
    setupDone: true,
  };
  // Le profil utilisé est placé en dernier, comme le fait PropWash.
  delete cfg.profiles[device.guid];
  cfg.profiles[device.guid] = profile;
  cfg.selectedGuid = device.guid;
  if (STICK_MODES.includes(setup.stickMode)) cfg.stickMode = setup.stickMode;
  if (Array.isArray(cfg.neverAsk)) cfg.neverAsk = cfg.neverAsk.filter((g) => g !== device.guid);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// Applique un réglage. Renvoie { applied: true, ... } ou { applied: false, reason: 'unknown-device' }.
function apply(gameDir, setup) {
  const hasUsb = Number.isInteger(setup.vendor) && Number.isInteger(setup.product);
  const usb = hasUsb ? `${hex4(setup.vendor)}:${hex4(setup.product)}` : null;
  // Lu avec SDL comme le jeu : le GUID est déjà le bon.
  if (/^[0-9a-f]{32}$/i.test(setup.guid || '')) {
    const device = { guid: setup.guid.toLowerCase(), name: setup.name || '', axes: setup.axisCount };
    writeProfile(gameDir, device, setup);
    return { applied: true, guid: device.guid, name: device.name, usb, axisMismatch: false, gameAxes: device.axes };
  }
  const device = hasUsb ? findDevice(gameDir, usb) || findByName(gameDir, setup.name) : findByName(gameDir, setup.name);
  if (!device) return { applied: false, reason: 'unknown-device', usb };
  writeProfile(gameDir, device, setup);
  const axisMismatch = device.axes != null && setup.axisCount != null && device.axes !== setup.axisCount;
  return { applied: true, guid: device.guid, name: device.name, usb, axisMismatch, gameAxes: device.axes };
}

module.exports = { apply, configFile, guidUsb, findInLogs, SWITCH_KEYS };
