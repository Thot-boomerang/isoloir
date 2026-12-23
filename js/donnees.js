// Accès aux données du dépôt public (format : docs/contrat-editions.md).
import { SOURCE_DONNEES, REPLI_EXEMPLES } from './config.js';
import { idValide, liste } from './outils.js';

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const base = local && new URLSearchParams(location.search).has('exemples') ? REPLI_EXEMPLES : SOURCE_DONNEES;
// Test local seulement : « ?essai » lit le comparateur d'essai de web/tests/donnees/ (30 + 20 questions du test, avec
// l'aide « ? » et les notes d'axes), des profils d'essai et la fiche d'un candidat avec une « Histoire du parti » d'essai,
// le reste venant des vraies données. Ignoré hors de localhost. Fichiers fabriqués par tests/donnees/fabriquer-essai.py.
const ID_CANDIDAT_ESSAI = 'jean-luc-melenchon';
const surcharges = local && new URLSearchParams(location.search).has('essai')
  ? { 'candidats/comparateur.json': 'tests/donnees/comparateur-essai.json', 'candidats/profils.json': 'tests/donnees/profils-essai.json',
    [`candidats/${ID_CANDIDAT_ESSAI}.json`]: 'tests/donnees/candidat-essai.json' } : {};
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
    r = await fetch(surcharges[chemin] || base + chemin);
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
 * Cherche un article : la dernière édition, puis le fil (les 10 plus récents par onglet), puis les éditions récentes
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
/** Profils du test (contrat, 19/12/2026) : facultatif ; absent, le résultat n'a pas de bloc profil. */
export const profils = () => json('candidats/profils.json');

/** Les `n` éditions récentes (la dernière comprise), plus récente d'abord ; une édition manquante est ignorée. */
export async function editionsRecentes(n) {
  const l = await latest();
  const chemins = [l.derniere_edition && l.derniere_edition.chemin, ...liste(l.editions_recentes).map((e) => e && e.chemin)]
    .filter((c, i, t) => cheminEditionValide(c) && t.indexOf(c) === i).slice(0, n);
  const eds = await Promise.all(chemins.map((c) => json(c).catch(() => null)));
  return eds.filter(Boolean);
}
// 22/12/2026 : les candidats qui ont retiré leur candidature ne sont plus montrés.
export const indexCandidats = () => json('candidats/index.json')
  .then((i) => ({ ...i, candidats: (Array.isArray(i && i.candidats) ? i.candidats : []).filter((c) => !c || c.statut !== 'retire') }));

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

// ---------- Grand format (contrat, 22/12/2026) : facultatif ; sans index, ni sous-onglet ni carte d'accueil ----------

/** Id d'un grand format : `AAAA-MM-JJ-gf-<slug>`, 59 caractères au plus. Vérifié avant de construire une adresse. */
export const idGrandFormat = (id) => typeof id === 'string' && id.length <= 59 && /^\d{4}-\d{2}-\d{2}-gf-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);

const MAX_GRANDS_FORMATS = 10;

/** grands-formats/index.json vérifié : les 10 derniers au plus, plus récent d'abord ; liste vide s'il est absent ou illisible. */
export function lireGrandsFormats(i) {
  if (!i || typeof i !== 'object' || i.schema_version !== 1) return [];
  const vus = new Set();
  return liste(i.articles)
    .filter((a) => typeof a === 'object' && idGrandFormat(a.id) && texteNonVide(a.titre) && !vus.has(a.id) && vus.add(a.id))
    .sort((x, y) => dateDe(y) - dateDe(x))
    .slice(0, MAX_GRANDS_FORMATS);
}

/** Les grands formats de l'index (jamais d'erreur). Le champ `chemin` n'est pas suivi : l'adresse vient de l'id vérifié. */
export const grandsFormatsLus = async () => lireGrandsFormats(await siPossible(json('grands-formats/index.json')));

export function grandFormat(id) {
  if (!idGrandFormat(id)) return Promise.reject(new Error('absent'));
  return json(`grands-formats/${id}.json`);
}

// ---------- Calendrier, mots expliqués, « Vrai ou faux ? » (contrat, 18/12/2026) ----------
// Trois fichiers facultatifs : absents ou illisibles, les écrans et cartes qui en dépendent sont cachés.

export const agenda = () => json('agenda.json');
export const glossaire = () => json('glossaire.json');
export const verifications = () => json('verifications.json');

const dateSeule = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const texteNonVide = (s) => typeof s === 'string' && s.trim() !== '';
const sourcesDe = (l) => liste(l).filter((s) => s && typeof s === 'object');

function tourLu(t) {
  if (!t || typeof t !== 'object' || !dateSeule(t.date)) return null;
  return { date: t.date, statut: t.statut === 'officiel' ? 'officiel' : 'prevu', sources: sourcesDe(t.sources) };
}

const TYPES_EVENEMENT = ['officiel', 'debat', 'campagne', 'parti'];

/** agenda.json vérifié : `{ premierTour, secondTour, evenements, mis_a_jour }`, ou null. Événements sans date ni titre ignorés, triés par date. */
export function lireAgenda(a) {
  if (!a || typeof a !== 'object' || a.schema_version !== 1) return null;
  const evenements = liste(a.evenements)
    .filter((e) => e && typeof e === 'object' && idValide(e.id) && dateSeule(e.date) && texteNonVide(e.titre))
    .map((e) => ({
      id: e.id, date: e.date, titre: e.titre,
      heure: typeof e.heure === 'string' && /^\d{2}:\d{2}$/.test(e.heure) ? e.heure : null,
      precision: ['jour', 'mois', 'a_confirmer'].includes(e.precision) ? e.precision : 'jour',
      type: TYPES_EVENEMENT.includes(e.type) ? e.type : 'campagne',
      texte: texteNonVide(e.texte) ? e.texte : null,
      candidats: liste(e.candidats).filter(idValide),
      sources: sourcesDe(e.sources),
    }))
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.heure || '') < (y.heure || '') ? -1 : 1));
  return { premierTour: tourLu(a.premier_tour), secondTour: tourLu(a.second_tour), evenements, mis_a_jour: a.mis_a_jour };
}

export const THEMES_GLOSSAIRE = ['institutions', 'election', 'economie', 'international', 'justice', 'medias'];

/** glossaire.json vérifié : liste de termes `{ id, terme, variantes, definition, exemple, theme, sources }`, ou null. */
export function lireGlossaire(g) {
  if (!g || typeof g !== 'object' || g.schema_version !== 1 || !Array.isArray(g.termes)) return null;
  const vus = new Set();
  return g.termes
    .filter((t) => t && typeof t === 'object' && texteNonVide(t.id) && texteNonVide(t.terme) && texteNonVide(t.definition) && !vus.has(t.id) && vus.add(t.id))
    .map((t) => ({
      id: t.id, terme: t.terme.trim(), definition: t.definition,
      variantes: liste(t.variantes).filter(texteNonVide),
      exemple: texteNonVide(t.exemple) ? t.exemple : null,
      theme: THEMES_GLOSSAIRE.includes(t.theme) ? t.theme : 'institutions',
      sources: sourcesDe(t.sources),
    }));
}

export const VERDICTS = ['vrai', 'plutot_vrai', 'trompeur', 'plutot_faux', 'faux', 'inverifiable'];

/** Genre d'une vérification (contrat, 18/12/2026) : absent ou vide = `declaration` ; inconnu = null (vérification ignorée). */
export function genreVerification(g) {
  if (g == null || (typeof g === 'string' && !g.trim())) return 'declaration';
  const c = typeof g === 'string' ? g.trim() : '';
  return c === 'declaration' || c === 'rumeur' ? c : null;
}

/**
 * verifications.json vérifié : liste plus récente d'abord, ou null (comme l'app 1.12).
 * Gardée : id valide, genre connu, verdict connu et son texte (citation d'une déclaration, affirmation d'une rumeur).
 * `rubrique` absente ou inconnue = `presidentielle` ; une déclaration est toujours `presidentielle`.
 */
export function lireVerifications(v) {
  if (!v || typeof v !== 'object' || v.schema_version !== 1 || !Array.isArray(v.verifications)) return null;
  const vus = new Set();
  return v.verifications
    .filter((x) => {
      if (!x || typeof x !== 'object' || !idValide(x.id) || !VERDICTS.includes(x.verdict)) return false;
      const genre = genreVerification(x.genre);
      if (!genre || !texteNonVide(genre === 'rumeur' ? x.affirmation : x.citation)) return false;
      return !vus.has(x.id) && vus.add(x.id);
    })
    .map((x) => {
      const genre = genreVerification(x.genre);
      const rumeur = genre === 'rumeur';
      return {
        id: x.id, genre, verdict: x.verdict,
        rubrique: !rumeur || typeof x.rubrique !== 'string' || x.rubrique.trim() !== 'monde' ? 'presidentielle' : 'monde',
        citation: !rumeur ? x.citation.trim() : null,
        affirmation: rumeur ? x.affirmation.trim() : null,
        circule_sur: rumeur && texteNonVide(x.circule_sur) ? x.circule_sur.trim() : null,
        vue_le: rumeur && dateSeule(x.vue_le) ? x.vue_le : null,
        date: dateSeule(x.date) ? x.date : null,
        candidat: idValide(x.candidat) ? x.candidat : null,
        dite_le: !rumeur && dateSeule(x.dite_le) ? x.dite_le : null,
        contexte: !rumeur && texteNonVide(x.contexte) ? x.contexte : null,
        source_citation: !rumeur && x.source_citation && typeof x.source_citation === 'object' ? x.source_citation : null,
        en_bref: texteNonVide(x.en_bref) ? x.en_bref : null,
        explication: texteNonVide(x.explication) ? x.explication : null,
        sources: sourcesDe(x.sources),
      };
    })
    .sort((a, b) => ((b.date || '') > (a.date || '') ? 1 : (b.date || '') < (a.date || '') ? -1 : 0));
}

/** Le texte vérifié : l'affirmation d'une rumeur, ou la citation d'une déclaration. */
export const texteVerifie = (v) => (v && v.genre === 'rumeur' ? v.affirmation : v && v.citation) || '';

/** Filtres de l'onglet Vrai/Faux (contrat : Tout, Rumeurs, Déclarations, Présidentielle, Monde). */
export const FILTRES_VRAI_FAUX = [
  { id: 'tout', libelle: 'Tout', garde: () => true },
  { id: 'rumeurs', libelle: 'Rumeurs', garde: (v) => v.genre === 'rumeur' },
  { id: 'declarations', libelle: 'Déclarations', garde: (v) => v.genre === 'declaration' },
  { id: 'presidentielle', libelle: 'Présidentielle', garde: (v) => v.rubrique === 'presidentielle' },
  { id: 'monde', libelle: 'Monde', garde: (v) => v.rubrique === 'monde' },
];

// Pastille « Nouveau » de l'onglet Vrai/Faux : id de la dernière vérification vue (navigateur seulement).
const CLE_VU_VRAI_FAUX = 'actu.vraifaux.vu';
export function derniereVerificationVue() {
  try { return localStorage.getItem(CLE_VU_VRAI_FAUX); } catch { return null; }
}
export function noterVerificationVue(id) {
  if (!id) return;
  try { localStorage.setItem(CLE_VU_VRAI_FAUX, id); } catch { /* stockage bloqué : la pastille reste */ }
}
/** Vrai si une vérification existe et que la plus récente n'a pas encore été vue. */
export const aDuNouveauVraiFaux = (verifs, vue) => !!(verifs && verifs.length && verifs[0].id !== vue);

/** Les trois fichiers lus et vérifiés, ou null s'ils manquent (jamais d'erreur). */
export const agendaLu = async () => lireAgenda(await siPossible(agenda()));
export const glossaireLu = async () => lireGlossaire(await siPossible(glossaire()));
export const verificationsLues = async () => lireVerifications(await siPossible(verifications()));
