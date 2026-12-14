// Onglet Géopolitique et fiches pays / conflits (avec carte Leaflet).
import { h, md, liste, listeSources, section, dateCourte } from './outils.js';
import * as D from './donnees.js';
import { enTete, libelleEdition, carteArticle, barreRetour, vide, majLe, puceAncre } from './composants.js';
import { aideInstallation } from './installation.js';

const TYPES = { conflit: 'Conflit', pays: 'Pays', theme: 'Thème' };

export async function vueGeopolitique() {
  const [ed, index] = await Promise.all([D.derniereEdition(), D.siPossible(D.indexDossiers(), { dossiers: [] })]);
  const dossiers = liste(index.dossiers).filter((d) => d && d.id);
  const dossiersParId = new Map(dossiers.map((d) => [d.id, d]));
  const articles = liste(ed.monde);

  // Regroupe les fiches par région, dans l'ordre d'apparition de l'index.
  const regions = new Map();
  for (const d of dossiers) {
    const r = d.region || 'Autres';
    if (!regions.has(r)) regions.set(r, []);
    regions.get(r).push(d);
  }

  return h('div', { class: 'page' },
    enTete({ surtitre: 'Monde', titre: 'Géopolitique', pastille: libelleEdition(ed), sombre: true }),
    aideInstallation(),
    h('nav', { class: 'puces-ancres', 'aria-label': 'Aller à' }, puceAncre('Articles', 'articles-monde'), puceAncre('Fiches pays et conflits', 'fiches')),
    h('section', { class: 'bloc', id: 'articles-monde' },
      h('h2', { class: 'bloc-titre' }, 'Les articles'),
      articles.length ? h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a, { dossiersParId })))
        : vide('Pas d’article monde dans cette édition.')),
    h('section', { class: 'bloc', id: 'fiches' },
      h('h2', { class: 'bloc-titre' }, 'Fiches pays et conflits'),
      regions.size ? [...regions].map(([r, ds]) => h('div', { class: 'region' },
        h('h3', { class: 'region-titre' }, r),
        h('div', { class: 'grille-fiches' }, ds.map(carteDossier))))
        : vide('Aucune fiche pour le moment.')));
}

function carteDossier(d) {
  return h('a', { class: 'carte-dossier', href: `#/dossier/${d.id}` },
    h('p', { class: 'etiquette' }, TYPES[d.type] || 'Fiche', d.chaud ? h('span', { class: 'badge-chaud' }, 'En ce moment') : null),
    h('span', { class: 'carte-titre' }, d.titre || d.id));
}

export async function vueDossier({ id }) {
  const [d, ed] = await Promise.all([D.dossier(id), D.siPossible(D.derniereEdition())]);
  const articles = ed ? [...liste(ed.monde), ...liste(ed.presidentielle)].filter((a) => liste(a.dossiers).includes(d.id)) : [];
  const acteurs = liste(d.acteurs).filter((a) => a && a.nom);
  const chrono = liste(d.chronologie).filter((e) => e && e.evenement);
  const enjeux = liste(d.enjeux).filter((e) => e && (e.titre || e.texte));

  const sections = [
    section('En bref', md(d.en_bref), { id: 'd-bref' }),
    blocCarte(d.carte),
    section('Contexte', md(d.contexte), { id: 'd-contexte' }),
    section('Acteurs', acteurs.length ? h('ul', { class: 'liste-simple' }, acteurs.map((a) => h('li', null,
      h('h3', { class: 'sous-titre' }, a.nom), a.role ? h('p', { class: 'gris' }, a.role) : null, a.position ? md(a.position) : null))) : null, { id: 'd-acteurs' }),
    section('Chronologie', chrono.length ? h('ol', { class: 'frise chrono' }, chrono.map((e) => h('li', null,
      h('span', { class: 'frise-dates' }, dateCourte(e.date)), h('span', { class: 'frise-texte' }, e.evenement)))) : null, { id: 'd-chrono' }),
    section('Enjeux', enjeux.length ? h('ul', { class: 'liste-simple' }, enjeux.map((e) => h('li', null,
      e.titre ? h('h3', { class: 'sous-titre' }, e.titre) : null, md(e.texte)))) : null, { id: 'd-enjeux' }),
    section('Pour aller plus loin', listeSources(d.pour_aller_plus_loin), { id: 'd-sources' }),
    section('Dans l’actu', articles.length ? h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a))) : null, { id: 'd-actu' }),
  ].filter(Boolean);
  const ancres = [['d-carte', 'Carte'], ['d-contexte', 'Contexte'], ['d-acteurs', 'Acteurs'], ['d-chrono', 'Chronologie'], ['d-enjeux', 'Enjeux'], ['d-sources', 'Sources']]
    .filter(([i]) => sections.some((s) => s.id === i));

  return h('div', { class: 'page fiche-dossier' },
    barreRetour('Géopolitique', 'geopolitique', true),
    h('header', { class: 'entete-dossier' },
      h('p', { class: 'etiquette' }, [d.region, TYPES[d.type]].filter(Boolean).join(' · '), d.chaud ? h('span', { class: 'badge-chaud' }, 'En ce moment') : null),
      h('h1', { class: 'titre-page' }, d.titre || d.id)),
    h('div', { class: 'contenu' },
      ancres.length > 1 ? h('nav', { class: 'puces-ancres', 'aria-label': 'Sections de la fiche' }, ancres.map(([i, l]) => puceAncre(l, i))) : null,
      sections.length ? sections : vide('Cette fiche est encore vide.'),
      majLe(d.mis_a_jour)));
}

// ---------- Carte ----------

const LEAFLET = {
  js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
  css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
};
let promesseLeaflet = null;

function chargerLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!promesseLeaflet) {
    promesseLeaflet = new Promise((ok, ko) => {
      document.head.appendChild(h('link', { rel: 'stylesheet', href: LEAFLET.css, integrity: LEAFLET.cssSri, crossorigin: 'anonymous' }));
      const s = h('script', { src: LEAFLET.js, integrity: LEAFLET.jsSri, crossorigin: 'anonymous' });
      s.addEventListener('load', () => ok(window.L));
      s.addEventListener('error', () => { promesseLeaflet = null; s.remove(); ko(new Error('leaflet')); });
      document.head.appendChild(s);
    });
  }
  return promesseLeaflet;
}

const nombre = (x) => typeof x === 'number' && isFinite(x);

function blocCarte(carte) {
  if (!carte || typeof carte !== 'object') return null;
  const points = liste(carte.points).filter((p) => p && nombre(p.lat) && nombre(p.lon));
  const centre = Array.isArray(carte.centre) && nombre(carte.centre[0]) && nombre(carte.centre[1]) ? carte.centre : (points[0] ? [points[0].lat, points[0].lon] : null);
  if (!centre) return null;
  const zoom = nombre(carte.zoom) ? Math.min(18, Math.max(1, carte.zoom)) : 5;
  const zone = h('div', { class: 'carte-geo', role: 'region', 'aria-label': 'Carte' }, h('p', { class: 'carte-attente' }, 'Chargement de la carte…'));
  const aide = h('p', { class: 'carte-aide' }, 'Touchez la carte pour la déplacer.');
  const legende = points.length ? h('ol', { class: 'reperes' }, points.map((p, i) => h('li', null,
    h('span', { class: 'repere-num', 'aria-hidden': 'true' }, String(i + 1)),
    h('span', null, h('strong', null, p.nom || `Point ${i + 1}`), p.note ? h('span', { class: 'gris' }, ' — ', p.note) : null)))) : null;

  // La carte est créée une fois le bloc dans la page (Leaflet a besoin de ses dimensions).
  requestAnimationFrame(() => chargerLeaflet().then((L) => {
    if (!zone.isConnected) return;
    zone.replaceChildren();
    const map = L.map(zone, { center: centre, zoom, scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    map.attributionControl.setPrefix(false);
    if (L.Browser.mobile) map.once('click', () => { map.dragging.enable(); aide.textContent = 'Carte déplaçable. Pincez pour zoomer.'; });
    else aide.textContent = 'Glissez pour déplacer la carte ; boutons + et − pour zoomer.';
    points.forEach((p, i) => {
      const icon = L.divIcon({ className: 'repere-carte', html: String(i + 1), iconSize: [28, 28], iconAnchor: [14, 14] });
      const bulleInfo = h('div', { class: 'popup' }, h('strong', null, p.nom || `Point ${i + 1}`), p.note ? h('p', null, p.note) : null);
      L.marker([p.lat, p.lon], { icon, title: p.nom || '', keyboard: true }).addTo(map).bindPopup(bulleInfo);
    });
    // Liens de l'attribution : nouvel onglet, sans transmettre la page d'origine.
    zone.querySelectorAll('.leaflet-control-attribution a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  }).catch(() => {
    zone.replaceChildren(h('p', { class: 'carte-attente' }, 'Carte indisponible (hors ligne ?). Les lieux sont listés ci-dessous.'));
    aide.remove();
  }));

  return h('section', { class: 'bloc', id: 'd-carte' },
    h('h2', { class: 'bloc-titre' }, 'Carte'),
    zone, aide, legende);
}
