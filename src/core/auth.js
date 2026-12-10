// Connexion Microsoft (compte Minecraft officiel) via msmc.
// Le jeton de rafraîchissement est chiffré avec le coffre-fort de Windows (safeStorage).
const { safeStorage } = require('electron');
const { Auth } = require('msmc');

const MESSAGES = {
  'error.gui.closed': 'Connexion annulée.',
  'error.auth.minecraft.entitlements': "Ce compte Microsoft ne possède pas Minecraft Java Edition.",
  'error.auth.minecraft.profile': "Ce compte n'a pas encore de profil Minecraft : lance une fois le jeu officiel pour choisir ton pseudo.",
  'error.auth.xsts.userNotFound': "Ce compte Microsoft n'a pas de compte Xbox. Connecte-toi une fois sur minecraft.net.",
  'error.auth.xsts.child': 'Compte enfant : un adulte doit l\'ajouter à une famille Microsoft.',
  'error.auth.xsts.bannedCountry': "Xbox Live n'est pas disponible dans ce pays.",
};

function readableError(e) {
  const code = typeof e === 'string' ? e : e && typeof e.name === 'string' && e.name.startsWith('error') ? e.name : '';
  const key = Object.keys(MESSAGES).find((k) => code.startsWith(k));
  if (key) return new Error(MESSAGES[key]);
  return new Error(`Erreur de connexion Microsoft (${code || (e && e.message) || 'inconnue'})`);
}

function encrypt(text) {
  if (safeStorage.isEncryptionAvailable()) return { enc: true, data: safeStorage.encryptString(text).toString('base64') };
  return { enc: false, data: Buffer.from(text).toString('base64') };
}
function decrypt(obj) {
  const buf = Buffer.from(obj.data, 'base64');
  return obj.enc ? safeStorage.decryptString(buf) : buf.toString();
}

async function toAccount(xbox) {
  const mc = await xbox.getMinecraft();
  if (!mc.profile) throw new Error(MESSAGES['error.auth.minecraft.profile']);
  return {
    stored: { name: mc.profile.name, id: mc.profile.id, refresh: encrypt(xbox.save()) },
    session: { name: mc.profile.name, id: mc.profile.id, accessToken: mc.mcToken },
  };
}

/** Ouvre la fenêtre de connexion Microsoft. */
async function login(appName) {
  try {
    const xbox = await new Auth('select_account').launch('electron', {
      width: 500, height: 650, resizable: false, title: `${appName} – Connexion Microsoft`, autoHideMenuBar: true,
    });
    return await toAccount(xbox);
  } catch (e) {
    const isMsmc = typeof e === 'string' || (e && typeof e.name === 'string' && e.name.startsWith('error'));
    throw isMsmc || !(e instanceof Error) ? readableError(e) : e;
  }
}

/** Renouvelle la session à partir du compte enregistré (sans fenêtre). */
async function refresh(stored) {
  try {
    const xbox = await new Auth('none').refresh(decrypt(stored.refresh));
    return await toAccount(xbox);
  } catch (e) {
    const err = readableError(e);
    err.needsLogin = true;
    throw err;
  }
}

module.exports = { login, refresh };
