// Trois onglets du bas (comme l'app) : Accueil (#/), Candidats (#/candidats) et L'essentiel (#/essentiel, avec
// L'actu en détail sous le brief ; #/actu y mène directement). Monde : js/geopolitique.js ; Debunk : js/verifications.js.
// Accueil allégé à 3 blocs (lot 47, comme l'app 1.15) : le test « Quel candidat est le plus proche de vous ? » (en bas une
// fois fait), les 3 infos du jour en une phrase, un Debunk. Le reste a sa place ailleurs : compte à rebours en tête de
// L'essentiel, Comparer, quiz, Mes candidats et sondages dans Candidats, notifications par la cloche, articles dans L'essentiel.
import { h, icone, liste, dateRelative, normaliserRecherche, filtrerCandidats, LIBELLE_STATUT_PLURIEL, RUBRIQUES } from './outils.js';
import * as D from './donnees.js';
import { enTete, bulle, carteArticle, vide } from './composants.js';
import { aideInstallation } from './installation.js';
import { carteMoyenne, carteAvertissement } from './sondages.js';
import { lienQuizCandidats } from './quiz.js';
import { carteTestAccueil, etatTest } from './boussole.js';
import { carteCompteARebours } from './agenda.js';
import { carteDebunkAccueil } from './verifications.js';
import { lienMesCandidats, celluleBulle } from './suivi.js';
import { soulignerPage } from './glossaire.js';
import { boutonEcouter, texteLisible } from './ecouter.js';
import { lireLiees, placerRemplacants } from './liees.js';
import { imageArticle, lireImage } from './image-article.js';
import { carteGrandFormatAccueil, ongletsEssentiel } from './grand-format.js';

// Filtres gardés pendant la visite.
const filtre = { statut: 'tous', texte: '' };
const filtreActu = { rubrique: 'tous' };

const NB_INFOS = 3;

/** Onglet Accueil (#/) : le test, les 3 infos du jour, un Debunk. */
export const vueAccueil = (ctx) => vuePresidentielle(ctx, 'accueil');
/** Onglet Candidats (#/candidats) : recherche, Comparer et le test, sondages, échiquier, casseroles, la liste. */
export const vueCandidats = (ctx) => vuePresidentielle(ctx, 'candidats');
/** Onglet L'essentiel (#/essentiel) : le compte à rebours, le brief de la dernière édition, puis L'actu en détail. */
export const vueEssentiel = (ctx) => vuePresidentielle(ctx, 'essentiel');

/**
 * `sous` : 'accueil', 'candidats' ou 'essentiel' ('actu' : même page que 'essentiel', l'adresse #/actu y mène).
 */
export async function vuePresidentielle(ctx, sous = 'accueil') {
  if (sous === 'actu') sous = 'essentiel';
  const [ed, fl, l, index, sond, dossiers, quiz, ag, vraiFaux, grandFormat, grandsFormats] = await Promise.all([
    D.derniereEdition(),
    sous === 'accueil' || sous === 'essentiel' ? D.filLu() : null,
    D.siPossible(D.latest()),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
    sous === 'candidats' ? D.siPossible(D.sondages()) : null,
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
    sous === 'candidats' ? lienQuizCandidats() : null,
    sous === 'essentiel' ? D.agendaLu() : null,
    sous === 'accueil' ? carteDebunkAccueil() : null,
    sous === 'accueil' ? carteGrandFormatAccueil() : null,
    sous === 'essentiel' ? D.grandsFormatsLus() : null,
  ]);
  const candidats = liste(index.candidats).filter((c) => c && c.id);
  const parId = new Map(candidats.map((c) => [c.id, c]));
  const groupes = lireLiees({ ...index, candidats }); // candidatures liées (« un seul des deux sera candidat »)
  const dossiersParId = new Map(liste(dossiers.dossiers).map((d) => [d.id, d]));
  const articles = liste(ed.presidentielle).filter((a) => a && a.id);
  // L'actu en détail : les articles gardés (fil.json, les 10 plus récents par onglet), sinon ceux de la dernière édition.
  const onglet = (cle, garde) => D.articlesOnglet(fl, cle, { repli: articles.filter(garde), ed, garde: (a) => liste(ed.presidentielle).includes(a) && garde(a), genereLatest: l && l.genere_le });
  const toutes = onglet('presidentielle', () => true);

  let corps;
  if (sous === 'candidats') {
    const recents = candidatsRecents(ed, ctx.visitePrecedente);
    // Pendant une recherche, seuls les résultats s'affichent (comme l'app 1.12) : le reste de l'onglet est masqué.
    const reste = h('div', { class: 'candidats-reste' },
      // Comparer et le test : visibles sans défiler (docs/design.md, « Comparer doit se voir »).
      h('div', { class: 'gros-boutons' },
        h('a', { class: 'gros-bouton gros-comparer', href: '#/comparateur' },
          h('span', { class: 'gros-bouton-icone', 'aria-hidden': 'true' }, icone('comparer', 24)),
          h('strong', null, 'Comparer'), h('span', null, 'Qui propose quoi, thème par thème')),
        h('a', { class: 'gros-bouton gros-boussole', href: '#/boussole' },
          h('span', { class: 'gros-bouton-icone', 'aria-hidden': 'true' }, icone('boussole', 24)),
          h('strong', null, 'Le test'), h('span', null, 'Quel candidat est le plus proche de vous ?'))),
      h('h2', { class: 'bloc-titre' }, 'Les candidats'),
      candidats.length ? h('a', { class: 'lien-echiquier', href: '#/echiquier' },
        h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('echiquier', 22)),
        h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Échiquier politique'), h('span', null, 'Tous les candidats de gauche à droite')),
        icone('suite', 20)) : null,
      lienMesCandidats(),
      quiz,
      // Sondages : dans l'onglet Candidats, comme dans l'app (moyenne du 1er tour, vers #/sondages et le guide).
      h('section', { class: 'bloc', id: 'sondages' },
        h('h2', { class: 'bloc-titre' }, 'Sondages'),
        await carteAvertissement(),
        sond ? carteMoyenne(sond, parId, true) : vide('Les sondages ne sont pas disponibles pour le moment.')),
      candidats.length ? h('a', { class: 'lien-echiquier lien-casseroles', href: '#/casseroles' },
        h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('casserole', 22)),
        h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Casseroles'), h('span', null, 'Les affaires de chaque candidat, triables par nombre')),
        icone('suite', 20)) : null,
      listeCandidats(candidats, recents, groupes));
    corps = h('section', { class: 'bloc', id: 'candidats' }, candidats.length ? blocRecherche(candidats, recents, reste, groupes) : null, reste);
  } else if (sous === 'essentiel') {
    // Le brief toujours ouvert, puis L'actu en détail (articles de la présidentielle, filtrables par rubrique).
    const brief = blocEssentiel(ed, { toujoursOuvert: true });
    if (brief) await soulignerPage([...brief.querySelectorAll('.essentiel-texte')]);
    const parRubrique = Object.fromEntries(Object.keys(RUBRIQUES).map((r) => [r, onglet(`presidentielle/${r}`, (a) => a.rubrique === r).articles]));
    corps = [
      carteCompteARebours(ag),
      brief || h('section', { class: 'bloc' }, vide('Pas d’essentiel dans cette édition.')),
      sectionActu(toutes, parRubrique, dossiersParId),
    ];
  } else {
    // 1. Le test (en haut tant qu'il n'est pas fait), 2. les 3 infos du jour, 3. un Debunk ; le test fait passe en bas.
    // Sous le premier bloc, la carte « Grand format de la semaine » s'il y en a un de moins de 7 jours, pas encore ouvert.
    // Test renouvelé depuis (contrat, « Test renouvelé ») : il remonte en haut jusqu'à ce qu'il soit refait.
    const { etat: etatDuTest, aRefaire } = etatTest();
    const fait = etatDuTest === 'fait' && !aRefaire;
    const test = carteTestAccueil(parId, groupes);
    const monde = D.articlesOnglet(fl, 'monde', { repli: liste(ed.monde), ed, garde: (a) => liste(ed.monde).includes(a), genereLatest: l && l.genere_le });
    const une = blocALaUne(choisirUne(monde.articles, { avecPhoto: true }), choisirUne(toutes.articles));
    corps = [
      aideInstallation(),
      ...(fait ? [une, blocInfosDuJour(ed, articles), grandFormat] : [test, une, grandFormat, blocInfosDuJour(ed, articles)]),
      vraiFaux,
      fait ? test : null,
    ];
  }

  const titres = { accueil: 'Présidentielle', candidats: 'Candidats', essentiel: 'L’essentiel' };
  return h('div', { class: 'page page-' + sous },
    enTete({ surtitre: sous === 'essentiel' ? 'La dernière édition' : 'Présidentielle 2027', titre: titres[sous], edition: ed }),
    sous === 'essentiel' ? ongletsEssentiel(grandsFormats, 'essentiel') : null,
    corps);
}

const JOUR_MS = 24 * 3600 * 1000;

/**
 * L'article à la une d'une liste : parmi ceux des 24 dernières heures (comptées depuis le plus récent), le plus important
 * (`importance` du contrat, 1 = majeur), puis le plus récent. Même règle pour tous les candidats. `avecPhoto` : un article
 * avec photo passe avant un article sans. Null si la liste est vide.
 */
export function choisirUne(articles, { avecPhoto = false } = {}) {
  const date = (a) => Date.parse(a.publie_le) || 0;
  const l = liste(articles).filter((a) => a && a.id && a.titre);
  const dernier = Math.max(0, ...l.map(date));
  const photo = (a) => { const im = avecPhoto ? lireImage(a) : null; return im && im.type === 'photo' ? 0 : 1; };
  const rang = (a) => (Number.isInteger(a.importance) ? a.importance : 3);
  return l.filter((a) => date(a) >= dernier - JOUR_MS)
    .sort((x, y) => photo(x) - photo(y) || rang(x) - rang(y) || date(y) - date(x))[0] || null;
}

/**
 * « À la une » : un article monde avec sa photo, un article de la présidentielle à côté. Ordinateur seulement
 * (cachée sous 1000 px par css/site.css : l'accueil du téléphone reste à 3 blocs, et la photo n'y est pas chargée).
 */
function blocALaUne(monde, politique) {
  if (!monde && !politique) return null;
  const carte = (a, nom, image) => h('a', { class: `une-carte ${image ? 'une-monde' : 'une-politique'} rub-${RUBRIQUES[a.rubrique] ? a.rubrique : 'neutre'}`, href: `#/article/${a.id}` },
    image,
    h('div', { class: 'une-texte' },
      h('p', { class: 'etiquette' }, nom, dateRelative(a.publie_le) ? h('time', { class: 'une-date', datetime: a.publie_le }, dateRelative(a.publie_le)) : null),
      h('h3', { class: 'une-titre' }, a.titre),
      a.chapo ? h('p', { class: 'une-chapo' }, a.chapo) : null,
      h('span', { class: 'une-lire', 'aria-hidden': 'true' }, 'Lire l’article', icone('suite', 18))));
  return h('section', { class: 'bloc a-la-une' + (monde && politique ? '' : ' seule'), 'aria-labelledby': 'titre-une' },
    h('h2', { class: 'bloc-titre', id: 'titre-une' }, 'À la une'),
    h('div', { class: 'une-grille' },
      monde ? carte(monde, 'Monde', imageArticle(monde, { dansCarte: true })) : null,
      politique ? carte(politique, 'Présidentielle', null) : null));
}

/**
 * Les 3 infos du jour, une phrase chacune (le titre de chaque info de L'essentiel, vers son article), puis « Voir plus »
 * vers l'onglet L'essentiel. Sans essentiel dans l'édition : les titres des 3 derniers articles.
 */
function blocInfosDuJour(ed, articles) {
  const infos = liste(ed.essentiel).filter((i) => i && (i.titre || i.texte)).slice(0, NB_INFOS)
    .map((i) => ({ texte: i.titre || i.texte, href: i.article_id && /^[a-z0-9-]+$/.test(i.article_id) ? `#/article/${i.article_id}` : '#/essentiel' }));
  const lignes = infos.length ? infos : articles.slice(0, NB_INFOS).map((a) => ({ texte: a.titre || 'Sans titre', href: `#/article/${a.id}` }));
  return h('section', { class: 'bloc infos-jour', id: 'infos-jour', 'aria-labelledby': 'titre-infos-jour' },
    h('h2', { class: 'bloc-titre', id: 'titre-infos-jour' }, lignes.length === NB_INFOS ? `Les ${NB_INFOS} infos du jour` : 'Les infos du jour'),
    lignes.length
      ? h('ol', { class: 'infos-jour-liste' }, lignes.map((l, n) => h('li', null, h('a', { class: 'info-jour', href: l.href },
        h('span', { class: 'info-jour-num', 'aria-hidden': 'true' }, String(n + 1)),
        h('span', { class: 'info-jour-texte' }, l.texte),
        icone('suite', 18)))))
      : vide('Pas d’info dans cette édition.'),
    h('a', { class: 'lien-suite voir-plus', href: '#/essentiel' }, 'Voir plus', h('span', { class: 'cache-visuel' }, ' : L’essentiel et toute l’actu'), icone('suite', 18)));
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
    h('h2', { class: 'bloc-titre' }, 'L’actu en détail'),
    articles.length ? h('p', { class: 'aide' }, depuisFil ? 'Les derniers articles de la présidentielle : les 10 plus récents de chaque rubrique.'
      : 'Les articles de la présidentielle dans cette édition.') : null,
    articles.length ? [barre, compte, zone]
      : vide(depuisFil ? 'Pas encore d’article présidentielle.' : 'Pas d’article présidentielle dans cette édition.'));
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

/** `toujoursOuvert` : onglet L'essentiel, le brief est déplié (sur l'accueil, il garde l'état choisi). */
function blocEssentiel(ed, { toujoursOuvert = false } = {}) {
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
  if (toujoursOuvert) { det.open = true; return det; }
  let ferme = false;
  try { ferme = localStorage.getItem(cle) === '1'; } catch { /* stockage indisponible */ }
  det.open = !ferme;
  det.addEventListener('toggle', () => { try { localStorage.setItem(cle, det.open ? '0' : '1'); } catch { /* idem */ } });
  return det;
}

/**
 * Recherche tout en haut de l'onglet Candidats (app 1.12) : dès la première lettre, sans tenir compte des accents ni
 * des majuscules (prénom, nom, nom court, parti) ; résultats seuls, un bouton pour vider. Texte gardé pendant la visite.
 */
function blocRecherche(candidats, recents, reste, groupes = []) {
  const resultats = h('div', { class: 'recherche-resultats' });
  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Rechercher un candidat', 'aria-label': 'Rechercher un candidat, par son nom ou son parti',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  const effacer = () => { champ.value = ''; filtre.texte = ''; maj(); champ.focus(); };
  const vider = h('button', { class: 'recherche-vider', type: 'button', 'aria-label': 'Effacer la recherche', onclick: effacer }, icone('fermer', 18));
  const maj = () => {
    const actif = normaliserRecherche(filtre.texte) !== '';
    vider.hidden = !filtre.texte;
    reste.hidden = actif;
    resultats.hidden = !actif;
    if (!actif) { resultats.replaceChildren(); return; }
    // Candidatures liées : un remplaçant possible juste sous son titulaire s'ils sont trouvés tous les deux, seul sinon.
    const res = placerRemplacants(filtrerCandidats(candidats, filtre.texte), groupes);
    resultats.replaceChildren(
      h('p', { class: 'compte' }, res.length ? `${res.length} candidat${res.length > 1 ? 's' : ''} trouvé${res.length > 1 ? 's' : ''}` : 'Aucun candidat trouvé'),
      res.length ? h('ul', { class: 'lignes-cand' }, res.map(({ c, remplacant, sous }) => h('li', { class: sous ? 'remplacant' : null }, ligneCandidat(c, recents.has(c.id), remplacant))))
        : vide('Aucun candidat ne correspond à cette recherche. Essayez un prénom, un nom ou un parti.'),
      h('button', { class: 'btn-quiz secondaire recherche-effacer', type: 'button', onclick: effacer }, 'Effacer la recherche'));
  };
  champ.value = filtre.texte;
  champ.addEventListener('input', () => { filtre.texte = champ.value; maj(); });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });
  maj();
  return [h('div', { class: 'recherche recherche-haut', role: 'search' }, icone('loupe', 20), champ, vider), h('div', { 'aria-live': 'polite' }, resultats)];
}

/** Une ligne de résultat : bulle, nom, parti (et « Remplaçant possible » pour des candidatures liées), vers la fiche. */
function ligneCandidat(c, recent, remplacant = false) {
  return h('a', { class: 'ligne-cand', href: `#/candidat/${c.id}` },
    bulle(c, { taille: 'tete', lien: false, recent }),
    h('span', { class: 'ligne-cand-qui' }, h('strong', null, c.nom || c.nom_court || c.id),
      remplacant ? h('span', { class: 'mention-remplacant' }, 'Remplaçant possible') : null,
      c.parti ? h('span', null, c.parti) : null),
    icone('suite', 20));
}

function listeCandidats(candidats, recents, groupes = []) {
  if (!candidats.length) return vide('La liste des candidats n’est pas disponible pour le moment.');
  const grille = h('div', { class: 'grille-bulles' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  const statuts = ['tous', 'declare', 'pressenti'];
  const nb = (s) => (s === 'tous' ? candidats.length : candidats.filter((c) => c.statut === s).length);

  const maj = () => {
    const res = candidats.filter((c) => filtre.statut === 'tous' || c.statut === filtre.statut);
    // Candidatures liées : les remplaçants possibles juste après leur titulaire, avec la mention.
    grille.replaceChildren(...placerRemplacants(res, groupes).map(({ c, remplacant }) => {
      const cel = celluleBulle(c, { recent: recents.has(c.id) });
      if (remplacant) { cel.classList.add('remplacant'); cel.appendChild(h('span', { class: 'mention-remplacant' }, 'Remplaçant possible')); }
      return cel;
    }));
    if (!res.length) grille.appendChild(vide('Aucun candidat dans cette catégorie.'));
    compte.textContent = `${res.length} candidat${res.length > 1 ? 's' : ''}`;
    for (const s of statuts) puces[s].setAttribute('aria-pressed', String(filtre.statut === s));
  };

  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, statuts.map((s) => {
    puces[s] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = s; maj(); } },
      s === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[s], h('span', { class: 'puce-nb' }, String(nb(s))));
    return puces[s];
  }));
  maj();
  return h('div', { class: 'candidats' },
    barre, compte, grille,
    h('p', { class: 'legende' }, h('span', { class: 'pastille-jaune', 'aria-hidden': 'true' }), 'Contour jaune : cité dans un article depuis votre dernière visite.'),
    h('p', { class: 'legende' }, h('span', { class: 'legende-etoile', 'aria-hidden': 'true' }, icone('etoile', 14)), 'Étoile : candidats que vous suivez (gardé sur cet appareil).'));
}
