// Calendrier de la campagne (contrat, « agenda.json ») : compte à rebours sur l'accueil Présidentielle,
// page #/agenda avec « À venir » par mois, puis « Passé » replié. Sans agenda.json, tout reste caché
// (la page dit que le calendrier arrive bientôt).
import { h, icone, liste, sourceMini } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide } from './composants.js';

export const TYPES = {
  officiel: 'Étape officielle', debat: 'Débat', campagne: 'Campagne', parti: 'Vie des partis',
};
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

// ---------- Fonctions pures (testées dans tests/nouveautes.html) ----------

/** Le jour de Paris d'un instant, `AAAA-MM-JJ`. */
export function jourParis(maintenant = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  return f.format(maintenant);
}

const utc = (j) => { const [a, m, d] = j.split('-').map(Number); return Date.UTC(a, m - 1, d); };
/** Nombre de jours de `de` à `a` (dates `AAAA-MM-JJ`). */
export const joursEntre = (de, a) => Math.round((utc(a) - utc(de)) / 86400000);

/**
 * Compte à rebours : le premier tour tant qu'il n'est pas passé, puis le second tour ; null sans date ou après l'élection.
 * `{ tour: 'premier' | 'second', jours, date, statut: 'officiel' | 'prevu', sources }`.
 */
export function compteARebours(ag, maintenant = new Date()) {
  if (!ag) return null;
  const auj = jourParis(maintenant);
  for (const [tour, t] of [['premier', ag.premierTour], ['second', ag.secondTour]]) {
    if (!t) continue;
    const jours = joursEntre(auj, t.date);
    if (jours >= 0) return { tour, jours, date: t.date, statut: t.statut, sources: t.sources };
  }
  return null;
}

/** « J-114 », « J-1 », « Aujourd'hui ». */
export const libelleJours = (j) => (j === 0 ? 'Aujourd’hui' : `J-${j}`);

/** « dimanche 11 avril 2027 » (date `AAAA-MM-JJ`). */
export function dateLongue(j, avecJour = true) {
  const [a, m, d] = j.split('-').map(Number);
  const jour = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return `${avecJour ? ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][jour] + ' ' : ''}${d === 1 ? '1er' : d} ${MOIS_LONGS[m - 1]} ${a}`;
}

/** Un événement est-il à venir ? (précision « mois » : tout le mois en cours compte encore). */
export function aVenir(e, auj) {
  if (e.precision === 'mois') return e.date.slice(0, 7) >= auj.slice(0, 7);
  return e.date >= auj;
}

/** Coupe le calendrier : `{ aVenir: [...], passes: [...] }` (passés du plus récent au plus ancien). */
export function separer(evenements, maintenant = new Date()) {
  const auj = jourParis(maintenant);
  const l = liste(evenements);
  return { aVenir: l.filter((e) => aVenir(e, auj)), passes: l.filter((e) => !aVenir(e, auj)).reverse() };
}

/** Regroupe par mois, dans l'ordre reçu : `[[« Janvier 2027 », [...]], …]`. */
export function parMois(evenements) {
  const groupes = [];
  for (const e of evenements) {
    const [a, m] = e.date.split('-').map(Number);
    const cle = `${MOIS_LONGS[m - 1].replace(/^./, (c) => c.toUpperCase())} ${a}`;
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier[0] === cle) dernier[1].push(e); else groupes.push([cle, [e]]);
  }
  return groupes;
}

// ---------- Accueil : carte du compte à rebours ----------

/** Carte « J-xx avant le premier tour » (rien sans date). `ag` : agenda lu (lireAgenda). */
export function carteCompteARebours(ag, maintenant = new Date()) {
  const c = compteARebours(ag, maintenant);
  if (!c) return null;
  const auj = jourParis(maintenant);
  const prochain = ag.evenements.find((e) => aVenir(e, auj) && e.date !== c.date);
  return h('a', { class: 'carte-compte', href: '#/agenda' },
    h('span', { class: 'compte-jours' + (c.jours === 0 ? ' jour-j' : '') }, libelleJours(c.jours)),
    h('span', { class: 'compte-texte' },
      h('strong', null, c.jours === 0 ? `${c.tour === 'premier' ? 'Premier' : 'Second'} tour de la présidentielle` : `avant le ${c.tour} tour`),
      h('span', { class: 'compte-date' }, dateLongue(c.date).replace(/^./, (x) => x.toUpperCase())),
      c.statut === 'prevu' ? h('span', { class: 'compte-prevu' }, 'date prévue, pas encore officielle') : null,
      h('span', { class: 'compte-prochain' }, prochain ? ['Prochain rendez-vous : ', prochain.titre] : 'Voir le calendrier de la campagne')),
    icone('suite', 22));
}

// ---------- Page #/agenda ----------

/** `maintenant` : remplaçable dans les tests (sinon, l'heure de l'appareil). */
export async function vueAgenda(maintenant = new Date()) {
  const [ag, index] = await Promise.all([D.agendaLu(), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const parId = new Map(liste(index.candidats).filter((c) => c && c.id).map((c) => [c.id, c]));
  const page = h('div', { class: 'page page-agenda' }, barreRetour('Calendrier', 'accueil'));
  const contenu = h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Calendrier de la campagne'));
  page.appendChild(contenu);
  if (!ag) {
    contenu.appendChild(vide('Le calendrier de la campagne arrive bientôt : les dates officielles, les débats et les grands rendez-vous.'));
    return page;
  }
  const c = compteARebours(ag, maintenant);
  const { aVenir: futurs, passes } = separer(ag.evenements, maintenant);
  contenu.append(...[
    c ? blocTours(ag, c) : h('p', { class: 'aide' }, 'La date du premier tour n’est pas encore annoncée.'),
    h('section', { class: 'bloc', id: 'a-venir' },
      h('h2', { class: 'bloc-titre' }, 'À venir'),
      futurs.length ? parMois(futurs).map(([mois, l]) => groupeMois(mois, l, parId)) : vide('Aucun rendez-vous à venir pour l’instant.')),
    passes.length ? h('details', { class: 'bloc agenda-passe' },
      h('summary', null, h('span', { class: 'bloc-titre' }, 'Passé'), h('span', { class: 'puce-nb' }, String(passes.length)),
        h('span', { class: 'essentiel-chevron', 'aria-hidden': 'true' }, icone('suite', 18))),
      parMois(passes).map(([mois, l]) => groupeMois(mois, l, parId))) : null,
    h('p', { class: 'aide agenda-note' }, 'Les meetings ne sont listés que s’ils sont marquants (lancement de campagne, présentation de programme, grand meeting national), avec le même seuil pour tous.'),
  ].filter(Boolean));
  return page;
}

function blocTours(ag, c) {
  const ligne = (nom, t) => (t ? h('p', { class: 'tours-ligne' }, h('strong', null, nom), ' : ', dateLongue(t.date),
    t.statut === 'prevu' ? h('span', { class: 'tours-prevu' }, ' (date prévue, pas encore officielle)') : null) : null);
  const src = [...liste(ag.premierTour && ag.premierTour.sources), ...liste(ag.secondTour && ag.secondTour.sources)][0];
  return h('div', { class: 'carte-tours' },
    h('p', { class: 'compte-jours' + (c.jours === 0 ? ' jour-j' : '') }, libelleJours(c.jours)),
    h('p', { class: 'tours-avant' }, c.jours === 0 ? `C’est le jour du ${c.tour} tour` : `avant le ${c.tour} tour`),
    ligne('Premier tour', ag.premierTour), ligne('Second tour', ag.secondTour),
    src ? sourceMini(src) : null);
}

function groupeMois(mois, evenements, parId) {
  return h('section', { class: 'agenda-mois' },
    h('h3', { class: 'agenda-mois-titre' }, mois),
    h('ol', { class: 'agenda-liste' }, evenements.map((e) => h('li', null, carteEvenement(e, parId)))));
}

function carteEvenement(e, parId) {
  const [a, m, d] = e.date.split('-').map(Number);
  const jour = JOURS_COURTS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
  const candidats = e.candidats.map((id) => parId.get(id)).filter(Boolean);
  const heure = e.heure ? e.heure.replace(/^0?(\d+):(\d{2})$/, (_, hh, mm) => `${hh} h${mm === '00' ? '' : ' ' + mm}`) : null;
  return h('article', { class: `evenement type-${e.type}` },
    e.precision === 'mois'
      ? h('p', { class: 'evenement-date mois', 'aria-label': `Courant ${MOIS_LONGS[m - 1]} ${a}` }, h('span', { class: 'evenement-jour-sem' }, 'mois de'), h('span', { class: 'evenement-mois' }, MOIS_COURTS[m - 1]))
      : h('p', { class: 'evenement-date', 'aria-label': dateLongue(e.date) }, h('span', { class: 'evenement-jour-sem' }, jour), h('span', { class: 'evenement-num' }, String(d))),
    h('div', { class: 'evenement-corps' },
      h('p', { class: 'evenement-tete' }, h('span', { class: `badge-type type-${e.type}` }, TYPES[e.type]),
        heure ? h('span', { class: 'evenement-heure' }, heure) : null),
      h('h4', { class: 'evenement-titre' }, e.titre, e.precision === 'a_confirmer' ? h('span', { class: 'a-confirmer' }, ' (à confirmer)') : null),
      e.texte ? h('p', { class: 'evenement-texte' }, e.texte) : null,
      candidats.length ? h('div', { class: 'rang-bulles evenement-candidats' }, candidats.map((x) => bulle(x, { taille: 'mini' }))) : null,
      e.sources.map((s) => sourceMini(s))));
}
