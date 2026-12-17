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

// ---------- fil.json : les articles gardés (contrat, 17/12/2026) ----------

export const fil = () => json('fil.json');

const dateDe = (a) => Date.parse(a && a.publie_le) || 0;

/**
 * fil.json vérifié : `{ parId, onglets, genere_le }`, ou null s'il est absent ou illisible (on lit alors la dernière édition).
 * Un article sans id valide est ignoré ; `nouveau` n'est gardé que s'il vaut exactement `true`.
 */
export function lireFil(f) {
  if (!f || typeof f !== 'object' || f.schema_version !== 1 || !Array.isArray(f.articles)) return null;
  if (!f.onglets || typeof f.onglets !== 'object' || Array.isArray(f.onglets)) return null;
  const parId = new Map();
  for (const a of f.articles) {
    if (a && typeof a === 'object' && idValide(a.id) && !parId.has(a.id)) parId.set(a.id, { ...a, nouveau: a.nouveau === true });
  }
  return { parId, onglets: f.onglets, genere_le: f.genere_le };
}

/** Le fil lu une fois par visite, ou null (absent, illisible, hors ligne sans copie). */
export async function filLu() {
  try { return lireFil(await fil()); } catch { return null; }
}

/**
 * Les articles d'un onglet (clé du contrat : `monde`, `monde/Europe`, `positif`, `presidentielle/sondage`…).
 * Avec le fil : ses articles, dans son ordre (clé absente = onglet vide). Sans fil : `repli` (articles de la dernière édition).
 * `ed` + `garde` : si le fil est plus ancien que la dernière édition (copies d'âges différents), les articles de l'édition
 * qui passent `garde` sont ajoutés (leur version gagne), puis on retrie et on garde `max_par_onglet` (10).
 * Renvoie `{ articles, depuisFil }`.
 */
export function articlesOnglet(fl, cle, { repli = [], ed = null, garde = null, genereLatest = null } = {}) {
  if (!fl) return { articles: liste(repli).filter((a) => a && a.id), depuisFil: false };
  let arts = liste(fl.onglets[cle]).filter((id) => typeof id === 'string').map((id) => fl.parId.get(id)).filter(Boolean);
  const tFil = Date.parse(fl.genere_le) || 0;
  const tEd = Math.max(Date.parse(genereLatest) || 0, Date.parse(ed && ed.publie_le) || 0);
  if (ed && garde && tEd > tFil) {
    const recents = [...liste(ed.presidentielle), ...liste(ed.monde)].filter((a) => a && idValide(a.id) && garde(a));
    const ids = new Set(recents.map((a) => a.id));
    arts = [...recents, ...arts.filter((a) => !ids.has(a.id)).map((a) => ({ ...a, nouveau: false }))]
      .sort((x, y) => dateDe(y) - dateDe(x)).slice(0, 10);
  }
  // Une même version ne doit apparaître qu'une fois.
  const vus = new Set();
  arts = arts.filter((a) => !vus.has(a.id) && vus.add(a.id));
  return { articles: arts, depuisFil: true };
}

/**
 * Cherche un article : la dernière édition, puis le fil (articles gardés 30 jours), puis les éditions récentes
 * (d'abord celles du même jour). `{ article, edition }` (`edition` null si l'article vient du fil), ou null.
 */
export async function article(id) {
  const ed = await derniereEdition();
  const trouve = (e) => [...liste(e.presidentielle), ...liste(e.monde)].find((a) => a && a.id === id);
  let a = trouve(ed);
  if (a) return { article: a, edition: ed };
  const fl = await filLu();
  if (fl && fl.parId.has(id)) return { article: fl.parId.get(id), edition: null };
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
