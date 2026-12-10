const $ = (id) => document.getElementById(id);
const L = window.launcher;

let state;
let manifest;
let playing = false;

const fmtMb = (mb) => (mb >= 1024 ? `${(mb / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go` : `${mb} Mo`);
const fmtBytes = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} Mo` : `${Math.round(b / 1024)} Ko`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderAccount(acc) {
  state.account = acc;
  const el = $('account');
  if (acc) {
    el.innerHTML = `
      <div class="who">
        <img src="https://mc-heads.net/avatar/${esc(acc.id)}/40" alt="" />
        <div><div class="pseudo">${esc(acc.name)}</div><div class="muted small">Compte Microsoft</div></div>
      </div>
      <button class="secondary" id="logout">Se déconnecter</button>`;
    $('logout').onclick = async () => renderAccount(await L.logout());
  } else {
    el.innerHTML = `
      <div class="muted small">Connecte-toi avec le compte Microsoft qui possède Minecraft.</div>
      <button id="login">Se connecter</button>`;
    $('login').onclick = login;
  }
  updatePlayButton();
}

async function login() {
  const btn = $('login');
  btn.disabled = true;
  btn.textContent = 'Connexion…';
  try {
    renderAccount(await L.login());
    hideBanner();
  } catch (e) {
    showError(cleanErr(e));
    renderAccount(null);
  }
}

function cleanErr(e) {
  return String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

function updatePlayButton() {
  const btn = $('play');
  btn.disabled = playing || !state.account;
  btn.textContent = playing ? '…' : 'JOUER';
}

function setStatus(text, sub = '', pct = null) {
  $('status').textContent = text;
  $('sub').textContent = sub;
  const fill = $('fill');
  if (pct === 'indeterminate') { fill.classList.add('indeterminate'); fill.style.width = ''; }
  else { fill.classList.remove('indeterminate'); fill.style.width = `${pct == null ? 0 : Math.round(pct * 100)}%`; }
}

function showBanner(html, isError) {
  const b = $('updateBanner');
  b.innerHTML = html;
  b.classList.toggle('error', !!isError);
  b.classList.remove('hidden');
}
function hideBanner() { $('updateBanner').classList.add('hidden'); }
function showError(msg) { showBanner(`<span>⚠️ ${esc(msg)}</span><button class="secondary" data-open="logs">Logs</button>`, true); }

async function play(repair = false) {
  if (playing) return;
  playing = true;
  hideBanner();
  updatePlayButton();
  setStatus('Préparation…', '', 'indeterminate');
  try {
    await L.play({ repair });
  } catch (e) {
    playing = false;
    updatePlayButton();
    setStatus('Erreur', '', 0);
    showError(cleanErr(e));
  }
}

L.onProgress((p) => {
  if (p.phase === 'step') setStatus(p.label + '…', '', 'indeterminate');
  else if (p.phase === 'check') setStatus(`Vérification : ${p.label}`, `${p.done} / ${p.total} fichiers`, p.done / p.total);
  else if (p.phase === 'download') {
    const pct = p.totalBytes ? p.bytes / p.totalBytes : p.done / p.total;
    setStatus(`Téléchargement : ${p.label}`, `${p.done} / ${p.total} fichiers${p.totalBytes ? ` — ${fmtBytes(p.bytes)} / ${fmtBytes(p.totalBytes)}` : ''}`, pct);
  } else if (p.phase === 'launched') {
    setStatus('Décollage ! Bon jeu sur le serveur 🚁', 'Le launcher va se mettre en retrait.', 1);
  } else if (p.phase === 'idle') {
    playing = false;
    updatePlayButton();
    setStatus('Prêt au décollage', '', 0);
  }
});
L.onError((msg) => { playing = false; updatePlayButton(); showError(msg); });
L.onAccount((acc) => renderAccount(acc));
L.onLauncherUpdate((u) => {
  if (u.state === 'downloading') showBanner(`<span>⬇️ Mise à jour du launcher (v${esc(u.version)}) en cours de téléchargement…</span>`);
  if (u.state === 'ready') {
    showBanner(`<span>✅ Nouvelle version du launcher prête (v${esc(u.version)}).</span><button id="doUpdate">Redémarrer</button>`);
    $('doUpdate').onclick = () => L.installUpdate();
  }
});

// Nom en deux couleurs : "CrariTown" + "Town" → Crari<span>Town</span>
function wordmark(name, hl) {
  const i = hl ? name.toLowerCase().lastIndexOf(hl.toLowerCase()) : -1;
  if (i < 0) return esc(name);
  return `${esc(name.slice(0, i))}<span class="hl">${esc(name.slice(i, i + hl.length))}</span>${esc(name.slice(i + hl.length))}`;
}

// ---------- Actualités ----------
// Image de fond sûre : uniquement des liens https, sans caractères pouvant sortir du CSS.
const bg = (url) => (/^https:\/\/[^"'()\s\\]+$/i.test(url || '') ? `url("${url}")` : '');

// Mise en forme simple : **gras**, listes "- ", retours à la ligne.
function md(text) {
  const lines = esc(text).split('\n');
  let html = '';
  let inList = false;
  for (const line of lines) {
    const li = line.match(/^\s*[-•]\s+(.*)/);
    if (li && !inList) { html += '<ul>'; inList = true; }
    if (!li && inList) { html += '</ul>'; inList = false; }
    html += li ? `<li>${li[1]}</li>` : `${line}<br>`;
  }
  if (inList) html += '</ul>';
  return html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
const plain = (text) => String(text || '').replace(/\*\*/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\n+/g, ' ');

function card(n, i, featured) {
  return `<div class="card ${featured ? 'featured' : ''}" data-news="${i}">
    <div class="img" style='background-image:${bg(n.image)}'></div>
    <div class="txt">
      <div><span class="tag">${esc(n.tag || '')}</span></div>
      <div class="t">${esc(n.title)}</div>
      ${n.date ? `<div class="d">${esc(n.date)}</div>` : ''}
      <div class="x">${esc(plain(n.body))}</div>
    </div>
  </div>`;
}

function renderNews(news) {
  if (!news.length) {
    $('featured').innerHTML = '';
    $('news').innerHTML = '<div class="muted">Aucune actualité pour le moment.</div>';
    return;
  }
  $('featured').innerHTML = card(news[0], 0, true);
  $('news').innerHTML = news.slice(1).map((n, i) => card(n, i + 1, false)).join('');
  document.querySelectorAll('[data-news]').forEach((el) => {
    el.onclick = () => openArticle(news[+el.dataset.news]);
  });
}

function openArticle(n) {
  const img = $('articleImg');
  img.style.backgroundImage = bg(n.image);
  img.classList.toggle('none', !bg(n.image));
  $('articleTag').textContent = n.tag || '';
  $('articleTitle').textContent = n.title || '';
  $('articleDate').textContent = n.date || '';
  $('articleText').innerHTML = md(n.body);
  const link = $('articleLink');
  link.classList.toggle('hidden', !/^https:\/\//i.test(n.link || ''));
  link.textContent = n.linkLabel ? `${n.linkLabel} ↗` : 'Ouvrir le lien ↗';
  link.onclick = () => L.openLink(n.link);
  $('article').showModal();
}
$('closeArticle').onclick = () => $('article').close();
$('article').addEventListener('click', (e) => { if (e.target.id === 'article') $('article').close(); });

// ---------- Statut du serveur ----------
async function refreshStatus() {
  const live = $('live');
  let st = null;
  try { st = await L.serverStatus(); } catch {}
  if (st === null) { live.classList.add('hidden'); return; }
  live.classList.remove('hidden');
  live.classList.toggle('on', st.online);
  live.classList.toggle('off', !st.online);
  if (!st.online) {
    $('liveLine').innerHTML = '<i class="dot"></i>Serveur hors ligne';
    $('heads').innerHTML = '';
    return;
  }
  const p = st.players;
  $('liveLine').innerHTML = `<i class="dot"></i>En ligne <span class="sep">·</span> ${p.online}/${p.max} joueurs${
    st.latency != null ? ` <span class="sep">·</span> ${st.latency} ms` : ''}`;
  const shown = p.sample.slice(0, 8);
  $('heads').innerHTML = shown.map((pl) =>
    `<img title="${esc(pl.name)}" alt="${esc(pl.name)}" src="https://mc-heads.net/avatar/${esc(pl.id || pl.name)}/26" />`).join('') +
    (p.online > shown.length && shown.length ? `<span class="more">+${p.online - shown.length}</span>` : '');
}

// ---------- Paramètres ----------
function openSettings() {
  const max = Math.max(2048, Math.floor((state.totalMem - 2048) / 512) * 512);
  const rec = (manifest && manifest.memory && manifest.memory.recommended) || 4096;
  const cur = Math.min(state.settings.maxMemory || rec, max);
  const mem = $('mem');
  mem.max = max;
  mem.value = cur;
  $('memLabel').textContent = fmtMb(cur);
  $('memHint').textContent = `Recommandé pour ce modpack : ${fmtMb(rec)} — ton PC a ${fmtMb(state.totalMem)} de RAM.`;
  $('quitAfter').checked = state.settings.afterLaunch === 'quit';
  $('settings').showModal();
}
$('mem').oninput = (e) => { $('memLabel').textContent = fmtMb(+e.target.value); };
$('mem').onchange = (e) => { state.settings.maxMemory = +e.target.value; L.setSetting('maxMemory', +e.target.value); };
$('quitAfter').onchange = (e) => {
  state.settings.afterLaunch = e.target.checked ? 'quit' : 'hide';
  L.setSetting('afterLaunch', state.settings.afterLaunch);
};
$('settingsBtn').onclick = openSettings;
$('closeSettings').onclick = () => $('settings').close();
$('repair').onclick = () => {
  $('settings').close();
  if (!state.account) return showError('Connecte-toi avant de réparer.');
  play(true);
};

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-open]');
  if (t) L.openFolder(t.dataset.open);
});
$('play').onclick = () => play(false);

// ---------- Démarrage ----------
(async () => {
  state = await L.state();
  document.title = state.name;
  document.documentElement.style.setProperty('--accent', state.accent);
  document.documentElement.style.setProperty('--hud', state.hud);
  $('name').innerHTML = wordmark(state.name, state.nameHighlight);
  $('heroTitle').innerHTML = wordmark(state.name, state.nameHighlight);
  $('tagline').textContent = state.tagline;
  if (state.discordUrl) {
    $('discordBtn').classList.remove('hidden');
    $('discordBtn').onclick = () => L.openLink(state.discordUrl);
  }
  $('foot').textContent = `Launcher v${state.version}`;
  renderAccount(state.account);

  try {
    manifest = await L.manifest();
    $('packInfo').textContent = `Modpack v${manifest.packVersion} · ${manifest.modCount} mods`;
    const s = manifest.server;
    $('osd').innerHTML = [
      ['MC', manifest.minecraft], ['NEO', manifest.neoforge], ['MODS', manifest.modCount], ['PACK', 'v' + manifest.packVersion],
    ].map(([k, v]) => `<span><i>${k}</i>${esc(v)}</span>`).join('');
    $('server').innerHTML = `Minecraft <b>${esc(manifest.minecraft)}</b> · NeoForge <b>${esc(manifest.neoforge)}</b>${
      s && s.address ? ` · Serveur <b>${esc(s.address)}${s.port && s.port !== 25565 ? ':' + esc(s.port) : ''}</b>` : ''}`;
    if (manifest.banner) $('hero').style.backgroundImage = bg(manifest.banner);
    renderNews(manifest.news);
    refreshStatus();
    setInterval(refreshStatus, 30000);
    if (manifest.offline) showBanner('<span>📡 Hors-ligne : dernière version connue du modpack.</span>');
  } catch (e) {
    $('packInfo').textContent = 'Modpack indisponible';
    $('news').innerHTML = '';
    showError(cleanErr(e));
  }
})();
