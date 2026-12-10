// Interroge directement le serveur Minecraft (protocole « Server List Ping »),
// comme le fait la liste multijoueur du jeu : en ligne, joueurs, latence.
const net = require('net');
const dns = require('dns').promises;

function varint(n) {
  const out = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n) b |= 0x80;
    out.push(b);
  } while (n);
  return Buffer.from(out);
}

function readVarint(buf, offset) {
  let value = 0, size = 0, b;
  do {
    if (offset + size >= buf.length) return null; // incomplet
    b = buf[offset + size];
    value |= (b & 0x7f) << (7 * size);
    size++;
    if (size > 5) throw new Error('VarInt trop long');
  } while (b & 0x80);
  return { value, size };
}

function packet(id, ...parts) {
  const body = Buffer.concat([varint(id), ...parts]);
  return Buffer.concat([varint(body.length), body]);
}

/** Résout l'enregistrement SRV (_minecraft._tcp.host) s'il existe. */
async function resolve(host, port) {
  if (port && port !== 25565) return { host, port };
  try {
    const [srv] = await dns.resolveSrv(`_minecraft._tcp.${host}`);
    if (srv) return { host: srv.name, port: srv.port };
  } catch {}
  return { host, port: port || 25565 };
}

/** Texte brut d'une description Minecraft (chaîne ou composant JSON). */
function flatten(desc) {
  if (!desc) return '';
  if (typeof desc === 'string') return desc.replace(/§./g, '');
  return flatten(desc.text || '') + (desc.extra || []).map(flatten).join('');
}

async function pingServer(address, port = 25565, timeoutMs = 5000) {
  const target = await resolve(address, port);
  return new Promise((resolvePing) => {
    const socket = net.createConnection(target.port, target.host);
    let data = Buffer.alloc(0);
    let start = 0;
    let status = null;
    const done = (res) => { socket.destroy(); resolvePing(res); };
    socket.setTimeout(timeoutMs, () => done({ online: false }));
    socket.on('error', () => done({ online: false }));
    socket.on('connect', () => {
      const host = Buffer.from(address, 'utf8');
      const portBuf = Buffer.alloc(2); portBuf.writeUInt16BE(target.port);
      // Handshake (n'importe quel numéro de protocole suffit pour un statut), puis demande de statut
      socket.write(packet(0x00, varint(767), varint(host.length), host, portBuf, varint(1)));
      socket.write(packet(0x00));
    });
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      try {
        const len = readVarint(data, 0);
        if (!len || data.length < len.size + len.value) return;
        let off = len.size;
        const id = readVarint(data, off); off += id.size;
        if (id.value === 0x00 && !status) {
          const strLen = readVarint(data, off); off += strLen.size;
          status = JSON.parse(data.slice(off, off + strLen.value).toString('utf8'));
          data = data.slice(len.size + len.value);
          // Ping pour mesurer la latence
          const payload = Buffer.alloc(8); payload.writeBigInt64BE(BigInt(Date.now()));
          start = Date.now();
          socket.write(packet(0x01, payload));
        } else if (id.value === 0x01 && status) {
          done(summary(status, Date.now() - start));
        }
      } catch {
        done(status ? summary(status, null) : { online: false });
      }
    });
    socket.on('close', () => { if (status) resolvePing(summary(status, null)); });
  });
}

function summary(s, latency) {
  return {
    online: true,
    latency,
    version: s.version && s.version.name,
    motd: flatten(s.description),
    players: {
      online: (s.players && s.players.online) || 0,
      max: (s.players && s.players.max) || 0,
      sample: ((s.players && s.players.sample) || [])
        .filter((p) => p && p.name && /^[A-Za-z0-9_]{1,16}$/.test(p.name))
        .slice(0, 12)
        .map((p) => ({ name: p.name, id: String(p.id || '').replace(/-/g, '') })),
    },
  };
}

module.exports = { pingServer };
