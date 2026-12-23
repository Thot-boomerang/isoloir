// Tests de « Mettre en story » (contrat, 23/12/2026). Sans dépendance ; aucune image ne vient du réseau : elles sont dessinées ici.
import * as S from '../js/story.js';
import { boutonPartager, copierTexte } from '../js/partager.js';
import { couperLignes, chargerImage, partagerFichier } from '../js/image-partage.js';
import { VERSION_SITE } from '../js/config.js';

const resultats = [];
async function test(nom, f) {
  try { await f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
function vrai(v, quoi) { if (!v) throw new Error(quoi); }
const espaces = (t) => String(t).replace(/\s/g, ' ');
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function jusqua(f, quoi) { for (let i = 0; i < 100; i += 1) { if (f()) return; await attendre(30); } throw new Error(`jamais : ${quoi}`); }

// ---------- Données d'essai ----------

const URL_PHOTO = 'https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/images/2026-12-23-essai.jpg';
const PHOTO = { type: 'photo', url: URL_PHOTO, legende: 'Un port, en 2013 (photo d\'illustration)', credit: 'Photo : A. B. / Wikimedia Commons', licence: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
const art = (extra = {}) => ({ id: '2026-12-23-essai', rubrique: 'campagne', titre: 'Un titre court', chapo: 'Première phrase. Deuxième phrase.', publie_le: '2026-12-23T09:00:00+01:00',
  candidats: [], sources: [{ nom: 'franceinfo — Un titre' }, { nom: 'LCP — Un autre' }], ...extra });
const INDEX = { candidats: ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ id: `cand-${x}`, nom: `Nom ${x.toUpperCase()}`, couleur: ['#224488', '#884422', '#228844', '#AA2222', '#555500'][i], photo_url: `https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/photos/${x}.jpg` })) };
const ids = (n) => INDEX.candidats.slice(0, n).map((c) => c.id);
const contenu = (extra, options) => S.contenuStory(art(extra), { index: INDEX, local: false, ...options });

/** Une fausse photo unie, comme si elle venait d'être chargée. */
function image(couleur, l = 800, ht = 600) {
  const c = document.createElement('canvas'); c.width = l; c.height = ht;
  const x = c.getContext('2d'); x.fillStyle = couleur; x.fillRect(0, 0, l, ht);
  Object.defineProperties(c, { naturalWidth: { value: l }, naturalHeight: { value: ht } });
  return c;
}
const pixel = (cv, x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
const proche = (a, b, tol = 6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const ctx = document.createElement('canvas').getContext('2d');

// ---------- Contenu ----------

await test('sources : le nom s’arrête à « — » ou « ( », sans doublon, 3 au plus', () => {
  egal(S.nomsSources([{ nom: 'Le Figaro (AFP) — Titre' }, { nom: 'Le Figaro — Autre' }, { nom: 'franceinfo — X' }, { nom: 'Franceinfo' }, { nom: 'LCP—Collé' }, { nom: 'Le Monde — Y' }]), ['Le Figaro', 'franceinfo', 'LCP']);
  egal(S.nomsSources([{ nom: 'Ouest-France — X' }, { url: 'https://www.rfi.fr/x' }, {}, null, 'texte']), ['Ouest-France', 'rfi.fr'], 'trait d’union gardé, domaine sans nom, illisibles ignorées');
  egal(S.nomsSources(undefined), []);
  egal(espaces(contenu().sources), 'Sources : franceinfo · LCP');
  egal(espaces(contenu({ sources: [{ nom: 'RFI — X' }] }).sources), 'Source : RFI');
  egal(contenu({ sources: [] }).sources, '');
});

await test('crédit : « Photo d’illustration », « Photo d’archives », jamais « Photo » deux fois', () => {
  egal(S.creditPhoto(PHOTO), 'Photo d’illustration : A. B. / Wikimedia Commons · CC BY 2.0');
  egal(S.creditPhoto({ ...PHOTO, legende: 'Beyrouth en 2006 (Photo d’archives)' }), 'Photo d’archives : A. B. / Wikimedia Commons · CC BY 2.0');
  egal(S.creditPhoto({ ...PHOTO, legende: 'Beyrouth', credit: 'Photo\u00a0: YouTube — Purdue / Wikimedia Commons' }), 'Photo : YouTube — Purdue / Wikimedia Commons · CC BY 2.0', 'crédit entier');
  egal(S.creditPhoto({ legende: 'x (photo d’illustration)' }), 'Photo d’illustration', 'mention gardée sans auteur');
  egal(S.creditPhoto({ ...PHOTO, legende: `${'a'.repeat(400)} (photo d’illustration)` }).startsWith('Photo d’illustration'), true, 'légende très longue');
  egal(S.creditPhoto({}), '');
});

await test('étiquette, date et couleur : monde et bonne nouvelle en menthe, présidentielle et grand format en or', () => {
  const monde = contenu({ rubrique: 'monde', region: 'Amériques' }, { genre: 'monde' });
  egal([monde.etiquette, monde.accent], ['AMÉRIQUES · 23 DÉC.', '#5FE3B2']);
  egal(contenu({ rubrique: 'monde' }, { genre: 'monde' }).etiquette, 'MONDE · 23 DÉC.');
  egal([contenu().etiquette, contenu().accent], ['CAMPAGNE · 23 DÉC.', '#E0B44C']);
  egal(contenu({ rubrique: 'coulisses' }).etiquette, 'POTINS · 23 DÉC.');
  const gf = contenu({ rubrique: undefined }, { genre: 'grand-format' });
  egal([gf.etiquette, gf.accent], ['GRAND FORMAT · 23 DÉC.', '#E0B44C']);
  egal(S.dateStory('2026-12-31T23:30:00Z'), '1er janv.', 'heure de Paris');
  egal([contenu({ publie_le: 'x' }).etiquette, contenu({ publie_le: null }).etiquette], ['CAMPAGNE', 'CAMPAGNE']);
});

await test('photo : adresse vérifiée comme sur le site ; place d’un portrait tirée vers le haut', () => {
  egal(contenu({ image: PHOTO }).photo.src, URL_PHOTO);
  egal(contenu({ image: { ...PHOTO, url: 'https://example.org/volee.jpg' } }).photo, null, 'autre site');
  egal(contenu({ image: { ...PHOTO, url: 'javascript:alert(1)' } }).photo, null);
  egal(contenu({ image: { type: 'carte', lat: 1, lon: 1 } }).photo, null, 'carte');
  egal([0, 0.2, 0.3, 0.4, 0.9].map((c) => S.placePhoto(c).toFixed(3)), ['0.000', '0.090', '0.135', '0.500', '0.500']);
});

await test('candidats : dans l’ordre de l’article, 3 au plus, puis « +N » ; inconnus et doublons ignorés', () => {
  const c = contenu({ candidats: ['cand-c', 'inconnu', 'cand-a', 'cand-a', 'cand-b', 'cand-e', 'cand-d'] });
  egal([c.candidats.map((x) => x.initiales), c.reste], [['NC', 'NA', 'NB'], 2]);
  egal(contenu({ candidats: ids(3) }).reste, 0);
  egal(contenu({ candidats: ids(2) }, { index: null }).candidats, [], 'index illisible');
});

await test('ronds : 370 px à un ou deux, 300 px à trois ; dès y = 350, centrés, dans les marges', () => {
  for (const [n, reste, d] of [[1, 0, 370], [2, 0, 370], [3, 0, 300], [3, 4, 300]]) {
    const r = S.placerRonds(n, reste);
    egal([r.length, r[0].r * 2, r[0].cy - r[0].r], [n + (reste ? 1 : 0), d, 350], `${n}+${reste}`);
    const g = r[0].cx - r[0].r; const dr = r.at(-1).cx + r.at(-1).r;
    vrai(Math.abs(g + dr - 1080) < 0.01 && g >= 72, `${n}+${reste} : de ${g} à ${dr}`);
  }
});

// ---------- Texte ----------

await Promise.all(['800 88px "Bricolage Grotesque"', '400 40px Inter', '600 30px Inter', '700 32px Inter'].map((p) => document.fonts.load(p)));

await test('lignes : une espace insécable ne coupe jamais, un trait d’union oui, un mot trop long est coupé', () => {
  const m = { measureText: (t) => ({ width: [...t].length }) };
  egal(couperLignes(m, 'le score : 49\u202f% des voix', 10, 9), ['le score :', '49\u202f% des', 'voix']);
  egal(couperLignes(m, 'au Moyen-Orient', 9, 9), ['au Moyen-', 'Orient']);
  egal(couperLignes(m, 'abcdefghij kl', 4, 9), ['abcd', 'efgh', 'ij', 'kl']);
  egal(couperLignes(m, 'un deux trois quatre', 8, 2), ['un deux', 'trois q…']);
  egal(S.lignesEquilibrees(m, 'aaa bbb ccc ddd', 11), ['aaa bbb', 'ccc ddd'], 'équilibrées');
  egal(S.lignesEquilibrees(m, 'Finul : quarante-huit ans', 17), ['Finul :', 'quarante-huit ans'], 'trait d’union entier dans un titre');
  egal(S.titreInsecable('Elabe : Le Pen en tête, La France attend 42 jours dans le Nord'), 'Elabe : Le\u00a0Pen en tête, La\u00a0France attend 42\u00a0jours dans le Nord');
});

await test('phrases : « M. Untel », « 49.3 » et les guillemets ne trompent pas la coupure', () => {
  egal(S.phrases('M. Untel parle. Le 49.3 passe\u202f! Et J. Dupont\u202f? Fin'), ['M. Untel parle.', 'Le 49.3 passe\u202f!', 'Et J. Dupont\u202f?', 'Fin']);
  egal(S.phrases('Il dit : «\u202fOui.\u202f» Fin.'), ['Il dit : «\u202fOui.\u202f»', 'Fin.'], 'espaces insécables, comme à l’écran');
});

await test('titre : mêmes coupures que la maquette', () => {
  const lignes = (titre, extra) => S.mettreEnPage(ctx, { ...contenu({ titre, chapo: '', ...extra }) }).lignes.filter((l) => l.genre === 'titre').map((l) => espaces(l.texte));
  egal(lignes('Liban : des partisans du Hezbollah bloquent des routes de Beyrouth, dont celle de l\'aéroport'), ['Liban : des partisans', 'du Hezbollah bloquent', 'des routes de Beyrouth,', 'dont celle de l\'aéroport']);
  egal(lignes('Raphaël Glucksmann enchaîne les ralliements avant la pause de Noël'), ['Raphaël Glucksmann', 'enchaîne les', 'ralliements avant', 'la pause de Noël']);
});

await test('titre : 88 px jusqu’à 75 caractères, 76 jusqu’à 105, 65 au-delà', () => {
  egal([75, 76, 105, 106].map((n) => S.tailleTitre('a'.repeat(n))), [88, 76, 76, 65]);
});

const mots = (n) => { let t = ''; while (t.length < n) t += 'mesure du gouvernement '; return `${t.slice(0, n - 1).trimEnd().padEnd(n - 1, 'e')}.`; };
await test('bloc de texte : posé sur 1570, jamais plus haut que la limite, titre et crédit entiers', async () => {
  const base = { etiquette: 'MOYEN-ORIENT · 23 DÉC.', sources: 'Sources : franceinfo · Le Monde · Public Sénat' };
  const credit = 'Photo d’illustration : Mary Madigan from Highland Park, NJ and Santa Fe, NM, USA / Wikimedia Commons · CC BY 2.0';
  for (const [lt, lc, min] of [[20, 60, 760], [75, 200, 760], [105, 234, 760], [141, 234, 760], [141, 480, 760], [200, 700, 800]]) {
    const titre = mots(lt); const chapo = [mots(lc / 2), mots(lc / 2)].join(' ');
    const r = S.mettreEnPage(ctx, { ...base, titre, chapo }, credit, min);
    const texte = (g) => r.lignes.filter((l) => l.genre === g).map((l) => l.texte).join(' ');
    vrai(r.haut >= min, `${lt}/${lc} : haut à ${r.haut}`);
    vrai(r.titre >= 56 && r.chapo >= 34, `tailles ${r.titre}, ${r.chapo}`);
    egal([texte('titre'), texte('credit')], [titre, credit], 'entiers');
    vrai(chapo.startsWith(texte('chapo')) && /^$|\.$/.test(texte('chapo')), `chapô coupé en pleine phrase : ${texte('chapo')}`);
    vrai(r.lignes.at(-1).y < 1570 && r.lignes.at(-1).y > 1555, `dernière ligne à ${r.lignes.at(-1).y}`);
    if (r.titre > 56) egal(r.chapo, 40, 'le titre se réduit avant le chapô');
    if (texte('chapo') !== chapo) egal([r.titre, r.chapo], [56, 34], 'on réduit avant de couper');
  }
  const court = S.mettreEnPage(ctx, { ...base, titre: 'Titre', chapo: '' });
  egal([court.titre, court.lignes.map((l) => l.genre)], [88, ['etiquette', 'titre', 'sources']], 'sans chapô ni crédit');
  const long = S.mettreEnPage(ctx, { ...base, titre: 'Anticonstitutionnellementissime', chapo: '' });
  egal(long.lignes.filter((l) => l.genre === 'titre').length, 1, 'un mot très long réduit le titre au lieu de se couper');
});

// ---------- Choix et dessin de l'image ----------

await test('choix : photo, puis candidats, puis logo ; une photo qui ne vient pas passe au cas suivant', async () => {
  const rouge = image('#FF0000');
  const oui = { charger: async () => rouge }; const non = { charger: async () => null };
  const c = contenu({ image: PHOTO, candidats: ids(2) });
  const p = await S.dessinerStory(c, oui);
  egal([p.cas, p.canvas.width, p.canvas.height], ['photo', 1080, 1920]);
  vrai(proche(pixel(p.canvas, 900, 420), [255, 0, 0]), `photo nette à y = 420 : ${pixel(p.canvas, 900, 420)}`);
  vrai(proche(pixel(p.canvas, 1000, 1290), [11, 19, 38]) && proche(pixel(p.canvas, 1000, 1310), [11, 19, 38]), 'fondu dans le fond');
  egal((await S.dessinerStory(c, non)).cas, 'candidats', 'photo absente');
  egal((await S.dessinerStory(contenu({ image: PHOTO }), non)).cas, 'logo');
  egal((await S.dessinerStory(contenu(), oui)).cas, 'logo');
});

await test('candidats : portrait chargé, sinon initiales sur sa couleur ; contour or', async () => {
  const c = contenu({ candidats: ids(4) });
  const s = await S.dessinerStory(c, { charger: async (src) => (src.endsWith('/a.jpg') ? image('#00FF00') : null) });
  const [a, b] = S.placerRonds(3, 1);
  vrai(proche(pixel(s.canvas, Math.round(a.cx), a.cy), [0, 255, 0]), 'portrait de A');
  vrai(proche(pixel(s.canvas, Math.round(b.cx), b.cy - 100), [0x88, 0x44, 0x22]), 'couleur de B');
  vrai(proche(pixel(s.canvas, Math.round(a.cx), a.cy - a.r + 4), [0xE0, 0xB4, 0x4C]), 'contour or');
});

await test('zones libres : aucun texte dans les 220 px du haut ni les 340 px du bas', async () => {
  const s = await S.dessinerStory(contenu({ titre: mots(141), chapo: mots(234), candidats: ids(1) }), { charger: async () => null });
  const x = s.canvas.getContext('2d');
  for (const [y, ht] of [[0, 220], [1580, 340]]) {
    const d = x.getImageData(0, y, 1080, ht).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150) throw new Error(`pixel clair à y = ${y + Math.floor(i / 4 / 1080)}`);
  }
});

await test('canvas refusé (image d’un autre site) : la story est refaite sans image, et le fichier existe', async () => {
  const vraie = HTMLCanvasElement.prototype.toBlob;
  let appels = 0;
  HTMLCanvasElement.prototype.toBlob = function (...x) { appels += 1; if (appels === 1) throw new DOMException('sali', 'SecurityError'); return vraie.apply(this, x); };
  try {
    const s = await S.fabriquerStory(contenu({ image: PHOTO }), { charger: async () => image('#FF0000') });
    egal([s.cas, appels, s.blob.type], ['logo', 2, 'image/jpeg']);
  } finally { HTMLCanvasElement.prototype.toBlob = vraie; }
});

await test('image absente, illisible ou trop lente : null, sans erreur ni attente sans fin', async () => {
  egal(await chargerImage(null, true), null);
  egal(await chargerImage('absente.jpg', true), null);
  const debut = performance.now();
  egal(await chargerImage('../icones/icone-512.png?lente', true, 0), null, 'délai dépassé');
  vrai(performance.now() - debut < 1000, 'délai');
});

// ---------- Partage ----------

const blob = new Blob(['x'], { type: 'image/jpeg' });
const refus = (nom) => ({ canShare: () => true, share: async () => { throw new DOMException('non', nom); } });
await test('feuille de partage : le fichier seul ; annulée, déjà ouverte, refusée ou absente', async () => {
  let recu = null;
  egal(await partagerFichier(blob, 'a.jpg', { nav: { canShare: () => true, share: async (d) => { recu = d; } } }), 'partage');
  egal([Object.keys(recu), recu.files[0].name, recu.files[0].type], [['files'], 'a.jpg', 'image/jpeg']);
  egal(await partagerFichier(blob, 'a.jpg', { nav: refus('AbortError') }), 'annule');
  egal(await partagerFichier(blob, 'a.jpg', { nav: refus('InvalidStateError') }), 'annule');
  egal(await partagerFichier(blob, 'a.jpg', { nav: refus('NotAllowedError') }), null);
  egal(await partagerFichier(blob, 'a.jpg', { nav: {} }), null);
  egal(await partagerFichier(blob, 'a.jpg', { nav: { share() {}, canShare: () => false } }), null);
});

const LIEN = 'https://thot-boomerang.github.io/isoloir/#/article/2026-12-23-essai';
const texteDe = (f, s) => espaces(f.querySelector(s).textContent);
async function apercu({ nav = {}, copier = async () => true, fabriquer = S.fabriquerStory, telecharger = () => true } = {}, f) {
  const fenetre = S.ouvrirStory({ id: '2026-12-23-essai', lien: LIEN, contenu: contenu({ titre: '<img src=x onerror="window.pirate=1">' }) }, { nav, copier, fabriquer, telecharger });
  try { await f(fenetre, fenetre.querySelector('.story-bouton')); } finally { if (fenetre.open) fenetre.close(); await attendre(0); }
}

await test('aperçu : lien copié tout de suite, bouton inactif jusqu’à l’image, partage dans le toucher', async () => {
  const appels = [];
  const nav = { canShare: () => true, share: async (d) => { appels.push(d.files[0].name); } };
  await apercu({ nav, copier: async (t) => { appels.push(t); return true; } }, async (f, b) => {
    egal([b.disabled, appels], [true, [LIEN]], 'à l’ouverture');
    await jusqua(() => !b.disabled, 'bouton actif');
    egal(texteDe(f, '.story-lien'), 'Le lien de l’article est copié. Dans Instagram, ajoute l’autocollant « Lien » et colle-le.');
    egal([texteDe(f, '.story-bouton'), !!f.querySelector('canvas.story-image'), f.querySelectorAll('img').length, window.pirate], ['Partager la story', true, 0, undefined]);
    b.click();
    egal(appels[1], 'isoloir-2026-12-23-essai.jpg', 'partage lancé sans attendre');
  });
});

await test('aperçu : copie refusée, la phrase ne dit pas « copié » et montre le lien', async () => {
  for (const copier of [async () => false, async () => { throw new Error('non'); }]) {
    await apercu({ copier }, async (f) => {
      await jusqua(() => f.querySelector('.story-adresse'), 'adresse');
      egal(texteDe(f, '.story-lien'), `Le lien n’a pas pu être copié. Le voici : ${LIEN}`);
    });
  }
});

await test('aperçu : partage annulé, rien ne change ; refusé, on propose d’enregistrer', async () => {
  const pris = [];
  const telecharger = (b, nom) => { pris.push(nom); return true; };
  await apercu({ nav: refus('AbortError'), telecharger }, async (f, b) => {
    await jusqua(() => !b.disabled, 'bouton'); b.click(); await attendre(20);
    egal([texteDe(f, '.story-bouton'), texteDe(f, '.story-message'), pris], ['Partager la story', '', []]);
  });
  await apercu({ nav: refus('NotAllowedError'), telecharger }, async (f, b) => {
    await jusqua(() => !b.disabled, 'bouton'); b.click(); await attendre(20);
    egal([texteDe(f, '.story-bouton'), pris], ['Enregistrer l’image', []]);
    vrai(/pas marché/.test(texteDe(f, '.story-message')), 'message');
    b.click(); await attendre(0);
    egal(pris, ['isoloir-2026-12-23-essai.jpg']);
  });
});

await test('aperçu : sans partage de fichier, « Enregistrer l’image » d’emblée ; image impossible, message clair', async () => {
  await apercu({}, async (f, b) => { await jusqua(() => !b.disabled, 'bouton'); egal(texteDe(f, '.story-bouton'), 'Enregistrer l’image'); });
  await apercu({ fabriquer: async () => { throw new Error('non'); } }, async (f, b) => {
    await attendre(10);
    egal([b.disabled, texteDe(f, '.story-zone')], [true, 'L’image n’a pas pu être fabriquée sur ce navigateur.']);
  });
});

await test('aperçu : fermé par le bouton ou un changement de page, la page n’est plus figée', async () => {
  await apercu({}, async (f) => {
    vrai(document.documentElement.classList.contains('page-figee'), 'figée');
    f.querySelector('.story-fermer').click(); await jusqua(() => !f.isConnected, 'retirée');
    vrai(!document.documentElement.classList.contains('page-figee'), 'libre');
  });
  await apercu({}, async (f) => { window.dispatchEvent(new Event('hashchange')); await jusqua(() => !f.isConnected, 'retirée'); });
});

await test('copie : l’ancienne méthode pose son champ dans la fenêtre ouverte', async () => {
  const f = document.createElement('dialog'); document.body.append(f); f.showModal();
  let ou = null;
  const exec = document.execCommand;
  document.execCommand = () => { ou = document.activeElement.parentNode; return true; };
  try { egal([await copierTexte('x', {}, f), ou === f, f.childElementCount], [true, true, 0]); } finally { document.execCommand = exec; f.close(); f.remove(); }
});

// ---------- Menu ----------

await test('menu : deux choix sur un article ; sans story (fiche, dossier, debunk) le bouton partage le lien comme avant', async () => {
  let ouvertes = 0;
  const bloc = boutonPartager('article', 'a-1', 'Titre', { story: () => { ouvertes += 1; } });
  document.body.append(bloc);
  const b = bloc.querySelector('.btn-partager'); const menu = bloc.querySelector('.menu-partage');
  const touche = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  egal([menu.hidden, b.getAttribute('aria-expanded')], [true, 'false']);
  b.click();
  egal([menu.hidden, [...menu.children].map((x) => x.textContent)], [false, ['Envoyer le lien', 'Mettre en story']]);
  touche('ArrowDown'); egal(document.activeElement.textContent, 'Mettre en story');
  touche('Escape'); egal([menu.hidden, document.activeElement === b], [true, true], 'Échap');
  b.click(); document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); egal(menu.hidden, true, 'toucher ailleurs');
  b.click(); menu.children[1].click(); egal([menu.hidden, ouvertes], [true, 1]);
  bloc.remove();
  egal([boutonPartager('dossier', 'd', 'T').tagName, boutonPartager('candidat', 'c', 'T').tagName, boutonPartager('verification', 'v', 'T').tagName], ['BUTTON', 'BUTTON', 'BUTTON']);
  egal([typeof S.storyDe('article', 'a-1', art()), S.storyDe('article', '../x', art())], ['function', null]);
});

await test('service worker : même version que le site, nouveaux fichiers dans la liste gardée', async () => {
  const sw = await (await fetch('../sw.js')).text();
  vrai(sw.includes(`const VERSION = '${VERSION_SITE}'`), 'version');
  for (const f of ['js/story.js', 'js/image-partage.js']) vrai(sw.includes(`'${f}'`), f);
});

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-story');
bilan.textContent = ko.length ? `${ko.length} échec(s) sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-story').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = r.ok ? `✓ ${r.nom}` : `✗ ${r.nom} — ${r.msg}`;
  return li;
}));
window.resultatsStory = resultats;
