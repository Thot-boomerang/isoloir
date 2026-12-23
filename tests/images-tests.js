// Tests de l'image des articles monde (web/js/image-article.js, web/js/carte.js), sans dépendance.
import { lireImage, urlPhotoSure, imageArticle } from '../js/image-article.js';
import { lireCarteDossier } from '../js/carte.js';

const resultats = [];
function test(nom, f) {
  try { f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}

const URL_OK = 'https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/images/2026-12-16-onu.jpg';
const PHOTO = {
  type: 'photo', url: URL_OK, legende: 'La salle de l’Assemblée générale des Nations unies, à New York',
  credit: 'Photo : Patrick Gruban / Wikimedia Commons', licence: 'CC BY-SA 2.0',
  page: 'https://commons.wikimedia.org/wiki/File:UN_General_Assembly_hall.jpg',
};
const CARTE = { type: 'carte', lieu: 'Kiev, Ukraine', lat: 50.45, lon: 30.52, zoom: 6 };
const art = (extra = {}) => ({ id: '2026-12-16-onu', rubrique: 'monde', titre: 'Titre', dossiers: [], ...extra });
const sansLocal = { local: false };
const espaces = (t) => t.replace(/\s/g, ' '); // l'affichage met des espaces insécables (typographie française)

// ---------- Adresse de la photo ----------

test('photo : seule la copie raw.githubusercontent.com/…/images/…jpg est acceptée', () => {
  egal(urlPhotoSure(URL_OK, sansLocal), URL_OK);
  egal(urlPhotoSure(URL_OK.replace('.jpg', '.jpeg'), sansLocal), URL_OK.replace('.jpg', '.jpeg'));
  egal(urlPhotoSure(URL_OK.replace('/images/', '/photos/'), sansLocal), null, 'dossier photos/');
  egal(urlPhotoSure('https://upload.wikimedia.org/wikipedia/commons/0/05/UN_General_Assembly_hall.jpg', sansLocal), null, 'Wikimedia');
  egal(urlPhotoSure(URL_OK.replace('https:', 'http:'), sansLocal), null, 'http');
  egal(urlPhotoSure(URL_OK + '?x=1', sansLocal), null, 'paramètres');
  egal(urlPhotoSure(42, sansLocal), null, 'pas un texte');
});

test('photo : une image du site lui-même seulement en test local (?exemples)', () => {
  const ici = new URL('../docs/exemples/images/a.jpg', location.href).href;
  egal(urlPhotoSure(ici, sansLocal), null, 'hors test local');
  egal(urlPhotoSure(ici, { local: true }), ici, 'test local');
  egal(urlPhotoSure('https://example.org/a.jpg', { local: true }), null, 'autre site, même en local');
});

// ---------- Choix de l'image ----------

test('photo complète : adresse, légende, crédit, licence, page, repli sur le premier dossier', () => {
  egal(lireImage(art({ image: PHOTO, dossiers: ['onu', 'ukraine'] }), sansLocal), {
    type: 'photo', src: URL_OK, legende: PHOTO.legende, credit: PHOTO.credit, licence: 'CC BY-SA 2.0', page: PHOTO.page,
    cadrage: 0.5, repli: { type: 'dossier', id: 'onu' },
  });
});

test('photo à l’adresse refusée : carte du premier dossier, sinon rien', () => {
  const wiki = { ...PHOTO, url: 'https://upload.wikimedia.org/wikipedia/commons/0/05/UN_General_Assembly_hall.jpg' };
  egal(lireImage(art({ image: wiki, dossiers: ['onu'] }), sansLocal), { type: 'dossier', id: 'onu' });
  egal(lireImage(art({ image: wiki }), sansLocal), null);
});

test('photo : page qui n’est pas en https ignorée, champs manquants vides', () => {
  const r = lireImage(art({ image: { type: 'photo', url: URL_OK, page: 'javascript:alert(1)' } }), sansLocal);
  egal([r.page, r.legende, r.credit, r.licence, r.repli], [null, '', '', '', null]);
});

test('carte : lieu, centre et zoom', () => {
  egal(lireImage(art({ image: CARTE, dossiers: ['ukraine'] })), { type: 'carte', lieu: 'Kiev, Ukraine', centre: [50.45, 30.52], zoom: 6 });
});

test('carte : zoom ramené entre 2 et 10, 5 par défaut', () => {
  egal(lireImage(art({ image: { ...CARTE, zoom: 14 } })).zoom, 10);
  egal(lireImage(art({ image: { ...CARTE, zoom: 0 } })).zoom, 2);
  egal(lireImage(art({ image: { ...CARTE, zoom: 6.4 } })).zoom, 6);
  egal(lireImage(art({ image: { ...CARTE, zoom: undefined } })).zoom, 5);
});

test('carte hors limites ou incomplète : carte du dossier, sinon rien', () => {
  egal(lireImage(art({ image: { ...CARTE, lat: 95 }, dossiers: ['ukraine'] })), { type: 'dossier', id: 'ukraine' });
  egal(lireImage(art({ image: { ...CARTE, lon: -181 }, dossiers: ['ukraine'] })), { type: 'dossier', id: 'ukraine' });
  egal(lireImage(art({ image: { ...CARTE, lat: '50.45' } })), null, 'latitude en texte');
});

test('image absente : carte du premier dossier lié valide ; sans dossier, rien', () => {
  egal(lireImage(art({ dossiers: ['../x', 'ukraine', 'onu'] })), { type: 'dossier', id: 'ukraine' });
  egal(lireImage(art()), null);
  egal(lireImage(art({ dossiers: null })), null);
});

test('type inconnu : comme une image absente', () => {
  egal(lireImage(art({ image: { type: 'video' }, dossiers: ['onu'] })), { type: 'dossier', id: 'onu' });
  egal(lireImage(art({ image: 'photo.jpg' })), null);
});

test('article qui n’est pas « monde » : jamais d’image', () => {
  egal(lireImage({ ...art({ image: PHOTO, dossiers: ['onu'] }), rubrique: 'campagne' }, sansLocal), null);
  egal(lireImage(null), null);
});

test('carte d’un dossier : centre, sinon premier point ; zoom borné', () => {
  egal(lireCarteDossier({ centre: [48.85, 2.35], zoom: 4, points: [] }), { centre: [48.85, 2.35], zoom: 4, points: [] });
  const p = { nom: 'A', lat: 10, lon: 20 };
  egal(lireCarteDossier({ points: [p] }), { centre: [10, 20], zoom: 5, points: [p] });
  egal(lireCarteDossier({ centre: [200, 2], zoom: 30, points: [p] }).centre, [10, 20], 'centre hors limites');
  egal(lireCarteDossier({ centre: [1, 2], zoom: 30 }).zoom, 18);
  egal(lireCarteDossier({ centre: ['a', 2] }), null);
  egal(lireCarteDossier(null), null);
});

// ---------- Ce qui est dessiné ----------

test('photo dans l’article : alt = légende, lazy, taille réservée, crédit · licence en lien vers la page', () => {
  const fig = imageArticle(art({ image: PHOTO }), { local: false });
  const img = fig.querySelector('img');
  egal([img.alt, img.loading, img.getAttribute('width'), img.getAttribute('height')], [PHOTO.legende, 'lazy', '800', '450']);
  egal(fig.querySelector('.image-legende-texte').textContent, PHOTO.legende);
  const lien = fig.querySelector('.image-credit a');
  egal([espaces(lien.textContent), lien.href, lien.target, lien.rel], ['Photo : Patrick Gruban / Wikimedia Commons · CC BY-SA 2.0', PHOTO.page, '_blank', 'noopener noreferrer']);
});

test('photo sur une carte d’article (déjà un lien) : crédit en texte, sans lien imbriqué', () => {
  const fig = imageArticle(art({ image: PHOTO }), { dansCarte: true, local: false });
  egal(fig.querySelectorAll('a').length, 0);
  egal(espaces(fig.querySelector('.image-credit').textContent), 'Photo : Patrick Gruban / Wikimedia Commons · CC BY-SA 2.0');
});

test('photo qui ne charge pas : la carte du dossier la remplace, la légende part', () => {
  const fig = imageArticle(art({ image: PHOTO, dossiers: ['onu'] }), { local: false });
  const parent = document.createElement('div'); parent.append(fig);
  fig.querySelector('img').dispatchEvent(new Event('error'));
  egal([fig.isConnected || fig.parentNode === parent, !!fig.querySelector('img'), !!fig.querySelector('.image-legende')], [true, false, false]);
  egal(fig.querySelector('.image-cadre').classList.contains('image-carte'), true);
});

test('photo qui ne charge pas, sans dossier : le bloc disparaît', () => {
  const fig = imageArticle(art({ image: PHOTO }), { local: false });
  const parent = document.createElement('div'); parent.append(fig);
  fig.querySelector('img').dispatchEvent(new Event('error'));
  egal(parent.children.length, 0);
});

test('carte : bloc 16:9 décrit (« Carte : lieu »), étiquette du lieu', () => {
  const fig = imageArticle(art({ image: CARTE }));
  const cadre = fig.querySelector('.image-cadre');
  egal([cadre.getAttribute('role'), cadre.getAttribute('aria-label'), fig.querySelector('.image-lieu').textContent], ['img', 'Carte : Kiev, Ukraine', 'Kiev, Ukraine']);
});

test('pas d’image ni de dossier : rien n’est ajouté', () => {
  egal(imageArticle(art()), null);
  egal(imageArticle({ ...art({ image: CARTE }), rubrique: 'sondage' }), null);
});

// ---------- Affichage ----------

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-images');
bilan.textContent = ko.length ? `${ko.length} test(s) en échec sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-images').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = (r.ok ? '✓ ' : '✕ ') + r.nom + (r.msg ? ` — ${r.msg}` : '');
  return li;
}));
window.resultatsTestsImages = { total: resultats.length, echecs: ko.map((r) => `${r.nom} — ${r.msg}`) };
