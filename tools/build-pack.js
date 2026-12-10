#!/usr/bin/env node
// Génère pack/manifest.json à partir du contenu de pack/files/.
//
// Utilisation :  npm run pack
//
// - Chaque fichier de pack/files/ (mods/, config/, resourcepacks/…) est ajouté au manifeste.
// - Les mods disponibles sur Modrinth sont téléchargés depuis Modrinth (pas besoin de les
//   envoyer sur GitHub : ils sont ajoutés automatiquement à pack/.gitignore).
// - Les autres fichiers sont servis depuis ton dépôt GitHub.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'pack');
const FILES = path.join(PACK, 'files');
const config = require(path.join(ROOT, 'launcher.config.json'));
const pack = JSON.parse(fs.readFileSync(path.join(PACK, 'pack.json'), 'utf8'));

const packBase = `https://raw.githubusercontent.com/${config.github.owner}/${config.github.repo}/${config.github.branch || 'main'}/pack/`;
const rawBase = `${packBase}files/`;

/** Image d'actu : lien https gardé tel quel, sinon chemin relatif à pack/ (ex. "news/maj.png"). */
function imageUrl(p) {
  if (!p) return undefined;
  if (/^https:\/\//i.test(p)) return p;
  if (!fs.existsSync(path.join(PACK, p))) console.warn(`⚠️  Image introuvable : pack/${p}`);
  return packBase + p.split('/').map(encodeURIComponent).join('/');
}

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p, base);
    if (e.name === '.DS_Store' || e.name === 'Thumbs.db' || e.name === '.gitkeep') return [];
    return [path.relative(base, p).split(path.sep).join('/')];
  });
}

async function modrinthLookup(hashes) {
  if (!hashes.length || pack.useModrinth === false) return {};
  try {
    const res = await fetch('https://api.modrinth.com/v2/version_files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'modpack-launcher/build-pack' },
      body: JSON.stringify({ hashes, algorithm: 'sha1' }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const out = {};
    for (const [hash, version] of Object.entries(data)) {
      const file = version.files.find((f) => f.hashes.sha1 === hash);
      if (file) out[hash] = file.url;
    }
    return out;
  } catch (e) {
    console.warn(`⚠️  Modrinth injoignable (${e.message}) : tous les fichiers seront servis depuis GitHub.`);
    return {};
  }
}

(async () => {
  for (const key of ['minecraft', 'neoforge']) {
    if (!pack[key]) throw new Error(`pack/pack.json : le champ "${key}" est obligatoire.`);
  }
  const rels = walk(FILES);
  const once = new Set(pack.keepPlayerChanges || []);
  const entries = rels.map((rel) => {
    const buf = fs.readFileSync(path.join(FILES, rel));
    return { path: rel, sha1: crypto.createHash('sha1').update(buf).digest('hex'), size: buf.length };
  });

  const jars = entries.filter((e) => e.path.startsWith('mods/') && e.path.endsWith('.jar'));
  const fromModrinth = await modrinthLookup(jars.map((j) => j.sha1));

  const ignored = [];
  const files = entries.map((e) => {
    const url = fromModrinth[e.sha1] || rawBase + e.path.split('/').map(encodeURIComponent).join('/');
    if (fromModrinth[e.sha1]) ignored.push(`files/${e.path}`);
    const out = { path: e.path, url, sha1: e.sha1, size: e.size };
    if (once.has(e.path)) out.once = true;
    return out;
  });

  const manifest = {
    packVersion: pack.packVersion,
    minecraft: pack.minecraft,
    neoforge: pack.neoforge,
    server: pack.server,
    memory: pack.memory,
    banner: imageUrl(pack.banner),
    news: (pack.news || []).map((n) => ({ ...n, image: imageUrl(n.image) })),
    generatedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(PACK, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(
    path.join(PACK, '.gitignore'),
    '# Généré par "npm run pack" : ces mods sont téléchargés depuis Modrinth\n' + ignored.map((p) => '/' + p).join('\n') + '\n'
  );

  const mb = (n) => (n / 1048576).toFixed(1) + ' Mo';
  const gh = files.filter((f) => !fromModrinth[f.sha1]);
  console.log(`✅ Manifeste généré : ${files.length} fichiers (${jars.length} mods)`);
  console.log(`   • ${ignored.length} mod(s) téléchargé(s) depuis Modrinth`);
  console.log(`   • ${gh.length} fichier(s) servi(s) depuis GitHub (${mb(gh.reduce((s, f) => s + f.size, 0))})`);
  const big = gh.filter((f) => f.size > 95 * 1048576);
  if (big.length) console.warn(`⚠️  Fichiers > 95 Mo refusés par GitHub : ${big.map((f) => f.path).join(', ')}`);
  console.log('\nÉtape suivante : git add -A && git commit -m "Modpack v' + pack.packVersion + '" && git push');
})().catch((e) => {
  console.error('❌ ' + e.message);
  process.exit(1);
});
