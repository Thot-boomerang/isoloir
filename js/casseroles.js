// Casseroles (contrat, section « Casseroles ») : l'onglet de la fiche candidat, et la vue qui réunit
// tous les candidats (#/casseroles), sans classement : l'ordre est celui de l'index, comme partout ailleurs.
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
  sans_suite_judiciaire: { libelle: 'Pas de procédure judiciaire', ton: 'neutre' },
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

const filtre = { statut: 'tous' };
const STATUTS_CANDIDAT = ['tous', 'declare', 'pressenti', 'retire'];
const LOTS = 6; // fiches lues en même temps

export async function vueCasseroles() {
  const index = await D.indexCandidats();
  const tous = liste(index.candidats).filter((c) => c && c.id);
  const lignes = new Map(tous.map((c) => [c.id, ligneCandidat(c)]));
  const zone = h('ol', { class: 'casseroles-liste' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};

  const maj = () => {
    const l = tous.filter((c) => filtre.statut === 'tous' || c.statut === filtre.statut);
    zone.replaceChildren(...l.map((c) => lignes.get(c.id).li));
    compte.textContent = `${l.length} candidat${l.length > 1 ? 's' : ''}, dans l’ordre habituel de la liste (ce n’est pas un classement)`;
    for (const st of STATUTS_CANDIDAT) puces[st].setAttribute('aria-pressed', String(filtre.statut === st));
  };
  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, STATUTS_CANDIDAT.map((st) => {
    const nb = st === 'tous' ? tous.length : tous.filter((c) => c.statut === st).length;
    puces[st] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = st; maj(); } },
      st === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[st], h('span', { class: 'puce-nb' }, String(nb)));
    return puces[st];
  }));
  maj();

  // Les fiches complètes sont lues à la suite (l'index ne dit pas les casseroles), par petits lots.
  const file = [...tous];
  const lire = async () => {
    for (let c = file.shift(); c; c = file.shift()) {
      const fiche = await D.siPossible(D.candidat(c.id));
      lignes.get(c.id).remplir(fiche);
    }
  };
  Promise.all(Array.from({ length: LOTS }, lire));

  return h('div', { class: 'page' },
    barreRetour('Casseroles', 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Les casseroles des candidats'),
      h('p', { class: 'aide' }, 'Affaires judiciaires, propos, argent, polémiques : seulement des faits rapportés par des médias de référence ou par la justice. Toute personne est présumée innocente tant qu’aucune condamnation n’est définitive.'),
      tous.length ? [barre, compte, zone] : vide('La liste des candidats n’est pas disponible pour le moment.')));
}

/** Ligne d'un candidat : bulle, nom, parti, puis (une fois sa fiche lue) le nombre et les types de casseroles. */
function ligneCandidat(c) {
  const etat = h('span', { class: 'casseroles-etat attente' }, 'Lecture…');
  const li = h('li', null, h('a', { class: 'casseroles-ligne', href: `#/candidat/${c.id}/casseroles` },
    bulle(c, { taille: 'siege', lien: false }),
    h('span', { class: 'casseroles-qui' },
      h('span', { class: 'casseroles-nom' }, c.nom || c.nom_court || deduireNomCourt(c.nom)),
      c.parti ? h('span', { class: 'casseroles-parti' }, c.parti) : null,
      etat),
    icone('suite', 18)));
  const remplir = (fiche) => {
    if (!fiche) { etat.className = 'casseroles-etat attente'; etat.textContent = 'Fiche indisponible pour le moment'; return; }
    const l = valides(fiche);
    if (!l.length) {
      const ok = fiche.controverses_verifiees === true;
      etat.className = `casseroles-etat ${ok ? 'aucune' : 'verif'}`;
      etat.replaceChildren(ok ? 'Aucune casserole trouvée' : 'On vérifie encore');
      return;
    }
    const types = [...new Set(l.map((x) => CATEGORIES[x.categorie]).filter(Boolean))];
    etat.className = 'casseroles-etat';
    etat.replaceChildren(...[h('strong', null, `${l.length} casserole${l.length > 1 ? 's' : ''}`),
      ...types.map((t) => h('span', { class: 'pastille casserole-cat' }, t)),
      fiche.controverses_verifiees === true ? null : h('span', { class: 'casseroles-encours' }, 'recherche en cours')].filter(Boolean));
  };
  return { li, remplir };
}
