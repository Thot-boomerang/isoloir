// Calcul de la boussole des programmes (contrat, « Boussole des programmes », règles du 16/12/2026).
// Module pur : aucune dépendance, aucun accès au DOM ni au réseau, pour être testé seul (web/tests/boussole.html).
// Le même calcul est fait dans l'app Android : toute modification doit y être reportée.
//
// Points que le contrat laisse ouverts, tranchés ici (et signalés au lot de l'app) :
// - question ordonnée avec une option `autre` : `autre` est hors de l'échelle ; n = nombre d'options sans `autre`,
//   le rang se compte parmi elles ;
// - une réponse de candidat compte si `statut` = `position` et `option` est une option de la question
//   (la plus récente par `source.date` si le candidat en a plusieurs) ;
// - égalité avec le 3e : même proximité (écart de moins de 1e-9, contre le bruit des flottants) ET même nombre de
//   questions communes ; tous ces ex æquo sont montrés ;
// - ordre alphabétique : `nom` sans accents, en minuscules, comparé caractère par caractère (comme l'app) ;
// - moins de 3 candidats comparables : pas de classement du tout (jamais un seul candidat mis en avant) ;
// - accord fort : accord ≥ 0,75 ; désaccord fort : accord ≤ 0,25 ; 2 de chaque au plus.

export const MIN_REPONSES = 15; // réponses du lecteur (hors « Sans avis ») avant tout résultat
export const MIN_COMMUNES = 7; // questions communes au minimum pour comparer un candidat
export const PEU_COMMUNES = 10; // de 7 à 9 questions communes : « Comparé sur peu de questions »
export const MIN_CANDIDATS_REPLI = 10; // questions de repli : candidats non retirés qui ont une position
// Familles par bord (questions de repli : au moins un candidat de gauche, un du centre, un de droite).
export const BORDS = {
  gauche: ['extreme_gauche', 'gauche_radicale', 'gauche', 'centre_gauche'],
  centre: ['centre', 'centre_droit'],
  droite: ['droite', 'droite_radicale', 'extreme_droite'],
};
export const NB_RESULTATS = 3;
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
export function questionsBoussole(comparateur, candidats) {
  const qs = liste(comparateur && comparateur.questions)
    .filter((q) => q && typeof q.id === 'string' && q.id && typeof q.question === 'string' && optionsDe(q).length >= 2);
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

/** Réponses utiles du lecteur : { qid: { option, important } } → [{ q, option, poids }] (sans « Sans avis »). */
function reponsesUtiles(questions, reponses) {
  const r = reponses || {};
  return questions.map((q) => {
    const x = r[q.id];
    if (!x || typeof x.option !== 'string' || !optionsDe(q).some((o) => o.id === x.option)) return null;
    return { q, option: x.option, poids: x.important === true ? 2 : 1 };
  }).filter(Boolean);
}

export function nbReponses(questions, reponses) {
  return reponsesUtiles(questions, reponses).length;
}

const nomTri = (c) => String((c && (c.nom || c.nom_court || c.id)) || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Résultat complet.
 * - `nbReponses` : réponses hors « Sans avis » ; `pret` : au moins 15 ;
 * - `compares` : candidats comparés, du plus proche au moins proche
 *   ({ candidat, proximite, pourcent, communes, peu (moins de 10 questions communes), details }) ;
 * - `resultats` : les 3 premiers (plus en cas d'égalité avec le 3e), vide s'il y a moins de 3 comparés ou si pas `pret` ;
 * - `exclus` : candidats non retirés qui n'ont pas assez de positions connues ({ candidat, communes, raison }),
 *   raison : `aucune` (aucune question commune), `peu` (moins de 7), `moitie` (moins de la moitié des réponses) ;
 * - `nbSuivis` : candidats non retirés (« N candidats comparés sur M »).
 * `details` : [{ q, optionLecteur, optionCandidat, accord, poids }] dans l'ordre des questions.
 */
export function calculer(questions, reponses, candidats) {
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
    if (!n || communes < MIN_COMMUNES || communes * 2 < n) {
      exclus.push({ candidat: c, communes, raison: !communes ? 'aucune' : communes < MIN_COMMUNES ? 'peu' : 'moitie' });
      continue;
    }
    const somme = details.reduce((s, d) => s + d.poids, 0);
    const proximite = details.reduce((s, d) => s + d.accord * d.poids, 0) / somme;
    compares.push({ candidat: c, proximite, pourcent: Math.round(proximite * 100), communes, peu: communes < PEU_COMMUNES, details });
  }
  compares.sort(comparer);
  let resultats = [];
  if (n >= MIN_REPONSES && compares.length >= NB_RESULTATS) {
    const dernier = compares[NB_RESULTATS - 1];
    resultats = compares.filter((x, i) => i < NB_RESULTATS
      || (Math.abs(x.proximite - dernier.proximite) < EPS && x.communes === dernier.communes));
  }
  return { nbReponses: n, pret: n >= MIN_REPONSES, compares, resultats, exclus, nbSuivis: actifs.length };
}

/** Plus proche d'abord ; à égalité, plus de questions communes ; puis ordre alphabétique. */
export function comparer(a, b) {
  if (Math.abs(a.proximite - b.proximite) >= EPS) return b.proximite - a.proximite;
  if (a.communes !== b.communes) return b.communes - a.communes;
  const x = nomTri(a.candidat); const y = nomTri(b.candidat);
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
 * Chaque ligne : { q, optionLecteur, important, reponse, etat, optionCandidat, accord, etiquette, raison, rang }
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
      q, optionLecteur: x.option, important: x.important === true, reponse, etat, optionCandidat,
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
    const x = nomTri(a.candidat); const y = nomTri(b.candidat);
    if (x !== y) return x < y ? -1 : 1;
    const i = String(a.candidat.id); const j = String(b.candidat.id);
    return i < j ? -1 : i > j ? 1 : 0;
  });
}
