// Grand format (contrat, « Grand format », 22/12/2026) : l'article long et illustré de la semaine.
// - #/grand-format : sous-onglet de L'essentiel, les 10 derniers en grandes cartes ;
// - accueil : la carte « Grand format de la semaine », 7 jours, tant que l'article n'a pas été ouvert sur cet appareil ;
// - #/grand-format/<id> : la page de lecture (photo d'ouverture, blocs, images à agrandir, sources repliées).
// Tout est facultatif : index absent, bloc inconnu ou champ manquant, l'élément est simplement absent.
import { h, md, icone, liste, source, listeSources, lienExterne, nomCourtSource, dateTampon } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, enTete, sousOnglets, vide } from './composants.js';
import { lirePhoto, imgPhoto, legendePhoto, urlVisuelSure } from './image-article.js';
import { point, liensFiches, candidatsCites } from './article.js';
import { boutonEcouter, texteLisible } from './ecouter.js';
import { boutonPartager } from './partager.js';
import { storyDe } from './story.js';
import { soulignerPage } from './glossaire.js';
import { loupePossible, montrerFenetre, ouvrirLoupe } from './loupe.js';

const LEGENDE_MAX = 220;
const JOURS_ACCUEIL = 7;
const PHRASE_SOURCES = 'Cet article s’appuie sur des reportages et documents publiés, cités ci-dessous.';

const texte = (x, max = 5000) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// ---------- Lecture d'un article (fonctions pures, testées dans tests/grand-format.html) ----------

/** Une carte ou un graphique de la rédaction, ou null. Sans dimensions lisibles : 16:9 en attendant l'image. */
export function lireVisuel(b, options) {
  const src = urlVisuelSure(b.url, options);
  if (!src) return null;
  const cote = (x) => (Number.isFinite(x) && x >= 1 && x <= 10000 ? Math.round(x) : null);
  const l = cote(b.largeur); const ht = cote(b.hauteur);
  return {
    type: 'visuel', src, largeur: l && ht ? l : 1600, hauteur: l && ht ? ht : 900, alt: texte(b.alt, 1000), legende: texte(b.legende, LEGENDE_MAX),
    sources: liste(b.sources).filter((s) => objet(s) && (texte(s.nom) || texte(s.url))),
  };
}

/** Les blocs affichables, dans l'ordre : un type inconnu, un texte vide ou une image refusée sont ignorés. */
export function lireBlocs(blocs, options = {}) {
  return liste(blocs).filter(objet).map((b) => {
    if (b.type === 'photo') return lirePhoto(b, { ...options, legendeMax: LEGENDE_MAX });
    if (b.type === 'visuel') return lireVisuel(b, options);
    const t = texte(b.texte);
    if (!t) return null;
    if (b.type === 'texte' || b.type === 'intertitre') return { type: b.type, texte: t };
    if (b.type === 'citation') return { type: 'citation', texte: t, auteur: texte(b.auteur, 200), source: objet(b.source) ? b.source : null };
    return null;
  }).filter(Boolean);
}

/** « 6 min de lecture », ou null sans durée lisible. */
export const duree = (a) => (Number.isInteger(a.minutes) && a.minutes > 0 ? `${a.minutes} min de lecture` : null);

/** Ce que lit « Écouter » : titre, chapô, intertitres, paragraphes et citations ; ni légendes ni sources. */
export function texteGrandFormat(a, blocs = lireBlocs(a.blocs)) {
  return [point(texte(a.titre)), point(texteLisible(texte(a.chapo))), ...blocs.map((b) => {
    if (b.type === 'texte') return texteLisible(b.texte);
    if (b.type === 'intertitre') return point(b.texte);
    if (b.type === 'citation') return `${b.auteur ? `${b.auteur} : ` : 'Citation : '}« ${b.texte} ».`;
    return '';
  })].filter(Boolean).join(' ');
}

/** L'article à annoncer sur l'accueil : le plus récent, dans les 7 jours après sa parution, s'il n'a pas été ouvert ; sinon null. */
export function grandFormatAccueil(articles, lus = [], maintenant = Date.now()) {
  const a = liste(articles)[0];
  const age = a ? maintenant - Date.parse(a.publie_le) : NaN;
  return age >= 0 && age < JOURS_ACCUEIL * 86400000 && !lus.includes(a.id) ? a : null;
}

// ---------- Articles ouverts (mémoire de l'appareil seulement) ----------

const CLE_LUS = 'actu.grandformat.lus';
let lusVisite = []; // si le stockage est bloqué : vaut au moins pour la visite
export function grandsFormatsOuverts() {
  let l = null;
  try { l = JSON.parse(localStorage.getItem(CLE_LUS) || '[]'); } catch { l = null; }
  return [...lusVisite, ...liste(l).filter(D.idGrandFormat)];
}
export function noterGrandFormatOuvert(id) {
  const l = [id, ...grandsFormatsOuverts().filter((x) => x !== id)].slice(0, 20);
  lusVisite = l;
  try { localStorage.setItem(CLE_LUS, JSON.stringify(l)); } catch { /* stockage bloqué */ }
}

// ---------- Cartes : accueil et liste ----------

/** La photo d'une carte (décorative : le titre dit tout), ou null. Si elle ne charge pas, `sansPhoto` est appelé. */
function photoCarte(a, sansPhoto) {
  const photo = lirePhoto(a.image);
  if (!photo) return null;
  const img = imgPhoto(photo, { alt: '' });
  const cadre = h('span', { class: 'image-cadre' }, img);
  img.addEventListener('error', () => { cadre.remove(); if (sansPhoto) sansPhoto(); }, { once: true });
  return cadre;
}

/** Carte « Grand format de la semaine » de l'accueil, ou null (règles : grandFormatAccueil). */
export async function carteGrandFormatAccueil() {
  const a = grandFormatAccueil(await D.grandsFormatsLus(), grandsFormatsOuverts());
  if (!a) return null;
  return h('a', { class: 'gf-accueil', href: `#/grand-format/${a.id}` },
    photoCarte(a),
    h('span', { class: 'gf-accueil-corps' },
      h('span', { class: 'etiquette' }, 'Grand format de la semaine'),
      h('strong', { class: 'gf-accueil-titre' }, a.titre),
      duree(a) ? h('span', { class: 'gf-duree' }, duree(a)) : null));
}

// ---------- Fenêtre d'annonce, à l'ouverture du site (27/12/2026) ----------

const CLE_ANNONCE = 'actu.grandformat.annonce';

/** L'article à annoncer en fenêtre : celui de la carte d'accueil, s'il n'a pas déjà été annoncé sur cet appareil ; sinon null. */
export function grandFormatAAnnoncer(articles, lus = [], annonce = null, maintenant = Date.now()) {
  const a = grandFormatAccueil(articles, lus, maintenant);
  return a && a.id !== annonce ? a : null;
}

/** Fenêtre « Grand format de la semaine » : photo, titre, chapô, « Lire l'article » et « Plus tard ». Renvoie la fenêtre. */
export function ouvrirAnnonce(a) {
  const lire = h('a', { class: 'gf-annonce-lire', href: `#/grand-format/${a.id}` }, 'Lire l’article');
  const plusTard = h('button', { type: 'button', class: 'gf-annonce-plus-tard' }, 'Plus tard');
  const fenetre = h('dialog', { class: 'gf-annonce', 'aria-labelledby': 'titre-annonce-gf' },
    h('div', { class: 'gf-annonce-defile' },
      photoCarte(a),
      h('div', { class: 'gf-annonce-corps' },
        h('p', { class: 'etiquette' }, 'Grand format de la semaine'),
        h('h2', { id: 'titre-annonce-gf', class: 'gf-annonce-titre' }, a.titre),
        texte(a.chapo) ? h('p', { class: 'gf-annonce-chapo' }, texte(a.chapo)) : null,
        duree(a) ? h('p', { class: 'gf-duree' }, duree(a)) : null)),
    h('div', { class: 'gf-annonce-boutons' }, lire, plusTard));
  // « Lire » change de page : montrerFenetre referme alors la fenêtre.
  plusTard.addEventListener('click', () => fenetre.close());
  montrerFenetre(fenetre);
  return fenetre;
}

/**
 * Annonce le Grand format de la semaine, une seule fois par article. `possible` est relu après le chargement : le lecteur a
 * pu changer de page entre-temps. Sans stockage, rien (la fenêtre reviendrait à chaque visite).
 */
export async function annoncerGrandFormat(possible = () => true) {
  if (!loupePossible()) return null;
  const articles = await D.grandsFormatsLus();
  let annonce = null;
  try { annonce = localStorage.getItem(CLE_ANNONCE); } catch { return null; }
  const a = grandFormatAAnnoncer(articles, grandsFormatsOuverts(), annonce);
  if (!a || !possible() || document.querySelector('dialog[open]')) return null;
  try { localStorage.setItem(CLE_ANNONCE, a.id); } catch { return null; }
  return ouvrirAnnonce(a);
}

/** Grande carte de la liste : photo, tampon de date sur la photo (au-dessus du titre sans photo), titre, chapô, durée. */
export function carteGrandFormat(a) {
  const jour = dateTampon(a.publie_le);
  const tampon = jour ? h('time', { class: 'tampon-date', datetime: a.publie_le, 'aria-label': `Publié : ${jour}` }, jour) : null;
  const carte = h('a', { class: 'gf-carte', href: `#/grand-format/${a.id}` });
  const sansPhoto = () => { if (tampon) carte.prepend(h('span', { class: 'gf-carte-date' }, tampon)); };
  const photo = photoCarte(a, sansPhoto);
  carte.append(...[photo,
    h('h2', { class: 'gf-carte-titre' }, a.titre),
    texte(a.chapo) ? h('p', { class: 'gf-carte-chapo' }, texte(a.chapo)) : null,
    duree(a) ? h('p', { class: 'gf-duree' }, duree(a)) : null].filter(Boolean));
  if (!photo) sansPhoto(); else if (tampon) photo.append(tampon);
  return carte;
}

/** Les deux sous-onglets de L'essentiel ; null sans aucun grand format. */
export function ongletsEssentiel(articles, actif) {
  return articles.length ? sousOnglets([
    { id: 'essentiel', libelle: 'L’essentiel', href: '#/essentiel' },
    { id: 'grand-format', libelle: 'Grand format', href: '#/grand-format' },
  ], actif, { label: 'L’essentiel et Grand format' }) : null;
}

/** Sous-onglet « Grand format » (#/grand-format). */
export async function vueGrandsFormats() {
  const [articles, ed] = await Promise.all([D.grandsFormatsLus(), D.siPossible(D.derniereEdition())]);
  return h('div', { class: 'page page-grands-formats' },
    enTete({ surtitre: 'La dernière édition', titre: 'L’essentiel', edition: ed }),
    ongletsEssentiel(articles, 'grand-format'),
    h('section', { class: 'bloc', 'aria-label': 'Grand format' },
      articles.length ? [h('p', { class: 'aide' }, 'Chaque semaine, un article long et illustré pour voir l’actualité autrement.'),
        h('div', { class: 'gf-liste' }, articles.map(carteGrandFormat))]
        : vide('Pas de grand format pour le moment.')));
}

// ---------- Page de lecture ----------

/** Place gardée par une image qui ne charge pas (hors ligne) : rien ne saute, et la description remplace l'image. */
function indisponible(cadre, alt, proportions = null) {
  cadre.classList.add('sans-image');
  cadre.replaceChildren(h('span', { class: 'gf-indisponible', style: { 'aspect-ratio': proportions || 'auto' } }, h('strong', null, 'Image indisponible'), alt ? h('span', null, alt) : null));
}

/** Bouton autour de l'image : un toucher l'ouvre en grand. Sans <dialog> (vieux navigateur), l'image seule. */
function agrandissable(img, { src, alt, legende, clair }) {
  if (!loupePossible()) return img;
  return h('button', { type: 'button', class: 'gf-agrandir', 'aria-haspopup': 'dialog', 'aria-label': alt ? `Agrandir l’image : ${alt}` : 'Agrandir l’image',
    onclick: () => ouvrirLoupe({ src, alt, legende, clair }) },
  img, h('span', { class: 'gf-agrandir-signe', 'aria-hidden': 'true' }, icone('agrandir', clair ? 15 : 18), clair ? 'Agrandir' : null));
}

/** Photo recadrée en 16:9, légende puis crédit. `ouverture` : chargée tout de suite ; si elle manque, le bloc disparaît. */
function figurePhoto(p, { ouverture = false } = {}) {
  const img = imgPhoto(p, { chargement: ouverture ? 'eager' : 'lazy' });
  const cadre = h('div', { class: 'image-cadre' }, agrandissable(img, { src: p.src, alt: p.legende, legende: p.legende }));
  const fig = h('figure', { class: ouverture ? 'gf-figure gf-ouverture' : 'gf-figure' }, cadre, legendePhoto(p));
  img.addEventListener('error', () => { if (ouverture) fig.remove(); else indisponible(cadre, ''); }, { once: true });
  return fig;
}

/** Carte ou graphique, entier, à ses proportions (`width` et `height` réservent la place), légende puis « Source : … ». */
function figureVisuel(v) {
  const alt = v.alt || v.legende;
  const img = h('img', { src: v.src, alt, width: v.largeur, height: v.hauteur, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  const cadre = h('div', { class: 'gf-visuel' }, agrandissable(img, { src: v.src, alt, legende: v.legende, clair: true }));
  img.addEventListener('error', () => indisponible(cadre, v.alt, `${v.largeur} / ${v.hauteur}`), { once: true });
  const sources = v.sources.map((s, i) => [i ? ', ' : null, lienExterne(s.url, nomCourtSource(s))]);
  return h('figure', { class: 'gf-figure' }, cadre,
    v.legende || sources.length ? h('figcaption', { class: 'image-legende' },
      v.legende ? h('span', { class: 'image-legende-texte' }, v.legende) : null,
      sources.length ? h('span', { class: 'image-credit' }, sources.length > 1 ? 'Sources : ' : 'Source : ', sources) : null) : null);
}

function dessinerBloc(b, premier) {
  if (b.type === 'intertitre') return h('h2', { class: 'gf-intertitre' }, b.texte);
  // Alinéa et lettrine : la classe des articles (`texte-article`), sur le premier paragraphe seulement.
  if (b.type === 'texte') return md(b.texte, b === premier ? 'md gf-texte texte-article' : 'md gf-texte');
  if (b.type === 'citation') {
    return h('figure', { class: 'citation gf-citation' }, h('blockquote', null, '« ', b.texte, ' »'),
      b.auteur || b.source ? h('figcaption', null, b.auteur ? `— ${b.auteur}` : null, b.source ? source(b.source) : null) : null);
  }
  return b.type === 'photo' ? figurePhoto(b) : figureVisuel(b);
}

/** Part lue de l'article, de 0 à 1 : 1 quand la fin du texte (`fin`, en pixels depuis le haut de la page) entre à l'écran. */
export function partLue(defile, fin, hauteurEcran) {
  const course = fin - hauteurEcran;
  return course <= 0 ? 1 : Math.min(1, Math.max(0, defile / course));
}

/** Fine barre or, collée sous la barre du haut, qui suit la lecture de `corps`. */
function barreProgression(corps) {
  const trait = h('span', { class: 'gf-progression', 'aria-hidden': 'true' });
  let prevu = false;
  const maj = () => {
    prevu = false;
    const part = partLue(window.scrollY, corps.getBoundingClientRect().bottom + window.scrollY, window.innerHeight);
    trait.style.transform = `scaleX(${part.toFixed(4)})`;
  };
  const suivre = () => {
    if (!trait.isConnected) { // page quittée
      window.removeEventListener('scroll', suivre);
      window.removeEventListener('resize', suivre);
      return;
    }
    if (!prevu) { prevu = true; requestAnimationFrame(maj); }
  };
  // Après l'affichage : la page est alors en place.
  requestAnimationFrame(() => {
    window.addEventListener('scroll', suivre, { passive: true });
    window.addEventListener('resize', suivre);
    suivre();
  });
  return trait;
}

/** Page de lecture (#/grand-format/<id>). */
export async function vueGrandFormat({ id }) {
  const [a, candidats, dossiers] = await Promise.all([
    D.grandFormat(id),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
  ]);
  if (!objet(a) || a.schema_version !== 1) throw new Error('absent');
  const titre = texte(a.titre) || 'Sans titre';
  const blocs = lireBlocs(a.blocs);
  const premier = blocs.find((b) => b.type === 'texte');
  const ouverture = lirePhoto(a.image, { legendeMax: LEGENDE_MAX });
  const chapo = texte(a.chapo) ? h('p', { class: 'chapo' }, texte(a.chapo)) : null;
  const noeuds = blocs.map((b) => dessinerBloc(b, premier));
  const jour = dateTampon(a.publie_le);
  const sources = liste(a.sources).filter(objet);
  await soulignerPage([chapo, ...noeuds.filter((n) => n.classList.contains('gf-texte'))].filter(Boolean));
  noterGrandFormatOuvert(id);

  const corps = h('div', { class: 'gf-corps' }, noeuds);
  const barre = barreRetour('Grand format', '#/grand-format');
  barre.append(barreProgression(corps));
  return h('article', { class: 'page page-gf' },
    barre,
    ouverture ? figurePhoto(ouverture, { ouverture: true }) : null,
    h('div', { class: 'contenu' },
      h('header', { class: 'gf-entete' },
        h('p', { class: 'etiquette' }, 'Grand format'),
        h('h1', { class: 'titre-article' }, titre),
        chapo,
        jour || duree(a) ? h('p', { class: 'carte-meta' }, jour ? h('time', { class: 'carte-date', datetime: a.publie_le }, jour) : null,
          jour && duree(a) ? ' · ' : null, duree(a)) : null),
      h('div', { class: 'actions-page' }, boutonEcouter(() => texteGrandFormat({ ...a, titre }, blocs)), boutonPartager('grand-format', id, titre,
        { story: storyDe('grand-format', id, a, { genre: 'grand-format', index: candidats }) })),
      noeuds.length ? corps : vide('Cet article est encore vide.'),
      liensFiches(a, dossiers),
      candidatsCites(a, candidats),
      sources.length ? h('section', { class: 'gf-sources' },
        h('p', { class: 'gf-sources-phrase' }, PHRASE_SOURCES),
        h('details', null,
          h('summary', null, h('span', null, `Les sources de cet article (${sources.length})`), icone('suite', 20)),
          listeSources(sources))) : null));
}
