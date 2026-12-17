// Cartes Leaflet partagées : fiches pays / conflits (geopolitique.js) et image des articles monde (image-article.js).
import { h, liste } from './outils.js';

const LEAFLET = {
  js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
  css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
};
let promesseLeaflet = null;

/** Charge Leaflet une seule fois (feuille de style comprise, pour que les tuiles soient bien placées dès le départ). */
export function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!promesseLeaflet) {
    promesseLeaflet = new Promise((ok, ko) => {
      const lien = h('link', { rel: 'stylesheet', href: LEAFLET.css, integrity: LEAFLET.cssSri, crossorigin: 'anonymous' });
      const css = new Promise((fin) => { lien.addEventListener('load', fin); lien.addEventListener('error', fin); });
      document.head.appendChild(lien);
      const s = h('script', { src: LEAFLET.js, integrity: LEAFLET.jsSri, crossorigin: 'anonymous' });
      s.addEventListener('load', () => css.then(() => ok(window.L)));
      s.addEventListener('error', () => { promesseLeaflet = null; s.remove(); lien.remove(); ko(new Error('leaflet')); });
      document.head.appendChild(s);
    });
  }
  return promesseLeaflet;
}

export const nombre = (x) => typeof x === 'number' && isFinite(x);

// Fond OpenStreetMap France (« osmfr ») : noms des pays, mers et grandes villes en français.
// Conditions d'usage (openstreetmap.fr/usage) : site public et sans but lucratif, trafic modéré, attribution visible
// dans un coin de la carte avec un lien vers osm.org/copyright. Les tuiles exigent un sous-domaine a, b ou c
// (tile.openstreetmap.fr sans sous-domaine répond 404). HTTPS, CORS ouvert ; à ajouter à « img-src » dans index.html.
export const TUILES = 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png';
export const LIEN_COPYRIGHT = 'https://www.openstreetmap.org/copyright';
const LIEN_OSMFR = 'https://www.openstreetmap.fr/';

/**
 * Fond OSM France. `lien` : faux dans une carte d'article (déjà un lien) : la mention garde des liens
 * sans balise <a> imbriquée (voir liensAttribution).
 */
export function coucheOsm(L, { lien = true } = {}) {
  const a = (href, texte) => (lien ? `<a href="${href}">${texte}</a>` : `<span class="lien-attribution" role="link" tabindex="0" data-href="${href}">${texte}</span>`);
  return L.tileLayer(TUILES, {
    subdomains: 'abc',
    maxZoom: 19,
    attribution: `© ${a(LIEN_COPYRIGHT, 'contributeurs d’OpenStreetMap')} · fond ${a(LIEN_OSMFR, 'OSM France')}`,
  });
}

/**
 * Liens de l'attribution : nouvel onglet, sans transmettre la page d'origine.
 * Dans une carte d'article, les « liens » sont des <span> : les toucher ouvre la page sans ouvrir l'article.
 */
export function liensAttribution(zone) {
  zone.querySelectorAll('.leaflet-control-attribution a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  zone.querySelectorAll('.leaflet-control-attribution .lien-attribution').forEach((s) => {
    const ouvrir = (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.open(s.dataset.href, '_blank', 'noopener,noreferrer');
    };
    s.addEventListener('click', ouvrir);
    s.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') ouvrir(e); });
  });
}

/** Le champ `carte` d'une fiche : centre (sinon le premier point), zoom (5 par défaut), points valides. Null sans centre. */
export function lireCarteDossier(carte) {
  if (!carte || typeof carte !== 'object') return null;
  const points = liste(carte.points).filter((p) => p && nombre(p.lat) && nombre(p.lon));
  const c = carte.centre;
  const centre = Array.isArray(c) && nombre(c[0]) && nombre(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180 ? [c[0], c[1]]
    : (points[0] ? [points[0].lat, points[0].lon] : null);
  if (!centre) return null;
  const zoom = nombre(carte.zoom) ? Math.min(18, Math.max(1, carte.zoom)) : 5;
  return { centre, zoom, points };
}
