// Téléchargements parallèles avec vérification SHA-1, reprise sur erreur et progression.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

async function sha1File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha1');
    fs.createReadStream(file)
      .on('data', (d) => hash.update(d))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject);
  });
}

async function exists(file) {
  try { await fsp.access(file); return true; } catch { return false; }
}

/** Vrai si le fichier existe et correspond au SHA-1 (ou à la taille si pas de hash). */
async function isValid(file, sha1, size, quick = false) {
  try {
    const st = await fsp.stat(file);
    if (!st.isFile()) return false;
    if (size != null && st.size !== size) return false;
    if (quick && size != null) return true; // vérification rapide : la taille suffit
    if (sha1) return (await sha1File(file)) === sha1.toLowerCase();
    return true;
  } catch {
    return false;
  }
}

async function fetchJson(url, { retries = 3 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'modpack-launcher', 'Cache-Control': 'no-cache' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

async function downloadOne(task, onBytes) {
  const { url, dest, sha1, size } = task;
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'modpack-launcher' } });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} sur ${url}`);
      const out = fs.createWriteStream(tmp);
      const hash = crypto.createHash('sha1');
      let got = 0;
      for await (const chunk of res.body) {
        hash.update(chunk);
        got += chunk.length;
        onBytes(chunk.length);
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
      }
      await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
      const digest = hash.digest('hex');
      if (sha1 && digest !== sha1.toLowerCase()) {
        onBytes(-got);
        throw new Error(`Fichier corrompu (hash invalide) : ${path.basename(dest)}`);
      }
      await fsp.rm(dest, { force: true });
      await fsp.rename(tmp, dest);
      if (task.executable && process.platform !== 'win32') await fsp.chmod(dest, 0o755);
      return;
    } catch (e) {
      lastErr = e;
      await fsp.rm(tmp, { force: true }).catch(() => {});
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

/**
 * Télécharge uniquement ce qui manque ou est invalide.
 * tasks: [{ url, dest, sha1?, size?, executable? }]
 * quick: si vrai, un fichier de la bonne taille est considéré valide (pas de hash).
 * onProgress({ done, total, bytes, totalBytes })
 */
async function downloadAll(tasks, { concurrency = 12, onProgress = () => {}, label = '', quick = false } = {}) {
  // 1) Vérification de ce qui est déjà présent
  const todo = [];
  let checked = 0;
  const checkQueue = [...tasks];
  await Promise.all(
    Array.from({ length: Math.min(16, checkQueue.length) }, async () => {
      while (checkQueue.length) {
        const t = checkQueue.shift();
        if (!(await isValid(t.dest, t.sha1, t.size, quick))) todo.push(t);
        checked++;
        if (checked % 200 === 0) onProgress({ phase: 'check', label, done: checked, total: tasks.length });
      }
    })
  );
  if (!todo.length) return 0;

  // 2) Téléchargement
  const totalBytes = todo.reduce((s, t) => s + (t.size || 0), 0);
  let bytes = 0;
  let done = 0;
  let lastEmit = 0;
  const emit = (force) => {
    const now = Date.now();
    if (!force && now - lastEmit < 120) return;
    lastEmit = now;
    onProgress({ phase: 'download', label, done, total: todo.length, bytes, totalBytes });
  };
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (queue.length) {
        const t = queue.shift();
        await downloadOne(t, (n) => { bytes += n; emit(false); });
        done++;
        emit(false);
      }
    })
  );
  emit(true);
  return todo.length;
}

module.exports = { downloadAll, fetchJson, sha1File, isValid, exists };
