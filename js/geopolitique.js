// Onglet Monde (#/monde, #/monde/<continent>, #/monde/positif ; avant : #/geopolitique…) et fiches pays / conflits (avec carte Leaflet).
import { boutonPartager } from './partager.js';
import { soulignerPage } from './glossaire.js';
import { h, md, liste, listeSources, section, dateCourte } from './outils.js';
import * as D from './donnees.js';
import { enTete, carteArticle, barreRetour, vide, majLe, puceAncre, sousOnglets } from './composants.js';
import { aideInstallation } from './installation.js';
import { chargerLeaflet, coucheOsm, liensAttribution, lireCarteDossier } from './carte.js';

const TYPES = { conflit: 'Conflit', pays: 'Pays', theme: 'Thème' };

// Sous-onglets : « Tout » (par défaut), un par continent (valeurs `region` du contrat), puis « Monde » et « Positif ».
// Un article ou une fiche sans `region` reconnue va dans « Monde ».
const REGIONS = [
  { id: 'europe', region: 'Europe', libelle: 'Europe', sur: 'l’Europe' },
  { id: 'moyen-orient', region: 'Moyen-Orient', libelle: 'Moyen-Orient', sur: 'le Moyen-Orient' },
  { id: 'afrique', region: 'Afrique', libelle: 'Afrique', sur: 'l’Afrique' },
  { id: 'ameriques', region: 'Amériques', libelle: 'Amériques', sur: 'les Amériques' },
  { id: 'asie', region: 'Asie', libelle: 'Asie', sur: 'l’Asie' },
  { id: 'monde', region: 'Monde', libelle: 'Monde', sur: null },
];
const NB_EDITIONS_POSITIF = 6; // sans fil.json : environ deux jours à trois éditions par jour
const regionDe = (x) => (REGIONS.some((r) => r.region === x.region) ? x.region : 'Monde');

export async function vueGeopolitique(sous) {
  const choix = sous || 'tout';
  const reg = REGIONS.find((r) => r.id === choix);
  if (!reg && choix !== 'positif' && choix !== 'tout') throw new Error('absent');
  const [ed, fl, l, index] = await Promise.all([D.derniereEdition(), D.filLu(), D.siPossible(D.latest()),
    D.siPossible(D.indexDossiers(), { dossiers: [] })]);
  const dossiers = liste(index.dossiers).filter((d) => d && d.id);
  const dossiersParId = new Map(dossiers.map((d) => [d.id, d]));
  const articlesEd = liste(ed.monde).filter((a) => a && a.id);
  // Les articles gardés (fil.json, 10 par onglet sur 30 jours), sinon ceux de la dernière édition.
  const onglet = (cle, garde) => D.articlesOnglet(fl, cle, {
    repli: articlesEd.filter(garde), ed, garde: (a) => liste(ed.monde).includes(a) && garde(a), genereLatest: l && l.genere_le,
  });
  const tout = onglet('monde', () => true);
  const parRegion = Object.fromEntries(REGIONS.map((r) => [r.id, onglet(`monde/${r.region}`, (a) => regionDe(a) === r.region)]));
  const periode = tout.depuisFil ? 'ces 30 derniers jours' : 'dans cette édition';

  const onglets = [
    { id: 'tout', libelle: 'Tout', href: '#/monde', nb: tout.articles.length },
    ...REGIONS.map((r) => ({ id: r.id, libelle: r.libelle, href: `#/monde/${r.id}`, nb: parRegion[r.id].articles.length })),
    { id: 'positif', libelle: 'Positif', href: '#/monde/positif' },
  ];

  let corps;
  if (choix === 'tout') {
    corps = [
      blocArticles('L’actu du monde', tout, dossiersParId, `Pas d’article international ${periode}.`),
      h('section', { class: 'bloc', id: 'fiches' },
        h('h2', { class: 'bloc-titre' }, 'Toutes les fiches'),
        dossiers.length ? REGIONS.map((r) => {
          const fiches = dossiers.filter((d) => regionDe(d) === r.region);
          return fiches.length ? h('div', { class: 'groupe-fiches' },
            h('h3', { class: 'sous-titre' }, r.region === 'Monde' ? 'Sujets mondiaux' : r.libelle),
            h('div', { class: 'grille-fiches' }, fiches.map(carteDossier))) : null;
        }) : vide('Pas encore de fiche pays ou conflit.')),
    ];
  } else if (reg) {
    const fiches = dossiers.filter((d) => regionDe(d) === reg.region);
    corps = [
      blocArticles('Les articles', parRegion[reg.id], dossiersParId,
        reg.sur ? `Pas d’article sur ${reg.sur} ${periode}.` : `Pas d’article de portée mondiale ${periode}.`),
      h('section', { class: 'bloc', id: 'fiches' },
        h('h2', { class: 'bloc-titre' }, 'Fiches pays et conflits'),
        fiches.length ? h('div', { class: 'grille-fiches' }, fiches.map(carteDossier))
          : vide(reg.sur ? `Pas encore de fiche sur ${reg.sur}.` : 'Pas encore de fiche sur un sujet mondial.')),
    ];
  } else {
    corps = await sectionPositif(fl, dossiersParId, ed, l);
  }

  return h('div', { class: 'page' },
    enTete({ surtitre: 'Diplomatie et géopolitique', titre: 'Monde', edition: ed, sombre: true }),
    sousOnglets(onglets, choix, { sombre: true, label: 'Continents' }),
    choix === 'tout' ? aideInstallation() : null,
    corps);
}

/** Liste d'articles d'un onglet, avec la photo ou la carte sous le titre. */
function blocArticles(titre, { articles, depuisFil }, dossiersParId, texteVide) {
  return h('section', { class: 'bloc', id: 'articles-monde' },
    h('h2', { class: 'bloc-titre' }, titre),
    depuisFil && articles.length ? h('p', { class: 'aide' }, 'Les 10 plus récents, sur 30 jours.') : null,
    articles.length ? h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a, { dossiersParId, image: true })))
      : vide(texteVide));
}

/** Les bonnes nouvelles (`positif: true`) : celles du fil, sinon celles des éditions récentes, sans doublon, plus récentes d'abord. */
async function sectionPositif(fl, dossiersParId, ed, l) {
  let arts;
  if (fl) {
    arts = D.articlesOnglet(fl, 'positif', { ed, garde: (a) => a.positif === true, genereLatest: l && l.genere_le }).articles;
  } else {
    const eds = await D.siPossible(D.editionsRecentes(NB_EDITIONS_POSITIF), []);
    const vus = new Set();
    arts = [];
    for (const e of eds) {
      for (const a of [...liste(e.monde), ...liste(e.presidentielle)]) {
        if (!a || a.positif !== true || !a.id || vus.has(a.id)) continue;
        vus.add(a.id);
        arts.push(a);
      }
    }
    arts.sort((x, y) => (Date.parse(y.publie_le) || 0) - (Date.parse(x.publie_le) || 0));
  }
  return h('section', { class: 'bloc', id: 'positif' },
    h('h2', { class: 'bloc-titre' }, 'Bonnes nouvelles'),
    h('p', { class: 'aide' }, fl ? 'Actualités positives vérifiées et sourcées : les 10 plus récentes, sur 30 jours.'
      : 'Actualités positives vérifiées et sourcées, dans les dernières éditions.'),
    arts.length ? h('div', { class: 'liste-cartes' }, arts.map((a) => carteArticle(a, { dossiersParId, image: true })))
      : vide(fl ? 'Pas de bonne nouvelle vérifiée ces 30 derniers jours.' : 'Pas de bonne nouvelle vérifiée dans les dernières éditions.'));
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

  await soulignerPage(sections);
  return h('div', { class: 'page fiche-dossier' },
    barreRetour('Monde', 'monde', true),
    h('header', { class: 'entete-dossier' },
      h('p', { class: 'etiquette' }, [d.region, TYPES[d.type]].filter(Boolean).join(' · '), d.chaud ? h('span', { class: 'badge-chaud' }, 'En ce moment') : null),
      h('h1', { class: 'titre-page' }, d.titre || d.id),
      boutonPartager('dossier', d.id, `${d.titre || d.id} : la fiche`, { sombre: true })),
    h('div', { class: 'contenu' },
      ancres.length > 1 ? h('nav', { class: 'puces-ancres', 'aria-label': 'Sections de la fiche' }, ancres.map(([i, l]) => puceAncre(l, i))) : null,
      sections.length ? sections : vide('Cette fiche est encore vide.'),
      majLe(d.mis_a_jour)));
}

// ---------- Carte ----------

function blocCarte(carte) {
  const lue = lireCarteDossier(carte);
  if (!lue) return null;
  const { centre, zoom, points } = lue;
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
    coucheOsm(L).addTo(map);
    map.attributionControl.setPrefix(false);
    if (L.Browser.mobile) map.once('click', () => { map.dragging.enable(); aide.textContent = 'Carte déplaçable. Pincez pour zoomer.'; });
    else aide.textContent = 'Glissez pour déplacer la carte ; boutons + et − pour zoomer.';
    points.forEach((p, i) => {
      const icon = L.divIcon({ className: 'repere-carte', html: String(i + 1), iconSize: [28, 28], iconAnchor: [14, 14] });
      const bulleInfo = h('div', { class: 'popup' }, h('strong', null, p.nom || `Point ${i + 1}`), p.note ? h('p', null, p.note) : null);
      L.marker([p.lat, p.lon], { icon, title: p.nom || '', keyboard: true }).addTo(map).bindPopup(bulleInfo);
    });
    liensAttribution(zone);
  }).catch(() => {
    zone.replaceChildren(h('p', { class: 'carte-attente' }, 'Carte indisponible (hors ligne ?). Les lieux sont listés ci-dessous.'));
    aide.remove();
  }));

  return h('section', { class: 'bloc', id: 'd-carte' },
    h('h2', { class: 'bloc-titre' }, 'Carte'),
    zone, aide, legende);
}
