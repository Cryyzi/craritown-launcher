// Installe automatiquement la bonne version de Java (runtime officiel de Mojang).
// Tes amis n'ont donc pas besoin d'installer Java eux-mêmes.
const fsp = require('fs').promises;
const path = require('path');
const os = require('os');
const { downloadAll, fetchJson, exists } = require('./download');

const RUNTIME_INDEX =
  'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';

function platformKey() {
  const arch = os.arch();
  if (process.platform === 'win32') return arch === 'arm64' ? 'windows-arm64' : arch === 'ia32' ? 'windows-x86' : 'windows-x64';
  if (process.platform === 'darwin') return arch === 'arm64' ? 'mac-os-arm64' : 'mac-os';
  return arch === 'ia32' ? 'linux-i386' : 'linux';
}

function javaBinaries(home) {
  const base = process.platform === 'darwin' ? path.join(home, 'jre.bundle', 'Contents', 'Home') : home;
  const bin = path.join(base, 'bin');
  if (process.platform === 'win32') return { java: path.join(bin, 'java.exe'), javaw: path.join(bin, 'javaw.exe') };
  return { java: path.join(bin, 'java'), javaw: path.join(bin, 'java') };
}

/**
 * Installe le runtime Java demandé par le JSON de version (champ javaVersion.component).
 * Retourne { java, javaw } : chemins des exécutables.
 */
async function ensureJava(versionJson, root, onProgress, { repair = false } = {}) {
  const component = (versionJson.javaVersion && versionJson.javaVersion.component) || 'java-runtime-delta';
  const home = path.join(root, 'runtime', component);
  const bins = javaBinaries(home);
  const marker = path.join(home, '.installed');

  if (!repair && (await exists(marker)) && (await exists(bins.java))) return bins;

  onProgress({ phase: 'step', label: `Java (${component})` });
  const index = await fetchJson(RUNTIME_INDEX);
  const list = (index[platformKey()] || {})[component];
  if (!list || !list.length) throw new Error(`Java "${component}" n'est pas disponible pour ${platformKey()}.`);
  const manifest = await fetchJson(list[0].manifest.url);

  const tasks = [];
  const links = [];
  for (const [rel, entry] of Object.entries(manifest.files)) {
    const dest = path.join(home, rel);
    if (entry.type === 'directory') await fsp.mkdir(dest, { recursive: true });
    else if (entry.type === 'file') {
      const raw = entry.downloads.raw;
      tasks.push({ url: raw.url, dest, sha1: raw.sha1, size: raw.size, executable: entry.executable });
    } else if (entry.type === 'link') links.push({ dest, target: entry.target });
  }
  await downloadAll(tasks, { label: 'Java', onProgress, quick: !repair });
  for (const l of links) {
    await fsp.mkdir(path.dirname(l.dest), { recursive: true });
    await fsp.rm(l.dest, { force: true });
    await fsp.symlink(l.target, l.dest).catch(() => {});
  }
  await fsp.writeFile(marker, list[0].version ? list[0].version.name : 'ok');
  return bins;
}

module.exports = { ensureJava };
