// Calcul du test « Quel candidat est le plus proche de vous ? » (contrat, « Boussole des programmes », règles du 16/12/2026,
// refaites le 19/12/2026 et le 21/12/2026 : test rapide et test approfondi, les 4 plus proches, importance en 3 niveaux,
// résultat serré, candidats retirés du top par le lecteur).
// Module pur : aucune dépendance, aucun accès au DOM ni au réseau, pour être testé seul (web/tests/boussole.html).
// Le même calcul est fait dans l'app Android : toute modification doit y être reportée.
//
// Points que le contrat laisse ouverts, tranchés ici (et signalés au lot de l'app) :
// - accord (23/12/2026) : même option 1, paire de `accords_partiels` 0,5, sinon 0 ; `ordonnee` ne sert plus qu'à l'affichage ;
// - une réponse de candidat compte si `statut` = `position` et `option` est une option de la question
//   (la plus récente par `source.date` si le candidat en a plusieurs) ;
// - égalité avec le 4e : même proximité (écart de moins de 1e-9, contre le bruit des flottants) ET même nombre de
//   questions communes ; tous ces ex æquo sont montrés ;
// - ordre alphabétique : `nom` sans accents, en minuscules, comparé caractère par caractère (comme l'app) ;
// - moins de 4 candidats comparables : pas de classement du tout (jamais un seul candidat mis en avant) ;
// - accord fort : accord ≥ 0,75 ; désaccord fort : accord ≤ 0,25 ; 2 de chaque au plus ;
// - « d'accord sur N questions » : N = questions communes où la réponse est la même (accord 1) ; les accords partiels
//   ne comptent pas dans ce nombre ;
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
  // `court` : le bouton pendant le test (« Ce sujet compte pour vous : Peu, Normal, Beaucoup »).
  { id: 'peu', poids: 0.5, libelle: 'Compte peu pour moi', court: 'Peu' },
  { id: 'normal', poids: 1, libelle: 'Normal', court: 'Normal' },
  { id: 'tres', poids: 2, libelle: 'Très important', court: 'Beaucoup' },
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

/** Nombre maximum de réponses du lecteur par question (contrat, 24/12/2026). */
export const MAX_REPONSES = 2;

/** Options défendues par le candidat : sa position, puis `deuxieme.option` s'il défend vraiment les deux (contrat, 24/12/2026). */
export function positionsDe(q, id) {
  const a = positionDe(q, id);
  if (a == null) return [];
  const b = (reponseDe(q, id).deuxieme || {}).option;
  return b !== a && optionsDe(q).some((o) => o.id === b) ? [a, b] : [a];
}

/** La réponse du candidat pour une de ses options : formulation, précision et source de cette option-là. */
export function reponsePour(r, option) {
  const d = r && r.deuxieme;
  if (!d || typeof d !== 'object' || d.option !== option || r.option === option) return r;
  return { candidat: r.candidat, statut: r.statut, option, formulation: d.formulation, precision: d.precision, source: d.source };
}

/** Options choisies par le lecteur (1 ou 2), dans l'ordre où il les a touchées ; vide : « Sans avis » ou pas de réponse. */
export function optionsLecteur(q, x) {
  if (!x) return [];
  const ids = new Set(optionsDe(q).map((o) => o.id));
  return [...new Set([x.option, x.option2])].filter((o) => typeof o === 'string' && ids.has(o));
}

/** Accord entre 1 ou 2 réponses du lecteur et 1 ou 2 réponses du candidat : le meilleur accord d'une paire. */
export const accordMultiple = (q, lecteur, candidat) => Math.max(0, ...lecteur.flatMap((a) => candidat.map((b) => accord(q, a, b))));

/** Vrai si les options `a` et `b` vont dans le même sens : une paire de `accords_partiels` de la question. */
export const memeSens = (q, a, b) => liste(q && q.accords_partiels)
  .some((p) => Array.isArray(p) && p.length === 2 && ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)));

/**
 * Accord entre deux options d'une même question (contrat, 23/12/2026) : 1 si c'est la même ; 0,5 si la question dit que les
 * deux vont dans le même sens (`accords_partiels`) ; sinon 0. Être voisines sur l'échelle ne suffit plus : « garder les
 * règles » et « les durcir » ne sont pas proches.
 */
export function accord(q, a, b) {
  if (a === b) return 1;
  return memeSens(q, a, b) ? 0.5 : 0;
}

/** Le test ne compare que les candidats déclarés (contrat, 24/12/2026) : ni pressentis, ni retirés. */
const actif = (c) => c && c.statut === 'declare';

/**
 * Questions de la boussole : celles marquées `boussole: true` ; sans aucune, les questions `ordonnee`
 * où au moins 10 candidats déclarés ont une position, dont au moins un de gauche, un du centre et un de droite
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
    const options = optionsLecteur(q, x);
    return options.length ? { q, options, poids: poidsDe(x) } : null;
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
 * - `exclus` : candidats déclarés qui n'ont pas assez de positions connues ({ candidat, communes, raison }),
 *   raison : `aucune` (aucune question commune), `peu` (moins de 10, ou de 12 au test approfondi), `moitie` (moins de la
 *   moitié des réponses, test rapide), `tiers` (moins du tiers, test approfondi) ;
 * - `nbSuivis` : candidats déclarés (« N candidats comparés sur M »), un groupe de candidatures liées compté une fois ;
 * - `groupes` (option) : candidatures liées (liees.js) ; chacune compte pour un seul candidat (voir `regrouper`).
 * `details` : [{ q, optionsLecteur, optionsCandidat, accord, poids }] dans l'ordre des questions ;
 * `nbAccords` : questions communes où une réponse au moins est la même (« d'accord sur N questions »).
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
      const o = positionsDe(u.q, c.id);
      if (!o.length) continue; // `sans_position`, `ambigu` ou pas de réponse : ni pour ni contre
      details.push({ q: u.q, optionsLecteur: u.options, optionsCandidat: o, accord: accordMultiple(u.q, u.options, o), poids: u.poids });
    }
    const communes = details.length;
    if (!n || communes < minimum || communes * part < n) {
      exclus.push({ candidat: c, communes, raison: !communes ? 'aucune' : communes < minimum ? 'peu' : approfondi ? 'tiers' : 'moitie' });
      continue;
    }
    const somme = details.reduce((s, d) => s + d.poids, 0);
    const proximite = details.reduce((s, d) => s + d.accord * d.poids, 0) / somme;
    const nbAccords = details.filter((d) => d.accord >= 1 - EPS).length;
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
 * `groupes` : ceux de liees.js (lireLiees), membres déclarés seulement (moins de 2 : le candidat garde sa ligne et son nom). Membre retenu : le titulaire s'il est comparé, sinon le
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

/**
 * Comparaison de deux candidats sur une question (mode Duel du comparateur, design du 16/12/2026) :
 * `meme` (même option) ; `proches` (même sens : `accords_partiels`) ; sinon, question à échelle : `opposes` ; sans échelle :
 * `differents` ; `non_comparable` si l'un n'a pas de position, ou si l'un a `autre` face à une option de l'échelle.
 */
export function duel(q, idA, idB) {
  const a = positionsDe(q, idA);
  const b = positionsDe(q, idB);
  if (!a.length || !b.length) return 'non_comparable';
  const commun = accordMultiple(q, a, b);
  if (commun >= 1 - EPS) return 'meme';
  if (commun > 0) return 'proches';
  if (!(q && q.ordonnee === true)) return 'differents';
  if (a.includes('autre') || b.includes('autre')) return 'non_comparable';
  return 'opposes';
}

// ---------- Détail des convergences et divergences (contrat, 18/12/2026 ; même calcul que l'app 1.12) ----------

/** Ordre des grands thèmes (contrat, « Grands thèmes ») ; `axe` absent ou inconnu = `autres`. */
export const ORDRE_THEMES = ['international', 'economie_emploi', 'services_publics', 'securite', 'ecologie', 'autres'];
const rangTheme = (q) => {
  const i = ORDRE_THEMES.indexOf(q && typeof q.axe === 'string' ? q.axe.trim() : '');
  return i < 0 ? ORDRE_THEMES.length - 1 : i;
};

/** Grands thèmes, dans la phrase « Vos idées se rejoignent surtout sur … ». */
const SUR_THEME = {
  international: 'la politique étrangère et la défense', economie_emploi: 'l’économie et l’emploi', services_publics: 'les services publics',
  securite: 'la sécurité et la justice', ecologie: 'l’écologie et l’énergie', autres: 'l’immigration, les institutions et la société',
};

/**
 * Le petit texte sous le pourcentage d'un candidat, en 3 parties (contrat, 24/12/2026 ; mêmes règles que l'app) :
 * ce qui vous rapproche (2 thèmes au plus : 2 accords au moins et la moitié du thème), ce qui vous éloigne (2 désaccords au
 * moins et plus de la moitié), et comment lire le score face à la moyenne des candidats comparés. Demi-points : ni l'un ni
 * l'autre. `x` : { pourcent, details } ; `compares` : tous les candidats comparés. Renvoie [{ titre, texte }].
 */
export function texteProximite(x, compares) {
  const themes = ORDRE_THEMES.map((id, i) => {
    const l = x.details.filter((d) => rangTheme(d.q) === i);
    return { id, n: l.length, oui: l.filter((d) => d.accord >= 1 - EPS).length, non: l.filter((d) => d.accord <= EPS).length };
  });
  const choisir = (cle, garde) => themes.filter((t) => t[cle] >= 2 && garde(t[cle] * 2, t.n))
    .sort((a, b) => b[cle] * a.n - a[cle] * b.n || b[cle] - a[cle]).slice(0, 2); // tri stable : ordre des thèmes
  const phrase = (l, cle, mot) => l.map((t, i) => `sur ${SUR_THEME[t.id]} (${t[cle]} ${i ? '' : `${mot} `}sur ${t.n}${i ? '' : ' questions'})`).join(' et ');
  const pres = choisir('oui', (a, n) => a >= n);
  const loin = choisir('non', (a, n) => a > n);
  const moyenne = Math.round(compares.reduce((s, y) => s + y.pourcent, 0) / Math.max(1, compares.length));
  const e = x.pourcent - moyenne;
  const ecart = Math.abs(e) <= 2 ? 'Ce score est dans la moyenne' : `Ce score est ${Math.abs(e)} points ${e > 0 ? 'au-dessus' : 'en dessous'}`;
  return [
    { titre: 'Ce qui vous rapproche', texte: pres.length ? `Vos idées se rejoignent surtout ${phrase(pres, 'oui', 'accords')}.` : 'Aucun grand sujet ne vous rapproche vraiment : vos accords sont dispersés.' },
    { titre: 'Ce qui vous éloigne', texte: loin.length ? `Vos idées s’éloignent surtout ${phrase(loin, 'non', 'désaccords')}.` : 'Aucun grand sujet ne vous sépare vraiment : vos désaccords sont dispersés.' },
    { titre: `Que veut dire ${x.pourcent}\u00a0% ?`, texte: `En moyenne, les candidats sont à ${moyenne}\u00a0% avec vous. ${ecart}. 100\u00a0% n’existe presque jamais : chaque question a plusieurs réponses, et même deux candidats proches ne choisissent pas toujours la même.` },
  ];
}

/** Étiquette d'un accord : 1 → `daccord`, 0,5 (même sens) → `proche`, 0 → `oppose`. */
export function etiquetteAccord(a) {
  if (a >= 1 - EPS) return 'daccord';
  if (a >= 0.5 - EPS) return 'proche';
  return 'oppose';
}
export const LIBELLES_ACCORD = { daccord: 'D’accord', proche: 'Même direction : ½ point', oppose: 'Pas d’accord' };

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
 * Toutes les questions répondues par le lecteur (hors « Sans avis »), pour un candidat, en quatre groupes :
 * `convergences` (même réponse, accord 1), `memeSens` (accord 0,5), `divergences` (accord 0), `sansPosition` (pas de `position` connue).
 * Chaque ligne : { q, optionsLecteur, important (« Très important »), poids, reponse, etat, optionsCandidat, accord, etiquette, raison, rang }
 * (`raison` : `precision` d'un `sans_position` ou d'un `ambigu`). Dans chaque groupe : les questions « importantes »
 * d'abord, puis l'ordre des grands thèmes, puis l'ordre des questions. L'accord est celui de la proximité.
 */
export function detail(questions, reponses, candidat) {
  const r = reponses || {};
  const id = candidat && candidat.id;
  const lignes = [];
  liste(questions).forEach((q, rang) => {
    const x = r[q.id];
    const choisies = optionsLecteur(q, x);
    if (!choisies.length) return;
    const etat = etatCandidat(q, id);
    const reponse = reponseDe(q, id);
    const optionsCandidat = etat === 'position' ? positionsDe(q, id) : [];
    const a = optionsCandidat.length ? accordMultiple(q, choisies, optionsCandidat) : null;
    const precision = reponse && (etat === 'sans_position' || etat === 'ambigu') && typeof reponse.precision === 'string' ? reponse.precision.trim() : '';
    lignes.push({
      q, optionsLecteur: choisies, important: poidsDe(x) > 1, poids: poidsDe(x), reponse, etat, optionsCandidat,
      accord: a, etiquette: a == null ? null : etiquetteAccord(a), raison: precision || null, rang,
    });
  });
  const ordre = (a, b) => (b.important - a.important) || (rangTheme(a.q) - rangTheme(b.q)) || (a.rang - b.rang);
  const avec = lignes.filter((l) => l.accord != null);
  return {
    convergences: avec.filter((l) => l.etiquette === 'daccord').sort(ordre),
    memeSens: avec.filter((l) => l.etiquette === 'proche').sort(ordre),
    divergences: avec.filter((l) => l.etiquette === 'oppose').sort(ordre),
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
