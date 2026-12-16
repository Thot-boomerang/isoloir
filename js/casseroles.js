// Casseroles (contrat, section « Casseroles ») : l'onglet de la fiche candidat, et la vue qui réunit
// tous les candidats (#/casseroles), par ordre alphabétique ou par nombre d'affaires recensées (`nb_casseroles` de l'index,
// 16/12/2026), avec la mention « Nombre d'affaires recensées, pas leur gravité ».
// Sujet où l'erreur est grave : on montre la situation judiciaire telle qu'écrite, et la présomption d'innocence.
import { h, icone, md, liste, listeSources, dateCourte, LIBELLE_STATUT_PLURIEL } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';

export const CATEGORIES = { justice: 'Justice', propos: 'Propos', argent: 'Argent', polemique: 'Polémique' };
// Libellés sans accord de genre (même forme pour chaque candidat) ; `ton` donne la couleur de l'étiquette.
const STATUTS = {
  condamnation_definitive: { libelle: 'Condamnation définitive', ton: 'fort' },
  condamnation_non_definitive: { libelle: 'Condamnation, appel ou cassation en cours', ton: 'fort' },
  proces: { libelle: 'Procès en cours ou annoncé', ton: 'moyen' },
  mise_en_examen: { libelle: 'Mise en examen', ton: 'moyen' },
  enquete: { libelle: 'Enquête ouverte', ton: 'doux' },
  plainte: { libelle: 'Plainte déposée', ton: 'doux' },
  relaxe: { libelle: 'Relaxe', ton: 'clos' },
  non_lieu: { libelle: 'Non-lieu', ton: 'clos' },
  classement: { libelle: 'Classée sans suite', ton: 'clos' },
  sans_suite_judiciaire: { libelle: 'Pas de poursuite pénale', ton: 'neutre' },
};
export const PRESOMPTION = 'Toute personne est présumée innocente tant qu’elle n’a pas été définitivement condamnée.';

/** Rappel de la présomption d'innocence, adapté quand l'affaire est close sans condamnation ou sans procédure. */
function presomption(statut) {
  // Contrat, précisé le 15/12/2026 : rien pour une condamnation définitive ou sans procédure.
  if (statut && statut.ton === 'clos') return 'Affaire close sans condamnation.';
  if (statut && statut.ton === 'neutre') return null;
  return PRESOMPTION;
}

const valides = (c) => liste(c && c.controverses).filter((x) => x && typeof x === 'object' && (x.titre || x.resume || x.en_clair));

/** Date de l'affaire, sinon celle de sa source la plus récente (pour le tri, la plus récente d'abord). */
function dateDe(x) {
  if (typeof x.date === 'string' && /^\d{4}/.test(x.date)) return x.date;
  const ds = liste(x.sources).map((s) => s && s.date).filter((d) => typeof d === 'string').sort();
  return ds.length ? ds[ds.length - 1] : '';
}

let compteur = 0;

/** Une carte de casserole : étiquettes, titre, en clair, sa réponse, présomption d'innocence, détail repliable. */
function carteCasserole(x) {
  const statut = STATUTS[x.statut];
  const cat = CATEGORIES[x.categorie];
  const enClair = typeof x.en_clair === 'string' && x.en_clair.trim() ? x.en_clair : null;
  const date = dateDe(x);
  const detail = [md(x.resume, 'md casserole-resume'), liste(x.sources).length ? h('div', { class: 'casserole-sources' },
    h('p', { class: 'source-pre' }, 'Sources'), listeSources(x.sources)) : null].filter(Boolean);
  // Sans `en_clair` (anciennes entrées), le détail est montré directement : il n'y a rien d'autre à lire.
  let suite = null;
  if (enClair && detail.length) {
    const id = `casserole-${++compteur}`;
    const corps = h('div', { class: 'casserole-detail', id, hidden: true }, detail);
    const btn = h('button', { class: 'btn-deplier', type: 'button', 'aria-expanded': 'false', 'aria-controls': id,
      onclick: () => {
        corps.hidden = !corps.hidden;
        btn.setAttribute('aria-expanded', String(!corps.hidden));
        btn.firstChild.textContent = corps.hidden ? 'Lire le détail' : 'Masquer le détail';
      } }, h('span', null, 'Lire le détail'), icone('suite', 16));
    suite = [btn, corps];
  } else if (detail.length) suite = h('div', { class: 'casserole-detail' }, detail);

  return h('article', { class: 'casserole' },
    h('p', { class: 'casserole-etiquettes' },
      cat ? h('span', { class: 'pastille casserole-cat' }, cat) : null,
      statut ? h('span', { class: `pastille casserole-statut ton-${statut.ton}` }, statut.libelle) : null,
      date ? h('span', { class: 'casserole-date' }, dateCourte(date)) : null),
    h('h3', { class: 'casserole-titre' }, x.titre || 'Sans titre'),
    enClair ? h('p', { class: 'casserole-clair' }, enClair) : null,
    typeof x.reponse === 'string' && x.reponse.trim()
      ? h('p', { class: 'casserole-reponse' }, h('strong', null, 'Sa réponse : '), x.reponse) : null,
    x.statut !== 'condamnation_definitive' && presomption(statut) ? h('p', { class: 'casserole-presomption' }, presomption(statut)) : null,
    suite);
}

/** Contenu de l'onglet « Casseroles » d'une fiche. */
export function blocCasseroles(c) {
  const l = valides(c).map((x, i) => ({ x, i, d: dateDe(x) }))
    .sort((a, b) => b.d.localeCompare(a.d) || a.i - b.i).map((e) => e.x);
  const verifiees = c.controverses_verifiees === true;
  let corps;
  if (l.length) {
    corps = [
      h('div', { class: 'casseroles' }, l.map(carteCasserole)),
      verifiees ? null : h('p', { class: 'note-verif' }, icone('question', 16), 'La recherche n’est pas terminée pour ce candidat : d’autres affaires peuvent manquer.'),
    ];
  } else if (verifiees) {
    corps = etatVide('aucune', 'Aucune casserole trouvée', 'La rédaction a cherché dans les médias de référence et les décisions de justice.');
  } else {
    corps = etatVide('verif', 'On vérifie encore', 'La recherche n’est pas encore faite pour ce candidat. Rien n’est deviné.');
  }
  return [
    h('p', { class: 'aide' }, 'Affaires judiciaires, propos, argent, polémiques : seulement des faits rapportés par des médias de référence ou par la justice, avec la réponse du candidat.'),
    corps,
    h('a', { class: 'lien-suite', href: '#/casseroles' }, 'Les casseroles de tous les candidats', icone('suite', 18)),
  ];
}

function etatVide(cle, titre, texte) {
  return h('div', { class: `casseroles-vide ${cle}` },
    h('span', { class: 'casseroles-vide-icone', 'aria-hidden': 'true' }, icone(cle === 'aucune' ? 'coche' : 'question', 22)),
    h('div', null, h('p', { class: 'casseroles-vide-titre' }, titre), h('p', null, texte)));
}

// ---------- Vue « Casseroles » : tous les candidats ----------

const filtre = { statut: 'tous', tri: 'alpha' };
const STATUTS_CANDIDAT = ['tous', 'declare', 'pressenti', 'retire'];
const TRIS = [['alpha', 'Ordre alphabétique'], ['nombre', 'Nombre d’affaires']];
const LOTS = 6; // fiches lues en même temps
const nomTri = (c) => c.nom_court || deduireNomCourt(c.nom);

export async function vueCasseroles() {
  const index = await D.indexCandidats();
  const tous = liste(index.candidats).filter((c) => c && c.id);
  // Nombre d'affaires : `nb_casseroles` de l'index ; absent, compté dans la fiche une fois lue ; sinon inconnu.
  const comptes = new Map(tous.map((c) => [c.id, Number.isInteger(c.nb_casseroles) && c.nb_casseroles >= 0 ? c.nb_casseroles : null]));
  const lignes = new Map(tous.map((c) => [c.id, ligneCandidat(c, comptes.get(c.id))]));
  const zone = h('ol', { class: 'casseroles-liste' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const mention = h('p', { class: 'casseroles-mention' }, icone('info', 16), 'Nombre d’affaires recensées, pas leur gravité.');
  const puces = {};
  const boutonsTri = {};

  const alpha = (a, b) => nomTri(a).localeCompare(nomTri(b), 'fr') || String(a.nom).localeCompare(String(b.nom), 'fr');
  const maj = () => {
    const l = tous.filter((c) => filtre.statut === 'tous' || c.statut === filtre.statut);
    if (filtre.tri === 'nombre') {
      // Les comptes connus d'abord, du plus grand au plus petit ; à égalité et pour les inconnus, l'ordre alphabétique.
      l.sort((a, b) => {
        const x = comptes.get(a.id); const y = comptes.get(b.id);
        if (x == null || y == null) return (x == null) - (y == null) || alpha(a, b);
        return y - x || alpha(a, b);
      });
    } else l.sort(alpha);
    for (const c of l) lignes.get(c.id).montrerCompte(filtre.tri === 'nombre');
    zone.replaceChildren(...l.map((c) => lignes.get(c.id).li));
    zone.classList.toggle('par-nombre', filtre.tri === 'nombre');
    mention.hidden = filtre.tri !== 'nombre';
    compte.textContent = `${l.length} candidat${l.length > 1 ? 's' : ''}, ${filtre.tri === 'nombre' ? 'du plus grand nombre d’affaires recensées au plus petit' : 'par ordre alphabétique'}`;
    for (const st of STATUTS_CANDIDAT) puces[st].setAttribute('aria-pressed', String(filtre.statut === st));
    for (const [t, b] of Object.entries(boutonsTri)) b.setAttribute('aria-pressed', String(filtre.tri === t));
  };
  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, STATUTS_CANDIDAT.map((st) => {
    const nb = st === 'tous' ? tous.length : tous.filter((c) => c.statut === st).length;
    puces[st] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = st; maj(); } },
      st === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[st], h('span', { class: 'puce-nb' }, String(nb)));
    return puces[st];
  }));
  const tri = h('div', { class: 'choix-vue casseroles-tri', role: 'group', 'aria-label': 'Ordre de la liste' }, TRIS.map(([t, l]) => {
    boutonsTri[t] = h('button', { class: 'choix-vue-bouton', type: 'button', onclick: () => { filtre.tri = t; maj(); } }, l);
    return boutonsTri[t];
  }));
  maj();

  // Les fiches complètes sont lues à la suite, par petits lots, pour les types d'affaires (et le compte si l'index ne l'a pas).
  // Le tri par nombre ne les attend pas ; s'il manquait des comptes, la liste est retriée une fois toutes les fiches lues.
  // Une fiche sans affaire dont la recherche n'est pas faite compte comme inconnue (après les zéros).
  let retrier = [...comptes.values()].some((n) => n == null);
  const file = [...tous];
  const lire = async () => {
    for (let c = file.shift(); c; c = file.shift()) {
      const fiche = await D.siPossible(D.candidat(c.id));
      if (fiche && comptes.get(c.id) == null) comptes.set(c.id, valides(fiche).length);
      if (fiche && !valides(fiche).length && fiche.controverses_verifiees !== true && comptes.get(c.id) === 0) {
        comptes.set(c.id, null); retrier = true;
      }
      lignes.get(c.id).remplir(fiche, comptes.get(c.id));
    }
  };
  Promise.all(Array.from({ length: LOTS }, lire)).then(() => { if (retrier && filtre.tri === 'nombre' && zone.isConnected) maj(); });

  return h('div', { class: 'page' },
    barreRetour('Casseroles', 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Les casseroles des candidats'),
      h('p', { class: 'aide' }, 'Affaires judiciaires, propos, argent, polémiques : seulement des faits rapportés par des médias de référence ou par la justice. Toute personne est présumée innocente tant qu’aucune condamnation n’est définitive.'),
      tous.length ? [tri, barre, mention, compte, zone] : vide('La liste des candidats n’est pas disponible pour le moment.')));
}

/** Ligne d'un candidat : bulle, nom, parti, compte (tri par nombre), puis (une fois sa fiche lue) le nombre et les types de casseroles. */
function ligneCandidat(c, nbIndex) {
  const etat = h('span', { class: 'casseroles-etat attente' }, 'Lecture…');
  const badge = h('span', { class: 'casseroles-nb', hidden: true });
  let nb = nbIndex;
  let enCours = false; // fiche lue : aucune affaire, mais la recherche n'est pas faite
  const majBadge = () => {
    badge.replaceChildren(...(nb == null || enCours
      ? [h('span', { class: 'casseroles-nb-chiffre' }, '?'), h('span', null, enCours ? 'recherche en cours' : 'pas encore compté')]
      : [h('span', { class: 'casseroles-nb-chiffre' }, String(nb)), h('span', null, nb > 1 ? 'affaires' : 'affaire')]));
    badge.classList.toggle('zero', nb === 0 && !enCours);
    badge.classList.toggle('inconnu', nb == null || enCours);
  };
  majBadge();
  const li = h('li', null, h('a', { class: 'casseroles-ligne', href: `#/candidat/${c.id}/casseroles` },
    bulle(c, { taille: 'siege', lien: false }),
    h('span', { class: 'casseroles-qui' },
      h('span', { class: 'casseroles-nom' }, c.nom || c.nom_court || deduireNomCourt(c.nom)),
      c.parti ? h('span', { class: 'casseroles-parti' }, c.parti) : null,
      etat),
    badge,
    icone('suite', 18)));
  const montrerCompte = (oui) => { badge.hidden = !oui; };
  const remplir = (fiche, n) => {
    if (n != null && nb == null) { nb = n; majBadge(); }
    if (!fiche) { etat.className = 'casseroles-etat attente'; etat.textContent = 'Fiche indisponible pour le moment'; return; }
    const l = valides(fiche);
    if (!l.length) {
      const ok = fiche.controverses_verifiees === true;
      etat.className = `casseroles-etat ${ok ? 'aucune' : 'verif'}`;
      etat.replaceChildren(ok ? 'Aucune casserole trouvée' : 'On vérifie encore');
      if (!ok && !enCours) { enCours = true; majBadge(); }
      return;
    }
    const types = [...new Set(l.map((x) => CATEGORIES[x.categorie]).filter(Boolean))];
    etat.className = 'casseroles-etat';
    etat.replaceChildren(...[h('strong', { class: 'casseroles-etat-nb' }, `${l.length} casserole${l.length > 1 ? 's' : ''}`),
      ...types.map((t) => h('span', { class: 'pastille casserole-cat' }, t)),
      fiche.controverses_verifiees === true ? null : h('span', { class: 'casseroles-encours' }, 'recherche en cours')].filter(Boolean));
  };
  return { li, remplir, montrerCompte };
}
