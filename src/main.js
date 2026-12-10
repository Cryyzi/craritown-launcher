// Processus principal Electron : fenêtre, connexion, installation et lancement du jeu.
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Version, launch } = require('@xmcl/core');

const { Settings } = require('./core/settings');
const auth = require('./core/auth');
const { fetchManifest, syncModpack } = require('./core/modpack');
const { installVanilla } = require('./core/minecraft');
const { ensureJava } = require('./core/java');
const { ensureNeoForge } = require('./core/neoforge');
const { pingServer } = require('./core/server-status');
const { Presence } = require('./core/discord');
const { ensureServerInList } = require('./core/servers-list');
const propwash = require('./core/propwash');
const { RadioReader } = require('./core/radio-sdl');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'launcher.config.json'), 'utf8'));
const manifestUrl =
  config.manifestUrl ||
  `https://raw.githubusercontent.com/${config.github.owner}/${config.github.repo}/${config.github.branch || 'main'}/pack/manifest.json`;

// Dossier du jeu : %APPDATA%\.<id>  (séparé du .minecraft officiel)
const gameDir = path.join(app.getPath('appData'), `.${config.id}`);
const settings = new Settings(path.join(app.getPath('userData'), 'settings.json'), {
  maxMemory: null,
  afterLaunch: 'hide', // 'hide' = réapparaît quand le jeu se ferme, 'quit' = ferme le launcher
});

let win;
let busy = false;
let gameRunning = false;
let session = null; // session Minecraft en mémoire (jamais écrite sur le disque)
let lastManifest = null;
let lastStatus = null;
const discordCfg = config.discord || {};
const presence = new Presence({ ...discordCfg, largeText: config.name }, (l) => log(l));

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function logFile() {
  return path.join(gameDir, 'logs', 'launcher.log');
}
function log(line) {
  try {
    fs.mkdirSync(path.dirname(logFile()), { recursive: true });
    fs.appendFileSync(logFile(), `[${new Date().toISOString()}] ${line}\n`);
  } catch {}
}

function createWindow() {
  win = new BrowserWindow({
    width: 980,
    height: 600,
    minWidth: 860,
    minHeight: 540,
    title: config.name,
    backgroundColor: '#0B0E13',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Diagnostic : erreurs de la page copiées dans le terminal et dans launcher.log
  win.webContents.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error') {
      const m = `[page] ${e.message} (${path.basename(e.sourceId || '')}:${e.lineNumber})`;
      console.log(m); log(m);
    }
  });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => { const m = `[page] échec de chargement ${code} ${desc} ${url}`; console.log(m); log(m); });
  let pageLoaded = false;
  win.webContents.on('did-finish-load', () => { pageLoaded = true; });
  win.webContents.on('render-process-gone', (_e, d) => {
    const m = `[page] processus arrêté : ${d.reason} (code ${d.exitCode}) — Electron ${process.versions.electron}`;
    console.log(m); log(m);
    // Plantage dès l'ouverture (souvent un antivirus qui bloque la protection « sandbox » de Chromium) :
    // on retient le réglage et on relance automatiquement sans cette protection.
    if (!settings.get('noSandbox') && d.reason !== 'clean-exit') {
      settings.set('noSandbox', true);
      log('Relance automatique sans sandbox');
      app.relaunch();
      app.exit(0);
    } else if (pageLoaded) {
      win.reload();
    }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

function publicAccount() {
  const a = settings.get('account');
  return a ? { name: a.name, id: a.id } : null;
}

function totalMemMb() {
  return Math.floor(os.totalmem() / 1024 / 1024);
}

// ---------- IPC ----------
ipcMain.handle('state', async () => ({
  name: config.name,
  accent: config.accentColor || '#4ade80',
  hud: config.hudColor || '#22D3EE',
  nameHighlight: config.nameHighlight || '',
  tagline: config.tagline || '',
  discordUrl: /^https:\/\//.test(discordCfg.inviteUrl || '') ? discordCfg.inviteUrl : null,
  version: app.getVersion(),
  account: publicAccount(),
  settings: { maxMemory: settings.get('maxMemory'), afterLaunch: settings.get('afterLaunch') },
  totalMem: totalMemMb(),
}));

ipcMain.handle('manifest', async () => {
  const { manifest, offline } = await fetchManifest(manifestUrl, path.join(gameDir, 'cache', 'manifest.json'));
  lastManifest = manifest;
  return {
    offline,
    packVersion: manifest.packVersion,
    minecraft: manifest.minecraft,
    neoforge: manifest.neoforge,
    news: manifest.news || [],
    banner: manifest.banner || null,
    server: manifest.server || null,
    memory: manifest.memory || {},
    modCount: (manifest.files || []).filter((f) => f.path.startsWith('mods/')).length,
  };
});

ipcMain.handle('serverStatus', async () => {
  const srv = lastManifest && lastManifest.server;
  if (!srv || !srv.address) return null;
  lastStatus = await pingServer(srv.address, srv.port || 25565);
  return lastStatus;
});

ipcMain.handle('login', async () => {
  const acc = await auth.login(config.name);
  settings.set('account', acc.stored);
  session = acc.session;
  return publicAccount();
});

ipcMain.handle('logout', async () => {
  settings.set('account', undefined);
  session = null;
  return null;
});

ipcMain.handle('openLink', async (_e, url) => {
  // Seuls les liens web sont ouverts, dans le navigateur par défaut
  if (typeof url === 'string' && /^https:\/\//i.test(url)) await shell.openExternal(url);
});

ipcMain.handle('setSetting', async (_e, key, value) => {
  if (!['maxMemory', 'afterLaunch'].includes(key)) return;
  settings.set(key, value);
});

ipcMain.handle('openFolder', async (_e, which) => {
  const target = which === 'logs' ? path.join(gameDir, 'logs') : which === 'mods' ? path.join(gameDir, 'mods') : gameDir;
  fs.mkdirSync(target, { recursive: true });
  shell.openPath(target);
});

ipcMain.handle('play', async (_e, opts = {}) => {
  if (busy) return;
  busy = true;
  try {
    await play(!!opts.repair);
  } catch (e) {
    log(`ERREUR : ${e && e.stack ? e.stack : e}`);
    if (e && e.needsLogin) {
      settings.set('account', undefined);
      send('account', null);
    }
    throw new Error(e && e.message ? e.message : String(e));
  } finally {
    busy = false;
  }
});

// ---------- Radiocommande PropWash ----------
// Réglage en attente : la radio n'a pas encore été vue par le jeu, on l'appliquera dès que possible.
function applyPendingRadio() {
  const pending = settings.get('radioPending');
  if (!pending) return null;
  try {
    const res = propwash.apply(gameDir, pending);
    if (res.applied) {
      settings.set('radioPending', undefined);
      settings.set('radioLast', { ...res, at: Date.now() });
      log(`Radiocommande appliquée (${res.usb}, GUID ${res.guid})`);
    }
    return res;
  } catch (e) {
    log(`Radiocommande : ${e.message}`);
    return null;
  }
}

const radio = new RadioReader((ch, data) => send(ch, data), (l) => log(l));
ipcMain.handle('radioStart', async () => {
  const res = radio.start();
  if (!res.ok) log(`Radiocommande : SDL indisponible (${res.error}), repli sur l'API Gamepad`);
  return res;
});
ipcMain.handle('radioStop', async () => radio.stop());
ipcMain.handle('radioSelect', async (_e, id) => radio.select(id));

ipcMain.handle('radioState', async () => ({
  pending: settings.get('radioPending') || null,
  last: settings.get('radioLast') || null,
  gameRunning,
}));

ipcMain.handle('radioSave', async (_e, setup) => {
  if (gameRunning) throw new Error('Ferme Minecraft avant d\'enregistrer : le jeu écraserait le réglage en quittant.');
  if (!setup || (!setup.guid && !Number.isInteger(setup.vendor) && !setup.name)) throw new Error('Radio non reconnue.');
  const res = propwash.apply(gameDir, setup);
  if (res.applied) {
    settings.set('radioPending', undefined);
    settings.set('radioLast', { ...res, at: Date.now() });
    log(`Radiocommande enregistrée (${res.usb}, GUID ${res.guid})`);
  } else {
    settings.set('radioPending', setup);
    log(`Radiocommande en attente (${res.usb || setup.name} jamais vue par le jeu)`);
  }
  return res;
});

ipcMain.handle('radioForget', async () => { settings.set('radioPending', undefined); });

// ---------- Lancement ----------
async function play(repair) {
  const progress = (p) => send('progress', p);
  fs.mkdirSync(gameDir, { recursive: true });
  log(`--- Lancement (réparation : ${repair}) ---`);
  radio.stop(); // le jeu lit la radio lui-même

  // 1. Compte
  const stored = settings.get('account');
  if (!stored) throw new Error('Connecte-toi avec ton compte Microsoft avant de jouer.');
  progress({ phase: 'step', label: 'Connexion au compte' });
  const acc = await auth.refresh(stored);
  settings.set('account', acc.stored);
  session = acc.session;

  // 2. Modpack
  progress({ phase: 'step', label: 'Recherche de mises à jour' });
  const { manifest, offline } = await fetchManifest(manifestUrl, path.join(gameDir, 'cache', 'manifest.json'));
  if (offline) log('Manifeste hors-ligne utilisé');

  // 3. Minecraft, Java, NeoForge
  const vanilla = await installVanilla(manifest.minecraft, gameDir, progress, { repair });
  const java = await ensureJava(vanilla, gameDir, progress, { repair });
  const versionId = await ensureNeoForge(manifest.neoforge, gameDir, java.java, progress, { repair, log: (s) => log(s.trim()) });

  // 4. Mods & configs
  const res = await syncModpack(manifest, gameDir, progress, { repair });
  log(`Mods : ${res.downloaded} téléchargé(s), ${res.removed} supprimé(s)`);

  // 5. Serveur ajouté en tête de la liste multijoueur
  if (manifest.server && manifest.server.address) {
    try {
      if (await ensureServerInList(gameDir, config.name, manifest.server.address, manifest.server.port)) log('Serveur ajouté à la liste multijoueur');
    } catch (e) {
      log(`servers.dat : ${e.message}`);
    }
  }

  // 6. Réglage radiocommande en attente (si le jeu a déjà vu la radio)
  applyPendingRadio();

  // 7. Lancement
  progress({ phase: 'step', label: 'Démarrage de Minecraft' });
  const resolved = await Version.parse(gameDir, versionId);
  const mem = settings.get('maxMemory') || (manifest.memory && manifest.memory.recommended) || 4096;
  const srv = manifest.server;
  const child = await launch({
    gamePath: gameDir,
    resourcePath: gameDir,
    javaPath: java.javaw,
    version: resolved,
    gameProfile: { name: session.name, id: session.id },
    accessToken: session.accessToken,
    launcherName: config.id,
    launcherBrand: config.name,
    maxMemory: mem,
    minMemory: Math.min(1024, mem),
    quickPlayMultiplayer: srv && srv.address && srv.autoConnect !== false ? `${srv.address}:${srv.port || 25565}` : undefined,
    extraExecOption: { windowsHide: false },
  });

  const gameLog = fs.createWriteStream(path.join(gameDir, 'logs', 'game-output.log'));
  child.stdout && child.stdout.pipe(gameLog);
  child.stderr && child.stderr.pipe(gameLog);
  const started = Date.now();
  gameRunning = true;
  progress({ phase: 'launched' });
  presence.playing(config.name, lastStatus && lastStatus.players);

  setTimeout(() => {
    if (child.exitCode === null && win && !win.isDestroyed()) win.hide();
  }, 4000);

  child.on('exit', (code) => {
    log(`Jeu fermé (code ${code})`);
    gameRunning = false;
    // Le jeu vient peut-être de découvrir la radio : on applique le réglage en attente.
    const radio = applyPendingRadio();
    if (radio && radio.applied) send('radioApplied', radio);
    presence.inLauncher();
    const crashed = code !== 0 && Date.now() - started < 5 * 60 * 1000;
    if (!crashed && settings.get('afterLaunch') === 'quit') return app.quit();
    if (win && !win.isDestroyed()) {
      win.show();
      progress({ phase: 'idle' });
      if (crashed) {
        send('error', `Minecraft s'est fermé de façon inattendue (code ${code}). Ouvre les logs pour voir l'erreur.`);
      }
    }
  });
}

// ---------- Mise à jour automatique du launcher ----------
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (i) => send('launcherUpdate', { state: 'downloading', version: i.version }));
    autoUpdater.on('update-downloaded', (i) => send('launcherUpdate', { state: 'ready', version: i.version }));
    autoUpdater.on('error', (e) => log(`Auto-update : ${e.message}`));
    ipcMain.handle('installUpdate', () => autoUpdater.quitAndInstall(true, true));
    autoUpdater.checkForUpdates().catch(() => {});
  } catch (e) {
    log(`Auto-update indisponible : ${e.message}`);
  }
}

// Évite l'écran noir sur certaines cartes graphiques / pilotes
app.disableHardwareAcceleration();
// Mode de secours, activé tout seul si la page a planté au démarrage (voir createWindow)
if (settings.get('noSandbox')) app.commandLine.appendSwitch('no-sandbox');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { win.show(); win.focus(); }
  });
  app.whenReady().then(() => {
    createWindow();
    setupAutoUpdate();
    presence.start().then(() => presence.inLauncher());
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { presence.stop(); });
}

process.on('uncaughtException', (e) => {
  log(`uncaughtException : ${e.stack || e}`);
  if (app.isReady()) dialog.showErrorBox(config.name, e.message);
});
