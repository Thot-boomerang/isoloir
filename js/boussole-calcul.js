// Calcul du test « Quel candidat est le plus proche de vous ? » (contrat, « Boussole des programmes », règles du 16/12/2026,
// refaites le 19/12/2026 et le 21/12/2026 : test rapide et test approfondi, les 4 plus proches, importance en 3 niveaux,
// résultat serré, candidats retirés du top par le lecteur).
// Module pur : aucune dépendance, aucun accès au DOM ni au réseau, pour être testé seul (web/tests/boussole.html).
// Le même calcul est fait dans l'app Android : toute modification doit y être reportée.
//
// Points que le contrat laisse ouverts, tranchés ici (et signalés au lot de l'app) :
// - question ordonnée avec une option `autre` : `autre` est hors de l'échelle ; n = nombre d'options sans `autre`,
//   le rang se compte parmi elles ;
// - une réponse de candidat compte si `statut` = `position` et `option` est une option de la question
//   (la plus récente par `source.date` si le candidat en a plusieurs) ;
// - égalité avec le 4e : même proximité (écart de moins de 1e-9, contre le bruit des flottants) ET même nombre de
//   questions communes ; tous ces ex æquo sont montrés ;
// - ordre alphabétique : `nom` sans accents, en minuscules, comparé caractère par caractère (comme l'app) ;
// - moins de 4 candidats comparables : pas de classement du tout (jamais un seul candidat mis en avant) ;
// - accord fort : accord ≥ 0,75 ; désaccord fort : accord ≤ 0,25 ; 2 de chaque au plus ;
// - « d'accord sur N questions » (classement complet) : N = questions communes où l'accord est ≥ 0,5
//   (les « Points de convergence » du détail : « D'accord » et « Proche ») ;
// - test approfondi : questions `boussole_approfondi: true` sans `boussole: true` ; aucune question de repli ;
//   le résultat porte sur les réponses aux questions des deux niveaux ; il faut aussi 20 réponses au moins ;
// - importance (21/12/2026) : `importance` = `peu` (0,5), `normal` (1) ou `tres` (2) ; sans `importance`, une ancienne
//   réponse `important: true` vaut 2 ;
// - résultat serré : sur les pourcentages affichés (arrondis) et sur tous les comparés (les retirés par le lecteur
//   comptent : « le calcul ne change pas ») ;
// - retirés du top : une ligne de candidatures liées est retirée si un de ses membres l'est ; s'il reste moins de 4
//   comparés non retirés, pas de top (jamais un seul candidat mis en avant).

export const MIN_REPONSES = 20; // réponses du lecteur (hors « Sans avis ») avant tout résultat (15 avant le 21/12/2026)
export const MIN_COMMUNES = 10; // test rapide : questions communes au minimum pour comparer un candidat (et la moitié des réponses)
export const MIN_COMMUNES_APPROFONDI = 12; // test approfondi : 12 questions communes au minimum (et le tiers des réponses)
export const PEU_COMMUNES = 12; // moins de 12 questions communes : « Comparé sur peu de questions »
// Importance d'une réponse (contrat, 21/12/2026) : « Compte peu pour moi », « Normal » (d'office), « Très important ».
export const IMPORTANCES = [
  { id: 'peu', poids: 0.5, libelle: 'Compte peu pour moi' },
  { id: 'normal', poids: 1, libelle: 'Normal' },
  { id: 'tres', poids: 2, libelle: 'Très important' },
];
// Résultat serré : le 1er sous 60 % et au plus 10 points d'écart avec le 8e comparé (ou le dernier).
export const SERRE_MAX = 60;
export const SERRE_ECART = 10;
export const SERRE_RANG = 8;
export const MIN_CANDIDATS_REPLI = 10; // questions de repli : candidats non retirés qui ont une position
// Familles par bord (questions de repli : au moins un candidat de gauche, un du centre, un de droite).
export const BORDS = {
  gauche: ['extreme_gauche', 'gauche_radicale', 'gauche', 'centre_gauche'],
  centre: ['centre', 'centre_droit'],
  droite: ['droite', 'droite_radicale', 'extreme_droite'],
};
export const NB_RESULTATS = 4;
export const SEUIL_FORT = 0.75;
export const SEUIL_DESACCORD = 0.25;
const EPS = 1e-9;

const liste = (x) => (Array.isArray(x) ? x.filter((e) => e != null) : []);
export const optionsDe = (q) => liste(q && q.options).filter((o) => o && typeof o.id === 'string' && o.id);

/** Réponse retenue d'un candidat : la plus récente par `source.date` ; à date égale ou sans date, la dernière du fichier. */
export function reponseDe(q, id) {
  const l = liste(q && q.reponses).filter((r) => r && r.candidat === id);
  if (!l.length) return null;
  const date = (r) => String((r.source && r.source.date) || '');
  return l.reduce((a, b) => (date(b) >= date(a) ? b : a));
}

/** Option défendue par le candidat (`statut` = `position`, option connue), sinon null. */
export function positionDe(q, id) {
  const r = reponseDe(q, id);
  if (!r || r.statut !== 'position') return null;
  return optionsDe(q).some((o) => o.id === r.option) ? r.option : null;
}

/** Accord entre deux options d'une même question, de 0 à 1. */
export function accord(q, a, b) {
  if (q && q.ordonnee === true) {
    if (a === 'autre' || b === 'autre') return a === b ? 1 : 0;
    const echelle = optionsDe(q).map((o) => o.id).filter((id) => id !== 'autre');
    const n = echelle.length;
    const ra = echelle.indexOf(a);
    const rb = echelle.indexOf(b);
    if (ra < 0 || rb < 0) return a === b ? 1 : 0;
    if (n < 2) return ra === rb ? 1 : 0;
    return 1 - Math.abs(ra - rb) / (n - 1);
  }
  return a === b ? 1 : 0;
}

const actif = (c) => c && c.statut !== 'retire';

/**
 * Questions de la boussole : celles marquées `boussole: true` ; sans aucune, les questions `ordonnee`
 * où au moins 10 candidats non retirés ont une position, dont au moins un de gauche, un du centre et un de droite
 * (familles de `BORDS`). Questions d'au moins 2 options seulement.
 */
const questionsValides = (comparateur) => liste(comparateur && comparateur.questions)
  .filter((q) => q && typeof q.id === 'string' && q.id && typeof q.question === 'string' && optionsDe(q).length >= 2);

export function questionsBoussole(comparateur, candidats) {
  const qs = questionsValides(comparateur);
  const marquees = qs.filter((q) => q.boussole === true);
  if (marquees.length) return marquees;
  const actifs = liste(candidats).filter(actif);
  if (!actifs.length) return [];
  return qs.filter((q) => {
    if (q.ordonnee !== true) return false;
    const avec = actifs.filter((c) => positionDe(q, c.id));
    return avec.length >= MIN_CANDIDATS_REPLI
      && Object.values(BORDS).every((familles) => avec.some((c) => familles.includes(c.famille)));
  });
}

/**
 * Questions du test approfondi (contrat, 19/12/2026) : celles marquées `boussole_approfondi: true` (jamais une question
 * du test rapide, ni une question en double). Liste vide tant que la rédaction n'en a pas marqué : le test rapide marche seul.
 */
export function questionsApprofondi(comparateur, rapides = []) {
  const deja = new Set(liste(rapides).map((q) => q.id));
  const vues = new Set();
  return questionsValides(comparateur).filter((q) => {
    if (q.boussole_approfondi !== true || q.boussole === true || deja.has(q.id) || vues.has(q.id)) return false;
    vues.add(q.id);
    return true;
  });
}

/**
 * Poids d'une réponse du lecteur : `importance` (`peu` 0,5, `normal` 1, `tres` 2) ; sans `importance` (réponse gardée
 * d'avant le 21/12/2026), `important: true` vaut « Très important » (2), sinon 1.
 */
export function poidsDe(x) {
  if (!x) return 1;
  const i = IMPORTANCES.find((y) => y.id === x.importance);
  if (i) return i.poids;
  return x.important === true ? 2 : 1;
}

/** Niveau d'importance d'une réponse (`peu`, `normal`, `tres`), anciennes réponses comprises. */
export function importanceDe(x) {
  const w = poidsDe(x);
  return w > 1 ? 'tres' : w < 1 ? 'peu' : 'normal';
}

/** Réponses utiles du lecteur : { qid: { option, importance } } → [{ q, option, poids }] (sans « Sans avis »). */
function reponsesUtiles(questions, reponses) {
  const r = reponses || {};
  return questions.map((q) => {
    const x = r[q.id];
    if (!x || typeof x.option !== 'string' || !optionsDe(q).some((o) => o.id === x.option)) return null;
    return { q, option: x.option, poids: poidsDe(x) };
  }).filter(Boolean);
}

export function nbReponses(questions, reponses) {
  return reponsesUtiles(questions, reponses).length;
}

/** Nom de tri d'une ligne : celui qui s'affiche (`libelle` pour des candidatures liées). */
const nomLigne = (x) => (x.groupe ? { nom: x.groupe.libelle } : x.candidat);
const nomTri = (c) => String((c && (c.nom || c.nom_court || c.id)) || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Résultat complet.
 * - `nbReponses` : réponses hors « Sans avis » ; `pret` : au moins 20 ;
 * - `compares` : candidats comparés, du plus proche au moins proche
 *   ({ candidat, proximite, pourcent, communes, peu (moins de 12 questions communes), details }) ;
 * - `resultats` : les 4 premiers (plus en cas d'égalité avec le 4e), vide s'il y a moins de 4 comparés ou si pas `pret` ;
 * - `exclus` : candidats non retirés qui n'ont pas assez de positions connues ({ candidat, communes, raison }),
 *   raison : `aucune` (aucune question commune), `peu` (moins de 10, ou de 12 au test approfondi), `moitie` (moins de la
 *   moitié des réponses, test rapide), `tiers` (moins du tiers, test approfondi) ;
 * - `nbSuivis` : candidats non retirés (« N candidats comparés sur M »), un groupe de candidatures liées compté une fois ;
 * - `groupes` (option) : candidatures liées (liees.js) ; chacune compte pour un seul candidat (voir `regrouper`).
 * `details` : [{ q, optionLecteur, optionCandidat, accord, poids }] dans l'ordre des questions ;
 * `nbAccords` : questions communes où l'accord est ≥ 0,5 (« d'accord sur N questions »).
 * `niveau` : `rapide` (au moins 10 questions communes et la moitié des réponses) ou `approfondi` (au moins 12 et le tiers ;
 * `questions` = celles des deux niveaux).
 */
export function calculer(questions, reponses, candidats, { niveau = 'rapide', groupes = [] } = {}) {
  const approfondi = niveau === 'approfondi';
  const minimum = approfondi ? MIN_COMMUNES_APPROFONDI : MIN_COMMUNES;
  const part = approfondi ? 3 : 2; // le tiers ou la moitié des réponses
  const utiles = reponsesUtiles(questions, reponses);
  const n = utiles.length;
  const compares = [];
  const exclus = [];
  const actifs = liste(candidats).filter(actif);
  for (const c of actifs) {
    const details = [];
    for (const u of utiles) {
      const o = positionDe(u.q, c.id);
      if (o == null) continue; // `sans_position`, `ambigu` ou pas de réponse : ni pour ni contre
      details.push({ q: u.q, optionLecteur: u.option, optionCandidat: o, accord: accord(u.q, u.option, o), poids: u.poids });
    }
    const communes = details.length;
    if (!n || communes < minimum || communes * part < n) {
      exclus.push({ candidat: c, communes, raison: !communes ? 'aucune' : communes < minimum ? 'peu' : approfondi ? 'tiers' : 'moitie' });
      continue;
    }
    const somme = details.reduce((s, d) => s + d.poids, 0);
    const proximite = details.reduce((s, d) => s + d.accord * d.poids, 0) / somme;
    const nbAccords = details.filter((d) => d.accord >= 0.5 - EPS).length;
    compares.push({ candidat: c, proximite, pourcent: Math.round(proximite * 100), communes, peu: communes < PEU_COMMUNES, nbAccords, details });
  }
  const g = regrouper(compares, exclus, actifs, groupes);
  g.compares.sort(comparer); // après le regroupement : un groupe se range par son `libelle`, comme dans l'app
  return { nbReponses: n, pret: n >= MIN_REPONSES, compares: g.compares, resultats: premiers(g.compares, n), exclus: g.exclus, nbSuivis: g.nbSuivis, niveau: approfondi ? 'approfondi' : 'rapide' };
}

/** Les 4 premiers (plus en cas d'égalité avec le 4e), rien s'il y a moins de 4 comparés ou moins de 20 réponses. */
export function premiers(compares, n) {
  if (n < MIN_REPONSES || compares.length < NB_RESULTATS) return [];
  const dernier = compares[NB_RESULTATS - 1];
  return compares.filter((x, i) => i < NB_RESULTATS
    || (Math.abs(x.proximite - dernier.proximite) < EPS && x.communes === dernier.communes));
}

/**
 * Résultat serré (contrat, 21/12/2026) : le 1er comparé est à moins de 60 % et l'écart entre le 1er et le 8e comparé (le
 * dernier s'il y en a moins de 8) est de 10 points ou moins. Sur les pourcentages affichés, et sur tous les comparés
 * (retirés par le lecteur compris : le calcul ne change pas). Rien sans top (moins de 4 comparés ou pas `pret`).
 * Renvoie { de, a } (« tous entre de % et a % ») ou null.
 */
export function resultatSerre(r) {
  if (!r || !r.pret || !r.resultats || !r.resultats.length || !r.compares.length) return null;
  const premier = r.compares[0];
  const ref = r.compares[Math.min(SERRE_RANG, r.compares.length) - 1];
  if (premier.pourcent >= SERRE_MAX || premier.pourcent - ref.pourcent > SERRE_ECART) return null;
  return { de: ref.pourcent, a: premier.pourcent };
}

/** Ids d'une ligne de résultat : le candidat, ou tous les membres de candidatures liées. */
export function idsLigne(x) {
  const ids = new Set([x.candidat.id]);
  if (x.groupe) for (const m of liste(x.groupe.membres)) if (m && m.id) ids.add(m.id);
  return [...ids];
}

/** Vrai si le lecteur a retiré cette ligne de son top (un des membres suffit, pour des candidatures liées). */
export const estRetire = (x, retires) => idsLigne(x).some((id) => retires.has(id));

/**
 * Top 4 sans les candidats retirés par le lecteur (contrat, « Pour qui je ne voterai jamais », 21/12/2026) : les suivants
 * prennent leur place, même règle d'égalité avec le 4e. `retires` : Set d'id de candidats. Moins de 4 comparés non retirés :
 * aucun (jamais un seul candidat mis en avant).
 */
export function premiersSansRetires(r, retires = new Set()) {
  if (!r || !r.pret) return [];
  if (!retires.size) return r.resultats;
  if (r.compares.length < NB_RESULTATS) return [];
  return premiers(r.compares.filter((x) => !estRetire(x, retires)), r.nbReponses);
}

/**
 * Candidatures liées (contrat, `candidatures_liees`, 19/12/2026) : un groupe compte pour un seul candidat.
 * `groupes` : ceux de liees.js (lireLiees), membres non retirés. Membre retenu : le titulaire s'il est comparé, sinon le
 * premier membre comparé dans l'ordre du groupe. Les autres membres sortent de `compares` (trié ensuite : à égalité
 * parfaite, le groupe se range selon son `libelle`, le nom affiché, comme dans l'app) et de `exclus`. Aucun membre comparé :
 * une seule ligne dans `exclus`, celle du titulaire. La ligne retenue porte `groupe` et `membresCompares` (les lignes de
 * tous les membres comparés, dans l'ordre du groupe) ; la ligne d'exclus d'un groupe porte `groupe`.
 * `nbSuivis` (M) compte le groupe une fois. Même règle dans l'app Android.
 */
export function regrouper(compares, exclus, actifs, groupes = []) {
  let c = [...compares];
  let e = [...exclus];
  let nbSuivis = actifs.length;
  const ids = new Set(actifs.map((x) => x.id));
  for (const g of liste(groupes)) {
    const membres = liste(g && g.membres).map((m) => m.id).filter((id) => ids.has(id));
    if (membres.length < 2) continue;
    nbSuivis -= membres.length - 1;
    const titulaire = g.titulaire && membres.includes(g.titulaire.id) ? g.titulaire.id : membres[0];
    const lignes = membres.map((id) => c.find((x) => x.candidat.id === id)).filter(Boolean);
    const retenue = lignes.find((x) => x.candidat.id === titulaire) || lignes[0];
    if (retenue) {
      const autres = new Set(lignes.filter((x) => x !== retenue));
      c = c.filter((x) => !autres.has(x)).map((x) => (x === retenue ? { ...x, groupe: g, membresCompares: lignes } : x));
      e = e.filter((x) => !membres.includes(x.candidat.id));
    } else {
      const garde = e.find((x) => x.candidat.id === titulaire);
      e = e.filter((x) => !membres.includes(x.candidat.id) || x === garde).map((x) => (x === garde ? { ...x, groupe: g } : x));
    }
  }
  return { compares: c, exclus: e, nbSuivis };
}

/** Plus proche d'abord ; à égalité, plus de questions communes ; puis ordre alphabétique. */
export function comparer(a, b) {
  if (Math.abs(a.proximite - b.proximite) >= EPS) return b.proximite - a.proximite;
  if (a.communes !== b.communes) return b.communes - a.communes;
  const x = nomTri(nomLigne(a)); const y = nomTri(nomLigne(b));
  return x < y ? -1 : x > y ? 1 : 0;
}

/** 2 questions d'accord fort et 2 de désaccord fort (moins s'il n'y en a pas). */
export function pointsForts(details, nb = 2) {
  const ordre = new Map(details.map((d, i) => [d, i]));
  const forts = details.filter((d) => d.accord >= SEUIL_FORT - EPS)
    .sort((a, b) => b.accord - a.accord || b.poids - a.poids || ordre.get(a) - ordre.get(b)).slice(0, nb);
  const faibles = details.filter((d) => d.accord <= SEUIL_DESACCORD + EPS)
    .sort((a, b) => a.accord - b.accord || b.poids - a.poids || ordre.get(a) - ordre.get(b)).slice(0, nb);
  return { accords: forts, desaccords: faibles };
}

/** Mélange (Fisher-Yates). `hasard` : fonction de 0 à 1, remplaçable dans les tests. */
export function melanger(t, hasard = Math.random) {
  const r = [...t];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/**
 * Comparaison de deux candidats sur une question (mode Duel du comparateur, design du 16/12/2026) :
 * `meme` (même option) ; question à échelle : `proches` (accord ≥ 0,5) ou `opposes` ; question sans échelle :
 * `differents` ; `non_comparable` si l'un n'a pas de position, ou si l'un a `autre` face à une option de l'échelle.
 */
export function duel(q, idA, idB) {
  const a = positionDe(q, idA);
  const b = positionDe(q, idB);
  if (a == null || b == null) return 'non_comparable';
  if (a === b) return 'meme';
  if (!(q && q.ordonnee === true)) return 'differents';
  if (a === 'autre' || b === 'autre') return 'non_comparable';
  return accord(q, a, b) >= 0.5 - EPS ? 'proches' : 'opposes';
}

// ---------- Détail des convergences et divergences (contrat, 18/12/2026 ; même calcul que l'app 1.12) ----------

/** Ordre des grands thèmes (contrat, « Grands thèmes ») ; `axe` absent ou inconnu = `autres`. */
export const ORDRE_THEMES = ['international', 'economie_emploi', 'services_publics', 'securite', 'ecologie', 'autres'];
const rangTheme = (q) => {
  const i = ORDRE_THEMES.indexOf(q && typeof q.axe === 'string' ? q.axe.trim() : '');
  return i < 0 ? ORDRE_THEMES.length - 1 : i;
};

/** Étiquette d'un accord : 1 → `daccord`, ≥ 0,5 → `proche`, > 0 → `eloigne`, 0 → `oppose`. */
export function etiquetteAccord(a) {
  if (a >= 1 - EPS) return 'daccord';
  if (a >= 0.5 - EPS) return 'proche';
  if (a > EPS) return 'eloigne';
  return 'oppose';
}
export const LIBELLES_ACCORD = { daccord: 'D’accord', proche: 'Proche', eloigne: 'Plutôt éloigné', oppose: 'Opposé' };
export const estConvergence = (etiquette) => etiquette === 'daccord' || etiquette === 'proche';

/**
 * Ce que dit le candidat sur une question : `position` (option connue), `sans_position`, `ambigu`,
 * ou `non_verifie` (aucune réponse, statut inconnu, ou option qui n'est pas une option de la question).
 */
export function etatCandidat(q, id) {
  const r = reponseDe(q, id);
  if (!r) return 'non_verifie';
  if (r.statut === 'sans_position') return 'sans_position';
  if (r.statut === 'ambigu') return 'ambigu';
  if (r.statut === 'position' && positionDe(q, id) != null) return 'position';
  return 'non_verifie';
}

/**
 * Toutes les questions répondues par le lecteur (hors « Sans avis »), pour un candidat, en trois groupes :
 * `convergences` (accord ≥ 0,5), `divergences` (accord < 0,5), `sansPosition` (pas de `position` connue).
 * Chaque ligne : { q, optionLecteur, important (« Très important »), poids, reponse, etat, optionCandidat, accord, etiquette, raison, rang }
 * (`raison` : `precision` d'un `sans_position` ou d'un `ambigu`). Dans chaque groupe : les questions « importantes »
 * d'abord, puis l'ordre des grands thèmes, puis l'ordre des questions. L'accord est celui de la proximité.
 */
export function detail(questions, reponses, candidat) {
  const r = reponses || {};
  const id = candidat && candidat.id;
  const lignes = [];
  liste(questions).forEach((q, rang) => {
    const x = r[q.id];
    if (!x || typeof x.option !== 'string' || !optionsDe(q).some((o) => o.id === x.option)) return;
    const etat = etatCandidat(q, id);
    const reponse = reponseDe(q, id);
    const optionCandidat = etat === 'position' ? positionDe(q, id) : null;
    const a = optionCandidat != null ? accord(q, x.option, optionCandidat) : null;
    const precision = reponse && (etat === 'sans_position' || etat === 'ambigu') && typeof reponse.precision === 'string' ? reponse.precision.trim() : '';
    lignes.push({
      q, optionLecteur: x.option, important: poidsDe(x) > 1, poids: poidsDe(x), reponse, etat, optionCandidat,
      accord: a, etiquette: a == null ? null : etiquetteAccord(a), raison: precision || null, rang,
    });
  });
  const ordre = (a, b) => (b.important - a.important) || (rangTheme(a.q) - rangTheme(b.q)) || (a.rang - b.rang);
  const avec = lignes.filter((l) => l.accord != null);
  return {
    convergences: avec.filter((l) => estConvergence(l.etiquette)).sort(ordre),
    divergences: avec.filter((l) => !estConvergence(l.etiquette)).sort(ordre),
    sansPosition: lignes.filter((l) => l.accord == null).sort(ordre),
    total: lignes.length,
  };
}

/** « Comparer mes réponses avec un autre candidat » : les candidats comparés, par ordre alphabétique (sans pourcentage). */
export function choixAutreCandidat(compares) {
  return [...liste(compares)].sort((a, b) => {
    const x = nomTri(nomLigne(a)); const y = nomTri(nomLigne(b));
    if (x !== y) return x < y ? -1 : 1;
    const i = String(a.candidat.id); const j = String(b.candidat.id);
    return i < j ? -1 : i > j ? 1 : 0;
  });
}
