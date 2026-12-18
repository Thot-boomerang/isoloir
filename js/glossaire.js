// Mots expliqués (contrat, « glossaire.json ») : dans le texte des articles, de L'essentiel, des fiches et des
// « Vrai ou faux ? », la première occurrence de chaque terme est soulignée en pointillé ; un toucher (ou Entrée au clavier)
// ouvre une petite fenêtre avec le terme, la définition et l'exemple. Elle se ferme au toucher ailleurs, avec Échap,
// avec son bouton ou en changeant de page. Page « Lexique » : #/lexique, tous les termes par thème.
// Repérage : sans tenir compte de la casse ni des accents, sur des mots entiers, la variante la plus longue d'abord ;
// jamais dans un titre, un lien, un bouton, une source ni une citation entre guillemets.
import { h, icone, md, sourceMini, liste } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, vide, puceAncre } from './composants.js';

export const THEMES = {
  institutions: 'Institutions', election: 'L’élection', economie: 'Économie', international: 'International', justice: 'Justice', medias: 'Médias',
};

// ---------- Repérage (fonctions pures, testées dans tests/nouveautes.html) ----------

const MOT = /[\p{L}\p{N}]/u;

/** Forme de comparaison d'un texte, et pour chaque caractère obtenu sa place dans le texte d'origine. */
export function normaliser(s) {
  let texte = '';
  const index = [];
  const src = String(s || '');
  for (let i = 0; i < src.length; i++) {
    let c = src[i];
    if (c === '\u00A0' || c === '\u202F' || c === '\u2009') c = ' ';
    else if (c === '\u2019' || c === '\u2018' || c === '\u02BC') c = '\'';
    else if (c === '\u2011' || c === '\u2010') c = '-';
    const n = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const x of n) { texte += x; index.push(i); }
  }
  index.push(src.length);
  return { texte, index };
}

/** Prépare la liste des formes à chercher : `{ termes: Map(id → terme), motifs: [{ id, motif }] }`, la plus longue d'abord. */
export function preparerGlossaire(termes) {
  const parId = new Map();
  const motifs = [];
  for (const t of liste(termes)) {
    if (!t || !t.id || parId.has(t.id)) continue;
    parId.set(t.id, t);
    const vus = new Set();
    for (const forme of [t.terme, ...liste(t.variantes)]) {
      const m = normaliser(String(forme).trim()).texte.replace(/\s+/g, ' ');
      if (m.length >= 2 && !vus.has(m)) { vus.add(m); motifs.push({ id: t.id, motif: m }); }
    }
  }
  motifs.sort((a, b) => b.motif.length - a.motif.length);
  return { termes: parId, motifs };
}

/**
 * Les passages à souligner dans un texte : `[{ debut, fin, id }]` (places dans le texte d'origine), un seul par terme,
 * en sautant les termes de `dejaVus` et le texte entre guillemets. `guillemets` : état au début (texte coupé en plusieurs
 * morceaux) ; la fonction renvoie aussi l'état à la fin.
 */
export function reperer(texte, glossaire, dejaVus = new Set(), guillemets = 0) {
  const src = String(texte || '');
  // Masque des guillemets : « … », “ … ” et "…".
  const dedans = new Uint8Array(src.length);
  let prof = guillemets;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '«' || c === '“') { prof++; dedans[i] = 1; } else if (c === '»' || c === '”') { dedans[i] = 1; prof = Math.max(0, prof - 1); } else if (c === '"') { dedans[i] = 1; prof = prof ? prof - 1 : prof + 1; } else dedans[i] = prof > 0 ? 1 : 0;
  }
  const { texte: n, index } = normaliser(src);
  const trouves = [];
  for (const { id, motif } of glossaire.motifs) {
    if (dejaVus.has(id)) continue;
    for (let k = n.indexOf(motif); k !== -1; k = n.indexOf(motif, k + 1)) {
      const avant = k > 0 ? n[k - 1] : '';
      const apres = n[k + motif.length] || '';
      if ((avant && MOT.test(avant) && MOT.test(motif[0])) || (apres && MOT.test(apres) && MOT.test(motif[motif.length - 1]))) continue;
      const debut = index[k];
      const fin = index[k + motif.length - 1] + 1;
      if (dedans[debut] || dedans[fin - 1]) continue;
      trouves.push({ debut, fin, id });
    }
  }
  // Ordre de lecture ; à même place, le plus long gagne ; pas de chevauchement ; un seul passage par terme.
  trouves.sort((a, b) => a.debut - b.debut || (b.fin - b.debut) - (a.fin - a.debut));
  const pris = new Set();
  const garde = [];
  let bout = -1;
  for (const t of trouves) {
    if (t.debut < bout || pris.has(t.id)) continue;
    garde.push(t);
    pris.add(t.id);
    bout = t.fin;
  }
  return { passages: garde, guillemets: prof };
}

// ---------- Dans la page ----------

// Jamais dans un titre, un lien, un bouton, une citation, une source, une étiquette.
const EXCLURE = 'h1,h2,h3,h4,h5,h6,a,button,summary,label,input,select,textarea,blockquote,q,figcaption,cite,time,svg,'
  + '.citation,.verif-citation,.source,.source-mini,.sources,.etiquette,.mot-glossaire,.carte-article,.vote-pastille,.badge-verdict,[data-sans-glossaire]';
const BLOC = 'p,li,div,section,article,aside,figure,dd,td';

/**
 * Souligne les mots du glossaire dans `zones` (éléments, dans l'ordre de lecture), la première fois seulement :
 * `dejaVus` est partagé par toute la page. `glossaire` : résultat de preparerGlossaire, ou null (rien à faire).
 */
export function souligner(zones, glossaire, dejaVus = new Set()) {
  if (!glossaire || !glossaire.motifs.length) return dejaVus;
  for (const racine of liste([].concat(zones))) {
    if (!(racine instanceof Element)) continue;
    const noeuds = [];
    const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, {
      acceptNode: (t) => {
        const p = t.parentElement;
        if (!p || !t.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const ex = p.closest(EXCLURE);
        return ex && (ex === racine || racine.contains(ex)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let t = marcheur.nextNode(); t; t = marcheur.nextNode()) noeuds.push(t);
    let blocAvant = null;
    let guillemets = 0;
    for (const t of noeuds) {
      const bloc = t.parentElement.closest(BLOC);
      if (bloc !== blocAvant) { guillemets = 0; blocAvant = bloc; }
      const r = reperer(t.nodeValue, glossaire, dejaVus, guillemets);
      guillemets = r.guillemets;
      if (!r.passages.length) continue;
      const frag = document.createDocumentFragment();
      let pos = 0;
      for (const p of r.passages) {
        if (p.debut > pos) frag.appendChild(document.createTextNode(t.nodeValue.slice(pos, p.debut)));
        frag.appendChild(motSouligne(t.nodeValue.slice(p.debut, p.fin), glossaire.termes.get(p.id)));
        dejaVus.add(p.id);
        pos = p.fin;
      }
      if (pos < t.nodeValue.length) frag.appendChild(document.createTextNode(t.nodeValue.slice(pos)));
      t.replaceWith(frag);
    }
  }
  return dejaVus;
}

let glossairePrepare = null;
/** Le glossaire préparé (lu une fois par visite), ou null s'il manque. */
export async function glossaireDeLaPage() {
  if (!glossairePrepare) {
    glossairePrepare = D.glossaireLu().then((t) => (t && t.length ? preparerGlossaire(t) : null));
    glossairePrepare.then((g) => { if (!g) glossairePrepare = null; }); // absent : on réessaiera à la page suivante
  }
  return glossairePrepare;
}

/** Raccourci : lit le glossaire et souligne les zones (rien si le fichier manque). */
export async function soulignerPage(zones) {
  const g = await glossaireDeLaPage().catch(() => null);
  return souligner(zones, g);
}

let compteur = 0;
function motSouligne(texte, terme) {
  // Un <span> plutôt qu'un <button> : un terme de plusieurs mots peut passer à la ligne au milieu du texte.
  const el = h('span', { class: 'mot-glossaire', role: 'button', tabindex: '0', 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
    title: `Définition : ${terme.terme}` }, texte);
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); basculer(el, terme); });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer(el, terme, true); }
  });
  return el;
}

// ---------- Petite fenêtre de définition ----------

let ouverte = null; // { fenetre, cible, fermer }

function basculer(cible, terme, clavier = false) {
  if (ouverte && ouverte.cible === cible) { ouverte.fermer(true); return; }
  if (ouverte) ouverte.fermer(false);
  ouvrir(cible, terme, clavier);
}

function ouvrir(cible, terme, clavier) {
  const id = `definition-${++compteur}`;
  const fermerBtn = h('button', { type: 'button', class: 'definition-fermer', 'aria-label': 'Fermer la définition' }, icone('fermer', 18));
  const fenetre = h('div', { class: 'definition', id, role: 'dialog', 'aria-labelledby': `${id}-t`, tabindex: '-1' },
    h('div', { class: 'definition-tete' },
      h('p', { class: 'definition-terme', id: `${id}-t` }, terme.terme),
      fermerBtn),
    h('p', { class: 'definition-texte' }, terme.definition),
    terme.exemple ? h('p', { class: 'definition-exemple' }, h('strong', null, 'Exemple : '), terme.exemple) : null,
    h('a', { class: 'definition-lien', href: '#/lexique' }, 'Tous les mots expliqués', icone('suite', 16)));
  document.body.appendChild(fenetre);
  placer(fenetre, cible);
  cible.setAttribute('aria-expanded', 'true');
  cible.setAttribute('aria-controls', id);

  const horsFenetre = (e) => {
    if (fenetre.contains(e.target) || cible.contains(e.target)) return;
    fermer(false);
  };
  const touche = (e) => { if (e.key === 'Escape') { e.preventDefault(); fermer(true); } };
  const quitter = () => fermer(false);
  function fermer(rendreFocus) {
    if (!ouverte || ouverte.fenetre !== fenetre) return;
    ouverte = null;
    fenetre.remove();
    cible.setAttribute('aria-expanded', 'false');
    cible.removeAttribute('aria-controls');
    document.removeEventListener('pointerdown', horsFenetre, true);
    document.removeEventListener('keydown', touche, true);
    window.removeEventListener('hashchange', quitter);
    window.removeEventListener('resize', quitter);
    if (rendreFocus && cible.isConnected) cible.focus({ preventScroll: true });
  }
  fermerBtn.addEventListener('click', () => fermer(true));
  document.addEventListener('pointerdown', horsFenetre, true);
  document.addEventListener('keydown', touche, true);
  window.addEventListener('hashchange', quitter);
  window.addEventListener('resize', quitter);
  ouverte = { fenetre, cible, fermer };
  if (clavier) fenetre.focus({ preventScroll: true });
}

/** Sous le mot (au-dessus s'il n'y a pas la place), sans dépasser de l'écran. */
function placer(fenetre, cible) {
  const r = cible.getClientRects()[0] || cible.getBoundingClientRect();
  const marge = 12;
  const largeur = Math.min(340, window.innerWidth - 2 * marge);
  fenetre.style.width = `${largeur}px`;
  const gauche = Math.min(Math.max(r.left + r.width / 2 - largeur / 2, marge), window.innerWidth - marge - largeur);
  const hauteur = fenetre.offsetHeight;
  const bas = window.innerHeight - 72; // la barre d'onglets du bas
  const dessous = r.bottom + 8 + hauteur <= bas || r.top - 8 - hauteur < marge;
  const haut = dessous ? r.bottom + 8 : r.top - 8 - hauteur;
  fenetre.style.left = `${gauche + window.scrollX}px`;
  fenetre.style.top = `${haut + window.scrollY}px`;
  fenetre.classList.toggle('au-dessus', !dessous);
}

// ---------- Page « Lexique » ----------

export async function vueLexique() {
  const termes = await D.glossaireLu();
  const page = h('div', { class: 'page page-lexique' }, barreRetour('Lexique', 'presidentielle'));
  const contenu = h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Lexique'));
  page.appendChild(contenu);
  if (!termes || !termes.length) {
    contenu.appendChild(vide('Le lexique arrive bientôt : les mots de la politique, expliqués simplement.'));
    return page;
  }
  const parTheme = Object.keys(THEMES).map((th) => [th, termes.filter((t) => t.theme === th)
    .sort((a, b) => a.terme.localeCompare(b.terme, 'fr', { sensitivity: 'base' }))]).filter(([, l]) => l.length);
  contenu.append(...[
    h('p', { class: 'aide lexique-intro' }, `${termes.length} mot${termes.length > 1 ? 's' : ''} de la politique, expliqués simplement. Dans les textes, ils sont `,
      h('span', { class: 'mot-glossaire exemple-souligne' }, 'soulignés en pointillé'), ' : touchez-les pour lire la définition.'),
    parTheme.length > 1 ? h('nav', { class: 'puces-ancres', 'aria-label': 'Thèmes du lexique' }, parTheme.map(([th, l]) => puceAncre(`${THEMES[th]} (${l.length})`, `lexique-${th}`))) : null,
    parTheme.map(([th, l]) => h('section', { class: 'bloc', id: `lexique-${th}` },
      h('h2', { class: 'bloc-titre' }, THEMES[th]),
      h('div', { class: 'lexique-liste' }, l.map((t) => h('article', { class: 'lexique-terme', id: `terme-${t.id.replace(/[^a-z0-9-]/gi, '')}` },
        h('h3', { class: 'lexique-mot' }, t.terme),
        t.variantes.length ? h('p', { class: 'lexique-variantes' }, 'Aussi : ', t.variantes.join(', ')) : null,
        md(t.definition, 'md lexique-definition'),
        t.exemple ? h('p', { class: 'lexique-exemple' }, h('strong', null, 'Exemple : '), t.exemple) : null,
        t.sources.length ? sourceMini(t.sources[0]) : null))))),
  ].flat().filter(Boolean));
  return page;
}
