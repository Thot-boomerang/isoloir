// Fiche candidat simple (refonte du 15/12/2026, docs/design.md) : pour quelqu'un qui ne connaît rien à la politique.
// En-tête avec petite jauge, puis quatre onglets : Résumé, Promesses et votes, Casseroles, Parcours.
// Candidat sans programme : fiche de présentation (contrat, « Fiche de présentation ») ; le Résumé range alors
// ses `positions` sous les grands thèmes et la `bio` reste en tête du Parcours.
// Chaque onglet a son adresse (#/candidat/<id>[/promesses[/<thème>]|/casseroles|/parcours]) : le retour marche.
// Même mise en forme et même ordre pour chaque candidat (neutralité). Un champ absent est masqué ou remplacé
// par la règle de déduction du contrat ; rien n'est deviné.
import { h, icone, md, liste, lienExterne, listeSources, sourceMini, nomCourtSource, dateCourte, INSTITUTIONS, LIBELLE_STATUT } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, carteArticle, majLe, vide, deduireNomCourt } from './composants.js';
import { blocPositionnement, miniJauge, libellePlacement, echelleValide } from './echiquier.js';
import { blocCasseroles } from './casseroles.js';
import { boutonSuivre } from './suivi.js';
import { boutonPartager } from './partager.js';
import { blocVerificationsCandidat } from './verifications.js';
import { soulignerPage } from './glossaire.js';
import { lireLiees, groupeDe, titreLiees } from './liees.js';

// Grands thèmes du programme (champ `axe`), dans l'ordre du contrat. `axe` absent ou inconnu = autres.
// `slug` : forme pour l'adresse ; `court` : libellé des puces.
export const AXES = [
  { id: 'international', slug: 'international', libelle: 'Politique étrangère et défense', court: 'Étranger', icone: 'globe' },
  { id: 'economie_emploi', slug: 'economie-emploi', libelle: 'Économie et emploi', court: 'Économie', icone: 'euro' },
  { id: 'services_publics', slug: 'services-publics', libelle: 'Services publics', court: 'Services publics', icone: 'batiment' },
  { id: 'securite', slug: 'securite', libelle: 'Sécurité et justice', court: 'Sécurité', icone: 'bouclier' },
  { id: 'ecologie', slug: 'ecologie', libelle: 'Écologie et énergie', court: 'Écologie', icone: 'feuille' },
  { id: 'autres', slug: 'autres', libelle: 'Autres sujets', court: 'Autres', icone: 'cases' },
];
const ONGLETS = [
  { id: 'resume', libelle: 'Résumé', chemin: '' },
  { id: 'promesses', libelle: 'Promesses et votes', chemin: '/promesses' },
  { id: 'casseroles', libelle: 'Casseroles', chemin: '/casseroles' },
  { id: 'parcours', libelle: 'Parcours', chemin: '/parcours' },
];

// Réponse affichée sous chaque promesse (`bilan_votes.reponse`, ou déduite des votes liés).
const REPONSES = {
  oui: { libelle: 'Oui, déjà voté pour', icone: 'coche', ton: 'oui' },
  oui_parti: { libelle: 'Oui, voté par son parti', icone: 'coche', ton: 'oui' },
  non: { libelle: 'Non, a voté le contraire', icone: 'fermer', ton: 'non' },
  en_partie: { libelle: 'En partie', icone: 'tilde', ton: 'partie' },
  aucun: { libelle: 'Aucun vote trouvé', icone: 'tiret', ton: 'aucun' },
  verif: { libelle: 'On vérifie encore', icone: 'question', ton: 'verif' },
};
// Pastilles du bilan d'un grand thème (Résumé), dans cet ordre.
const BILAN = [
  { tons: ['oui'], icone: 'coche', texte: (n) => `${n} déjà votée${n > 1 ? 's' : ''}` },
  { tons: ['non'], icone: 'fermer', texte: (n) => `${n} avec un vote contraire` },
  { tons: ['partie'], icone: 'tilde', texte: (n) => `${n} en partie` },
  { tons: ['aucun'], icone: 'tiret', texte: (n) => `${n} sans vote trouvé` },
  { tons: ['verif'], icone: 'question', texte: (n) => `${n} à vérifier` },
];
const VOTE = { pour: 'Pour', contre: 'Contre', abstention: 'Abstention', absent: 'Absent', partage: 'Partagé' };
const LIEU = { AN: 'Assemblée', Senat: 'Sénat', PE: 'Parlement européen' };
const SENS = {
  meme_sens: { libelle: 'va dans ce sens', ton: 'oui' },
  nuance: { libelle: 'en partie', ton: 'partie' },
  sens_contraire: { libelle: 'va dans l’autre sens', ton: 'non' },
};
const OFFICIELS = /(^|\.)(assemblee-nationale\.fr|senat\.fr|europarl\.europa\.eu)$/;

export async function vueCandidat({ id, onglet, axe }) {
  const [c, ed, dossiers, verifs, index] = await Promise.all([
    D.candidat(id),
    onglet ? null : D.siPossible(D.derniereEdition()),
    onglet ? null : D.siPossible(D.indexDossiers(), { dossiers: [] }),
    onglet ? null : blocVerificationsCandidat({ id }),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
  ]);
  const actif = ONGLETS.some((o) => o.id === onglet) ? onglet : 'resume';
  const nomCourt = c.nom_court || deduireNomCourt(c.nom);
  const base = `#/candidat/${c.id}`;
  const programme = programmeParAxe(c);
  // Fiche de présentation : aucune proposition relevée dans le programme.
  const presentation = ![...programme.values()].some((l) => l.length);

  let corps;
  if (actif === 'promesses') corps = ongletPromesses(c, programme, axe, base);
  else if (actif === 'casseroles') corps = blocCasseroles(c);
  else if (actif === 'parcours') corps = ongletParcours(c, presentation);
  else corps = ongletResume(c, programme, base, ed, dossiers, presentation, verifs);

  const zone = h('div', { class: 'contenu fiche-corps' }, bandeauLiees(groupeDe(lireLiees(index), c.id), c.id), corps, majLe(c.mis_a_jour));
  await soulignerPage(zone);
  return h('div', { class: 'page fiche-candidat' },
    barreRetour(nomCourt, 'candidats'),
    enTeteFiche(c, nomCourt),
    h('nav', { class: 'segments', 'aria-label': 'Parties de la fiche' }, h('div', { class: 'segments-rail' },
      ONGLETS.map((o) => h('a', { class: `segment segment-${o.id}`, href: base + o.chemin, 'aria-current': o.id === actif ? 'page' : null }, o.libelle)))),
    zone);
}

// ---------- Candidatures liées (contrat, `candidatures_liees`, 19/12/2026) ----------

/**
 * En haut de la fiche de chaque membre d'un groupe : « Un seul des deux sera candidat », l'explication, les autres
 * membres en lien (photo et nom, avec « Candidature déclarée » ou « Remplaçant possible ») et les sources.
 */
function bandeauLiees(g, id) {
  if (!g) return null;
  const autres = g.membres.filter((m) => m.id !== id);
  // L'explication commence souvent par le titre du bandeau (« Un seul des deux sera candidat. ») : on ne le répète pas.
  const titre = titreLiees(g);
  const explication = g.explication.toLowerCase().startsWith(`${titre.toLowerCase()}.`) ? g.explication.slice(titre.length + 1).trim() : g.explication;
  const role = (m) => (m === g.titulaire ? LIBELLE_STATUT[m.statut] || 'Candidat aujourd’hui' : 'Remplaçant possible');
  return h('section', { class: 'bandeau-liees', 'aria-labelledby': `liees-${g.id}` },
    h('p', { class: 'etiquette bandeau-liees-sur' }, icone('info', 14), g.libelle),
    h('h2', { class: 'bandeau-liees-titre', id: `liees-${g.id}` }, titre),
    explication ? h('p', { class: 'bandeau-liees-texte' }, explication) : null,
    h('ul', { class: 'bandeau-liees-autres' }, autres.map((m) => h('li', null,
      h('a', { class: 'ligne-cand', href: `#/candidat/${m.id}` },
        bulle(m, { taille: 'tete', lien: false }),
        h('span', { class: 'ligne-cand-qui' }, h('strong', null, m.nom || m.nom_court || m.id), h('span', null, role(m))),
        icone('suite', 20))))),
    g.sources.length ? h('div', { class: 'bandeau-liees-sources' }, g.sources.map((s) => sourceMini(s))) : null);
}

// ---------- En-tête ----------

function enTeteFiche(c, nomCourt) {
  const p = c.positionnement && typeof c.positionnement === 'object' ? c.positionnement : null;
  const etiquette = libellePlacement(p);
  const place = p && echelleValide(p.echelle);
  const statut = LIBELLE_STATUT[c.statut];
  // « D'où vient ce placement ? » : la grande jauge, la méthode et les sources, construites à la première ouverture.
  const panneau = h('div', { class: 'placement-detail', id: `placement-${c.id}`, hidden: true });
  const lien = p ? h('button', { class: 'lien-placement', type: 'button', 'aria-expanded': 'false', 'aria-controls': panneau.id,
    onclick: () => {
      if (!panneau.firstChild) {
        panneau.append(
          h('p', { class: 'placement-explication' }, 'Isoloir place chaque candidat sur une ligne qui va de 0 (extrême gauche) à 10 (extrême droite). ',
            'La note vient d’abord de politologues qui notent les partis européens (enquête Chapel Hill). ',
            'Quand le parti n’y est pas, Isoloir l’estime en le comparant aux partis notés, et le dit.'),
          blocPositionnement(c));
      }
      panneau.hidden = !panneau.hidden;
      lien.setAttribute('aria-expanded', String(!panneau.hidden));
    } }, 'D’où vient ce placement ?') : null;

  return [
    h('header', { class: 'entete-fiche' },
      h('div', { class: 'entete-fiche-haut' },
        h('span', { class: 'entete-fiche-photo' }, bulle(c, { taille: 'grande', lien: false })),
        h('div', { class: 'entete-fiche-texte' },
          h('h1', { class: 'entete-fiche-nom' }, c.nom || nomCourt),
          h('p', { class: 'entete-fiche-parti' }, [c.parti, statut ? statut.toLowerCase() : null].filter(Boolean).join(' · ')))),
      h('div', { class: 'carte-placement' },
        miniJauge(c),
        h('div', { class: 'placement-texte' },
          h('p', { class: 'etiquette' }, 'Sur l’échiquier'),
          h('p', { class: 'placement-etiquette' }, etiquette || (p ? 'Non classé' : 'Pas encore renseigné')),
          p && !place ? h('p', { class: 'placement-sans' }, 'Pas assez d’éléments pour le placer') : null,
          lien)),
      h('div', { class: 'actions-fiche-haut' }, boutonSuivre(c, 'fiche'), boutonPartager('candidat', c.id, `${c.nom || nomCourt} : sa fiche`, { classe: 'sur-fonce' })),
      h('a', { class: 'btn-comparer btn-comparer-haut', href: `#/comparateur/duel/${c.id}` }, icone('comparer', 20), 'Comparer avec un autre candidat')),
    panneau,
  ];
}

// ---------- Programme rangé par grand thème ----------

/** Map axe → [{ theme, p }] (propositions valides, dans l'ordre du fichier). */
function programmeParAxe(c) {
  const parAxe = new Map(AXES.map((a) => [a.id, []]));
  for (const t of liste(c.programme)) {
    if (!t || typeof t !== 'object') continue;
    const cle = parAxe.has(t.axe) ? t.axe : 'autres';
    for (const p of liste(t.propositions)) if (p && typeof p === 'object' && (p.titre || p.detail)) parAxe.get(cle).push({ theme: t.theme, p });
  }
  return parAxe;
}

/** Map axe → positions valides (`axe` absent ou inconnu = autres), dans l'ordre du fichier. */
function positionsParAxe(c) {
  const parAxe = new Map(AXES.map((a) => [a.id, []]));
  for (const p of liste(c.positions)) {
    if (!p || typeof p !== 'object' || !(p.sujet || p.position)) continue;
    parAxe.get(parAxe.has(p.axe) ? p.axe : 'autres').push(p);
  }
  return parAxe;
}

/**
 * La réponse « a-t-il déjà voté ce qu'il promet ? » : `bilan_votes` s'il est là, sinon la règle de déduction du contrat
 * (tous `meme_sens` → oui, ou oui_parti si tous viennent du groupe ; au moins un `sens_contraire` et aucun `meme_sens` → non ;
 * sinon en partie ; aucun vote → aucun si la recherche est faite, « on vérifie encore » sinon).
 */
function bilanDe(p, repr) {
  const votes = liste(p.votes_lies).filter((v) => v && typeof v === 'object');
  const b = p.bilan_votes && typeof p.bilan_votes === 'object' ? p.bilan_votes : null;
  let rep = b && REPONSES[b.reponse] && b.reponse !== 'verif' ? b.reponse : null;
  const deduit = !rep;
  if (!rep) {
    const n = (s) => votes.filter((v) => v.sens === s).length;
    if (!votes.length) rep = p.votes_verifies === true || (repr && repr.statut === 'non_represente') ? 'aucun' : 'verif';
    else if (n('meme_sens') === votes.length) rep = votes.every((v) => v.qui === 'groupe') ? 'oui_parti' : 'oui';
    else if (n('sens_contraire') && !n('meme_sens')) rep = 'non';
    else rep = 'en_partie';
  }
  const phrase = !deduit && typeof b.phrase === 'string' && b.phrase.trim() ? b.phrase : phraseCalculee(rep, votes, repr);
  return { rep, phrase, votes };
}

/** Phrase de repli, tirée seulement du nombre et du sens des votes liés. */
function phraseCalculee(rep, votes, repr) {
  if (rep === 'verif') return 'La recherche des votes n’est pas encore faite. Rien n’est deviné.';
  if (!votes.length) {
    return repr && repr.statut === 'non_represente'
      ? 'Ni cette candidature ni son parti n’ont d’élus au Parlement : aucun vote à montrer.'
      : 'On a cherché : aucun vote sur ce sujet au Parlement.';
  }
  const n = votes.length;
  const compte = (s) => votes.filter((v) => v.sens === s).length;
  const parts = [[compte('meme_sens'), 'dans ce sens'], [compte('nuance'), 'à nuancer'], [compte('sens_contraire'), 'en sens contraire']]
    .filter(([k]) => k).map(([k, l]) => (k === n ? (n > 1 ? `tous ${l}` : l) : `${k} ${l}`));
  const qui = votes.every((v) => v.qui === 'groupe') ? ' des élus de son parti' : '';
  return `${n} vote${n > 1 ? 's' : ''}${qui} trouvé${n > 1 ? 's' : ''} au Parlement : ${parts.join(', ') || 'sens non précisé'}.`;
}

// ---------- Onglet Résumé ----------

function ongletResume(c, programme, base, ed, dossiers, presentation, verifs) {
  const resumes = new Map(liste(c.axes).filter((a) => a && typeof a.resume === 'string' && a.resume.trim()).map((a) => [a.axe, a.resume]));
  const total = [...programme.values()].reduce((n, l) => n + l.length, 0);
  const dossiersParId = new Map(liste(dossiers && dossiers.dossiers).map((d) => [d.id, d]));
  const articles = ed ? [...liste(ed.presidentielle), ...liste(ed.monde)].filter((a) => a && a.id && liste(a.candidats).includes(c.id)) : [];
  const sources = toutesLesSources(c);

  const listeSrc = h('div', { class: 'toutes-sources', id: `sources-${c.id}`, hidden: true }, listeSources(sources));
  const btnSources = sources.length ? h('button', { class: 'lien-sources', type: 'button', 'aria-expanded': 'false', 'aria-controls': listeSrc.id,
    onclick: () => { listeSrc.hidden = !listeSrc.hidden; btnSources.setAttribute('aria-expanded', String(!listeSrc.hidden)); } },
  `Toutes les sources de la fiche (${sources.length})`) : null;

  return [
    c.en_bref ? h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'En bref'), md(c.en_bref, 'md en-bref')) : null,
    presentation ? blocPresentation(c) : h('section', { class: 'bloc-fiche' },
      h('h2', { class: 'titre-fiche' }, 'Son programme, thème par thème'),
      total ? [
        h('p', { class: 'aide' }, 'Touchez un thème : chaque promesse expliquée simplement, et si elle a déjà été votée au Parlement.'),
        h('div', { class: 'themes' }, AXES.map((a) => carteTheme(a, programme.get(a.id), resumes.get(a.id), c, base))),
      ] : vide('Programme pas encore renseigné : aucune proposition relevée pour l’instant.')),
    blocHistoireParti(c),
    verifs,
    articles.length ? h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'Dans l’actu'),
      h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a, { dossiersParId })))) : null,
    h('section', { class: 'bloc-fiche actions-fiche' },
      h('a', { class: 'btn-comparer', href: `#/comparateur/duel/${c.id}` }, icone('comparer', 20), 'Comparer avec un autre candidat'),
      btnSources, listeSrc),
  ];
}

/**
 * Fiche de présentation (candidat sans programme) : la carte « Pas encore de programme officiel », puis ce qu'il ou elle
 * a dit, rangé sous les grands thèmes dans l'ordre habituel, chaque position avec sa source.
 */
function blocPresentation(c) {
  const parAxe = positionsParAxe(c);
  const presents = AXES.filter((a) => parAxe.get(a.id).length);
  const retire = c.statut === 'retire';
  const carte = h('section', { class: 'bloc-fiche' }, h('div', { class: 'sans-programme' },
    h('span', { class: 'sans-programme-icone', 'aria-hidden': 'true' }, icone('info', 20)),
    h('div', { class: 'sans-programme-texte' },
      h('p', { class: 'sans-programme-titre' }, retire ? 'Pas de programme' : 'Pas encore de programme officiel'),
      h('p', null, retire
        ? 'Cette candidature a été retirée. Aucun programme n’a été relevé.'
        : presents.length
          ? 'Aucun programme complet n’a été publié pour l’instant. Voici ce qui a été dit en public, thème par thème, avec la source.'
          : 'Aucun programme complet n’a été publié pour l’instant, et aucune prise de position n’a encore été relevée.'))));
  if (!presents.length) return carte;
  const absents = AXES.filter((a) => a.id !== 'autres' && !parAxe.get(a.id).length).map((a) => a.libelle);
  return [carte, h('section', { class: 'bloc-fiche' },
    h('h2', { class: 'titre-fiche' }, 'Ce qu’il ou elle a dit, thème par thème'),
    h('p', { class: 'aide' }, 'Tiré de ses déclarations, entretiens, tribunes ou de son site. Ce ne sont pas encore des promesses de programme.'),
    h('div', { class: 'positions-axes' }, presents.map((a) => h('div', { class: `positions-axe axe-${a.id}` },
      h('h3', { class: 'positions-axe-titre' }, h('span', { class: 'theme-icone', 'aria-hidden': 'true' }, icone(a.icone, 18)), a.libelle),
      h('div', { class: 'positions-liste' }, parAxe.get(a.id).map(cartePosition))))),
    absents.length ? h('p', { class: 'positions-absents' }, 'Rien de relevé pour l’instant sur : ', absents.join(', ').toLowerCase(), '.') : null)];
}

function cartePosition(p) {
  return h('article', { class: 'position-carte' },
    p.sujet ? h('h4', { class: 'position-sujet' }, p.sujet) : null,
    p.position ? md(p.position, 'md position-texte') : null,
    p.evolution ? h('p', { class: 'evolution' }, h('strong', null, 'Évolution : '), p.evolution) : null,
    sourceMini(p.source));
}

/** Carte d'un grand thème : icône, titre, résumé (ou les premières promesses), bilan des votes en pastilles. */
function carteTheme(a, items, resume, c, base) {
  if (!items.length) {
    return h('div', { class: `theme-carte theme-vide axe-${a.id}` },
      h('span', { class: 'theme-tete' }, h('span', { class: 'theme-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)),
        h('span', { class: 'theme-titre' }, a.libelle)),
      h('span', { class: 'theme-resume' }, 'Pas de proposition connue'));
  }
  const tons = items.map(({ p }) => REPONSES[bilanDe(p, c.representation).rep].ton);
  const titres = items.map(({ p }) => p.titre).filter(Boolean);
  const texte = resume || (titres.slice(0, 3).join(' · ') + (titres.length > 3 ? ` · et ${titres.length - 3} autre${titres.length > 4 ? 's' : ''}` : ''));
  return h('a', { class: `theme-carte axe-${a.id}`, href: `${base}/promesses/${a.slug}` },
    h('span', { class: 'theme-tete' },
      h('span', { class: 'theme-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)),
      h('span', { class: 'theme-titre' }, a.libelle, h('span', { class: 'theme-nb' }, `${items.length} promesse${items.length > 1 ? 's' : ''}`)),
      icone('suite', 18)),
    h('span', { class: 'theme-resume' }, texte),
    h('span', { class: 'theme-bilan' }, BILAN.map((b) => {
      const n = tons.filter((t) => b.tons.includes(t)).length;
      return n ? h('span', { class: `bilan-pastille ton-${b.tons[0]}` }, icone(b.icone, 13), b.texte(n)) : null;
    })));
}

/**
 * « Histoire du parti » (contrat, 21/12/2026) : repliée par défaut, après le programme. Le texte, les dates clés (du plus
 * ancien au plus récent, dans l'ordre du fichier), puis les sources. Absente sans `histoire_parti` ou sans texte.
 */
export function blocHistoireParti(c) {
  const hp = c && c.histoire_parti;
  if (!hp || typeof hp !== 'object' || typeof hp.texte !== 'string' || !hp.texte.trim()) return null;
  const parti = typeof hp.parti === 'string' && hp.parti.trim() ? hp.parti.trim() : null;
  const dates = liste(hp.dates).filter((d) => d && typeof d.fait === 'string' && d.fait.trim());
  const sources = liste(hp.sources).filter((s) => s && typeof s === 'object' && typeof s.url === 'string');
  return h('section', { class: 'bloc-fiche' },
    h('details', { class: 'histoire-parti' },
      h('summary', null,
        h('span', { class: 'histoire-parti-tete' },
          h('span', { class: 'theme-icone', 'aria-hidden': 'true' }, icone('livre', 20)),
          h('span', { class: 'histoire-parti-titres' },
            h('span', { class: 'histoire-parti-titre' }, 'Histoire du parti'),
            parti ? h('span', { class: 'histoire-parti-nom' }, parti) : null)),
        icone('suite', 18)),
      h('div', { class: 'histoire-parti-corps' },
        md(hp.texte, 'md histoire-parti-texte'),
        dates.length ? [h('h3', { class: 'histoire-parti-sous' }, 'Dates clés'),
          h('ol', { class: 'histoire-parti-dates' }, dates.map((d) => h('li', null,
            h('span', { class: 'histoire-parti-date' }, typeof d.date === 'string' ? d.date : ''), h('span', null, d.fait))))] : null,
        sources.length ? [h('h3', { class: 'histoire-parti-sous' }, 'Sources'), listeSources(sources)] : null,
        typeof hp.mis_a_jour === 'string' && hp.mis_a_jour ? h('p', { class: 'histoire-parti-maj' }, `Mis à jour le ${dateCourte(hp.mis_a_jour, true)}`) : null)));
}

/** Toutes les sources citées dans la fiche, sans doublon (même adresse). */
function toutesLesSources(c) {
  const vues = new Map();
  const ajouter = (s) => { if (s && typeof s === 'object' && typeof s.url === 'string' && !vues.has(s.url)) vues.set(s.url, s); };
  liste(c.sources).forEach(ajouter);
  if (c.histoire_parti && typeof c.histoire_parti === 'object') liste(c.histoire_parti.sources).forEach(ajouter);
  for (const t of liste(c.programme)) {
    for (const p of liste(t && t.propositions)) {
      ajouter(p && p.source);
      liste(p && p.votes_lies).forEach((v) => ajouter(v && v.source));
    }
  }
  liste(c.controverses).forEach((x) => liste(x && x.sources).forEach(ajouter));
  [...liste(c.votes), ...liste(c.positions), ...liste(c.soutiens)].forEach((x) => ajouter(x && x.source));
  if (c.parrainages) ajouter(c.parrainages.source);
  if (c.representation) ajouter(c.representation.source);
  const p = c.positionnement;
  if (p && typeof p === 'object') { ajouter(p.source_echelle); ajouter(p.source_etiquette); liste(p.sources_estimation).forEach(ajouter); }
  return [...vues.values()];
}

// ---------- Onglet Promesses et votes ----------

function ongletPromesses(c, programme, slug, base) {
  const presents = AXES.filter((a) => programme.get(a.id).length);
  if (!presents.length) {
    const nbPositions = liste(c.positions).filter((p) => p && typeof p === 'object' && (p.sujet || p.position)).length;
    return [h('p', { class: 'vide' }, c.statut === 'retire' ? 'Candidature retirée : aucun programme relevé.' : 'Pas encore de programme officiel.',
      nbPositions ? [' Ses prises de position connues sont dans le ', h('a', { href: base }, 'Résumé'), '.'] : null)];
  }
  const a = presents.find((x) => x.slug === slug) || presents[0];
  const items = programme.get(a.id);
  return [
    h('nav', { class: 'puces-themes', 'aria-label': 'Thèmes' }, presents.map((x) => h('a', { class: 'puce puce-theme', href: `${base}/promesses/${x.slug}`,
      'aria-current': x === a ? 'page' : null }, x.court, h('span', { class: 'puce-nb' }, String(programme.get(x.id).length))))),
    h('h2', { class: `titre-theme axe-${a.id}` }, h('span', { class: 'theme-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)), a.libelle),
    h('p', { class: 'aide' }, 'Pour chaque promesse : ce que ça veut dire, puis ', h('strong', null, 'a-t-elle déjà été votée au Parlement ?')),
    lignePerimetre(c.representation),
    h('div', { class: 'promesses' }, items.map(({ theme, p }) => cartePromesse(p, theme, c.representation))),
  ];
}

/** Une phrase pour dire de qui sont les votes cités (remplace le bloc « Au Parlement »). */
function lignePerimetre(r) {
  const textes = {
    elu: 'A siégé au Parlement : on montre d’abord ses propres votes, puis ceux des élus de son parti.',
    groupe: 'N’a pas siégé au Parlement : on montre les votes des élus de son parti.',
    non_represente: 'Ni cette candidature ni son parti n’ont d’élus au Parlement : il n’y a pas de vote à montrer.',
  };
  return r && textes[r.statut] ? h('p', { class: 'perimetre' }, icone('info', 16), textes[r.statut]) : null;
}

let compteur = 0;

function cartePromesse(p, theme, repr) {
  const { rep, phrase, votes } = bilanDe(p, repr);
  const R = REPONSES[rep];
  const enClair = typeof p.en_clair === 'string' && p.en_clair.trim() ? p.en_clair : null;
  let deplier = null;
  if (votes.length) {
    const id = `votes-${++compteur}`;
    const libelle = votes.length > 1 ? `Voir les ${votes.length} votes` : 'Voir le vote';
    const corps = h('div', { class: 'votes-detail', id, hidden: true }, votes.map(carteVote));
    const btn = h('button', { class: 'btn-deplier', type: 'button', 'aria-expanded': 'false', 'aria-controls': id,
      onclick: () => {
        corps.hidden = !corps.hidden;
        btn.setAttribute('aria-expanded', String(!corps.hidden));
        btn.firstChild.textContent = corps.hidden ? libelle : 'Masquer les votes';
      } }, h('span', null, libelle), icone('suite', 16));
    deplier = [btn, corps];
  }
  return h('article', { class: 'promesse' },
    theme ? h('p', { class: 'promesse-theme' }, theme) : null,
    h('h3', { class: 'promesse-titre' }, p.titre || 'Proposition'),
    p.detail ? md(p.detail, 'md promesse-detail') : null,
    enClair ? h('div', { class: 'en-clair' }, h('p', { class: 'en-clair-etiquette' }, 'En clair'), h('p', null, enClair)) : null,
    h('div', { class: `reponse ton-${R.ton}` },
      h('span', { class: 'reponse-signe', 'aria-hidden': 'true' }, icone(R.icone, 18)),
      h('div', { class: 'reponse-texte' },
        h('p', { class: 'reponse-libelle' }, R.libelle),
        phrase ? h('p', { class: 'reponse-phrase' }, phrase) : null)),
    deplier,
    sourceMini(p.source));
}

function carteVote(v) {
  const s = SENS[v.sens];
  const quand = [v.date ? dateCourte(v.date) : null, LIEU[v.institution] || INSTITUTIONS[v.institution] || v.institution].filter(Boolean).join(' · ');
  const src = v.source && typeof v.source === 'object' ? v.source : null;
  let hote = '';
  try { hote = src ? new URL(src.url).hostname : ''; } catch { /* adresse invalide */ }
  return h('div', { class: 'vote-carte' },
    h('p', { class: 'vote-ligne' },
      VOTE[v.vote] ? h('span', { class: `vote-pastille vote-${v.vote}` }, VOTE[v.vote]) : null,
      quand ? h('span', { class: 'vote-quand' }, quand) : null,
      s ? h('span', { class: `vote-sens ton-${s.ton}` }, s.libelle) : null),
    v.qui === 'groupe' ? h('p', { class: 'vote-qui' }, 'Vote des élus de son parti', v.groupe ? ` (${v.groupe})` : '') : null,
    h('p', { class: 'vote-clair' }, typeof v.en_clair === 'string' && v.en_clair.trim() ? v.en_clair : (v.texte || '')),
    src ? h('p', { class: 'vote-lien' }, lienExterne(src.url, OFFICIELS.test(hote) ? 'Scrutin officiel' : `Source : ${nomCourtSource(src)}`)) : null);
}

// ---------- Onglet Parcours ----------

function ongletParcours(c, presentation) {
  const parcours = liste(c.parcours).filter((e) => e && e.fonction);
  const r = c.representation && typeof c.representation === 'object' ? c.representation : null;
  const blocs = [
    c.declare_le ? h('p', { class: 'declare-le' }, 'Candidature déclarée le ', dateCourte(c.declare_le, true), '.') : null,
    c.bio ? h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'Qui est-ce ?'), md(c.bio)) : null,
    !c.bio && !parcours.length ? h('div', { class: 'bloc-fiche' }, vide('La biographie et le parcours ne sont pas encore renseignés.')) : null,
    parcours.length ? h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'Son parcours'),
      h('ol', { class: 'frise' }, parcours.map((e) => h('li', null,
        h('span', { class: 'frise-dates' }, e.debut ? dateCourte(e.debut) : '?', ' – ', e.fin ? dateCourte(e.fin) : 'en cours'),
        h('span', { class: 'frise-texte' }, e.fonction))))) : null,
    r && r.detail ? h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'Au Parlement'),
      h('p', null, r.detail), sourceMini(r.source)) : null,
    parrainages(c.parrainages),
    listeSimple('Ses soutiens', liste(c.soutiens).filter((s) => s && s.nom), (s) => [
      h('p', null, h('strong', null, s.nom), s.qualite ? `, ${s.qualite}` : ''),
      s.date ? h('p', { class: 'meta' }, dateCourte(s.date)) : null, sourceMini(s.source)]),
    listeSimple('Ses votes marquants', liste(c.votes).filter((v) => v && v.texte), (v) => [
      h('p', { class: 'vote-ligne' },
        VOTE[v.vote] ? h('span', { class: `vote-pastille vote-${v.vote}` }, VOTE[v.vote]) : null,
        h('span', { class: 'vote-quand' }, [v.date ? dateCourte(v.date) : null, LIEU[v.institution] || v.institution].filter(Boolean).join(' · '))),
      h('p', null, v.texte), v.explication ? h('p', { class: 'gris' }, v.explication) : null, sourceMini(v.source)]),
    // Sans programme, les positions sont déjà dans le Résumé, rangées par grand thème.
    presentation ? null : listeSimple('Ses positions', liste(c.positions).filter((p) => p && (p.sujet || p.position)), (p) => [
      p.sujet ? h('h3', { class: 'sous-titre' }, p.sujet) : null, p.position ? md(p.position) : null,
      p.evolution ? h('p', { class: 'evolution' }, h('strong', null, 'Évolution : '), p.evolution) : null, sourceMini(p.source)]),
    c.photo_url && typeof c.photo_source === 'string' && c.photo_source.trim() ? h('p', { class: 'photo-credit' }, 'Photo : ', c.photo_source) : null,
  ].filter(Boolean);
  return blocs.length ? blocs : [vide('Le parcours n’est pas encore renseigné.')];
}

function parrainages(p) {
  if (!p || typeof p !== 'object' || typeof p.nombre !== 'number') return null;
  return h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, 'Parrainages'),
    h('p', null, h('strong', null, `${p.nombre.toLocaleString('fr-FR')} parrainages`), p.date ? ` au ${dateCourte(p.date)}` : '',
      ' (il faut 500 signatures d’élus pour pouvoir se présenter).'),
    sourceMini(p.source));
}

function listeSimple(titre, l, rendu) {
  if (!l.length) return null;
  return h('section', { class: 'bloc-fiche' }, h('h2', { class: 'titre-fiche' }, titre),
    h('ul', { class: 'liste-simple' }, l.map((x) => h('li', null, rendu(x)))));
}
