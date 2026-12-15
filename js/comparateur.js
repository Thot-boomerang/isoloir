// Comparateur question par question (#/comparateur), d'après `candidats/comparateur.json`.
// Deux présentations : « Par sujet » (par défaut, 15/12/2026) — un sujet, sa question, puis une carte par candidat
// rangée sous l'option qu'il défend — et « Vue d'ensemble » — toutes les questions, les réponses sur une même échelle.
// Neutralité : tous les candidats ; même mise en forme pour chacun ; ordre de l'index.
import { h, icone, liste, source, sourceMini, dateCourte, sansAccents, couleurSure, INSTITUTIONS } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, majLe, deduireNomCourt } from './composants.js';
import { AXES } from './candidat.js';

const MAX_CHOIX = 4;
const etat = { vue: 'sujet', mode: 'tous', choix: [], axe: 'tous', texte: '', sujetAxe: null, qid: null };
const VOTE = { pour: 'pour', contre: 'contre', abstention: 'abstention', absent: 'absent', partage: 'partagé' };

const nomCourt = (c) => c.nom_court || deduireNomCourt(c.nom);

/** Questions valides du fichier (au moins deux options). */
function questionsValides(comp) {
  return liste(comp && comp.questions).filter((q) => q && q.id && q.question && liste(q.options).filter((o) => o && o.id).length >= 2);
}

export async function vueComparateur() {
  const [comp, index] = await Promise.all([D.siPossible(D.comparateur()), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const questions = questionsValides(comp);
  const candidats = liste(index.candidats).filter((c) => c && c.id);
  const parId = new Map(candidats.map((c) => [c.id, c]));
  etat.choix = etat.choix.filter((id) => parId.has(id));

  const entete = [barreRetour('Comparateur', 'presidentielle'), h('h1', { class: 'titre-page' }, 'Comparer les candidats')];
  if (!questions.length) {
    return h('div', { class: 'page' }, entete[0], h('div', { class: 'contenu' }, entete[1],
      vide('Le comparateur n’est pas encore disponible.')));
  }

  const zone = h('div', { class: 'comp-questions' });
  const zoneChoix = h('div', { class: 'comp-choix' });
  const pucesMode = {};
  const pucesAxe = {};
  const axesPresents = AXES.filter((a) => questions.some((q) => axeDe(q) === a.id));

  const maj = () => {
    for (const [m, b] of Object.entries(pucesMode)) b.setAttribute('aria-pressed', String(etat.mode === m));
    for (const [a, b] of Object.entries(pucesAxe)) b.setAttribute('aria-pressed', String(etat.axe === a));
    zoneChoix.hidden = etat.mode !== 'choix';
    if (etat.mode === 'choix') majChoix();
    const montres = etat.mode === 'choix' ? etat.choix.map((id) => parId.get(id)) : candidats;
    const qs = questions.filter((q) => etat.axe === 'tous' || axeDe(q) === etat.axe);
    if (etat.mode === 'choix' && etat.choix.length < 2) {
      zone.replaceChildren(vide('Choisissez au moins 2 candidats (4 au plus).'));
      return;
    }
    zone.replaceChildren(...AXES.map((a) => {
      const qa = qs.filter((q) => axeDe(q) === a.id);
      if (!qa.length) return null;
      return h('section', { class: `comp-axe axe-${a.id}` },
        h('h2', { class: 'comp-axe-titre' }, h('span', { class: 'axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)), a.libelle),
        qa.map((q) => carteQuestion(q, montres, etat.mode === 'tous')));
    }).filter(Boolean));
  };

  // Choix de 2 à 4 candidats : recherche et bulles à cocher.
  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Nom ou parti', 'aria-label': 'Chercher un candidat à comparer',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  champ.value = etat.texte;
  const grille = h('div', { class: 'comp-candidats' });
  const compteChoix = h('p', { class: 'compte', 'aria-live': 'polite' });
  champ.addEventListener('input', () => { etat.texte = champ.value; majChoix(); });
  function majChoix() {
    const q = sansAccents(etat.texte.trim());
    const l = candidats.filter((c) => etat.choix.includes(c.id) || !q || sansAccents(`${c.nom} ${c.nom_court || ''} ${c.parti || ''}`).includes(q));
    grille.replaceChildren(...l.map((c) => {
      const pris = etat.choix.includes(c.id);
      const plein = !pris && etat.choix.length >= MAX_CHOIX;
      return h('button', { class: 'comp-candidat', type: 'button', 'aria-pressed': String(pris), disabled: plein,
        'data-id': c.id, style: { '--c': couleurSure(c.couleur) },
        onclick: () => {
          etat.choix = pris ? etat.choix.filter((id) => id !== c.id) : [...etat.choix, c.id];
          maj();
          // La grille est reconstruite : on rend le focus au même candidat.
          const b = [...grille.children].find((x) => x.dataset && x.dataset.id === c.id);
          if (b) b.focus();
        } }, h('span', { class: 'point', 'aria-hidden': 'true' }), nomCourt(c));
    }));
    if (!l.length) grille.appendChild(vide('Aucun candidat ne correspond.'));
    compteChoix.textContent = `${etat.choix.length} sur ${MAX_CHOIX} choisis`;
  }
  zoneChoix.append(h('label', { class: 'recherche' }, icone('loupe', 20), champ), compteChoix, grille);

  const barreMode = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Candidats montrés' },
    [['tous', 'Tous les candidats'], ['choix', 'Choisir 2 à 4']].map(([m, l]) => {
      pucesMode[m] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { etat.mode = m; maj(); } }, l);
      return pucesMode[m];
    }));
  const barreAxe = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Grand thème' },
    [{ id: 'tous', libelle: 'Tous les thèmes' }, ...axesPresents].map((a) => {
      pucesAxe[a.id] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { etat.axe = a.id; maj(); } },
        a.libelle, h('span', { class: 'puce-nb' }, String(a.id === 'tous' ? questions.length : questions.filter((q) => axeDe(q) === a.id).length)));
      return pucesAxe[a.id];
    }));
  if (etat.axe !== 'tous' && !axesPresents.some((a) => a.id === etat.axe)) etat.axe = 'tous';
  maj();

  // Choix de la présentation : « Par sujet » ou « Vue d'ensemble ».
  const ensemble = h('div', { class: 'comp-ensemble' },
    h('p', { class: 'aide' }, 'Toutes les questions, avec la position de chaque candidat sur une même échelle.'),
    barreMode, zoneChoix, barreAxe, zone);
  const parSujet = vueParSujet(questions, candidats);
  const boutonsVue = {};
  const majVue = () => {
    ensemble.hidden = etat.vue !== 'ensemble';
    parSujet.hidden = etat.vue !== 'sujet';
    for (const [v, b] of Object.entries(boutonsVue)) b.setAttribute('aria-pressed', String(etat.vue === v));
  };
  const barreVue = h('div', { class: 'choix-vue', role: 'group', 'aria-label': 'Présentation' },
    [['sujet', 'Par sujet'], ['ensemble', 'Vue d’ensemble']].map(([v, l]) => {
      boutonsVue[v] = h('button', { class: 'choix-vue-bouton', type: 'button', onclick: () => { etat.vue = v; majVue(); } }, l);
      return boutonsVue[v];
    }));
  majVue();

  return h('div', { class: 'page page-large comparateur' },
    entete[0],
    h('div', { class: 'contenu' },
      entete[1],
      barreVue, parSujet, ensemble,
      majLe(comp.mis_a_jour)));
}

// ---------- Vue « Par sujet » ----------

/** Puces des grands thèmes, puis des sujets du thème, puis la question choisie. */
function vueParSujet(questions, candidats) {
  const axesPresents = AXES.filter((a) => questions.some((q) => axeDe(q) === a.id));
  if (!axesPresents.some((a) => a.id === etat.sujetAxe)) etat.sujetAxe = axesPresents[0].id;
  const zone = h('div', { class: 'sujet-zone' });
  const barreSujets = h('div', { class: 'puces-sujets', role: 'group', 'aria-label': 'Sujet' });
  const pucesAxe = {};
  let pucesSujet = {};

  const majQuestion = () => {
    for (const [id, b] of Object.entries(pucesSujet)) b.setAttribute('aria-pressed', String(etat.qid === id));
    zone.replaceChildren(blocSujet(questions.find((q) => q.id === etat.qid), candidats));
  };
  const majAxe = () => {
    for (const [id, b] of Object.entries(pucesAxe)) b.setAttribute('aria-pressed', String(etat.sujetAxe === id));
    const qs = questions.filter((q) => axeDe(q) === etat.sujetAxe);
    if (!qs.some((q) => q.id === etat.qid)) etat.qid = qs[0].id;
    // Deux questions sur le même sujet : la puce prend le texte de la question.
    const doublons = new Set(qs.map((q) => q.sujet).filter((x, i, t) => x && t.indexOf(x) !== i));
    pucesSujet = {};
    barreSujets.replaceChildren(...qs.map((q) => {
      pucesSujet[q.id] = h('button', { class: 'puce puce-sujet', type: 'button', onclick: () => { etat.qid = q.id; majQuestion(); } },
        q.sujet && !doublons.has(q.sujet) ? q.sujet : q.question);
      return pucesSujet[q.id];
    }));
    majQuestion();
  };
  const barreAxes = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Grand thème' }, axesPresents.map((a) => {
    pucesAxe[a.id] = h('button', { class: `puce filtre puce-axe axe-${a.id}`, type: 'button', onclick: () => { etat.sujetAxe = a.id; majAxe(); } },
      h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)), a.court || a.libelle);
    return pucesAxe[a.id];
  }));
  majAxe();
  return h('div', { class: 'comp-par-sujet' },
    h('p', { class: 'aide' }, 'Choisissez un sujet : qui propose quoi, en une phrase, avec la source.'),
    barreAxes, barreSujets, zone);
}

/** Une question : intitulé, contexte, puis les cartes des candidats rangées par option ; en bas, ceux sans proposition connue. */
function blocSujet(q, candidats) {
  const options = liste(q.options).filter((o) => o && o.id);
  const optionsParId = new Map(options.map((o) => [o.id, o]));
  const lignes = candidats.map((c) => {
    const r = reponseDe(q, c.id);
    return { c, r, statut: statutDe(q, r, optionsParId) };
  });
  const groupe = (titre, l, option, classe = '') => h('section', { class: `sujet-groupe ${classe}` },
    h('h3', { class: 'sujet-option' }, h('span', null, titre),
      h('span', { class: 'sujet-option-nb' }, l.length ? `${l.length} candidat${l.length > 1 ? 's' : ''}` : 'Aucun candidat')),
    l.length ? h('div', { class: 'sujet-cartes' }, l.map((x) => carteSujet(x, option))) : null);
  const ambigus = lignes.filter((l) => l.statut === 'ambigu');
  // Candidats retirés : montrés s'ils ont une réponse, mais pas dans la liste « sans proposition ».
  const sans = lignes.filter((l) => (l.statut === 'sans_position' || l.statut === 'non_verifie') && l.c.statut !== 'retire');

  return h('article', { class: `sujet axe-${axeDe(q)}` },
    h('div', { class: 'sujet-tete' },
      q.sujet ? h('p', { class: 'etiquette sujet-etiquette' }, q.sujet) : null,
      h('h2', { class: 'sujet-question' }, q.question),
      q.contexte ? h('p', { class: 'sujet-contexte' }, q.contexte) : null,
      q.contexte ? sourceMini(q.source_contexte) : null),
    options.map((o) => groupe(o.libelle || o.id, lignes.filter((l) => l.statut === 'position' && l.r.option === o.id), o)),
    ambigus.length ? groupe('Position pas tranchée', ambigus, null, 'sujet-ambigu') : null,
    sans.length ? h('section', { class: 'sujet-sans' },
      h('h3', { class: 'sujet-option' }, h('span', null, 'Pas de proposition connue à ce jour'),
        h('span', { class: 'sujet-option-nb' }, `${sans.length} candidat${sans.length > 1 ? 's' : ''}`)),
      h('p', { class: 'aide' }, 'Ne se sont pas prononcés, ou leur position n’a pas encore été cherchée.'),
      h('div', { class: 'sujet-sans-bulles' }, sans.map((l) => bulle(l.c, { taille: 'mini' })))) : null);
}

/** Carte d'un candidat : bandeau de la couleur du parti, photo, nom, sa proposition en une phrase, « Lire la suite ». */
function carteSujet({ c, r }, option) {
  const formulation = typeof r.formulation === 'string' && r.formulation.trim() ? r.formulation : null;
  const precision = typeof r.precision === 'string' && r.precision.trim() ? r.precision : null;
  const v = r.vote && typeof r.vote === 'object' ? r.vote : null;
  // Sans `formulation` : le libellé de l'option, et la précision tout de suite dessous.
  const suite = [
    formulation && precision ? h('p', { class: 'sujet-precision' }, precision) : null,
    sourceMini(r.source),
    v ? blocVoteSujet(v) : null,
  ].filter(Boolean);
  const libelleSuite = formulation && precision ? 'Lire la suite' : v ? 'Source et vote' : 'Source';
  return h('div', { class: 'sujet-carte', style: { '--c': couleurSure(c.couleur) } },
    h('a', { class: 'sujet-qui', href: `#/candidat/${c.id}` }, bulle(c, { taille: 'tete', lien: false }), h('span', { class: 'sujet-nom' }, nomCourt(c))),
    h('p', { class: 'sujet-formulation' }, formulation || (option ? option.libelle || option.id : 'Position pas tranchée')),
    !formulation && precision ? h('p', { class: 'sujet-precision' }, precision) : null,
    suite.length ? h('details', { class: 'sujet-suite' },
      h('summary', null, libelleSuite, icone('suite', 16)), h('div', { class: 'sujet-suite-corps' }, suite)) : null);
}

function blocVoteSujet(v) {
  const quand = [v.date ? dateCourte(v.date) : null, INSTITUTIONS[v.institution] || v.institution].filter(Boolean).join(' · ');
  const texte = typeof v.en_clair === 'string' && v.en_clair.trim() ? v.en_clair : v.texte;
  return h('div', { class: 'sujet-vote' },
    h('p', null, h('strong', null, v.qui === 'groupe' ? `Les élus de son parti${v.groupe ? ` (${v.groupe})` : ''} ont voté ` : 'A voté ',
      VOTE[v.vote] || 'sans vote connu'), texte ? [' : ', texte] : null),
    quand ? h('p', { class: 'vote-meta' }, quand) : null,
    sourceMini(v.source));
}

const axeDe = (q) => (AXES.some((a) => a.id === q.axe) ? q.axe : 'autres');

/** Réponse retenue d'un candidat à une question (la plus récente s'il y en a plusieurs). */
function reponseDe(q, id) {
  const l = liste(q.reponses).filter((r) => r && r.candidat === id);
  if (!l.length) return null;
  return l.sort((a, b) => String((b.source && b.source.date) || '').localeCompare(String((a.source && a.source.date) || '')))[0];
}

/** Statut d'affichage : `position` (avec une option connue), `sans_position`, `ambigu` ou `non_verifie`. */
function statutDe(q, r, optionsParId) {
  if (!r) return 'non_verifie';
  if (r.statut === 'sans_position') return 'sans_position';
  if (r.statut === 'ambigu') return 'ambigu';
  return optionsParId.has(r.option) ? 'position' : 'ambigu';
}

const LIBELLE_STATUT = { sans_position: 'Ne se prononce pas', ambigu: 'Position ambiguë', non_verifie: 'Pas encore vérifié' };

function carteQuestion(q, montres, tous) {
  const options = liste(q.options).filter((o) => o && o.id);
  const optionsParId = new Map(options.map((o) => [o.id, o]));
  const lignes = montres.map((c) => {
    const r = reponseDe(q, c.id);
    return { c, r, statut: statutDe(q, r, optionsParId) };
  });
  const parOption = new Map(options.map((o) => [o.id, lignes.filter((l) => l.statut === 'position' && l.r.option === o.id)]));
  const autres = ['sans_position', 'ambigu', 'non_verifie'].map((s) => [s, lignes.filter((l) => l.statut === s)]).filter(([, l]) => l.length);
  const taille = tous ? 'mini' : 'petite';

  const visuel = q.ordonnee === true
    ? h('div', { class: 'comp-echelle', style: { '--n': String(options.length) } },
      options.map((o) => h('div', { class: 'comp-cran' },
        h('div', { class: 'comp-bulles' }, parOption.get(o.id).map((l) => pion(l.c, taille))),
        h('span', { class: 'comp-rail', 'aria-hidden': 'true' }, h('span', { class: 'comp-point' })),
        h('span', { class: 'comp-option' }, o.libelle || o.id))))
    : h('ul', { class: 'comp-liste-options' }, options.map((o) => h('li', null,
      h('span', { class: 'comp-option' }, o.libelle || o.id),
      parOption.get(o.id).length ? h('span', { class: 'comp-bulles' }, parOption.get(o.id).map((l) => pion(l.c, taille)))
        : h('span', { class: 'gris petit-texte' }, 'Aucun candidat'))));

  const reponses = h('div', { class: 'comp-reponses' }, lignes.filter((l) => !(tous && l.statut === 'non_verifie')).map((l) => ligneReponse(l, optionsParId)));
  return h('article', { class: 'carte comp-question' },
    q.sujet ? h('p', { class: 'etiquette comp-sujet' }, q.sujet) : null,
    h('h3', { class: 'comp-intitule' }, q.question),
    q.contexte ? h('p', { class: 'comp-contexte' }, q.contexte) : null,
    q.contexte ? source(q.source_contexte, 'Source : ') : null,
    visuel,
    autres.length ? h('ul', { class: 'comp-sans-reponse' }, autres.map(([s, l]) => h('li', null,
      h('strong', null, LIBELLE_STATUT[s], ' : '),
      s === 'non_verifie' && tous ? `${l.length} candidat${l.length > 1 ? 's' : ''}` : l.map((x, i) => [i ? ', ' : '', nomCourt(x.c)])))) : null,
    tous && !reponses.childElementCount ? null : tous ? h('details', { class: 'comp-detail' },
      h('summary', null, 'Le détail des réponses et des sources', icone('suite', 18)), reponses) : reponses);
}

const pion = (c, taille) => bulle(c, { taille });

function ligneReponse({ c, r, statut }, optionsParId) {
  const v = r && r.vote && typeof r.vote === 'object' ? r.vote : null;
  return h('div', { class: `comp-reponse statut-${statut}` },
    h('a', { class: 'comp-qui', href: `#/candidat/${c.id}` }, h('span', { class: 'point', style: { '--c': couleurSure(c.couleur) }, 'aria-hidden': 'true' }), nomCourt(c)),
    statut === 'position'
      ? h('p', { class: 'comp-dit' }, h('span', { class: 'comp-pre' }, 'Position : '), h('strong', null, optionsParId.get(r.option).libelle || r.option))
      : h('p', { class: 'comp-dit' }, h('span', { class: 'pastille pastille-statut-rep' }, LIBELLE_STATUT[statut])),
    r && r.precision ? h('p', { class: 'comp-precision' }, r.precision) : null,
    r ? source(r.source, 'Source : ') : null,
    v ? h('div', { class: 'comp-vote' },
      h('p', null, h('span', { class: 'comp-pre' }, 'Vote : '),
        v.qui === 'groupe' ? `Son groupe${v.groupe ? ` (${v.groupe})` : ''} a voté ` : 'A voté ',
        h('strong', null, VOTE[v.vote] || 'sans vote connu'), v.texte ? [' : ', v.texte] : null),
      h('p', { class: 'vote-meta' }, [v.date ? dateCourte(v.date) : null, INSTITUTIONS[v.institution] || v.institution, v.scrutin].filter(Boolean).join(' · ')),
      source(v.source, 'Source : ')) : null);
}
