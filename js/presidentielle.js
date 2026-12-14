// Onglet Présidentielle et écran des sondages.
import { h, icone, liste, sansAccents, pourcent, dateCourte, dateHeure, couleurSure, source, LIBELLE_STATUT_PLURIEL } from './outils.js';
import * as D from './donnees.js';
import { enTete, libelleEdition, bulle, carteArticle, vide, puceAncre, barreRetour, deduireNomCourt } from './composants.js';
import { aideInstallation } from './installation.js';

// Filtres et recherche de la liste des candidats, gardés pendant la visite.
const filtre = { statut: 'tous', texte: '' };

export async function vuePresidentielle(ctx) {
  const [ed, index, sond, dossiers] = await Promise.all([
    D.derniereEdition(),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
    D.siPossible(D.sondages()),
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
  ]);
  const candidats = liste(index.candidats).filter((c) => c && c.id);
  const parId = new Map(candidats.map((c) => [c.id, c]));
  const dossiersParId = new Map(liste(dossiers.dossiers).map((d) => [d.id, d]));
  const articles = liste(ed.presidentielle);
  const recents = candidatsRecents(ed, ctx.visitePrecedente);

  return h('div', { class: 'page' },
    enTete({ surtitre: 'Présidentielle 2027', titre: 'Présidentielle', pastille: libelleEdition(ed) }),
    aideInstallation(),
    blocEssentiel(ed),
    h('nav', { class: 'puces-ancres', 'aria-label': 'Aller à' },
      puceAncre('Articles', 'articles'), puceAncre('Sondages', 'sondages'), puceAncre('Candidats', 'candidats')),
    h('section', { class: 'bloc', id: 'articles' },
      h('h2', { class: 'bloc-titre' }, 'Les articles'),
      articles.length ? h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a, { candidatsParId: parId, dossiersParId })))
        : vide('Pas d’article présidentielle dans cette édition.')),
    h('section', { class: 'bloc', id: 'sondages' },
      h('h2', { class: 'bloc-titre' }, 'Sondages'),
      sond ? carteMoyenne(sond, parId, true) : vide('Les sondages ne sont pas disponibles pour le moment.')),
    h('section', { class: 'bloc', id: 'candidats' },
      h('h2', { class: 'bloc-titre' }, 'Les candidats'),
      listeCandidats(candidats, recents)));
}

/** Candidats cités dans un article publié depuis la visite précédente (contour jaune). */
function candidatsRecents(ed, depuis) {
  const s = new Set();
  for (const a of [...liste(ed.presidentielle), ...liste(ed.monde)]) {
    const t = Date.parse(a.publie_le);
    if (!depuis || (t && t > depuis)) liste(a.candidats).forEach((id) => s.add(id));
  }
  return s;
}

function blocEssentiel(ed) {
  const infos = liste(ed.essentiel).filter((i) => i && (i.titre || i.texte));
  if (!infos.length) return null;
  const cle = 'actu.essentielFerme';
  const det = h('details', { class: 'essentiel' },
    h('summary', null,
      h('span', { class: 'essentiel-titre' }, 'L’essentiel'),
      h('span', { class: 'essentiel-sous' }, `${infos.length} infos pour être à jour`),
      h('span', { class: 'essentiel-chevron', 'aria-hidden': 'true' }, icone('suite', 20))),
    h('ol', { class: 'essentiel-liste' }, infos.map((i, n) => {
      const contenu = [h('span', { class: 'essentiel-num', 'aria-hidden': 'true' }, String(n + 1)),
        h('span', { class: 'essentiel-corps' }, h('strong', null, i.titre || ''), i.texte ? h('span', null, i.texte) : null)];
      return h('li', null, i.article_id && /^[a-z0-9-]+$/.test(i.article_id)
        ? h('a', { href: `#/article/${i.article_id}`, class: 'essentiel-lien' }, contenu, h('span', { class: 'essentiel-lire' }, 'Lire ', icone('suite', 16)))
        : h('div', { class: 'essentiel-lien' }, contenu));
    })));
  det.open = localStorage.getItem(cle) !== '1';
  det.addEventListener('toggle', () => localStorage.setItem(cle, det.open ? '0' : '1'));
  return det;
}

/** Moyenne du 1er tour : barres aux couleurs des candidats, date, fenêtre et méthode. */
export function carteMoyenne(sond, parId, avecLien) {
  const moy = sond.moyenne_premier_tour;
  const valeurs = moy && moy.valeurs && typeof moy.valeurs === 'object' ? Object.entries(moy.valeurs).filter(([, v]) => typeof v === 'number') : [];
  if (!valeurs.length) return vide('Pas encore de moyenne des sondages.');
  valeurs.sort((a, b) => b[1] - a[1]);
  const max = Math.max(...valeurs.map(([, v]) => v), 1);
  return h('div', { class: 'carte carte-sondage' },
    h('p', { class: 'etiquette' }, 'Moyenne des sondages · 1er tour'),
    h('p', { class: 'sondage-date' }, 'Calculée le ', dateHeure(moy.calculee_le, true),
      moy.fenetre_jours ? ` · sondages des ${moy.fenetre_jours} derniers jours` : ''),
    h('ul', { class: 'barres' }, valeurs.map(([id, v]) => {
      const c = parId.get(id) || { id, nom: id };
      return h('li', { class: 'barre' },
        parId.has(id) ? h('a', { href: `#/candidat/${id}`, class: 'barre-nom' }, c.nom_court || deduireNomCourt(c.nom)) : h('span', { class: 'barre-nom' }, id),
        h('span', { class: 'barre-piste' }, h('span', { class: 'barre-val', style: { '--c': couleurSure(c.couleur), width: `${Math.max(2, (v / max) * 100)}%` } })),
        h('span', { class: 'barre-pct' }, pourcent(v)));
    })),
    moy.methode ? h('p', { class: 'sondage-methode' }, h('strong', null, 'Méthode : '), moy.methode) : null,
    avecLien ? h('a', { class: 'lien-suite', href: '#/sondages' }, 'Voir chaque sondage (institut, dates, échantillon)', icone('suite', 18)) : null);
}

function listeCandidats(candidats, recents) {
  if (!candidats.length) return vide('La liste des candidats n’est pas disponible pour le moment.');
  const grille = h('div', { class: 'grille-bulles' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  const statuts = ['tous', 'declare', 'pressenti', 'retire'];
  const nb = (s) => (s === 'tous' ? candidats.length : candidats.filter((c) => c.statut === s).length);

  const maj = () => {
    const q = sansAccents(filtre.texte.trim());
    const res = candidats.filter((c) => (filtre.statut === 'tous' || c.statut === filtre.statut)
      && (!q || sansAccents(`${c.nom} ${c.nom_court || ''} ${c.parti || ''}`).includes(q)));
    grille.replaceChildren(...res.map((c) => bulle(c, { recent: recents.has(c.id) })));
    if (!res.length) grille.appendChild(vide('Aucun candidat ne correspond à cette recherche.'));
    compte.textContent = `${res.length} candidat${res.length > 1 ? 's' : ''}`;
    for (const s of statuts) puces[s].setAttribute('aria-pressed', String(filtre.statut === s));
  };

  const champ = h('input', { type: 'search', class: 'recherche-champ', placeholder: 'Nom ou parti', 'aria-label': 'Chercher un candidat',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  champ.value = filtre.texte;
  champ.addEventListener('input', () => { filtre.texte = champ.value; maj(); });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });

  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, statuts.map((s) => {
    puces[s] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = s; maj(); } },
      s === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[s], h('span', { class: 'puce-nb' }, String(nb(s))));
    return puces[s];
  }));
  maj();
  return h('div', { class: 'candidats' },
    h('label', { class: 'recherche' }, icone('loupe', 20), champ),
    barre, compte, grille,
    h('p', { class: 'legende' }, h('span', { class: 'pastille-jaune', 'aria-hidden': 'true' }), 'Contour jaune : cité dans un article depuis votre dernière visite.'));
}

// ---------- Écran Sondages ----------

const filtreSondages = { tour: 1, nb: 20 };

export async function vueSondages() {
  const [sond, index] = await Promise.all([D.sondages(), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const parId = new Map(liste(index.candidats).map((c) => [c.id, c]));
  const tous = liste(sond.sondages).filter((s) => s && typeof s === 'object');
  const zone = h('div', { class: 'liste-cartes' });
  const puces = {};
  const plus = h('button', { class: 'btn btn-plein', type: 'button' }, 'Afficher plus');

  const maj = () => {
    const l = tous.filter((s) => (s.tour === 2 ? 2 : 1) === filtreSondages.tour);
    zone.replaceChildren(...l.slice(0, filtreSondages.nb).map((s) => carteSondage(s, parId)));
    if (!l.length) zone.appendChild(vide(filtreSondages.tour === 2 ? 'Aucun sondage de second tour pour le moment.' : 'Aucun sondage de premier tour pour le moment.'));
    plus.hidden = l.length <= filtreSondages.nb;
    plus.textContent = `Afficher plus (${Math.max(0, l.length - filtreSondages.nb)} autres)`;
    for (const t of [1, 2]) puces[t].setAttribute('aria-pressed', String(filtreSondages.tour === t));
  };
  plus.addEventListener('click', () => { filtreSondages.nb += 20; maj(); });
  const filtres = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Tour' }, [1, 2].map((t) => {
    puces[t] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtreSondages.tour = t; filtreSondages.nb = 20; maj(); } },
      t === 1 ? '1er tour' : '2nd tour', h('span', { class: 'puce-nb' }, String(tous.filter((s) => (s.tour === 2 ? 2 : 1) === t).length)));
    return puces[t];
  }));
  maj();
  return h('div', { class: 'page' },
    barreRetour('Sondages', 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Sondages'),
      carteMoyenne(sond, parId, false),
      h('section', { class: 'bloc' },
        h('h2', { class: 'bloc-titre' }, 'Tous les sondages'),
        h('p', { class: 'aide' }, 'Du plus récent au plus ancien. Une hypothèse testée = une carte.'),
        filtres, zone, plus)));
}

function carteSondage(s, parId) {
  const res = s.resultats && typeof s.resultats === 'object' ? Object.entries(s.resultats).filter(([, v]) => typeof v === 'number') : [];
  res.sort((a, b) => b[1] - a[1]);
  const terrain = s.terrain_debut && s.terrain_fin && s.terrain_debut !== s.terrain_fin
    ? `Terrain du ${dateCourte(s.terrain_debut)} au ${dateCourte(s.terrain_fin)}`
    : s.terrain_fin ? `Terrain le ${dateCourte(s.terrain_fin)}` : null;
  return h('article', { class: 'carte carte-un-sondage' },
    h('h3', { class: 'carte-titre petit' }, s.institut || 'Institut non précisé', s.commanditaire ? h('span', { class: 'gris' }, ' pour ', s.commanditaire) : null),
    h('p', { class: 'carte-meta' }, [terrain, typeof s.echantillon === 'number' ? `${s.echantillon.toLocaleString('fr-FR')} personnes` : null, s.methode].filter(Boolean).join(' · ')),
    s.hypothese ? h('p', { class: 'hypothese' }, h('strong', null, 'Hypothèse : '), s.hypothese) : null,
    res.length ? h('ul', { class: 'resultats' }, res.map(([id, v]) => {
      const c = parId.get(id);
      return h('li', null, h('span', { class: 'point', style: { '--c': couleurSure(c && c.couleur) }, 'aria-hidden': 'true' }),
        h('span', { class: 'res-nom' }, c ? (c.nom_court || deduireNomCourt(c.nom)) : id), h('span', { class: 'res-pct' }, pourcent(v)));
    })) : null,
    s.note ? h('p', { class: 'note' }, s.note) : null,
    source(s.source, 'Source : '));
}

