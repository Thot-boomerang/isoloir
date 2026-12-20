// Tests de la page d'installation et des notifications du site (lot 30), sans dépendance.
// Le Worker et le PushManager sont remplacés par des faux : rien ne sort de la page.
import {
  detecterPlateforme, possibiliteNotifications, choisirApk, ordreVersions, versionPourAppareil, VERSIONS,
  navigateurIntegre, navigateurConseille, gesteSortie,
} from '../js/plateforme.js';
import { mentionWebVisible } from '../js/installation.js';
import { donneesInvitation } from '../js/partager.js';
import { ADRESSE_INSTALLER } from '../js/config.js';
import { qrMatrice } from '../js/qr.js';
import {
  normaliserPreferences, basculerCreneau, corpsAbonnement, extraireCle, cleEnOctets, urlWorker, controleurNotifications, PREFS_DEFAUT,
  messageEchec, PROLONGER_APRES_MS,
} from '../js/notifications.js';

const resultats = [];
const tests = [];
const test = (nom, f) => tests.push({ nom, f });
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
async function rejette(promesse, quoi) {
  try { await promesse; } catch { return; }
  throw new Error(`${quoi} : aurait dû échouer`);
}

// ---------- Reconnaître le téléphone ----------

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  androidSamsung: 'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneAncien: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
  iphone164: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 340.0.0.22.109',
  ipadBureau: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  // Navigateurs intégrés (formes publiées par inapp-spy et HackerNoon, 2026).
  iphoneMessenger: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.40.107;FBBV/123;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBCR/;FBID/phone;FBLC/fr_FR;FBOP/5]',
  iphoneFacebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.38.109;FBBV/123;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/fr_FR;FBOP/5]',
  androidFacebook: 'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.38.109;]',
  androidInstagram: 'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 Instagram 340.0.0.22.109 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546B; a54x; s5e8835; fr_FR; 123)',
  iphoneSnapchat: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/13.20.0.43 (like Safari/8618.2.12.10.4, panda)',
  androidVueWeb: 'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36',
};

test('Android reconnu (Chrome, Firefox, Samsung Internet)', () => {
  for (const ua of [UA.androidChrome, UA.androidFirefox, UA.androidSamsung]) egal(detecterPlateforme({ ua, pointsTactiles: 5 }).os, 'android', ua);
});
test('iPhone reconnu, avec sa version et Safari', () => {
  const p = detecterPlateforme({ ua: UA.iphoneSafari, pointsTactiles: 5 });
  egal([p.os, p.safari, p.versionIos], ['ios', true, 18.01]);
});
test('iPhone dans Chrome ou Instagram : iOS, mais pas Safari', () => {
  egal(detecterPlateforme({ ua: UA.iphoneChrome, pointsTactiles: 5 }).safari, false, 'Chrome');
  egal(detecterPlateforme({ ua: UA.iphoneInstagram, pointsTactiles: 5 }).safari, false, 'Instagram');
  egal(detecterPlateforme({ ua: UA.iphoneInstagram, pointsTactiles: 5 }).os, 'ios', 'Instagram');
});
test('iPad « comme un Mac » : iOS s’il est tactile (version lue dans Version/), sinon ordinateur', () => {
  const ipad = detecterPlateforme({ ua: UA.ipadBureau, pointsTactiles: 5 });
  egal([ipad.os, ipad.versionIos, ipad.safari], ['ios', 18.01, true]);
  egal(detecterPlateforme({ ua: UA.ipadBureau, pointsTactiles: 0 }).os, 'ordinateur', 'Mac');
});
test('ordinateurs : Windows, Linux', () => {
  egal(detecterPlateforme({ ua: UA.windowsChrome }).os, 'ordinateur');
  egal(detecterPlateforme({ ua: UA.linuxFirefox }).os, 'ordinateur');
  egal(detecterPlateforme({}).os, 'ordinateur', 'sans agent');
});

test('navigateurs intégrés : Messenger, Facebook, Instagram, Snapchat, vue web reconnus ; vrais navigateurs ignorés', () => {
  const app = (ua) => { const r = navigateurIntegre({ ua }); return r && `${r.app}/${r.os}`; };
  egal(app(UA.iphoneMessenger), 'messenger/ios');
  egal(app(UA.iphoneFacebook), 'facebook/ios');
  egal(app(UA.androidFacebook), 'facebook/android');
  egal(app(UA.iphoneInstagram), 'instagram/ios');
  egal(app(UA.androidInstagram), 'instagram/android');
  egal(app(UA.iphoneSnapchat), 'snapchat/ios');
  egal(app(UA.androidVueWeb), 'autre/android');
  for (const k of ['iphoneSafari', 'iphoneChrome', 'androidChrome', 'androidFirefox', 'androidSamsung', 'windowsChrome', 'linuxFirefox', 'ipadBureau']) egal(app(UA[k]), null, k);
  egal(navigateurIntegre({ ua: UA.iphoneInstagram, ecranAccueil: true }), null, 'écran d’accueil :');
});
test('navigateur où rouvrir : Safari (iPhone), Chrome (Android), sinon « votre navigateur »', () => {
  egal(['ios', 'android', 'ordinateur'].map(navigateurConseille), ['Safari', 'Chrome', 'votre navigateur']);
});
test('geste de sortie : précis seulement pour Facebook et Instagram (aide officielle), sinon copier le lien', () => {
  const fb = gesteSortie('facebook', 'ios');
  egal(fb.verifie, true);
  egal(/Ouvrir dans un navigateur externe/.test(fb.etapes.join(' ')), true, 'Facebook :');
  const ig = gesteSortie('instagram', 'android');
  egal(ig.verifie, true);
  egal(/Open in external browser/.test(ig.etapes.join(' ')) && /Chrome/.test(ig.etapes.join(' ')), true, 'Instagram :');
  for (const app of ['messenger', 'snapchat', 'tiktok', 'autre']) {
    const g = gesteSortie(app, 'ios');
    egal(g.verifie, false, app);
    egal(/Copier le lien/.test(g.etapes[0]) && /Safari/.test(g.etapes[1]), true, app);
  }
});

test('notifications possibles : iPhone seulement depuis l’écran d’accueil, et iOS 16.4 au moins', () => {
  const ios = (ua, ecranAccueil) => detecterPlateforme({ ua, pointsTactiles: 5, ecranAccueil });
  egal(possibiliteNotifications(ios(UA.iphoneSafari, false), { push: false }), 'ecran-accueil', 'Safari');
  egal(possibiliteNotifications(ios(UA.iphoneChrome, false), { push: false }), 'ecran-accueil', 'Chrome iOS');
  egal(possibiliteNotifications(ios(UA.iphoneSafari, true), { push: true }), 'possible', 'écran d’accueil');
  egal(possibiliteNotifications(ios(UA.iphoneAncien, true), { push: false }), 'mise-a-jour', 'iOS 16.3');
  egal(possibiliteNotifications(ios(UA.iphone164, true), { push: true }), 'possible', 'iOS 16.4');
  egal(possibiliteNotifications(detecterPlateforme({ ua: UA.androidChrome }), { push: true }), 'possible', 'Android');
  egal(possibiliteNotifications(detecterPlateforme({ ua: UA.androidChrome }), { push: false }), 'impossible', 'Android sans push');
  egal(possibiliteNotifications(detecterPlateforme({ ua: UA.windowsChrome }), { push: true }), 'possible', 'ordinateur');
});

test('dernier APK : le fichier isoloir-<version>.apk de la release, sinon rien', () => {
  const rel = { assets: [
    { name: 'notes.txt', browser_download_url: 'https://github.com/x/y/releases/download/v1.7/notes.txt' },
    { name: 'isoloir-1.7.apk', size: 8808038, browser_download_url: 'https://github.com/Thot-boomerang/actu-editions/releases/download/v1.7/isoloir-1.7.apk' },
  ] };
  egal(choisirApk(rel), { url: 'https://github.com/Thot-boomerang/actu-editions/releases/download/v1.7/isoloir-1.7.apk', version: '1.7', taille: '8,4 Mo' });
  egal(choisirApk({ assets: [{ name: 'isoloir-1.7.apk', browser_download_url: 'https://exemple.fr/isoloir-1.7.apk' }] }), null, 'autre site');
  egal(choisirApk({ assets: [{ name: 'app-debug.apk', browser_download_url: 'https://github.com/a/b/app-debug.apk' }] }), null, 'autre nom');
  egal(choisirApk(null), null, 'pas de réponse');
});

// ---------- QR code ----------

test('QR code de l’adresse de la page : 33 × 33 modules, repères aux trois coins', () => {
  const m = qrMatrice('https://thot-boomerang.github.io/isoloir/installer/');
  egal(m.length, 33);
  const repere = (x0, y0) => [0, 1, 2, 3, 4, 5, 6].every((i) => m[y0][x0 + i] && m[y0 + 6][x0 + i] && m[y0 + i][x0] && m[y0 + i][x0 + 6]) && m[y0 + 3][x0 + 3];
  egal([repere(0, 0), repere(26, 0), repere(0, 26)], [true, true, true]);
  egal(m[25][8], true, 'module toujours foncé');
});
test('QR code relu par le décodeur du navigateur (si le navigateur en a un)', async () => {
  if (!('BarcodeDetector' in window)) return 'ignoré : pas de BarcodeDetector';
  const det = new BarcodeDetector({ formats: ['qr_code'] });
  for (const t of ['https://thot-boomerang.github.io/isoloir/installer/', 'http://localhost:8000/web/installer/', 'Isoloir é ✓', 'x'.repeat(200)]) {
    const m = qrMatrice(t); const k = 5; const n = m.length + 8;
    const cv = document.createElement('canvas'); cv.width = n * k; cv.height = n * k;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n * k, n * k); g.fillStyle = '#111';
    m.forEach((l, y) => l.forEach((f, x) => { if (f) g.fillRect((x + 4) * k, (y + 4) * k, k, k); }));
    const lu = await det.detect(cv);
    egal(lu.length ? lu[0].rawValue : null, t, `QR « ${t.slice(0, 30)} »`);
  }
  return null;
});
test('QR code : texte trop long refusé', () => {
  let erreur = null;
  try { qrMatrice('x'.repeat(300)); } catch (e) { erreur = e; }
  egal(Boolean(erreur), true);
});

// ---------- Préférences ----------

test('préférences par défaut : les trois créneaux, 2 infos, quiz', () => {
  egal(normaliserPreferences(null), { creneaux: ['0655', '1155', '1955'], principale_seulement: false, quiz: true });
  egal(normaliserPreferences({ creneaux: ['1955', 'xxx', '0655', '0655'], principale_seulement: 'oui', quiz: false }),
    { creneaux: ['0655', '1955'], principale_seulement: false, quiz: false }, 'nettoyage');
});
test('couper puis rallumer un créneau garde l’ordre de la journée', () => {
  const sansMatin = basculerCreneau(PREFS_DEFAUT, '0655', false);
  egal(sansMatin.creneaux, ['1155', '1955']);
  egal(basculerCreneau(sansMatin, '0655', true).creneaux, ['0655', '1155', '1955']);
  egal(basculerCreneau({ creneaux: [] }, '1955', true).creneaux, ['1955']);
});
test('clé publique : texte brut ou JSON', () => {
  const cle = 'B' + 'A'.repeat(86);
  egal(extraireCle(`${cle}\n`), cle, 'texte');
  egal(extraireCle(JSON.stringify(cle)), cle, 'chaîne JSON');
  egal(extraireCle(JSON.stringify({ cle })), cle, '{ cle }');
  egal(extraireCle(JSON.stringify({ publicKey: cle })), cle, '{ publicKey }');
  let erreur = null;
  try { extraireCle('<html>erreur</html>'); } catch (e) { erreur = e; }
  egal(Boolean(erreur), true, 'page d’erreur');
  egal(cleEnOctets(cle).length, 65, 'clé VAPID = 65 octets');
});
test('adresse du Worker : pas de double « / »', () => {
  egal(urlWorker('https://push.exemple.workers.dev/', '/abonnement'), 'https://push.exemple.workers.dev/abonnement');
  egal(urlWorker('https://push.exemple.workers.dev', '/cle'), 'https://push.exemple.workers.dev/cle');
});
test('corps de /abonnement : l’abonnement (toJSON) et les préférences', () => {
  const sub = { toJSON: () => ({ endpoint: 'https://push.exemple/1', keys: { p256dh: 'p', auth: 'a' } }) };
  egal(corpsAbonnement(sub, { creneaux: ['1955'], principale_seulement: true, quiz: false }), {
    subscription: { endpoint: 'https://push.exemple/1', keys: { p256dh: 'p', auth: 'a' } }, creneaux: ['1955'], principale_seulement: true, quiz: false,
  });
});

// ---------- Envoi des préférences, avec un faux Worker ----------

const CLE_FAUSSE = 'B' + 'A'.repeat(86);
const BASE = 'https://faux-worker.exemple.workers.dev';

function fauxWorker({ panne = false } = {}) {
  const appels = [];
  const f = async (url, init = {}) => {
    appels.push({ url, methode: init.method || 'GET', corps: init.body ? JSON.parse(init.body) : null });
    if (panne) return { ok: false, status: 503, text: async () => '' };
    if (url.endsWith('/cle')) return { ok: true, status: 200, text: async () => JSON.stringify({ cle: CLE_FAUSSE }) };
    return { ok: true, status: 200, text: async () => '{"ok":true}' };
  };
  return { f, appels, set panne(v) { panne = v; } };
}
function fauxPush() {
  const etat = { sub: null, souscriptions: [], desinscrits: 0 };
  const pm = {
    getSubscription: async () => etat.sub,
    subscribe: async (opts) => {
      etat.souscriptions.push(opts);
      etat.sub = {
        endpoint: 'https://push.exemple/abc',
        toJSON: () => ({ endpoint: 'https://push.exemple/abc', expirationTime: null, keys: { p256dh: 'cle', auth: 'secret' } }),
        unsubscribe: async () => { etat.desinscrits += 1; etat.sub = null; return true; },
      };
      return etat.sub;
    },
  };
  return { etat, pushManager: async () => pm };
}
function fauxStockage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}
function monter({ permission = 'granted', panne = false } = {}) {
  const w = fauxWorker({ panne }); const p = fauxPush(); const stockage = fauxStockage(); const memoires = [];
  const c = controleurNotifications({
    base: BASE, f: w.f, pushManager: p.pushManager, demanderPermission: async () => permission, stockage,
    memoriser: async (base, prefs) => { memoires.push(prefs); },
  });
  return { c, w, p, stockage, memoires };
}
const posts = (w, chemin) => w.appels.filter((a) => a.methode === 'POST' && a.url === BASE + chemin);

test('activer : permission, abonnement avec la clé du Worker, puis /abonnement avec les préférences', async () => {
  const { c, w, p, stockage, memoires } = monter();
  egal(await c.activer(), 'actif');
  egal(p.etat.souscriptions.length, 1, 'subscribe');
  egal(p.etat.souscriptions[0].userVisibleOnly, true);
  egal(p.etat.souscriptions[0].applicationServerKey.length, 65, 'clé');
  const envois = posts(w, '/abonnement');
  egal(envois.length, 1);
  egal(envois[0].corps, {
    subscription: { endpoint: 'https://push.exemple/abc', expirationTime: null, keys: { p256dh: 'cle', auth: 'secret' } },
    creneaux: ['0655', '1155', '1955'], principale_seulement: false, quiz: true,
  });
  egal(JSON.parse(stockage.getItem('actu.notifications')).actif, true, 'mémorisé');
  egal(memoires.length, 1, 'copie pour le service worker');
});
test('prolonger : renvoie l’abonnement au plus tous les 15 jours, seulement s’il est actif', async () => {
  const { c, w } = monter();
  const t0 = Date.now();
  egal(await c.prolonger(t0), false, 'pas encore actif');
  await c.activer();
  egal(posts(w, '/abonnement').length, 1);
  egal(await c.prolonger(t0 + 14 * 86400000), false, 'envoyé il y a moins de 15 jours');
  egal(await c.prolonger(t0 + PROLONGER_APRES_MS + 60000), true, 'au-delà de 15 jours');
  egal(posts(w, '/abonnement').length, 2);
  egal(posts(w, '/abonnement')[1].corps.creneaux, ['0655', '1155', '1955'], 'mêmes préférences');
  egal(await c.prolonger(t0 + PROLONGER_APRES_MS + 120000), false, 'pas deux fois de suite');
  // Serveur en panne : l'erreur remonte, la date n'avance pas (nouvel essai à la prochaine visite).
  w.panne = true;
  await rejette(c.prolonger(t0 + 2 * PROLONGER_APRES_MS + 180000), 'panne');
  w.panne = false;
  egal(await c.prolonger(t0 + 2 * PROLONGER_APRES_MS + 240000), true);
});
test('messages d’échec : confirmation impossible (400), serveur saturé (503), autre', () => {
  egal(messageEchec({ statut: 400 }).includes('confirmation'), true);
  egal(messageEchec({ statut: 503 }).includes('demain'), true);
  egal(messageEchec(new Error('réseau')).includes('connexion'), true);
});
test('activer refusé : rien n’est envoyé', async () => {
  const { c, w, p } = monter({ permission: 'denied' });
  egal(await c.activer(), 'refuse');
  egal(p.etat.souscriptions.length, 0);
  egal(posts(w, '/abonnement').length, 0);
  const ignore = monter({ permission: 'default' });
  egal(await ignore.c.activer(), 'ignore', 'fenêtre fermée');
});
test('la clé n’est demandée qu’une fois (préchargement)', async () => {
  const { c, w } = monter();
  await c.prechargerCle();
  await c.activer();
  egal(w.appels.filter((a) => a.url === `${BASE}/cle`).length, 1);
});
test('couper le matin : /abonnement renvoyé sans 0655', async () => {
  const { c, w } = monter();
  await c.activer();
  await c.changer(basculerCreneau(c.prefs, '0655', false));
  const envois = posts(w, '/abonnement');
  egal(envois.length, 2);
  egal(envois[1].corps.creneaux, ['1155', '1955']);
  egal(c.prefs.creneaux, ['1155', '1955'], 'gardé');
});
test('« Seulement la plus importante » et quiz coupé : envoyés au Worker', async () => {
  const { c, w } = monter();
  await c.activer();
  await c.changer({ ...c.prefs, principale_seulement: true });
  await c.changer({ ...c.prefs, quiz: false });
  const dernier = posts(w, '/abonnement').pop().corps;
  egal([dernier.principale_seulement, dernier.quiz, dernier.creneaux], [true, false, ['0655', '1155', '1955']]);
});
test('Worker en panne : le réglage n’est pas gardé', async () => {
  const { c, w } = monter();
  await c.activer();
  w.panne = true;
  await rejette(c.changer(basculerCreneau(c.prefs, '1955', false)), 'changer');
  egal(c.prefs.creneaux, ['0655', '1155', '1955']);
});
test('tout couper : /desabonnement avec l’endpoint, puis unsubscribe()', async () => {
  const { c, w, p, stockage, memoires } = monter();
  await c.activer();
  egal(await c.toutCouper(), true);
  egal(posts(w, '/desabonnement').map((a) => a.corps), [{ endpoint: 'https://push.exemple/abc' }]);
  egal(p.etat.desinscrits, 1, 'unsubscribe');
  egal(c.actif, false);
  egal(JSON.parse(stockage.getItem('actu.notifications')).actif, false);
  egal(memoires.pop(), null, 'copie du service worker effacée');
  egal(await c.verifier(), false, 'plus d’abonnement');
});
test('tout couper sans réseau : coupé quand même sur l’appareil', async () => {
  const { c, w, p } = monter();
  await c.activer();
  w.panne = true;
  egal(await c.toutCouper(), false);
  egal(p.etat.desinscrits, 1);
});
test('réglage alors que le navigateur a perdu l’abonnement : signalé', async () => {
  const { c, p } = monter();
  await c.activer();
  p.etat.sub = null;
  await rejette(c.changer({ ...c.prefs, quiz: false }), 'changer');
  egal(c.actif, false);
});
test('activer une 2e fois réutilise l’abonnement existant', async () => {
  const { c, p, w } = monter();
  await c.activer();
  await c.activer();
  egal(p.etat.souscriptions.length, 1);
  egal(posts(w, '/abonnement').length, 2);
});

// ---------- Les 3 versions (lot 47) ----------

const ids = (o) => o.map((v) => v.id);
const marquees = (o) => o.filter((v) => v.pourCetAppareil).map((v) => v.id);

test('3 versions : Android, iPhone, Web', () => egal(VERSIONS, ['android', 'iphone', 'web']));
test('ordre des versions : celle de l’appareil d’abord, seule marquée « Pour cet appareil », les 3 toujours là', () => {
  const cas = [
    [UA.androidChrome, 5, ['android', 'iphone', 'web']],
    [UA.androidSamsung, 5, ['android', 'iphone', 'web']],
    [UA.iphoneSafari, 5, ['iphone', 'android', 'web']],
    [UA.iphoneInstagram, 5, ['iphone', 'android', 'web']],
    [UA.ipadBureau, 5, ['iphone', 'android', 'web']],
    [UA.ipadBureau, 0, ['web', 'android', 'iphone']], // Mac
    [UA.windowsChrome, 0, ['web', 'android', 'iphone']],
    [UA.linuxFirefox, 0, ['web', 'android', 'iphone']],
  ];
  for (const [ua, pointsTactiles, attendu] of cas) {
    const o = ordreVersions(detecterPlateforme({ ua, pointsTactiles }).os);
    egal(ids(o), attendu, ua.slice(0, 40));
    egal(marquees(o), [attendu[0]], `marquée (${ua.slice(0, 30)})`);
    egal([...ids(o)].sort(), ['android', 'iphone', 'web'], 'les 3 :');
  }
});
test('ordre des versions : ?pour= l’emporte, valeur inconnue ignorée', () => {
  egal(ids(ordreVersions('ordinateur', 'android')), ['android', 'iphone', 'web']);
  egal(ids(ordreVersions('android', 'iphone')), ['iphone', 'android', 'web']);
  egal(ids(ordreVersions('ios', 'web')), ['web', 'android', 'iphone']);
  egal(ids(ordreVersions('ios', 'windows')), ['iphone', 'android', 'web'], 'inconnue :');
  egal(versionPourAppareil('ordinateur'), 'web');
});
test('mention « Version web » : sur ordinateur seulement, jamais depuis l’écran d’accueil', () => {
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.windowsChrome })), true, 'Windows');
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.ipadBureau, pointsTactiles: 0 })), true, 'Mac');
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.androidChrome, pointsTactiles: 5 })), false, 'Android');
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.iphoneSafari, pointsTactiles: 5 })), false, 'iPhone');
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.ipadBureau, pointsTactiles: 5 })), false, 'iPad');
  egal(mentionWebVisible(detecterPlateforme({ ua: UA.windowsChrome, ecranAccueil: true })), false, 'app installée sur ordinateur');
});
test('« Inviter des amis » : le lien de la page d’installation et les 3 versions', () => {
  egal(ADRESSE_INSTALLER, 'https://thot-boomerang.github.io/isoloir/installer');
  const d = donneesInvitation();
  egal(d.url, ADRESSE_INSTALLER);
  for (const mot of ['Android', 'iPhone', 'Web', 'présidentielle 2027', ADRESSE_INSTALLER]) {
    if (!d.text.includes(mot)) throw new Error(`texte sans « ${mot} »`);
  }
  egal(d.text.split('\n').length, 6, 'lignes :');
  egal(d.text.trim().endsWith(ADRESSE_INSTALLER), true, 'le lien à la fin');
});

/** Ouvre la page d'installation dans un cadre (le dernier APK est pris dans sessionStorage : aucun appel à GitHub). */
async function pageInstallation(pour, largeur) {
  sessionStorage.setItem('actu.apk', JSON.stringify({ url: 'https://github.com/Thot-boomerang/actu-editions/releases/download/v1.13/isoloir-1.13.apk', version: '1.13', taille: '9,1 Mo' }));
  const cadre = document.createElement('iframe');
  cadre.style.cssText = `width:${largeur}px;height:900px;border:0;position:absolute;left:-5000px;top:0`;
  cadre.src = `../installer/?pour=${pour}`;
  document.body.appendChild(cadre);
  await new Promise((ok) => { cadre.onload = ok; });
  const doc = cadre.contentDocument;
  for (let i = 0; i < 50 && !doc.querySelector('#qr-code svg'); i++) await new Promise((ok) => setTimeout(ok, 40));
  return { cadre, doc };
}
for (const [pour, largeur, attendu, disposition] of [
  ['android', 390, ['android', 'iphone', 'web'], 'android'],
  ['iphone', 390, ['iphone', 'android', 'web'], 'iphone'],
  ['web', 1100, ['web', 'android', 'iphone'], 'tout'],
]) {
  test(`page d’installation (${pour}, ${largeur} px) : ordre, « Pour cet appareil », onglets sur téléphone, les 3 sur ordinateur`, async () => {
    const { cadre, doc } = await pageInstallation(pour, largeur);
    try {
      const cartes = [...doc.querySelectorAll('.inst-version')];
      egal(cartes.map((c) => c.dataset.version), attendu, 'ordre :');
      egal(cartes.map((c) => !c.querySelector('.inst-pour-ici').hidden), [true, false, false], 'marque :');
      // Ordinateur : les 3 cartes. Téléphone (20/12/2026) : des onglets Android / iPhone / Web en haut, celui de l'appareil
      // choisi ; on voit ses étapes (avec leur bouton), pas les cartes des versions.
      egal(cartes.map((c) => c.getBoundingClientRect().height > 100), pour === 'web' ? [true, true, true] : [false, false, false], 'cartes visibles :');
      const boutons = Object.fromEntries(cartes.map((c) => [c.dataset.version, c.querySelector('.inst-version-btn')]));
      egal(Object.fromEntries(Object.entries(boutons).map(([k, b]) => [k, b.querySelector('strong').textContent])),
        Object.fromEntries(attendu.map((k) => [k, { android: 'Télécharger l’app', iphone: 'Ajouter à l’écran d’accueil', web: 'Ouvrir Isoloir dans le navigateur' }[k]])), 'boutons :');
      egal(boutons.android.href, 'https://github.com/Thot-boomerang/actu-editions/releases/download/v1.13/isoloir-1.13.apk', 'dernier APK :');
      egal(new URL(boutons.web.href).pathname.replace(/\/$/, '').endsWith('/web'), true, 'Web → le site :');
      egal(doc.body.dataset.pour, disposition, 'étapes montrées :');
      egal(doc.querySelectorAll('.inst-etapes > li').length, 8, 'étapes illustrées (4 Android, 4 iPhone) :');
      egal(doc.querySelectorAll('.inst-etapes > li > svg.ill').length, 8, 'chaque étape a son illustration :');
      const pp = doc.querySelector('#android .inst-attention');
      egal(Boolean(pp) && ['Play Protect', 'Plus de détails', 'Installer sans analyser'].every((m) => pp.textContent.includes(m)), true, 'Play Protect : « Plus de détails », puis « Installer sans analyser » :');
      egal(doc.getElementById('inst-integre').hidden, true, 'pas de navigateur intégré : pas d’étape « ouvrir dans Safari » :');
      egal(Boolean(doc.querySelector('.inst-pourquoi')), true, 'la vraie façon d’utiliser Isoloir :');
      egal(Boolean(doc.querySelector('.inst-privee')), true, 'mention vie privée :');
      const qr = doc.querySelector('.inst-qr');
      const titreQr = [...qr.querySelectorAll('.inst-qr-titre > span')].find((x) => x.getBoundingClientRect().width > 0).textContent;
      if (pour === 'web') {
        egal(titreQr, 'Sur ton téléphone, scanne ce code');
        egal(qr.getBoundingClientRect().top < 600, true, 'QR code visible en haut sur ordinateur :');
      } else {
        const choix = doc.querySelector('.inst-choix');
        egal(choix.hidden, false, 'onglets montrés :');
        egal(choix.previousElementSibling.id, 'titre-versions', 'onglets juste sous « 3 versions » :');
        egal([...choix.querySelectorAll('button')].map((b) => [b.dataset.pour, b.getAttribute('aria-pressed')]),
          [['android', String(pour === 'android')], ['iphone', String(pour === 'iphone')], ['web', 'false']], 'onglet choisi :');
        egal(doc.getElementById(pour).getBoundingClientRect().height > 0, true, 'étapes de l’appareil visibles :');
        egal(doc.getElementById(pour === 'android' ? 'iphone' : 'android').getBoundingClientRect().height, 0, 'étapes de l’autre appareil cachées :');
        egal(qr.previousElementSibling.classList.contains('inst-pourquoi'), true, 'QR code en bas sur téléphone :');
        egal(qr.previousElementSibling.previousElementSibling.classList.contains('inst-grille'), true, '« Le mieux… » après les étapes :');
        // Onglet Web : sa seule carte, sans étapes.
        choix.querySelector('[data-pour="web"]').click();
        egal(cartes.map((c) => [c.dataset.version, c.getBoundingClientRect().height > 100]).filter(([, v]) => v).map(([k]) => k), ['web'], 'onglet Web :');
        egal(doc.querySelector('.inst-grille').getBoundingClientRect().height, 0, 'onglet Web, pas d’étapes :');
        // « Ajouter à l'écran d'accueil » montre les étapes Safari.
        boutons.iphone.click();
        egal(doc.body.dataset.pour, 'iphone', 'après « Ajouter à l’écran d’accueil » :');
        egal(doc.getElementById('iphone').getBoundingClientRect().height > 0, true, 'étapes iPhone visibles :');
      }
      egal(doc.documentElement.scrollWidth <= largeur, true, `pas de débordement horizontal (${doc.documentElement.scrollWidth})`);
    } finally { cadre.remove(); }
  });
}

for (const [integre, pour, titre, verifie] of [
  ['messenger', 'iphone', 'Ouvrez cette page dans Safari', false],
  ['instagram', 'android', 'Ouvrez cette page dans Chrome', true],
]) {
  test(`page d’installation dans ${integre} (${pour}) : l’étape « ouvrir dans ${pour === 'iphone' ? 'Safari' : 'Chrome'} » d’abord, « Copier le lien »`, async () => {
    sessionStorage.setItem('actu.apk', JSON.stringify({ url: 'https://example.invalid/isoloir.apk', version: '1.13', taille: '9 Mo' }));
    const cadre = document.createElement('iframe');
    cadre.style.cssText = 'width:390px;height:900px;border:0;position:absolute;left:-5000px;top:0';
    cadre.src = `../installer/?pour=${pour}&integre=${integre}`;
    document.body.appendChild(cadre);
    await new Promise((ok) => { cadre.onload = ok; });
    const doc = cadre.contentDocument;
    for (let i = 0; i < 50 && doc.getElementById('inst-integre').hidden; i++) await new Promise((ok) => setTimeout(ok, 40));
    try {
      const bloc = doc.getElementById('inst-integre');
      egal(bloc.hidden, false, 'bloc montré :');
      egal(doc.getElementById('titre-integre').textContent, titre);
      egal(doc.getElementById('integre-etapes').children.length, 3, 'étapes :');
      egal(doc.getElementById('integre-copier').textContent.trim(), 'Copier le lien');
      egal(/aide officielle/.test(doc.getElementById('integre-source').textContent), verifie, 'source :');
      egal(doc.body.classList.contains('dans-une-app'), true);
      egal(bloc.getBoundingClientRect().top < 400, true, `en haut de la page (${Math.round(bloc.getBoundingClientRect().top)} px) :`);
    } finally { cadre.remove(); }
  });
}

test('aperçu du lien : Open Graph et Twitter sur l’accueil et la page d’installation, image 1200 × 630', async () => {
  for (const page of ['../index.html', '../installer/index.html']) {
    const doc = new DOMParser().parseFromString(await (await fetch(page, { cache: 'no-store' })).text(), 'text/html');
    const meta = (k) => (doc.querySelector(`meta[property="${k}"], meta[name="${k}"]`) || {}).content;
    egal(meta('og:title'), 'Isoloir · la présidentielle 2027 et le monde, expliqués simplement', `${page} og:title`);
    egal(meta('og:description'), 'Gratuit, sur Android, iPhone et le web. Sans pub, sans compte.', `${page} og:description`);
    egal(meta('description'), 'Isoloir · la présidentielle 2027 et le monde, expliqués simplement. Gratuit, sur Android, iPhone et le web.', `${page} description`);
    egal(meta('og:image'), 'https://thot-boomerang.github.io/isoloir/icones/apercu.png', `${page} og:image`);
    egal([meta('og:image:width'), meta('og:image:height'), meta('twitter:card')], ['1200', '630', 'summary_large_image'], page);
    egal(meta('twitter:image'), meta('og:image'), `${page} twitter:image`);
    egal(/^https:\/\/thot-boomerang\.github\.io\/isoloir\//.test(meta('og:url')), true, `${page} og:url`);
  }
  const img = new Image();
  img.src = '../icones/apercu.png';
  await img.decode();
  egal([img.naturalWidth, img.naturalHeight], [1200, 630], 'apercu.png :');
});

// ---------- Lancement ----------

for (const t of tests) {
  try {
    const note = await t.f();
    resultats.push({ nom: t.nom + (typeof note === 'string' ? ` (${note})` : ''), ok: true });
  } catch (e) { resultats.push({ nom: t.nom, ok: false, msg: e.message }); }
}
const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan');
bilan.textContent = ko.length ? `${ko.length} test(s) en échec sur ${resultats.length}` : `${resultats.length} tests, tous verts`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = `${r.ok ? '✓' : '✗'} ${r.nom}${r.ok ? '' : ` — ${r.msg}`}`;
  return li;
}));
window.resultatsTests = resultats;
