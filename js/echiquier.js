// Jauge gauche-droite en hémicycle : bloc de la fiche candidat et vue « Échiquier » (#/echiquier).
// La position vient de `positionnement.echelle` (note d'experts Chapel Hill, ou estimation Isoloir), jamais d'un calcul ici.
// Même mise en forme pour chaque candidat (neutralité). SVG construit avec createElementNS (via h('svg:…')).
import { h, icone, md, liste, listeSources, source, lienExterne, dateCourte, sansAccents, LIBELLE_STATUT_PLURIEL } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';

const ZONES = ['Extrême gauche', 'Gauche', 'Centre', 'Droite', 'Extrême droite'];
// Familles « radicales » (docs/design.md, 16/12/2026) : leur nom sur un second rang, entre gauche et extrême gauche (2 sur 10)
// et entre droite et extrême droite (8 sur 10), pour ne jamais les fondre dans « Gauche » ou « Droite ».
const ZONES_RADICALES = [['Gauche radicale', 22], ['Droite radicale', 78]]; // un peu vers le centre : le nom ne bute pas sur « Extrême … »
const METHODE = 'De 0 (extrême gauche) à 10 (extrême droite) : note gauche-droite du parti attribuée par des politologues (Chapel Hill Expert Survey) ; à défaut, estimation Isoloir par rapport aux partis notés.';
export const FAMILLES = {
  extreme_gauche: 'Extrême gauche', gauche_radicale: 'Gauche radicale', gauche: 'Gauche', centre_gauche: 'Centre gauche',
  centre: 'Centre', centre_droit: 'Centre droit', droite: 'Droite', droite_radicale: 'Droite radicale',
  extreme_droite: 'Extrême droite', inclassable: 'Inclassable',
};

export const echelleValide = (x) => typeof x === 'number' && isFinite(x) && x >= 0 && x <= 10;
const note = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const estEstimation = (m) => m === 'estimation';
const nomDe = (c) => c.nom || c.nom_court || deduireNomCourt(c.nom);

// ---------- Dessin de l'hémicycle ----------

// Couleurs d'hémicycle adoucies (style C) : rouge foncé, rouge, rose, jaune au centre, bleu clair, bleu, bleu nuit.
const COULEURS = ['#A3243B', '#E0445A', '#F59AB8', '#FFD43B', '#8ECFF5', '#3D7BE0', '#22306E'];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Couleur du dégradé à la note x (0 à 10). */
export function couleurA(x) {
  const t = Math.min(1, Math.max(0, x / 10)) * (COULEURS.length - 1);
  const i = Math.min(COULEURS.length - 2, Math.floor(t));
  const a = rgb(COULEURS[i]);
  const b = rgb(COULEURS[i + 1]);
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * (t - i)).toString(16).padStart(2, '0')).join('');
}

const s = (tag, attrs, ...enfants) => h(`svg:${tag}`, attrs, ...enfants);
const angle = (x) => Math.PI * (1 - x / 10); // 0 → à gauche (180°), 10 → à droite (0°)
const f2 = (v) => v.toFixed(2);
const surArc = (g, r, a) => [g.cx + r * Math.cos(a), g.cy - r * Math.sin(a)];
const point = (g, r, x) => surArc(g, r, angle(x));
function arc(g, r, x0, x1) {
  const [ax, ay] = point(g, r, x0);
  const [bx, by] = point(g, r, x1);
  return `M${f2(ax)} ${f2(ay)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(bx)} ${f2(by)}`;
}
const SEGMENTS = 72;
const FIN_POINTILLEE = 1.5; // part de la note dessinée en pointillé au bout d'une estimation
let compteur = 0;

/**
 * Arc de fond gris, dégradé (en entier, ou rempli jusqu'à une note par `remplir(x)`), graduations et noms des zones.
 * g = { cx, cy, R (rayon du milieu de l'arc), sw (épaisseur), rTexte (ligne des noms de zones),
 *       rTexte2 (second rang, noms des familles radicales), W, H }.
 */
function hemicycle(g, { plein = false, estimee = false, zones: avecZones = true } = {}) {
  const id = `hemi-${++compteur}`;
  const forme = s('path', { d: '' });
  const defs = s('defs', null,
    s('path', { id: `${id}-zones`, d: arc(g, g.rTexte, 0, 10) }),
    g.rTexte2 ? s('path', { id: `${id}-zones2`, d: arc(g, g.rTexte2, 0, 10) }) : null,
    plein ? null : s('clipPath', { id: `${id}-clip` }, forme));
  const segments = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const x0 = (i * 10) / SEGMENTS;
    const x1 = Math.min(10, ((i + 1) * 10) / SEGMENTS + 0.04); // léger recouvrement : pas de jour entre les morceaux
    segments.push(s('path', { class: 'hemi-seg', d: arc(g, g.R, x0, x1), stroke: couleurA((x0 + x1) / 2), 'stroke-width': g.sw }));
  }
  const degrade = s('g', plein ? null : { 'clip-path': `url(#${id}-clip)` }, segments);
  const bout = s('circle', { cx: f2(g.cx - g.R), cy: f2(g.cy), r: f2(g.sw / 2), fill: COULEURS[0] });
  const tirets = s('path', { class: 'hemi-tirets', d: '', 'stroke-width': g.sw });
  const graduations = !avecZones ? [] : [2, 4, 6, 8].map((x) => {
    const [ax, ay] = point(g, g.R + g.sw / 2 + 2, x);
    const [bx, by] = point(g, g.R + g.sw / 2 + 7, x);
    return s('line', { class: 'hemi-graduation', x1: f2(ax), y1: f2(ay), x2: f2(bx), y2: f2(by) });
  });
  const zones = !avecZones ? [] : ZONES.map((z, i) => s('text', { class: 'hemi-zone' },
    s('textPath', { href: `#${id}-zones`, startOffset: `${10 + 20 * i}%`, 'text-anchor': 'middle' }, z)));
  if (avecZones && g.rTexte2) {
    for (const [z, pos] of ZONES_RADICALES) {
      zones.push(s('text', { class: 'hemi-zone hemi-zone-radicale' },
        s('textPath', { href: `#${id}-zones2`, startOffset: `${pos}%`, 'text-anchor': 'middle' }, z)));
    }
  }
  const svg = s('svg', { viewBox: `0 0 ${f2(g.W)} ${f2(g.H)}`, focusable: 'false' },
    defs,
    s('path', { class: 'hemi-fond', d: arc(g, g.R, 0, 10), 'stroke-width': g.sw }),
    bout, degrade,
    plein ? s('circle', { cx: f2(g.cx + g.R), cy: f2(g.cy), r: f2(g.sw / 2), fill: COULEURS[COULEURS.length - 1] }) : null,
    tirets, graduations, zones);

  /** Remplit l'arc de la gauche jusqu'à la note x (la fin en pointillé pour une estimation). */
  const remplir = (x) => {
    if (plein) return;
    bout.style.setProperty('display', x > 0 ? '' : 'none');
    const xc = estimee ? Math.max(0, x - FIN_POINTILLEE) : x;
    if (xc <= 0) forme.setAttribute('d', '');
    else {
      const Rb = g.R + g.sw;
      const [ax, ay] = point(g, Rb, 0);
      const [bx, by] = point(g, Rb, xc);
      forme.setAttribute('d', `M${f2(g.cx)} ${f2(g.cy)}L${f2(ax)} ${f2(ay)}A${f2(Rb)} ${f2(Rb)} 0 0 1 ${f2(bx)} ${f2(by)}Z`);
    }
    tirets.setAttribute('d', estimee && x > xc ? arc(g, g.R, xc, x) : '');
    tirets.setAttribute('stroke', couleurA(x));
  };
  return { svg, remplir };
}

// ---------- Fiche candidat ----------

/** Année de la vague de l'enquête, lue dans le nom de la source (« … 2024 ») ou sa date. */
function anneeEnquete(src) {
  if (!src || typeof src !== 'object') return null;
  const m = /\b(19|20)\d{2}\b/.exec(String(src.nom || '')) || /^(\d{4})/.exec(String(src.date || ''));
  return m ? m[0] : null;
}

const mouvementReduit = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** À l'ouverture : l'aiguille monte de la gauche à sa place en 700 ms, avec un ralenti à la fin (sauf mouvement réduit). */
function animer(noeud, cible, poser) {
  if (mouvementReduit()) { poser(cible); return; }
  poser(0);
  let attente = 0;
  const demarrer = () => {
    if (!noeud.isConnected) {
      if (++attente < 120) requestAnimationFrame(demarrer); else poser(cible);
      return;
    }
    const debut = performance.now();
    const pas = (t) => {
      const k = Math.min(1, (t - debut) / 700);
      poser(cible * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(demarrer);
}

/** Étiquette affichée pour un positionnement : `etiquette`, sinon la famille, sinon null. */
export function libellePlacement(p) {
  if (!p || typeof p !== 'object') return null;
  if (typeof p.etiquette === 'string' && p.etiquette.trim()) return p.etiquette.trim();
  return FAMILLES[p.famille] || null;
}

/**
 * Petite jauge de l'en-tête de la fiche (104 × 60) : arc rempli jusqu'à la note, pastille ronde au bout
 * (cerclée de pointillés pour une estimation). Sans note : arc gris.
 */
export function miniJauge(c) {
  const p = c.positionnement && typeof c.positionnement === 'object' ? c.positionnement : null;
  const place = p && echelleValide(p.echelle);
  const estimee = place && estEstimation(p.methode_echelle);
  const G = { cx: 70, cy: 68, R: 56, sw: 14, rTexte: 60, W: 140, H: 80 };
  const dessin = hemicycle(G, { estimee, zones: false });
  dessin.svg.setAttribute('class', 'mini-jauge');
  dessin.svg.setAttribute('width', '104');
  dessin.svg.setAttribute('height', '60');
  dessin.svg.setAttribute('role', 'img');
  dessin.svg.setAttribute('aria-label', place
    ? `${note(p.echelle)} sur 10, de 0 extrême gauche à 10 extrême droite${estimee ? ' (estimation Isoloir)' : ''}`
    : 'Pas de position sur la jauge');
  if (!place) { dessin.remplir(0); return dessin.svg; }
  const bout = s('circle', { class: 'mini-bout' + (estimee ? ' estime' : ''), r: 8.5, cx: G.cx - G.R, cy: G.cy });
  dessin.svg.appendChild(bout);
  animer(dessin.svg, p.echelle, (x) => {
    dessin.remplir(x);
    const [px, py] = point(G, G.R, x);
    bout.setAttribute('cx', f2(px));
    bout.setAttribute('cy', f2(py));
  });
  return dessin.svg;
}

/** Bloc « Échiquier politique » en haut de la fiche : hémicycle, aiguille, étiquette, méthode et sources. */
export function blocPositionnement(c) {
  const p = c.positionnement && typeof c.positionnement === 'object' ? c.positionnement : null;
  const place = p && echelleValide(p.echelle);
  const estimee = place && estEstimation(p.methode_echelle);
  const etiquetteEstimee = p && estEstimation(p.methode_etiquette);
  const reperes = estimee ? liste(p.reperes).filter((r) => r && echelleValide(r.echelle)) : [];

  const G = { cx: 156, cy: 170, R: 118, sw: 17, rTexte: 142, rTexte2: 157, W: 312, H: 192 }; // noms des zones hors de portée de la pastille
  const dessin = hemicycle(G, { estimee });
  dessin.svg.setAttribute('role', 'img');
  dessin.svg.setAttribute('aria-label', place
    ? `${estimee ? 'Estimation Isoloir' : 'Note d’experts'} : ${note(p.echelle)} sur 10, de 0 extrême gauche à 10 extrême droite`
    : 'Pas de position sur la jauge');

  // Repères d'une estimation : petits traits sur l'arc ; un appui donne le parti et sa note.
  const info = h('p', { class: 'hemi-info', hidden: true, 'aria-live': 'polite' });
  for (const r of reperes) {
    const [ax, ay] = point(G, G.R - G.sw / 2 - 3, r.echelle);
    const [bx, by] = point(G, G.R + G.sw / 2 + 3, r.echelle);
    const ligne = { x1: f2(ax), y1: f2(ay), x2: f2(bx), y2: f2(by) };
    const texte = `${r.parti || 'Parti'} : ${note(r.echelle)} / 10 (note d’experts)`;
    dessin.svg.appendChild(s('g', { class: 'hemi-repere', onclick: () => { info.hidden = false; info.textContent = `Repère : ${texte}`; } },
      s('title', null, texte),
      s('line', { class: 'hemi-repere-zone', ...ligne }),
      s('line', { class: 'hemi-repere-trait', ...ligne })));
  }

  let aiguille = null;
  let pastille = null;
  if (place) {
    aiguille = s('line', { class: 'hemi-aiguille', x1: G.cx, y1: G.cy, x2: G.cx, y2: G.cy });
    dessin.svg.append(aiguille, s('circle', { class: 'hemi-moyeu', cx: G.cx, cy: G.cy, r: 5.5 }));
    pastille = h('span', { class: 'hemi-pastille' + (estimee ? ' estime' : ''), 'aria-hidden': 'true' }, bulle(c, { taille: 'siege', lien: false }));
  }
  const cadran = h('div', { class: 'hemi' + (place ? '' : ' hemi-vide') }, dessin.svg, pastille);

  const poser = (x) => {
    dessin.remplir(x);
    if (!place) return;
    const [px, py] = point(G, G.R, x);
    aiguille.setAttribute('x2', f2(px));
    aiguille.setAttribute('y2', f2(py));
    pastille.style.setProperty('left', `${((px / G.W) * 100).toFixed(3)}%`);
    pastille.style.setProperty('top', `${((py / G.H) * 100).toFixed(3)}%`);
  };
  if (!place) poser(0);
  else animer(cadran, p.echelle, poser);

  // Panneau « comment Isoloir a estimé » : justification, repères, sources.
  let panneau = null;
  let badge = null;
  if (estimee || etiquetteEstimee) {
    const quoi = estimee && etiquetteEstimee ? 'la position et l’étiquette' : estimee ? 'la position' : 'l’étiquette';
    panneau = h('div', { class: 'estimation-detail', id: `estimation-${c.id}`, hidden: true },
      h('p', { class: 'estimation-titre' }, 'Comment Isoloir a estimé ', quoi),
      p.justification ? md(p.justification, 'md estimation-justif') : h('p', { class: 'gris' }, 'Justification non renseignée.'),
      reperes.length ? h('div', { class: 'estimation-reperes' },
        h('p', { class: 'source-pre' }, 'Repères (notes d’experts des partis comparés, petits traits sur l’arc) :'),
        h('ul', null, reperes.map((r) => h('li', null, h('span', { class: 'trait-repere', 'aria-hidden': 'true' }), r.parti || 'Parti', ' : ', note(r.echelle), ' / 10')))) : null,
      liste(p.sources_estimation).length ? [h('p', { class: 'source-pre' }, 'Sources :'), listeSources(p.sources_estimation)] : null);
    badge = h('button', { class: 'badge-estimation', type: 'button', 'aria-expanded': 'false', 'aria-controls': panneau.id,
      'aria-label': `Estimation Isoloir de ${quoi} : voir comment`,
      onclick: () => { panneau.hidden = !panneau.hidden; badge.setAttribute('aria-expanded', String(!panneau.hidden)); } },
    icone('info', 15), estimee ? 'Estimation Isoloir' : 'Étiquette : estimation Isoloir');
  }

  let details;
  if (!p) {
    details = [h('div', { class: 'hemi-texte' }, h('p', { class: 'jauge-statut' }, 'Positionnement pas encore renseigné'))];
  } else {
    const etiquette = typeof p.etiquette === 'string' && p.etiquette.trim() ? p.etiquette.trim() : null;
    const famille = FAMILLES[p.famille] || null;
    const montrerFamille = famille && p.famille !== 'inclassable' && (!etiquette || sansAccents(etiquette) !== sansAccents(famille));
    const annee = anneeEnquete(p.source_echelle);
    const methode = [
      place ? h('span', { class: 'pastille hemi-note' + (estimee ? ' estime' : '') }, note(p.echelle), ' / 10') : null,
      place && !estimee ? h('span', { class: 'pastille pastille-experts' }, `Note d’experts (Chapel Hill${annee ? `, ${annee}` : ''})`) : null,
      badge,
    ].filter(Boolean);
    details = [
      h('div', { class: 'hemi-texte' },
        place ? null : h('p', { class: 'jauge-statut' }, 'Pas assez d’éléments pour le placer'),
        etiquette ? h('p', { class: 'hemi-etiquette' }, etiquette) : null,
        montrerFamille ? h('p', { class: 'hemi-famille' }, 'Famille : ', famille) : null,
        methode.length ? h('p', { class: 'hemi-methode' }, methode) : null,
        info),
      panneau,
      h('div', { class: 'jauge-sources' },
        place && !estimee ? noteExperts(p) : null,
        etiquetteEstimee ? null : source(p.source_etiquette, 'Étiquette : '),
        p.note ? h('p', { class: 'source' }, p.note) : null),
    ];
  }

  return h('section', { class: 'carte carte-jauge', id: 's-echiquier', 'aria-labelledby': 'titre-echiquier' },
    h('h2', { class: 'etiquette', id: 'titre-echiquier' }, 'Échiquier politique'),
    cadran,
    details,
    h('a', { class: 'lien-suite', href: '#/echiquier' }, 'Tous les candidats sur l’hémicycle', icone('suite', 18)));
}

/** « Note d'experts : Chapel Hill Expert Survey 2024 · parti noté : … · date » */
function noteExperts(p) {
  const src = p.source_echelle && typeof p.source_echelle === 'object' ? p.source_echelle : null;
  return h('p', { class: 'source' },
    h('span', { class: 'source-pre' }, 'Note d’experts : '),
    src ? lienExterne(src.url, src.nom || 'Chapel Hill Expert Survey') : 'Chapel Hill Expert Survey',
    p.parti_reference ? h('span', null, ', parti noté : ', p.parti_reference) : null,
    src && src.date ? h('span', { class: 'source-date' }, ' · ', dateCourte(src.date)) : null);
}

// ---------- Vue Échiquier ----------

const filtre = { statut: 'tous' };
const STATUTS = ['tous', 'declare', 'pressenti', 'retire'];

export async function vueEchiquier() {
  const index = await D.indexCandidats();
  const tous = liste(index.candidats).filter((c) => c && c.id);

  const salle = h('div', { class: 'hemi hemi-grand' });
  const listeOrdre = h('ol', { class: 'hemi-liste', 'aria-label': 'Candidats placés, de gauche à droite' });
  const echiquier = h('div', { class: 'echiquier' },
    salle,
    h('ul', { class: 'legende-echiquier', 'aria-label': 'Légende' },
      h('li', null, h('span', { class: 'rond-legende', 'aria-hidden': 'true' }), 'Note d’experts'),
      h('li', null, h('span', { class: 'rond-legende pointille', 'aria-hidden': 'true' }), 'Estimation Isoloir')),
    h('h2', { class: 'bloc-titre hemi-liste-titre' }, 'De gauche à droite'),
    listeOrdre);
  const videPlaces = h('p', { class: 'vide', hidden: true }, 'Aucun candidat n’est encore placé sur l’hémicycle.');
  const grilleNonPlaces = h('div', { class: 'grille-bulles' });
  const blocNonPlaces = h('section', { class: 'bloc', id: 'non-places' },
    h('h2', { class: 'bloc-titre' }, 'Non placés'),
    h('p', { class: 'aide' }, 'Pas assez d’éléments pour les placer, ou positionnement pas encore renseigné.'),
    grilleNonPlaces);
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  let places = [];

  const maj = () => {
    const l = tous.filter((c) => filtre.statut === 'tous' || c.statut === filtre.statut);
    places = l.filter((c) => echelleValide(c.echelle))
      .sort((a, b) => a.echelle - b.echelle || String(a.nom).localeCompare(String(b.nom), 'fr'));
    const nonPlaces = l.filter((c) => !echelleValide(c.echelle));
    videPlaces.hidden = places.length > 0;
    echiquier.hidden = !places.length;
    grilleNonPlaces.replaceChildren(...nonPlaces.map((c) => bulle(c)));
    blocNonPlaces.hidden = !nonPlaces.length;
    compte.textContent = `${places.length} placé${places.length > 1 ? 's' : ''} · ${nonPlaces.length} non placé${nonPlaces.length > 1 ? 's' : ''}`;
    for (const st of STATUTS) puces[st].setAttribute('aria-pressed', String(filtre.statut === st));
    listeOrdre.replaceChildren(...places.map(ligneOrdre));
    disposer(salle, places);
  };

  const barre = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, STATUTS.map((st) => {
    const nb = st === 'tous' ? tous.length : tous.filter((c) => c.statut === st).length;
    puces[st] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtre.statut = st; maj(); } },
      st === 'tous' ? 'Tous' : LIBELLE_STATUT_PLURIEL[st], h('span', { class: 'puce-nb' }, String(nb)));
    return puces[st];
  }));

  // La disposition dépend de la largeur réelle : on la refait quand elle change.
  let largeur = 0;
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      const w = echiquier.clientWidth;
      if (w && w !== largeur) { largeur = w; disposer(salle, places); }
    }).observe(echiquier);
  }

  maj();
  return h('div', { class: 'page' },
    barreRetour('Échiquier politique', 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Échiquier politique'),
      h('p', { class: 'aide' }, METHODE, ' Détail et sources dans chaque fiche.'),
      tous.length ? [barre, compte, echiquier, videPlaces, blocNonPlaces]
        : vide('La liste des candidats n’est pas disponible pour le moment.')));
}

/** Ligne de la liste « De gauche à droite » : pastille, nom, parti, note. */
function ligneOrdre(c) {
  const estimee = estEstimation(c.methode_echelle);
  return h('li', null, h('a', { class: 'hemi-ligne', href: `#/candidat/${c.id}` },
    h('span', { class: 'siege-liste' + (estimee ? ' estime' : '') }, bulle(c, { taille: 'siege', lien: false })),
    h('span', { class: 'hemi-ligne-texte' },
      h('span', { class: 'hemi-ligne-nom' }, nomDe(c)),
      c.parti ? h('span', { class: 'hemi-ligne-parti' }, c.parti) : null,
      FAMILLES[c.famille] && c.famille !== 'inclassable' ? h('span', { class: `hemi-ligne-famille famille-${c.famille}` }, FAMILLES[c.famille]) : null),
    h('span', { class: 'hemi-ligne-note' + (estimee ? ' estime' : '') },
      h('span', { class: 'hemi-ligne-point', style: { background: couleurA(c.echelle) }, 'aria-hidden': 'true' }),
      note(c.echelle), ' / 10', estimee ? h('span', { class: 'hemi-ligne-estim' }, 'estimation') : null)));
}

/**
 * Dessine l'hémicycle à la largeur réelle et y pose les pastilles à leur note exacte.
 * Une place déjà prise : la pastille descend d'un rang vers l'intérieur, comme les sièges d'un hémicycle ;
 * si tous les rangs sont pris à cette note, elle se décale au plus près.
 */
function disposer(salle, places) {
  const W = Math.min(salle.parentElement ? salle.parentElement.clientWidth : 0, 640);
  if (!W) {
    requestAnimationFrame(() => { if (salle.isConnected && salle.parentElement.clientWidth) disposer(salle, places); });
    return;
  }
  const P = W < 520 ? 31 : 40; // diamètre d'une pastille
  const R = W / 2 - P / 2 - 21;
  const g = { cx: W / 2, cy: R + P / 2 + 36, R, sw: Math.round(R * 0.14), rTexte: R + P / 2 + 7, rTexte2: R + P / 2 + 23, W };
  g.H = g.cy + P / 2 + 6;
  const dessin = hemicycle(g, { plein: true });
  dessin.svg.setAttribute('aria-hidden', 'true');

  const ecart = P + 3;
  const rangs = [];
  for (let r = R; r >= P * 1.3; r -= P + 4) rangs.push(r);
  const poses = [];
  const libre = (x, y) => poses.every((q) => (q.x - x) ** 2 + (q.y - y) ** 2 >= ecart * ecart);
  // Les candidats arrivent de gauche à droite : un décalage se fait vers la droite (angle plus petit),
  // pour ne jamais passer à gauche d'un candidat moins à droite ; vers la gauche seulement en dernier recours.
  const chercher = (a0, sens) => {
    const pas = ecart / (2 * R); // même pas d'angle pour tous les rangs : le décalage se lit pareil sur la note
    for (let d = 0; d * pas <= Math.PI; d++) {
      for (const r of rangs) {
        const a = a0 - sens * d * pas;
        if (a < 0 || a > Math.PI) continue;
        const [x, y] = surArc(g, r, a);
        if (libre(x, y)) return { x, y };
      }
    }
    return null;
  };
  for (const c of places) {
    const a0 = angle(c.echelle);
    let pris = chercher(a0, 1) || chercher(a0, -1);
    if (!pris) { const [x, y] = point(g, R, c.echelle); pris = { x, y }; }
    poses.push({ ...pris, c });
  }

  const sieges = poses.map(({ x, y, c }) => {
    const estimee = estEstimation(c.methode_echelle);
    const b = bulle(c, { taille: 'siege' });
    // La liste dessous donne les mêmes liens au clavier et aux lecteurs d'écran.
    b.setAttribute('tabindex', '-1');
    b.setAttribute('aria-hidden', 'true');
    b.setAttribute('title', `${nomDe(c)} : ${note(c.echelle)} sur 10${estimee ? ' (estimation Isoloir)' : ''}`);
    return h('div', { class: 'hemi-siege' + (estimee ? ' estime' : ''), style: { left: `${f2(x)}px`, top: `${f2(y)}px` } }, b);
  });
  salle.style.setProperty('width', `${W}px`);
  salle.style.setProperty('--p', `${P}px`);
  salle.replaceChildren(dessin.svg, ...sieges);
}
