// Comparateur question par question, d'après `candidats/comparateur.json` (docs/design.md, « Comparer, boussole, casseroles »).
// - #/comparateur : les 6 grands thèmes en grandes tuiles ;
// - #/comparateur/<thème> : ses questions en cartes, les bulles des candidats placées sur l'échelle des options ;
//   un appui sur une bulle montre sa proposition et sa source ; « Toutes les réponses » déplie la vue « Par sujet »
//   (une carte par candidat, rangée sous son option) ;
// - #/comparateur/tout : toutes les questions d'un coup ;
// - #/comparateur/duel[/<a>[/<b>]] : deux candidats côte à côte, question par question.
// La barre de bulles du haut (tous les candidats, ou 2 à 4 choisis) reste visible en défilant.
// Neutralité : même mise en forme pour chacun, ordre de l'index. Les bulles sont toujours créées à neuf pour leur
// candidat (jamais un élément réutilisé pour un autre candidat : sa photo ne peut pas rester celle d'un autre).
import { h, icone, liste, sourceMini, dateCourte, sansAccents, couleurSure, INSTITUTIONS } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, majLe, deduireNomCourt } from './composants.js';
import { AXES } from './candidat.js';
import { duel as comparerDuel, positionsDe, reponseDe as reponseCalcul, reponsePour } from './boussole-calcul.js';
import { carteBoussole } from './boussole.js';

const MAX_CHOIX = 4;
// Gardé pendant la visite : candidats choisis, recherche de la barre, duel en cours, filtres du duel.
const etat = { choix: [], texte: '', duel: [null, null], duelAxe: 'tous', duelComparables: false };
const VOTE = { pour: 'pour', contre: 'contre', abstention: 'abstention', absent: 'absent', partage: 'partagé' };
const LIBELLE_STATUT = { sans_position: 'Ne se prononce pas', ambigu: 'Position pas tranchée', non_verifie: 'Pas encore vérifié' };
const DUEL = {
  meme: { libelle: 'Même position', icone: 'egal' },
  proches: { libelle: 'Même sens', icone: 'tilde' },
  opposes: { libelle: 'Pas d’accord', icone: 'different' },
  differents: { libelle: 'Positions différentes', icone: 'ecart' },
  non_comparable: { libelle: 'Pas comparable', icone: 'tiret' },
};

const nomCourt = (c) => c.nom_court || deduireNomCourt(c.nom);
const axeDe = (q) => (AXES.some((a) => a.id === q.axe) ? q.axe : 'autres');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Questions valides du fichier (au moins deux options). */
function questionsValides(comp) {
  return liste(comp && comp.questions).filter((q) => q && q.id && q.question && liste(q.options).filter((o) => o && o.id).length >= 2);
}

async function charger() {
  const [comp, index] = await Promise.all([D.siPossible(D.comparateur()), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const questions = questionsValides(comp);
  const candidats = liste(index.candidats).filter((c) => c && c.id);
  const parId = new Map(candidats.map((c) => [c.id, c]));
  etat.choix = etat.choix.filter((id) => parId.has(id));
  return { comp, questions, candidats, parId };
}

/** Bascule « Par thème » / « Duel » (deux liens : chaque vue a son adresse). */
function choixVue(actif) {
  return h('nav', { class: 'choix-vue', 'aria-label': 'Façon de comparer' },
    [['theme', 'Par thème', '#/comparateur'], ['duel', 'Duel à deux', '#/comparateur/duel']].map(([id, l, href]) => h('a', {
      class: 'choix-vue-bouton', href, 'aria-current': id === actif ? 'page' : null,
    }, l)));
}

function pasEncore(titre) {
  return h('div', { class: 'page' }, barreRetour('Comparer', 'candidats'),
    h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, titre), vide('Le comparateur n’est pas encore disponible.')));
}

// ---------- Entrée : les 6 grands thèmes ----------

export async function vueComparateur({ slug } = {}) {
  const d = await charger();
  if (!d.questions.length) return pasEncore('Comparer les candidats');
  if (slug) return vueTheme(d, slug);

  const tuiles = AXES.map((a) => {
    const n = d.questions.filter((q) => axeDe(q) === a.id).length;
    const contenu = [
      h('span', { class: 'tuile-icone', 'aria-hidden': 'true' }, icone(a.icone, 26)),
      h('span', { class: 'tuile-nom' }, a.libelle),
      h('span', { class: 'tuile-nb' }, n ? pluriel(n, 'question') : 'Bientôt'),
    ];
    return n ? h('a', { class: `tuile axe-${a.id}`, href: `#/comparateur/${a.slug}` }, contenu)
      : h('div', { class: `tuile axe-${a.id} tuile-vide` }, contenu);
  });
  return h('div', { class: 'page comparateur' },
    barreRetour('Comparer', 'candidats'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Comparer les candidats'),
      choixVue('theme'),
      h('p', { class: 'aide comp-aide' }, 'Choisissez un grand thème : pour chaque question, qui propose quoi, avec la source.'),
      h('div', { class: 'tuiles' }, tuiles),
      h('a', { class: 'lien-suite', href: '#/comparateur/tout' }, `Toutes les questions d’un coup (${d.questions.length})`, icone('suite', 18)),
      carteBoussole('carte-boussole comp-boussole'),
      majLe(d.comp.mis_a_jour)));
}

// ---------- Un thème (ou toutes les questions) ----------

function vueTheme(d, slug) {
  const tout = slug === 'tout';
  const axe = AXES.find((a) => a.slug === slug);
  if (!tout && !axe) throw new Error('absent');
  const qs = d.questions.filter((q) => tout || axeDe(q) === axe.id);
  const zone = h('div', { class: 'comp-theme-questions' });
  const dessiner = () => {
    const montres = etat.choix.length >= 2 ? etat.choix.map((id) => d.parId.get(id)) : d.candidats;
    const tous = montres === d.candidats;
    const blocs = tout
      ? AXES.map((a) => {
        const qa = qs.filter((q) => axeDe(q) === a.id);
        return qa.length ? h('section', { class: `comp-axe axe-${a.id}` },
          h('h2', { class: 'comp-axe-titre' }, h('span', { class: 'axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)), a.libelle),
          qa.map((q) => carteQuestion(q, montres, tous, d.candidats))) : null;
      })
      : qs.map((q) => carteQuestion(q, montres, tous, d.candidats));
    zone.replaceChildren(...blocs.filter(Boolean));
    if (!qs.length) zone.appendChild(vide('Pas encore de question sur ce thème.'));
  };
  const presents = AXES.filter((a) => d.questions.some((q) => axeDe(q) === a.id));
  const pucesThemes = h('nav', { class: 'filtres comp-themes', 'aria-label': 'Autres thèmes' },
    [...presents.map((a) => h('a', { class: `puce filtre puce-axe axe-${a.id}`, href: `#/comparateur/${a.slug}`, 'aria-current': a === axe ? 'page' : null },
      h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)), a.court || a.libelle)),
    h('a', { class: 'puce filtre', href: '#/comparateur/tout', 'aria-current': tout ? 'page' : null }, 'Tout')]);
  dessiner();
  // Les puces de thème : la puce active ramenée en vue.
  requestAnimationFrame(() => {
    const a = pucesThemes.querySelector('[aria-current]');
    if (a && pucesThemes.scrollWidth > pucesThemes.clientWidth) pucesThemes.scrollLeft = a.offsetLeft - 16;
  });

  return h('div', { class: 'page page-large comparateur comp-theme' + (tout ? '' : ` axe-${axe.id}`) },
    barreRetour(tout ? 'Toutes les questions' : axe.libelle, 'candidats'),
    barreCandidats(d.candidats, d.parId, dessiner),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page comp-theme-titre' },
        tout ? null : h('span', { class: 'axe-icone', 'aria-hidden': 'true' }, icone(axe.icone, 22)),
        tout ? 'Toutes les questions' : axe.libelle),
      pucesThemes,
      h('p', { class: 'aide comp-aide' }, `${pluriel(qs.length, 'question')}. Touchez une bulle pour lire la proposition du candidat et sa source.`),
      zone,
      h('a', { class: 'lien-suite', href: '#/comparateur' }, 'Les autres thèmes', icone('suite', 18)),
      majLe(d.comp.mis_a_jour)));
}

/**
 * Barre de bulles collante : « Tous », une loupe, puis une bulle par candidat (ordre de l'index).
 * Toucher une bulle la choisit (2 à 4). Les bulles ne bougent pas : seules leurs marques changent.
 */
function barreCandidats(candidats, parId, surChangement) {
  const etatTexte = h('p', { class: 'comp-barre-etat', 'aria-live': 'polite' });
  const tous = h('button', { class: 'comp-barre-tous', type: 'button' }, 'Tous');
  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Nom ou parti', 'aria-label': 'Chercher un candidat',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  champ.value = etat.texte;
  const recherche = h('label', { class: 'recherche comp-barre-recherche', hidden: !etat.texte }, icone('loupe', 18), champ);
  const loupe = h('button', { class: 'comp-barre-loupe', type: 'button', 'aria-label': 'Chercher un candidat', 'aria-expanded': String(!!etat.texte) }, icone('loupe', 20));
  const boutons = candidats.map((c) => h('button', {
    class: 'comp-barre-bulle', type: 'button', 'data-id': c.id, 'aria-label': c.nom || nomCourt(c),
    onclick: () => {
      if (etat.choix.includes(c.id)) etat.choix = etat.choix.filter((id) => id !== c.id);
      else if (etat.choix.length < MAX_CHOIX) etat.choix = [...etat.choix, c.id];
      else { etatTexte.textContent = `${MAX_CHOIX} candidats au plus : retirez-en un d’abord.`; return; }
      maj(true);
    },
  }, bulle(c, { taille: 'mini', lien: false }), h('span', { class: 'comp-barre-coche', 'aria-hidden': 'true' }, icone('coche', 12))));
  const rail = h('div', { class: 'comp-barre-rail' }, tous, loupe, boutons);

  function filtrer() {
    const q = sansAccents(etat.texte.trim());
    boutons.forEach((b, i) => {
      const c = candidats[i];
      b.hidden = !!q && !etat.choix.includes(c.id) && !sansAccents(`${c.nom} ${c.nom_court || ''} ${c.parti || ''}`).includes(q);
    });
  }
  function maj(redessiner) {
    boutons.forEach((b) => b.setAttribute('aria-pressed', String(etat.choix.includes(b.dataset.id))));
    tous.setAttribute('aria-pressed', String(etat.choix.length < 2));
    const noms = etat.choix.map((id) => nomCourt(parId.get(id)));
    if (!etat.choix.length) etatTexte.textContent = 'Tous les candidats. Touchez 2 à 4 bulles pour choisir.';
    else if (etat.choix.length === 1) etatTexte.textContent = `${noms[0]} : touchez au moins un autre candidat.`;
    else etatTexte.textContent = `Comparés : ${noms.join(', ')}`;
    filtrer();
    if (redessiner) surChangement();
  }
  tous.addEventListener('click', () => { etat.choix = []; maj(true); });
  loupe.addEventListener('click', () => {
    recherche.hidden = !recherche.hidden;
    loupe.setAttribute('aria-expanded', String(!recherche.hidden));
    if (!recherche.hidden) champ.focus();
    else { etat.texte = ''; champ.value = ''; filtrer(); }
  });
  champ.addEventListener('input', () => { etat.texte = champ.value; filtrer(); rail.scrollLeft = 0; });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });
  maj(false);
  return h('div', { class: 'comp-barre', role: 'group', 'aria-label': 'Candidats comparés' }, rail, recherche, etatTexte);
}

/** Une question en carte : intitulé, échelle des options avec les bulles, panneau de la bulle touchée, détail dépliable. */
function carteQuestion(q, montres, tous, candidats) {
  const options = liste(q.options).filter((o) => o && o.id);
  const optionsParId = new Map(options.map((o) => [o.id, o]));
  const lignes = montres.flatMap((c) => {
    const r = reponseDe(q, c.id);
    const statut = statutDe(r, optionsParId);
    // Un candidat qui défend deux réponses est rangé sous les deux, chacune avec sa phrase et sa source.
    return statut === 'position' ? positionsDe(q, c.id).map((o) => ({ c, r: reponsePour(r, o), statut })) : [{ c, r, statut }];
  });
  const parOption = new Map(options.map((o) => [o.id, lignes.filter((l) => l.statut === 'position' && l.r.option === o.id)]));
  const autres = ['sans_position', 'ambigu', 'non_verifie'].map((s) => [s, lignes.filter((l) => l.statut === s && !(tous && l.c.statut === 'retire'))])
    .filter(([, l]) => l.length);
  const taille = tous ? 'mini' : 'petite';
  const panneau = h('div', { class: 'comp-panneau', hidden: true, 'aria-live': 'polite' });
  const pions = [];
  const pion = (l) => {
    const dit = typeof l.r.formulation === 'string' && l.r.formulation.trim() ? l.r.formulation : optionsParId.get(l.r.option).libelle;
    const b = h('button', { class: 'comp-pion', type: 'button', 'aria-pressed': 'false', 'aria-label': `${l.c.nom || nomCourt(l.c)} : ${dit}`,
      onclick: () => {
        const ouvert = b.getAttribute('aria-pressed') === 'true';
        pions.forEach((x) => x.setAttribute('aria-pressed', 'false'));
        if (ouvert) { panneau.hidden = true; return; }
        b.setAttribute('aria-pressed', 'true');
        panneau.replaceChildren(...detailPion(l, optionsParId));
        panneau.hidden = false;
      } }, bulle(l.c, { taille, lien: false }));
    pions.push(b);
    return b;
  };

  const visuel = q.ordonnee === true
    ? h('div', { class: 'comp-echelle', style: { '--n': String(options.length) } },
      options.map((o) => h('div', { class: 'comp-cran' },
        h('div', { class: 'comp-bulles' }, parOption.get(o.id).map(pion)),
        h('span', { class: 'comp-rail', 'aria-hidden': 'true' }, h('span', { class: 'comp-point' })),
        h('span', { class: 'comp-option' }, o.libelle || o.id))))
    : h('ul', { class: 'comp-liste-options' }, options.map((o) => h('li', null,
      h('span', { class: 'comp-option' }, o.libelle || o.id),
      parOption.get(o.id).length ? h('span', { class: 'comp-bulles' }, parOption.get(o.id).map(pion))
        : h('span', { class: 'gris petit-texte' }, 'Aucun candidat'))));

  // « Toutes les réponses » : la vue « Par sujet », construite à la première ouverture.
  const detail = h('details', { class: 'comp-detail' },
    h('summary', null, tous ? 'Toutes les réponses, candidat par candidat' : 'Leurs réponses en détail', icone('suite', 18)));
  detail.addEventListener('toggle', () => {
    if (detail.open && detail.children.length === 1) detail.appendChild(blocSujet(q, tous ? candidats : montres, tous));
  });

  return h('article', { class: `carte comp-question axe-${axeDe(q)}` },
    q.sujet ? h('p', { class: 'etiquette comp-sujet' }, q.sujet) : null,
    h('h3', { class: 'comp-intitule' }, q.question),
    q.contexte ? h('p', { class: 'comp-contexte' }, q.contexte) : null,
    q.contexte ? sourceMini(q.source_contexte) : null,
    visuel,
    panneau,
    autres.length ? h('ul', { class: 'comp-sans-reponse' }, autres.map(([s, l]) => h('li', null,
      h('strong', null, LIBELLE_STATUT[s], ' : '),
      tous && l.length > 6 ? pluriel(l.length, 'candidat') : l.map((x, i) => [i ? ', ' : '', nomCourt(x.c)])))) : null,
    detail);
}

/** Ce qu'on lit après avoir touché une bulle : qui, sa proposition, la précision, la source, le vote, la fiche. */
function detailPion({ c, r }, optionsParId) {
  const formulation = typeof r.formulation === 'string' && r.formulation.trim() ? r.formulation : null;
  const v = r.vote && typeof r.vote === 'object' ? r.vote : null;
  return [
    h('p', { class: 'comp-panneau-qui' }, bulle(c, { taille: 'tete', lien: false }), h('strong', null, c.nom || nomCourt(c)),
      h('span', { class: 'comp-panneau-option' }, optionsParId.get(r.option).libelle || r.option)),
    h('p', { class: 'comp-panneau-formulation' }, formulation || optionsParId.get(r.option).libelle || r.option),
    typeof r.precision === 'string' && r.precision.trim() ? h('p', { class: 'sujet-precision' }, r.precision) : null,
    sourceMini(r.source),
    v ? blocVoteSujet(v) : null,
    h('a', { class: 'lien-suite comp-panneau-fiche', href: `#/candidat/${c.id}` }, 'Voir sa fiche', icone('suite', 16)),
  ];
}

// ---------- Vue « Par sujet » (dans le détail d'une question) ----------

/** Les cartes des candidats rangées par option ; en bas, ceux sans proposition connue. */
function blocSujet(q, candidats, tous) {
  const options = liste(q.options).filter((o) => o && o.id);
  const optionsParId = new Map(options.map((o) => [o.id, o]));
  const lignes = candidats.flatMap((c) => {
    const r = reponseDe(q, c.id);
    const statut = statutDe(r, optionsParId);
    // Un candidat qui défend deux réponses est rangé sous les deux, chacune avec sa phrase et sa source.
    return statut === 'position' ? positionsDe(q, c.id).map((o) => ({ c, r: reponsePour(r, o), statut })) : [{ c, r, statut }];
  });
  const groupe = (titre, l, option, classe = '') => h('section', { class: `sujet-groupe ${classe}` },
    h('h4', { class: 'sujet-option' }, h('span', null, titre),
      h('span', { class: 'sujet-option-nb' }, l.length ? pluriel(l.length, 'candidat') : 'Aucun candidat')),
    l.length ? h('div', { class: 'sujet-cartes' }, l.map((x) => carteSujet(x, option))) : null);
  const ambigus = lignes.filter((l) => l.statut === 'ambigu');
  // Candidats retirés : montrés s'ils ont une réponse, mais pas dans la liste « sans proposition ».
  const sans = lignes.filter((l) => (l.statut === 'sans_position' || l.statut === 'non_verifie') && !(tous && l.c.statut === 'retire'));
  return h('div', { class: 'sujet comp-detail-corps' },
    options.map((o) => groupe(o.libelle || o.id, lignes.filter((l) => l.statut === 'position' && l.r.option === o.id), o)),
    ambigus.length ? groupe('Position pas tranchée', ambigus, null, 'sujet-ambigu') : null,
    sans.length ? h('section', { class: 'sujet-sans' },
      h('h4', { class: 'sujet-option' }, h('span', null, 'Pas de proposition connue à ce jour'),
        h('span', { class: 'sujet-option-nb' }, pluriel(sans.length, 'candidat'))),
      h('p', { class: 'aide' }, 'Ne se sont pas prononcés, ou leur position n’a pas encore été cherchée.'),
      h('div', { class: 'sujet-sans-bulles' }, sans.map((l) => bulle(l.c, { taille: 'mini' })))) : null);
}

/** Carte d'un candidat : bandeau de la couleur du parti, photo, nom, sa proposition en une phrase, « Lire la suite ». */
function carteSujet({ c, r }, option) {
  const formulation = typeof r.formulation === 'string' && r.formulation.trim() ? r.formulation : null;
  const precision = typeof r.precision === 'string' && r.precision.trim() ? r.precision : null;
  const v = r.vote && typeof r.vote === 'object' ? r.vote : null;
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

/** Réponse retenue d'un candidat à une question (la plus récente s'il y en a plusieurs) : même règle que la boussole. */
const reponseDe = reponseCalcul;

/** Statut d'affichage : `position` (avec une option connue), `sans_position`, `ambigu` ou `non_verifie`. */
function statutDe(r, optionsParId) {
  if (!r) return 'non_verifie';
  if (r.statut === 'sans_position') return 'sans_position';
  if (r.statut === 'ambigu') return 'ambigu';
  return optionsParId.has(r.option) ? 'position' : 'ambigu';
}

// ---------- Duel ----------

export async function vueDuel(a, b) {
  const d = await charger();
  if (!d.questions.length) return pasEncore('Duel');
  // L'adresse choisit les candidats (lien « Comparer avec un autre candidat » de la fiche) ; sinon, le dernier duel.
  if (a !== undefined) etat.duel = [d.parId.has(a) ? a : null, d.parId.has(b) && b !== a ? b : null];
  etat.duel = etat.duel.map((id) => (d.parId.has(id) ? id : null));

  const zone = h('div', { class: 'duel-zone' });
  const slots = h('div', { class: 'duel-slots' });
  const choix = h('div', { class: 'duel-choix', hidden: true });
  let ouvert = -1;

  const adresse = () => {
    const ids = etat.duel.filter(Boolean);
    const cible = `#/comparateur/duel${ids.length ? '/' + ids.join('/') : ''}`;
    // Sans recharger l'écran (pas d'événement hashchange) : le bouton retour revient d'où l'on venait.
    if (location.hash !== cible) history.replaceState(history.state, '', cible);
  };
  const dessinerSlots = () => {
    slots.replaceChildren(...[0, 1].map((i) => {
      const c = d.parId.get(etat.duel[i]);
      return h('button', { class: 'duel-slot' + (c ? '' : ' vide') + (ouvert === i ? ' actif' : ''), type: 'button', 'aria-expanded': String(ouvert === i),
        style: c ? { '--c': couleurSure(c.couleur) } : null,
        onclick: () => { ouvert = ouvert === i ? -1 : i; dessinerSlots(); dessinerChoix(); } },
      c ? bulle(c, { taille: 'petite', lien: false }) : h('span', { class: 'duel-slot-plus', 'aria-hidden': 'true' }, '+'),
      h('span', { class: 'duel-slot-nom' }, c ? c.nom || nomCourt(c) : `Choisir le ${i ? '2e' : '1er'} candidat`),
      h('span', { class: 'duel-slot-changer' }, c ? 'Changer' : ''));
    }), h('span', { class: 'duel-contre', 'aria-hidden': 'true' }, 'et'));
  };
  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Nom ou parti', 'aria-label': 'Chercher un candidat',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  const grille = h('div', { class: 'grille-bulles duel-grille' });
  champ.addEventListener('input', () => dessinerGrille());
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });
  choix.append(h('label', { class: 'recherche' }, icone('loupe', 20), champ), grille);
  function dessinerGrille() {
    const q = sansAccents(champ.value.trim());
    const autre = etat.duel[1 - ouvert];
    const l = d.candidats.filter((c) => c.id !== autre && (!q || sansAccents(`${c.nom} ${c.nom_court || ''} ${c.parti || ''}`).includes(q)));
    grille.replaceChildren(...l.map((c) => h('button', { class: 'duel-candidat', type: 'button', 'aria-label': c.nom || nomCourt(c), 'aria-pressed': String(etat.duel[ouvert] === c.id),
      onclick: () => {
        etat.duel[ouvert] = c.id;
        ouvert = etat.duel[0] && !etat.duel[1] ? 1 : !etat.duel[0] ? 0 : -1;
        adresse(); dessinerSlots(); dessinerChoix(); dessinerDuel();
        if (ouvert < 0) slots.scrollIntoView({ block: 'start', behavior: 'auto' });
      } }, bulle(c, { lien: false }))));
    if (!l.length) grille.appendChild(vide('Aucun candidat ne correspond.'));
  }
  function dessinerChoix() {
    choix.hidden = ouvert < 0;
    if (ouvert >= 0) { champ.value = ''; dessinerGrille(); }
  }
  function dessinerDuel() {
    const [A, B] = etat.duel.map((id) => d.parId.get(id));
    if (!A || !B) {
      zone.replaceChildren(h('p', { class: 'vide' }, 'Choisissez deux candidats : leurs positions, question par question, côte à côte.'));
      return;
    }
    zone.replaceChildren(...blocDuel(d, A, B));
  }

  ouvert = !etat.duel[0] ? 0 : !etat.duel[1] ? 1 : -1;
  dessinerSlots(); dessinerChoix(); dessinerDuel();
  return h('div', { class: 'page page-large comparateur page-duel' },
    barreRetour('Duel', 'candidats'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Comparer deux candidats'),
      choixVue('duel'),
      slots, choix, zone,
      majLe(d.comp.mis_a_jour)));
}

/** Bilan, filtres et questions d'un duel. */
function blocDuel(d, A, B) {
  const lignes = d.questions.map((q) => ({ q, cat: comparerDuel(q, A.id, B.id) }));
  const nb = (cat) => lignes.filter((l) => l.cat === cat).length;
  const zoneQ = h('div', { class: 'duel-questions' });
  const pucesAxe = {};
  const presents = AXES.filter((a) => d.questions.some((q) => axeDe(q) === a.id));
  if (etat.duelAxe !== 'tous' && !presents.some((a) => a.id === etat.duelAxe)) etat.duelAxe = 'tous';
  const comparables = h('button', { class: 'puce filtre', type: 'button', onclick: () => { etat.duelComparables = !etat.duelComparables; maj(); } },
    'Seulement les sujets comparables');

  function maj() {
    for (const [id, b] of Object.entries(pucesAxe)) b.setAttribute('aria-pressed', String(etat.duelAxe === id));
    comparables.setAttribute('aria-pressed', String(etat.duelComparables));
    const blocs = AXES.map((a) => {
      if (etat.duelAxe !== 'tous' && etat.duelAxe !== a.id) return null;
      const l = lignes.filter((x) => axeDe(x.q) === a.id && !(etat.duelComparables && x.cat === 'non_comparable'));
      if (!l.length) return null;
      return h('section', { class: `duel-axe axe-${a.id}` },
        h('h2', { class: 'comp-axe-titre' }, h('span', { class: 'axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 20)), a.libelle),
        l.map((x) => carteDuel(x, A, B)));
    }).filter(Boolean);
    zoneQ.replaceChildren(...(blocs.length ? blocs : [vide('Aucun sujet comparable sur ce thème.')]));
  }
  const barreAxes = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Grand thème' },
    [{ id: 'tous', court: 'Tous les thèmes' }, ...presents].map((a) => {
      pucesAxe[a.id] = h('button', { class: `puce filtre${a.id === 'tous' ? '' : ` puce-axe axe-${a.id}`}`, type: 'button', onclick: () => { etat.duelAxe = a.id; maj(); } },
        a.icone ? h('span', { class: 'puce-axe-icone', 'aria-hidden': 'true' }, icone(a.icone, 16)) : null, a.court || a.libelle);
      return pucesAxe[a.id];
    }));
  maj();

  const accord = nb('meme');
  const oppose = nb('opposes');
  const phrase = `D’accord sur ${accord ? pluriel(accord, 'sujet') : 'aucun sujet'}, pas d’accord sur ${oppose || 'aucun'}`;
  return [
    h('section', { class: 'duel-bilan', 'aria-label': 'Bilan du duel' },
      h('p', { class: 'duel-bilan-qui' }, nomCourt(A), ' et ', nomCourt(B)),
      h('p', { class: 'duel-bilan-phrase' }, phrase),
      h('ul', { class: 'duel-bilan-pastilles' }, ['meme', 'proches', 'opposes', 'differents', 'non_comparable'].map((cat) => h('li', { class: `duel-pastille duel-${cat}` },
        icone(DUEL[cat].icone, 14), h('span', null, DUEL[cat].libelle), h('strong', null, String(nb(cat)))))),
      h('p', { class: 'duel-bilan-note' }, `Sur ${pluriel(lignes.length, 'question')}. « Positions différentes » : question sans échelle, on ne peut pas mesurer l’écart. « Pas comparable » : l’un des deux ne s’est pas prononcé, sa position n’est pas encore relevée, ou elle sort de l’échelle (« autre »).`)),
    barreAxes,
    h('div', { class: 'filtres' }, comparables),
    zoneQ,
  ];
}

/** Une question du duel : la pastille, puis deux colonnes (la proposition de chacun). */
function carteDuel({ q, cat }, A, B) {
  const options = liste(q.options).filter((o) => o && o.id);
  const optionsParId = new Map(options.map((o) => [o.id, o]));
  const colonne = (c) => {
    const r = reponseDe(q, c.id);
    const statut = statutDe(r, optionsParId);
    return h('div', { class: 'duel-colonne' + (statut === 'position' ? '' : ' sans'), style: { '--c': couleurSure(c.couleur) } },
      h('p', { class: 'duel-colonne-qui' }, bulle(c, { taille: 'tete', lien: false }), h('span', null, nomCourt(c))),
      statut === 'position'
        ? positionsDe(q, c.id).map((o) => {
          const x = reponsePour(r, o);
          const formulation = typeof x.formulation === 'string' && x.formulation.trim() ? x.formulation : null;
          return [h('p', { class: 'duel-colonne-dit' }, formulation || optionsParId.get(o).libelle),
            formulation ? h('p', { class: 'duel-colonne-option' }, optionsParId.get(o).libelle) : null,
            sourceMini(x.source)];
        })
        : h('p', { class: 'duel-colonne-sans' }, LIBELLE_STATUT[statut]));
  };
  return h('article', { class: `duel-question duel-${cat}` },
    h('div', { class: 'duel-question-tete' },
      q.sujet ? h('p', { class: 'etiquette comp-sujet' }, q.sujet) : null,
      h('span', { class: `duel-pastille duel-${cat}` }, icone(DUEL[cat].icone, 14), DUEL[cat].libelle)),
    h('h3', { class: 'duel-intitule' }, q.question),
    h('div', { class: 'duel-colonnes' }, colonne(A), colonne(B)));
}

