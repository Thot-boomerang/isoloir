// Tests de la page d'installation et des notifications du site (lot 30), sans dépendance.
// Le Worker et le PushManager sont remplacés par des faux : rien ne sort de la page.
import { detecterPlateforme, possibiliteNotifications, choisirApk } from '../js/plateforme.js';
import { qrMatrice } from '../js/qr.js';
import {
  normaliserPreferences, basculerCreneau, corpsAbonnement, extraireCle, cleEnOctets, urlWorker, controleurNotifications, PREFS_DEFAUT,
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
  const m = qrMatrice('https://thot-boomerang.github.io/actu-site/installer/');
  egal(m.length, 33);
  const repere = (x0, y0) => [0, 1, 2, 3, 4, 5, 6].every((i) => m[y0][x0 + i] && m[y0 + 6][x0 + i] && m[y0 + i][x0] && m[y0 + i][x0 + 6]) && m[y0 + 3][x0 + 3];
  egal([repere(0, 0), repere(26, 0), repere(0, 26)], [true, true, true]);
  egal(m[25][8], true, 'module toujours foncé');
});
test('QR code relu par le décodeur du navigateur (si le navigateur en a un)', async () => {
  if (!('BarcodeDetector' in window)) return 'ignoré : pas de BarcodeDetector';
  const det = new BarcodeDetector({ formats: ['qr_code'] });
  for (const t of ['https://thot-boomerang.github.io/actu-site/installer/', 'http://localhost:8000/web/installer/', 'Isoloir é ✓', 'x'.repeat(200)]) {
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
