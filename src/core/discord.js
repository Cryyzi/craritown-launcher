// Discord Rich Presence : affiche « Joue à CrariTown » sur le profil Discord du joueur.
// Nécessite une application Discord (voir README). Si Discord n'est pas ouvert, rien ne se passe.
const { Client } = require('@xhayper/discord-rpc');

class Presence {
  constructor(cfg, log) {
    this.cfg = cfg || {};
    this.log = log;
    this.client = null;
    this.ready = false;
    this.pending = null;
    this.since = new Date();
  }

  async start() {
    if (!this.cfg.appId) return;
    this.connect();
  }

  connect() {
    try {
      this.client = new Client({ clientId: this.cfg.appId });
      this.client.on('ready', () => {
        this.ready = true;
        if (this.pending) this.apply(this.pending);
      });
      this.client.on('disconnected', () => {
        this.ready = false;
        setTimeout(() => this.connect(), 60000); // réessaie quand Discord revient
      });
      this.client.login().catch(() => {
        this.ready = false;
        setTimeout(() => this.connect(), 60000);
      });
    } catch (e) {
      this.log(`Discord RPC : ${e.message}`);
    }
  }

  apply(activity) {
    this.pending = activity;
    if (!this.ready || !this.client || !this.client.user) return;
    this.client.user.setActivity(activity).catch((e) => this.log(`Discord RPC : ${e.message}`));
  }

  base(details, state, since) {
    const a = {
      details,
      state,
      startTimestamp: since,
      largeImageKey: this.cfg.largeImage || 'logo',
      largeImageText: this.cfg.largeText || undefined,
      instance: false,
    };
    if (this.cfg.inviteUrl && /^https:\/\//.test(this.cfg.inviteUrl)) {
      a.buttons = [{ label: (this.cfg.buttonLabel || 'Rejoindre le Discord').slice(0, 32), url: this.cfg.inviteUrl }];
    }
    return a;
  }

  inLauncher() {
    this.apply(this.base('Dans le launcher', 'Prépare son décollage', this.since));
  }

  playing(serverName, players) {
    const state = players && players.max ? `Sur le serveur · ${players.online}/${players.max} joueurs` : 'Sur le serveur';
    this.apply(this.base(`Joue à ${serverName}`, state, new Date()));
  }

  async stop() {
    try { if (this.client) await this.client.destroy(); } catch {}
  }
}

module.exports = { Presence };
