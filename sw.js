// Service worker : lecture hors ligne simple.
// - Le site (fichiers ci-dessous) : réseau d'abord (toujours à jour), copie en cache pour le hors-ligne.
// - Les données (raw.githubusercontent.com) : réseau d'abord ; hors ligne, la dernière copie lue.
//   On ne garde que les 2 dernières éditions lues. agenda.json, glossaire.json et verifications.json (18/12/2026) sont
//   lus au calme dès l'ouverture du site (js/app.js) : leur copie sert hors ligne (calendrier, mots expliqués, Vrai ou faux).
// - Leaflet (version fixée) : cache d'abord.
// - Images du dépôt des éditions (photos des candidats `photos/`, images des articles monde `images/`) :
//   la copie gardée d'abord, rafraîchie en arrière-plan ; les 150 dernières seulement.
// - Notifications (Web Push, lot 30) : affichage (`push`), ouverture du site au toucher (`notificationclick`),
//   réabonnement automatique si le navigateur change l'abonnement (`pushsubscriptionchange`).
// - Statistiques anonymes (js/stats.js) : le service worker ne s'en mêle pas (POST vers le Worker, jamais mis en cache).
// Changer VERSION quand la liste SITE change.
const VERSION = 'v46'; // même valeur que VERSION_SITE dans js/config.js
const CACHE_SITE = `actu-site-${VERSION}`;
const CACHE_DONNEES = 'actu-donnees';
const CACHE_LEAFLET = 'actu-leaflet-1.9.4';
const CACHE_IMAGES = 'actu-images';
const CACHE_REGLAGES = 'actu-reglages'; // réglages des notifications (écrits par js/notifications.js)
const MAX_IMAGES = 150;
const SITE = [
  './', 'index.html', 'manifest.webmanifest', 'css/site.css',
  'js/app.js', 'js/navigation.js', 'js/config.js', 'js/outils.js', 'js/donnees.js', 'js/composants.js', 'js/installation.js',
  'js/presidentielle.js', 'js/journal.js', 'js/sondages.js', 'js/candidat.js', 'js/casseroles.js', 'js/echiquier.js', 'js/comparateur.js', 'js/article.js', 'js/geopolitique.js', 'js/quiz.js',
  'js/carte.js', 'js/image-article.js', 'js/grand-format.js', 'js/loupe.js',
  'js/agenda.js', 'js/glossaire.js', 'js/verifications.js', 'js/suivi.js', 'js/ecouter.js', 'js/partager.js', 'js/image-partage.js', 'js/story.js',
  'js/boussole.js', 'js/boussole-calcul.js', 'js/partage-test.js', 'js/profil-calcul.js', 'js/liees.js',
  'js/plateforme.js', 'js/notifications.js', 'js/stats.js', 'js/qr.js', 'js/installer.js', 'installer/',
  'polices/inter_400.woff2', 'polices/inter_500.woff2', 'polices/inter_600.woff2', 'polices/inter_700.woff2',
  'polices/bricolage_grotesque_700.woff2', 'polices/bricolage_grotesque_800.woff2',
  'icones/icone-192.png', 'icones/apple-touch-icon.png', 'icones/qr-installer.svg',
];
const DELAI_RESEAU = 6000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_SITE).then((c) => c.addAll(SITE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  const gardes = [CACHE_SITE, CACHE_DONNEES, CACHE_LEAFLET, CACHE_IMAGES, CACHE_REGLAGES];
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k.startsWith('actu-') && !gardes.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.destination === 'image') {
    if (url.origin === 'https://raw.githubusercontent.com' && /\/(photos|images)\/[^/]+$/.test(url.pathname)) e.respondWith(image(req, e));
    return; // autres images (Wikimedia pour d'anciennes photos, tuiles) : cache normal du navigateur
  }
  if (url.origin === 'https://raw.githubusercontent.com' || (url.origin === location.origin && url.pathname.includes('/docs/exemples/'))) {
    e.respondWith(donnees(req, url));
  } else if (url.origin === 'https://unpkg.com' && url.pathname.startsWith('/leaflet@1.9.4/')) {
    e.respondWith(cacheDAbord(req, CACHE_LEAFLET));
  } else if (url.origin === location.origin) {
    e.respondWith(site(req));
  }
  // Le reste (tuiles OpenStreetMap France) passe par le cache normal du navigateur.
});

function avecDelai(promesse, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('delai')), ms);
    promesse.then((r) => { clearTimeout(t); ok(r); }, (err) => { clearTimeout(t); ko(err); });
  });
}

/** Clé de cache d'une page : l'accueil du site ('./') ou la page d'installation ('installer/'). */
function clePage(req) {
  if (req.mode !== 'navigate') return req;
  return /\/installer\/?(index\.html)?$/.test(new URL(req.url).pathname) ? 'installer/' : './';
}

async function site(req) {
  const cache = await caches.open(CACHE_SITE);
  const cle = clePage(req);
  try {
    let r = await avecDelai(fetch(req), DELAI_RESEAU);
    // Safari refuse une page servie par le service worker si elle a été redirigée : on la recopie.
    if (r.redirected && req.mode === 'navigate') r = new Response(await r.blob(), { status: r.status, headers: r.headers });
    else if (r.ok && r.type === 'basic') cache.put(cle, r.clone());
    return r;
  } catch (err) {
    const copie = await cache.match(cle, { ignoreSearch: true });
    if (copie) return copie;
    throw err;
  }
}

async function donnees(req, url) {
  const cache = await caches.open(CACHE_DONNEES);
  try {
    const r = await avecDelai(fetch(req), DELAI_RESEAU);
    if (r.ok) {
      await cache.put(req, r.clone());
      if (/\/editions\/\d{4}-\d{2}-\d{2}\/\d{4}\.json$/.test(url.pathname)) await garderDernieresEditions(cache, 2);
    }
    return r;
  } catch (err) {
    const copie = await cache.match(req);
    if (!copie) throw err;
    // Signale à la page qu'elle lit une copie (bandeau « Hors ligne »).
    const entetes = new Headers(copie.headers);
    entetes.set('x-actu-cache', 'hors-ligne');
    return new Response(copie.body, { status: copie.status, statusText: copie.statusText, headers: entetes });
  }
}

async function garderDernieresEditions(cache, n) {
  const eds = (await cache.keys()).filter((r) => /\/editions\/\d{4}-\d{2}-\d{2}\/\d{4}\.json$/.test(r.url));
  eds.sort((a, b) => (a.url < b.url ? 1 : -1));
  await Promise.all(eds.slice(n).map((r) => cache.delete(r)));
}

/** Copie gardée d'abord (lecture hors ligne), rafraîchie en arrière-plan ; sans copie, le réseau. */
async function image(req, e) {
  const cache = await caches.open(CACHE_IMAGES);
  const copie = await cache.match(req.url);
  // Requête CORS (le dépôt répond « Access-Control-Allow-Origin: * ») : une réponse lisible, sans copie opaque.
  const reseau = fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(async (r) => {
    if (r.ok) {
      await cache.put(req.url, r.clone());
      const cles = await cache.keys();
      await Promise.all(cles.slice(0, Math.max(0, cles.length - MAX_IMAGES)).map((k) => cache.delete(k)));
    }
    return r;
  });
  if (copie) {
    e.waitUntil(reseau.catch(() => null));
    return copie;
  }
  return reseau.catch(() => fetch(req));
}

async function cacheDAbord(req, nom) {
  const cache = await caches.open(nom);
  const copie = await cache.match(req);
  if (copie) return copie;
  const r = await fetch(req);
  if (r.ok) cache.put(req, r.clone());
  return r;
}

// ---------- Notifications (Web Push) ----------
// Message envoyé par le Worker (dossier push/) : JSON { titre, texte, url, tag }.

/** Adresse à ouvrir : seulement une page de ce site ; sinon l'accueil. */
function adresseSure(url) {
  const racine = self.registration.scope;
  try {
    const u = new URL(url || './', racine);
    return u.href.startsWith(racine) ? u.href : racine;
  } catch {
    return racine;
  }
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { texte: e.data ? e.data.text() : '' }; }
  const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const options = {
    body: texte(d.texte, 300),
    icon: new URL('icones/icone-192.png', self.registration.scope).href,
    badge: new URL('icones/badge-96.png', self.registration.scope).href,
    lang: 'fr',
    data: { url: adresseSure(d.url) },
  };
  // Même `tag` : la nouvelle notification remplace l'ancienne au lieu de s'empiler.
  const tag = texte(d.tag, 100);
  if (tag) { options.tag = tag; options.renotify = true; }
  e.waitUntil(self.registration.showNotification(texte(d.titre, 100) || 'Isoloir', options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = adresseSure(e.notification.data && e.notification.data.url);
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const site = fenetres.find((c) => c.url.startsWith(self.registration.scope));
    if (site) {
      // Site déjà ouvert : on le montre, puis on va à la bonne page.
      await site.focus().catch(() => null);
      if (site.url === url) return;
      const r = 'navigate' in site ? await site.navigate(url).catch(() => null) : null;
      if (!r) site.postMessage({ type: 'ouvrir', url }); // page pas encore contrôlée : elle change d'adresse elle-même
      return;
    }
    await self.clients.openWindow(url);
  })());
});

/** Clé publique : texte brut ou JSON (même lecture que js/notifications.js). */
function extraireCle(texte) {
  let t = String(texte).trim();
  if (t.startsWith('{') || t.startsWith('"')) {
    const j = JSON.parse(t);
    t = typeof j === 'string' ? j : (j.cle || j.cle_publique || j.publicKey || j.key || '');
  }
  const s = t.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// Le navigateur a renouvelé (ou perdu) l'abonnement : on se réabonne avec les mêmes réglages.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const copie = await (await caches.open(CACHE_REGLAGES)).match('notifications.json');
    if (!copie) return; // notifications coupées
    const { base, prefs } = await copie.json();
    if (!base || !prefs) return;
    const url = (chemin) => `${String(base).replace(/\/+$/, '')}${chemin}`;
    const poster = (chemin, corps) => fetch(url(chemin), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    let sub = e.newSubscription || null;
    if (!sub) {
      let cle = e.oldSubscription && e.oldSubscription.options ? e.oldSubscription.options.applicationServerKey : null;
      if (!cle) cle = extraireCle(await (await fetch(url('/cle'))).text());
      sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
    }
    if (e.oldSubscription && e.oldSubscription.endpoint !== sub.endpoint) await poster('/desabonnement', { endpoint: e.oldSubscription.endpoint }).catch(() => null);
    await poster('/abonnement', { subscription: sub.toJSON(), creneaux: prefs.creneaux, principale_seulement: prefs.principale_seulement, quiz: prefs.quiz });
  })());
});
