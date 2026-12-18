// Onglet Présidentielle, en trois sous-onglets : L'essentiel (#/), Candidats (#/candidats), L'actu en détail (#/actu).
import { h, icone, liste, sansAccents, dateRelative, LIBELLE_STATUT_PLURIEL, RUBRIQUES } from './outils.js';
import * as D from './donnees.js';
import { enTete, bulle, carteArticle, vide, sousOnglets } from './composants.js';
import { aideInstallation } from './installation.js';
import { carteNotificationsAccueil } from './notifications.js';
import { carteMoyenne, carteAvertissement } from './sondages.js';
import { carteQuizAccueil, lienQuizCandidats } from './quiz.js';
import { carteBoussole } from './boussole.js';
import { AXES } from './candidat.js';
import { carteCompteARebours } from './agenda.js';
import { carteVraiFaux } from './verifications.js';
import { lienMesCandidats, celluleBulle } from './suivi.js';
import { soulignerPage } from './glossaire.js';
import { boutonEcouter, texteLisible } from './ecouter.js';

// Filtres gardés pendant la visite.
const filtre = { statut: 'tous', texte: '' };
const filtreActu = { rubrique: 'tous' };

const SOUS_ONGLETS = [
  { id: 'essentiel', libelle: 'L’essentiel', href: '#/' },
  { id: 'candidats', libelle: 'Candidats', href: '#/candidats' },
  { id: 'actu', libelle: 'L’actu en détail', href: '#/actu' },
];
const NB_TITRES = 4;

export async function vuePresidentielle(ctx, sous = 'essentiel') {
  const [ed, fl, l, index, sond, dossiers, quiz, ag, vraiFaux] = await Promise.all([
    D.derniereEdition(),
    sous === 'essentiel' || sous === 'actu' ? D.filLu() : null,
    D.siPossible(D.latest()),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
    D.siPossible(D.sondages()),
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
    sous === 'candidats' ? lienQuizCandidats() : sous === 'essentiel' ? carteQuizAccueil() : null,
    sous === 'essentiel' ? D.agendaLu() : null,
    sous === 'essentiel' ? carteVraiFaux() : null,
  ]);
  const candidats = liste(index.candidats).filter((c) => c && c.id);
  const parId = new Map(candidats.map((c) => [c.id, c]));
  const dossiersParId = new Map(liste(dossiers.dossiers).map((d) => [d.id, d]));
  const articles = liste(ed.presidentielle).filter((a) => a && a.id);
  // L'actu en détail : les articles gardés (fil.json, 10 par onglet sur 30 jours), sinon ceux de la dernière édition.
  const onglet = (cle, garde) => D.articlesOnglet(fl, cle, { repli: articles.filter(garde), ed, garde: (a) => liste(ed.presidentielle).includes(a) && garde(a), genereLatest: l && l.genere_le });
  const toutes = onglet('presidentielle', () => true);

  let corps;
  if (sous === 'candidats') {
    corps = h('section', { class: 'bloc', id: 'candidats' },
      // Comparer et Boussole : visibles sans défiler (docs/design.md, « Comparer doit se voir »).
      h('div', { class: 'gros-boutons' },
        h('a', { class: 'gros-bouton gros-comparer', href: '#/comparateur' },
          h('span', { class: 'gros-bouton-icone', 'aria-hidden': 'true' }, icone('comparer', 24)),
          h('strong', null, 'Comparer'), h('span', null, 'Qui propose quoi, thème par thème')),
        h('a', { class: 'gros-bouton gros-boussole', href: '#/boussole' },
          h('span', { class: 'gros-bouton-icone', 'aria-hidden': 'true' }, icone('boussole', 24)),
          h('strong', null, 'Boussole'), h('span', null, 'Les programmes proches de vos idées'))),
      h('h2', { class: 'bloc-titre' }, 'Les candidats'),
      candidats.length ? h('a', { class: 'lien-echiquier', href: '#/echiquier' },
        h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('echiquier', 22)),
        h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Échiquier politique'), h('span', null, 'Tous les candidats de gauche à droite')),
        icone('suite', 20)) : null,
      lienMesCandidats(),
      quiz,
      candidats.length ? h('a', { class: 'lien-echiquier lien-casseroles', href: '#/casseroles' },
        h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('casserole', 22)),
        h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Casseroles'), h('span', null, 'Les affaires de chaque candidat, triables par nombre')),
        icone('suite', 20)) : null,
      listeCandidats(candidats, candidatsRecents(ed, ctx.visitePrecedente)));
  } else if (sous === 'actu') {
    const parRubrique = Object.fromEntries(Object.keys(RUBRIQUES).map((r) => [r, onglet(`presidentielle/${r}`, (a) => a.rubrique === r).articles]));
    corps = sectionActu(toutes, parRubrique, dossiersParId);
  } else {
    const essentiel = blocEssentiel(ed);
    if (essentiel) await soulignerPage([...essentiel.querySelectorAll('.essentiel-texte')]);
    corps = [
      aideInstallation(),
      carteCompteARebours(ag),
      essentiel,
      carteComparer(),
      carteBoussole(),
      quiz,
      vraiFaux,
      lienMesCandidats({ accueil: true }),
      carteNotificationsAccueil(),
      h('section', { class: 'bloc', id: 'titres' },
        h('h2', { class: 'bloc-titre' }, 'Les titres du moment'),
        articles.length ? [
          h('ol', { class: 'titres' }, articles.slice(0, NB_TITRES).map(ligneTitre)),
          h('a', { class: 'lien-suite', href: '#/actu' }, toutes.depuisFil ? 'Toute l’actu en détail (les derniers articles)'
            : `Toute l’actu en détail (${articles.length} article${articles.length > 1 ? 's' : ''})`, icone('suite', 18)),
        ] : vide('Pas d’article présidentielle dans cette édition.')),
      h('section', { class: 'bloc', id: 'sondages' },
        h('h2', { class: 'bloc-titre' }, 'Sondages'),
        await carteAvertissement(),
        sond ? carteMoyenne(sond, parId, true) : vide('Les sondages ne sont pas disponibles pour le moment.')),
    ];
  }

  return h('div', { class: 'page' },
    enTete({ surtitre: 'Présidentielle 2027', titre: 'Présidentielle', edition: ed }),
    sousOnglets(SOUS_ONGLETS, sous, { label: 'Rubriques de la présidentielle' }),
    corps);
}

/** Grande carte « Comparer les candidats », juste sous L'essentiel. */
function carteComparer() {
  return h('a', { class: 'carte-entree carte-comparer', href: '#/comparateur' },
    h('span', { class: 'carte-entree-icone', 'aria-hidden': 'true' }, icone('comparer', 26)),
    h('span', { class: 'carte-entree-texte' },
      h('span', { class: 'carte-entree-sur' }, 'Qui propose quoi ?'),
      h('strong', { class: 'carte-entree-titre' }, 'Comparer les candidats'),
      h('span', { class: 'carte-entree-detail' }, 'Thème par thème, ou deux candidats en duel.'),
      h('span', { class: 'carte-entree-themes', 'aria-hidden': 'true' }, AXES.map((a) => h('span', { class: `axe-${a.id}` }, icone(a.icone, 16))))),
    icone('suite', 22));
}

/** Une ligne « titre du moment » : rubrique en couleur et titre, vers l'article. */
function ligneTitre(a) {
  const rub = RUBRIQUES[a.rubrique] ? a.rubrique : 'neutre';
  return h('li', null, h('a', { class: `ligne-titre rub-${rub}`, href: `#/article/${a.id}` },
    h('span', { class: 'etiquette' }, RUBRIQUES[a.rubrique] || 'Actu', a.nouveau === true ? h('span', { class: 'badge-nouveau' }, 'Nouveau') : null),
    h('span', { class: 'ligne-titre-texte' }, a.titre || 'Sans titre'),
    icone('suite', 18)));
}

/**
 * Les articles présidentielle, filtrables par rubrique. `toutes` : `{ articles, depuisFil }` de l'onglet ;
 * `parRubrique` : rubrique → ses articles (avec le fil, chaque rubrique a ses 10 derniers, pas seulement ceux de « Toutes »).
 */
function sectionActu({ articles, depuisFil }, parRubrique, dossiersParId) {
  const rubriques = Object.keys(RUBRIQUES).filter((r) => r !== 'monde' && liste(parRubrique[r]).length);
  if (!rubriques.includes(filtreActu.rubrique)) filtreActu.rubrique = 'tous';
  const zone = h('div', { class: 'liste-cartes' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  const maj = () => {
    const l = filtreActu.rubrique === 'tous' ? articles : liste(parRubrique[filtreActu.rubrique]);
    zone.replaceChildren(...l.map((a) => carteArticle(a, { dossiersParId })));
    compte.textContent = `${l.length} article${l.length > 1 ? 's' : ''}`;
    for (const [r, b] of Object.entries(puces)) b.setAttribute('aria-pressed', String(filtreActu.rubrique === r));
  };
  const barre = rubriques.length > 1 ? h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par rubrique' },
    ['tous', ...rubriques].map((r) => {
      puces[r] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtreActu.rubrique = r; maj(); } },
        r === 'tous' ? 'Toutes' : RUBRIQUES[r],
        h('span', { class: 'puce-nb' }, String(r === 'tous' ? articles.length : liste(parRubrique[r]).length)));
      return puces[r];
    })) : null;
  if (articles.length) maj();
  return h('section', { class: 'bloc', id: 'articles' },
    h('h2', { class: 'bloc-titre' }, depuisFil ? 'Les derniers articles' : 'Les articles de l’édition'),
    depuisFil && articles.length ? h('p', { class: 'aide' }, 'Les 10 plus récents de chaque rubrique, sur 30 jours.') : null,
    articles.length ? [barre, compte, zone]
      : vide(depuisFil ? 'Pas d’article présidentielle ces 30 derniers jours.' : 'Pas d’article présidentielle dans cette édition.'));
}

/** Candidats cités dans un article publié depuis la visite précédente (contour jaune). */
function candidatsRecents(ed, depuis) {
  const s = new Set();
  for (const a of [...liste(ed.presidentielle), ...liste(ed.monde)]) {
    const t = Date.parse(a.publie_le);
    if (!depuis || (t && t > depuis)) liste(a.candidats).forEach((id) => s.add(id));
  }
  return s;
}

function blocEssentiel(ed) {
  const infos = liste(ed.essentiel).filter((i) => i && (i.titre || i.texte));
  if (!infos.length) return null;
  // Date de chaque info : `date` (contrat du 15/12/2026), sinon le `publie_le` de l'article lié, sinon rien.
  const publication = new Map([...liste(ed.presidentielle), ...liste(ed.monde)].filter((a) => a && a.id).map((a) => [a.id, a.publie_le]));
  const cle = 'actu.essentielFerme';
  const det = h('details', { class: 'essentiel' },
    h('summary', null,
      h('span', { class: 'essentiel-titre' }, 'L’essentiel'),
      h('span', { class: 'essentiel-sous' }, `${infos.length} infos pour être à jour`),
      h('span', { class: 'essentiel-chevron', 'aria-hidden': 'true' }, icone('suite', 20))),
    h('ol', { class: 'essentiel-liste' }, infos.map((i, n) => {
      const quand = dateRelative(i.date) ? i.date : (dateRelative(publication.get(i.article_id)) ? publication.get(i.article_id) : null);
      const contenu = [h('span', { class: 'essentiel-num', 'aria-hidden': 'true' }, String(n + 1)),
        h('span', { class: 'essentiel-corps' }, h('strong', null, i.titre || ''),
          quand ? h('time', { class: 'essentiel-date', datetime: quand }, dateRelative(quand)) : null,
          i.texte ? h('span', { class: 'essentiel-texte' }, i.texte) : null)];
      // Avec un article : le titre est le lien et couvre toute la ligne (::after) ; les mots expliqués du texte passent au-dessus.
      if (i.article_id && /^[a-z0-9-]+$/.test(i.article_id)) {
        const titre = contenu[1].firstChild;
        const lien = h('a', { href: `#/article/${i.article_id}`, class: 'essentiel-titre-lien' });
        titre.replaceWith(lien);
        lien.appendChild(titre);
        return h('li', null, h('div', { class: 'essentiel-lien avec-lien' }, contenu, h('span', { class: 'essentiel-lire', 'aria-hidden': 'true' }, 'Lire ', icone('suite', 16))));
      }
      return h('li', null, h('div', { class: 'essentiel-lien' }, contenu));
    })),
    h('div', { class: 'essentiel-ecouter' }, boutonEcouter(() => ['L’essentiel.',
      ...infos.map((i) => `${i.titre || ''}${i.titre && !/[.!?…]$/.test(i.titre) ? '.' : ''} ${texteLisible(i.texte || '')}`)].join(' '))));
  det.open = localStorage.getItem(cle) !== '1';
  det.addEventListener('toggle', () => localStorage.setItem(cle, det.open ? '0' : '1'));
  return det;
}

function listeCandidats(candidats, recents) {
  if (!candidats.length) return vide('La liste des candidats n’est pas disponible pour le moment.');
  const grille = h('div', { class: 'grille-bulles' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  const statuts = ['tous', 'declare', 'pressenti', 'retire'];
  const nb = (s) => (s === 'tous' ? candidats.length : candidats.filter((c) => c.statut === s).length);

  const maj = () => {
    const q = sansAccents(filtre.texte.trim());
    const res = candidats.filter((c) => (filtre.statut === 'tous' || c.statut === filtre.statut)
      && (!q || sansAccents(`${c.nom} ${c.nom_court || ''} ${c.parti || ''}`).includes(q)));
    grille.replaceChildren(...res.map((c) => celluleBulle(c, { recent: recents.has(c.id) })));
    if (!res.length) grille.appendChild(vide('Aucun candidat ne correspond à cette recherche.'));
    compte.textContent = `${res.length} candidat${res.length > 1 ? 's' : ''}`;
    for (const s of statuts) puces[s].setAttribute('aria-pressed', String(filtre.statut === s));
  };

  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Nom ou parti', 'aria-label': 'Chercher un candidat',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  champ.value = filtre.texte;
  champ.addEventListener('input', () => { filtre.texte = champ.value; maj(); });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });

  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, statuts.map((s) => {
    puces[s] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = s; maj(); } },
      s === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[s], h('span', { class: 'puce-nb' }, String(nb(s))));
    return puces[s];
  }));
  maj();
  return h('div', { class: 'candidats' },
    h('label', { class: 'recherche' }, icone('loupe', 20), champ),
    barre, compte, grille,
    h('p', { class: 'legende' }, h('span', { class: 'pastille-jaune', 'aria-hidden': 'true' }), 'Contour jaune : cité dans un article depuis votre dernière visite.'),
    h('p', { class: 'legende' }, h('span', { class: 'legende-etoile', 'aria-hidden': 'true' }, icone('etoile', 14)), 'Étoile : candidats que vous suivez (gardé sur cet appareil).'));
}
