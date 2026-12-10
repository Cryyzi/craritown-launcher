const fs = require('fs');
const L = require('../../assets/brand/gen-art.js');
const { C } = L;
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const W = 2560, H = 1440;

function defsExtra() {
  return `<defs>
   <linearGradient id="leftShade" x1="0" y1="0" x2="1" y2="0">
     <stop offset="0" stop-color="#0B0E13" stop-opacity=".92"/><stop offset=".22" stop-color="#0B0E13" stop-opacity=".7"/>
     <stop offset=".45" stop-color="#0B0E13" stop-opacity="0"/></linearGradient>
   <radialGradient id="vig" cx=".55" cy=".5" r=".8"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
   <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.orange}" stop-opacity="0"/><stop offset="1" stop-color="${C.orange}" stop-opacity=".18"/></linearGradient>
  </defs>`;
}

// Calque ciel (fond)
function skyLayer() {
  L.setSeed(7);
  let s = L.sky(W, H, 0.74);
  for (let i = 0; i < 120; i++) s += `<rect x="${(L.rnd() * W).toFixed(0)}" y="${(L.rnd() * H * 0.45).toFixed(0)}" width="3" height="3" fill="#fff" opacity="${(0.15 + L.rnd() * 0.55).toFixed(2)}"/>`;
  s += `<circle cx="1780" cy="${H * 0.74}" r="620" fill="url(#sun)"/>`;
  s += L.blocks(W, 900, 70, 40, '#161D2B');
  s += `<rect x="0" y="780" width="${W}" height="320" fill="url(#haze)"/>`;
  return s;
}
// Calque ville (milieu)
function cityLayer() {
  L.setSeed(23);
  let s = '';
  s += L.blocks(W, 1010, 40, 32, '#121826');
  s += L.gate(1240, 905, 120, 92, C.cyan);
  s += L.gate(1420, 880, 70, 54, C.orange);
  s += L.factory(980, 1230, 2.3, 1650);
  s += L.blocks(W, 1262, 12, 28, C.night);
  s += `<rect x="0" y="1262" width="${W}" height="${H - 1262}" fill="${C.night}"/>`;
  return s;
}
function dronesLayer() {
  L.setSeed(3);
  return L.drone(1660, 560, 150, -9) + L.drone(2160, 330, 62, -6, true, 'cyan');
}
const sk = skyLayer(), ci = cityLayer(), dr = dronesLayer();
// sky() contient les <defs> nécessaires (dégradés, flou, glow) : on les réutilise pour chaque calque
const defs = L.sky(W, H, 0.74).match(/<defs>[\s\S]*?<\/defs>/)[0];
const overlay = `<rect width="${W}" height="${H}" fill="url(#leftShade)"/><rect width="${W}" height="${H}" fill="url(#vig)"/>`;
fs.writeFileSync(`${out}/background.svg`, L.svg(W, H, defsExtra() + sk + ci + dr + overlay));
fs.writeFileSync(`${out}/bg-sky.svg`, L.svg(W, H, defsExtra() + sk));
fs.writeFileSync(`${out}/bg-city.svg`, L.svg(W, H, defs + defsExtra() + ci));
fs.writeFileSync(`${out}/bg-shade.svg`, L.svg(W, H, defsExtra() + overlay));
fs.writeFileSync(`${out}/drone-orange.svg`, L.svg(1600, 400, defs + L.drone(1350, 200, 150, -9)));
fs.writeFileSync(`${out}/drone-cyan.svg`, L.svg(700, 180, defs + L.drone(620, 90, 62, -6, true, 'cyan')));
console.log('ok');
fs.writeFileSync(`${out}/bg-base.svg`, L.svg(W, H, defsExtra() + sk + ci));
fs.writeFileSync(`${out}/bg-drones.svg`, L.svg(W, H, defs + dr));
