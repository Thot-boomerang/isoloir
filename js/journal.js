// La une de l'accueil sur ordinateur (24/12/2026) : manchette, La Une avec sa photo, colonne Présidentielle, En bref,
// rangée Monde, suite de la présidentielle. Tout est caché sous 1000 px par css/site.css (l'accueil du téléphone reste
// à 3 blocs) et les photos, en chargement différé, n'y sont pas téléchargées.
import { h, icone, liste, dateRelative, dateTampon, misAJour, RUBRIQUES } from './outils.js';
import { bulle } from './composants.js';
import { imageArticle, lireImage } from './image-article.js';
import { compteARebours, dateLongue, jourParis, libelleJours } from './agenda.js';
import { lienReglages } from './notifications.js';
import { ADRESSE_JOURNAL } from './config.js';

const JOUR_MS = 24 * 3600 * 1000;
const dateDe = (a) => Date.parse(a.publie_le) || 0;
const aUnePhoto = (a) => { const im = lireImage(a); return !!im && im.type === 'photo'; };

/**
 * L'article à la une d'une liste : parmi ceux des 24 dernières heures (comptées depuis le plus récent), le plus important
 * (`importance` du contrat, 1 = majeur), puis le plus récent. Même règle pour tous les candidats. `avecPhoto` : un article
 * avec photo passe avant un article sans. Null si la liste est vide.
 */
export function choisirUne(articles, { avecPhoto = false } = {}) {
  const l = liste(articles).filter((a) => a && a.id && a.titre);
  const dernier = Math.max(0, ...l.map(dateDe));
  const photo = (a) => (avecPhoto && aUnePhoto(a) ? 0 : 1);
  const rang = (a) => (Number.isInteger(a.importance) ? a.importance : 3);
  return l.filter((a) => dateDe(a) >= dernier - JOUR_MS)
    .sort((x, y) => photo(x) - photo(y) || rang(x) - rang(y) || dateDe(y) - dateDe(x))[0] || null;
}

/**
 * Répartit les articles dans la page, chacun une seule fois : `{ une, bonne, politique, monde, bref, suite }`.
 * `une` : le monde avec photo, sinon la présidentielle. `politique` : le plus important, puis les 2 plus récents.
 */
export function mettreEnPage({ monde = [], presidentielle = [], positif = [] } = {}) {
  const pris = new Set();
  const libres = (l) => liste(l).filter((a) => a && a.id && a.titre && !pris.has(a.id));
  const prendre = (l, n) => { const r = libres(l).slice(0, n); r.forEach((a) => pris.add(a.id)); return r; };
  const une = choisirUne(monde, { avecPhoto: true }) || choisirUne(presidentielle);
  if (une) pris.add(une.id);
  const [bonne = null] = prendre(positif, 1);
  const tete = choisirUne(libres(presidentielle));
  if (tete) pris.add(tete.id);
  const politique = tete ? [tete, ...prendre(presidentielle, 2)] : [];
  const rangeeMonde = prendre(monde, 4);
  const bref = prendre([...liste(monde), ...liste(presidentielle)].sort((x, y) => dateDe(y) - dateDe(x)), 6);
  return { une, bonne, politique, monde: rangeeMonde, bref, suite: prendre(presidentielle, 4) };
}

/** Le bandeau du titre : la date et l'heure de mise à jour, « Isoloir », le compte à rebours. */
export function manchette(ed, ag, maintenant = new Date()) {
  const jour = dateLongue(jourParis(maintenant)).replace(/^./, (c) => c.toUpperCase());
  const maj = ed && misAJour(ed.publie_le, maintenant);
  const c = compteARebours(ag, maintenant);
  return h('header', { class: 'manchette' },
    h('div', { class: 'manchette-oreille' }, h('strong', null, jour), maj ? h('span', null, maj.replace(/^./, (x) => x.toUpperCase())) : null,
      h('a', { class: 'manchette-pdf', href: ADRESSE_JOURNAL, download: '' }, icone('telecharger', 18), 'L’hebdo à télécharger (PDF)')),
    h('div', { class: 'manchette-centre' },
      h('h1', { class: 'manchette-titre' }, 'Isoloir'),
      h('p', { class: 'manchette-devise' }, 'La présidentielle et le monde, expliqués simplement')),
    h('div', { class: 'manchette-oreille droite' },
      c ? h('a', { class: 'manchette-compte', href: '#/agenda' },
        h('strong', null, libelleJours(c.jours)),
        h('span', null, c.jours ? `avant le ${c.tour} tour, ${dateLongue(c.date, false).replace(/ \d{4}$/, '')}` : `${c.tour} tour de la présidentielle`)) : null,
      lienReglages()));
}

/** Le journal PDF, sur téléphone et ordinateur (L'essentiel). */
export const carteJournalPdf = () => h('a', { class: 'lien-echiquier lien-journal', href: ADRESSE_JOURNAL, download: '' },
  h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('telecharger', 22)),
  h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Le journal de la semaine'), h('span', null, 'L’hebdo en PDF, à lire ou à imprimer')),
  icone('suite', 20));

const rubrique = (a) => RUBRIQUES[a.rubrique] || 'Actu';
const lieu = (a) => (a.rubrique === 'monde' && a.region && a.region !== 'Monde' ? a.region : rubrique(a));

/** Un article de la une. `photo` : sa photo si elle existe (jamais une carte) ; `parId` : les visages des candidats cités. */
function article(a, { classe = '', photo = false, chapo = true, niveau = 'h3', parId = null, surtitre = lieu(a) } = {}) {
  const cites = parId ? liste(a.candidats).map((id) => parId.get(id)).filter(Boolean).slice(0, 3) : [];
  const quand = dateRelative(a.publie_le);
  return h('a', { class: `j-article ${classe}`.trim(), href: `#/article/${a.id}` },
    photo && aUnePhoto(a) ? imageArticle(a, { dansCarte: true }) : null,
    h('p', { class: 'j-surtitre' }, surtitre),
    h(niveau, { class: 'j-titre' }, a.titre),
    chapo && a.chapo ? h('p', { class: 'j-chapo' }, a.chapo) : null,
    cites.length ? h('span', { class: 'j-visages' }, cites.map((c) => bulle(c, { taille: 'petite', lien: false }))) : null,
    quand ? h('time', { class: 'j-date', datetime: a.publie_le }, quand) : null);
}

const tete = (id, titre, href, lien) => h('div', { class: 'j-tete' },
  h('h2', { id }, titre), href ? h('a', { href }, lien, icone('suite', 16)) : null);

/**
 * Les blocs de la une : `{ journal, suite }`, null si vides. `suite` est à part : elle partage sa rangée avec le Debunk.
 */
export function blocsJournal(articles, parId) {
  const p = mettreEnPage(articles);
  if (!p.une) return { journal: null, suite: null };
  const journal = h('section', { class: 'journal', 'aria-label': 'La une' },
    h('div', { class: 'j-haut' + (p.politique.length ? '' : ' sans-politique') + (p.bref.length ? '' : ' sans-bref') },
      h('div', { class: 'j-une' }, article(p.une, { classe: 'principal', photo: true, niveau: 'h2', surtitre: `À la une · ${lieu(p.une)}` }),
        p.bonne ? h('div', { class: 'j-bonne' }, article(p.bonne, { photo: true, surtitre: 'La bonne nouvelle' })) : null),
      p.politique.length ? h('section', { class: 'j-colonne j-politique', 'aria-labelledby': 'j-politique' },
        tete('j-politique', 'Présidentielle', '#/essentiel', 'Tout lire'),
        p.politique.map((a, n) => article(a, { classe: n ? '' : 'fort', parId: n ? null : parId, chapo: !n }))) : null,
      p.bref.length ? h('section', { class: 'j-colonne j-bref', 'aria-labelledby': 'j-bref' },
        tete('j-bref', 'En bref'),
        h('ul', { class: 'j-breves' }, p.bref.map((a) => h('li', null, h('a', { href: `#/article/${a.id}` },
          h('time', { datetime: a.publie_le }, dateTampon(a.publie_le)), h('span', null, a.titre)))))) : null),
    p.monde.length ? h('section', { class: 'j-monde', 'aria-labelledby': 'j-monde' },
      tete('j-monde', 'Monde', '#/monde', 'Toute l’actu du monde'),
      h('div', { class: 'j-rangee' }, p.monde.map((a) => article(a, { photo: true })))) : null);
  const suite = p.suite.length ? h('section', { class: 'j-suite', 'aria-labelledby': 'j-suite' },
    tete('j-suite', 'La campagne', '#/actu', 'Toute l’actu en détail'),
    h('div', { class: 'j-deux' }, p.suite.map((a) => article(a)))) : null;
  return { journal, suite };
}
