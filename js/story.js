// « Mettre en story » (contrat, « Mettre en story », 23/12/2026) : une image verticale 1080 × 1920 fabriquée dans le
// navigateur à partir d'un article ou d'un grand format, montrée en aperçu, puis donnée à la feuille de partage.
// Mesures : docs/design.md, « Story d'un article » ; la même image que dans l'app.
// Le texte vient de l'article, jamais réécrit ; il n'entre dans la page que par le canvas ou des nœuds texte.
// Rien n'est envoyé à Isoloir et rien n'est compté.
import { h, icone, liste, typo, dateCourte, couleurSure, initiales, vignette, nomCourtSource, RUBRIQUES } from './outils.js';
import { lirePhoto } from './image-article.js';
import { lienPartage, copierTexte } from './partager.js';
import { loupePossible, montrerFenetre } from './loupe.js';
import {
  TITRE, CORPS, chargerPolices, chargerImage, morceaux, couperLignes, rondRect, dessinerPortrait, enBlob,
  fichierPartageable, partagerFichier, telechargerBlob,
} from './image-partage.js';

export const LARGEUR = 1080;
export const HAUTEUR = 1920;
const MARGE = 72;
const COLONNE = LARGEUR - 2 * MARGE;
const BAS_TEXTE = 1570;
const BAS_PHOTO = 1300;
const HAUT_MIN = 760;
const HAUT_MIN_CANDIDATS = 800;

const NUIT = '#0B1326';
const BLEU = '#1B2A4A';
const OR = '#E0B44C';
const MENTHE = '#5FE3B2';
const CREME = '#F5F1E6';

// ---------- Contenu (fonctions pures, testées dans tests/story.html) ----------

const propre = (x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '');

/** Noms courts des sources : arrêtés à « — » ou « ( », sans doublon, 3 au plus. */
export function nomsSources(sources) {
  const vus = new Map();
  for (const s of liste(sources)) {
    if (typeof s !== 'object' || (!propre(s.nom) && !s.url)) continue;
    const nom = nomCourtSource(s).split('(')[0].split('—')[0].trim();
    if (nom && !vus.has(nom.toLowerCase())) vus.set(nom.toLowerCase(), nom);
  }
  return [...vus.values()].slice(0, 3);
}

/** « Photo d'illustration : Untel / Wikimedia Commons · CC BY 2.0 » (mention d'après la légende). Jamais coupé. */
export function creditPhoto(im) {
  const legende = propre(im && im.legende);
  const mention = /photo d['’]illustration/i.test(legende) ? 'Photo d’illustration' : /photo d['’]archives?/i.test(legende) ? 'Photo d’archives' : 'Photo';
  const auteur = propre(im && im.credit).replace(/^photo\s*:\s*/i, '');
  const suite = [auteur, propre(im && im.licence)].filter(Boolean).join(' · ');
  return suite ? `${mention} : ${suite}` : mention === 'Photo' ? '' : mention;
}

/** « 23 déc. », « 1er janv. » (heure de Paris), ou ''. */
export function dateStory(iso) {
  const m = /^(\d{1,2}) (\S+) \d{4}$/.exec(dateCourte(iso));
  return m ? `${m[1] === '1' ? '1er' : m[1]} ${m[2]}` : '';
}

/**
 * Ce que montre la story. `genre` : 'monde', 'presidentielle' ou 'grand-format' ; `index` : candidats/index.json.
 * `photo` : `{ src, cadrage, credit }` ou null ; `candidats` : les 3 premiers trouvés dans l'index ; `reste` : les autres.
 */
export function contenuStory(a, { genre = 'presidentielle', index = null, local } = {}) {
  const monde = genre === 'monde';
  const lieu = genre === 'grand-format' ? 'Grand format' : monde ? propre(a.region) || 'Monde' : RUBRIQUES[a.rubrique] || 'Actu';
  const parId = new Map(liste(index && index.candidats).map((c) => [c.id, c]));
  const cites = [...new Set(liste(a.candidats))].map((id) => parId.get(id)).filter(Boolean);
  const photo = lirePhoto(a.image, { local });
  const noms = nomsSources(a.sources);
  return {
    etiquette: [lieu, dateStory(a.publie_le)].filter(Boolean).join(' · ').toLocaleUpperCase('fr'),
    accent: monde || a.positif === true ? MENTHE : OR,
    titre: titreInsecable(typo(propre(a.titre) || 'Sans titre')),
    chapo: typo(propre(a.chapo)),
    sources: noms.length ? typo(`${noms.length > 1 ? 'Sources' : 'Source'} : ${noms.join(' · ')}`) : '',
    photo: photo ? { src: photo.src, cadrage: photo.cadrage, credit: typo(creditPhoto(a.image)) } : null,
    candidats: cites.slice(0, 3).map((c) => ({ photo: vignette(c.photo_url, 500), couleur: couleurSure(c.couleur), initiales: initiales(c.nom || c.nom_court) })),
    reste: Math.max(0, cites.length - 3),
  };
}

/** Un titre où « Le Pen », « Le Monde » ou « 42 jours » ne se coupent pas d'une ligne à l'autre. */
export const titreInsecable = (t) => t.replace(/(^|[ \u202f\u00a0«(])(Le|La|Les|De|Du) (?=\p{Lu})/gu, '$1$2\u00a0').replace(/(\d) (?=\p{L})/gu, '$1\u00a0');

/** Place verticale de la photo (0 = haut, 1 = bas) : un portrait est tiré vers le haut, la tête reste entière. */
export const placePhoto = (cadrage) => (cadrage < 0.4 ? cadrage * 0.45 : 0.5);

/** Taille de départ du titre, selon sa longueur. */
export const tailleTitre = (titre) => { const n = [...titre].length; return n <= 75 ? 88 : n <= 105 ? 76 : 65; };

/** Les phrases d'un texte (« M. Untel » et « J. Dupont » ne finissent pas une phrase). */
export function phrases(texte) {
  const l = [];
  let cur = '';
  for (const mot of String(texte).split(' ')) {
    cur = cur ? `${cur} ${mot}` : mot;
    if (/[.!?…][\s»”")]*$/.test(mot) && !/^[«“"(]*(\p{Lu}|MM|Mme|Mmes|Dr|Me|St|Ste)\.$/u.test(mot)) { l.push(cur); cur = ''; }
  }
  if (cur) l.push(cur);
  return l;
}

/** Un `measureText` qui compte l'interlettrage (`ls` px entre les lettres). */
const avecInterlettrage = (ctx, ls) => ({ measureText: (t) => ({ width: ctx.measureText(t).width + ls * Math.max(0, [...t].length - 1) }) });

/**
 * Lignes équilibrées, comme sur la maquette : le même nombre de lignes que la coupure ordinaire, mais les plus
 * régulières possible (la plus petite somme des carrés du blanc laissé au bout de chaque ligne). Un mot à trait d'union
 * reste entier.
 */
export function lignesEquilibrees(ctx, texte, largeur) {
  const simples = couperLignes(ctx, texte, largeur, Infinity, false);
  const m = morceaux(texte, false).map((x) => x.t);
  let choix = [{ cout: 0, lignes: [] }]; // choix[j] : la meilleure façon d'écrire les j premiers morceaux
  for (let n = 1; n <= simples.length; n += 1) {
    const suite = [];
    for (let i = 0; i < m.length; i += 1) {
      if (!choix[i]) continue;
      for (let j = i + 1; j <= m.length; j += 1) {
        const ligne = m.slice(i, j).join(' ');
        const blanc = largeur - ctx.measureText(ligne).width;
        if (blanc < 0) break;
        const cout = choix[i].cout + blanc * blanc;
        if (!suite[j] || cout < suite[j].cout) suite[j] = { cout, lignes: [...choix[i].lignes, ligne] };
      }
    }
    choix = suite;
  }
  return choix[m.length] ? choix[m.length].lignes : simples; // un mot plus large que la ligne : coupure ordinaire
}

/**
 * Le bloc de texte, posé sur y = 1570 et qui grandit vers le haut sans dépasser `hautMin` : on réduit le titre (56 px au
 * moins), puis le chapô (34 px au moins), puis on retire les dernières phrases du chapô. Titre, sources et crédit ne sont
 * jamais coupés. Renvoie `{ haut, titre, chapo, lignes }` : les tailles, et chaque ligne à écrire (`y` : ligne de base).
 */
export function mettreEnPage(ctx, { etiquette, titre, chapo, sources }, credit = '', hautMin = HAUT_MIN) {
  const police = (graisse, taille, famille) => { ctx.font = `${graisse} ${taille}px ${famille}`; };
  const couper = (texte, graisse, taille) => { police(graisse, taille, CORPS); return texte ? couperLignes(ctx, texte, COLONNE, Infinity) : []; };
  const poserTitre = (taille) => {
    police(800, taille, TITRE);
    const m = avecInterlettrage(ctx, -0.018 * taille);
    return { lignes: lignesEquilibrees(m, titre, COLONNE), tient: morceaux(titre, false).every((x) => m.measureText(x.t).width <= COLONNE) };
  };
  const lSources = couper(sources, 600, 30);
  const lCredit = couper(credit, 400, 22);
  const fixe = 45 + 20 + 43 * lSources.length + 8 + 31 * lCredit.length;
  let tT = tailleTitre(titre); let tC = 40; let garde = phrases(chapo);
  let t = poserTitre(tT); let lChapo = couper(garde.join(' '), 400, tC);
  const hauteur = () => fixe + 1.08 * tT * t.lignes.length + (lChapo.length ? 26 + 1.42 * tC * lChapo.length : 0) + 34;
  const trop = () => BAS_TEXTE - hauteur() < hautMin;
  while ((trop() || !t.tient) && tT > 56) { tT = Math.max(56, tT - 2); t = poserTitre(tT); }
  while (trop() && tC > 34 && lChapo.length) { tC -= 1; lChapo = couper(garde.join(' '), 400, tC); }
  while (trop() && garde.length) { garde = garde.slice(0, -1); lChapo = couper(garde.join(' '), 400, tC); }

  const lignes = [];
  let y = BAS_TEXTE - hauteur();
  const haut = y;
  // `base` : écart entre le milieu de la ligne et la ligne de base, en part de la taille (Inter, puis Bricolage).
  const ecrire = (genre, textes, taille, pas, base) => { for (const texte of textes) { lignes.push({ genre, texte, taille, y: y + pas / 2 + base * taille }); y += pas; } };
  ecrire('etiquette', [etiquette], 32, 45, 0.364); y += 20;
  ecrire('titre', t.lignes, tT, 1.08 * tT, 0.33);
  if (lChapo.length) { y += 26; ecrire('chapo', lChapo, tC, 1.42 * tC, 0.364); }
  y += 34;
  ecrire('sources', lSources, 30, 43, 0.364); y += 8;
  ecrire('credit', lCredit, 22, 31, 0.364);
  return { haut, titre: tT, chapo: tC, lignes };
}

/** Les ronds d'une story de candidats : `{ cx, cy, r }` pour chaque portrait, puis pour « +N » s'il y en a. Centrés. */
export function placerRonds(n, reste) {
  const d = n >= 3 ? 300 : 370; const plus = 160;
  const chevauche = n >= 3 ? 46 : 56;
  const total = n * d - (n - 1) * chevauche + (reste ? plus - chevauche : 0);
  const x0 = (LARGEUR - total) / 2; const cy = 350 + d / 2;
  const ronds = Array.from({ length: n }, (_, i) => ({ cx: x0 + d / 2 + i * (d - chevauche), cy, r: d / 2 }));
  if (reste) ronds.push({ cx: x0 + total - plus / 2, cy, r: plus / 2 });
  return ronds;
}

// ---------- Dessin ----------

/** Écrit un texte lettre à lettre avec un interlettrage (`ctx.letterSpacing` manque à d'anciens Safari). */
function ecrireEspace(ctx, texte, x, y, ls) {
  let debut = '';
  [...texte].forEach((c, i) => {
    // Position dans le mot entier : les approches entre lettres (crénage) sont gardées.
    ctx.fillText(c, x + ctx.measureText(debut + c).width - ctx.measureText(c).width + i * ls, y);
    debut += c;
  });
}

/** Le « i » d'Isoloir (docs/icone-isoloir.svg, grille de 512), dans un carré de côté `cote`. `fond` : couleur des traits du globe. */
function dessinerLogo(ctx, x, y, cote, { fond, opacite = 1, carre = false }) {
  ctx.save();
  if (carre) { ctx.fillStyle = fond; rondRect(ctx, x, y, cote, cote, cote * 0.22); ctx.fill(); }
  ctx.translate(x, y);
  ctx.scale(cote / 512, cote / 512);
  ctx.globalAlpha = opacite;
  ctx.fillStyle = CREME; rondRect(ctx, 212, 232, 88, 200, 26); ctx.fill();
  ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(256, 144, 66, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(256, 144, 66.5, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = fond; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.ellipse(256, 144, 28, 66, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.stroke(new Path2D('M190 144H322M199 111Q256 120 313 111M199 177Q256 186 313 177'));
  ctx.restore();
}

function dessinerPhoto(ctx, img, cadrage) {
  const e = Math.max(LARGEUR / img.naturalWidth, BAS_PHOTO / img.naturalHeight);
  const l = LARGEUR / e; const ht = BAS_PHOTO / e; // la partie de la photo qui remplit la place, sans déformer
  ctx.drawImage(img, (img.naturalWidth - l) / 2, (img.naturalHeight - ht) * placePhoto(cadrage), l, ht, 0, 0, LARGEUR, BAS_PHOTO);
  const voile = ctx.createLinearGradient(0, 0, 0, BAS_PHOTO);
  for (const [y, o] of [[0, 0.69], [420, 0], [860, 0.8], [1150, 1], [BAS_PHOTO, 1]]) voile.addColorStop(y / BAS_PHOTO, `rgba(11, 19, 38, ${o})`);
  ctx.fillStyle = voile;
  ctx.fillRect(0, 0, LARGEUR, BAS_PHOTO + 1);
}

function dessinerCandidats(ctx, candidats, portraits, reste) {
  const fond = ctx.createRadialGradient(540, 672, 0, 540, 672, 1360);
  fond.addColorStop(0, '#34508C'); fond.addColorStop(0.55, BLEU); fond.addColorStop(1, '#0F1930');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, LARGEUR, HAUTEUR);
  placerRonds(candidats.length, reste).forEach(({ cx, cy, r }, i) => {
    ctx.fillStyle = OR;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    if (i < candidats.length) { dessinerPortrait(ctx, { ...candidats[i], img: portraits[i] }, cx, cy, r - 9); return; }
    ctx.fillStyle = BLEU;
    ctx.beginPath(); ctx.arc(cx, cy, r - 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = `800 56px ${TITRE}`; ctx.textAlign = 'center';
    ctx.fillText(`+${reste}`, cx, cy + 19);
    ctx.textAlign = 'left';
  });
}

/**
 * Dessine la story sur un canvas 1080 × 1920 et le renvoie avec le cas retenu : `{ canvas, cas }`, 'photo', 'candidats'
 * ou 'logo'. Une photo qui ne vient pas passe au cas suivant ; un portrait qui ne vient pas laisse les initiales.
 */
export async function dessinerStory(c, { charger = chargerImage, images = true } = {}) {
  await chargerPolices([`800 88px ${TITRE}`, `400 40px ${CORPS}`, `600 30px ${CORPS}`, `700 32px ${CORPS}`]);
  const photo = images && c.photo ? await charger(c.photo.src, true) : null;
  const cas = photo ? 'photo' : c.candidats.length ? 'candidats' : 'logo';
  const portraits = cas === 'candidats' ? await Promise.all(c.candidats.map((x) => (images ? charger(x.photo, true) : null))) : [];

  const canvas = document.createElement('canvas');
  canvas.width = LARGEUR; canvas.height = HAUTEUR;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = NUIT;
  ctx.fillRect(0, 0, LARGEUR, HAUTEUR);
  if (cas === 'photo') dessinerPhoto(ctx, photo, c.photo.cadrage);
  else if (cas === 'candidats') dessinerCandidats(ctx, c.candidats, portraits, c.reste);
  else dessinerLogo(ctx, 230, -230, 1250, { fond: NUIT, opacite: 0.16 });

  // Marque.
  dessinerLogo(ctx, MARGE, 230, 76, { fond: BLEU, carre: true });
  ctx.strokeStyle = 'rgba(255, 255, 255, .18)'; ctx.lineWidth = 2;
  rondRect(ctx, MARGE + 1, 231, 74, 74, 16); ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `800 46px ${TITRE}`;
  if (cas === 'photo') { // ombre douce : le nom reste lisible sur une photo claire
    ctx.save();
    ctx.shadowColor = 'rgba(11, 19, 38, .95)'; ctx.shadowBlur = 26;
    ctx.fillText('Isoloir', 168, 268 + 0.33 * 46); ctx.fillText('Isoloir', 168, 268 + 0.33 * 46);
    ctx.restore();
  }
  ctx.fillText('Isoloir', 168, 268 + 0.33 * 46);

  // Textes.
  const STYLES = { etiquette: [700, CORPS, c.accent, 2.5], titre: [800, TITRE, '#FFFFFF', -0.018], chapo: [400, CORPS, '#DFE5F1'], sources: [600, CORPS, c.accent], credit: [400, CORPS, '#AAB4C8'] };
  for (const { genre, texte, taille, y } of mettreEnPage(ctx, c, cas === 'photo' ? c.photo.credit : '', cas === 'candidats' ? HAUT_MIN_CANDIDATS : HAUT_MIN).lignes) {
    const [graisse, famille, couleur, ls] = STYLES[genre];
    ctx.font = `${graisse} ${taille}px ${famille}`;
    ctx.fillStyle = couleur;
    if (ls) ecrireEspace(ctx, texte, MARGE, y, ls < 0 ? ls * taille : ls); else ctx.fillText(texte, MARGE, y);
  }
  return { canvas, cas };
}

/** La story et son fichier : `{ canvas, cas, blob }`. Si le navigateur refuse le canvas, on recommence sans aucune image. */
export async function fabriquerStory(c, options = {}) {
  const faire = async (o) => { const s = await dessinerStory(c, o); return { ...s, blob: await enBlob(s.canvas, 'image/jpeg', 0.93) }; };
  try { return await faire(options); } catch { return faire({ ...options, images: false }); }
}

// ---------- Aperçu ----------

export const PHRASE_LIEN = 'Le lien de l’article est copié. Dans Instagram, ajoute l’autocollant « Lien » et colle-le.';

/** Nom du fichier partagé ou téléchargé. */
export const nomFichier = (id, blob) => `isoloir-${id}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;

/** La fonction à donner à `boutonPartager` (`story`), ou null si ce navigateur ne sait pas montrer l'aperçu. */
export function storyDe(type, id, article, options) {
  const lien = lienPartage(type, id);
  return lien && loupePossible() ? () => ouvrirStory({ id, lien, contenu: contenuStory(article, options) }) : null;
}

/**
 * Ouvre l'aperçu et renvoie la fenêtre. À appeler dès le toucher : le lien est copié tout de suite. Le bouton ne devient
 * actif qu'une fois l'image prête, pour que la feuille de partage s'ouvre au toucher même (iOS le refuse sinon).
 */
export function ouvrirStory({ id, lien, contenu }, { nav = navigator, fabriquer = fabriquerStory, telecharger = telechargerBlob, copier = copierTexte } = {}) {
  const attente = h('p', { class: 'story-attente', role: 'status' }, 'On prépare ton image…');
  const zone = h('div', { class: 'story-zone' }, attente);
  const libelle = h('span', null, 'Partager la story');
  const bouton = h('button', { type: 'button', class: 'story-bouton', disabled: true }, icone('partager', 20), libelle);
  const phrase = h('p', { class: 'story-lien', role: 'status' });
  const message = h('p', { class: 'story-message', role: 'status' });
  const fermer = h('button', { type: 'button', class: 'story-fermer', 'aria-label': 'Fermer l’aperçu', onclick: () => fenetre.close() }, icone('fermer', 24));
  const fenetre = h('dialog', { class: 'story', 'aria-label': 'Aperçu de la story' }, zone,
    h('div', { class: 'story-bas' }, bouton, phrase, message), fermer);
  montrerFenetre(fenetre);

  copier(lien, nav, fenetre).catch(() => false).then((ok) => {
    phrase.replaceChildren(...(ok ? [typo(PHRASE_LIEN)] : [typo('Le lien n’a pas pu être copié. Le voici : '), h('span', { class: 'story-adresse' }, lien)]));
  });

  let image = null;
  fabriquer(contenu).then(({ canvas, blob }) => {
    image = { blob, nom: nomFichier(id, blob) };
    canvas.className = 'story-image';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Story : ${contenu.titre}`);
    zone.replaceChildren(canvas);
    if (!fichierPartageable(blob, image.nom, nav)) enregistrerSeulement();
    bouton.disabled = false;
  }).catch(() => { attente.textContent = typo('L’image n’a pas pu être fabriquée sur ce navigateur.'); });

  let enregistrer = false;
  const enregistrerSeulement = () => {
    enregistrer = true;
    libelle.textContent = 'Enregistrer l’image';
    bouton.firstChild.replaceWith(icone('telecharger', 20));
  };
  bouton.addEventListener('click', async () => {
    message.textContent = '';
    if (!enregistrer) {
      if (await partagerFichier(image.blob, image.nom, { nav })) return; // partagée, ou feuille fermée
      enregistrerSeulement(); // partage refusé : il reste l'enregistrement, au toucher suivant
      message.textContent = typo('Le partage n’a pas marché ici. Enregistre l’image, puis ajoute-la à ta story.');
      return;
    }
    message.textContent = telecharger(image.blob, image.nom) ? 'L’image est enregistrée dans tes téléchargements.' : 'L’image n’a pas pu être enregistrée sur ce navigateur.';
  });
  return fenetre;
}
