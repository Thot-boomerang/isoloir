// Outils communs : construction du DOM sans innerHTML, Markdown simple, typographie, dates, liens.
// Règle : toute donnée venue du dépôt passe par des nœuds texte (createTextNode), jamais par innerHTML.

/** Typographie française : espace fine insécable avant « % : ; ! ? » et dans les guillemets. */
export function typo(texte) {
  return String(texte)
    .replace(/[ \u00A0]+([%:;!?»])/g, '\u202F$1')
    .replace(/«[ \u00A0]+/g, '«\u202F')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u202F') // « 3 404 » : pas de coupure dans un nombre
    .replace(/(\d)[ \u00A0]h[ \u00A0](?=\d{2}\b)/g, '$1\u00A0h\u00A0'); // « 11 h 55 » : pas de coupure dans une heure
}

/**
 * Crée un élément. `props` : class, attributs simples, on<Evénement> (fonctions), style (objet de propriétés CSS).
 * Les enfants texte deviennent des nœuds texte (donc échappés) ; null / false sont ignorés.
 */
export function h(tag, props, ...enfants) {
  const el = tag.includes(':') ? document.createElementNS('http://www.w3.org/2000/svg', tag.split(':')[1]) : document.createElement(tag);
  if (props) {
    for (const [cle, val] of Object.entries(props)) {
      if (val == null || val === false) continue;
      if (cle === 'class') el.setAttribute('class', val);
      else if (cle === 'style') for (const [p, v] of Object.entries(val)) el.style.setProperty(p, v);
      else if (cle.startsWith('on') && typeof val === 'function') el.addEventListener(cle.slice(2).toLowerCase(), val);
      else el.setAttribute(cle, val === true ? '' : String(val));
    }
  }
  ajouter(el, enfants);
  return el;
}

function ajouter(el, enfants) {
  for (const e of enfants) {
    if (e == null || e === false) continue;
    if (Array.isArray(e)) ajouter(el, e);
    else if (e instanceof Node) el.appendChild(e);
    else el.appendChild(document.createTextNode(typo(e)));
  }
}

/** Icône au trait (chemins SVG constants, jamais issus des données). */
export function icone(nom, taille = 22) {
  const chemins = ICONES[nom] || [];
  const svg = h('svg:svg', { viewBox: '0 0 24 24', width: taille, height: taille, fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icone' });
  for (const d of chemins) svg.appendChild(h('svg:path', { d }));
  return svg;
}
const ICONES = {
  urne: ['M4 10h16v10H4z', 'M8 10V4h8v6', 'M10 7h4'],
  globe: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M3 12h18', 'M12 3c3 3.2 3 14.8 0 18', 'M12 3c-3 3.2-3 14.8 0 18'],
  // Barre du bas : les mêmes dessins que l'app (app/…/ui/commun/Icones.kt, grille 24 × 24).
  accueil: ['M6.5 3.5h11A2.5 2.5 0 0 1 20 6v12a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V6a2.5 2.5 0 0 1 2.5-2.5z', 'M8 8.5h8', 'M8 12h8', 'M8 15.5h4.5'],
  candidats: ['M5.8 8a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0z', 'M3 19.5C3 15.5 6 13.5 9 13.5C12 13.5 15 15.5 15 19.5',
    'M14.3 8.6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z', 'M16.5 13.6C19.2 13.8 21 15.8 21 19'],
  monde: ['M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0z', 'M3.5 12h17', 'M12 3.5C9.3 6 8.2 9 8.2 12C8.2 15 9.3 18 12 20.5', 'M12 3.5C14.7 6 15.8 9 15.8 12C15.8 15 14.7 18 12 20.5'],
  essentiel: ['M7 3.5h10a1 1 0 0 1 1 1v16l-6-4.5l-6 4.5v-16a1 1 0 0 1 1-1z'],
  retour: ['M15 5l-7 7l7 7'],
  suite: ['M9 5l7 7l-7 7'],
  externe: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  agrandir: ['M14 4h6v6', 'M20 4l-6.5 6.5', 'M10 20H4v-6', 'M4 20l6.5-6.5'],
  loupe: ['M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', 'M20 20l-4-4'],
  fermer: ['M6 6l12 12', 'M18 6L6 18'],
  telecharger: ['M12 3v12', 'M8 11l4 4l4-4', 'M5 17v4h14v-4'],
  partager: ['M12 3v12', 'M8 7l4-4l4 4', 'M5 12v8h14v-8'],
  lien: ['M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1', 'M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1'],
  story: ['M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M12 9v6', 'M9 12h6'],
  egal: ['M5 9h14', 'M5 15h14'],
  different: ['M5 9h14', 'M5 15h14', 'M16 5L8 19'],
  tilde: ['M4 13c2.5-3 5-3 8 0s5.5 3 8 0'],
  euro: ['M18 7a6.5 6.5 0 1 0 0 10', 'M4 10h9', 'M4 14h9'],
  batiment: ['M12 3l8 5H4z', 'M4 10h16', 'M6 10v8', 'M10 10v8', 'M14 10v8', 'M18 10v8', 'M3 21h18', 'M4 18h16'],
  bouclier: ['M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6z'],
  feuille: ['M5 19C5 10 10 5 20 4c-1 10-6 15-15 15z', 'M5 19l8-8'],
  cases: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  echiquier: ['M3 15h18', 'M3 12v6', 'M21 12v6', 'M12 13v4', 'M9 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4z', 'M9 9v6'],
  boussole: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M15.6 8.4l-2.1 5.1l-5.1 2.1l2.1-5.1z'],
  duel: ['M4 5h6v14H4z', 'M14 5h6v14h-6z'],
  comparer: ['M4 6h10', 'M4 12h16', 'M4 18h7', 'M17 4v4', 'M9 10v4', 'M14 16v4'],
  info: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 11v5', 'M12 8h.01'],
  attention: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
  coche: ['M5 12.5l4.5 4.5L19 7.5'],
  tiret: ['M6 12h12'],
  ecart: ['M4 12h16', 'M8 8l-4 4 4 4', 'M16 8l4 4-4 4'],
  question: ['M9 9.2a3 3 0 1 1 4.6 2.5c-1 .6-1.6 1.3-1.6 2.5', 'M12 17.5h.01'],
  casserole: ['M3 11h13v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z', 'M16 12.5h5', 'M7.5 4.5c-.8 1 .8 2 0 3', 'M11.5 4.5c-.8 1 .8 2 0 3'],
  cloche: ['M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.2H4.4z', 'M10 20.6a2.1 2.1 0 0 0 4 0'],
  telecharger: ['M12 4v11', 'M7 10.5l5 5l5-5', 'M5 20h14'],
  telephone: ['M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 7 2.5z', 'M11 18.5h2'],
  ordinateur: ['M4 5h16v11H4z', 'M2 19h20'],
  hautparleur: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M15.5 9a4.2 4.2 0 0 1 0 6', 'M18.2 6.5a7.8 7.8 0 0 1 0 11'],
  pause: ['M8 5v14', 'M16 5v14'],
  stop: ['M7 7h10v10H7z'],
  reglages: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'],
  etoile: ['M12 3.5l2.6 5.4l5.9.8l-4.3 4.1l1 5.8L12 16.8l-5.2 2.8l1-5.8l-4.3-4.1l5.9-.8z'],
  calendrier: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3.5v4', 'M16 3.5v4'],
  livre: ['M4 5.5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z', 'M4 20.5a2 2 0 0 1 2-2h13v2', 'M9 8h6'],
  verif: ['M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z', 'M20 20l-4.8-4.8', 'M7.8 10.6l2 2l3.4-3.6'],
  horsligne: ['M2 8.5a15 15 0 0 1 4-2.6', 'M10 5.1a15 15 0 0 1 12 3.4', 'M5 12.5a10 10 0 0 1 3.5-2', 'M15.5 10.6a10 10 0 0 1 3.5 1.9', 'M8.5 16a5 5 0 0 1 7 0', 'M12 20h.01', 'M3 3l18 18'],
};

/** Lien externe : seulement https, nouvel onglet, sans transmettre la page d'origine. Sinon, simple texte. */
export function lienExterne(url, ...contenu) {
  if (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url)) {
    return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'lien-ext' }, ...contenu);
  }
  return h('span', null, ...contenu);
}

/** Une source `{ nom, url, date }` en une ligne. */
export function source(s, prefixe) {
  if (!s || typeof s !== 'object') return null;
  const nom = s.nom || nomDomaine(s.url) || 'Source';
  return h('p', { class: 'source' },
    prefixe ? h('span', { class: 'source-pre' }, prefixe) : null,
    lienExterne(s.url, nom),
    s.date ? h('span', { class: 'source-date' }, ' · ', dateCourte(s.date)) : null);
}

/** Nom court d'une source : la partie avant « — » (« franceinfo — Titre de l'article » → « franceinfo »). */
export function nomCourtSource(s) {
  const nom = s && typeof s.nom === 'string' && s.nom.trim() ? s.nom : '';
  if (nom) return nom.split(/\s+[—–-]\s+/)[0];
  return (s && nomDomaine(s.url)) || 'Source';
}

/** Source réduite à une petite ligne : « Source : franceinfo, 18 sept. 2026 ». */
export function sourceMini(s, prefixe = 'Source : ') {
  if (!s || typeof s !== 'object') return null;
  return h('p', { class: 'source-mini' }, prefixe, lienExterne(s.url, nomCourtSource(s)), s.date ? `, ${dateCourte(s.date)}` : null);
}

export function listeSources(sources) {
  const l = (Array.isArray(sources) ? sources : []).filter((s) => s && typeof s === 'object');
  if (!l.length) return null;
  return h('ul', { class: 'sources' }, l.map((s) => h('li', null, source(s))));
}

function nomDomaine(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---------- Markdown simple : paragraphes, listes, gras, italique, liens https ----------

/** Rend un Markdown simple en nœuds DOM. Tout le reste (HTML compris) est affiché comme du texte. */
export function md(texte, classe = 'md') {
  if (typeof texte !== 'string' || !texte.trim()) return null;
  const racine = h('div', { class: classe });
  const blocs = texte.replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  for (const bloc of blocs) {
    const lignes = bloc.split('\n').filter((l) => l.trim());
    if (!lignes.length) continue;
    const puces = lignes.every((l) => /^\s*[-*•]\s+/.test(l));
    const nums = lignes.every((l) => /^\s*\d+[.)]\s+/.test(l));
    if (puces || nums) {
      const liste = h(nums ? 'ol' : 'ul');
      for (const l of lignes) liste.appendChild(h('li', null, enLigne(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))));
      racine.appendChild(liste);
    } else if (lignes.length === 1 && /^#{1,6}\s+/.test(lignes[0])) {
      racine.appendChild(h('p', { class: 'md-titre' }, enLigne(lignes[0].replace(/^#{1,6}\s+/, ''))));
    } else {
      const p = h('p');
      lignes.forEach((l, i) => {
        if (i) p.appendChild(h('br'));
        ajouter(p, [enLigne(l.replace(/^#{1,6}\s+/, ''))]);
      });
      racine.appendChild(p);
    }
  }
  return racine;
}

/** Éléments en ligne : **gras**, *italique*, [texte](https://…). */
function enLigne(t) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;
  let dernier = 0; let m;
  while ((m = re.exec(t))) {
    if (m.index > dernier) out.push(t.slice(dernier, m.index));
    if (m[1] != null) out.push(h('strong', null, enLigne(m[1])));
    else if (m[2] != null) out.push(h('em', null, m[2]));
    else out.push(lienExterne(m[4], m[3]));
    dernier = re.lastIndex;
  }
  if (dernier < t.length) out.push(t.slice(dernier));
  return out;
}

// ---------- Dates (heure de Paris) ----------

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 2026-12-14 » → « 14 déc. 2026 » ; « 2017 » ou « 2017-06 » restent lisibles ; une date-heure est ramenée à Paris. */
export function dateCourte(s, longue = false) {
  if (typeof s !== 'string') return '';
  const mois = longue ? MOIS_LONGS : MOIS;
  if (s.length > 10 && s.includes('T')) {
    const p = partiesParis(s);
    return p ? `${p.j} ${mois[p.m - 1]} ${p.a}` : s;
  }
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s);
  if (!m) return s;
  if (!m[2]) return m[1];
  if (!m[3]) return `${mois[+m[2] - 1] || ''} ${m[1]}`.trim();
  return `${+m[3]} ${mois[+m[2] - 1]} ${m[1]}`;
}

/** Date-heure ISO → « 14 déc. à 16 h 40 » (heure de Paris). */
export function dateHeure(iso, avecAnnee = false) {
  const p = partiesParis(iso);
  if (!p) return '';
  return `${p.j} ${MOIS[p.m - 1]}${avecAnnee ? ' ' + p.a : ''} à ${p.h} h ${String(p.min).padStart(2, '0')}`;
}

/**
 * Date d'une info, relative au jour présent, en heure de Paris : « Aujourd'hui, 9 h 40 », « Hier, 18 h »,
 * « Le 12 déc., 9 h 40 », « Le 3 mars 2025 » (année seulement si ce n'est pas l'année en cours).
 * Accepte une date-heure ISO avec fuseau ou une date seule `AAAA-MM-JJ` (alors sans heure). Vide si illisible.
 */
export function dateRelative(s, maintenant = new Date()) {
  if (typeof s !== 'string') return '';
  let p;
  const seule = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (seule) p = { a: +seule[1], m: +seule[2], j: +seule[3] };
  else if (s.includes('T')) p = partiesParis(s);
  if (!p || !(p.m >= 1 && p.m <= 12 && p.j >= 1 && p.j <= 31)) return '';
  const auj = partiesParis(maintenant.toISOString());
  const ecart = Math.round((Date.UTC(auj.a, auj.m - 1, auj.j) - Date.UTC(p.a, p.m - 1, p.j)) / 86400000);
  const h = seule ? '' : `${p.h} h${p.min ? ' ' + String(p.min).padStart(2, '0') : ''}`;
  let jour;
  if (ecart === 0) jour = 'Aujourd’hui';
  else if (ecart === 1) jour = 'Hier';
  else if (ecart === -1) jour = 'Demain';
  else jour = `Le ${p.j === 1 ? '1er' : p.j} ${MOIS[p.m - 1]}${p.a !== auj.a ? ' ' + p.a : ''}`;
  return h ? `${jour}, ${h}` : jour;
}

const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];

/** Parties (heure de Paris) d'une date-heure ISO, ou d'une date seule `AAAA-MM-JJ` (alors `seule` et sans heure). */
function partiesDate(s) {
  if (typeof s !== 'string') return null;
  const seule = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const p = seule ? { a: +seule[1], m: +seule[2], j: +seule[3], seule: true } : (s.includes('T') ? partiesParis(s) : null);
  return p && p.m >= 1 && p.m <= 12 && p.j >= 1 && p.j <= 31 ? p : null;
}
const ecartJours = (p, auj) => Math.round((Date.UTC(auj.a, auj.m - 1, auj.j) - Date.UTC(p.a, p.m - 1, p.j)) / 86400000);
const heureCourte = (p) => `${p.h} h${p.min ? ' ' + String(p.min).padStart(2, '0') : ''}`;
/** « Jeu. 18 déc. » (année ajoutée si ce n'est pas celle de `auj`). */
const jourCourt = (p, auj) => `${JOURS[new Date(Date.UTC(p.a, p.m - 1, p.j)).getUTCDay()]} ${p.j === 1 ? '1er' : p.j} ${MOIS[p.m - 1]}${auj && p.a !== auj.a ? ' ' + p.a : ''}`;

/**
 * Date d'une carte d'article (contrat, « fil.json ») : « Aujourd'hui · 19 h 40 », « Hier · 8 h 15 », puis « Mar. 15 déc. ».
 * `avecHeure` : l'heure aussi pour les jours plus anciens (« Mar. 15 déc. · 14 h 20 », haut d'un article). Vide si illisible.
 */
export function dateCarte(s, { maintenant = new Date(), avecHeure = false } = {}) {
  const p = partiesDate(s);
  if (!p) return '';
  const auj = partiesParis(maintenant.toISOString());
  const ecart = ecartJours(p, auj);
  const jour = ecart === 0 ? 'Aujourd’hui' : ecart === 1 ? 'Hier' : jourCourt(p, auj);
  return !p.seule && (ecart === 0 || ecart === 1 || avecHeure) ? `${jour} · ${heureCourte(p)}` : jour;
}

/** Tampon en haut à droite d'une carte (22/12/2026) : le jour seul, « Aujourd’hui », « Hier », « Mar. 15 déc. ». */
export function dateTampon(s, options) {
  return dateCarte(s, options).split(' · ')[0];
}

/** Date du jour pour l'en-tête : « Jeu. 18 déc. » (heure de Paris). */
export function dateDuJour(maintenant = new Date()) {
  return jourCourt(partiesParis(maintenant.toISOString()));
}

/** Sous la date du jour : « mis à jour à 11 h 55 », « mis à jour hier à 19 h 55 », « mis à jour le 15 déc. à 19 h 55 ». */
export function misAJour(iso, maintenant = new Date()) {
  const p = partiesDate(iso);
  if (!p || p.seule) return '';
  const auj = partiesParis(maintenant.toISOString());
  const ecart = ecartJours(p, auj);
  const quand = ecart === 0 ? '' : ecart === 1 ? 'hier ' : `le ${p.j === 1 ? '1er' : p.j} ${MOIS[p.m - 1]}${p.a !== auj.a ? ' ' + p.a : ''} `;
  return `mis à jour ${quand}à ${heureCourte(p)}`;
}

export function heure(iso) {
  const p = partiesParis(iso);
  return p ? `${p.h} h ${String(p.min).padStart(2, '0')}` : '';
}

function partiesParis(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const o = {};
  for (const x of f.formatToParts(d)) o[x.type] = x.value;
  return { a: +o.year, m: +o.month, j: +o.day, h: +o.hour, min: +o.minute };
}

// ---------- Divers ----------

/** Couleur `#RRGGBB` valide, sinon gris. */
export function couleurSure(c) {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#777777';
}

/** Texte lisible (noir ou blanc) sur une couleur de fond. */
export function texteSur(c) {
  const v = couleurSure(c);
  const lin = (i) => { const x = parseInt(v.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#FFFFFF' : '#111111';
}

export function sansAccents(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Recherche : minuscules sans accents ; tirets, apostrophes et ponctuation deviennent des espaces (comme l'app 1.12). */
export function normaliserRecherche(s) {
  return sansAccents(s).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * Recherche de l'onglet Candidats (même règle que l'app 1.12) : chaque mot tapé doit se trouver dans le nom complet,
 * le nom court ou le parti. Les noms d'abord (un mot du nom qui commence par la recherche, puis un nom qui contient
 * tous les mots), puis les partis ; à rang égal, l'ordre de la liste. Recherche vide : liste vide.
 */
export function filtrerCandidats(candidats, recherche) {
  const requete = normaliserRecherche(recherche);
  if (!requete) return [];
  const mots = requete.split(' ');
  return (Array.isArray(candidats) ? candidats : []).map((c, i) => {
    if (!c) return null;
    const noms = normaliserRecherche([c.nom || c.id, c.nom_court].filter(Boolean).join(' '));
    const tout = `${noms} ${normaliserRecherche(c.parti || '')}`;
    if (!mots.every((m) => tout.includes(m))) return null;
    const rang = ` ${noms}`.includes(` ${requete}`) ? 0 : mots.every((m) => noms.includes(m)) ? 1 : 2;
    return { c, rang, i };
  }).filter(Boolean).sort((a, b) => a.rang - b.rang || a.i - b.i).map((x) => x.c);
}

export function initiales(nom) {
  return String(nom || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join('');
}

export const idValide = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,120}$/.test(id);

export const liste = (x) => (Array.isArray(x) ? x.filter((e) => e != null) : []);

export function pourcent(v) {
  return typeof v === 'number' && isFinite(v) ? `${v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u202F%` : '–';
}

/**
 * Adresse d'une photo, seulement depuis la liste blanche : les photos hébergées dans le dépôt des éditions
 * (`photos/` sur raw.githubusercontent.com, règle du 15/12/2026), et Wikimedia par compatibilité avec les anciennes fiches.
 * Pour Wikimedia, une vignette (évite de télécharger la photo d'origine, parfois de plusieurs Mo).
 */
export function vignette(url, largeur) {
  if (typeof url !== 'string') return null;
  if (/^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[\w.-]+\/photos\/[\w.-]+$/.test(url)) return url;
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+)$/.exec(url);
  if (!m) return /^https:\/\/upload\.wikimedia\.org\//.test(url) ? url : null;
  const ext = m[3].toLowerCase().split('.').pop();
  const suffixe = ext === 'svg' ? '.png' : (['tif', 'tiff', 'pdf', 'webm'].includes(ext) ? null : '');
  if (suffixe == null) return url;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${m[2]}/${m[3]}/${largeur}px-${m[3]}${suffixe}`;
}

/** Section titrée ; rien si le contenu est vide (on masque l'absent). */
export function section(titre, contenu, props = {}) {
  const c = liste([].concat(contenu)).filter(Boolean);
  if (!c.length) return null;
  return h('section', { class: 'bloc ' + (props.class || ''), id: props.id },
    h('h2', { class: 'bloc-titre' }, titre), c);
}

export const LIBELLE_STATUT = { declare: 'Candidature déclarée', pressenti: 'Candidature envisagée', retire: 'Candidature retirée' };
export const LIBELLE_STATUT_PLURIEL = { declare: 'Déclarés', pressenti: 'Pressentis', retire: 'Retirés' };
export const INSTITUTIONS = { AN: 'Assemblée nationale', Senat: 'Sénat', PE: 'Parlement européen' };
export const RUBRIQUES = {
  sondage: 'Sondage', discours: 'Discours', campagne: 'Campagne', programme: 'Programmes', coulisses: 'Potins', monde: 'Monde',
};
