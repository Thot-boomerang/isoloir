// Statistiques anonymes (docs/contrat-editions.md, « Statistiques anonymes »).
// Le navigateur compte lui-même, dans localStorage (aucun cookie), les ouvertures d'écran du jour par onglet et les jours
// où le site a servi (heure de Paris). Une fois par jour au plus, à la première ouverture du jour suivant, il envoie le
// bilan de la veille (POST <serveur>/stat), puis l'efface. Aucun identifiant, aucune empreinte : le bilan ne contient
// que la date, la source, la version, les compteurs, `ouvertures`, `jours_semaine`, `jours_mois` et `premiere_fois`.
// `ouvertures` (connexions) : chargement de la page, ou retour sur l'onglet après au moins 30 minutes caché.
// Hors ligne : le bilan attend et repart à une ouverture suivante, 7 jours au plus, puis il est abandonné.
// Refus (interrupteur de #/notifications) : plus rien n'est compté ni envoyé, les compteurs sont effacés.
import { ADRESSE_NOTIFICATIONS, VERSION_SITE } from './config.js';

/** Liste fermée des onglets (contrat). */
export const ONGLETS_STATS = Object.freeze(['accueil', 'essentiel', 'candidats', 'fiche', 'comparateur', 'boussole', 'echiquier',
  'quiz', 'actu', 'article', 'monde', 'positif', 'dossier', 'calendrier', 'mes_candidats', 'lexique', 'verifications',
  'sondages', 'reglages', 'installer', 'test_rapide', 'test_approfondi']);
const MAX_COMPTE = 500;
const MAX_OUVERTURES = 200;
const GARDE_JOURS = 7;
/** Une connexion de plus quand on revient sur l'onglet après au moins 30 minutes (contrat, `ouvertures`). */
export const DELAI_CONNEXION = 30 * 60 * 1000;

// { jour, onglets, ouvertures, jours_semaine, semaine, jours, jours_mois, mois, jours_du_mois, attente: [bilans] }
const CLE = 'actu.stats';
const CLE_COUPE = 'actu.stats.coupe'; // '1' : statistiques refusées
const CLE_DEJA = 'actu.stats.deja'; // '1' : un premier bilan a déjà été préparé (premiere_fois: false ensuite)

// ---------- Dates (heure de Paris) ----------

const FORMAT_PARIS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

/** « AAAA-MM-JJ » du jour à Paris pour l'instant donné. */
export function jourParis(instant = new Date()) {
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(instant).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const enUTC = (jour) => Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10));
const versJour = (ms) => new Date(ms).toISOString().slice(0, 10);
const JOUR_MS = 86400000;

/** Lundi de la semaine (lundi à dimanche) d'une date « AAAA-MM-JJ ». */
export function lundi(jour) {
  const t = enUTC(jour);
  return versJour(t - ((new Date(t).getUTCDay() + 6) % 7) * JOUR_MS);
}

/** Mois précédent d'un mois « AAAA-MM » (« 2027-01 » → « 2026-12 »). */
export function moisPrecedent(mois) {
  const a = +mois.slice(0, 4); const m = +mois.slice(5, 7);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

/** Nombre de jours de `a` à `b` (b - a). */
export const ecartJours = (a, b) => Math.round((enUTC(b) - enUTC(a)) / JOUR_MS);

const estJour = (j) => typeof j === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j);
const estMois = (m) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m);

// ---------- Compteur (stockage et horloge injectés : testés dans tests/stats.html) ----------

/**
 * `stockage` : localStorage ou équivalent ; `maintenant()` : Date ; `base` : adresse du serveur (vide : rien n'est compté
 * ni envoyé) ; `f` : fetch ; `version` : version du site ; `envoiPossible` : faux sur un test local (rien ne part).
 */
// Articles lus (22/12/2026) : 10 ids au plus par bilan, 50 lectures au plus par id (limites du serveur).
const MAX_ARTICLES = 10;
const MAX_LECTURES = 50;
const RE_ARTICLE = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,48}$/;
/** Les 10 articles les plus lus du jour, au format du serveur ; null s'il n'y en a pas. */
export function articlesDuBilan(a) {
  const liste = Object.entries(a || {})
    .filter(([id, n]) => RE_ARTICLE.test(id) && Number.isInteger(n) && n > 0)
    .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
    .slice(0, MAX_ARTICLES)
    .map(([id, n]) => [id, Math.min(n, MAX_LECTURES)]);
  return liste.length ? Object.fromEntries(liste) : null;
}

export function compteurStats({ stockage, maintenant = () => new Date(), base = ADRESSE_NOTIFICATIONS, f = (...a) => fetch(...a),
  version = VERSION_SITE, envoiPossible = true }) {
  const lire = () => {
    let e = null;
    try { e = JSON.parse(stockage.getItem(CLE) || 'null'); } catch { e = null; }
    if (!e || typeof e !== 'object') e = {};
    return {
      jour: estJour(e.jour) ? e.jour : null,
      onglets: e.onglets && typeof e.onglets === 'object' ? e.onglets : {},
      // Articles ouverts ce jour (site v33) : id → nombre d'ouvertures.
      articles: e.articles && typeof e.articles === 'object' && !Array.isArray(e.articles) ? e.articles : {},
      // Absent (jour commencé avant le site v21) : pas de champ `ouvertures` dans son bilan.
      ouvertures: Number.isInteger(e.ouvertures) ? e.ouvertures : null,
      jours_semaine: Number.isInteger(e.jours_semaine) ? e.jours_semaine : null,
      semaine: estJour(e.semaine) ? e.semaine : null,
      jours: Number.isInteger(e.jours) ? e.jours : 0,
      jours_mois: Number.isInteger(e.jours_mois) ? e.jours_mois : null,
      mois: estMois(e.mois) ? e.mois : null,
      jours_du_mois: Number.isInteger(e.jours_du_mois) ? e.jours_du_mois : 0,
      attente: Array.isArray(e.attente) ? e.attente.filter((b) => b && estJour(b.jour)) : [],
    };
  };
  const ecrire = (e) => { try { stockage.setItem(CLE, JSON.stringify(e)); } catch { /* stockage plein ou indisponible */ } };
  const coupe = () => { try { return stockage.getItem(CLE_COUPE) === '1'; } catch { return true; } };
  const actif = () => Boolean(base) && !coupe();

  /** Bilan d'un jour terminé : seulement les clés connues, entiers de 0 à 500. */
  const bilan = (e) => {
    const onglets = {};
    for (const k of ONGLETS_STATS) {
      const n = Math.min(MAX_COMPTE, Math.max(0, Math.floor(Number(e.onglets[k]) || 0)));
      if (n > 0) onglets[k] = n;
    }
    if (!Object.keys(onglets).length) return null; // jour sans usage : rien
    let deja = true;
    try { deja = stockage.getItem(CLE_DEJA) === '1'; stockage.setItem(CLE_DEJA, '1'); } catch { deja = true; }
    const b = { jour: e.jour, source: 'site', version: String(version).slice(0, 12), onglets };
    if (e.ouvertures !== null) b.ouvertures = Math.min(MAX_OUVERTURES, Math.max(0, e.ouvertures));
    if (e.jours_semaine >= 1 && e.jours_semaine <= 7) b.jours_semaine = e.jours_semaine;
    if (e.jours_mois >= 1 && e.jours_mois <= 31) b.jours_mois = e.jours_mois;
    b.premiere_fois = !deja;
    const lus = articlesDuBilan(e.articles);
    if (lus) b.articles = lus;
    return b;
  };

  /**
   * Passe au jour `j` : le jour précédent est clos (son bilan rejoint la file d'attente). Le premier jour d'usage d'une
   * nouvelle semaine retient le nombre de jours d'usage de la semaine précédente (`jours_semaine`), s'il y en a eu ;
   * de même, le premier jour d'usage d'un nouveau mois retient ceux du mois précédent (`jours_mois`).
   */
  const passerAuJour = (e, j) => {
    if (e.jour === j) return e;
    if (e.jour && e.jour < j) {
      const b = bilan(e);
      if (b) e.attente = [...e.attente.filter((x) => x.jour !== b.jour), b];
    }
    e.jour = j;
    e.onglets = {};
    e.articles = {};
    e.ouvertures = 0;
    e.jours_semaine = null;
    e.jours_mois = null;
    return e;
  };

  const c = {
    actif,
    /** Une ouverture d'écran. `onglet` : une clé de ONGLETS_STATS (sinon rien) ; `article` : id de l'article ouvert. */
    compter(onglet, article = null) {
      if (!actif() || !ONGLETS_STATS.includes(onglet)) return false;
      const j = jourParis(maintenant());
      const e = passerAuJour(lire(), j);
      if (!Object.keys(e.onglets).length) {
        // Premier écran du jour : un jour d'usage de plus dans la semaine.
        const s = lundi(j);
        if (e.semaine !== s) {
          if (e.semaine && ecartJours(e.semaine, s) === 7 && e.jours > 0) e.jours_semaine = Math.min(7, e.jours);
          e.semaine = s;
          e.jours = 0;
        }
        e.jours += 1;
        // Et un jour d'usage de plus dans le mois (heure de Paris).
        const m = j.slice(0, 7);
        if (e.mois !== m) {
          if (e.mois && e.mois === moisPrecedent(m) && e.jours_du_mois > 0) e.jours_mois = Math.min(31, e.jours_du_mois);
          e.mois = m;
          e.jours_du_mois = 0;
        }
        e.jours_du_mois += 1;
      }
      e.onglets[onglet] = Math.min(MAX_COMPTE, (Number(e.onglets[onglet]) || 0) + 1);
      if (onglet === 'article' && typeof article === 'string' && RE_ARTICLE.test(article) &&
        (article in e.articles || Object.keys(e.articles).length < 50)) {
        e.articles[article] = Math.min(MAX_LECTURES, (Number(e.articles[article]) || 0) + 1);
      }
      ecrire(e);
      return true;
    },
    /** Une connexion (`ouvertures`) : chargement de la page, ou retour sur l'onglet après au moins 30 minutes. */
    connexion() {
      if (!actif()) return false;
      const e = passerAuJour(lire(), jourParis(maintenant()));
      e.ouvertures = Math.min(MAX_OUVERTURES, (e.ouvertures || 0) + 1);
      ecrire(e);
      return true;
    },
    /** Bilans prêts à partir (la veille ou jusqu'à 7 jours avant) ; les plus vieux sont abandonnés. */
    enAttente() {
      if (!actif()) return [];
      const j = jourParis(maintenant());
      const e = passerAuJour(lire(), j);
      e.attente = e.attente.filter((b) => b.jour < j && ecartJours(b.jour, j) <= GARDE_JOURS);
      ecrire(e);
      return e.attente;
    },
    /**
     * Envoie les bilans en attente. Chacun est retiré de la file avant l'envoi (deux onglets du navigateur ouverts
     * n'envoient pas deux fois le même), et remis si l'envoi échoue faute de réseau ou si le serveur est indisponible.
     * Un refus du serveur (400) n'est pas renvoyé. Renvoie le nombre de bilans reçus par le serveur.
     */
    async envoyer() {
      if (!envoiPossible || !actif()) return 0;
      const bilans = c.enAttente();
      if (!bilans.length) return 0;
      const e = lire();
      e.attente = [];
      ecrire(e);
      let recus = 0;
      const garder = [];
      for (const b of bilans) {
        try {
          const r = await f(`${String(base).replace(/\/+$/, '')}/stat`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
            credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
          });
          if (r.ok) recus += 1;
          else if (r.status >= 500 || r.status === 429) garder.push(b);
        } catch { garder.push(b); }
      }
      if (garder.length && actif()) {
        const apres = lire();
        apres.attente = [...garder, ...apres.attente.filter((x) => !garder.some((g) => g.jour === x.jour))];
        ecrire(apres);
      }
      return recus;
    },
    /** Refus ou accord (interrupteur). Refus : compteurs et bilans en attente effacés. */
    regler(oui) {
      try {
        if (oui) stockage.removeItem(CLE_COUPE);
        else { stockage.setItem(CLE_COUPE, '1'); stockage.removeItem(CLE); }
      } catch { /* stockage indisponible */ }
    },
    accepte: () => !coupe(),
  };
  return c;
}

// ---------- Branchement sur le navigateur ----------

let instance = null;
/** Compteur du site. Les envois ne partent que du site publié (https), jamais d'un test local. */
export function statsSite() {
  if (!instance) {
    let stockage = null;
    try { stockage = window.localStorage; } catch { stockage = null; }
    instance = stockage
      ? compteurStats({ stockage, envoiPossible: location.protocol === 'https:' })
      : { actif: () => false, compter: () => false, connexion: () => false, enAttente: () => [], envoyer: async () => 0, regler() {}, accepte: () => false };
  }
  return instance;
}

/**
 * Note, avant tout autre lecture, si ce navigateur avait déjà ouvert le site avant l'arrivée des statistiques :
 * son premier bilan ne compte alors pas comme une première visite. `visitePrecedente` : 0 si jamais venu.
 */
export function noterAncienVisiteur(visitePrecedente, stockage = localStorage) {
  try {
    if (stockage.getItem(CLE) === null && stockage.getItem(CLE_DEJA) === null && visitePrecedente > 0) stockage.setItem(CLE_DEJA, '1');
  } catch { /* rien */ }
}

/**
 * Un test terminé (`niveau` : 'rapide' ou 'approfondi') : compté une seule fois par navigateur, la première fois que
 * son résultat s'affiche. Rien n'est compté si les statistiques sont refusées.
 */
export function compterTestTermine(niveau, stockage = localStorage) {
  try {
    const cle = `actu.stats.test.${niveau}`;
    if (stockage.getItem(cle) === '1' || !statsSite().actif()) return;
    if (statsSite().compter(`test_${niveau}`)) { stockage.setItem(cle, '1'); envoyerPlusTard(); }
  } catch { /* rien */ }
  if (niveau === 'rapide') signalerTestTermine(stockage);
}

// ---------- Compteur public des tests terminés (le vrai nombre) ----------

/** En dessous, le compteur n'est pas affiché. */
export const SEUIL_COMPTEUR = 50;
const CLE_COMPTEUR = 'actu.compteur.test';

/** +1 au compteur public, une seule fois par navigateur (site publié seulement, statistiques acceptées). */
function signalerTestTermine(stockage) {
  try {
    if (location.protocol !== 'https:' || stockage.getItem(CLE_COMPTEUR) === '1' || !statsSite().actif()) return;
    stockage.setItem(CLE_COMPTEUR, '1');
    fetch(`${ADRESSE_NOTIFICATIONS}/test-termine`, { method: 'POST', keepalive: true })
      .then((r) => { if (!r.ok) stockage.removeItem(CLE_COMPTEUR); })
      .catch(() => { try { stockage.removeItem(CLE_COMPTEUR); } catch { /* rien */ } });
  } catch { /* rien */ }
}

let lecture = null;
/** Nombre de tests terminés (null si inconnu), lu une fois par chargement de page. */
export function compteurTests() {
  if (!lecture) {
    lecture = fetch(`${ADRESSE_NOTIFICATIONS}/compteur`).then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && Number.isInteger(j.tests) ? j.tests : null)).catch(() => null);
  }
  return lecture;
}

/** « 1 234 personnes ont déjà fait le test », dès SEUIL_COMPTEUR (sinon null). */
export function texteCompteur(n) {
  return n >= SEUIL_COMPTEUR ? `${n.toLocaleString('fr-FR')} personnes ont déjà fait le test` : null;
}

/** Une ouverture d'écran ; le premier écran d'un nouveau jour fait partir le bilan de la veille. */
export function compterEcran(onglet, article = null) {
  const s = statsSite();
  if (s.compter(onglet, article)) envoyerPlusTard();
}

let prevu = false;
/** Envoi au calme (après l'affichage), une seule fois à la fois. */
export function envoyerPlusTard() {
  if (prevu) return;
  prevu = true;
  const auCalme = window.requestIdleCallback || ((fn) => setTimeout(fn, 2000));
  auCalme(() => { statsSite().envoyer().catch(() => 0).finally(() => { prevu = false; }); });
}

/**
 * Règle des connexions du site (contrat, `ouvertures`) : une au chargement de la page, puis une à chaque retour sur
 * l'onglet resté caché au moins 30 minutes. `surConnexion(raison)` : 'chargement' ou 'retour'. Horloge injectée (tests).
 */
export function regleConnexions({ maintenant = () => Date.now(), surConnexion, delai = DELAI_CONNEXION }) {
  let cacheDepuis = null;
  return {
    chargement() { surConnexion('chargement'); },
    cache() { if (cacheDepuis === null) cacheDepuis = maintenant(); },
    visible() {
      const retour = cacheDepuis !== null && maintenant() - cacheDepuis >= delai;
      cacheDepuis = null;
      if (retour) surConnexion('retour');
      return retour;
    },
  };
}

let suivi = false;
/**
 * Compte les connexions de cette page (une seule fois par page). `ongletCourant()` : l'onglet affiché ; au retour après
 * 30 minutes, l'écran revu compte aussi comme une ouverture d'écran (le jour a donc bien servi, même après minuit).
 */
export function suivreConnexions(ongletCourant) {
  if (suivi || typeof document === 'undefined') return;
  suivi = true;
  const r = regleConnexions({
    surConnexion: (raison) => {
      const s = statsSite();
      s.connexion();
      if (raison === 'retour') compterEcran(ongletCourant());
    },
  });
  r.chargement();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') r.cache(); else r.visible();
  });
}
