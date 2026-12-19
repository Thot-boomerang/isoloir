// Candidatures liées : « un seul des deux sera candidat » (contrat, `candidatures_liees` de candidats/index.json, 19/12/2026).
// Exemple : Marine Le Pen (titulaire) et Jordan Bardella (remplaçant possible).
// Module pur : aucun accès au DOM ni au réseau, testé dans web/tests/boussole.html.

const liste = (x) => (Array.isArray(x) ? x.filter((e) => e != null) : []);
const texte = (x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '');
const idOk = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,120}$/.test(id);
const nomCourt = (c) => c.nom_court || String(c.nom || c.id).trim().split(/\s+/).slice(-1)[0];

/**
 * Groupes valides de l'index, dans l'ordre du fichier : { id, libelle, explication, sources, titulaire, membres, autres }
 * (`titulaire`, `membres`, `autres` : objets candidats de l'index ; `membres` dans l'ordre de `candidats`, titulaire compris).
 * Membres : ids de l'index, non retirés, sans doublon ; un candidat déjà pris par un groupe précédent est ignoré.
 * Moins de 2 membres : groupe ignoré. Titulaire : `titulaire` s'il est membre, sinon le premier membre.
 * Champ absent ou illisible : aucun groupe.
 */
export function lireLiees(index) {
  const parId = new Map(liste(index && index.candidats).filter((c) => c && idOk(c.id)).map((c) => [c.id, c]));
  const pris = new Set();
  const groupes = [];
  for (const g of liste(index && index.candidatures_liees)) {
    if (!g || typeof g !== 'object') continue;
    const membres = [];
    for (const id of liste(g.candidats)) {
      const c = parId.get(id);
      if (!c || c.statut === 'retire' || pris.has(id) || membres.includes(c)) continue;
      membres.push(c);
    }
    if (membres.length < 2) continue;
    membres.forEach((c) => pris.add(c.id));
    const titulaire = membres.find((c) => c.id === g.titulaire) || membres[0];
    const autres = membres.filter((c) => c !== titulaire);
    groupes.push({
      id: idOk(g.id) ? g.id : `groupe-${titulaire.id}`,
      libelle: texte(g.libelle) || `${[titulaire, ...autres].map(nomCourt).join(' ou ')}${titulaire.parti ? ` (${titulaire.parti})` : ''}`,
      explication: texte(g.explication),
      sources: liste(g.sources).filter((s) => s && typeof s === 'object' && (texte(s.nom) || texte(s.url))),
      titulaire, membres, autres,
    });
  }
  return groupes;
}

/** Le groupe d'un candidat, ou null. */
export const groupeDe = (groupes, id) => liste(groupes).find((g) => g.membres.some((c) => c.id === id)) || null;

const NOMBRES = { 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq' };
/** « Un seul des deux sera candidat » (« des trois » pour 3). */
export const titreLiees = (g) => `Un seul des ${NOMBRES[g.membres.length] || g.membres.length} sera candidat`;

/**
 * Liste des candidats (contrat) : les remplaçants possibles juste sous leur titulaire, quel que soit l'ordre de la liste.
 * Un remplaçant dont le titulaire n'est pas dans la liste (filtre, recherche) garde sa place.
 * Rend [{ c, remplacant, sous }] : `remplacant` vrai pour un membre qui n'est pas le titulaire de son groupe, `sous` vrai
 * s'il est placé sous son titulaire.
 */
export function placerRemplacants(candidats, groupes) {
  const l = liste(candidats);
  const presents = new Set(l.map((c) => c.id));
  const sous = new Map(); // id du titulaire → remplaçants à placer dessous
  const deplaces = new Set();
  for (const g of liste(groupes)) {
    if (!presents.has(g.titulaire.id)) continue;
    const autres = g.autres.filter((c) => presents.has(c.id));
    sous.set(g.titulaire.id, autres.map((c) => l.find((x) => x.id === c.id)));
    autres.forEach((c) => deplaces.add(c.id));
  }
  const estRemplacant = (id) => liste(groupes).some((g) => g.autres.some((c) => c.id === id));
  const r = [];
  for (const c of l) {
    if (deplaces.has(c.id)) continue;
    r.push({ c, remplacant: estRemplacant(c.id), sous: false });
    for (const a of sous.get(c.id) || []) r.push({ c: a, remplacant: true, sous: true });
  }
  return r;
}
