// Ajoute le serveur en haut de la liste multijoueur (servers.dat) du joueur,
// sans toucher aux serveurs qu'il a ajoutés lui-même.
const fsp = require('fs').promises;
const path = require('path');
const nbt = require('prismarine-nbt');

function normalize(addr) {
  return String(addr || '').trim().toLowerCase().replace(/:25565$/, '');
}

async function ensureServerInList(gameDir, name, address, port) {
  const file = path.join(gameDir, 'servers.dat');
  const ip = port && port !== 25565 ? `${address}:${port}` : address;

  let servers = [];
  try {
    const { parsed } = await nbt.parse(await fsp.readFile(file));
    const list = parsed.value.servers;
    if (list && list.value && Array.isArray(list.value.value)) servers = list.value.value;
  } catch {
    // Fichier absent ou illisible : on repart d'une liste vide
  }

  if (servers.some((s) => s.ip && normalize(s.ip.value) === normalize(ip))) return false;

  servers.unshift({
    name: { type: 'string', value: name },
    ip: { type: 'string', value: ip },
  });
  const root = nbt.comp({ servers: { type: 'list', value: { type: 'compound', value: servers } } }, '');
  // Sauvegarde de l'ancien fichier, au cas où
  await fsp.copyFile(file, `${file}_old`).catch(() => {});
  await fsp.writeFile(file, nbt.writeUncompressed(root));
  return true;
}

module.exports = { ensureServerInList };
