// Accès aux données du dépôt public (format : docs/contrat-editions.md).
import { SOURCE_DONNEES, REPLI_EXEMPLES } from './config.js';
import { idValide, liste } from './outils.js';

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const base = local && new URLSearchParams(location.search).has('exemples') ? REPLI_EXEMPLES : SOURCE_DONNEES;
const memoire = new Map();

/** Vrai si une réponse vient du cache du service worker (lecture hors ligne). */
export const etat = { horsLigne: false, exemples: base === REPLI_EXEMPLES, ecouteurs: new Set() };
function signalerHorsLigne(v) {
  if (etat.horsLigne === v) return;
  etat.horsLigne = v;
  etat.ecouteurs.forEach((f) => f());
}

async function lire(chemin) {
  let r;
  try {
    r = await fetch(base + chemin);
  } catch (e) {
    signalerHorsLigne(true);
    throw new Error('reseau');
  }
  if (!r.ok) throw new Error(r.status === 404 ? 'absent' : 'http ' + r.status);
  signalerHorsLigne(r.headers.get('x-actu-cache') === 'hors-ligne');
  return r.json();
}

/** Lit un fichier JSON une seule fois par visite. */
function json(chemin) {
  if (!memoire.has(chemin)) {
    const p = lire(chemin);
    p.catch(() => memoire.delete(chemin));
    memoire.set(chemin, p);
  }
  return memoire.get(chemin);
}

export function viderMemoire() { memoire.clear(); }

export const latest = () => json('latest.json');

const cheminEditionValide = (c) => typeof c === 'string' && /^editions\/\d{4}-\d{2}-\d{2}\/\d{4}\.json$/.test(c);

export async function derniereEdition() {
  const l = await latest();
  const c = l && l.derniere_edition && l.derniere_edition.chemin;
  if (!cheminEditionValide(c)) throw new Error('index');
  return json(c);
}

/** Cherche un article dans la dernière édition, puis dans les éditions récentes (d'abord celles du même jour). */
export async function article(id) {
  const ed = await derniereEdition();
  const trouve = (e) => [...liste(e.presidentielle), ...liste(e.monde)].find((a) => a && a.id === id);
  let a = trouve(ed);
  if (a) return { article: a, edition: ed };
  const l = await latest();
  const jour = id.slice(0, 10);
  const recentes = liste(l.editions_recentes).filter((e) => cheminEditionValide(e.chemin) && e.chemin !== l.derniere_edition.chemin);
  recentes.sort((x, y) => (y.chemin.includes(jour) ? 1 : 0) - (x.chemin.includes(jour) ? 1 : 0));
  for (const e of recentes) {
    try {
      const ed2 = await json(e.chemin);
      a = trouve(ed2);
      if (a) return { article: a, edition: ed2 };
    } catch { /* édition manquante : on continue */ }
  }
  return null;
}

export const sondages = () => json('sondages.json');
export const guideSondages = () => json('guides/sondages.json');
export const comparateur = () => json('candidats/comparateur.json');

/** Les `n` éditions récentes (la dernière comprise), plus récente d'abord ; une édition manquante est ignorée. */
export async function editionsRecentes(n) {
  const l = await latest();
  const chemins = [l.derniere_edition && l.derniere_edition.chemin, ...liste(l.editions_recentes).map((e) => e && e.chemin)]
    .filter((c, i, t) => cheminEditionValide(c) && t.indexOf(c) === i).slice(0, n);
  const eds = await Promise.all(chemins.map((c) => json(c).catch(() => null)));
  return eds.filter(Boolean);
}
export const indexCandidats = () => json('candidats/index.json');

// Quiz « Qui propose quoi ? » (contrat, « Quiz présidentiel »). Tout est facultatif : sans `quiz/index.json`, le quiz arrive bientôt.
export const quizIndex = () => json('quiz/index.json');
const cheminQuizValide = (c) => typeof c === 'string' && /^quiz\/(banque|semaines\/\d{4}-\d{2}-\d{2})\.json$/.test(c);
export function quizFichier(chemin) {
  if (!cheminQuizValide(chemin)) return Promise.reject(new Error('absent'));
  return json(chemin);
}
export const indexDossiers = () => json('dossiers/index.json');

export function candidat(id) {
  if (!idValide(id)) return Promise.reject(new Error('absent'));
  return json(`candidats/${id}.json`);
}

export function dossier(id) {
  if (!idValide(id)) return Promise.reject(new Error('absent'));
  return json(`dossiers/${id}.json`);
}

/** Variante qui ne fait pas échouer l'écran si un fichier secondaire manque. */
export async function siPossible(p, defaut = null) {
  try { return await p; } catch { return defaut; }
}
