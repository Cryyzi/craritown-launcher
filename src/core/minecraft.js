// Installation de Minecraft vanilla : JSON de version, client, bibliothèques, assets.
const fsp = require('fs').promises;
const path = require('path');
const os = require('os');
const { downloadAll, fetchJson, isValid } = require('./download');

const VERSION_MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const RESOURCES = 'https://resources.download.minecraft.net';

function osName() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

/** Évalue les règles "rules" d'une bibliothèque Mojang. */
function rulesAllow(rules) {
  if (!rules || !rules.length) return true;
  let allowed = false;
  for (const rule of rules) {
    let match = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== osName()) match = false;
      if (rule.os.arch && rule.os.arch === 'x86' && os.arch() !== 'ia32') match = false;
    }
    if (rule.features) match = false; // les "features" concernent les arguments, pas les fichiers
    if (match) allowed = rule.action === 'allow';
  }
  return allowed;
}

/** Transforme "group:artifact:version[:classifier]" en chemin Maven. */
function mavenPath(name) {
  const [coords, ext = 'jar'] = name.split('@');
  const [group, artifact, version, classifier] = coords.split(':');
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`;
  return path.posix.join(...group.split('.'), artifact, version, file);
}

/** Liste des téléchargements de bibliothèques pour un JSON de version (vanilla ou NeoForge). */
function libraryTasks(versionJson, root) {
  const tasks = [];
  const libDir = path.join(root, 'libraries');
  for (const lib of versionJson.libraries || []) {
    if (!rulesAllow(lib.rules)) continue;
    const art = lib.downloads && lib.downloads.artifact;
    if (art && art.url) {
      tasks.push({ url: art.url, dest: path.join(libDir, art.path || mavenPath(lib.name)), sha1: art.sha1, size: art.size });
    } else if (!lib.downloads && lib.url && lib.name) {
      // Ancien format : { name, url } (dépôt Maven)
      const p = mavenPath(lib.name);
      tasks.push({ url: lib.url.replace(/\/?$/, '/') + p, dest: path.join(libDir, p) });
    }
    // Natives "classifiers" (anciennes versions uniquement)
    if (lib.natives && lib.downloads && lib.downloads.classifiers) {
      const key = (lib.natives[osName()] || '').replace('${arch}', os.arch() === 'x64' ? '64' : '32');
      const nat = lib.downloads.classifiers[key];
      if (nat) tasks.push({ url: nat.url, dest: path.join(libDir, nat.path), sha1: nat.sha1, size: nat.size });
    }
  }
  return tasks;
}

async function readJson(file) {
  return JSON.parse(await fsp.readFile(file, 'utf8'));
}

/** Installe (ou répare) une version vanilla. Retourne son JSON. */
async function installVanilla(versionId, root, onProgress, { repair = false } = {}) {
  const quick = !repair;
  const versionDir = path.join(root, 'versions', versionId);
  const jsonPath = path.join(versionDir, `${versionId}.json`);

  onProgress({ phase: 'step', label: `Minecraft ${versionId}` });
  let versionJson;
  try {
    const manifest = await fetchJson(VERSION_MANIFEST);
    const entry = manifest.versions.find((v) => v.id === versionId);
    if (!entry) throw new Error(`La version Minecraft "${versionId}" n'existe pas.`);
    if (!(await isValid(jsonPath, entry.sha1))) {
      await downloadAll([{ url: entry.url, dest: jsonPath, sha1: entry.sha1 }], { label: 'Version' });
    }
  } catch (e) {
    // Hors-ligne : on continue si la version est déjà installée
    if (!(await isValid(jsonPath))) throw e;
  }
  versionJson = await readJson(jsonPath);

  // Client + bibliothèques + configuration des logs
  const tasks = [];
  const client = versionJson.downloads.client;
  tasks.push({ url: client.url, dest: path.join(versionDir, `${versionId}.jar`), sha1: client.sha1, size: client.size });
  tasks.push(...libraryTasks(versionJson, root));
  const logging = versionJson.logging && versionJson.logging.client && versionJson.logging.client.file;
  if (logging) {
    tasks.push({ url: logging.url, dest: path.join(root, 'assets', 'log_configs', logging.id), sha1: logging.sha1, size: logging.size });
  }
  await downloadAll(tasks, { label: 'Bibliothèques', onProgress, quick });

  // Assets (sons, textures, langues)
  const ai = versionJson.assetIndex;
  const indexPath = path.join(root, 'assets', 'indexes', `${ai.id}.json`);
  await downloadAll([{ url: ai.url, dest: indexPath, sha1: ai.sha1, size: ai.size }], { label: 'Index des assets' });
  const index = await readJson(indexPath);
  const seen = new Set();
  const assetTasks = [];
  for (const { hash, size } of Object.values(index.objects)) {
    if (seen.has(hash)) continue;
    seen.add(hash);
    const sub = `${hash.slice(0, 2)}/${hash}`;
    assetTasks.push({ url: `${RESOURCES}/${sub}`, dest: path.join(root, 'assets', 'objects', sub), sha1: hash, size });
  }
  await downloadAll(assetTasks, { label: 'Assets', onProgress, concurrency: 24, quick });
  return versionJson;
}

module.exports = { installVanilla, libraryTasks, rulesAllow, mavenPath };
