// Boussole des programmes (#/boussole ; contrat, « Boussole des programmes » ; docs/design.md, « Comparer, boussole, casseroles »).
// Une question par écran, sans aucun candidat visible ; à la fin, les 3 programmes les plus proches des réponses.
// Le calcul est dans boussole-calcul.js (testé dans web/tests/boussole.html). Les réponses restent dans le navigateur.
import { h, icone, liste, couleurSure, sourceMini, idValide } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';
import { AXES } from './candidat.js';
import * as B from './boussole-calcul.js';

const CLE = 'actu.boussole'; // { ordre: [id], reponses: { id: { option, important } }, pos, fini }
export const MENTION = 'Ce résultat compare des positions, pas des personnes ni des bilans. Il ne dit pas pour qui voter.';

function lire() {
  try {
    const v = JSON.parse(localStorage.getItem(CLE));
    if (v && Array.isArray(v.ordre) && v.reponses && typeof v.reponses === 'object' && Number.isInteger(v.pos)) return v;
  } catch { /* stockage illisible : nouvelle partie */ }
  return null;
}
function ecrire(p) {
  try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* stockage plein ou bloqué : la boussole marche quand même */ }
}
function effacer() {
  try { localStorage.removeItem(CLE); } catch { /* rien */ }
}

const axeDe = (q) => AXES.find((a) => a.id === q.axe) || AXES[AXES.length - 1];
const nomCourt = (c) => c.nom_court || deduireNomCourt(c.nom);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Carte de l'accueil et de l'onglet Candidats : état lu dans le navigateur seulement (pas de téléchargement). */
export function carteBoussole(classe = 'carte-boussole') {
  const p = lire();
  const n = p ? Object.values(p.reponses).filter((r) => r && typeof r.option === 'string').length : 0;
  const etat = p && p.fini ? 'Votre résultat vous attend' : p && Object.keys(p.reponses).length ? `En cours : ${pluriel(n, 'réponse')}` : null;
  return h('a', { class: `carte-entree ${classe}`, href: '#/boussole' },
    h('span', { class: 'carte-entree-icone', 'aria-hidden': 'true' }, icone('boussole', 26)),
    h('span', { class: 'carte-entree-texte' },
      h('span', { class: 'carte-entree-sur' }, 'Vos idées, leurs programmes'),
      h('strong', { class: 'carte-entree-titre' }, 'Boussole des programmes'),
      h('span', { class: 'carte-entree-detail' }, 'Répondez sans voir les candidats, puis découvrez les 3 programmes les plus proches.'),
      etat ? h('span', { class: 'carte-entree-etat' }, etat) : null),
    icone('suite', 22));
}

export async function vueBoussole() {
  const [comp, index] = await Promise.all([D.siPossible(D.comparateur()), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const candidats = liste(index.candidats).filter((c) => c && idValide(c.id));
  const questions = B.questionsBoussole(comp, candidats);
  const page = h('div', { class: 'page page-boussole' }, barreRetour('Boussole des programmes', 'presidentielle'));
  if (questions.length < B.MIN_REPONSES) {
    page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Boussole des programmes'),
      vide('La boussole arrive bientôt : il faut encore relever les positions des candidats sur assez de sujets.')));
    return page;
  }
  const parId = new Map(questions.map((q) => [q.id, q]));
  const zone = h('div', { class: 'contenu quiz-zone bouss-zone' });
  page.append(h('h1', { class: 'cache-visuel' }, 'Boussole des programmes'), zone);
  const ctx = { zone, questions, parId, candidats, partie: charger(questions) };
  if (ctx.partie && ctx.partie.fini) ecranFin(ctx, false);
  else ecranAccueil(ctx);
  return page;
}

/** Partie enregistrée, remise à jour si des questions ont été ajoutées ou retirées depuis. */
function charger(questions) {
  const p = lire();
  if (!p) return null;
  const ids = new Set(questions.map((q) => q.id));
  const ordre = p.ordre.filter((id) => ids.has(id));
  const nouvelles = B.melanger(questions.map((q) => q.id).filter((id) => !ordre.includes(id)));
  if (nouvelles.length) p.fini = false; // une question nouvelle : on la pose avant de remontrer le résultat
  p.ordre = [...ordre, ...nouvelles];
  for (const id of Object.keys(p.reponses)) if (!ids.has(id)) delete p.reponses[id];
  p.pos = Math.min(Math.max(0, p.pos), p.ordre.length - 1);
  ecrire(p);
  return p;
}

function nouvellePartie(ctx) {
  // Ordre aléatoire à chaque partie ; les options d'une question gardent leur ordre.
  ctx.partie = { ordre: B.melanger(ctx.questions.map((q) => q.id)), reponses: {}, pos: 0, fini: false };
  ecrire(ctx.partie);
}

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

// ---------- Accueil de la boussole ----------

function ecranAccueil(ctx) {
  const p = ctx.partie;
  const repondues = p ? Object.keys(p.reponses).length : 0;
  const titre = h('h2', { class: 'bouss-titre', tabindex: '-1' }, 'Boussole des programmes');
  remplir(ctx.zone,
    h('div', { class: 'bouss-intro' },
      h('span', { class: 'bouss-intro-icone', 'aria-hidden': 'true' }, icone('boussole', 30)),
      titre,
      h('p', null, `${ctx.questions.length} questions sur des sujets de la campagne. À la fin, vous voyez les 3 programmes les plus proches de vos réponses, avec ce qui vous rapproche et ce qui vous éloigne.`)),
    h('ul', { class: 'bouss-regles' },
      h('li', null, icone('coche', 18), h('span', null, 'Pendant les questions, aucun candidat n’est montré : seulement la question et les réponses possibles.')),
      h('li', null, icone('coche', 18), h('span', null, 'Vous ne savez pas ? Répondez « Sans avis » : la question ne compte pas.')),
      h('li', null, icone('coche', 18), h('span', null, `Il faut au moins ${B.MIN_REPONSES} réponses pour voir le résultat.`)),
      h('li', null, icone('coche', 18), h('span', null, 'Vos réponses restent dans ce navigateur : rien n’est envoyé.'))),
    mention(),
    h('div', { class: 'quiz-actions' },
      repondues
        ? [h('button', { class: 'btn-quiz', type: 'button', onclick: () => ecranQuestion(ctx, true) },
          `Reprendre à la question ${p.pos + 1} sur ${p.ordre.length}`),
        h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => { nouvellePartie(ctx); ecranQuestion(ctx, true); } }, 'Recommencer à zéro')]
        : h('button', { class: 'btn-quiz', type: 'button', onclick: () => { if (!ctx.partie) nouvellePartie(ctx); ecranQuestion(ctx, true); } }, 'Commencer')));
  enHaut(null);
}

// ---------- Une question ----------

function ecranQuestion(ctx, focus) {
  const p = ctx.partie;
  const q = ctx.parId.get(p.ordre[p.pos]);
  const total = p.ordre.length;
  const derniere = p.pos === total - 1;
  const options = B.optionsDe(q);
  const a = axeDe(q);
  const titreQ = h('h2', { class: 'quiz-question bouss-question', id: 'bouss-question', tabindex: '-1' }, q.question);
  const boutons = new Map();
  const sansAvis = h('button', { class: 'bouss-sans-avis', type: 'button', 'aria-pressed': 'false', onclick: () => choisir(null) }, 'Sans avis');
  const interrupteur = h('button', { class: 'bouss-important', type: 'button', role: 'switch', 'aria-checked': 'false',
    onclick: () => {
      const r = p.reponses[q.id];
      if (!r || typeof r.option !== 'string') return;
      r.important = !r.important;
      ecrire(p);
      maj();
    } },
  h('span', { class: 'bouss-important-texte' }, h('strong', null, 'C’est important pour moi'), h('span', null, 'Cette question comptera double')),
  h('span', { class: 'bouss-interrupteur', 'aria-hidden': 'true' }));
  const suite = h('button', { class: 'btn-quiz', type: 'button' }, derniere ? 'Voir le résultat' : 'Question suivante');
  const avant = h('button', { class: 'btn-quiz secondaire bouss-avant', type: 'button', 'aria-label': 'Question précédente', disabled: p.pos === 0 }, icone('retour', 22));
  const compteur = h('p', { class: 'bouss-rappel', 'aria-live': 'polite' });
  const barre = h('ol', { class: 'quiz-barre', 'aria-hidden': 'true' });

  const ordonnee = q.ordonnee === true;
  const echelle = ordonnee ? options.filter((o) => o.id !== 'autre') : options;
  const horsEchelle = ordonnee ? options.filter((o) => o.id === 'autre') : [];
  const bouton = (o) => {
    const b = h('button', { class: 'bouss-option', type: 'button', 'aria-pressed': 'false', onclick: () => choisir(o.id) },
      h('span', { class: 'bouss-option-point', 'aria-hidden': 'true' }), h('span', { class: 'bouss-option-texte' }, o.libelle || o.id));
    boutons.set(o.id, b);
    return b;
  };

  function choisir(option) {
    const avantR = p.reponses[q.id];
    p.reponses[q.id] = { option, important: option !== null && !!(avantR && avantR.important) };
    ecrire(p);
    maj();
  }
  function maj() {
    const r = p.reponses[q.id];
    for (const [id, b] of boutons) b.setAttribute('aria-pressed', String(!!r && r.option === id));
    sansAvis.setAttribute('aria-pressed', String(!!r && r.option === null));
    const opt = !!r && typeof r.option === 'string';
    interrupteur.disabled = !opt;
    interrupteur.setAttribute('aria-checked', String(opt && r.important === true));
    suite.disabled = !r;
    const n = B.nbReponses(ctx.questions, p.reponses);
    const manque = B.MIN_REPONSES - n;
    compteur.textContent = manque > 0
      ? `Encore ${pluriel(manque, 'réponse')} pour voir le résultat`
      : 'Assez de réponses pour voir le résultat à la fin';
    compteur.classList.toggle('assez', manque <= 0);
    remplir(barre, p.ordre.map((id, i) => {
      const x = p.reponses[id];
      return h('li', { class: i === p.pos ? 'actuelle' : x ? (x.option === null ? 'sans-avis' : 'repondue') : '' });
    }));
  }
  suite.addEventListener('click', () => {
    if (!p.reponses[q.id]) return;
    if (derniere) { p.fini = true; ecrire(p); ecranFin(ctx, true); return; }
    p.pos += 1;
    ecrire(p);
    ecranQuestion(ctx, true);
  });
  avant.addEventListener('click', () => {
    if (p.pos === 0) return;
    p.pos -= 1;
    ecrire(p);
    ecranQuestion(ctx, true);
  });

  remplir(ctx.zone,
    h('div', { class: 'quiz-progression' },
      h('p', { class: 'quiz-compteur bouss-compteur' }, h('strong', null, `${p.pos + 1} / ${total}`), compteur),
      barre),
    h('p', { class: `etiquette quiz-sujet axe-${a.id}` },
      h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)),
      [a.court, typeof q.sujet === 'string' && q.sujet.trim() ? q.sujet : null].filter(Boolean).join(' · ')),
    titreQ,
    typeof q.contexte === 'string' && q.contexte.trim() ? h('div', { class: 'bouss-contexte' }, h('p', null, q.contexte), sourceMini(q.source_contexte)) : null,
    h('div', { class: 'bouss-options' + (ordonnee ? ' ordonnee' : ''), role: 'group', 'aria-labelledby': 'bouss-question' },
      ordonnee && echelle.length > 2 ? h('p', { class: 'bouss-echelle-aide' }, 'Réponses rangées d’un bout à l’autre') : null,
      h('div', { class: 'bouss-echelle' }, echelle.map(bouton)),
      horsEchelle.map(bouton),
      sansAvis),
    interrupteur,
    h('div', { class: 'quiz-suite bouss-suite' }, h('div', { class: 'bouss-suite-rang' }, avant, suite)));
  maj();
  if (focus) enHaut(titreQ);
}

// ---------- Fin : pas assez de réponses, ou résultat ----------

function ecranFin(ctx, focus) {
  const p = ctx.partie;
  const r = B.calculer(ctx.questions, p.reponses, ctx.candidats);
  const sansAvis = Object.values(p.reponses).filter((x) => x && x.option === null).length;
  const modifier = h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => {
    p.fini = false; p.pos = 0; ecrire(p); ecranQuestion(ctx, true);
  } }, 'Revoir mes réponses');
  const recommencer = h('button', { class: 'btn-quiz secondaire', type: 'button', onclick: () => {
    effacer(); nouvellePartie(ctx); ecranQuestion(ctx, true);
  } }, 'Recommencer à zéro');

  if (!r.pret) {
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
          p.fini = false; p.pos = premiere; ecrire(p); ecranQuestion(ctx, true);
        } }, 'Reprendre les questions sans avis') : null,
        recommencer));
    if (focus) enHaut(titre);
    return;
  }

  const titre = h('h2', { class: 'bouss-titre-resultat', tabindex: '-1' }, 'Les programmes les plus proches de vos réponses');
  const lecteur = `Calculé sur vos ${r.nbReponses} réponses${sansAvis ? `, sans les ${sansAvis} « Sans avis »` : ''}.`;
  const nbCompares = `${r.compares.length} candidat${r.compares.length > 1 ? 's' : ''} comparé${r.compares.length > 1 ? 's' : ''} sur ${r.nbSuivis}`;
  const RAISONS = {
    aucune: () => 'aucune position connue sur vos questions',
    peu: (x) => `${pluriel(x.communes, 'question')} en commun, il en faut ${B.MIN_COMMUNES}`,
    moitie: (x) => `${pluriel(x.communes, 'question')} en commun, moins de la moitié de vos réponses`,
  };
  const exclus = r.exclus.sort((x, y) => String(x.candidat.nom).localeCompare(String(y.candidat.nom), 'fr'));
  const blocExclus = exclus.length ? replie('exclus',
    h('summary', null, `Pas assez de positions connues pour comparer (${exclus.length})`, icone('suite', 16)),
    h('p', { class: 'aide' }, `Il faut au moins ${B.MIN_COMMUNES} questions en commun avec vous, et au moins la moitié de vos réponses. Un candidat qui ne s’est pas prononcé ne compte ni pour ni contre.`),
    h('ul', { class: 'bouss-exclus' }, exclus.map((x) => h('li', null, h('a', { href: `#/candidat/${x.candidat.id}` }, x.candidat.nom || nomCourt(x.candidat)),
      h('span', { class: 'gris' }, ` · ${(RAISONS[x.raison] || RAISONS.aucune)(x)}`))))) : null;

  let corps;
  if (!r.resultats.length) {
    corps = [
      h('p', { class: 'vide' }, 'Moins de 3 candidats ont pris position sur assez de vos questions : la boussole ne montre pas de résultat, pour ne mettre personne en avant seul. Répondez à plus de questions, ou revenez quand d’autres positions auront été relevées.'),
      blocExclus,
    ];
  } else {
    corps = [
      h('div', { class: 'bouss-resultats' + (r.resultats.length > 3 ? ' quatre' : '') }, r.resultats.map((x) => carteResultat(x))),
      r.resultats.length > 3 ? h('p', { class: 'aide bouss-egalite' }, 'Égalité au 3e rang : les candidats à égalité sont tous montrés.') : null,
      // Le détail pour n'importe quel candidat comparé (contrat, 18/12/2026).
      r.compares.length > r.resultats.length ? h('a', { class: 'lien-echiquier bouss-lien-autre', href: '#/boussole/autre' },
        h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('comparer', 22)),
        h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Comparer mes réponses avec un autre candidat'),
          h('span', null, 'Tout le détail, pour le candidat de votre choix')),
        icone('suite', 20)) : null,
      replie('tous',
        h('summary', null, `Tous les candidats comparés (${r.compares.length})`, icone('suite', 16)),
        h('ol', { class: 'bouss-tous' }, r.compares.map((x) => h('li', null,
          h('a', { class: 'bouss-tous-ligne', href: `#/candidat/${x.candidat.id}` },
            h('span', { class: 'bouss-tous-nom' }, x.candidat.nom || nomCourt(x.candidat)),
            h('span', { class: 'bouss-tous-barre', 'aria-hidden': 'true' }, h('span', { style: { width: `${x.pourcent}%` } })),
            h('span', { class: 'bouss-tous-pct' }, `${x.pourcent} %`),
            h('span', { class: 'bouss-tous-nb' + (x.peu ? ' peu' : '') }, pluriel(x.communes, 'question'), x.peu ? ' (peu)' : null)))))),
      blocExclus,
    ];
  }

  remplir(ctx.zone,
    titre,
    mention(),
    h('p', { class: 'bouss-lecteur' }, h('strong', null, nbCompares), `. ${lecteur}`),
    corps,
    h('div', { class: 'quiz-actions' }, modifier, recommencer),
    h('p', { class: 'quiz-note' }, 'Vos réponses restent dans ce navigateur : rien n’est envoyé.'));
  if (focus) enHaut(titre); else window.scrollTo(0, 0);
}

// Repliés ouverts pendant la visite : au retour du détail, le résultat se remet comme il était.
const ouverts = new Set();
function replie(cle, ...enfants) {
  const d = h('details', { class: cle.startsWith('carte:') ? 'bouss-detail' : 'bouss-replie' }, ...enfants);
  d.open = ouverts.has(cle);
  d.addEventListener('toggle', () => { if (d.open) ouverts.add(cle); else ouverts.delete(cle); });
  return d;
}

/** Carte d'un résultat (même taille pour chacun) : photo, nom, proximité, accords et désaccords forts dépliables. */
function carteResultat(x) {
  const c = x.candidat;
  const { accords, desaccords } = B.pointsForts(x.details);
  const ligne = (d) => {
    const q = d.q;
    const libelle = (id) => (B.optionsDe(q).find((o) => o.id === id) || {}).libelle || id;
    const rep = B.reponseDe(q, c.id);
    const dit = rep && typeof rep.formulation === 'string' && rep.formulation.trim() ? rep.formulation : libelle(d.optionCandidat);
    return h('li', { class: 'bouss-point' },
      h('p', { class: 'bouss-point-question' }, q.question),
      h('p', { class: 'bouss-point-ligne' }, h('span', { class: 'bouss-point-qui' }, 'Vous'), h('span', null, libelle(d.optionLecteur), d.poids > 1 ? h('span', { class: 'bouss-point-important' }, ' · important pour vous') : null)),
      h('p', { class: 'bouss-point-ligne' }, h('span', { class: 'bouss-point-qui' }, nomCourt(c)), h('span', null, dit)));
  };
  return h('article', { class: 'bouss-resultat', style: { '--c': couleurSure(c.couleur) } },
    h('div', { class: 'bouss-resultat-tete' },
      bulle(c, { taille: 'tete', lien: false }),
      h('div', { class: 'bouss-resultat-qui' },
        h('h3', { class: 'bouss-resultat-nom' }, c.nom || nomCourt(c)),
        c.parti ? h('p', { class: 'bouss-resultat-parti' }, c.parti) : null)),
    h('div', { class: 'bouss-jauge', role: 'img', 'aria-label': `${x.pourcent} % d’accord` }, h('span', { style: { width: `${x.pourcent}%` } })),
    h('p', { class: 'bouss-proximite' }, h('strong', null, `${x.pourcent} % d’accord`), `, sur ${pluriel(x.communes, 'question')}`),
    x.peu ? h('p', { class: 'bouss-peu' }, icone('info', 14), 'Comparé sur peu de questions') : null,
    replie(`carte:${c.id}`,
      h('summary', null, 'Ce qui vous rapproche et vous éloigne', icone('suite', 16)),
      h('div', { class: 'bouss-detail-corps' },
        h('p', { class: 'bouss-detail-titre accord' }, icone('egal', 16), 'D’accord'),
        accords.length ? h('ul', { class: 'bouss-points' }, accords.map(ligne)) : h('p', { class: 'gris petit-texte' }, 'Pas d’accord fort.'),
        h('p', { class: 'bouss-detail-titre desaccord' }, icone('different', 16), 'Pas d’accord'),
        desaccords.length ? h('ul', { class: 'bouss-points' }, desaccords.map(ligne)) : h('p', { class: 'gris petit-texte' }, 'Pas de désaccord fort.'))),
    h('div', { class: 'bouss-resultat-actions' },
      h('a', { class: 'btn-quiz secondaire bouss-voir-detail', href: `#/boussole/detail/${c.id}` }, 'Voir tout le détail'),
      h('a', { class: 'lien-suite bouss-fiche', href: `#/candidat/${c.id}` }, 'Voir sa fiche', icone('suite', 18))));
}

// ---------- Détail des convergences et divergences (#/boussole/detail/<id>, #/boussole/autre ; contrat, 18/12/2026) ----------

/** Le résultat enregistré dans le navigateur, recalculé ; `r` null si la partie n'est pas finie ou s'il n'y a pas de classement. */
async function resultatEnregistre() {
  const [comp, index] = await Promise.all([D.siPossible(D.comparateur()), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const candidats = liste(index.candidats).filter((c) => c && idValide(c.id));
  const questions = B.questionsBoussole(comp, candidats);
  const partie = questions.length >= B.MIN_REPONSES ? charger(questions) : null;
  const r = partie && partie.fini ? B.calculer(questions, partie.reponses, candidats) : null;
  return { questions, partie, r: r && r.resultats.length ? r : null };
}

/** Sans résultat : on renvoie à la boussole (aucun détail avant la fin, comme aucun résultat partiel). */
function pageSansResultat(titre) {
  return h('div', { class: 'page page-boussole' }, barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre),
      vide('Le détail s’affiche quand vous avez fini la boussole et vu votre résultat.'),
      h('div', { class: 'quiz-actions' }, h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Aller à la boussole'))));
}

const GROUPES = [
  { cle: 'convergences', titre: 'Points de convergence', ton: 'convergence', vide: 'Aucun point de convergence sur vos réponses.' },
  { cle: 'divergences', titre: 'Points de divergence', ton: 'divergence', vide: 'Aucun point de divergence sur vos réponses.' },
  { cle: 'sansPosition', titre: 'Sans position connue', ton: 'sans', vide: 'Sa position est connue sur toutes vos réponses.' },
];
const SIGNES = { daccord: 'egal', proche: 'tilde', eloigne: 'ecart', oppose: 'different' };
const ETATS = { sans_position: 'Ne se prononce pas', ambigu: 'Position ambiguë', non_verifie: 'Pas encore vérifié' };

export async function vueDetailBoussole(id) {
  const { questions, partie, r } = await resultatEnregistre();
  const titre = 'Détail de vos réponses';
  if (!r) return pageSansResultat(titre);
  const x = r.compares.find((y) => y.candidat.id === id);
  if (!x) {
    return h('div', { class: 'page page-boussole' }, barreRetour(titre, '#/boussole'),
      h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre),
        vide('Ce candidat n’a pas assez de positions connues sur vos questions pour être comparé.'),
        h('div', { class: 'quiz-actions' }, h('a', { class: 'btn-quiz secondaire', href: '#/boussole' }, 'Retour au résultat'))));
  }
  const c = x.candidat;
  const d = B.detail(questions, partie.reponses, c);
  const nom = nomCourt(c);
  const groupe = (g) => {
    const lignes = d[g.cle];
    return h('section', { class: `bouss-groupe ${g.ton}` },
      h('h2', { class: 'bouss-groupe-titre' }, `${g.titre} (${lignes.length})`),
      lignes.length ? h('ol', { class: 'bouss-lignes' }, lignes.map((l) => ligneDetail(l, nom))) : h('p', { class: 'bouss-groupe-vide' }, g.vide));
  };
  return h('div', { class: 'page page-boussole page-bouss-detail' },
    barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' },
      h('p', { class: 'etiquette bouss-detail-sur' }, 'Boussole des programmes · détail de vos réponses'),
      h('a', { class: 'bouss-detail-tete', href: `#/candidat/${c.id}`, style: { '--c': couleurSure(c.couleur) } },
        bulle(c, { taille: 'tete', lien: false }),
        h('span', { class: 'bouss-resultat-qui' },
          h('h1', { class: 'bouss-resultat-nom' }, c.nom || nom),
          c.parti ? h('span', { class: 'bouss-resultat-parti' }, c.parti) : null),
        icone('suite', 20)),
      h('div', { class: 'bouss-jauge', role: 'img', 'aria-label': `${x.pourcent} % d’accord` }, h('span', { style: { width: `${x.pourcent}%` } })),
      h('p', { class: 'bouss-proximite' }, h('strong', null, `${x.pourcent} % d’accord`), `, sur ${pluriel(x.communes, 'question')}`),
      x.peu ? h('p', { class: 'bouss-peu' }, icone('info', 14), 'Comparé sur peu de questions') : null,
      h('p', { class: 'bouss-detail-resume' }, `Vos ${d.total} réponses, une par une : ${d.convergences.length} en convergence, ${d.divergences.length} en divergence, ${d.sansPosition.length} sans position connue.`),
      mention(),
      h('p', { class: 'aide bouss-detail-ordre' }, 'Dans chaque groupe, vos questions « importantes » d’abord, puis l’ordre des thèmes.'),
      GROUPES.map(groupe),
      h('div', { class: 'quiz-actions' },
        h('a', { class: 'btn-quiz', href: '#/boussole' }, 'Retour au résultat'),
        r.compares.length > 1 ? h('a', { class: 'btn-quiz secondaire', href: '#/boussole/autre' }, 'Comparer avec un autre candidat') : null),
      h('p', { class: 'quiz-note' }, 'Vos réponses restent dans ce navigateur : rien n’est envoyé.')));
}

/** Une question du détail : étiquette, « important pour moi », sujet, question, les deux réponses, source de sa position. */
function ligneDetail(l, nom) {
  const q = l.q;
  const libelle = (id) => (B.optionsDe(q).find((o) => o.id === id) || {}).libelle || id;
  const a = axeDe(q);
  const rep = l.reponse;
  const formulation = rep && typeof rep.formulation === 'string' && rep.formulation.trim() ? rep.formulation.trim() : null;
  const dit = l.etat === 'position'
    ? [h('strong', null, libelle(l.optionCandidat)), formulation && formulation !== libelle(l.optionCandidat) ? h('span', { class: 'bouss-ligne-dessous' }, formulation) : null]
    : [h('strong', null, ETATS[l.etat] || ETATS.non_verifie), l.raison ? h('span', { class: 'bouss-ligne-dessous' }, l.raison) : null];
  const etiquette = l.etiquette
    ? h('span', { class: `pastille-accord accord-${l.etiquette}` }, icone(SIGNES[l.etiquette], 14), B.LIBELLES_ACCORD[l.etiquette])
    : h('span', { class: 'pastille-accord accord-sans' }, icone('tiret', 14), 'Sans position connue');
  return h('li', { class: 'bouss-ligne' },
    h('div', { class: 'bouss-ligne-tete' }, etiquette,
      l.important ? h('span', { class: 'bouss-ligne-important' }, icone('etoile', 13), 'Important pour moi') : null),
    h('p', { class: `bouss-ligne-sujet axe-${a.id}` }, [a.court, typeof q.sujet === 'string' && q.sujet.trim() ? q.sujet : null].filter(Boolean).join(' · ')),
    h('p', { class: 'bouss-ligne-question' }, q.question),
    h('dl', { class: 'bouss-ligne-reponses' },
      h('dt', null, 'Vous :'), h('dd', null, h('strong', null, libelle(l.optionLecteur))),
      h('dt', null, `${nom} :`), h('dd', null, dit)),
    rep && rep.source ? sourceMini(rep.source, 'Source de sa position : ') : null);
}

export async function vueAutreCandidat() {
  const { r } = await resultatEnregistre();
  const titre = 'Comparer avec un autre candidat';
  if (!r) return pageSansResultat(titre);
  const tous = B.choixAutreCandidat(r.compares);
  return h('div', { class: 'page page-boussole' },
    barreRetour(titre, '#/boussole'),
    h('div', { class: 'contenu' },
      h('p', { class: 'etiquette bouss-detail-sur' }, 'Boussole des programmes'),
      h('h1', { class: 'titre-page' }, 'Comparer mes réponses avec un autre candidat'),
      h('p', { class: 'aide' }, `Les ${tous.length} candidats comparés, par ordre alphabétique. Choisissez-en un pour voir, question par question, ce qui vous rapproche et ce qui vous éloigne.`),
      h('ul', { class: 'lignes-cand' }, tous.map((x) => h('li', null,
        h('a', { class: 'ligne-cand', href: `#/boussole/detail/${x.candidat.id}` },
          bulle(x.candidat, { taille: 'tete', lien: false }),
          h('span', { class: 'ligne-cand-qui' }, h('strong', null, x.candidat.nom || nomCourt(x.candidat)),
            x.candidat.parti ? h('span', null, x.candidat.parti) : null),
          icone('suite', 20))))),
      mention()));
}
