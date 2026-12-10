// Lit la radio avec SDL 3, la même bibliothèque que PropWash.
// Le launcher voit donc exactement le même identifiant (GUID), le même nombre de voies et le même ordre que le jeu.
let sdl = null;
let loadError = null;

function load() {
  if (sdl || loadError) return sdl;
  try {
    // Le launcher n'a pas de fenêtre SDL : sans ce réglage, SDL ignorerait la radio.
    process.env.SDL_JOYSTICK_ALLOW_BACKGROUND_EVENTS = '1';
    sdl = require('@kmamal/sdl');
  } catch (e) {
    loadError = e;
  }
  return sdl;
}

const HAT_BITS = { up: 1, right: 2, down: 4, left: 8, rightUp: 3, rightDown: 6, leftUp: 9, leftDown: 12 };

class RadioReader {
  constructor(send, log) {
    this.send = send;
    this.log = log;
    this.timer = null;
    this.instance = null;
    this.wanted = null;
  }

  available() {
    return !!load();
  }

  error() {
    return loadError ? loadError.message : null;
  }

  devices() {
    if (!load()) return [];
    return sdl.joystick.devices.map((d) => ({
      id: d.id,
      name: d.name || `Manette ${d.id}`,
      guid: d.guid || '',
      vendor: d.vendor,
      product: d.product,
    }));
  }

  start() {
    if (!load()) return { ok: false, error: this.error() };
    if (!this.timer) this.timer = setInterval(() => this.tick(), 33);
    return { ok: true };
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.closeInstance();
  }

  select(id) {
    this.wanted = id;
  }

  closeInstance() {
    try { if (this.instance && !this.instance.closed) this.instance.close(); } catch {}
    this.instance = null;
  }

  tick() {
    let devices;
    try { devices = this.devices(); } catch (e) { this.log(`SDL : ${e.message}`); return; }
    if (this.wanted == null || !devices.some((d) => d.id === this.wanted)) {
      const radio = devices.find((d) => /edgetx|opentx|radiomaster|frsky|tbs|jumper|betafpv|flysky|radiolink|joystick/i.test(d.name));
      this.wanted = (radio || devices[0] || {}).id ?? null;
    }
    if (this.instance && (this.instance.closed || this.instance.device.id !== this.wanted)) this.closeInstance();
    if (!this.instance && this.wanted != null) {
      try {
        this.instance = sdl.joystick.openDevice(devices.find((d) => d.id === this.wanted));
      } catch (e) {
        this.log(`SDL : ouverture impossible : ${e.message}`);
      }
    }
    let state = null;
    if (this.instance) {
      try {
        // Même lecture que PropWash : boutons, puis 4 boutons par chapeau (haut, droite, bas, gauche).
        const buttons = this.instance.buttons.slice();
        for (const h of this.instance.hats) {
          const b = HAT_BITS[h] || 0;
          buttons.push(!!(b & 1), !!(b & 2), !!(b & 4), !!(b & 8));
        }
        state = { id: this.wanted, axes: this.instance.axes.slice(), buttons };
      } catch {
        this.closeInstance();
      }
    }
    this.send('radioFrame', { devices, state });
  }
}

module.exports = { RadioReader };
