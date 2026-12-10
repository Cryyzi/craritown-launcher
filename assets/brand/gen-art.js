#!/usr/bin/env node
// Génère les visuels CrariTown (bannière + images d'actus) en SVG.
// Usage : node assets/brand/gen-art.js   puis rsvg-convert pour obtenir les PNG.
const fs = require('fs');
const path = require('path');

const C = {
  night: '#0B0E13', navy: '#141A28', steel: '#1E2738', steel2: '#2A3447',
  orange: '#FF6B1A', orangeHi: '#FFB27A', cyan: '#22D3EE',
};

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function gear(cx, cy, r, teeth, fill, opacity = 1) {
  const pts = [];
  const tw = Math.PI / teeth;
  for (let i = 0; i < teeth * 2; i++) {
    const rr = i % 2 ? r * 0.82 : r;
    const a0 = i * tw - tw / 2, a1 = i * tw + tw / 2;
    pts.push([cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr], [cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr]);
  }
  const d = 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z';
  return `<path d="${d}" fill="${fill}" opacity="${opacity}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.35}" fill="${C.night}" opacity="${opacity}"/>`;
}

function sky(w, h, horizon) {
  let s = `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.night}"/><stop offset="${(horizon * 0.55).toFixed(2)}" stop-color="#1B2236"/>
      <stop offset="${(horizon * 0.88).toFixed(2)}" stop-color="#5A2A1C"/><stop offset="${horizon}" stop-color="${C.orange}"/>
      <stop offset="1" stop-color="${C.night}"/></linearGradient>
    <linearGradient id="trail" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${C.orange}" stop-opacity="0"/><stop offset="1" stop-color="${C.orangeHi}" stop-opacity=".95"/></linearGradient>
    <linearGradient id="trailC" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${C.cyan}" stop-opacity="0"/><stop offset="1" stop-color="#A5F3FC" stop-opacity=".9"/></linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.orangeHi}" stop-opacity=".9"/><stop offset="1" stop-color="${C.orange}" stop-opacity="0"/></radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>`;
  for (let i = 0; i < 70; i++) {
    s += `<rect x="${(rnd() * w).toFixed(0)}" y="${(rnd() * h * horizon * 0.5).toFixed(0)}" width="2" height="2" fill="#fff" opacity="${(0.2 + rnd() * 0.6).toFixed(2)}"/>`;
  }
  return s;
}

/** Relief en blocs (voxels) */
function blocks(w, baseY, amp, step, color) {
  let d = `M0 ${baseY + amp}`;
  let y = baseY;
  for (let x = 0; x <= w; x += step) {
    y = Math.max(baseY - amp, Math.min(baseY + amp, y + (rnd() - 0.5) * amp * 0.9));
    const yy = Math.round(y / step) * step;
    d += ` L${x} ${yy} L${x + step} ${yy}`;
  }
  return `<path d="${d} L${w} 2000 L0 2000 Z" fill="${color}"/>`;
}

/** Usine : bâtiments, fenêtres éclairées, cheminées, engrenages */
function factory(x0, ground, scale, w) {
  let s = '';
  const u = 14 * scale;
  let x = x0;
  while (x < x0 + w) {
    const bw = Math.round((4 + rnd() * 6)) * u;
    const bh = Math.round((5 + rnd() * 9)) * u;
    const y = ground - bh;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${C.steel}"/>`;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${u * 0.5}" fill="${C.steel2}"/>`;
    for (let wy = y + u; wy < ground - u; wy += u * 1.6) {
      for (let wx = x + u * 0.6; wx < x + bw - u; wx += u * 1.4) {
        const r = rnd();
        if (r < 0.45) s += `<rect x="${wx}" y="${wy}" width="${u * 0.7}" height="${u * 0.7}" fill="${r < 0.12 ? C.cyan : C.orange}" opacity="${(0.55 + rnd() * 0.45).toFixed(2)}"/>`;
      }
    }
    if (rnd() < 0.6) {
      const cx = x + bw * (0.2 + rnd() * 0.6);
      const ch = u * (4 + rnd() * 5);
      s += `<rect x="${cx}" y="${y - ch}" width="${u * 1.1}" height="${ch}" fill="${C.steel2}"/>`;
      s += `<rect x="${cx - u * 0.15}" y="${y - ch}" width="${u * 1.4}" height="${u * 0.5}" fill="${C.orange}" opacity=".8"/>`;
      for (let k = 0; k < 6; k++) {
        s += `<circle cx="${cx + u * 0.5 + k * u * (0.6 + rnd())}" cy="${y - ch - k * u * 1.3}" r="${u * (0.8 + k * 0.45)}" fill="#8A93A6" opacity="${(0.16 - k * 0.02).toFixed(2)}" filter="url(#blur)"/>`;
      }
    }
    if (rnd() < 0.45) s += gear(x + bw * 0.5, y + bh * 0.42, Math.min(bw, bh) * 0.28, 10, C.orange, 0.85);
    x += bw + u * (rnd() < 0.5 ? 0 : 1);
  }
  // tuyaux
  s += `<rect x="${x0}" y="${ground - u * 2.2}" width="${w}" height="${u * 0.45}" fill="${C.steel2}"/>`;
  return s;
}

/** Drone vu de 3/4 avec traînée de vitesse */
function drone(cx, cy, size, angle = -8, trail = true, color = 'orange') {
  const tr = color === 'cyan' ? 'url(#trailC)' : 'url(#trail)';
  const led = color === 'cyan' ? C.cyan : C.orange;
  let s = `<g transform="translate(${cx} ${cy}) rotate(${angle})">`;
  if (trail) {
    s += `<path d="M${-size * 9} ${-size * 0.06} L${-size * 0.6} ${-size * 0.32} L${-size * 0.6} ${size * 0.32} L${-size * 9} ${size * 0.06} Z" fill="${tr}" filter="url(#blur)"/>`;
    s += `<path d="M${-size * 6} 0 L${-size * 0.6} ${-size * 0.1} L${-size * 0.6} ${size * 0.1} Z" fill="${tr}"/>`;
  }
  s += `<g filter="url(#glow)">`;
  // bras
  s += `<path d="M${-size * 0.75} ${-size * 0.32} L${size * 0.75} ${size * 0.32} M${size * 0.75} ${-size * 0.32} L${-size * 0.75} ${size * 0.32}" stroke="#2F3A50" stroke-width="${size * 0.11}" stroke-linecap="round"/>`;
  // hélices (disques flous)
  for (const [px, py] of [[-0.75, -0.32], [0.75, -0.32], [-0.75, 0.32], [0.75, 0.32]]) {
    s += `<ellipse cx="${px * size}" cy="${py * size - size * 0.08}" rx="${size * 0.42}" ry="${size * 0.1}" fill="#C9D3E3" opacity=".22"/>`;
    s += `<ellipse cx="${px * size}" cy="${py * size - size * 0.08}" rx="${size * 0.42}" ry="${size * 0.1}" fill="none" stroke="${led}" stroke-opacity=".55" stroke-width="${size * 0.02}"/>`;
    s += `<circle cx="${px * size}" cy="${py * size - size * 0.02}" r="${size * 0.06}" fill="${led}"/>`;
  }
  // corps + caméra
  s += `<rect x="${-size * 0.34}" y="${-size * 0.2}" width="${size * 0.68}" height="${size * 0.34}" rx="${size * 0.06}" fill="#121826" stroke="${led}" stroke-width="${size * 0.025}"/>`;
  s += `<rect x="${size * 0.2}" y="${-size * 0.12}" width="${size * 0.2}" height="${size * 0.18}" rx="${size * 0.04}" fill="#0B0E13"/>`;
  s += `<circle cx="${size * 0.33}" cy="${-size * 0.03}" r="${size * 0.06}" fill="${C.cyan}"/>`;
  s += `</g></g>`;
  return s;
}

/** Porte de course FPV avec LEDs */
function gate(cx, cy, wdt, hgt, color) {
  let s = `<g filter="url(#glow)">`;
  s += `<rect x="${cx - wdt / 2}" y="${cy - hgt / 2}" width="${wdt}" height="${hgt}" fill="none" stroke="${color}" stroke-width="${Math.max(3, wdt * 0.045)}" rx="${wdt * 0.04}"/>`;
  s += `</g><rect x="${cx - wdt / 2 - wdt * 0.04}" y="${cy + hgt / 2}" width="${wdt * 0.08}" height="${hgt * 0.6}" fill="${C.steel2}"/>`;
  s += `<rect x="${cx + wdt / 2 - wdt * 0.04}" y="${cy + hgt / 2}" width="${wdt * 0.08}" height="${hgt * 0.6}" fill="${C.steel2}"/>`;
  return s;
}

/** Habillage HUD / OSD de lunettes FPV (coins + horizon) */
function hud(w, h, pad = 28) {
  const L = 34;
  const c = `stroke="${C.cyan}" stroke-width="3" fill="none" opacity=".7"`;
  return `<g>
    <path d="M${pad} ${pad + L} V${pad} H${pad + L}" ${c}/><path d="M${w - pad - L} ${pad} H${w - pad} V${pad + L}" ${c}/>
    <path d="M${pad} ${h - pad - L} V${h - pad} H${pad + L}" ${c}/><path d="M${w - pad - L} ${h - pad} H${w - pad} V${h - pad - L}" ${c}/>
    <path d="M${w / 2 - 60} ${h / 2} H${w / 2 - 18} M${w / 2 + 18} ${h / 2} H${w / 2 + 60}" stroke="${C.cyan}" stroke-width="2.5" opacity=".45"/>
    <circle cx="${w / 2}" cy="${h / 2}" r="4" fill="${C.cyan}" opacity=".6"/></g>`;
}

function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

const scenes = {
  banner() {
    seed = 11;
    const w = 1600, h = 500;
    let s = sky(w, h, 0.78);
    s += `<circle cx="1180" cy="${h * 0.78}" r="260" fill="url(#sun)"/>`;
    s += blocks(w, 330, 40, 20, '#141A27');
    s += factory(620, 440, 1.1, 1000);
    s += blocks(w, 452, 8, 16, C.night);
    s += drone(1020, 190, 70, -10);
    s += drone(1330, 120, 30, -6, true, 'cyan');
    return svg(w, h, s);
  },
  saison1() {
    seed = 21;
    const w = 800, h = 450;
    let s = sky(w, h, 0.8);
    s += `<circle cx="560" cy="${h * 0.8}" r="200" fill="url(#sun)"/>`;
    s += blocks(w, 300, 30, 16, '#141A27');
    s += factory(-20, 400, 0.8, 840);
    s += blocks(w, 410, 6, 14, C.night);
    s += drone(430, 190, 110, -12);
    s += hud(w, h);
    return svg(w, h, s);
  },
  course() {
    seed = 31;
    const w = 800, h = 450;
    let s = sky(w, h, 0.72);
    s += blocks(w, 300, 26, 16, '#141A27');
    s += blocks(w, 380, 6, 14, C.night);
    s += gate(640, 250, 60, 46, C.cyan);
    s += gate(520, 240, 110, 84, C.orange);
    s += gate(330, 215, 210, 160, C.cyan);
    s += drone(330, 205, 70, -4, true, 'cyan');
    s += drone(560, 150, 40, -14, true, 'orange');
    s += hud(w, h);
    return svg(w, h, s);
  },
  maj() {
    seed = 41;
    const w = 800, h = 450;
    let s = sky(w, h, 0.85);
    s += factory(-30, 450, 1.6, 860);
    s += gear(610, 150, 95, 14, C.orange, 0.95);
    s += gear(470, 95, 55, 10, C.orangeHi, 0.9);
    s += gear(700, 300, 50, 10, C.cyan, 0.8);
    return svg(w, h, s);
  },
};

// Réutilisé par tools/title-screen/scene.js (fond de l'écran titre).
module.exports = { C, gear, sky, blocks, factory, drone, gate, hud, svg, setSeed: (v) => { seed = v; }, rnd: () => rnd() };
if (require.main !== module) return;

const out = process.argv[2] || path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });
for (const [name, fn] of Object.entries(scenes)) {
  fs.writeFileSync(path.join(out, `${name}.svg`), fn());
}
console.log('SVG générés dans', out);
