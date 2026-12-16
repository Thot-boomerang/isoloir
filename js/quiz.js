// Quiz « Qui propose quoi ? » (contrat, « Quiz présidentiel » ; docs/design.md, « Notifications et quiz »).
// On lit une proposition, on devine quel candidat la porte, puis on lit l'explication.
// Adresses : #/quiz (accueil du quiz), #/quiz/semaine/<AAAA-MM-JJ>, #/quiz/libre[/<thème>].
// Tout est facultatif : sans `quiz/index.json`, l'entrée dit « Le quiz arrive bientôt » ; sans `semaines`, seul le quiz libre existe.
// Scores, réponses et série en cours restent dans ce navigateur (localStorage) : rien n'est envoyé.
import { h, icone, liste, couleurSure, texteSur, initiales, vignette, sourceMini, dateCourte, idValide } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, vide } from './composants.js';
import { AXES } from './candidat.js';

const NB_SERIE = 10;
const STOCK = {
  enCours: 'actu.quiz.enCours', // { 'semaine:<id>': partie, libre: partie }
  semaines: 'actu.quiz.semaines', // { <id>: { premier, dernier } } ; résultat = { score, total, le, reponses }
  libre: 'actu.quiz.libre', // dernières séries libres : [{ score, total, le, axe }]
  vues: 'actu.quiz.vues', // { <id de question>: nombre de fois répondue } : le tirage libre montre d'abord les moins vues
};
// Filtre du quiz libre, gardé pendant la visite.
const filtreLibre = { axe: 'tous' };

function lire(cle, defaut) {
  try {
    const v = JSON.parse(localStorage.getItem(cle));
    return v && typeof v === 'object' ? v : defaut;
  } catch { return defaut; }
}
function ecrire(cle, v) {
  try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage plein ou bloqué : le quiz marche quand même */ }
}
function enCours(cle) {
  const p = lire(STOCK.enCours, {})[cle];
  return p && Array.isArray(p.ids) && p.reponses && typeof p.reponses === 'object' && Number.isInteger(p.pos) ? p : null;
}
function garderEnCours(cle, partie) {
  const tout = lire(STOCK.enCours, {});
  if (partie) tout[cle] = partie; else delete tout[cle];
  ecrire(STOCK.enCours, tout);
}

// ---------- Données ----------

const idSemaineValide = (id) => typeof id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(id);
const axeDe = (q) => (AXES.some((a) => a.id === q.axe) ? q.axe : 'autres');

/** Une question jouable : type connu, 2 à 6 choix distincts, la bonne réponse parmi eux. Les autres types sont ignorés. */
function questionValide(q) {
  if (!q || typeof q !== 'object' || q.type !== 'qui_propose' || !idValide(q.id)) return false;
  if (typeof q.question !== 'string' || !q.question.trim()) return false;
  const choix = liste(q.choix);
  return choix.length >= 2 && choix.length <= 6 && choix.every(idValide) && new Set(choix).size === choix.length && choix.includes(q.reponse);
}

/** Index du quiz, ou null s'il n'existe pas encore. */
async function chargerIndex() {
  const index = await D.siPossible(D.quizIndex());
  if (!index || typeof index !== 'object') return null;
  const semaines = liste(index.semaines).filter((s) => s && idSemaineValide(s.id));
  const cheminBanque = index.banque && typeof index.banque.chemin === 'string' ? index.banque.chemin : 'quiz/banque.json';
  return { index, semaines, cheminBanque };
}

async function chargerBanque(quiz) {
  const b = await D.siPossible(D.quizFichier(quiz.cheminBanque));
  return b ? liste(b.questions).filter(questionValide) : null;
}

function cheminSemaine(quiz, id) {
  const s = quiz.semaines.find((x) => x.id === id);
  return s && typeof s.chemin === 'string' ? s.chemin : `quiz/semaines/${id}.json`;
}

async function candidatsParId() {
  const index = await D.siPossible(D.indexCandidats(), { candidats: [] });
  return new Map(liste(index.candidats).filter((c) => c && idValide(c.id)).map((c) => [c.id, c]));
}

/** Candidat d'un choix ; absent de l'index : son nom vient de l'identifiant (« jean-dupont » → « Jean Dupont »). */
function candidatDe(id, parId) {
  return parId.get(id) || { id, nom: id.split('-').map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(' ') };
}

function score(partie, questions) {
  return questions.filter((q) => partie.reponses[q.id] === q.reponse).length;
}

function motFinal(n, total) {
  if (n === total) return 'Sans faute ! Vous connaissez les programmes sur le bout des doigts.';
  if (n >= total * 0.8) return 'Très bien vu ! Vous suivez la campagne de près.';
  if (n >= total * 0.5) return 'Pas mal du tout ! Les explications en dessous complètent le tableau.';
  if (n > 0) return 'C’est un début : chaque explication en dessous vous en apprend un peu plus.';
  return 'Pas de chance cette fois. Les explications sont juste en dessous.';
}

/** Remplace le contenu d'un nœud (les null et les listes imbriquées sont permis, comme avec h()). */
function remplir(el, ...enfants) {
  el.replaceChildren(...enfants.flat(Infinity).filter((e) => e instanceof Node));
}

const sur = (n, total) => `${n} / ${total}`;

// ---------- Entrées : accueil Présidentielle et onglet Candidats ----------

/** État du quiz de la semaine pour les cartes d'entrée : score déjà fait, partie en cours, ou à jouer. */
function etatSemaine(s) {
  const res = lire(STOCK.semaines, {})[s.id];
  const p = enCours(`semaine:${s.id}`);
  if (p && Object.keys(p.reponses).length) return `En cours : question ${Math.min(p.pos + 1, p.ids.length)} sur ${p.ids.length}`;
  if (res && res.premier) return `Votre score : ${sur(res.premier.score, res.premier.total)}`;
  return null;
}

/** Carte jaune « Le quiz de la semaine » de l'accueil Présidentielle. */
export async function carteQuizAccueil() {
  const quiz = await chargerIndex();
  const s = quiz && quiz.semaines[0];
  if (s) {
    const etat = etatSemaine(s);
    const nb = Number.isInteger(s.nb_questions) && s.nb_questions > 0 ? `${s.nb_questions} questions` : null;
    return h('a', { class: 'carte-quiz', href: `#/quiz/semaine/${s.id}` },
      h('span', { class: 'carte-quiz-icone', 'aria-hidden': 'true' }, icone('question', 26)),
      h('span', { class: 'carte-quiz-texte' },
        h('span', { class: 'carte-quiz-sur' }, 'Qui propose quoi ?'),
        h('strong', { class: 'carte-quiz-titre' }, 'Le quiz de la semaine'),
        h('span', { class: 'carte-quiz-detail' }, [s.titre, nb].filter(Boolean).join(' · ')),
        h('span', { class: 'carte-quiz-etat' + (etat ? '' : ' a-jouer') }, etat || 'À vous de jouer')),
      icone('suite', 22));
  }
  if (quiz) {
    return h('a', { class: 'carte-quiz', href: '#/quiz' },
      h('span', { class: 'carte-quiz-icone', 'aria-hidden': 'true' }, icone('question', 26)),
      h('span', { class: 'carte-quiz-texte' },
        h('span', { class: 'carte-quiz-sur' }, 'Qui propose quoi ?'),
        h('strong', { class: 'carte-quiz-titre' }, 'Le quiz libre'),
        h('span', { class: 'carte-quiz-detail' }, 'Devinez quel candidat porte chaque proposition')),
      icone('suite', 22));
  }
  return h('div', { class: 'carte-quiz bientot' },
    h('span', { class: 'carte-quiz-icone', 'aria-hidden': 'true' }, icone('question', 26)),
    h('span', { class: 'carte-quiz-texte' },
      h('span', { class: 'carte-quiz-sur' }, 'Qui propose quoi ?'),
      h('strong', { class: 'carte-quiz-titre' }, 'Le quiz de la semaine'),
      h('span', { class: 'carte-quiz-detail' }, 'Le quiz arrive bientôt.')));
}

/** Lien vers le quiz dans l'onglet Candidats (même forme que Échiquier, Comparateur, Casseroles). */
export async function lienQuizCandidats() {
  const quiz = await chargerIndex();
  return h('a', { class: 'lien-echiquier lien-quiz', href: '#/quiz' },
    h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('question', 22)),
    h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Quiz : qui propose quoi ?'),
      h('span', null, quiz ? 'Lisez une proposition, devinez le candidat' : 'Le quiz arrive bientôt')),
    icone('suite', 20));
}

// ---------- Accueil du quiz (#/quiz) ----------

export async function vueQuiz() {
  const quiz = await chargerIndex();
  const page = h('div', { class: 'page page-quiz' }, barreRetour('Quiz', 'presidentielle'));
  const corps = h('div', { class: 'contenu' },
    h('h1', { class: 'titre-page' }, 'Qui propose quoi ?'),
    h('p', { class: 'quiz-intro' }, 'Lisez une proposition, devinez quel candidat la porte. Après chaque réponse, une explication en clair.'));
  page.appendChild(corps);
  if (!quiz) {
    corps.appendChild(vide('Le quiz arrive bientôt.'));
    return page;
  }
  const banque = await chargerBanque(quiz);
  const resultats = lire(STOCK.semaines, {});

  const [s, ...anciennes] = quiz.semaines;
  if (s) {
    const etat = etatSemaine(s);
    corps.appendChild(h('a', { class: 'carte-semaine', href: `#/quiz/semaine/${s.id}` },
      h('span', { class: 'carte-quiz-sur' }, 'Le quiz de la semaine'),
      h('strong', { class: 'carte-semaine-titre' }, s.titre || `Le quiz du ${dateCourte(s.id)}`),
      h('span', { class: 'carte-quiz-detail' }, Number.isInteger(s.nb_questions) ? `${s.nb_questions} questions` : null),
      h('span', { class: 'carte-semaine-bas' },
        h('span', { class: 'carte-quiz-etat' + (etat ? '' : ' a-jouer') }, etat || 'Pas encore joué'),
        h('span', { class: 'carte-semaine-bouton' }, etat && etat.startsWith('En cours') ? 'Reprendre' : etat ? 'Voir' : 'Jouer', icone('suite', 18)))));
  }

  corps.appendChild(blocLibre(banque));

  if (anciennes.length) {
    corps.appendChild(h('section', { class: 'bloc' },
      h('h2', { class: 'bloc-titre' }, 'Les quiz précédents'),
      h('ul', { class: 'quiz-anciens' }, anciennes.map((x) => {
        const r = resultats[x.id] && resultats[x.id].premier;
        return h('li', null, h('a', { class: 'quiz-ancien', href: `#/quiz/semaine/${x.id}` },
          h('span', { class: 'quiz-ancien-titre' }, x.titre || `Le quiz du ${dateCourte(x.id)}`),
          h('span', { class: 'quiz-ancien-score' + (r ? '' : ' a-jouer') }, r ? sur(r.score, r.total) : 'À jouer'),
          icone('suite', 18)));
      }))));
  }
  corps.appendChild(h('p', { class: 'quiz-note' }, 'Vos scores restent dans ce navigateur : rien n’est envoyé.'));
  return page;
}

/** Quiz libre : filtre facultatif par grand thème, puis « Lancer une série ». */
function blocLibre(banque) {
  const sec = h('section', { class: 'bloc', id: 'quiz-libre' }, h('h2', { class: 'bloc-titre' }, 'Quiz libre'));
  if (!banque || !banque.length) {
    sec.appendChild(vide('Le quiz libre arrive bientôt.'));
    return sec;
  }
  const presents = AXES.filter((a) => banque.some((q) => axeDe(q) === a.id));
  if (!presents.some((a) => a.id === filtreLibre.axe)) filtreLibre.axe = 'tous';
  const nb = (axe) => (axe === 'tous' ? banque.length : banque.filter((q) => axeDe(q) === axe).length);
  const puces = {};
  const bouton = h('button', { class: 'btn-quiz', type: 'button' });
  const maj = () => {
    for (const [id, b] of Object.entries(puces)) b.setAttribute('aria-pressed', String(filtreLibre.axe === id));
    const n = Math.min(NB_SERIE, nb(filtreLibre.axe));
    bouton.textContent = `Lancer une série de ${n} question${n > 1 ? 's' : ''}`;
  };
  bouton.addEventListener('click', () => {
    garderEnCours('libre', null);
    const a = AXES.find((x) => x.id === filtreLibre.axe);
    location.hash = a ? `#/quiz/libre/${a.slug}` : '#/quiz/libre';
  });
  const barre = presents.length > 1 ? h('div', { class: 'filtres filtres-quiz', role: 'group', 'aria-label': 'Choisir un grand thème' },
    [{ id: 'tous', court: 'Tous les thèmes' }, ...presents].map((a) => {
      puces[a.id] = h('button', { class: `puce filtre${a.icone ? ` puce-axe axe-${a.id}` : ''}`, type: 'button', onclick: () => { filtreLibre.axe = a.id; maj(); } },
        a.icone ? h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)) : null,
        a.court, h('span', { class: 'puce-nb' }, String(nb(a.id))));
      return puces[a.id];
    })) : null;
  maj();

  const p = enCours('libre');
  const historique = liste(lire(STOCK.libre, []));
  const bonnes = historique.reduce((t, x) => t + (x.score || 0), 0);
  const total = historique.reduce((t, x) => t + (x.total || 0), 0);
  remplir(sec, sec.firstChild,
    h('p', { class: 'aide' }, `Des séries de ${NB_SERIE} questions tirées au hasard parmi les ${banque.length} de la banque. Vous pouvez choisir un grand thème.`),
    barre,
    h('div', { class: 'quiz-lancer' },
      p ? h('a', { class: 'btn-quiz secondaire', href: lienLibre(p.axe) }, `Reprendre la série en cours (question ${Math.min(p.pos + 1, p.ids.length)} sur ${p.ids.length})`) : null,
      bouton),
    total ? h('p', { class: 'quiz-stats' }, `Vos séries : ${historique.length} jouée${historique.length > 1 ? 's' : ''}, ${Math.round((bonnes / total) * 100)} % de bonnes réponses.`) : null);
  return sec;
}

const lienLibre = (axe) => {
  const a = AXES.find((x) => x.id === axe);
  return a ? `#/quiz/libre/${a.slug}` : '#/quiz/libre';
};

// ---------- Partie (#/quiz/semaine/<id>, #/quiz/libre[/<thème>]) ----------

export async function vuePartie({ semaine, slug }) {
  const libre = !semaine;
  const page = h('div', { class: 'page page-quiz' }, barreRetour(libre ? 'Quiz libre' : 'Le quiz de la semaine', 'presidentielle'));
  const [quiz, parId] = await Promise.all([chargerIndex(), candidatsParId()]);
  if (!quiz) {
    page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Qui propose quoi ?'), vide('Le quiz arrive bientôt.')));
    return page;
  }

  let titre; let questions; let cle; let tirer = null; let axe = 'tous';
  if (libre) {
    const banque = await chargerBanque(quiz);
    if (!banque || !banque.length) {
      page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Quiz libre'), vide('Le quiz libre arrive bientôt.')));
      return page;
    }
    const a = AXES.find((x) => x.slug === slug);
    axe = a ? a.id : 'tous';
    const pool = a ? banque.filter((q) => axeDe(q) === a.id) : banque;
    titre = a ? `Quiz libre · ${a.libelle}` : 'Quiz libre';
    cle = 'libre';
    const parIdQ = new Map(banque.map((q) => [q.id, q]));
    tirer = () => tirage(pool, NB_SERIE).map((q) => q.id);
    questions = (ids) => ids.map((id) => parIdQ.get(id)).filter(Boolean);
    if (!pool.length) {
      page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre), vide('Pas encore de question sur ce thème.'),
        h('a', { class: 'lien-suite', href: '#/quiz' }, 'Choisir un autre thème', icone('suite', 18))));
      return page;
    }
  } else {
    if (!idSemaineValide(semaine)) throw new Error('absent');
    const meta = quiz.semaines.find((x) => x.id === semaine);
    const fichier = await D.quizFichier(cheminSemaine(quiz, semaine));
    const qs = liste(fichier.questions).filter(questionValide);
    titre = (typeof fichier.titre === 'string' && fichier.titre) || (meta && meta.titre) || `Le quiz du ${dateCourte(semaine)}`;
    cle = `semaine:${semaine}`;
    tirer = () => qs.map((q) => q.id);
    const parIdQ = new Map(qs.map((q) => [q.id, q]));
    questions = (ids) => ids.map((id) => parIdQ.get(id)).filter(Boolean);
    if (!qs.length) {
      page.appendChild(h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre), vide('Ce quiz n’a pas de question pour le moment.')));
      return page;
    }
  }

  // Partie en cours retrouvée (retour depuis « Voir sa fiche »), sinon nouvelle partie.
  // Une semaine déjà jouée et sans partie en cours s'ouvre sur ses résultats.
  let partie = enCours(cle);
  if (partie && (partie.axe || 'tous') !== axe) partie = null;
  if (partie && questions(partie.ids).length !== partie.ids.length) partie = null;
  const nouvelle = () => ({ ids: tirer(), reponses: {}, pos: 0, axe, debut: Date.now() });
  const resultatSemaine = !libre && !partie ? lire(STOCK.semaines, {})[semaine] : null;
  if (resultatSemaine && resultatSemaine.dernier && resultatSemaine.dernier.reponses) {
    const r = resultatSemaine.dernier;
    const ids = tirer();
    if (ids.some((id) => r.reponses[id])) partie = { ids, reponses: r.reponses, pos: -1, axe };
  }
  if (!partie) { partie = nouvelle(); garderEnCours(cle, partie); }

  const zone = h('div', { class: 'contenu quiz-zone' });
  page.append(h('h1', { class: 'cache-visuel' }, titre), zone);

  const ctx = { titre, libre, parId, questions, cle, partie, zone, axe,
    rejouer: () => { ctx.partie = nouvelle(); garderEnCours(cle, ctx.partie); dessiner(ctx, true); } };
  dessiner(ctx, false);
  return page;
}

/** Tirage du quiz libre : les questions les moins vues d'abord, au hasard parmi elles. */
function tirage(pool, n) {
  const vues = lire(STOCK.vues, {});
  return pool.map((q) => ({ q, r: (Number(vues[q.id]) || 0) + Math.random() }))
    .sort((a, b) => a.r - b.r).slice(0, n).map((x) => x.q);
}

function dessiner(ctx, focus) {
  const qs = ctx.questions(ctx.partie.ids);
  if (ctx.partie.pos < 0 || ctx.partie.pos >= qs.length) ecranFin(ctx, qs, focus);
  else ecranQuestion(ctx, qs, focus);
}

/** Barre de progression : une case par question (bonne, ratée, en cours, à venir). */
function progression(partie, qs, pos) {
  return h('div', { class: 'quiz-progression' },
    pos >= 0 ? h('p', { class: 'quiz-compteur' }, `Question ${pos + 1} sur ${qs.length}`) : null,
    h('ol', { class: 'quiz-barre', 'aria-hidden': 'true' }, qs.map((q, i) => {
      const r = partie.reponses[q.id];
      const cl = r ? (r === q.reponse ? 'bonne' : 'ratee') : i === pos ? 'actuelle' : '';
      return h('li', { class: cl });
    })));
}

function ecranQuestion(ctx, qs, focus) {
  const { partie, parId } = ctx;
  const q = qs[partie.pos];
  const a = AXES.find((x) => x.id === axeDe(q));
  const derniere = partie.pos === qs.length - 1;
  const titreQ = h('h2', { class: 'quiz-question', id: 'quiz-question', tabindex: '-1' }, q.question);
  const correction = h('div', { class: 'quiz-correction', hidden: true });
  const suite = h('button', { class: 'btn-quiz', type: 'button', disabled: true }, derniere ? 'Voir mon score' : 'Question suivante');
  const cartes = liste(q.choix).map((id) => carteChoix(candidatDe(id, parId), () => repondre(id)));

  const montrer = (choisi, annoncer) => {
    const c = candidatDe(q.reponse, parId);
    const bon = choisi === q.reponse;
    liste(q.choix).forEach((id, i) => {
      const b = cartes[i];
      b.setAttribute('aria-disabled', 'true');
      b.classList.add(id === q.reponse ? 'bonne' : id === choisi ? 'ratee' : 'eteinte');
      if (id === q.reponse || id === choisi) {
        b.querySelector('.quiz-carte-signe').replaceChildren(icone(id === q.reponse ? 'coche' : 'fermer', 18));
        b.appendChild(h('span', { class: 'cache-visuel' }, id === q.reponse ? ' : bonne réponse' : ' : votre réponse'));
      }
    });
    const verdict = h('p', { class: 'quiz-verdict ' + (bon ? 'bonne' : 'ratee'), tabindex: '-1' },
      h('span', { class: 'quiz-verdict-signe', 'aria-hidden': 'true' }, icone(bon ? 'coche' : 'fermer', 18)),
      h('span', null, bon ? `Bonne réponse : ${c.nom}.` : `Non : c’était ${c.nom}.`));
    remplir(correction, verdict, detailCorrection(q, parId));
    correction.hidden = false;
    suite.disabled = false;
    if (annoncer) {
      verdict.focus({ preventScroll: true });
      correction.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };
  function repondre(id) {
    if (partie.reponses[q.id]) return;
    partie.reponses[q.id] = id;
    garderEnCours(ctx.cle, partie);
    const vues = lire(STOCK.vues, {});
    vues[q.id] = (Number(vues[q.id]) || 0) + 1;
    ecrire(STOCK.vues, vues);
    montrer(id, true);
  }
  suite.addEventListener('click', () => {
    if (!partie.reponses[q.id]) return;
    partie.pos += 1;
    if (partie.pos >= qs.length) terminer(ctx, qs);
    else garderEnCours(ctx.cle, partie);
    dessiner(ctx, true);
  });

  remplir(ctx.zone,
    progression(partie, qs, partie.pos),
    h('p', { class: `etiquette quiz-sujet axe-${a.id}` },
      h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)),
      [a.court, typeof q.sujet === 'string' && q.sujet.trim() ? q.sujet : null].filter(Boolean).join(' · ')),
    titreQ,
    h('div', { class: 'quiz-choix', role: 'group', 'aria-labelledby': 'quiz-question' }, cartes),
    correction,
    h('div', { class: 'quiz-suite' }, suite));
  if (partie.reponses[q.id]) montrer(partie.reponses[q.id], false);
  if (focus) { window.scrollTo(0, 0); titreQ.focus({ preventScroll: true }); }
}

/** Grande carte d'un candidat : bande et contour de la couleur du parti, photo (ou initiales), nom, parti. */
function carteChoix(c, surChoix) {
  const coul = couleurSure(c.couleur);
  const rond = h('span', { class: 'quiz-carte-photo', style: { '--c': coul, '--t': texteSur(coul) } },
    h('span', { 'aria-hidden': 'true' }, initiales(c.nom)));
  const src = vignette(c.photo_url, 120);
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.remove());
    rond.appendChild(img);
  }
  const b = h('button', { class: 'quiz-carte', type: 'button', style: { '--c': coul } },
    h('span', { class: 'quiz-carte-signe', 'aria-hidden': 'true' }),
    rond,
    h('span', { class: 'quiz-carte-nom' }, c.nom || c.id),
    c.parti ? h('span', { class: 'quiz-carte-parti' }, c.parti) : null);
  b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') surChoix(); });
  return b;
}

/** Explication, sources et « Voir sa fiche » (sur le bon grand thème). */
function detailCorrection(q, parId) {
  const lien = q.candidat_lien && typeof q.candidat_lien === 'object' && idValide(q.candidat_lien.candidat) ? q.candidat_lien : { candidat: q.reponse, axe: q.axe };
  const a = AXES.find((x) => x.id === lien.axe);
  const c = candidatDe(lien.candidat, parId);
  return [
    typeof q.explication === 'string' && q.explication.trim() ? h('p', { class: 'quiz-explication' }, q.explication) : null,
    ...liste(q.sources).slice(0, 3).map((s) => sourceMini(s)),
    lienFiche(lien.candidat, a, c),
  ];
}

/**
 * « Voir sa fiche » : l'onglet Promesses sur le bon grand thème. Un candidat sans programme (fiche de présentation)
 * n'a rien dans Promesses : on ouvre alors son Résumé, où ses positions sont rangées par grand thème.
 */
function lienFiche(id, a, c) {
  const base = `#/candidat/${id}`;
  const promesses = a ? `${base}/promesses/${a.slug}` : base;
  const lien = h('a', { class: 'quiz-fiche', href: promesses, 'aria-label': `Voir la fiche de ${c.nom}` + (a ? `, ${a.libelle}` : '') },
    'Voir sa fiche', icone('suite', 18));
  if (a) {
    D.siPossible(D.candidat(id)).then((fiche) => {
      const aProgramme = fiche && liste(fiche.programme).some((t) => t && liste(t.propositions).length);
      if (fiche && !aProgramme) lien.setAttribute('href', base);
    });
  }
  return lien;
}

/** Fin de partie : résultat gardé dans le navigateur, partie en cours effacée. */
function terminer(ctx, qs) {
  const { partie } = ctx;
  const res = { score: score(partie, qs), total: qs.length, le: Date.now(), reponses: partie.reponses };
  if (ctx.libre) {
    const hist = liste(lire(STOCK.libre, []));
    hist.unshift({ score: res.score, total: res.total, le: res.le, axe: ctx.axe });
    ecrire(STOCK.libre, hist.slice(0, 50));
  } else {
    const id = ctx.cle.slice('semaine:'.length);
    const tout = lire(STOCK.semaines, {});
    const avant = tout[id] || {};
    tout[id] = { premier: avant.premier || { score: res.score, total: res.total, le: res.le }, dernier: res };
    ecrire(STOCK.semaines, tout);
  }
  garderEnCours(ctx.cle, null);
}

function ecranFin(ctx, qs, focus) {
  const { partie, parId } = ctx;
  partie.pos = -1;
  const n = score(partie, qs);
  const ratees = qs.filter((q) => partie.reponses[q.id] !== q.reponse);
  const titreScore = h('h2', { class: 'quiz-score', tabindex: '-1', 'aria-label': `Votre score : ${n} sur ${qs.length}` },
    String(n), h('span', { class: 'quiz-score-sur' }, `\u202F/\u202F${qs.length}`));
  remplir(ctx.zone,
    h('div', { class: 'quiz-fin' + (n === qs.length ? ' parfait' : '') },
      h('p', { class: 'quiz-fin-titre' }, ctx.titre),
      titreScore,
      h('p', { class: 'quiz-mot' }, motFinal(n, qs.length)),
      progression(partie, qs, -1)),
    h('div', { class: 'quiz-actions' },
      h('button', { class: 'btn-quiz', type: 'button', onclick: ctx.rejouer }, ctx.libre ? 'Nouvelle série' : 'Rejouer'),
      h('a', { class: 'btn-quiz secondaire', href: '#/quiz' }, ctx.libre ? 'Choisir un thème' : 'Quiz libre')),
    ratees.length ? h('section', { class: 'bloc' },
      h('h2', { class: 'bloc-titre' }, ratees.length > 1 ? `Les ${ratees.length} questions ratées` : 'La question ratée'),
      h('ol', { class: 'quiz-ratees' }, ratees.map((q) => {
        const choisi = partie.reponses[q.id];
        return h('li', { class: 'quiz-ratee' },
          h('p', { class: 'quiz-ratee-question' }, q.question),
          choisi ? h('p', { class: 'quiz-ratee-ligne ratee' }, h('span', { class: 'quiz-ratee-signe', 'aria-hidden': 'true' }, icone('fermer', 14)),
            h('span', null, 'Votre réponse : ', h('strong', null, candidatDe(choisi, parId).nom))) : null,
          h('p', { class: 'quiz-ratee-ligne bonne' }, h('span', { class: 'quiz-ratee-signe', 'aria-hidden': 'true' }, icone('coche', 14)),
            h('span', null, 'Bonne réponse : ', h('strong', null, candidatDe(q.reponse, parId).nom))),
          ...detailCorrection(q, parId));
      }))) : null);
  if (focus) { window.scrollTo(0, 0); titreScore.focus({ preventScroll: true }); }
}
