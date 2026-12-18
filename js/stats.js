// Statistiques anonymes (docs/contrat-editions.md, « Statistiques anonymes »).
// Le navigateur compte lui-même, dans localStorage (aucun cookie), les ouvertures d'écran du jour par onglet et les jours
// où le site a servi (heure de Paris). Une fois par jour au plus, à la première ouverture du jour suivant, il envoie le
// bilan de la veille (POST <serveur>/stat), puis l'efface. Aucun identifiant, aucune empreinte : le bilan ne contient
// que la date, la source, la version, les compteurs, `jours_semaine` et `premiere_fois`.
// Hors ligne : le bilan attend et repart à une ouverture suivante, 7 jours au plus, puis il est abandonné.
// Refus (interrupteur de #/notifications) : plus rien n'est compté ni envoyé, les compteurs sont effacés.
import { ADRESSE_NOTIFICATIONS, VERSION_SITE } from './config.js';

/** Liste fermée des onglets (contrat). */
export const ONGLETS_STATS = Object.freeze(['accueil', 'essentiel', 'candidats', 'fiche', 'comparateur', 'boussole', 'echiquier',
  'quiz', 'actu', 'article', 'monde', 'positif', 'dossier', 'calendrier', 'mes_candidats', 'lexique', 'verifications',
  'sondages', 'reglages', 'installer']);
const MAX_COMPTE = 500;
const GARDE_JOURS = 7;

const CLE = 'actu.stats'; // { jour, onglets, jours_semaine, semaine, jours, attente: [bilans] }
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

/** Nombre de jours de `a` à `b` (b - a). */
export const ecartJours = (a, b) => Math.round((enUTC(b) - enUTC(a)) / JOUR_MS);

const estJour = (j) => typeof j === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j);

// ---------- Compteur (stockage et horloge injectés : testés dans tests/stats.html) ----------

/**
 * `stockage` : localStorage ou équivalent ; `maintenant()` : Date ; `base` : adresse du serveur (vide : rien n'est compté
 * ni envoyé) ; `f` : fetch ; `version` : version du site ; `envoiPossible` : faux sur un test local (rien ne part).
 */
export function compteurStats({ stockage, maintenant = () => new Date(), base = ADRESSE_NOTIFICATIONS, f = (...a) => fetch(...a),
  version = VERSION_SITE, envoiPossible = true }) {
  const lire = () => {
    let e = null;
    try { e = JSON.parse(stockage.getItem(CLE) || 'null'); } catch { e = null; }
    if (!e || typeof e !== 'object') e = {};
    return {
      jour: estJour(e.jour) ? e.jour : null,
      onglets: e.onglets && typeof e.onglets === 'object' ? e.onglets : {},
      jours_semaine: Number.isInteger(e.jours_semaine) ? e.jours_semaine : null,
      semaine: estJour(e.semaine) ? e.semaine : null,
      jours: Number.isInteger(e.jours) ? e.jours : 0,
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
    if (e.jours_semaine >= 1 && e.jours_semaine <= 7) b.jours_semaine = e.jours_semaine;
    b.premiere_fois = !deja;
    return b;
  };

  /**
   * Passe au jour `j` : le jour précédent est clos (son bilan rejoint la file d'attente). Le premier jour d'usage d'une
   * nouvelle semaine retient le nombre de jours d'usage de la semaine précédente (`jours_semaine`), s'il y en a eu.
   */
  const passerAuJour = (e, j) => {
    if (e.jour === j) return e;
    if (e.jour && e.jour < j) {
      const b = bilan(e);
      if (b) e.attente = [...e.attente.filter((x) => x.jour !== b.jour), b];
    }
    e.jour = j;
    e.onglets = {};
    e.jours_semaine = null;
    return e;
  };

  const c = {
    actif,
    /** Une ouverture d'écran. `onglet` : une clé de ONGLETS_STATS (sinon rien). */
    compter(onglet) {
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
      }
      e.onglets[onglet] = Math.min(MAX_COMPTE, (Number(e.onglets[onglet]) || 0) + 1);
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
      : { actif: () => false, compter: () => false, enAttente: () => [], envoyer: async () => 0, regler() {}, accepte: () => false };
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

/** Une ouverture d'écran ; le premier écran d'un nouveau jour fait partir le bilan de la veille. */
export function compterEcran(onglet) {
  const s = statsSite();
  if (s.compter(onglet)) envoyerPlusTard();
}

let prevu = false;
/** Envoi au calme (après l'affichage), une seule fois à la fois. */
export function envoyerPlusTard() {
  if (prevu) return;
  prevu = true;
  const auCalme = window.requestIdleCallback || ((fn) => setTimeout(fn, 2000));
  auCalme(() => { statsSite().envoyer().catch(() => 0).finally(() => { prevu = false; }); });
}
