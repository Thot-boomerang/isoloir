// Test « Quel candidat est le plus proche de vous ? » (#/boussole ; contrat, « Boussole des programmes », refaite le 19/12/2026 ;
// le mot « boussole » ne s'affiche plus, l'adresse et l'onglet des statistiques restent `boussole`).
// Test rapide (questions `boussole`), puis « Affiner avec N questions de plus » (questions `boussole_approfondi`, réponses
// du test rapide gardées) ; le nombre de questions est toujours lu dans les données. Une question par écran, sans aucun
// candidat visible, avec un bouton « ? » (aide et glossaire) et l'importance en 3 niveaux (21/12/2026).
// Résultat : les 4 plus proches (sans ceux que le lecteur a retirés de son top), l'encadré « résultat serré »,
// « Voir tous les candidats », « Partager mes résultats », la proposition des notifications, « Comment marche le test ? ».
// Le calcul est dans boussole-calcul.js (testé dans web/tests/boussole.html). Les réponses et les résultats restent
// dans le navigateur (localStorage) : « Revoir mes résultats » les rouvre, « Refaire le test » les efface.
import { h, icone, liste, couleurSure, sourceMini, idValide } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';
import { AXES } from './candidat.js';
import * as B from './boussole-calcul.js';
import { glossaireDeLaPage, reperer } from './glossaire.js';
import { propositionNotifications, activerNotifications } from './notifications.js';
import { compterTestTermine, compteurTests, texteCompteur } from './stats.js';
import { texteTop, ligneImage, fabriquerImage, partagerImage, messagePartage } from './partage-test.js';
import { calculerProfil, AXES as AXES_PROFIL, LIBELLES_AXES, texteJauge, COMMENT_CALCULE, MIN_REPONSES_PROFIL, texteIncomplet } from './profil-calcul.js';
import { FAMILLES } from './echiquier.js';
import { lireLiees, groupeDe } from './liees.js';

export const NOM_TEST = 'Quel candidat est le plus proche de vous ?';
export const MENTION = 'Ce résultat compare des positions, pas des personnes ni des bilans. Il ne dit pas pour qui voter.';

// Ce qui est gardé dans le navigateur :
// { ordre: [id], pos, fini,                      test rapide (ordre du fichier, question en cours, fini ?)
//   ordreApp: [id], posApp, finiApp,             test approfondi (absent tant qu'il n'est pas commencé)
//   niveau: 'rapide' | 'approfondi',             niveau en cours de questions
//   reponses: { id: { option, importance } },    réponses des deux niveaux (option null = « Sans avis ») ; importance :
//                                                 `peu` | `normal` | `tres` (avant le 21/12/2026 : `important: true`)
//   importances: { id: niveau },                 importance choisie avant de répondre (24/12/2026)
//   vu: 'rapide' | 'approfondi',                 dernier résultat regardé
//   plusTard: { rapide, approfondi },            carte des notifications masquée pour ce résultat
//   resultat: { niveau, le, top: [id] },         dernier résultat montré (pour l'accueil)
//   ajoutees: [id] }                             questions entrées dans le test depuis le début de la partie (21/12/2026)
const CLE = 'actu.boussole';
// Candidats retirés du top par le lecteur (contrat, « Pour qui je ne voterai jamais », 21/12/2026) : liste d'id, à part
// des réponses (vaut pour les deux niveaux ; « Refaire le test » ne l'efface pas, « Tout remettre » si).
const CLE_RETIRES = 'actu.boussole.retires';

export function lireRetires() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_RETIRES));
    if (Array.isArray(v)) return new Set(v.filter((id) => typeof id === 'string' && idValide(id)));
  } catch { /* illisible : aucun retiré */ }
  return new Set();
}
function ecrireRetires(ids) {
  try {
    if (ids.size) localStorage.setItem(CLE_RETIRES, JSON.stringify([...ids]));
    else localStorage.removeItem(CLE_RETIRES);
  } catch { /* stockage bloqué : le choix vaut pour cette visite */ }
}

function lire() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE));
    if (v && Array.isArray(v.ordre) && v.reponses && typeof v.reponses === 'object' && Number.isInteger(v.pos)) return v;
  } catch { /* stockage illisible : nouvelle partie */ }
  return null;
}
function ecrire(p) {
  try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* stockage plein ou bloqué : le test marche quand même */ }
}
function effacer() {
  try { localStorage.removeItem(CLE); } catch { /* rien */ }
}

const axeDe = (q) => AXES.find((a) => a.id === q.axe) || AXES[AXES.length - 1];
const nomCourt = (c) => c.nom_court || deduireNomCourt(c.nom);
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const estApp = (p) => p && p.niveau === 'approfondi';

/**
 * Ce que le résultat montre d'une ligne : le candidat, ou pour des candidatures liées (contrat, 19/12/2026) le titulaire
 * renommé par `libelle` (« Le Pen ou Bardella (RN) »), avec sa photo et sa couleur.
 */
const vu = (x) => (x.groupe ? { ...x.groupe.titulaire, nom: x.groupe.libelle, nom_court: x.groupe.libelle } : x.candidat);

/**
 * État du test, lu dans le navigateur seulement (accueil, onglet Candidats) :
 * `nouveau` (rien), `en-cours` (des réponses, pas de résultat), `fait` (un résultat existe). Avec le nombre de réponses.
 */
/** Édition du test : à augmenter quand il a assez changé pour inviter tout le monde à le refaire (contrat, « Test renouvelé »). */
export const EDITION_TEST = 3;

export function etatTest() {
  const p = lire();
  // Seulement les questions du test (les réponses à des questions retirées depuis sont gardées mais ignorées).
  const ids = p ? [...p.ordre, ...(Array.isArray(p.ordreApp) ? p.ordreApp : [])] : [];
  const n = p ? ids.filter((id) => p.reponses[id] && typeof p.reponses[id].option === 'string').length : 0;
  if (p && (p.fini || p.finiApp)) return { etat: 'fait', n, top: p.resultat && Array.isArray(p.resultat.top) ? p.resultat.top : [], niveau: p.finiApp ? 'approfondi' : 'rapide',
    aRefaire: (Number.isInteger(p.edition) ? p.edition : 1) < EDITION_TEST };
  const repondues = p ? p.ordre.filter((id) => p.reponses[id]).length : 0;
  if (p && repondues) return { etat: 'en-cours', n, repondues, total: p.ordre.length };
  return { etat: 'nouveau', n: 0 };
}

/** « Refaire le test » : une confirmation sur place (les réponses et les résultats seront effacés), puis `apres()`. */
export function boutonRefaire(apres, classe = 'btn-quiz secondaire') {
  const zone = h('div', { class: 'bouss-refaire' });
  const bouton = h('button', { class: classe, type: 'button', onclick: () => {
    zone.replaceChildren(h('p', { class: 'bouss-refaire-question', role: 'alert' }, 'Vos réponses et vos résultats seront effacés de cet appareil.'),
      h('div', { class: 'bouss-refaire-choix' },
        h('button', { class: 'btn-quiz', type: 'button', onclick: () => { effacer(); apres(); } }, 'Effacer et recommencer'),
        h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => { zone.replaceChildren(bouton); bouton.focus(); } }, 'Annuler')));
    zone.querySelector('.btn-quiz').focus();
  } }, 'Refaire le test');
  zone.appendChild(bouton);
  return zone;
}

/** Ligne « X personnes ont déjà fait le test » : vide tant que le vrai nombre n'a pas atteint le seuil. */
function ligneCompteur() {
  const el = h('p', { class: 'compteur-tests', hidden: true });
  compteurTests().then((n) => {
    const t = n === null ? null : texteCompteur(n);
    if (!t) return;
    el.replaceChildren(icone('candidats', 18), h('span', null, t));
    el.hidden = false;
  });
  return el;
}

/**
 * Carte de l'accueil. Avant le test : « Faites le test » (en haut de l'accueil). Commencé : « Reprendre le test ».
 * Fait : « Revoir mes résultats » et « Refaire le test » (en bas de l'accueil), avec les noms du dernier résultat.
 */
export function carteTestAccueil(parId = new Map(), groupes = []) {
  const e = etatTest();
  const fait = e.etat === 'fait';
  if (fait && e.aRefaire) return carteTestRenouvele();
  // Candidatures liées : un seul nom pour le groupe (« Le Pen ou Bardella (RN) »), même pour un résultat gardé d'avant.
  const noms = fait ? [...new Set(e.top.map((id) => parId.get(id)).filter(Boolean)
    .map((c) => { const g = groupeDe(groupes, c.id); return g ? g.libelle : nomCourt(c); }))] : [];
  const carte = h('section', { class: `carte-test${fait ? ' fait' : ''}`, 'aria-labelledby': 'titre-test' },
    h('span', { class: 'carte-test-icone', 'aria-hidden': 'true' }, icone('boussole', 28)),
    h('p', { class: 'carte-test-sur' }, fait ? 'Votre test' : 'Le test de la présidentielle'),
    h('h2', { class: 'carte-test-titre', id: 'titre-test' }, NOM_TEST),
    fait
      ? h('p', { class: 'carte-test-texte' }, noms.length ? ['Vos candidats les plus proches : ', h('strong', null, noms.join(', ')), '.'] : 'Votre résultat est gardé sur cet appareil.')
      : e.etat === 'en-cours'
        ? h('p', { class: 'carte-test-texte' }, `Vous avez répondu à ${e.repondues} question${e.repondues > 1 ? 's' : ''} sur ${e.total}. Vos réponses sont gardées.`)
        : h('p', { class: 'carte-test-texte' }, 'Des questions sur les sujets de la campagne, sans voir les candidats. À la fin, les 4 dont les positions sont les plus proches des vôtres.'),
    fait ? null : ligneCompteur(),
    h('div', { class: 'carte-test-actions' },
      fait ? [h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Revoir mes résultats'), boutonRefaire(() => { location.hash = '#/boussole'; })]
        : h('a', { class: 'btn-quiz', href: '#/boussole' }, e.etat === 'en-cours' ? 'Reprendre le test' : 'Faites le test')));
  return carte;
}

/** Test fait, mais renouvelé depuis : en haut de l'accueil, « Refaire le test » d'abord. */
function carteTestRenouvele() {
  return h('section', { class: 'carte-test', 'aria-labelledby': 'titre-test' },
    h('span', { class: 'carte-test-icone', 'aria-hidden': 'true' }, icone('boussole', 28)),
    h('p', { class: 'carte-test-sur' }, 'Le test a changé'),
    h('h2', { class: 'carte-test-titre', id: 'titre-test' }, NOM_TEST),
    h('p', { class: 'carte-test-texte' }, 'Le test est plus précis : questions réécrites, plus de positions de candidats connues. Refaites-le, votre résultat peut changer.'),
    h('div', { class: 'carte-test-actions' },
      boutonRefaire(() => { location.hash = '#/boussole'; }, 'btn-quiz'),
      h('a', { class: 'btn-quiz secondaire', href: '#/boussole' }, 'Revoir mes résultats')));
}

/** Carte d'entrée (page Comparer) : état lu dans le navigateur seulement (pas de téléchargement). */
export function carteBoussole(classe = 'carte-boussole') {
  const e = etatTest();
  const etat = e.etat === 'fait' ? 'Votre résultat vous attend' : e.etat === 'en-cours' ? `En cours : ${pluriel(e.n, 'réponse')}` : null;
  return h('a', { class: `carte-entree ${classe}`, href: '#/boussole' },
    h('span', { class: 'carte-entree-icone', 'aria-hidden': 'true' }, icone('boussole', 26)),
    h('span', { class: 'carte-entree-texte' },
      h('span', { class: 'carte-entree-sur' }, 'Vos idées, leurs positions'),
      h('strong', { class: 'carte-entree-titre' }, NOM_TEST),
      h('span', { class: 'carte-entree-detail' }, 'Répondez sans voir les candidats, puis découvrez les 4 plus proches de vos réponses.'),
      etat ? h('span', { class: 'carte-entree-etat' }, etat) : null),
    icone('suite', 22));
}

// ---------- Données ----------

async function lireDonnees() {
  const [comp, index, glossaire, profils] = await Promise.all([
    D.siPossible(D.comparateur()), D.siPossible(D.indexCandidats(), { candidats: [] }), glossaireDeLaPage().catch(() => null),
    D.siPossible(D.profils()),
  ]);
  const candidats = liste(index.candidats).filter((c) => c && idValide(c.id));
  const rapides = B.questionsBoussole(comp, candidats);
  const approf = B.questionsApprofondi(comp, rapides);
  return { candidats, groupes: lireLiees({ ...index, candidats }), rapides, approf, glossaire, profils };
}

export async function vueBoussole() {
  const { candidats, groupes, rapides, approf, glossaire, profils } = await lireDonnees();
  const page = h('div', { class: 'page page-boussole' }, barreRetour('Le test', 'candidats'));
  if (rapides.length < B.MIN_REPONSES) {
    page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, NOM_TEST),
      vide('Le test arrive bientôt : il faut encore relever les positions des candidats sur assez de sujets.')));
    return page;
  }
  const zone = h('div', { class: 'contenu quiz-zone bouss-zone' });
  page.append(h('h1', { class: 'cache-visuel' }, NOM_TEST), zone);
  const ctx = { zone, rapides, approf, parId: new Map([...rapides, ...approf].map((q) => [q.id, q])), candidats, groupes, glossaire, profils, partie: charger(rapides, approf) };
  const p = ctx.partie;
  if (p && (p.fini || p.finiApp)) ecranFin(ctx, p.vu === 'approfondi' && p.finiApp ? 'approfondi' : p.fini ? 'rapide' : 'approfondi', false);
  else ecranAccueil(ctx);
  return page;
}

/** Ordre du fichier, le même pour tout le monde (contrat, 24/12/2026), même pour une partie commencée avec d'anciennes questions. */
function synchroniser(ordre, questions) {
  const ids = new Set(questions.map((q) => q.id));
  const gardes = liste(ordre).filter((id) => ids.has(id));
  const duFichier = questions.map((q) => q.id);
  const nouvelles = duFichier.filter((id) => !gardes.includes(id));
  return { ordre: duFichier, nouvelles: nouvelles.length > 0 && liste(ordre).length > 0, ajoutees: gardes.length ? nouvelles : [] };
}

/**
 * Partie gardée, remise à jour si les questions du test ont changé (contrat, 21/12/2026) : les réponses aux questions qui
 * ne sont plus dans le test sont ignorées (le calcul ne lit que les questions du test) ; l'ordre est
 * toujours celui du fichier et « Reprendre le test » part de la première sans réponse. Le résultat reste visible s'il y a encore assez
 * de réponses ; sinon le niveau repasse « pas fini ».
 */
function charger(rapides, approf) {
  const p = lire();
  if (!p) return null;
  const r = synchroniser(p.ordre, rapides);
  p.ordre = r.ordre;
  const ajoutees = new Set(liste(p.ajoutees).filter((id) => typeof id === 'string'));
  r.ajoutees.forEach((id) => ajoutees.add(id));
  p.pos = Math.min(Math.max(0, p.pos), p.ordre.length - 1);
  if (r.nouvelles) {
    const premiere = p.ordre.findIndex((id) => !p.reponses[id]);
    if (premiere >= 0) p.pos = premiere;
    if (B.nbReponses(rapides, p.reponses) < B.MIN_REPONSES) p.fini = false;
  }
  if (Array.isArray(p.ordreApp)) {
    const a = synchroniser(p.ordreApp, approf);
    p.ordreApp = a.ordre;
    a.ajoutees.forEach((id) => ajoutees.add(id));
    if (!p.ordreApp.length) { delete p.ordreApp; p.finiApp = false; if (p.niveau === 'approfondi') p.niveau = 'rapide'; }
    else {
      p.posApp = Math.min(Math.max(0, Number.isInteger(p.posApp) ? p.posApp : 0), p.ordreApp.length - 1);
      if (a.nouvelles) {
        const premiere = p.ordreApp.findIndex((id) => !p.reponses[id]);
        if (premiere >= 0) p.posApp = premiere;
        if (B.nbReponses([...rapides, ...approf], p.reponses) < B.MIN_REPONSES) p.finiApp = false;
      }
    }
  } else { p.finiApp = false; if (p.niveau === 'approfondi') p.niveau = 'rapide'; }
  // Questions ajoutées au test et encore sans réponse : le reste est oublié.
  const ordres = new Set([...p.ordre, ...liste(p.ordreApp)]);
  p.ajoutees = [...ajoutees].filter((id) => ordres.has(id) && !p.reponses[id]);
  if (!p.ajoutees.length) delete p.ajoutees;
  if (!p.niveau) p.niveau = 'rapide';
  ecrire(p);
  return p;
}

/** Questions d'un niveau ajoutées au test depuis le début de la partie et encore sans réponse. */
const sansReponse = (p, niveau) => (niveau === 'approfondi' ? liste(p.ordreApp) : p.ordre)
  .filter((id) => !p.reponses[id] && liste(p.ajoutees).includes(id));

function nouvellePartie(ctx) {
  // Les mêmes questions dans le même ordre pour tout le monde (contrat, 23/12/2026) : l'ordre du fichier.
  ctx.partie = { ordre: ctx.rapides.map((q) => q.id), reponses: {}, pos: 0, fini: false, niveau: 'rapide' };
  ecrire(ctx.partie);
}

/** Questions d'un niveau pour le calcul : le test approfondi porte sur les deux niveaux. */
const questionsCalcul = (ctx, niveau) => (niveau === 'approfondi' ? [...ctx.rapides, ...ctx.approf] : ctx.rapides);

function remplir(el, ...enfants) {
  el.replaceChildren(...enfants.flat(Infinity).filter((e) => e instanceof Node));
}
function enHaut(focusSur) {
  window.scrollTo(0, 0);
  if (focusSur) focusSur.focus({ preventScroll: true });
}

function mention() {
  return h('p', { class: 'bouss-mention' }, icone('info', 18), h('span', null, MENTION));
}

/** Lien vers « Comment marche le test ? » (accueil du test et bas du résultat). */
function lienComment() {
  return h('a', { class: 'lien-suite bouss-lien-comment', href: '#/boussole/comment' }, icone('info', 18), h('span', null, 'Comment marche le test ?'), icone('suite', 18));
}

// ---------- Accueil du test ----------

function ecranAccueil(ctx) {
  const p = ctx.partie;
  const repondues = p ? p.ordre.filter((id) => p.reponses[id]).length : 0;
  const manquantes = p ? sansReponse(p, estApp(p) ? 'approfondi' : 'rapide').length : 0;
  const titre = h('h2', { class: 'bouss-titre', tabindex: '-1' }, NOM_TEST);
  remplir(ctx.zone,
    h('div', { class: 'bouss-intro' },
      h('span', { class: 'bouss-intro-icone', 'aria-hidden': 'true' }, icone('boussole', 30)),
      titre,
      h('p', null, `${ctx.rapides.length} questions sur des sujets de la campagne. À la fin, vous voyez les 4 candidats dont les positions sont les plus proches des vôtres, puis, si vous voulez, le classement de tous.`),
      ctx.profils ? h('p', { class: 'bouss-intro-profil' }, h('strong', null, `Dès ${MIN_REPONSES_PROFIL} réponses, vous découvrez aussi votre profil politique`), ' : un nom qui résume vos idées.') : null),
    h('ul', { class: 'bouss-regles' },
      h('li', null, icone('coche', 18), h('span', null, 'Pendant les questions, aucun candidat n’est montré : seulement la question et les réponses possibles.')),
      h('li', null, icone('coche', 18), h('span', null, 'Un mot difficile ? Touchez « ? » à côté de la question.')),
      h('li', null, icone('coche', 18), h('span', null, 'Vous ne savez pas ? Répondez « Sans avis » : la question ne compte pas.')),
      h('li', null, icone('coche', 18), h('span', null, 'Un sujet compte beaucoup, ou peu, pour vous ? Dites-le juste sous la question : sinon, il compte normalement.')),
      ctx.approf.length ? h('li', null, icone('coche', 18), h('span', null, `À la fin, vous pourrez affiner avec ${ctx.approf.length} questions de plus.`)) : null,
      h('li', null, icone('coche', 18), h('span', null, 'Vos réponses restent sur cet appareil : rien n’est envoyé.'))),
    mention(),
    lienComment(),
    ligneCompteur(),
    manquantes ? h('p', { class: 'bouss-change' }, icone('info', 18),
      h('span', null, `Le test a changé depuis votre dernière visite : ${pluriel(manquantes, 'nouvelle question', 'nouvelles questions')}. Vos autres réponses sont gardées.`)) : null,
    h('div', { class: 'quiz-actions' },
      repondues
        ? [h('button', { class: 'btn-quiz', type: 'button', onclick: () => ecranQuestion(ctx, true) },
          estApp(p) ? `Reprendre le test approfondi, question ${p.posApp + 1} sur ${p.ordreApp.length}` : `Reprendre à la question ${p.pos + 1} sur ${p.ordre.length}`),
        boutonRefaire(() => { nouvellePartie(ctx); ecranAccueil(ctx); })]
        : h('button', { class: 'btn-quiz', type: 'button', onclick: () => { if (!ctx.partie) nouvellePartie(ctx); ecranQuestion(ctx, true); } }, 'Faites le test')));
  enHaut(null);
}

// ---------- Aide « ? » ----------

/** L'aide d'une question : `aide.texte`, puis la définition des `termes` du glossaire (sans `aide` : les mots repérés dans la question). */
export function contenuAide(q, glossaire) {
  const aide = q && q.aide && typeof q.aide === 'object' ? q.aide : null;
  const texte = aide && typeof aide.texte === 'string' && aide.texte.trim() ? aide.texte.trim() : null;
  let ids = aide ? liste(aide.termes).filter((t) => typeof t === 'string') : [];
  if (!aide && glossaire) {
    // Pas encore d'aide rédigée : les mots du glossaire présents dans la question, le contexte et les options.
    const dejaVus = new Set();
    for (const t of [q.question, q.contexte, ...B.optionsDe(q).map((o) => o.libelle)]) {
      if (typeof t !== 'string') continue;
      for (const x of reperer(t, glossaire, dejaVus).passages) { dejaVus.add(x.id); ids.push(x.id); }
    }
  }
  const termes = glossaire ? [...new Set(ids)].map((id) => glossaire.termes.get(id)).filter((t) => t && t.terme && t.definition).slice(0, 5) : [];
  return texte || termes.length ? { texte, termes } : null;
}

function blocAide(q, glossaire) {
  const contenu = contenuAide(q, glossaire);
  if (!contenu) return { bouton: null, panneau: null };
  const id = `aide-${q.id}`;
  const panneau = h('div', { class: 'bouss-aide', id, hidden: true, role: 'region', 'aria-label': 'Pour comprendre la question' },
    h('p', { class: 'bouss-aide-titre' }, icone('info', 16), 'Pour comprendre'),
    contenu.texte ? h('p', { class: 'bouss-aide-texte' }, contenu.texte) : null,
    contenu.termes.length ? h('dl', { class: 'bouss-aide-termes' }, contenu.termes.map((t) => [h('dt', null, t.terme), h('dd', null, t.definition)])) : null);
  const bouton = h('button', { class: 'bouss-aide-btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': 'Aide : expliquer la question' },
    h('span', { 'aria-hidden': 'true' }, '?'));
  bouton.addEventListener('click', () => {
    const ouvrir = panneau.hidden;
    panneau.hidden = !ouvrir;
    bouton.setAttribute('aria-expanded', String(ouvrir));
  });
  return { bouton, panneau };
}

// ---------- Une question ----------

function ecranQuestion(ctx, focus) {
  const p = ctx.partie;
  const app = estApp(p);
  const ordre = app ? p.ordreApp : p.ordre;
  const cle = app ? 'posApp' : 'pos';
  const pos = p[cle];
  const q = ctx.parId.get(ordre[pos]);
  const total = ordre.length;
  const derniere = pos === total - 1;
  const options = B.optionsDe(q);
  const a = axeDe(q);
  const titreQ = h('h2', { class: 'quiz-question bouss-question', id: 'bouss-question', tabindex: '-1' }, q.question);
  const aide = blocAide(q, ctx.glossaire);
  const boutons = new Map();
  const sansAvis = h('button', { class: 'bouss-sans-avis', type: 'button', 'aria-pressed': 'false', onclick: () => choisir(null) }, 'Sans avis');
  // Importance en 3 niveaux (contrat, 21/12/2026), entre la question et les réponses (24/12/2026) : « Normal » d'office,
  // modifiable avant de répondre ; grisée seulement avec « Sans avis ».
  const niveauChoisi = () => {
    const r = p.reponses[q.id];
    if (r && typeof r.option === 'string') return B.importanceDe(r);
    return B.importanceDe({ importance: p.importances && p.importances[q.id] });
  };
  const niveaux = new Map();
  const importance = h('div', { class: 'bouss-importance', role: 'radiogroup', 'aria-labelledby': 'bouss-importance-titre' },
    h('div', { class: 'bouss-importance-tete' },
      h('p', { class: 'bouss-importance-titre', id: 'bouss-importance-titre' }, 'Ce sujet compte pour vous :'),
      h('p', { class: 'bouss-importance-aide' })),
    h('div', { class: 'bouss-importance-choix' }, B.IMPORTANCES.map((n) => {
      const b = h('button', { class: `bouss-importance-btn niveau-${n.id}`, type: 'button', role: 'radio', 'aria-checked': 'false',
        onclick: () => {
          const r = p.reponses[q.id];
          if (r && r.option === null) return;
          p.importances = { ...p.importances, [q.id]: n.id };
          if (r) { r.importance = n.id; delete r.important; }
          ecrire(p);
          maj();
        } }, n.court);
      niveaux.set(n.id, b);
      return b;
    })));
  const suite = h('button', { class: 'btn-quiz', type: 'button' }, derniere ? 'Voir le résultat' : 'Suivante');
  const avant = h('button', { class: 'btn-quiz secondaire bouss-avant', type: 'button', 'aria-label': 'Question précédente', disabled: pos === 0 }, icone('retour', 22));
  const compteur = h('p', { class: 'bouss-rappel', 'aria-live': 'polite' });
  const barre = h('ol', { class: 'quiz-barre', 'aria-hidden': 'true' });

  const combien = h('p', { class: 'bouss-combien', 'aria-live': 'polite' });
  let trop = false;
  const ordonnee = q.ordonnee === true;
  const echelle = ordonnee ? options.filter((o) => o.id !== 'autre') : options;
  const horsEchelle = ordonnee ? options.filter((o) => o.id === 'autre') : [];
  const bouton = (o) => {
    const b = h('button', { class: 'bouss-option', type: 'button', 'aria-pressed': 'false', onclick: () => choisir(o.id) },
      h('span', { class: 'bouss-option-point', 'aria-hidden': 'true' }), h('span', { class: 'bouss-option-texte' }, o.libelle || o.id));
    boutons.set(o.id, b);
    return b;
  };

  // 1 ou 2 réponses (contrat, 24/12/2026) : toucher une réponse choisie l'enlève ; une 3e ne remplace rien, on l'explique.
  function choisir(option) {
    const avantR = p.reponses[q.id];
    const niveau = niveauChoisi();
    trop = false;
    if (option === null) p.reponses[q.id] = { option: null, importance: 'normal' };
    else {
      let choisies = B.optionsLecteur(q, avantR);
      if (choisies.includes(option)) choisies = choisies.filter((o) => o !== option);
      else if (choisies.length >= B.MAX_REPONSES) trop = true;
      else choisies = [...choisies, option];
      if (!choisies.length) delete p.reponses[q.id];
      else {
        const r = { option: choisies[0], importance: niveau };
        if (choisies[1]) r.option2 = choisies[1];
        p.reponses[q.id] = r;
      }
    }
    ecrire(p);
    maj();
  }
  function maj() {
    const r = p.reponses[q.id];
    const choisies = B.optionsLecteur(q, r);
    for (const [id, b] of boutons) b.setAttribute('aria-pressed', String(choisies.includes(id)));
    combien.textContent = trop ? '2 maximum : touchez-en une pour l’enlever.' : 'Choisissez 1 ou 2 réponses.';
    combien.classList.toggle('trop', trop);
    sansAvis.setAttribute('aria-pressed', String(!!r && r.option === null));
    const passe = !!r && r.option === null;
    const choix = passe ? null : niveauChoisi();
    importance.classList.toggle('inactive', passe);
    for (const [id, b] of niveaux) {
      b.disabled = passe;
      b.setAttribute('aria-checked', String(choix === id));
    }
    importance.querySelector('.bouss-importance-aide').textContent = passe
      ? 'Sans avis : ne compte pas'
      : choix === 'tres' ? 'Compte double' : choix === 'peu' ? 'Compte pour moitié' : '';
    suite.disabled = !r;
    const n = B.nbReponses(questionsCalcul(ctx, app ? 'approfondi' : 'rapide'), p.reponses);
    const manque = B.MIN_REPONSES - n;
    const manqueProfil = ctx.profils ? MIN_REPONSES_PROFIL - n : 0;
    compteur.textContent = manque > 0 ? `Encore ${pluriel(manque, 'réponse')} pour voir le résultat`
      : manqueProfil > 0 ? `Encore ${pluriel(manqueProfil, 'réponse')} pour votre profil`
        : app ? 'Vos réponses du test rapide sont gardées' : 'Assez de réponses pour voir le résultat à la fin';
    compteur.classList.toggle('assez', manque <= 0 && manqueProfil <= 0);
    remplir(barre, ordre.map((id, i) => {
      const x = p.reponses[id];
      return h('li', { class: i === pos ? 'actuelle' : x ? (x.option === null ? 'sans-avis' : 'repondue') : '' });
    }));
  }
  suite.addEventListener('click', () => {
    if (!p.reponses[q.id]) return;
    if (derniere) {
      if (app) { p.finiApp = true; p.niveau = 'rapide'; } else p.fini = true;
      p.edition = EDITION_TEST;
      ecrire(p);
      ecranFin(ctx, app ? 'approfondi' : 'rapide', true);
      return;
    }
    p[cle] += 1;
    ecrire(p);
    ecranQuestion(ctx, true);
  });
  avant.addEventListener('click', () => {
    if (p[cle] === 0) return;
    p[cle] -= 1;
    ecrire(p);
    ecranQuestion(ctx, true);
  });

  remplir(ctx.zone,
    h('div', { class: 'quiz-progression' },
      app ? h('p', { class: 'bouss-niveau' }, 'Test approfondi') : null,
      h('p', { class: 'quiz-compteur bouss-compteur' }, h('strong', null, `${pos + 1} / ${total}`), compteur),
      barre),
    h('p', { class: `etiquette quiz-sujet axe-${a.id}` },
      h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)),
      [a.court, typeof q.sujet === 'string' && q.sujet.trim() ? q.sujet : null].filter(Boolean).join(' · ')),
    h('div', { class: 'bouss-question-rang' }, titreQ, aide.bouton),
    aide.panneau,
    typeof q.contexte === 'string' && q.contexte.trim() ? h('div', { class: 'bouss-contexte' }, h('p', null, q.contexte), sourceMini(q.source_contexte)) : null,
    importance,
    combien,
    h('div', { class: 'bouss-options' + (ordonnee ? ' ordonnee' : ''), role: 'group', 'aria-labelledby': 'bouss-question' },
      h('div', { class: 'bouss-echelle' }, echelle.map(bouton)),
      horsEchelle.map(bouton)),
    h('div', { class: 'quiz-suite bouss-suite' }, h('div', { class: 'bouss-suite-rang' }, avant, sansAvis, suite)));
  maj();
  if (focus) enHaut(titreQ);
}

// ---------- Fin : pas assez de réponses, ou résultat ----------

function ecranFin(ctx, niveau, focus) {
  const p = ctx.partie;
  const r = B.calculer(questionsCalcul(ctx, niveau), p.reponses, ctx.candidats, { niveau, groupes: ctx.groupes });
  if (!r.pret) { ecranPasAssez(ctx, r, focus); return; }
  ecranResultat(ctx, niveau, r, focus);
  compterTestTermine(niveau); // statistiques anonymes : une fois par navigateur et par niveau
}

function ecranPasAssez(ctx, r, focus) {
  const p = ctx.partie;
  const sansAvis = p.ordre.filter((id) => p.reponses[id] && p.reponses[id].option === null).length;
  const premiere = p.ordre.findIndex((id) => !p.reponses[id] || p.reponses[id].option === null);
  const titre = h('h2', { class: 'bouss-titre', tabindex: '-1' }, 'Pas assez de réponses');
  remplir(ctx.zone,
    h('div', { class: 'bouss-pas-assez' },
      h('span', { class: 'bouss-intro-icone', 'aria-hidden': 'true' }, icone('boussole', 30)),
      titre,
      h('p', null, `Vous avez donné ${pluriel(r.nbReponses, 'réponse')} sur ${p.ordre.length} questions${sansAvis ? ` (et ${sansAvis} « Sans avis »)` : ''}. Il en faut au moins ${B.MIN_REPONSES} pour comparer de façon juste : encore ${pluriel(B.MIN_REPONSES - r.nbReponses, 'réponse')}.`),
      h('p', { class: 'bouss-note' }, 'Aucun résultat, même partiel, n’est montré avant.')),
    h('div', { class: 'quiz-actions' },
      premiere >= 0 ? h('button', { class: 'btn-quiz', type: 'button', onclick: () => {
        p.fini = false; p.niveau = 'rapide'; p.pos = premiere; ecrire(p); ecranQuestion(ctx, true);
      } }, 'Reprendre les questions sans avis') : null,
      boutonRefaire(() => { nouvellePartie(ctx); ecranAccueil(ctx); })));
  if (focus) enHaut(titre);
}

// Repliés ouverts pendant la visite : au retour du détail, le résultat se remet comme il était.
const ouverts = new Set();
function replie(cle, ...enfants) {
  const d = h('details', { class: cle.startsWith('carte:') ? 'bouss-detail' : 'bouss-replie' }, ...enfants);
  d.open = ouverts.has(cle);
  d.addEventListener('toggle', () => { if (d.open) ouverts.add(cle); else ouverts.delete(cle); });
  return d;
}

const RAISONS = {
  aucune: () => 'aucune position connue sur vos questions',
  peu: (x, min) => `${pluriel(x.communes, 'question')} en commun, il en faut ${min}`,
  moitie: (x) => `${pluriel(x.communes, 'question')} en commun, moins de la moitié de vos réponses`,
  tiers: (x) => `${pluriel(x.communes, 'question')} en commun, moins du tiers de vos réponses`,
};

function ecranResultat(ctx, niveau, r, focus, garderDefilement = false) {
  const p = ctx.partie;
  const app = niveau === 'approfondi';
  const questions = questionsCalcul(ctx, niveau);
  const sansAvis = questions.filter((q) => p.reponses[q.id] && p.reponses[q.id].option === null).length;
  const retires = lireRetires();
  const top = B.premiersSansRetires(r, retires); // les candidats retirés par le lecteur sortent du top et du partage
  const serre = B.resultatSerre(r);
  p.vu = niveau;
  if (r.resultats.length) p.resultat = { niveau, le: new Date().toISOString(), top: top.map((x) => x.candidat.id) };
  ecrire(p);
  const redessiner = () => {
    const y = window.scrollY;
    ecranResultat(ctx, niveau, r, false, true);
    window.scrollTo(0, y);
  };

  const titre = h('h2', { class: 'bouss-titre-resultat', tabindex: '-1' },
    serre ? 'Les candidats les plus proches de vos réponses, de peu' : 'Les candidats les plus proches de vos réponses');
  const prof = calculerProfil(questions, p.reponses, ctx.profils);
  const profil = prof ? blocProfil(prof, niveau) : null;
  const min = app ? B.MIN_COMMUNES_APPROFONDI : B.MIN_COMMUNES;
  const nbCompares = `${pluriel(r.compares.length, 'candidat')} comparé${r.compares.length > 1 ? 's' : ''} sur ${r.nbSuivis} déclarés`;
  const lecteur = `Calculé sur vos ${r.nbReponses} réponses${sansAvis ? `, sans les ${sansAvis} « Sans avis »` : ''}.`;
  const exclus = [...r.exclus].sort((x, y) => String(vu(x).nom).localeCompare(String(vu(y).nom), 'fr'));
  const blocExclus = exclus.length ? replie(`exclus:${niveau}`,
    h('summary', null, `Pas assez de positions connues pour comparer (${exclus.length})`, icone('suite', 16)),
    h('p', { class: 'aide' }, app
      ? `Il faut au moins ${min} questions en commun avec vous, et au moins le tiers de vos réponses. Un candidat qui ne s’est pas prononcé ne compte ni pour ni contre.`
      : `Il faut au moins ${min} questions en commun avec vous, et au moins la moitié de vos réponses. Un candidat qui ne s’est pas prononcé ne compte ni pour ni contre.`),
    h('ul', { class: 'bouss-exclus' }, exclus.map((x) => h('li', null, h('a', { href: `#/candidat/${x.candidat.id}` }, vu(x).nom || nomCourt(x.candidat)),
      h('span', { class: 'gris' }, ` · ${(RAISONS[x.raison] || RAISONS.aucune)(x, min)}`))))) : null;

  // Les deux résultats existent : on passe de l'un à l'autre.
  const bascule = p.fini && p.finiApp ? h('div', { class: 'bouss-bascule', role: 'group', 'aria-label': 'Quel résultat' },
    ['rapide', 'approfondi'].map((n) => h('button', { class: 'bouss-bascule-btn', type: 'button', 'aria-pressed': String(n === niveau),
      onclick: () => { if (n !== niveau) ecranFin(ctx, n, true); } },
    n === 'rapide' ? `Test rapide (${ctx.rapides.length})` : `Test approfondi (${ctx.rapides.length + ctx.approf.length})`))) : null;

  let corps;
  if (!r.resultats.length) {
    corps = [
      h('p', { class: 'vide' }, `Moins de ${B.NB_RESULTATS} candidats ont pris position sur assez de vos questions : le test ne montre pas de résultat, pour ne mettre personne en avant seul. Répondez à plus de questions, ou revenez quand d’autres positions auront été relevées.`),
      blocExclus,
    ];
  } else if (!top.length) {
    // Le lecteur a retiré presque tous les comparés : jamais un seul candidat mis en avant.
    corps = [
      h('p', { class: 'vide' }, `Vous avez retiré de votre top presque tous les candidats comparés : il en reste moins de ${B.NB_RESULTATS}. Le test ne met personne en avant seul. Le classement complet reste visible ci-dessous.`),
      blocRetirer(r, retires, redessiner),
      blocTous(r, niveau, top, retires),
      blocExclus,
    ];
  } else {
    corps = [
      serre ? encadreSerre(serre) : null,
      notePourcentage(),
      h('ol', { class: 'bouss-resultats' }, top.map((x, i) => h('li', null, carteResultat(x, i + 1, r.nbReponses, r.compares)))),
      top.length > B.NB_RESULTATS ? h('p', { class: 'aide bouss-egalite' }, 'Égalité au 4e rang : les candidats à égalité sont tous montrés.') : null,
      r.compares.some((x) => B.estRetire(x, retires)) ? h('p', { class: 'aide bouss-egalite' }, 'Les candidats que vous avez retirés ne sont pas dans ce top : leur rang reste visible dans le classement complet.') : null,
      blocPartage(top, niveau, prof ? prof.nom : null),
      blocRetirer(r, retires, redessiner),
      blocTous(r, niveau, top, retires),
      blocExclus,
    ];
  }
  const manquantes = sansReponse(p, niveau);
  const change = manquantes.length
    ? h('div', { class: 'bouss-change' }, icone('info', 18), h('div', null,
      h('p', null, `Le test a changé : ${pluriel(manquantes.length, 'nouvelle question', 'nouvelles questions')}. Ce résultat est calculé sur vos réponses aux questions du test d’aujourd’hui.`),
      h('button', { class: 'btn-quiz', type: 'button', onclick: () => {
        if (app) { p.niveau = 'approfondi'; p.posApp = p.ordreApp.indexOf(manquantes[0]); } else { p.niveau = 'rapide'; p.pos = p.ordre.indexOf(manquantes[0]); }
        ecrire(p); ecranQuestion(ctx, true);
      } }, 'Reprendre le test'))) : null;

  remplir(ctx.zone,
    h('p', { class: 'bouss-niveau' }, app ? `Test approfondi · ${questions.length} questions` : `Test rapide · ${questions.length} questions`),
    bascule,
    change,
    profil,
    titre,
    mention(),
    h('p', { class: 'bouss-lecteur' }, h('strong', null, nbCompares), `. ${lecteur}`),
    corps,
    !app ? blocAffiner(ctx) : null,
    carteNotifications(p, niveau),
    h('div', { class: 'quiz-actions' },
      h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => {
        if (app) { p.finiApp = false; p.niveau = 'approfondi'; p.posApp = 0; } else { p.fini = false; p.niveau = 'rapide'; p.pos = 0; }
        ecrire(p); ecranQuestion(ctx, true);
      } }, 'Modifier mes réponses'),
      boutonRefaire(() => { nouvellePartie(ctx); ecranAccueil(ctx); })),
    lienComment(),
    h('p', { class: 'quiz-note' }, 'Vos réponses et vos résultats restent sur cet appareil : rien n’est envoyé.'));
  if (focus) enHaut(profil ? profil.querySelector('h2') : titre); else if (!garderDefilement) window.scrollTo(0, 0);
}

/** Résultat serré (contrat, 21/12/2026) : avant les 4 premiers. */
function encadreSerre(serre) {
  return h('div', { class: 'bouss-serre', role: 'note' },
    h('p', { class: 'bouss-serre-titre' }, icone('egal', 18), 'Un résultat serré'),
    h('p', null, `Vos réponses ne départagent pas nettement les candidats : les plus proches sont tous entre ${serre.de} % et ${serre.a} %. Cela arrive quand on choisit souvent les réponses du milieu, ou qu’on mêle des idées de plusieurs camps. Regardez le détail de chacun : c’est sur les sujets qui comptent pour vous que les différences se font.`));
}

// ---------- Profil politique du lecteur ----------

/**
 * En tête du résultat (contrat, 19/12/2026) : « Tes réponses dessinent un profil », son nom (sans texte en dessous), les 4 jauges
 * avec leur mot d'intensité, les familles politiques proches, et « Comment c'est calculé ? ». Jamais « Tu es… ».
 */
function blocProfil(prof, niveau) {
  const pr = prof.profil; // le prototype des familles proches, null si moins de 3 sujets penchent
  const familles = (pr && Array.isArray(pr.familles_proches) ? pr.familles_proches : [])
    .filter((f) => f !== 'inclassable' && FAMILLES[f]).map((f) => FAMILLES[f]);
  const jauge = (axe) => {
    const x = prof.axes[axe];
    const l = LIBELLES_AXES[axe];
    const pos = Math.round(((x.valeur + 1) / 2) * 1000) / 10;
    return h('li', { class: 'profil-axe' + (x.assez ? '' : ' sans-assez') },
      h('p', { class: 'profil-axe-tete' }, h('strong', null, l.nom), h('span', { class: 'profil-axe-mot' }, texteJauge(axe, x))),
      h('div', { class: 'profil-jauge', role: 'img',
        'aria-label': x.assez ? `${l.nom} : ${texteJauge(axe, x)}, entre « ${l.moinsLong} » et « ${l.plusLong} »` : `${l.nom} : pas assez de réponses sur ce sujet` },
      h('span', { class: 'profil-jauge-milieu' }),
      x.assez ? h('span', { class: 'profil-jauge-point', style: { left: `${pos}%` } }) : null),
      h('p', { class: 'profil-poles', 'aria-hidden': 'true' }, h('span', null, l.moinsLong), h('span', null, l.plusLong)));
  };
  const comment = h('details', { class: 'profil-comment' },
    h('summary', null, 'Comment c’est calculé ?', icone('suite', 16)),
    h('ul', null, COMMENT_CALCULE.map((t) => h('li', null, t))));
  return h('section', { class: 'profil', 'aria-labelledby': `profil-titre-${niveau}` },
    h('h2', { class: 'profil-intro', id: `profil-titre-${niveau}`, tabindex: '-1' }, 'Tes réponses dessinent un profil'),
    prof.nom ? h('p', { class: 'profil-nom' }, prof.nom) : h('p', { class: 'profil-incomplet' }, texteIncomplet(prof.nb)),
    h('ul', { class: 'profil-axes' }, AXES_PROFIL.map(jauge)),
    familles.length ? h('p', { class: 'profil-familles' }, h('strong', null, 'Familles politiques proches : '), familles.join(', ')) : null,
    comment);
}

/** « Affiner avec 30 questions de plus » : proposé à la fin du test rapide, tant que le test approfondi n'est pas fini. */
function blocAffiner(ctx) {
  const p = ctx.partie;
  const n = ctx.approf.length;
  if (!n) return null;
  if (p.finiApp) {
    return h('button', { class: 'lien-echiquier bouss-affiner fait', type: 'button', onclick: () => ecranFin(ctx, 'approfondi', true) },
      h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('boussole', 22)),
      h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Voir le résultat du test approfondi'),
        h('span', null, `Sur les ${ctx.rapides.length + n} questions`)),
      icone('suite', 20));
  }
  const commence = Array.isArray(p.ordreApp) && p.ordreApp.some((id) => p.reponses[id]);
  const fait = commence ? p.ordreApp.filter((id) => p.reponses[id]).length : 0;
  return h('section', { class: 'bouss-affiner-carte', 'aria-labelledby': 'titre-affiner' },
    h('h3', { class: 'bouss-affiner-titre', id: 'titre-affiner' }, 'Envie d’un résultat plus précis ?'),
    h('p', null, `${n} questions de plus, sur d’autres sujets. Vos réponses du test rapide sont gardées : le nouveau résultat portera sur les ${ctx.rapides.length + n} questions.`),
    h('button', { class: 'btn-quiz', type: 'button', onclick: () => {
      if (!Array.isArray(p.ordreApp) || !p.ordreApp.length) { p.ordreApp = ctx.approf.map((q) => q.id); p.posApp = 0; }
      p.niveau = 'approfondi';
      p.finiApp = false;
      ecrire(p);
      ecranQuestion(ctx, true);
    } }, commence ? `Reprendre le test approfondi (${fait} / ${p.ordreApp.length})` : `Affiner avec ${n} questions de plus`));
}

/** Carte des notifications sous le résultat (contrat, 19/12/2026) : jamais d'activation sans ce clic ; « Plus tard » la masque pour ce résultat. */
function carteNotifications(p, niveau) {
  if (p.plusTard && p.plusTard[niveau]) return null;
  const prop = propositionNotifications();
  if (!prop) return null;
  const message = h('p', { class: 'bouss-notif-message', 'aria-live': 'polite' });
  const carte = h('section', { class: 'bouss-notif', 'aria-labelledby': 'titre-notif-test' });
  const plusTard = h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => {
    p.plusTard = { ...(p.plusTard || {}), [niveau]: true };
    ecrire(p);
    carte.remove();
  } }, 'Plus tard');
  const activer = prop === 'possible' ? h('button', { class: 'btn-quiz', type: 'button' }, 'Activer les notifications') : null;
  if (activer) {
    activer.addEventListener('click', async () => {
      activer.disabled = true;
      message.textContent = 'Un instant…';
      const issue = await activerNotifications();
      if (issue === 'actif') {
        carte.replaceChildren(h('p', { class: 'bouss-notif-titre', id: 'titre-notif-test' }, icone('coche', 20), 'Notifications activées'),
          h('p', null, 'Vous recevrez l’essentiel à 6 h 55, 11 h 55 et 19 h 55. ', h('a', { href: '#/notifications' }, 'Choisir les heures')));
        return;
      }
      activer.disabled = false;
      message.textContent = issue === 'refuse'
        ? 'Les notifications sont refusées dans ce navigateur. Vous pouvez changer d’avis dans ses réglages.'
        : issue === 'echec' ? 'Les notifications n’ont pas pu être activées. Réessayez plus tard.' : '';
    });
  }
  // append() du DOM écrirait « null » pour un enfant absent (hors iPhone, pas de ligne « écran d'accueil ») : filtré.
  carte.append(...[
    h('div', { class: 'bouss-notif-tete' },
      h('span', { class: 'bouss-notif-icone', 'aria-hidden': 'true' }, icone('cloche', 22)),
      h('span', { class: 'bouss-notif-etiquette' }, 'Le savais-tu ?')),
    h('p', { class: 'bouss-notif-titre', id: 'titre-notif-test' }, 'Isoloir, c’est aussi l’actu en direct'),
    h('p', { class: 'bouss-notif-texte' }, 'Présidentielle et géopolitique : l’essentiel à 6 h 55, 11 h 55 et 19 h 55. Tu choisis les heures.'),
    prop === 'ecran-accueil' ? h('p', null, 'Sur iPhone, ajoute d’abord Isoloir à l’écran d’accueil depuis Safari. ', h('a', { href: 'installer/' }, 'Voir comment')) : null,
    h('div', { class: 'bouss-notif-actions' }, activer, plusTard),
    message].filter(Boolean));
  return carte;
}

// ---------- Partager mes résultats ----------

function blocPartage(top, niveau, nomProfil = null) {
  const lignes = top.map((x) => ligneImage({ ...x, candidat: vu(x) }));
  const texte = texteTop(lignes.map((l) => l.nom), undefined, nomProfil);
  // L'image est préparée dès l'affichage : au toucher, la feuille de partage s'ouvre tout de suite (Safari l'exige).
  let image = null;
  const preparer = () => {
    if (!image) image = fabriquerImage({ lignes, niveau, profil: nomProfil, logo: 'icones/icone-512.png' }).catch((e) => { image = null; throw e; });
    return image;
  };
  const auCalme = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  auCalme(() => { preparer().catch(() => {}); });
  const message = h('p', { class: 'bouss-partage-message', role: 'status' });
  const bouton = h('button', { class: 'btn-quiz bouss-partager', type: 'button' }, icone('partager', 20), h('span', null, 'Partager mes résultats'));
  bouton.addEventListener('click', async () => {
    message.textContent = '';
    let blob;
    try { blob = await preparer(); } catch { message.textContent = 'L’image n’a pas pu être fabriquée sur ce navigateur.'; return; }
    const issue = await partagerImage(blob, texte);
    message.textContent = messagePartage(issue) || '';
  });
  return h('div', { class: 'bouss-partage' },
    bouton,
    h('p', { class: 'bouss-partage-aide' }, 'Une image de votre top, à envoyer en message. Ni vos réponses ni les questions ne sont dedans.'),
    message);
}

// ---------- Les 4 premiers, puis tous ----------

/** Carte d'un des premiers (même taille pour chacun) : rang, photo, nom, proximité, accords et désaccords forts dépliables. */
function carteResultat(x, rang, n, compares) {
  const c = x.candidat; // pour des candidatures liées : le membre dont les positions sont comparées
  const v = vu(x);
  const { accords, desaccords } = B.pointsForts(x.details);
  const ligne = (d) => {
    const q = d.q;
    const libelle = (id) => (B.optionsDe(q).find((o) => o.id === id) || {}).libelle || id;
    const rep = B.reponseDe(q, c.id);
    // Deux réponses du candidat : on montre celle qu'il partage avec le lecteur, sinon la première.
    const sienne = d.optionsCandidat.find((o) => d.optionsLecteur.includes(o)) || d.optionsCandidat[0];
    const r = B.reponsePour(rep, sienne);
    const dit = r && typeof r.formulation === 'string' && r.formulation.trim() ? r.formulation : libelle(sienne);
    return h('li', { class: 'bouss-point' },
      h('p', { class: 'bouss-point-question' }, q.question),
      h('p', { class: 'bouss-point-ligne' }, h('span', { class: 'bouss-point-qui' }, 'Vous'), h('span', null, d.optionsLecteur.map(libelle).join(' + '), d.poids > 1 ? h('span', { class: 'bouss-point-important' }, ' · très important pour vous') : null)),
      h('p', { class: 'bouss-point-ligne' }, h('span', { class: 'bouss-point-qui' }, nomCourt(c)), h('span', null, dit)));
  };
  return h('article', { class: 'bouss-resultat', style: { '--c': couleurSure(v.couleur) } },
    h('div', { class: 'bouss-resultat-tete' },
      h('span', { class: 'bouss-rang', 'aria-label': `${rang}e` }, String(rang)),
      bulle(v, { taille: 'tete', lien: false }),
      h('div', { class: 'bouss-resultat-qui' },
        h('h3', { class: 'bouss-resultat-nom' }, v.nom || nomCourt(v)),
        v.parti ? h('p', { class: 'bouss-resultat-parti' }, v.parti) : null)),
    x.groupe ? surLesPositions(x) : null,
    h('div', { class: 'bouss-jauge', role: 'img', 'aria-label': `${x.pourcent} % de proximité` }, h('span', { style: { width: `${x.pourcent}%` } })),
    h('p', { class: 'bouss-proximite' }, h('strong', null, `${x.pourcent} % de proximité`), `, d’accord sur ${x.nbAccords} des ${x.communes} questions comparées`),
    h('p', { class: 'bouss-base' }, baseCalcul(x.communes, n)),
    x.peu ? h('p', { class: 'bouss-peu' }, icone('info', 14), 'Comparé sur peu de questions') : null,
    petitTexte(x, compares),
    replie(`carte:${c.id}`,
      h('summary', null, 'Des exemples d’accords et de désaccords', icone('suite', 16)),
      h('div', { class: 'bouss-detail-corps' },
        h('p', { class: 'bouss-detail-titre accord' }, icone('egal', 16), 'D’accord'),
        accords.length ? h('ul', { class: 'bouss-points' }, accords.map(ligne)) : h('p', { class: 'gris petit-texte' }, 'Pas d’accord fort.'),
        h('p', { class: 'bouss-detail-titre desaccord' }, icone('different', 16), 'Pas d’accord'),
        desaccords.length ? h('ul', { class: 'bouss-points' }, desaccords.map(ligne)) : h('p', { class: 'gris petit-texte' }, 'Pas de désaccord fort.'))),
    h('div', { class: 'bouss-resultat-actions' },
      h('a', { class: 'btn-quiz secondaire bouss-voir-detail', href: `#/boussole/detail/${c.id}` }, 'Voir tout le détail'),
      h('a', { class: 'lien-suite bouss-fiche', href: `#/candidat/${c.id}` }, x.groupe ? `Voir la fiche de ${nomCourt(c)}` : 'Voir sa fiche', icone('suite', 18))));
}

/** Le petit texte en 3 parties sous le pourcentage (contrat, 24/12/2026). */
function petitTexte(x, compares) {
  return h('div', { class: 'bouss-texte' }, B.texteProximite(x, compares).map((p) => h('p', null, h('strong', null, p.titre), ' ', p.texte)));
}

/** Part de vos réponses sur lesquelles la position du candidat est connue, en %. */
function partConnue(communes, n) { return n > 0 ? Math.min(100, Math.round((communes * 100) / n)) : 100; }

/** « Calculé sur 20 de vos 50 réponses (40 %) : sa position n’est connue que sur celles-ci. » */
function baseCalcul(communes, n) {
  return communes >= n ? `Calculé sur vos ${n} réponses : sa position est connue sur toutes.`
    : `Calculé sur ${communes} de vos ${n} réponses (${partConnue(communes, n)} %) : sa position n’est connue que sur celles-ci.`;
}

/** Ce que mesure le pourcentage, en tête des résultats et du classement complet. */
function notePourcentage() {
  return h('p', { class: 'bouss-note-pct' }, icone('info', 16), h('span', null, 'Le pourcentage ne compte que les questions où la position du candidat est connue : avec peu de positions connues, il peut être élevé malgré peu d’accords. ', h('strong', null, 'Refaites le test plus près de l’élection'), ' : les programmes seront plus complets, et votre résultat plus juste.'));
}

/** Candidatures liées : de qui viennent les positions comparées (« Calculé sur les positions de Marine Le Pen »). */
function surLesPositions(x, membre = x.candidat) {
  return h('p', { class: 'bouss-liees-sur' }, icone('info', 14),
    h('span', null, 'Calculé sur les positions de ', h('strong', null, membre.nom || nomCourt(membre)),
      x.groupe.membres.length > 1 ? ` · ${x.groupe.membres.length === 2 ? 'un seul des deux' : `un seul des ${x.groupe.membres.length}`} sera candidat` : null));
}

// ---------- Retirer des candidats de mon top (contrat, « Pour qui je ne voterai jamais », 21/12/2026) ----------

export const TEXTE_RETIRER = 'Il y a des candidats ou des partis pour lesquels vous ne voteriez jamais, quelle qu’en soit la raison ? Retirez-les de votre top. Le calcul ne change pas.';

/** Vrai si `parti` n'est pas un parti à cocher : vide, « Sans étiquette… » ou « Sans parti… » (accents et majuscules ignorés). */
export function sansParti(parti) {
  if (typeof parti !== 'string' || !parti.trim()) return true;
  return /^sans (etiquette|parti)\b/.test(parti.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
}
export const GROUPE_SANS_PARTI = 'Sans parti ou sans étiquette';

/**
 * Les lignes comparées regroupées par parti (ordre alphabétique des partis ; noms dans l'ordre). Les candidats sans parti
 * ou « Sans étiquette » (même avec un nom de mouvement entre parenthèses) vont dans un groupe final, `parti` vide, sans
 * case de parti (même règle que l'app 1.24).
 */
export function parParti(compares) {
  const groupes = new Map();
  for (const x of compares) {
    const parti = sansParti(vu(x).parti) ? '' : vu(x).parti.trim();
    if (!groupes.has(parti)) groupes.set(parti, []);
    groupes.get(parti).push(x);
  }
  const nom = (x) => String(vu(x).nom || x.candidat.id);
  return [...groupes.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b, 'fr')))
    .map(([parti, lignes]) => ({ parti, lignes: lignes.sort((a, b) => nom(a).localeCompare(nom(b), 'fr')) }));
}

/**
 * Bouton « Retirer des candidats de mon top », puis la liste des comparés par parti : une case par candidat, une par parti.
 * Aucun candidat n'est coché d'office. Chaque changement est gardé dans le navigateur et redessine le résultat.
 */
export function blocRetirer(r, retires, redessiner) {
  const cle = 'retirer';
  const ouvert = ouverts.has(cle);
  const id = 'bouss-retirer-liste';
  const bouton = h('button', { class: 'btn-quiz secondaire bouss-retirer-btn', type: 'button', 'aria-expanded': String(ouvert), 'aria-controls': id },
    icone('different', 18), h('span', null, retires.size ? `Retirer des candidats de mon top (${retires.size} retiré${retires.size > 1 ? 's' : ''})` : 'Retirer des candidats de mon top'));
  const changer = (lignes, coche) => {
    for (const x of lignes) for (const i of B.idsLigne(x)) { if (coche) retires.add(i); else retires.delete(i); }
    ecrireRetires(retires);
    redessiner();
  };
  const groupes = parParti(r.compares);
  const panneau = h('div', { class: 'bouss-retirer', id, hidden: !ouvert },
    h('p', { class: 'bouss-retirer-texte' }, TEXTE_RETIRER),
    groupes.map((g) => {
      const ligne = (x, avecParti) => {
        const c = h('input', { type: 'checkbox', class: 'bouss-retirer-case' });
        c.checked = B.estRetire(x, retires);
        c.addEventListener('change', () => changer([x], c.checked));
        return h('label', { class: 'bouss-retirer-ligne' }, c,
          bulle(vu(x), { taille: 'tete', lien: false }),
          h('span', { class: 'bouss-retirer-qui' }, h('span', { class: 'bouss-retirer-nom' }, vu(x).nom || nomCourt(x.candidat)),
            avecParti ? h('span', { class: 'bouss-retirer-sur' }, typeof vu(x).parti === 'string' && vu(x).parti.trim() ? vu(x).parti.trim() : 'Sans parti') : null));
      };
      // Un parti d'un seul candidat comparé : une seule case (le candidat, avec son parti dessous) ; sans parti : pas de case de parti.
      if (!g.parti) {
        return h('div', { class: 'bouss-retirer-parti' }, h('p', { class: 'bouss-retirer-groupe' }, GROUPE_SANS_PARTI),
          h('ul', { class: 'bouss-retirer-liste seul' }, g.lignes.map((x) => h('li', null, ligne(x, true)))));
      }
      if (g.lignes.length === 1) {
        return h('div', { class: 'bouss-retirer-parti' }, h('ul', { class: 'bouss-retirer-liste seul' }, g.lignes.map((x) => h('li', null, ligne(x, true)))));
      }
      const n = g.lignes.filter((x) => B.estRetire(x, retires)).length;
      const caseParti = h('input', { type: 'checkbox', class: 'bouss-retirer-case' });
      caseParti.checked = n === g.lignes.length;
      caseParti.indeterminate = n > 0 && n < g.lignes.length;
      caseParti.addEventListener('change', () => changer(g.lignes, caseParti.checked));
      return h('fieldset', { class: 'bouss-retirer-parti' },
        h('legend', { class: 'cache-visuel' }, g.parti),
        h('label', { class: 'bouss-retirer-tete' }, caseParti,
          h('span', null, h('strong', null, g.parti), h('span', { class: 'gris' }, ` · tout le parti (${pluriel(g.lignes.length, 'candidat')})`))),
        h('ul', { class: 'bouss-retirer-liste' }, g.lignes.map((x) => h('li', null, ligne(x, false)))));
    }),
    retires.size ? h('button', { class: 'btn-quiz secondaire bouss-retirer-remettre', type: 'button', onclick: () => { retires.clear(); ecrireRetires(retires); redessiner(); } }, 'Tout remettre') : null,
    h('p', { class: 'aide' }, 'Votre choix reste sur cet appareil et vaut pour le test rapide comme pour le test approfondi.'));
  bouton.addEventListener('click', () => {
    panneau.hidden = !panneau.hidden;
    if (panneau.hidden) ouverts.delete(cle); else ouverts.add(cle);
    bouton.setAttribute('aria-expanded', String(!panneau.hidden));
  });
  return h('section', { class: 'bouss-retirer-bloc' }, bouton, panneau);
}

/**
 * « Voir tous les candidats » : le classement complet, chaque ligne vers le même détail. Les candidats retirés du top par
 * le lecteur restent à leur rang, grisés, avec « Retiré par vous ».
 */
function blocTous(r, niveau, top = r.resultats, retires = new Set()) {
  if (r.compares.length <= top.length) return null;
  const cle = `tous:${niveau}`;
  const liste_ = h('ol', { class: 'bouss-tous', id: `bouss-tous-${niveau}`, hidden: !ouverts.has(cle) }, r.compares.map((x, i) => h('li', null,
    h('a', { class: 'bouss-tous-ligne' + (B.estRetire(x, retires) ? ' retire' : ''), href: `#/boussole/detail/${x.candidat.id}` },
      h('span', { class: 'bouss-tous-rang' }, String(i + 1)),
      bulle(vu(x), { taille: 'tete', lien: false }),
      h('span', { class: 'bouss-tous-qui' },
        h('span', { class: 'bouss-tous-nom' }, vu(x).nom || nomCourt(x.candidat)),
        B.estRetire(x, retires) ? h('span', { class: 'bouss-tous-retire' }, 'Retiré par vous') : null,
        h('span', { class: 'bouss-tous-nb' + (x.peu ? ' peu' : '') }, `d’accord sur ${x.nbAccords} des ${x.communes} comparée${x.communes > 1 ? 's' : ''}`, x.peu ? ' · comparé sur peu de questions' : null),
        x.communes < r.nbReponses ? h('span', { class: 'bouss-tous-base' }, `position connue sur ${partConnue(x.communes, r.nbReponses)} % de vos réponses`) : null),
      h('span', { class: 'bouss-tous-pct' }, `${x.pourcent} %`),
      icone('suite', 18)))));
  const bouton = h('button', { class: 'btn-quiz secondaire bouss-voir-tous', type: 'button', 'aria-expanded': String(!liste_.hidden), 'aria-controls': liste_.id });
  const dessiner = () => {
    bouton.replaceChildren(h('span', null, liste_.hidden ? `Voir tous les candidats (${r.compares.length})` : 'Masquer le classement complet'),
      icone('suite', 18));
    bouton.setAttribute('aria-expanded', String(!liste_.hidden));
  };
  bouton.addEventListener('click', () => {
    liste_.hidden = !liste_.hidden;
    if (liste_.hidden) ouverts.delete(cle); else ouverts.add(cle);
    dessiner();
  });
  dessiner();
  return h('section', { class: 'bouss-tous-bloc' },
    bouton,
    h('div', { class: 'bouss-tous-zone' },
      liste_.hidden ? null : null,
      liste_,
      h('p', { class: 'aide bouss-tous-aide', hidden: liste_.hidden }, 'Du plus proche au plus éloigné. Même avec le dernier, vous êtes d’accord sur quelque chose : touchez une ligne pour voir sur quoi.')));
}

// ---------- Détail des convergences et divergences (#/boussole/detail/<id>, #/boussole/autre ; contrat, 18/12/2026) ----------

/** Le dernier résultat regardé, recalculé ; `r` null si aucun test n'est fini ou s'il n'y a pas de classement. */
async function resultatEnregistre() {
  const d = await lireDonnees();
  const partie = d.rapides.length >= B.MIN_REPONSES ? charger(d.rapides, d.approf) : null;
  if (!partie || !(partie.fini || partie.finiApp)) return { r: null };
  const niveau = partie.vu === 'approfondi' && partie.finiApp ? 'approfondi' : partie.fini ? 'rapide' : 'approfondi';
  const questions = niveau === 'approfondi' ? [...d.rapides, ...d.approf] : d.rapides;
  const r = B.calculer(questions, partie.reponses, d.candidats, { niveau, groupes: d.groupes });
  return { questions, partie, niveau, r: r.pret && r.resultats.length ? r : null };
}

/** Sans résultat : on renvoie au test (aucun détail avant la fin, comme aucun résultat partiel). */
function pageSansResultat(titre) {
  return h('div', { class: 'page page-boussole' }, barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre),
      vide('Le détail s’affiche quand vous avez fini le test et vu votre résultat.'),
      h('div', { class: 'quiz-actions' }, h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Aller au test'))));
}

const GROUPES = [
  { cle: 'convergences', titre: 'D’accord', ton: 'convergence', vide: 'Aucune réponse identique sur vos questions.' },
  { cle: 'memeSens', titre: 'Même direction, mais pas la même réponse', ton: 'meme-sens', facultatif: true,
    note: 'L’un va plus loin que l’autre. Ce n’est pas un accord : chaque question compte seulement pour un demi-point.' },
  { cle: 'divergences', titre: 'Pas d’accord', ton: 'divergence', vide: 'Aucun désaccord sur vos réponses.' },
  { cle: 'sansPosition', titre: 'Sans position connue', ton: 'sans', vide: 'Sa position est connue sur toutes vos réponses.' },
];
const SIGNES = { daccord: 'egal', proche: 'tilde', oppose: 'different' };
const ETATS = { sans_position: 'Ne se prononce pas', ambigu: 'Position ambiguë', non_verifie: 'Pas encore vérifié' };

export async function vueDetailBoussole(id) {
  const { questions, partie, niveau, r } = await resultatEnregistre();
  const titre = 'Détail de vos réponses';
  if (!r) return pageSansResultat(titre);
  // Candidatures liées : la ligne du groupe, et le membre demandé (le retenu, ou un autre membre comparé).
  const x = r.compares.find((y) => (y.membresCompares || [y]).some((m) => m.candidat.id === id));
  if (!x) {
    return h('div', { class: 'page page-boussole' }, barreRetour(titre, '#/boussole'),
      h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre),
        vide('Ce candidat n’a pas assez de positions connues sur vos questions pour être comparé.'),
        h('div', { class: 'quiz-actions' }, h('a', { class: 'btn-quiz secondaire', href: '#/boussole' }, 'Retour au résultat'))));
  }
  const m = (x.membresCompares || [x]).find((y) => y.candidat.id === id); // le membre montré, avec sa proximité à lui
  const c = m.candidat;
  const d = B.detail(questions, partie.reponses, c);
  const nom = nomCourt(c);
  const rang = r.compares.indexOf(x) + 1;
  const autres = x.groupe ? x.membresCompares.filter((y) => y !== m) : [];
  const groupe = (g) => {
    const lignes = d[g.cle];
    if (g.facultatif && !lignes.length) return null;
    return h('section', { class: `bouss-groupe ${g.ton}` },
      h('h2', { class: 'bouss-groupe-titre' }, `${g.titre} (${lignes.length})`),
      g.note ? h('p', { class: 'aide bouss-groupe-note' }, g.note) : null,
      lignes.length ? h('ol', { class: 'bouss-lignes' }, lignes.map((l) => ligneDetail(l, nom))) : h('p', { class: 'bouss-groupe-vide' }, g.vide));
  };
  return h('div', { class: 'page page-boussole page-bouss-detail' },
    barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' },
      h('p', { class: 'etiquette bouss-detail-sur' }, `${niveau === 'approfondi' ? 'Test approfondi' : 'Test rapide'} · ${rang}e sur ${r.compares.length}`),
      x.groupe ? h('p', { class: 'bouss-liees-libelle' }, x.groupe.libelle) : null,
      h('a', { class: 'bouss-detail-tete', href: `#/candidat/${c.id}`, style: { '--c': couleurSure(c.couleur) } },
        bulle(c, { taille: 'tete', lien: false }),
        h('span', { class: 'bouss-resultat-qui' },
          h('h1', { class: 'bouss-resultat-nom' }, c.nom || nom),
          c.parti ? h('span', { class: 'bouss-resultat-parti' }, c.parti) : null),
        icone('suite', 20)),
      x.groupe ? surLesPositions(x, c) : null,
      autres.length ? h('ul', { class: 'bouss-liees-autres' }, autres.map((y) => h('li', null,
        h('a', { class: 'lien-suite', href: `#/boussole/detail/${y.candidat.id}` }, `Voir le détail pour ${y.candidat.nom || nomCourt(y.candidat)}`, icone('suite', 16))))) : null,
      h('div', { class: 'bouss-jauge', role: 'img', 'aria-label': `${m.pourcent} % de proximité` }, h('span', { style: { width: `${m.pourcent}%` } })),
      h('p', { class: 'bouss-proximite' }, h('strong', null, `${m.pourcent} % de proximité`), `, d’accord sur ${m.nbAccords} des ${m.communes} questions comparées`),
      h('p', { class: 'bouss-base' }, baseCalcul(m.communes, d.total)),
      m.peu ? h('p', { class: 'bouss-peu' }, icone('info', 14), 'Comparé sur peu de questions') : null,
      petitTexte(m, r.compares),
      h('p', { class: 'bouss-detail-resume' }, `Vos ${d.total} réponses, une par une : ${d.convergences.length} d’accord, ${d.memeSens.length ? `${d.memeSens.length} dans la même direction, ` : ''}${d.divergences.length} pas d’accord, ${d.sansPosition.length} sans position connue.`),
      mention(),
      h('p', { class: 'aide bouss-detail-ordre' }, 'Dans chaque groupe, vos questions « très importantes » d’abord, puis l’ordre des thèmes.'),
      GROUPES.map(groupe),
      h('div', { class: 'quiz-actions' },
        h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Retour au résultat'),
        r.compares.length > 1 ? h('a', { class: 'btn-quiz secondaire', href: '#/boussole/autre' }, 'Voir un autre candidat') : null),
      h('p', { class: 'quiz-note' }, 'Vos réponses restent sur cet appareil : rien n’est envoyé.')));
}

/** Une question du détail : étiquette, importance (« Très important » ou « Compte peu »), sujet, question, les deux réponses, source de sa position. */
function ligneDetail(l, nom) {
  const q = l.q;
  const libelle = (id) => (B.optionsDe(q).find((o) => o.id === id) || {}).libelle || id;
  const a = axeDe(q);
  const rep = l.reponse;
  const dit = l.etat === 'position'
    ? l.optionsCandidat.map((o, i) => {
      const r = B.reponsePour(rep, o);
      const f = typeof r.formulation === 'string' ? r.formulation.trim() : '';
      return [h('strong', null, i ? '+ ' : '', libelle(o)), f && f !== libelle(o) ? h('span', { class: 'bouss-ligne-dessous' }, f) : null];
    })
    : [h('strong', null, ETATS[l.etat] || ETATS.non_verifie), l.raison ? h('span', { class: 'bouss-ligne-dessous' }, l.raison) : null];
  const etiquette = l.etiquette
    ? h('span', { class: `pastille-accord accord-${l.etiquette}` }, icone(SIGNES[l.etiquette], 14), B.LIBELLES_ACCORD[l.etiquette])
    : h('span', { class: 'pastille-accord accord-sans' }, icone('tiret', 14), 'Sans position connue');
  return h('li', { class: 'bouss-ligne' },
    h('div', { class: 'bouss-ligne-tete' }, etiquette,
      l.important ? h('span', { class: 'bouss-ligne-important' }, icone('etoile', 13), 'Très important pour moi') : null,
      l.poids < 1 ? h('span', { class: 'bouss-ligne-peu' }, 'Compte peu pour moi') : null),
    h('p', { class: `bouss-ligne-sujet axe-${a.id}` }, [a.court, typeof q.sujet === 'string' && q.sujet.trim() ? q.sujet : null].filter(Boolean).join(' · ')),
    h('p', { class: 'bouss-ligne-question' }, q.question),
    h('dl', { class: 'bouss-ligne-reponses' },
      h('dt', null, 'Vous :'), h('dd', null, l.optionsLecteur.map((o, i) => h('strong', null, i ? '+ ' : '', libelle(o)))),
      h('dt', null, `${nom} :`), h('dd', null, dit)),
    (l.etat === 'position' ? l.optionsCandidat.map((o) => B.reponsePour(rep, o)) : [rep]).map((r) => (r && r.source ? sourceMini(r.source, 'Source de sa position : ') : null)));
}

/** Ancienne adresse « Comparer mes réponses avec un autre candidat » : les comparés par ordre alphabétique. */
export async function vueAutreCandidat() {
  const { r } = await resultatEnregistre();
  const titre = 'Voir un autre candidat';
  if (!r) return pageSansResultat(titre);
  const tous = B.choixAutreCandidat(r.compares);
  return h('div', { class: 'page page-boussole' },
    barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' },
      h('p', { class: 'etiquette bouss-detail-sur' }, NOM_TEST),
      h('h1', { class: 'titre-page' }, 'Comparer mes réponses avec un autre candidat'),
      h('p', { class: 'aide' }, `Les ${tous.length} candidats comparés, par ordre alphabétique. Choisissez-en un pour voir, question par question, ce qui vous rapproche et ce qui vous éloigne.`),
      h('ul', { class: 'lignes-cand' }, tous.map((x) => h('li', null,
        h('a', { class: 'ligne-cand', href: `#/boussole/detail/${x.candidat.id}` },
          bulle(vu(x), { taille: 'tete', lien: false }),
          h('span', { class: 'ligne-cand-qui' }, h('strong', null, vu(x).nom || nomCourt(x.candidat)),
            vu(x).parti ? h('span', null, vu(x).parti) : null),
          icone('suite', 20))))),
      mention()));
}

// ---------- « Comment marche le test ? » (#/boussole/comment ; contrat, 21/12/2026) ----------

/** Les 5 parties de la page, écrites en clair (contrat : questions, positions, calcul, limites, ce que le test ne fait pas). */
export const COMMENT_MARCHE = [
  { titre: 'Les questions', textes: [
    'Les questions portent sur des sujets qui font débat dans la campagne. Tout le monde a les mêmes, dans le même ordre, sans nom de candidat ni de parti.',
    'Le test rapide prend les sujets où l’on connaît la position du plus grand nombre de candidats. Le test approfondi en ajoute d’autres.',
    'Quand une réponse coûte de l’argent (baisser un impôt, augmenter un budget…), elle dit comment c’est payé : en taxant, en réduisant d’autres dépenses ou en empruntant.',
  ] },
  { titre: 'Les positions des candidats', textes: [
    'Seuls les candidats déclarés sont dans le test, pas ceux qui hésitent encore.',
    'La position de chaque candidat vient de son programme, de ses discours ou de ses entretiens, toujours avec la source et la date.',
    'Sans source, le candidat est « sans position connue » sur la question : on ne devine jamais ce qu’il pense.',
  ] },
  { titre: 'Le calcul', textes: [
    'Pour chaque question, vous choisissez 1 ou 2 réponses. Si le candidat défend l’une d’elles : d’accord. Tout le reste : pas d’accord, même si les deux réponses se ressemblent.',
    'Une seule exception, sur quelques questions : quand les deux réponses vont dans la même direction, l’une plus loin que l’autre, cela compte pour un demi-point. C’est toujours écrit dans le détail.',
    'Sur les sujets sensibles (retraites, SMIC, immigration, signes religieux, armée, Europe…), il n’y a jamais de demi-point : seule la même réponse compte.',
    'Le pourcentage est la moyenne de ces accords. Une question « Très importante » pour vous compte double, une question qui « Compte peu » compte pour moitié.',
    'Le calcul ne porte que sur les questions où la position du candidat est connue. « Sans avis » ne compte pas.',
  ] },
  { titre: 'Les limites', textes: [
    'Un candidat dont on connaît peu de positions peut avoir un pourcentage élevé avec peu d’accords : regardez sur combien de questions il est comparé.',
    'Les programmes ne sont pas encore tous publiés : le résultat peut changer d’ici l’élection.',
    'Le test compare des idées. Il ne juge ni les personnes, ni leur bilan, ni l’histoire de leur parti : pour cela, ouvrez les fiches des candidats.',
  ] },
  { titre: 'Ce que le test ne fait pas', textes: [
    'Il ne dit pas pour qui voter.',
    'Il n’envoie aucune réponse : tout reste sur votre appareil.',
    'Il ne sait pas qui vous êtes.',
  ] },
];

export function vueCommentTest() {
  return h('div', { class: 'page page-boussole page-bouss-comment' },
    barreRetour('Comment marche le test ?', '#/boussole'),
    h('div', { class: 'contenu' },
      h('p', { class: 'etiquette bouss-detail-sur' }, NOM_TEST),
      h('h1', { class: 'titre-page' }, 'Comment marche le test ?'),
      h('ol', { class: 'bouss-comment' }, COMMENT_MARCHE.map((partie, i) => h('li', { class: 'bouss-comment-partie' },
        h('h2', { class: 'bouss-comment-titre' }, h('span', { class: 'bouss-comment-num', 'aria-hidden': 'true' }, String(i + 1)), partie.titre),
        partie.textes.map((t) => h('p', null, t))))),
      mention(),
      h('div', { class: 'quiz-actions' }, h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Aller au test'))));
}
