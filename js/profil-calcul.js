// Profil politique du lecteur (contrat, « Boussole des programmes », « Profil politique du lecteur (19/12/2026) »,
// et « candidats/profils.json »). Calculé SEULEMENT à partir des réponses du lecteur, jamais à partir des candidats.
// - 4 axes notés de −1 à +1 : moyenne, pondérée par l'importance (0,5, 1 ou 2 ; 21/12/2026), des `axes[axe]` (−2 à 2) des options
//   choisies, sur les questions répondues dont l'option a une valeur pour cet axe, divisée par 2 ;
// - au moins 3 réponses qui touchent un axe pour le noter (4 avant le 23/12/2026), sinon « Pas assez de réponses sur ce sujet » ;
// - nom du profil : TOUJOURS donné dès 25 réponses (24/12/2026), et avant si 3 axes au moins sont notés : le `prototype` le
//   plus proche sur les axes qui ont au moins 1 réponse (distance euclidienne ; égalité : le premier du fichier ; un axe vide
//   ne vaut jamais « au milieu ») ; les axes de moins de 3 réponses sont signalés sous le nom ; sinon « Profil incomplet » ;
// - mot d'intensité : « nettement » au-delà de 0,6 en valeur absolue, « plutôt » de 0,2 à 0,6, « au milieu » en dessous.
// Sans profils valides ou sans aucune option notée (`axes` absent), pas de profil : le reste du test marche.

import { optionsLecteur, poidsDe, nbReponses } from './boussole-calcul.js';

export const AXES = ['economie', 'societe', 'europe', 'ecologie'];
export const MIN_REPONSES_AXE = 3;
export const MIN_AXES_NOM = 3;
/** À partir de ce nombre de réponses (hors « Sans avis »), le profil a toujours un nom (contrat, 24/12/2026). */
export const MIN_REPONSES_PROFIL = 25;
/** À la place du nom, avec moins de 25 réponses et moins de 3 axes notés (contrat, même texte que l'app). */
export const texteIncomplet = (n) => {
  const manque = Math.max(1, MIN_REPONSES_PROFIL - n);
  return `Encore ${manque} réponse${manque > 1 ? 's' : ''} pour découvrir ton profil`;
};
/** Sous le nom : les sujets où le lecteur a trop peu répondu pour que le profil soit sûr (null si aucun). */
export const texteFragile = (prof) => {
  const l = prof && prof.profil ? AXES.filter((a) => !prof.axes[a].assez).map((a) => LIBELLES_AXES[a].nom) : [];
  return l.length ? `À prendre avec prudence sur : ${l.join(', ')}. Tu as répondu à moins de 3 questions là-dessus.` : null;
};

/** Libellés des axes : nom, pôle −1, pôle +1 (formulations du contrat, en court). */
export const LIBELLES_AXES = {
  economie: { nom: 'Économie', moins: 'redistribution', plus: 'marché',
    moinsLong: 'Redistribution, État qui corrige les inégalités', plusLong: 'Marché, moins d’impôts et de dépenses' },
  societe: { nom: 'Société', moins: 'libertés, ouverture', plus: 'ordre, autorité',
    moinsLong: 'Libertés individuelles, ouverture', plusLong: 'Ordre, autorité, traditions' },
  europe: { nom: 'Europe', moins: 'plus d’Europe', plus: 'plus de nation',
    moinsLong: 'Plus d’Europe, coopération internationale', plusLong: 'Plus de nation, souveraineté' },
  ecologie: { nom: 'Écologie', moins: 'l’écologie d’abord', plus: 'l’écologie après le reste',
    moinsLong: 'L’écologie d’abord', plusLong: 'L’écologie après le reste' },
};

const noteAxe = (v) => (Number.isInteger(v) && v >= -2 && v <= 2 ? v : null);
const borne = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
const EPS = 1e-9;

/**
 * Les profils utilisables de `candidats/profils.json` (id, nom, prototype), dans l'ordre du fichier. Comme l'app 1.15 :
 * prototype borné à [−1, 1], une clé absente vaut 0.
 */
export function profilsValides(fichier) {
  const l = fichier && Array.isArray(fichier.profils) ? fichier.profils : [];
  return l.filter((p) => p && typeof p.id === 'string' && typeof p.nom === 'string' && p.nom.trim()
    && p.prototype && typeof p.prototype === 'object')
    .map((p) => ({ ...p, prototype: Object.fromEntries(AXES.map((a) => [a, borne(p.prototype[a])])) }));
}

/** Vrai si au moins une option d'une question porte une note d'axe (les données réelles n'en ont pas avant le lot 45). */
export const questionsNotees = (questions) => (questions || []).some((q) => Array.isArray(q && q.options)
  && q.options.some((o) => o && o.axes && typeof o.axes === 'object' && AXES.some((a) => noteAxe(o.axes[a]) !== null)));

/** Le mot d'intensité d'une valeur de −1 à 1. */
export function intensite(v) {
  const a = Math.abs(v);
  if (a > 0.6 + EPS) return 'nettement';
  if (a >= 0.2 - EPS) return 'plutôt';
  return 'au milieu';
}

/** Le côté d'un axe vers lequel penche la valeur : 'moins', 'plus' ou null (au milieu). */
export const cote = (v) => (Math.abs(v) < 0.2 - EPS ? null : v < 0 ? 'moins' : 'plus');

/** Le profil le plus proche d'un point (distance euclidienne sur les axes donnés ; égalité : le premier). */
export function profilLePlusProche(point, profils, axes = AXES) {
  let meilleur = null; let d0 = Infinity;
  for (const p of profils) {
    const d = Math.sqrt(axes.reduce((s, a) => s + (point[a] - p.prototype[a]) ** 2, 0));
    if (d < d0 - EPS) { d0 = d; meilleur = p; }
  }
  return meilleur;
}

/**
 * Le profil du lecteur, ou null (pas de profils ou aucune option notée), comme l'app 1.15. L'écran de résultat n'existe
 * qu'à partir de 20 réponses.
 * `questions` : celles du niveau du résultat ; `reponses` : { qid: { option, importance } } (option null : « Sans avis »).
 * Renvoie { axes: { economie: { valeur, n, assez, intensite, cote }, … }, point, complet, nb, profil } ; `profil` est null
 * (profil incomplet) avec moins de 25 réponses et moins de 3 axes notés ; `complet` : les 4 axes sont notés.
 */
export function calculerProfil(questions, reponses, fichierProfils) {
  const profils = profilsValides(fichierProfils);
  if (!profils.length || !questionsNotees(questions)) return null;
  const somme = {}; const poids = {}; const n = {};
  for (const a of AXES) { somme[a] = 0; poids[a] = 0; n[a] = 0; }
  for (const q of questions || []) {
    const r = reponses && reponses[q.id];
    // Deux réponses : la moyenne de leurs notes, pour que la question ne compte qu'une fois.
    const choisies = optionsLecteur(q, r).map((id) => q.options.find((x) => x && x.id === id)).filter((o) => o.axes && typeof o.axes === 'object');
    if (!choisies.length) continue;
    const w = poidsDe(r);
    for (const a of AXES) {
      const vs = choisies.map((o) => noteAxe(o.axes[a])).filter((v) => v !== null);
      if (!vs.length) continue;
      const v = vs.reduce((s, y) => s + y, 0) / vs.length;
      somme[a] += w * v; poids[a] += w; n[a] += 1;
    }
  }
  const axes = {}; const point = {};
  for (const a of AXES) {
    const assez = n[a] >= MIN_REPONSES_AXE;
    const valeur = assez && poids[a] ? Math.max(-1, Math.min(1, somme[a] / poids[a] / 2)) : 0;
    axes[a] = { valeur, n: n[a], assez, intensite: assez ? intensite(valeur) : null, cote: assez ? cote(valeur) : null };
    point[a] = valeur;
  }
  const complet = AXES.every((a) => axes[a].assez);
  const nb = nbReponses(questions, reponses);
  const touches = AXES.filter((a) => poids[a] > 0);
  const nomme = touches.length > 0 && (nb >= MIN_REPONSES_PROFIL || AXES.filter((a) => axes[a].assez).length >= MIN_AXES_NOM);
  const brut = Object.fromEntries(touches.map((a) => [a, Math.max(-1, Math.min(1, somme[a] / poids[a] / 2))]));
  return { axes, point, complet, nb, profil: nomme ? profilLePlusProche(brut, profils, touches) : null };
}

/** Le texte d'une jauge, comme l'app 1.15 : « Plutôt : marché », « Nettement : l’écologie d’abord », « Au milieu ». */
export function texteJauge(axe, x) {
  if (!x || !x.assez) return 'Pas assez de réponses sur ce sujet';
  if (!x.cote) return 'Au milieu';
  const mot = x.intensite === 'nettement' ? 'Nettement' : 'Plutôt';
  return `${mot} : ${LIBELLES_AXES[axe][x.cote]}`;
}

/** « Comment c'est calculé ? » : les règles en 4 phrases. */
export const COMMENT_CALCULE = [
  'Chaque réponse du test a une note sur un ou plusieurs de ces 4 sujets, de −2 à +2 : c’est un choix de la rédaction, le même pour tout le monde.',
  'Pour chaque sujet, la jauge fait la moyenne des notes de tes réponses, en comptant double celles marquées « Très important » et pour moitié celles marquées « Compte peu pour moi ».',
  'Il faut au moins 3 réponses sur un sujet pour remplir sa jauge ; « Sans avis » ne compte pas.',
  'Dès 25 réponses, tu as toujours un nom de profil : celui dont le portrait type est le plus proche de tes réponses : il décrit des idées, pas une personne, et ne tient jamais compte des candidats.',
];
