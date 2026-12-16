// Service worker : lecture hors ligne simple.
// - Le site (fichiers ci-dessous) : réseau d'abord (toujours à jour), copie en cache pour le hors-ligne.
// - Les données (raw.githubusercontent.com) : réseau d'abord ; hors ligne, la dernière copie lue.
//   On ne garde que les 2 dernières éditions lues.
// - Leaflet (version fixée) : cache d'abord.
// - Images du dépôt des éditions (photos des candidats `photos/`, images des articles monde `images/`) :
//   la copie gardée d'abord, rafraîchie en arrière-plan ; les 150 dernières seulement.
// Changer VERSION quand la liste SITE change.
const VERSION = 'v13';
const CACHE_SITE = `actu-site-${VERSION}`;
const CACHE_DONNEES = 'actu-donnees';
const CACHE_LEAFLET = 'actu-leaflet-1.9.4';
const CACHE_IMAGES = 'actu-images';
const MAX_IMAGES = 150;
const SITE = [
  './', 'index.html', 'manifest.webmanifest', 'css/site.css',
  'js/app.js', 'js/config.js', 'js/outils.js', 'js/donnees.js', 'js/composants.js', 'js/installation.js',
  'js/presidentielle.js', 'js/sondages.js', 'js/candidat.js', 'js/casseroles.js', 'js/echiquier.js', 'js/comparateur.js', 'js/article.js', 'js/geopolitique.js', 'js/quiz.js',
  'js/carte.js', 'js/image-article.js',
  'js/boussole.js', 'js/boussole-calcul.js',
  'polices/inter_400.woff2', 'polices/inter_500.woff2', 'polices/inter_600.woff2', 'polices/inter_700.woff2',
  'polices/bricolage_grotesque_700.woff2', 'polices/bricolage_grotesque_800.woff2',
  'icones/icone-192.png', 'icones/apple-touch-icon.png',
];
const DELAI_RESEAU = 6000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_SITE).then((c) => c.addAll(SITE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  const gardes = [CACHE_SITE, CACHE_DONNEES, CACHE_LEAFLET, CACHE_IMAGES];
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
  // Le reste (tuiles OpenStreetMap) passe par le cache normal du navigateur.
});

function avecDelai(promesse, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('delai')), ms);
    promesse.then((r) => { clearTimeout(t); ok(r); }, (err) => { clearTimeout(t); ko(err); });
  });
}

async function site(req) {
  const cache = await caches.open(CACHE_SITE);
  try {
    let r = await avecDelai(fetch(req), DELAI_RESEAU);
    // Safari refuse une page servie par le service worker si elle a été redirigée : on la recopie.
    if (r.redirected && req.mode === 'navigate') r = new Response(await r.blob(), { status: r.status, headers: r.headers });
    else if (r.ok && r.type === 'basic') cache.put(req.mode === 'navigate' ? './' : req, r.clone());
    return r;
  } catch (err) {
    const copie = await cache.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true });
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
