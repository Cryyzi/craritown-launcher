// Onglet « Radiocommande » : détecte la radio (API Gamepad), affecte manches et inters,
// calibre, puis demande au processus principal d'écrire la config PropWash.
(() => {
  const dlg = $('radio');
  const body = $('radioBody');
  const monitor = $('radioMonitor');

  // Modes de manches (comme PropWash) : côté des gaz et du lacet
  const MODES = {
    MODE_1: { throttleLeft: false, yawLeft: true },
    MODE_2: { throttleLeft: true, yawLeft: true },
    MODE_3: { throttleLeft: false, yawLeft: false },
    MODE_4: { throttleLeft: true, yawLeft: false },
  };
  const STICKS = [
    { key: 'throttle', label: 'Gaz', vertical: true, ask: 'pousse le manche des <b>gaz tout en haut</b> et garde-le.' },
    { key: 'yaw', label: 'Lacet', vertical: false, ask: 'pousse le manche de <b>lacet à droite</b> et garde-le.' },
    { key: 'pitch', label: 'Tangage', vertical: true, ask: 'pousse le manche de <b>tangage vers le haut</b> et garde-le.' },
    { key: 'roll', label: 'Roulis', vertical: false, ask: 'pousse le manche de <b>roulis à droite</b> et garde-le.' },
  ];
  const SWITCHES = [
    { key: 'arm', label: 'Armer', hint: 'Allume les moteurs. Indispensable pour voler.' },
    { key: 'angle', label: 'Mode Angle', hint: 'Mode stabilisé, conseillé pour débuter.' },
    { key: 'horizon', label: 'Mode Horizon', hint: 'Stabilisé, mais permet les flips.' },
    { key: 'beeper', label: 'Bip', hint: 'Fait biper le drone pour le retrouver.' },
    { key: 'rescue', label: 'Retour (Rescue)', hint: 'Le drone revient tout seul.' },
    { key: 'turtle', label: 'Mode tortue', hint: 'Retourne le drone tombé sur le dos.' },
    { key: 'reset', label: 'Réinitialiser', hint: 'Remet le drone au départ (courses, crash).' },
  ];

  const us = (v) => Math.round(1500 + 500 * Math.max(-1.2, Math.min(1.2, v)));
  const snap = (v) => (Math.max(900, Math.min(2100, Math.round(us(v) / 25) * 25)) - 1500) / 500;

  let padIndex = null;
  let raf = null;
  let ui = null; // étape en cours
  let setup = null;

  // Source des données : SDL (comme le jeu) via le processus principal, sinon API Gamepad du navigateur.
  let sdlMode = false;
  let frame = null;
  L.onRadioFrame((f) => { frame = f; });
  const sdlPads = () => (frame ? frame.devices : []).map((d) => {
    const st = frame.state && frame.state.id === d.id ? frame.state : null;
    return {
      index: d.id, id: d.name, guid: d.guid, vendor: d.vendor, product: d.product,
      axes: st ? st.axes : [], buttons: st ? st.buttons.map((b) => ({ pressed: !!b })) : [],
    };
  });
  const pads = () => (sdlMode ? sdlPads() : [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean));
  const pad = () => pads().find((p) => p.index === padIndex) || null;
  const usbOf = (p) => {
    if (Number.isInteger(p.vendor) && p.vendor > 0) return { vendor: p.vendor, product: p.product };
    const m = /Vendor:\s*([0-9a-f]{4})\s*Product:\s*([0-9a-f]{4})/i.exec(p.id);
    return m ? { vendor: parseInt(m[1], 16), product: parseInt(m[2], 16) } : null;
  };
  const nameOf = (p) => (sdlMode ? p.id : p.id.replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*\)\s*$/i, '').trim() || p.id);
  const isRadio = (p) => /edgetx|opentx|radiomaster|frsky|taranis|jumper|tbs|tango|mambo|boxer|zorro|tx1[256]|pocket|flysky|betafpv|ethos|rc |radiolink|futaba|spektrum|mt12|gx12/i.test(p.id);
  const usedAxes = () => STICKS.map((s) => setup[s.key] && setup[s.key].axis).filter((a) => Number.isInteger(a));

  // ---------- Moniteur des voies ----------
  function renderMonitor(p) {
    if (!p) { monitor.innerHTML = ''; return; }
    const roles = {};
    if (setup) STICKS.forEach((s) => { if (setup[s.key]) roles[setup[s.key].axis] = s.label; });
    const axes = p.axes.map((v, i) => {
      const pct = ((Math.max(-1, Math.min(1, v)) + 1) / 2) * 100;
      return `<div class="ch"><span class="n">${roles[i] ? esc(roles[i]) : 'Voie ' + (i + 1)}</span>
        <span class="track"><i style="width:${pct}%"></i></span><span class="v">${us(v)}</span></div>`;
    }).join('');
    const btns = p.buttons.length
      ? `<div class="btns">${p.buttons.map((b, i) => `<span class="${b.pressed ? 'on' : ''}">${i + 1}</span>`).join('')}</div>` : '';
    monitor.innerHTML = axes + btns;
  }

  function loop() {
    const p = pad();
    renderMonitor(p);
    if (ui && ui.tick) ui.tick(p, performance.now());
    if (!p && ui && ui.name !== 'device') showDevice();
    raf = requestAnimationFrame(loop);
  }

  // ---------- Écrans ----------
  function pickPad() {
    const list = pads();
    if (padIndex == null || !list.some((p) => p.index === padIndex)) {
      const best = list.find(isRadio) || list[0];
      padIndex = best ? best.index : null;
      if (sdlMode && padIndex != null) L.radioSelect(padIndex);
    }
  }

  function showDevice() {
    ui = { name: 'device', key: '', tick: () => {
      const key = pads().map((p) => p.index + p.id + p.axes.length).join('|');
      if (key !== ui.key) { ui.key = key; draw(); }
    } };
    const draw = () => {
      pickPad(); // la radio n'apparaît souvent qu'après un premier mouvement
      const list = pads();
      if (!list.length) {
        body.innerHTML = `<p>Branche ta radio en USB et choisis le mode <b>Joystick</b> (ou « USB HID ») sur son écran.</p>
          ${sdlMode ? '' : '<p class="muted small">Ensuite <b>bouge un manche</b> : Windows ne montre la radio au launcher qu\'après un mouvement.</p>'}
          <div class="waiting"><i class="dot"></i>En attente de la radio…</div>`;
        return;
      }
      const p = pad();
      const usb = p && usbOf(p);
      const mode = (setup && setup.stickMode) || 'MODE_2';
      body.innerHTML = `
        <label>Appareil</label>
        <select id="rPad">${list.map((x) => `<option value="${x.index}" ${x.index === padIndex ? 'selected' : ''}>${esc(nameOf(x))}</option>`).join('')}</select>
        <p class="muted small">${p ? `${p.axes.length} voies, ${p.buttons.length} boutons` : ''}${usb ? ` · USB ${usb.vendor.toString(16).padStart(4, '0')}:${usb.product.toString(16).padStart(4, '0')}` : ''}</p>
        ${sdlMode ? '<p class="muted small">Lue comme dans le jeu : mêmes voies, même ordre.</p>'
          : !p || usb ? '' : '<p class="muted small">Identifiant USB non fourni par Windows : le launcher retrouvera la radio par son nom.</p>'}
        <label>Mode de manches</label>
        <select id="rMode">${Object.keys(MODES).map((m) => `<option value="${m}" ${m === mode ? 'selected' : ''}>Mode ${m.slice(-1)}${m === 'MODE_2' ? ' (le plus courant : gaz à gauche)' : ''}</option>`).join('')}</select>
        <p class="muted small">Bouge les manches : les barres à droite doivent réagir.</p>
        <div class="dialog-actions"><button id="rStart" ${p && p.axes.length ? '' : 'disabled'}>Commencer le réglage</button></div>`;
      $('rPad').onchange = (e) => { padIndex = +e.target.value; if (sdlMode) L.radioSelect(padIndex); ui.key = ''; };
      $('rStart').onclick = () => {
        const cur = pad();
        setup = { stickMode: $('rMode').value, name: nameOf(cur), axisCount: cur.axes.length, ...(usbOf(cur) || {}), switches: {} };
        if (sdlMode && cur.guid) setup.guid = cur.guid;
        showStick(0);
      };
    };
    draw();
  }

  function side(stick) {
    const m = MODES[setup.stickMode];
    const left = stick.key === 'throttle' ? m.throttleLeft : stick.key === 'pitch' ? !m.throttleLeft : stick.key === 'yaw' ? m.yawLeft : !m.yawLeft;
    return left ? 'gauche' : 'droit';
  }

  // Radio animée : montre quel manche bouger et dans quel sens.
  // anim : { left, right } avec 'up' | 'right' | 'circle' | 'center' | 'down', ou switches: true
  function radioArt(anim = {}) {
    const gimbal = (cx, a) => `
      <g transform="translate(${cx} 118)">
        <rect x="-44" y="-44" width="88" height="88" rx="14" class="gb"/>
        <path d="M-34 0H34M0 -34V34" class="gx"/>
        ${a === 'up' || a === 'throttle' ? '<path d="M0 -41 L-7 -31 H7 Z" class="ar"/>' : a === 'right' ? '<path d="M41 0 L31 -7 V7 Z" class="ar"/>' : ''}
        <g class="stick ${a ? 'mv-' + a : ''}"><circle r="11" class="st"/><circle r="4" class="sc"/></g>
      </g>`;
    const sw = (x) => `<rect x="${x}" y="22" width="10" height="26" rx="3" class="sw ${anim.switches ? 'blink' : ''}"/>`;
    return `<svg class="radio-art" viewBox="0 0 300 200" aria-hidden="true">
      <path d="M150 6 V-30" class="ant"/>
      <rect x="10" y="40" width="280" height="150" rx="34" class="body"/>
      ${[40, 62, 228, 250].map(sw).join('')}
      <rect x="122" y="60" width="56" height="34" rx="4" class="scr"/>
      ${gimbal(78, anim.left)}${gimbal(222, anim.right)}
    </svg>`;
  }
  const stickArt = (stick, dir) => {
    const isLeft = side(stick) === 'gauche';
    return radioArt({ left: isLeft ? dir : 'center', right: isLeft ? 'center' : dir });
  };

  function header(step, total, title) {
    return `<div class="step"><span>Étape ${step} / ${total}</span><b>${title}</b></div>`;
  }

  function showStick(i) {
    const s = STICKS[i];
    const p = pad();
    const base = p.axes.slice();
    let hold = null;
    body.innerHTML = `${header(i + 1, 6, s.label)}${stickArt(s, s.key === 'throttle' ? 'throttle' : s.vertical ? 'up' : 'right')}
      <p>${i === 0 ? 'Laisse les gaz <b>en bas</b> et les autres manches au centre. Ensuite, ' : 'Relâche tout, puis '}${s.ask}</p>
      <p class="muted small">Manche ${side(s)} en mode ${setup.stickMode.slice(-1)}.</p>
      <div class="detect" id="rDetect">En attente du mouvement…</div>
      <div class="dialog-actions"><button class="secondary" id="rBack">Retour</button></div>`;
    $('rBack').onclick = () => (i === 0 ? showDevice() : showStick(i - 1));
    ui = { name: 'stick', tick: (pp, now) => {
      if (!pp) return;
      const used = usedAxes().filter((a) => a !== (setup[s.key] && setup[s.key].axis));
      let best = -1; let delta = 0;
      pp.axes.forEach((v, a) => {
        if (used.includes(a)) return;
        const d = v - (base[a] ?? 0);
        if (Math.abs(d) > Math.abs(delta)) { delta = d; best = a; }
      });
      const el = $('rDetect');
      if (Math.abs(delta) < 0.6) { hold = null; el.textContent = 'En attente du mouvement…'; return; }
      if (!hold || hold.axis !== best) hold = { axis: best, t: now };
      el.innerHTML = `Voie ${best + 1} détectée, garde la position…`;
      if (now - hold.t > 500) {
        setup[s.key] = { axis: best, invert: delta < 0 };
        ui = null;
        el.innerHTML = `<b>${s.label}</b> → voie ${best + 1}${delta < 0 ? ' (inversée)' : ''} ✓`;
        setTimeout(() => (i + 1 < STICKS.length ? showStick(i + 1) : showCalibration()), 700);
      }
    } };
  }

  function showCalibration() {
    const range = {};
    STICKS.forEach((s) => { range[s.key] = { min: Infinity, max: -Infinity }; });
    body.innerHTML = `${header(5, 6, 'Calibrage')}${radioArt({ left: 'circle', right: 'circle' })}
      <p>Fais de <b>grands cercles avec les deux manches</b>, jusqu'aux butées, pendant quelques secondes.</p>
      <div class="cal" id="rCal"></div>
      <p>Puis lâche les manches au centre, <b>gaz en bas</b>, et valide.</p>
      <div class="dialog-actions"><button class="secondary" id="rBack">Retour</button><button id="rCalOk" disabled>Valider le calibrage</button></div>`;
    $('rBack').onclick = () => showStick(STICKS.length - 1);
    $('rCalOk').onclick = () => {
      const p = pad();
      STICKS.forEach((s) => {
        const r = range[s.key];
        const c = setup[s.key];
        c.min = r.min; c.max = r.max;
        c.center = s.key === 'throttle' ? (r.min + r.max) / 2 : p.axes[c.axis];
      });
      showSwitch(0);
    };
    ui = { name: 'cal', tick: (pp) => {
      if (!pp) return;
      let ok = true;
      $('rCal').innerHTML = STICKS.map((s) => {
        const v = pp.axes[setup[s.key].axis];
        const r = range[s.key];
        r.min = Math.min(r.min, v); r.max = Math.max(r.max, v);
        const done = r.max - r.min > 1.4;
        ok = ok && done;
        return `<span class="${done ? 'ok' : ''}">${s.label} ${us(r.min)}–${us(r.max)}</span>`;
      }).join('');
      $('rCalOk').disabled = !ok;
    } };
  }

  function showSwitch(i) {
    if (i >= SWITCHES.length) return showSummary();
    const sw = SWITCHES[i];
    const p = pad();
    const baseAxes = p.axes.slice();
    const baseBtns = p.buttons.map((b) => b.pressed);
    let hold = null;
    let found = null;
    const cur = setup.switches[sw.key];
    body.innerHTML = `${header(6, 6, `Inters : ${sw.label} (${i + 1}/${SWITCHES.length})`)}${radioArt({ switches: true })}
      <p class="muted small">${sw.hint}</p>
      <p>Mets l'inter que tu veux utiliser en position <b>active</b>. Le launcher retient cette position.</p>
      <div class="detect" id="rDetect">${cur ? describe(cur) + ' (déjà choisi)' : 'En attente d\'un inter…'}</div>
      <div class="dialog-actions"><button class="secondary" id="rBack">Retour</button><button class="secondary" id="rSkip">Pas d'inter</button><button id="rNext" ${cur ? '' : 'disabled'}>Suivant</button></div>`;
    $('rBack').onclick = () => (i === 0 ? showCalibration() : showSwitch(i - 1));
    $('rSkip').onclick = () => { setup.switches[sw.key] = null; showSwitch(i + 1); };
    $('rNext').onclick = () => { if (found) setup.switches[sw.key] = found; showSwitch(i + 1); };
    const sticks = usedAxes();
    ui = { name: 'switch', tick: (pp, now) => {
      if (!pp) return;
      let cand = null;
      pp.buttons.forEach((b, k) => { if (!cand && b.pressed && !baseBtns[k]) cand = { source: 'BUTTON', index: k }; });
      if (!cand) {
        let best = -1; let delta = 0;
        pp.axes.forEach((v, a) => {
          if (sticks.includes(a)) return;
          const d = v - (baseAxes[a] ?? 0);
          if (Math.abs(d) > Math.abs(delta)) { delta = d; best = a; }
        });
        if (Math.abs(delta) > 0.4) {
          const v = pp.axes[best];
          let low = v - 0.2; let high = v + 0.2;
          if (high >= 0.9) high = 1.2;
          if (low <= -0.9) low = -1.2;
          cand = { source: 'AXIS', index: best, low: snap(low), high: snap(high) };
        }
      }
      const key = cand && `${cand.source}${cand.index}:${cand.low}:${cand.high}`;
      if (!cand) { hold = null; return; }
      const taken = takenBy(cand, sw.key);
      if (taken) { hold = null; $('rDetect').innerHTML = `<span class="warn">Cette position est déjà utilisée par « ${esc(taken)} ». Choisis un autre inter ou une autre position.</span>`; return; }
      if (!hold || hold.key !== key) { hold = { key, t: now }; return; }
      if (now - hold.t > 400 && (!found || found.key !== key)) {
        found = { ...cand, key };
        $('rDetect').innerHTML = `${describe(found)} ✓`;
        $('rNext').disabled = false;
      }
    } };
  }

  function takenBy(cand, self) {
    for (const other of SWITCHES) {
      const o = setup.switches[other.key];
      if (other.key === self || !o || o.source !== cand.source || o.index !== cand.index) continue;
      if (cand.source === 'BUTTON' || (cand.low <= o.high && o.low <= cand.high)) return other.label;
    }
    return null;
  }

  function describe(s) {
    if (!s) return 'aucun';
    if (s.source === 'BUTTON') return `Bouton ${s.index + 1}`;
    return `Voie ${s.index + 1}, entre ${us(s.low)} et ${us(s.high)} µs`;
  }

  function showSummary() {
    ui = { name: 'summary' };
    body.innerHTML = `${header(6, 6, 'Récapitulatif')}
      <table class="sum">
        ${STICKS.map((s) => `<tr><td>${s.label}</td><td>Voie ${setup[s.key].axis + 1}${setup[s.key].invert ? ' (inversée)' : ''}</td></tr>`).join('')}
        ${SWITCHES.map((sw) => `<tr><td>${sw.label}</td><td>${describe(setup.switches[sw.key])}</td></tr>`).join('')}
      </table>
      <div class="dialog-actions"><button class="secondary" id="rRedo">Recommencer</button><button id="rSave">Enregistrer pour PropWash</button></div>`;
    $('rRedo').onclick = () => showDevice();
    $('rSave').onclick = save;
  }

  async function save() {
    const btn = $('rSave');
    btn.disabled = true;
    const payload = { ...setup, switches: {} };
    for (const sw of SWITCHES) {
      const s = setup.switches[sw.key];
      payload.switches[sw.key] = s ? { source: s.source, index: s.index, low: s.low, high: s.high } : null;
    }
    STICKS.forEach((s) => { payload[s.key] = { ...setup[s.key] }; });
    try {
      const res = await L.radioSave(payload);
      ui = { name: 'done' };
      if (res.applied) {
        body.innerHTML = `<div class="result ok"><b>C'est enregistré !</b> PropWash utilisera ce réglage au prochain lancement du jeu.</div>
          ${res.axisMismatch ? `<p class="warn">Le jeu voit ${res.gameAxes} voies sur cette radio, le launcher ${setup.axisCount}. Vérifie en jeu avec la touche <b>K</b> que les manches répondent bien.</p>` : ''}
          <p class="muted small">Tu peux toujours affiner dans le jeu avec la touche K (Configurator).</p>
          <div class="dialog-actions"><button id="rClose">Fermer</button></div>`;
      } else {
        body.innerHTML = `<div class="result"><b>Réglage gardé en attente.</b> Le jeu n'a encore jamais vu cette radio, donc le launcher ne connaît pas encore son identifiant PropWash.</div>
          <p>Lance le jeu <b>une fois avec la radio branchée</b> (en mode Joystick), puis ferme-le : le launcher appliquera ton réglage tout seul. Si le jeu te propose de régler la radio, tu peux passer.</p>
          <div class="dialog-actions"><button id="rClose">Compris</button></div>`;
      }
      $('rClose').onclick = () => dlg.close();
    } catch (e) {
      btn.disabled = false;
      body.insertAdjacentHTML('beforeend', `<p class="warn">${esc(cleanErr(e))}</p>`);
    }
  }

  async function open() {
    setup = null;
    frame = null;
    dlg.showModal();
    const res = await L.radioStart().catch(() => ({ ok: false }));
    sdlMode = !!res.ok;
    const st = await L.radioState().catch(() => ({}));
    $('radioNote').innerHTML = st.pending
      ? `⏳ Un réglage pour « ${esc(st.pending.name)} » attend que le jeu voie la radio une fois.`
      : st.last ? `✓ Dernier réglage enregistré pour ${esc(st.last.name || 'ta radio')}.` : '';
    showDevice();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  dlg.addEventListener('close', () => { cancelAnimationFrame(raf); raf = null; ui = null; if (sdlMode) L.radioStop(); });
  $('radioBtn').onclick = open;
  $('closeRadio').onclick = () => dlg.close();
  L.onRadioApplied((r) => showBanner(`<span>🎮 Réglage radiocommande appliqué à PropWash (${esc(r.name || 'ta radio')}).</span>`));
})();
