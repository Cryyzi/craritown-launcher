// Installe NeoForge en lançant son installateur officiel en mode silencieux.
const fsp = require('fs').promises;
const path = require('path');
const { spawn } = require('child_process');
const { downloadAll, exists } = require('./download');
const { libraryTasks } = require('./minecraft');

const MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';

function versionId(neoforgeVersion) {
  return `neoforge-${neoforgeVersion}`;
}

async function runInstaller(javaPath, installer, root, log) {
  return new Promise((resolve, reject) => {
    const child = spawn(javaPath, ['-jar', installer, '--install-client', root], { cwd: root, windowsHide: true });
    let tail = '';
    const onData = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      log(s);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`L'installateur NeoForge a échoué (code ${code}).\n${tail.slice(-800)}`));
    });
  });
}

/** Installe NeoForge si besoin. Retourne l'identifiant de version à lancer. */
async function ensureNeoForge(neoforgeVersion, root, javaPath, onProgress, { repair = false, log = () => {} } = {}) {
  const id = versionId(neoforgeVersion);
  const jsonPath = path.join(root, 'versions', id, `${id}.json`);
  const marker = path.join(root, 'versions', id, '.installed');

  if (repair || !(await exists(marker)) || !(await exists(jsonPath))) {
    onProgress({ phase: 'step', label: `NeoForge ${neoforgeVersion}` });
    const installer = path.join(root, 'cache', `neoforge-${neoforgeVersion}-installer.jar`);
    const url = `${MAVEN}/${neoforgeVersion}/neoforge-${neoforgeVersion}-installer.jar`;
    // Empreinte officielle publiée par NeoForge : l'installateur est refusé s'il ne correspond pas.
    const res = await fetch(`${url}.sha1`);
    if (!res.ok) throw new Error(`Version NeoForge introuvable : ${neoforgeVersion}`);
    const sha1 = (await res.text()).trim().split(/\s+/)[0];
    if (!/^[0-9a-f]{40}$/i.test(sha1)) throw new Error("Empreinte de l'installateur NeoForge invalide.");
    await fsp.rm(installer, { force: true });
    await downloadAll([{ url, dest: installer, sha1 }], { label: 'Installateur NeoForge', onProgress });
    // L'installateur exige un fichier launcher_profiles.json dans le dossier cible.
    const profiles = path.join(root, 'launcher_profiles.json');
    if (!(await exists(profiles))) await fsp.writeFile(profiles, JSON.stringify({ profiles: {} }, null, 2));
    onProgress({ phase: 'step', label: `Installation de NeoForge ${neoforgeVersion} (peut prendre 1 à 2 minutes)` });
    await runInstaller(javaPath, installer, root, log);
    if (!(await exists(jsonPath))) throw new Error(`NeoForge installé mais ${id}.json est introuvable.`);
    await fsp.writeFile(marker, new Date().toISOString());
  }

  // Réparation : re-télécharge les bibliothèques NeoForge manquantes
  const json = JSON.parse(await fsp.readFile(jsonPath, 'utf8'));
  await downloadAll(libraryTasks(json, root), { label: 'Bibliothèques NeoForge', onProgress, quick: !repair });
  return id;
}

module.exports = { ensureNeoForge, versionId };
