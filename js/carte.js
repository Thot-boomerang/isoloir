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

/** Fond OpenStreetMap. `lien` : faux dans une carte d'article (déjà un lien) : la mention reste, sans lien imbriqué. */
export function coucheOsm(L, { lien = true } = {}) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: lien ? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' : '© OpenStreetMap',
  });
}

/** Liens de l'attribution : nouvel onglet, sans transmettre la page d'origine. */
export function liensAttribution(zone) {
  zone.querySelectorAll('.leaflet-control-attribution a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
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
