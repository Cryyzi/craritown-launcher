// Synchronise les mods / configs avec le manifeste publié sur GitHub.
const fsp = require('fs').promises;
const path = require('path');
const { downloadAll, fetchJson, exists } = require('./download');

/** Récupère le manifeste en ligne ; en cas d'échec, utilise la dernière copie connue. */
async function fetchManifest(url, cacheFile) {
  try {
    const sep = url.includes('?') ? '&' : '?';
    const manifest = await fetchJson(`${url}${sep}t=${Date.now()}`);
    await fsp.mkdir(path.dirname(cacheFile), { recursive: true });
    await fsp.writeFile(cacheFile, JSON.stringify(manifest, null, 2));
    return { manifest, offline: false };
  } catch (e) {
    if (await exists(cacheFile)) return { manifest: JSON.parse(await fsp.readFile(cacheFile, 'utf8')), offline: true };
    throw new Error(`Impossible de récupérer le modpack (${e.message}). Vérifie ta connexion Internet.`);
  }
}

/** Empêche un manifeste d'écrire en dehors du dossier du jeu. */
function safeJoin(root, rel) {
  const dest = path.resolve(root, rel);
  if (!dest.startsWith(path.resolve(root) + path.sep)) throw new Error(`Chemin interdit dans le manifeste : ${rel}`);
  return dest;
}

/**
 * Télécharge les fichiers du modpack et supprime ceux que TU as retirés.
 * Le launcher retient la liste des fichiers qu'il a installés (cache/installed.json) :
 * il ne supprime que ceux-là, jamais les mods ajoutés à la main par le joueur.
 * - files[].once = true : téléchargé seulement s'il n'existe pas (ex. options.txt),
 *   et jamais supprimé ensuite (c'est devenu un fichier du joueur).
 */
async function syncModpack(manifest, gameDir, onProgress, { repair = false } = {}) {
  onProgress({ phase: 'step', label: 'Mods du serveur' });
  const statePath = path.join(gameDir, 'cache', 'installed.json');
  let previous = [];
  try { previous = JSON.parse(await fsp.readFile(statePath, 'utf8')).files || []; } catch {}

  const tasks = [];
  const current = [];
  for (const f of manifest.files || []) {
    const dest = safeJoin(gameDir, f.path);
    if (!f.once) current.push(f.path);
    if (f.once && !repair && (await exists(dest))) continue;
    tasks.push({ url: f.url, dest, sha1: f.sha1, size: f.size });
  }
  const downloaded = await downloadAll(tasks, { label: 'Mods', onProgress, concurrency: 8 });

  // Supprime uniquement les fichiers du modpack qui ont disparu de la liste
  const keep = new Set(current.map((p) => p.toLowerCase()));
  let removed = 0;
  for (const rel of previous) {
    if (keep.has(rel.toLowerCase())) continue;
    try {
      await fsp.rm(safeJoin(gameDir, rel), { force: true });
      removed++;
    } catch {}
  }

  await fsp.mkdir(path.dirname(statePath), { recursive: true });
  await fsp.writeFile(statePath, JSON.stringify({ packVersion: manifest.packVersion, files: current }, null, 2));
  return { downloaded, removed };
}

module.exports = { fetchManifest, syncModpack };
