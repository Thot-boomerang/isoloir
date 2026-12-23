// Image sous le titre des articles monde (contrat, « Image d'un article », 16/12/2026) :
// - photo : copie JPEG dans le dépôt des éditions (`images/<id>.jpg`), légende, crédit et licence dessous ;
// - carte : petite carte OpenStreetMap avec un point sur le lieu ;
// - absente : carte du premier dossier lié, sans point ; sans dossier, rien.
// Si la photo ne se charge pas, la carte du premier dossier lié la remplace (sinon le bloc disparaît).
// En 16:9, la place est réservée avant le chargement : rien ne saute dans la page.
import { h, liste, idValide, lienExterne } from './outils.js';
import * as D from './donnees.js';
import { chargerLeaflet, coucheOsm, liensAttribution, lireCarteDossier, nombre } from './carte.js';

const URL_COPIE = /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[\w.-]+\/images\/[\w.-]+\.jpe?g$/i;
const ZOOM_DEFAUT = 5;

const texte = (x, max = 300) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : '');

/**
 * Adresse de photo acceptée : la copie du dépôt des éditions (raw.githubusercontent.com/…/images/…jpg).
 * `local` (test `?exemples` sur localhost seulement) : accepte aussi une image servie par le site lui-même.
 */
export function urlPhotoSure(url, { local = D.etat.exemples } = {}) {
  if (typeof url !== 'string') return null;
  if (URL_COPIE.test(url)) return url;
  if (local) {
    try {
      const u = new URL(url, location.href);
      if (u.origin === location.origin && /\.(jpe?g|png|webp)$/i.test(u.pathname)) return u.href;
    } catch { /* adresse illisible */ }
  }
  return null;
}

const URL_VISUEL = /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[\w.-]+\/images\/[\w.-]+\.png$/i;
/** Adresse d'une carte ou d'un graphique du Grand format : même dossier `images/` que les photos, en PNG (ou en JPEG). */
export const urlVisuelSure = (url, options) => (typeof url === 'string' && URL_VISUEL.test(url) ? url : urlPhotoSure(url, options));

/**
 * Une photo du contrat vérifiée : `{ type, src, legende, credit, licence, page, cadrage }`, ou null (adresse refusée).
 * Sert aux articles monde et au Grand format (`legendeMax` : 220 caractères).
 */
export function lirePhoto(im, { local, legendeMax = 160 } = {}) {
  if (!im || typeof im !== 'object' || im.type !== 'photo') return null;
  const src = urlPhotoSure(im.url, local === undefined ? undefined : { local });
  if (!src) return null;
  return {
    type: 'photo', src, legende: texte(im.legende, legendeMax), credit: texte(im.credit), licence: texte(im.licence, 40),
    page: typeof im.page === 'string' && /^https:\/\/\S+$/i.test(im.page) ? im.page : null,
    // Cadrage vertical (contrat, 22/12/2026) : 0 = en haut, 1 = en bas, 0,5 par défaut.
    cadrage: nombre(im.cadrage) && im.cadrage >= 0 && im.cadrage <= 1 ? im.cadrage : 0.5,
  };
}

/** L'<img> d'une photo vérifiée, à poser dans un cadre 16:9 (`.image-cadre`), recadrée autour du point utile. */
export function imgPhoto(photo, { alt = photo.legende, chargement = 'lazy' } = {}) {
  const img = h('img', {
    src: photo.src, alt, loading: chargement, decoding: 'async', referrerpolicy: 'no-referrer', width: '800', height: '450',
  });
  // Recadrage en 16:9 autour du point utile : garde la tête d'un portrait au lieu de la couper.
  img.style.objectPosition = `50% ${Math.round(photo.cadrage * 100)}%`;
  return img;
}

/** Légende puis « crédit · licence » d'une photo, ou null. `lien` : le crédit mène à la page de la photo. */
export function legendePhoto(photo, { lien = true } = {}) {
  // La licence d'un seul tenant (« CC BY-SA 2.0 » ne se coupe pas).
  const credit = [photo.credit, photo.credit && photo.licence ? ' · ' : null, photo.licence ? h('span', { class: 'image-licence' }, photo.licence) : null].filter(Boolean);
  if (!photo.legende && !credit.length) return null;
  return h('figcaption', { class: 'image-legende' },
    photo.legende ? h('span', { class: 'image-legende-texte' }, photo.legende) : null,
    credit.length ? h('span', { class: 'image-credit' }, lien && photo.page ? lienExterne(photo.page, ...credit) : credit) : null);
}

/**
 * Ce qu'il faut afficher sous le titre d'un article (sans rien dessiner) :
 * `{ type: 'photo', src, legende, credit, licence, page, repli }`, `{ type: 'carte', lieu, centre, zoom }`,
 * `{ type: 'dossier', id }` ou `null`. `repli` (photo) : le dossier dont la carte remplace une photo qui ne charge pas.
 */
export function lireImage(a, options) {
  if (!a || typeof a !== 'object' || a.rubrique !== 'monde') return null;
  const did = liste(a.dossiers).find(idValide);
  const repli = did ? { type: 'dossier', id: did } : null;
  const im = a.image;
  if (im && typeof im === 'object') {
    if (im.type === 'photo') {
      const photo = lirePhoto(im, options);
      if (photo) return { ...photo, repli };
    } else if (im.type === 'carte' && nombre(im.lat) && nombre(im.lon) && Math.abs(im.lat) <= 90 && Math.abs(im.lon) <= 180) {
      const zoom = nombre(im.zoom) ? Math.min(10, Math.max(2, Math.round(im.zoom))) : ZOOM_DEFAUT;
      return { type: 'carte', lieu: texte(im.lieu, 80), centre: [im.lat, im.lon], zoom };
    }
  }
  return repli;
}

/**
 * Le bloc image d'un article, ou null. `dansCarte` : la carte d'article est déjà un lien, donc le crédit
 * y reste du texte ; le lien vers la page Commons est sur l'article.
 */
export function imageArticle(a, { dansCarte = false, local } = {}) {
  const choix = lireImage(a, local === undefined ? undefined : { local });
  if (!choix) return null;
  const cadre = h('div', { class: 'image-cadre' });
  const fig = h('figure', { class: 'image-article' + (dansCarte ? ' dans-carte' : '') }, cadre);
  if (choix.type === 'photo') {
    const img = imgPhoto(choix);
    const legende = legendePhoto(choix, { lien: !dansCarte });
    img.addEventListener('error', () => {
      if (legende) legende.remove();
      if (choix.repli) carteDossier(fig, cadre, choix.repli.id, dansCarte);
      else fig.remove();
    }, { once: true });
    cadre.append(img);
    if (legende) fig.append(legende);
  } else if (choix.type === 'carte') {
    poserCarte(cadre, { centre: choix.centre, zoom: choix.zoom, point: true, lieu: choix.lieu, lien: !dansCarte });
  } else {
    carteDossier(fig, cadre, choix.id, dansCarte);
  }
  return fig;
}

/** Carte du dossier lié, lue quand le bloc approche de l'écran ; sans carte lisible, le bloc disparaît. */
function carteDossier(fig, cadre, id, dansCarte) {
  cadre.replaceChildren();
  cadre.classList.add('image-carte');
  quandVisible(cadre, () => D.dossier(id).then((d) => {
    const c = lireCarteDossier(d && d.carte);
    if (!c) { fig.remove(); return; }
    poserCarte(cadre, { centre: c.centre, zoom: c.zoom, point: false, lieu: '', titre: texte(d.titre, 80), lien: !dansCarte }, true);
  }).catch(() => fig.remove()));
}

/** Petite carte fixe (ni glisser ni zoomer : un toucher ouvre l'article). `toutDeSuite` : déjà visible. */
function poserCarte(cadre, { centre, zoom, point, lieu, titre, lien }, toutDeSuite = false) {
  cadre.classList.add('image-carte');
  cadre.setAttribute('role', 'img');
  cadre.setAttribute('aria-label', lieu ? `Carte : ${lieu}` : titre ? `Carte : ${titre}` : 'Carte');
  const zone = h('div', { class: 'image-carte-fond' });
  cadre.replaceChildren(zone, lieu ? h('span', { class: 'image-lieu', 'aria-hidden': 'true' }, lieu) : null);
  const dessiner = () => chargerLeaflet().then((L) => {
    if (!zone.isConnected || zone.classList.contains('leaflet-container')) return;
    const map = L.map(zone, {
      center: centre, zoom, zoomControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false,
      boxZoom: false, keyboard: false, tap: false, zoomSnap: 0, fadeAnimation: false,
    });
    coucheOsm(L, { lien }).addTo(map);
    map.attributionControl.setPrefix(false);
    if (point) {
      L.marker(centre, { icon: L.divIcon({ className: 'point-lieu', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false, keyboard: false }).addTo(map);
    }
    liensAttribution(zone);
  }).catch(() => {
    cadre.classList.add('indisponible');
    if (!lieu) zone.append(h('span', { class: 'image-attente' }, 'Carte indisponible hors ligne'));
  });
  if (toutDeSuite) dessiner(); else quandVisible(cadre, dessiner);
}

/** Lance `f` une fois quand l'élément approche de l'écran (une liste d'articles ne charge que les cartes vues). */
function quandVisible(el, f) {
  if (!('IntersectionObserver' in window)) { requestAnimationFrame(f); return; }
  const io = new IntersectionObserver((entrees) => {
    if (entrees.some((e) => e.isIntersecting)) { io.disconnect(); f(); }
  }, { rootMargin: '300px 0px' });
  requestAnimationFrame(() => io.observe(el));
}
