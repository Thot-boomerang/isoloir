// Onglet Géopolitique et fiches pays / conflits (avec carte Leaflet).
import { h, md, liste, listeSources, section, dateCourte } from './outils.js';
import * as D from './donnees.js';
import { enTete, libelleEdition, carteArticle, barreRetour, vide, majLe, puceAncre, sousOnglets } from './composants.js';
import { aideInstallation } from './installation.js';

const TYPES = { conflit: 'Conflit', pays: 'Pays', theme: 'Thème' };

// Sous-onglets : un par continent (valeurs `region` du contrat), puis « Monde » et « Positif ».
// Un article ou une fiche sans `region` reconnue va dans « Monde ».
const REGIONS = [
  { id: 'europe', region: 'Europe', libelle: 'Europe', sur: 'l’Europe' },
  { id: 'moyen-orient', region: 'Moyen-Orient', libelle: 'Moyen-Orient', sur: 'le Moyen-Orient' },
  { id: 'afrique', region: 'Afrique', libelle: 'Afrique', sur: 'l’Afrique' },
  { id: 'ameriques', region: 'Amériques', libelle: 'Amériques', sur: 'les Amériques' },
  { id: 'asie', region: 'Asie', libelle: 'Asie', sur: 'l’Asie' },
  { id: 'monde', region: 'Monde', libelle: 'Monde', sur: null },
];
const NB_EDITIONS_POSITIF = 6; // environ trois jours à deux éditions par jour
const regionDe = (x) => (REGIONS.some((r) => r.region === x.region) ? x.region : 'Monde');

export async function vueGeopolitique(sous) {
  const choix = sous || 'europe';
  const reg = REGIONS.find((r) => r.id === choix);
  if (!reg && choix !== 'positif') throw new Error('absent');
  const [ed, index] = await Promise.all([D.derniereEdition(), D.siPossible(D.indexDossiers(), { dossiers: [] })]);
  const dossiers = liste(index.dossiers).filter((d) => d && d.id);
  const dossiersParId = new Map(dossiers.map((d) => [d.id, d]));
  const articles = liste(ed.monde).filter((a) => a && a.id);

  const onglets = [
    ...REGIONS.map((r) => ({ id: r.id, libelle: r.libelle, href: r.id === 'europe' ? '#/geopolitique' : `#/geopolitique/${r.id}`,
      nb: articles.filter((a) => regionDe(a) === r.region).length })),
    { id: 'positif', libelle: 'Positif', href: '#/geopolitique/positif' },
  ];

  let corps;
  if (reg) {
    const arts = articles.filter((a) => regionDe(a) === reg.region);
    const fiches = dossiers.filter((d) => regionDe(d) === reg.region);
    corps = [
      h('section', { class: 'bloc', id: 'articles-monde' },
        h('h2', { class: 'bloc-titre' }, 'Les articles'),
        arts.length ? h('div', { class: 'liste-cartes' }, arts.map((a) => carteArticle(a, { dossiersParId })))
          : vide(reg.sur ? `Pas d’article sur ${reg.sur} dans cette édition.` : 'Pas d’article de portée mondiale dans cette édition.')),
      h('section', { class: 'bloc', id: 'fiches' },
        h('h2', { class: 'bloc-titre' }, 'Fiches pays et conflits'),
        fiches.length ? h('div', { class: 'grille-fiches' }, fiches.map(carteDossier))
          : vide(reg.sur ? `Pas encore de fiche sur ${reg.sur}.` : 'Pas encore de fiche sur un sujet mondial.')),
    ];
  } else {
    corps = await sectionPositif(dossiersParId);
  }

  return h('div', { class: 'page' },
    enTete({ surtitre: 'Monde', titre: 'Géopolitique', pastille: libelleEdition(ed), sombre: true }),
    sousOnglets(onglets, choix, { sombre: true, label: 'Continents' }),
    reg && reg.id === 'europe' ? aideInstallation() : null,
    corps);
}

/** Les bonnes nouvelles (`positif: true`) des éditions récentes, sans doublon, plus récentes d'abord. */
async function sectionPositif(dossiersParId) {
  const eds = await D.siPossible(D.editionsRecentes(NB_EDITIONS_POSITIF), []);
  const vus = new Set();
  const arts = [];
  for (const e of eds) {
    for (const a of [...liste(e.monde), ...liste(e.presidentielle)]) {
      if (!a || a.positif !== true || !a.id || vus.has(a.id)) continue;
      vus.add(a.id);
      arts.push(a);
    }
  }
  arts.sort((x, y) => (Date.parse(y.publie_le) || 0) - (Date.parse(x.publie_le) || 0));
  return h('section', { class: 'bloc', id: 'positif' },
    h('h2', { class: 'bloc-titre' }, 'Bonnes nouvelles'),
    h('p', { class: 'aide' }, 'Actualités positives vérifiées et sourcées, dans les dernières éditions.'),
    arts.length ? h('div', { class: 'liste-cartes' }, arts.map((a) => carteArticle(a, { dossiersParId })))
      : vide('Pas de bonne nouvelle vérifiée dans les dernières éditions.'));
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
