// Suivre ses candidats (contrat, « Suivre ses candidats ») : une étoile sur la fiche et dans la liste.
// Gardé dans le navigateur (`actu.suivis`), jamais envoyé. L'écran #/mes-candidats montre ce qui est nouveau pour chacun
// depuis la dernière visite de cet écran, en comparant ce que le site reçoit à ce qu'il avait vu (`actu.suivis.vu`) :
// un article dont `candidats` contient son id, un nouveau sondage (id inconnu) où il figure, un changement de sa fiche
// (`mis_a_jour` : nouvelle casserole, proposition, vote ou position), une nouvelle vérification ou un nouvel événement
// du calendrier qui le concerne.
import { h, icone, liste, dateCourte, dateCarte, dateDuJour, idValide } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';
import { separer } from './agenda.js';

const CLE = 'actu.suivis';
const CLE_VU = 'actu.suivis.vu';
const MAX_SUIVIS = 30;

// ---------- Stockage ----------

const stock = () => { try { return localStorage; } catch { return null; } };

export function lireSuivis(s = stock()) {
  try { return liste(JSON.parse(s.getItem(CLE) || '[]')).filter(idValide).slice(0, MAX_SUIVIS); } catch { return []; }
}
export const estSuivi = (id, s = stock()) => lireSuivis(s).includes(id);

/** Ajoute ou retire un candidat ; renvoie la nouvelle liste. */
export function basculerSuivi(id, s = stock()) {
  const l = lireSuivis(s);
  const n = l.includes(id) ? l.filter((x) => x !== id) : [...l, id].slice(0, MAX_SUIVIS);
  try {
    s.setItem(CLE, JSON.stringify(n));
    if (!n.includes(id)) { // on oublie ce qu'on avait vu pour lui
      const vu = lireVu(s);
      delete vu[id];
      s.setItem(CLE_VU, JSON.stringify(vu));
    }
  } catch { /* stockage plein ou interdit */ }
  window.dispatchEvent(new CustomEvent('actu-suivis', { detail: n }));
  return n;
}

export function lireVu(s = stock()) {
  try { const v = JSON.parse(s.getItem(CLE_VU) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

// ---------- Détection du nouveau (fonctions pures, testées dans tests/nouveautes.html) ----------

const compter = (c) => ({
  casseroles: liste(c.controverses).length,
  propositions: liste(c.programme).reduce((n, t) => n + liste(t && t.propositions).length, 0),
  votes: liste(c.votes).length,
  positions: liste(c.positions).length,
});

/**
 * Ce que le site sait aujourd'hui d'un candidat. `sources` : `{ articles, sondages, fiche, verifications, evenements }`
 * (listes complètes ; on garde ce qui le concerne). Articles du plus récent au plus ancien.
 */
export function etatCandidat(id, { articles = [], sondages = [], fiche = null, verifications = [], evenements = [] } = {}) {
  const vus = new Set();
  return {
    articles: liste(articles).filter((a) => a && idValide(a.id) && liste(a.candidats).includes(id) && !vus.has(a.id) && vus.add(a.id))
      .sort((x, y) => (Date.parse(y.publie_le) || 0) - (Date.parse(x.publie_le) || 0))
      .map((a) => ({ id: a.id, titre: a.titre || 'Article', publie_le: a.publie_le })),
    sondages: liste(sondages).filter((x) => x && typeof x.id === 'string' && x.resultats && typeof x.resultats === 'object' && id in x.resultats)
      .map((x) => ({ id: x.id, institut: x.institut, date: x.terrain_fin || null })),
    fiche: fiche && typeof fiche === 'object' && fiche.mis_a_jour ? { mis_a_jour: fiche.mis_a_jour, compte: compter(fiche) } : null,
    verifications: liste(verifications).filter((v) => v && v.candidat === id)
      .map((v) => ({ id: v.id, genre: v.genre === 'rumeur' ? 'rumeur' : 'declaration', citation: v.citation, affirmation: v.affirmation })),
    evenements: liste(evenements).filter((e) => e && liste(e.candidats).includes(id)).map((e) => ({ id: e.id, titre: e.titre, date: e.date, precision: e.precision })),
  };
}

/** Forme gardée dans le navigateur : les identifiants vus. Ce qui manque aujourd'hui (fichier absent) garde l'ancienne valeur. */
export function instantane(actuel, ancien = null, maintenant = Date.now()) {
  const a = ancien || {};
  const fusion = (cle, l, lu) => (lu ? l.map((x) => x.id) : liste(a[cle]));
  return {
    a: fusion('a', actuel.articles, actuel.articlesLus !== false),
    s: fusion('s', actuel.sondages, actuel.sondagesLus !== false),
    v: fusion('v', actuel.verifications, actuel.verificationsLues !== false),
    e: fusion('e', actuel.evenements, actuel.evenementsLus !== false),
    f: actuel.fiche ? actuel.fiche.mis_a_jour : (a.f || null),
    n: actuel.fiche ? actuel.fiche.compte : (a.n || null),
    t: maintenant,
  };
}

/**
 * Ce qui est nouveau depuis l'instantané `ancien` : `[{ type, texte, lien, date }]`, ou null si on n'avait rien vu
 * (premier passage : tout sert de point de départ). Les ids gardés sont connus même s'ils ne sont plus servis.
 */
export function nouveautes(ancien, actuel) {
  if (!ancien || typeof ancien !== 'object') return null;
  const connus = (cle) => new Set(liste(ancien[cle]));
  const out = [];
  const a = connus('a');
  for (const x of actuel.articles) if (!a.has(x.id)) out.push({ type: 'article', texte: x.titre, lien: `#/article/${x.id}`, date: x.publie_le });
  const s = connus('s');
  for (const x of actuel.sondages) if (!s.has(x.id)) out.push({ type: 'sondage', texte: `Nouveau sondage${x.institut ? ` ${x.institut}` : ''}`, lien: '#/sondages', date: x.date });
  if (actuel.fiche && ancien.f && actuel.fiche.mis_a_jour !== ancien.f) {
    const avant = ancien.n || {};
    const apres = actuel.fiche.compte;
    const plus = (k) => typeof avant[k] === 'number' && apres[k] > avant[k];
    const quoi = [plus('casseroles') && 'nouvelle casserole', plus('propositions') && 'nouvelle proposition', plus('votes') && 'nouveau vote', plus('positions') && 'nouvelle position'].filter(Boolean);
    out.push({ type: 'fiche', texte: quoi.length ? `Sa fiche : ${quoi.join(', ')}` : 'Sa fiche a été mise à jour', lien: null, date: actuel.fiche.mis_a_jour });
  }
  const v = connus('v');
  for (const x of actuel.verifications) {
    if (v.has(x.id)) continue;
    // Une rumeur qui le vise n'est pas une de ses déclarations (comme l'app 1.12).
    const texte = x.genre === 'rumeur' ? `Une rumeur à son sujet vérifiée : ${x.affirmation}` : `« ${x.citation} »`;
    out.push({ type: 'verification', texte, lien: `#/verification/${x.id}`, date: null });
  }
  const e = connus('e');
  for (const x of actuel.evenements) if (!e.has(x.id)) out.push({ type: 'agenda', texte: x.titre, lien: '#/agenda', date: x.date, precision: x.precision });
  return out;
}

// ---------- Étoile ----------

/** Étoile « Suivre ». `variante` : 'fiche' (bouton avec texte, en-tête de la fiche) ou 'bulle' (petite étoile sur une bulle). */
export function boutonSuivre(c, variante = 'fiche') {
  const nom = c.nom || c.nom_court || c.id;
  const b = h('button', { type: 'button', class: `btn-suivre ${variante}` });
  const dessiner = () => {
    const on = estSuivi(c.id);
    b.setAttribute('aria-pressed', String(on));
    if (variante === 'bulle') {
      b.setAttribute('aria-label', on ? `Ne plus suivre ${nom}` : `Suivre ${nom}`);
      b.replaceChildren(icone('etoile', 16));
    } else {
      b.replaceChildren(icone('etoile', 18), h('span', null, on ? 'Dans mes candidats' : 'Suivre'));
      b.setAttribute('aria-label', on ? `${nom} est dans mes candidats. Toucher pour ne plus suivre` : `Suivre ${nom}`);
    }
  };
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); basculerSuivi(c.id); });
  // Toutes les étoiles du même candidat restent d'accord (liste, fiche, Mes candidats).
  const ecoute = () => { if (!b.isConnected) { window.removeEventListener('actu-suivis', ecoute); return; } dessiner(); };
  window.addEventListener('actu-suivis', ecoute);
  dessiner();
  return b;
}

// ---------- Données ----------

/** Tout ce qu'il faut pour comparer (fichiers absents = listes vides, marquées non lues). */
async function sourcesDuJour(ids) {
  const [fl, ed, sond, verifs, ag, fiches] = await Promise.all([
    D.filLu(), D.siPossible(D.derniereEdition()), D.siPossible(D.sondages()), D.verificationsLues(), D.agendaLu(),
    Promise.all(ids.map((id) => D.siPossible(D.candidat(id)))),
  ]);
  const articles = [...(fl ? fl.parId.values() : []), ...liste(ed && ed.presidentielle), ...liste(ed && ed.monde)];
  return {
    articles, articlesLus: !!(fl || ed),
    sondages: liste(sond && sond.sondages), sondagesLus: !!sond,
    verifications: liste(verifs), verificationsLues: !!verifs,
    // Seuls les rendez-vous à venir comptent : un événement déjà passé n'est pas « du nouveau ».
    evenements: ag ? separer(ag.evenements).aVenir : [], evenementsLus: !!ag,
    fiches: new Map(ids.map((id, i) => [id, fiches[i]])),
  };
}

function etatsDe(ids, src) {
  return new Map(ids.map((id) => {
    const e = etatCandidat(id, { ...src, fiche: src.fiches.get(id) });
    return [id, { ...e, articlesLus: src.articlesLus, sondagesLus: src.sondagesLus, verificationsLues: src.verificationsLues, evenementsLus: src.evenementsLus }];
  }));
}

/** Nombre de nouveautés pour les candidats suivis (sans rien marquer comme vu). */
export async function compterNouveautes() {
  const ids = lireSuivis();
  if (!ids.length) return 0;
  const vu = lireVu();
  const etats = etatsDe(ids, await sourcesDuJour(ids));
  return ids.reduce((n, id) => n + liste(nouveautes(vu[id], etats.get(id))).length, 0);
}

// ---------- Entrées ----------

/** Lien « Mes candidats » (onglet Candidats, et accueil quand on suit quelqu'un). `accueil` : rien si personne n'est suivi. */
export function lienMesCandidats({ accueil = false } = {}) {
  const ids = lireSuivis();
  if (accueil && !ids.length) return null;
  const detail = h('span', null, ids.length ? `${ids.length} candidat${ids.length > 1 ? 's' : ''} suivi${ids.length > 1 ? 's' : ''}` : 'Touchez l’étoile d’un candidat pour suivre ce qui le concerne');
  const lien = h('a', { class: 'lien-echiquier lien-mes-candidats' + (accueil ? ' accueil' : ''), href: '#/mes-candidats' },
    h('span', { class: 'lien-echiquier-icone', 'aria-hidden': 'true' }, icone('etoile', 22)),
    h('span', { class: 'lien-echiquier-texte' }, h('strong', null, 'Mes candidats'), detail),
    icone('suite', 20));
  const ecoute = (e) => {
    if (!lien.isConnected) { window.removeEventListener('actu-suivis', ecoute); return; }
    const n = e.detail.length;
    detail.replaceChildren(n ? `${n} candidat${n > 1 ? 's' : ''} suivi${n > 1 ? 's' : ''}` : 'Touchez l’étoile d’un candidat pour suivre ce qui le concerne');
  };
  window.addEventListener('actu-suivis', ecoute);
  if (ids.length) {
    compterNouveautes().then((n) => {
      if (n) detail.replaceChildren(`${ids.length} suivi${ids.length > 1 ? 's' : ''} · `, h('b', { class: 'nb-nouveau' }, `${n} nouveauté${n > 1 ? 's' : ''}`));
    }).catch(() => null);
  }
  return lien;
}

// ---------- Écran #/mes-candidats ----------

const TYPES = { article: 'Article', sondage: 'Sondage', fiche: 'Fiche', verification: 'Debunk', agenda: 'Calendrier' };

export async function vueMesCandidats() {
  const ids = lireSuivis();
  const [index, src] = await Promise.all([D.siPossible(D.indexCandidats(), { candidats: [] }), sourcesDuJour(ids)]);
  const candidats = liste(index.candidats).filter((c) => c && idValide(c.id));
  const parId = new Map(candidats.map((c) => [c.id, c]));
  const vu = lireVu();
  const etats = etatsDe(ids, src);
  const maintenant = Date.now();

  const page = h('div', { class: 'page page-mes-candidats' }, barreRetour('Mes candidats', 'candidats'));
  const contenu = h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Mes candidats'));
  page.appendChild(contenu);
  contenu.appendChild(h('p', { class: 'aide' }, 'Ce qui est nouveau pour chacun depuis votre dernière visite ici. Vos choix restent sur cet appareil : rien n’est envoyé.'));

  const suivis = ids.map((id) => parId.get(id) || (src.fiches.get(id) ? { ...src.fiches.get(id) } : null)).filter((c) => c && c.id);
  if (!suivis.length) contenu.appendChild(vide('Vous ne suivez encore personne. Touchez l’étoile d’un candidat, ici en bas ou sur sa fiche.'));
  else contenu.appendChild(h('div', { class: 'suivis' }, suivis.map((c) => carteSuivi(c, vu[c.id], etats.get(c.id)))));

  // Choisir : tous les candidats, avec leur étoile.
  if (candidats.length) {
    contenu.appendChild(h('section', { class: 'bloc' },
      h('h2', { class: 'bloc-titre' }, 'Choisir qui suivre'),
      h('div', { class: 'grille-bulles' }, candidats.map((c) => celluleBulle(c)))));
  }

  // Ce qui est affiché devient « vu » (la prochaine visite ne montrera que ce qui arrive ensuite).
  const nouveauVu = { ...vu };
  for (const id of ids) if (etats.has(id)) nouveauVu[id] = instantane(etats.get(id), vu[id], maintenant);
  try { localStorage.setItem(CLE_VU, JSON.stringify(nouveauVu)); } catch { /* rien */ }
  // Une étoile retirée ou ajoutée ici : on redessine l'écran à la prochaine visite seulement (pas de saut de page).
  return page;
}

/** Bulle d'un candidat avec sa petite étoile (liste des candidats, choix sur Mes candidats). */
export function celluleBulle(c, opts = {}) {
  return h('div', { class: 'bulle-suivie' }, bulle(c, opts), boutonSuivre(c, 'bulle'));
}

/** Date d'un rendez-vous : « 14 janv. 2027 », « février 2027 » (précision mois), « (à confirmer) ». */
function quandEvenement(e) {
  if (!e.date) return '';
  if (e.precision === 'mois') return dateCourte(e.date.slice(0, 7), true);
  return `${dateCourte(e.date)}${e.precision === 'a_confirmer' ? ', à confirmer' : ''}`;
}

function carteSuivi(c, ancien, etat) {
  const nouv = nouveautes(ancien, etat);
  const nomCourt = c.nom_court || deduireNomCourt(c.nom);
  let corps;
  if (nouv === null) {
    corps = h('p', { class: 'suivi-rien' }, `Suivi à partir du ${dateDuJour().toLowerCase()}. À votre prochaine visite, vous verrez ici ce qui est nouveau.`);
  } else if (!nouv.length) {
    corps = h('p', { class: 'suivi-rien' }, 'Rien de nouveau depuis le ', dateCourte(new Date(ancien.t || Date.now()).toISOString()), '.');
  } else {
    corps = h('ul', { class: 'suivi-nouveau' }, nouv.map((n) => {
      const quand = n.type === 'agenda' ? quandEvenement(n) : n.date ? dateCarte(n.date) : '';
      const contenu = [h('span', { class: `suivi-type type-${n.type}` }, TYPES[n.type]), h('span', { class: 'suivi-texte' }, n.texte),
        quand ? h('span', { class: 'suivi-date' }, quand) : null];
      return h('li', null, h('a', { class: 'suivi-ligne', href: n.lien || `#/candidat/${c.id}` }, contenu, icone('suite', 16)));
    }));
  }
  const recents = etat.articles.slice(0, 3).filter((a) => !liste(nouv).some((n) => n.lien === `#/article/${a.id}`));
  const prochain = etat.evenements[0]; // déjà limités aux rendez-vous à venir
  return h('article', { class: 'carte-suivi', style: { '--c': c.couleur && /^#[0-9a-f]{6}$/i.test(c.couleur) ? c.couleur : '#7D8DB5' } },
    h('div', { class: 'carte-suivi-tete' },
      h('a', { class: 'carte-suivi-qui', href: `#/candidat/${c.id}` }, bulle(c, { taille: 'tete', lien: false }), h('span', null, c.nom || nomCourt)),
      nouv && nouv.length ? h('span', { class: 'badge-nouveau' }, `${nouv.length} nouveau${nouv.length > 1 ? 'x' : ''}`) : null,
      boutonSuivre(c, 'bulle')),
    corps,
    recents.length ? h('div', { class: 'suivi-recents' }, h('p', { class: 'etiquette' }, 'Récemment dans l’actu'),
      h('ul', null, recents.map((a) => h('li', null, h('a', { href: `#/article/${a.id}` }, a.titre))))) : null,
    prochain ? h('p', { class: 'suivi-agenda' }, icone('calendrier', 16), h('span', null, 'Prochain rendez-vous : ', h('a', { href: '#/agenda' }, prochain.titre), ` (${quandEvenement(prochain)})`)) : null);
}
