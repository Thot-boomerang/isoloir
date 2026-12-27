// Tests du Grand format (contrat, « Grand format », 22/12/2026). Sans dépendance ; les données viennent d'un faux `fetch`.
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
// L'événement « close » d'une fenêtre peut tarder : on l'attend, 2 s au plus.
const sansFenetre = async () => { for (let i = 0; i < 40 && document.querySelector('dialog'); i += 1) await attendre(50); };

// ---------- Faux dépôt ----------

const JOUR = 86400000;
const ilYA = (jours) => new Date(Date.now() - jours * JOUR).toISOString();
const IMG = 'https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/images/';
const SRC = { nom: 'RFI — Un reportage', url: 'https://www.rfi.fr/x', date: '2026-12-14' };
const photo = (n, extra = {}) => ({ type: 'photo', url: `${IMG}2026-12-20-gf-port-${n}.jpg`, legende: `Légende ${n}`, credit: 'Photo : A. B. / Wikimedia Commons',
  licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:X.jpg', ...extra });
const ID = '2026-12-20-gf-port';
const resume = (id, jours, extra = {}) => ({ id, titre: `Titre ${id}`, chapo: 'Un chapô.', publie_le: ilYA(jours), minutes: 6, image: photo(0), chemin: `grands-formats/${id}.json`, ...extra });
const ARTICLE = {
  schema_version: 1, id: ID, titre: 'Le port qui attend', chapo: 'Un port, une ville. Voici pourquoi.', publie_le: ilYA(2), minutes: 6, image: photo(0),
  blocs: [
    { type: 'texte', texte: 'Premier paragraphe avec le **49.3** en gras.' },
    { type: 'texte', texte: 'Deuxième. <img src=x onerror="window.pirate=1"> et [un lien](javascript:alert(1)).' },
    { type: 'photo', ...photo(1, { cadrage: 0.17 }) },
    { type: 'intertitre', texte: 'Une partie' },
    { type: 'video', url: 'https://example.org/v.mp4' },
    { type: 'texte' }, null, 'bizarre', { texte: 'sans type' },
    { type: 'citation', texte: 'On attend.', auteur: 'Une habitante', source: SRC },
    { type: 'visuel', genre: 'graphique', url: `${IMG}${ID}-2.png`, largeur: 800, hauteur: 1000, alt: 'Description du graphique', legende: 'Légende du graphique', sources: [SRC, { nom: 'Insee', url: 'https://insee.fr/a' }] },
    { type: 'photo', ...photo(3, { url: 'https://example.org/volee.jpg' }) },
    { type: 'texte', texte: 'Dernier paragraphe.' },
  ],
  candidats: ['cand-a', 'inconnu'], dossiers: ['port', '../x'], sources: [SRC, { nom: 'Le Monde', url: 'https://lemonde.fr/a' }],
};
const ED = { schema_version: 1, publie_le: ilYA(0), essentiel: [{ titre: 'Une info', texte: 'Un texte.' }], presidentielle: [], monde: [] };
const BASE = {
  'latest.json': { schema_version: 1, genere_le: ilYA(0), derniere_edition: { chemin: 'editions/2026-12-22/1155.json' }, editions_recentes: [] },
  'editions/2026-12-22/1155.json': ED,
  'candidats/index.json': { schema_version: 1, candidats: [{ id: 'cand-a', nom: 'Alice Exemple', nom_court: 'Exemple', couleur: '#224488', statut: 'declare' }] },
  'dossiers/index.json': { schema_version: 1, dossiers: [{ id: 'port', titre: 'Le port' }] },
  'glossaire.json': { schema_version: 1, termes: [{ id: '49-3', terme: '49.3', variantes: [], definition: 'Article.', theme: 'institutions', sources: [] }] },
};
let fichiers = {};
let demandes = [];
const fetchVrai = window.fetch;
window.fetch = async (url) => {
  const u = String(url);
  demandes.push(u);
  const cle = Object.keys(fichiers).find((k) => u.endsWith('/' + k));
  return cle ? new Response(JSON.stringify(fichiers[cle]), { status: 200 }) : new Response('absent', { status: 404 });
};

const D = await import('../js/donnees.js');
const G = await import('../js/grand-format.js');
const L = await import('../js/loupe.js');
const { vuePresidentielle } = await import('../js/presidentielle.js');
const { trouverRoute, statDe } = await import('../js/navigation.js');
const { lienPartage } = await import('../js/partager.js');
const { articlesDuBilan } = await import('../js/stats.js');
const { dateTampon } = await import('../js/outils.js');
const { VERSION_SITE } = await import('../js/config.js');

const CLE_LUS = 'actu.grandformat.lus';
const lusAvant = localStorage.getItem(CLE_LUS);
localStorage.removeItem(CLE_LUS);
const index = (articles) => ({ schema_version: 1, articles });
const servir = (extra = {}) => { fichiers = { ...BASE, ...extra }; demandes = []; D.viderMemoire(); };
const ouvrir = (extra = {}) => { servir({ [`grands-formats/${ID}.json`]: { ...ARTICLE, ...extra } }); return G.vueGrandFormat({ id: ID }); };
const sansLocal = { local: false };

// ---------- Données ----------

await test('id : AAAA-MM-JJ-gf-<slug>, 59 caractères au plus', () => {
  for (const id of [ID, '2026-12-13-gf-exemple', `2026-12-13-gf-${'a'.repeat(45)}`]) egal(D.idGrandFormat(id), true, id);
  for (const id of ['2026-12-20-port', '../secret', '2026-12-20-gf-', '2026-12-20-gf-a--b', '2026-12-20-gf-A', `2026-12-13-gf-${'a'.repeat(46)}`, `${ID}/..`, `${ID}\n`, null, 3]) egal(D.idGrandFormat(id), false, String(id));
});

await test('id refusé : aucune requête ne part', async () => {
  servir();
  let erreur = '';
  await G.vueGrandFormat({ id: '2026-12-20-port' }).catch((e) => { erreur = e.message; });
  egal(erreur, 'absent');
  egal(demandes.filter((u) => u.includes('grands-formats')), []);
});

await test('index : absent, illisible ou d’une autre version, liste vide', async () => {
  for (const i of [null, undefined, 'x', [], {}, { schema_version: 2, articles: [resume(ID, 1)] }, { schema_version: 1 }, { schema_version: 1, articles: {} }]) egal(D.lireGrandsFormats(i), []);
  servir(); egal(await D.grandsFormatsLus(), []);
});

await test('index : 10 au plus, plus récent d’abord, entrées sans id valide, sans titre ou en double ignorées', () => {
  const l = Array.from({ length: 12 }, (_, i) => resume(`2026-12-20-gf-n${i}`, 12 - i));
  const lus = D.lireGrandsFormats(index([null, 'x', { id: '../x', titre: 'T' }, { id: ID }, ...l, l[11]]));
  egal([lus.length, lus[0].id, lus[9].id], [10, '2026-12-20-gf-n11', '2026-12-20-gf-n2']);
});

await test('blocs : types inconnus, vides ou illisibles ignorés ; image d’un autre site refusée', () => {
  egal(G.lireBlocs(ARTICLE.blocs, sansLocal).map((b) => b.type), ['texte', 'texte', 'photo', 'intertitre', 'citation', 'visuel', 'texte']);
  egal(G.lireBlocs(null), []); egal(G.lireBlocs({ a: 1 }), []);
});

await test('visuel : PNG du dépôt seulement ; dimensions illisibles remplacées', () => {
  const v = { url: `${IMG}a-1.png`, largeur: 800, hauteur: 1000 };
  egal([G.lireVisuel(v, sansLocal).largeur, G.lireVisuel(v, sansLocal).hauteur], [800, 1000]);
  egal([G.lireVisuel({ ...v, hauteur: 'x' }, sansLocal).largeur, G.lireVisuel({ ...v, hauteur: 'x' }, sansLocal).hauteur], [1600, 900]);
  for (const url of ['https://example.org/images/a.png', `${IMG}a.svg`, `${IMG}../a/b.png`, 'data:image/png;base64,AA', null]) egal(G.lireVisuel({ ...v, url }, sansLocal), null, String(url));
});

// ---------- Accueil ----------

await test('carte d’accueil : pendant 7 jours, le plus récent, jamais s’il a été ouvert', () => {
  const a = resume(ID, 0); const t = Date.parse(a.publie_le);
  egal(G.grandFormatAccueil([a], [], t + 7 * JOUR - 1).id, ID);
  egal(G.grandFormatAccueil([a], [], t + 7 * JOUR), null, 'après 7 jours');
  egal(G.grandFormatAccueil([a], [], t - 1), null, 'pas encore paru');
  egal(G.grandFormatAccueil([a, resume('2026-12-19-gf-avant', 1)], [ID], t + 1), null, 'ouvert : le précédent ne le remplace pas');
  egal(G.grandFormatAccueil([{ ...a, publie_le: 'x' }], [], t), null, 'date illisible');
  egal(G.grandFormatAccueil([]), null);
});

await test('accueil : la carte sous le premier bloc, puis plus rien une fois l’article ouvert', async () => {
  const avec = { 'grands-formats/index.json': index([resume(ID, 2)]), [`grands-formats/${ID}.json`]: ARTICLE };
  servir(avec);
  let page = await vuePresidentielle({ visitePrecedente: 0 }, 'accueil');
  const cartes = page.querySelectorAll('.gf-accueil');
  egal([cartes.length, cartes[0].getAttribute('href')], [1, `#/grand-format/${ID}`]);
  egal(cartes[0].querySelector('.gf-duree').textContent, '6 min de lecture');
  const blocs = [...page.children].filter((e) => !e.matches('.entete, .manchette, .aide-installation'));
  egal(blocs.indexOf(cartes[0]), 1, 'deuxième bloc');
  await G.vueGrandFormat({ id: ID });
  page = await vuePresidentielle({ visitePrecedente: 0 }, 'accueil');
  egal(page.querySelectorAll('.gf-accueil').length, 0, 'après lecture');
  egal(JSON.parse(localStorage.getItem(CLE_LUS)), [ID]);
});

// ---------- Fenêtre d'annonce ----------

await test('annonce : une fois par article, jamais s’il a été ouvert ni après 7 jours', () => {
  const a = resume(ID, 0); const t = Date.parse(a.publie_le) + 1;
  egal(G.grandFormatAAnnoncer([a], [], null, t).id, ID);
  egal(G.grandFormatAAnnoncer([a], [], '2026-12-13-gf-avant', t).id, ID, 'un autre a été annoncé');
  egal(G.grandFormatAAnnoncer([a], [], ID, t), null, 'déjà annoncé');
  egal(G.grandFormatAAnnoncer([a], [ID], null, t), null, 'déjà ouvert');
  egal(G.grandFormatAAnnoncer([a], [], null, t + 7 * JOUR), null, 'trop ancien');
});

await test('annonce : la fenêtre s’ouvre, se ferme, ne revient pas ; rien si le lecteur a changé de page', async () => {
  const cle = 'actu.grandformat.annonce';
  const avant = localStorage.getItem(cle); const lus = localStorage.getItem(CLE_LUS);
  const nouveau = '2026-12-26-gf-annonce';
  localStorage.removeItem(cle);
  try {
    servir({ 'grands-formats/index.json': index([resume(nouveau, 1)]) });
    egal([await G.annoncerGrandFormat(() => false), localStorage.getItem(cle)], [null, null], 'page changée : pas perdue');
    const f = await G.annoncerGrandFormat();
    egal([f.open, f.querySelector('h2').textContent, f.querySelector('.gf-annonce-lire').getAttribute('href')], [true, `Titre ${nouveau}`, `#/grand-format/${nouveau}`]);
    f.querySelector('.gf-annonce-plus-tard').click(); await sansFenetre();
    egal([document.querySelectorAll('dialog').length, document.documentElement.classList.contains('page-figee')], [0, false], 'fermée');
    egal(await G.annoncerGrandFormat(), null, 'ne revient pas');
  } finally {
    if (avant === null) localStorage.removeItem(cle); else localStorage.setItem(cle, avant);
    if (lus === null) localStorage.removeItem(CLE_LUS); else localStorage.setItem(CLE_LUS, lus);
  }
});

// ---------- L'essentiel ----------

await test('L’essentiel : sans article, pas de sous-onglets ; avec, les deux', async () => {
  servir();
  egal((await vuePresidentielle({}, 'essentiel')).querySelector('.sous-onglets'), null);
  servir({ 'grands-formats/index.json': index([resume(ID, 30)]) });
  const p = await vuePresidentielle({}, 'essentiel');
  egal([...p.querySelectorAll('.sous-onglet')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')]),
    [['L’essentiel', '#/essentiel', 'page'], ['Grand format', '#/grand-format', null]]);
});

await test('liste : grandes cartes avec tampon, titre, chapô et durée ; champs manquants tolérés', async () => {
  servir({ 'grands-formats/index.json': index([resume(ID, 1), { id: '2026-12-01-gf-nu', titre: 'Nu' }]) });
  const p = await G.vueGrandsFormats();
  const [a, b] = p.querySelectorAll('.gf-carte');
  egal([a.querySelector('.image-cadre .tampon-date').textContent, a.querySelector('.gf-carte-titre').textContent, a.querySelector('.gf-duree').textContent], [dateTampon(ilYA(1)), `Titre ${ID}`, '6 min de lecture']);
  egal(a.querySelector('img').loading, 'lazy');
  egal([b.textContent, b.getAttribute('href')], ['Nu', '#/grand-format/2026-12-01-gf-nu']);
  a.querySelector('img').dispatchEvent(new Event('error'));
  egal([!!a.querySelector('.image-cadre'), a.firstElementChild.textContent], [false, dateTampon(ilYA(1))], 'photo absente : le tampon reste');
});

await test('liste vide : un message, pas de sous-onglets', async () => {
  servir();
  const p = await G.vueGrandsFormats();
  egal([!!p.querySelector('.sous-onglets'), !!p.querySelector('.vide')], [false, true]);
});

// ---------- Lecture ----------

await test('lecture : ouverture, titre, chapô, blocs dans l’ordre, sources repliées', async () => {
  const p = await ouvrir();
  egal(p.querySelector('h1').textContent, 'Le port qui attend');
  egal([...p.querySelector('.gf-corps').children].map((e) => e.tagName + (e.classList.contains('gf-citation') ? '.citation' : '')), ['DIV', 'DIV', 'FIGURE', 'H2', 'FIGURE.citation', 'FIGURE', 'DIV']);
  egal(p.querySelector('.gf-ouverture img').loading, 'eager');
  egal([p.querySelector('.gf-sources-phrase').textContent, p.querySelector('.gf-sources details').open, p.querySelector('.gf-sources summary').textContent],
    ['Cet article s’appuie sur des reportages et documents publiés, cités ci-dessous.', false, 'Les sources de cet article (2)']);
  egal(p.querySelectorAll('.gf-sources li').length, 2);
  egal([p.querySelectorAll('.lien-fiche').length, p.querySelectorAll('.rang-bulles .bulle').length], [1, 1], 'dossier et candidat connus');
  egal(p.querySelectorAll('.gf-texte .mot-glossaire').length, 1, 'mot expliqué');
});

await test('lecture : alinéa et lettrine au premier paragraphe seulement', async () => {
  const p = await ouvrir();
  egal([...p.querySelectorAll('.gf-texte')].map((e) => e.classList.contains('texte-article')), [true, false, false]);
});

await test('images du texte : au défilement, place réservée, légende et crédit', async () => {
  const p = await ouvrir();
  const [ph, vi] = p.querySelectorAll('.gf-corps .gf-figure');
  const i1 = ph.querySelector('img'); const i2 = vi.querySelector('img');
  egal([i1.loading, i1.style.objectPosition, !!i1.closest('.image-cadre')], ['lazy', '50% 17%', true]);
  egal([i2.loading, i2.getAttribute('width'), i2.getAttribute('height'), i2.alt], ['lazy', '800', '1000', 'Description du graphique']);
  egal(ph.querySelector('figcaption .image-legende-texte').textContent, 'Légende 1');
  egal(ph.querySelector('.image-credit a').href, 'https://commons.wikimedia.org/wiki/File:X.jpg');
  egal(espaces(vi.querySelector('.image-credit').textContent), 'Sources : RFI, Insee');
});

await test('image du texte qui ne charge pas : la place reste, la description la remplace', async () => {
  const p = await ouvrir();
  const vi = p.querySelectorAll('.gf-corps .gf-figure')[1];
  vi.querySelector('img').dispatchEvent(new Event('error'));
  egal(vi.querySelector('.gf-indisponible').style.aspectRatio, '800 / 1000', 'proportions gardées');
  egal([vi.querySelectorAll('img, button').length, vi.querySelector('.gf-indisponible').textContent], [0, 'Image indisponibleDescription du graphique']);
});

await test('sécurité : aucun HTML venu des données, aucun lien autre que https', async () => {
  const p = await ouvrir({ titre: '<b>Gras</b>', sources: [{ nom: 'Piège', url: 'javascript:alert(1)' }] });
  egal(p.querySelector('h1').textContent, '<b>Gras</b>');
  egal([...p.querySelectorAll('img')].every((i) => i.src.startsWith(IMG)), true, 'images');
  egal([...p.querySelectorAll('a')].every((a) => /^(https:|#\/)/.test(a.getAttribute('href'))), true, 'liens');
  egal(window.pirate, undefined);
});

await test('article presque vide ou mal formé : la page s’affiche', async () => {
  servir({ [`grands-formats/${ID}.json`]: { schema_version: 1 } });
  let p = await G.vueGrandFormat({ id: ID });
  egal([p.querySelector('h1').textContent, !!p.querySelector('.gf-ouverture'), !!p.querySelector('.gf-sources')], ['Sans titre', false, false]);
  p = await ouvrir({ titre: 4, chapo: {}, publie_le: 12, minutes: '6', image: 'x', blocs: 'x', candidats: 'x', dossiers: 3, sources: [null, 'x'] });
  egal(p.querySelector('h1').textContent, 'Sans titre');
  p = await ouvrir({ blocs: [{ type: 'citation', texte: 'Seule.' }, { type: 'visuel', url: `${IMG}a.png` }] });
  egal(p.querySelectorAll('.gf-corps figure').length, 2);
});

await test('texte lu : titre, chapô, intertitres, paragraphes, citations ; ni légendes ni sources', () => {
  const t = G.texteGrandFormat({ ...ARTICLE, blocs: ARTICLE.blocs.filter((b) => !b || !/pirate/.test(b.texte)) });
  egal(t, 'Le port qui attend. Un port, une ville. Voici pourquoi. Premier paragraphe avec le 49.3 en gras. Une partie. Une habitante : « On attend. ». Dernier paragraphe.');
});

await test('barre de progression : 0 en haut, 1 à la fin du texte, bornée', () => {
  egal([G.partLue(0, 5000, 800), G.partLue(2100, 5000, 800), G.partLue(4200, 5000, 800), G.partLue(9000, 5000, 800), G.partLue(-50, 5000, 800), G.partLue(0, 500, 800)], [0, 0.5, 1, 1, 0, 1]);
});

// ---------- Image en grand ----------

await test('zoom : borné entre 1 et 5, le point visé reste en place, l’image ne quitte pas l’écran', () => {
  const im = { l: 400, h: 300 }; const z = { l: 400, h: 800 };
  egal(L.zoomer({ e: 1, x: 0, y: 0 }, 2, 100, 0, im, z), { e: 2, x: -100, y: 0 });
  egal(L.zoomer({ e: 1, x: 0, y: 0 }, 99, 0, 0, im, z).e, 5);
  egal(L.zoomer({ e: 2, x: -100, y: 0 }, 0.1, 0, 0, im, z), { e: 1, x: 0, y: 0 });
  egal(L.borner({ e: 2, x: 999, y: 999 }, im, z), { e: 2, x: 200, y: 0 });
});

await test('un toucher ouvre l’image en grand ; Fermer ou un changement de page la referme', async () => {
  const p = await ouvrir();
  document.body.append(p);
  try {
    const b = p.querySelectorAll('.gf-corps .gf-agrandir')[1];
    b.click();
    let f = document.querySelector('dialog.loupe');
    egal([f.open, f.querySelector('img').src, f.querySelector('img').alt, f.querySelector('.loupe-legende').textContent], [true, `${IMG}${ID}-2.png`, 'Description du graphique', 'Légende du graphique']);
    f.querySelector('.loupe-fermer').click(); await sansFenetre();
    egal(document.querySelectorAll('dialog.loupe').length, 0, 'bouton Fermer');
    b.click(); window.dispatchEvent(new Event('hashchange')); await sansFenetre();
    f = document.querySelector('dialog.loupe');
    egal([f, document.documentElement.classList.contains('page-figee')], [null, false], 'changement de page');
  } finally { p.remove(); }
});

// ---------- Adresses, partage, statistiques, version ----------

await test('routes : liste comptée « essentiel », lecture comptée « article » ; id accepté dans les articles du bilan', () => {
  const l = trouverRoute('/grand-format'); const a = trouverRoute(`/grand-format/${ID}`);
  egal([l.route.nom, l.route.onglet, statDe(l.route, l.params)], ['grands-formats', 'essentiel', 'essentiel']);
  egal([a.route.nom, a.route.onglet, statDe(a.route, a.params), a.params], ['grand-format', 'essentiel', 'article', [ID]]);
  const long = `2026-12-13-gf-${'a'.repeat(45)}`;
  egal(articlesDuBilan({ [ID]: 2, [long]: 1 }), { [ID]: 2, [long]: 1 });
});

await test('partage : …/#/grand-format/<id>', () => {
  egal(lienPartage('grand-format', ID, 'https://exemple.fr/isoloir/'), `https://exemple.fr/isoloir/#/grand-format/${ID}`);
});

window.fetch = fetchVrai;

await test('service worker : même version que le site, nouveaux fichiers dans la liste gardée', async () => {
  const sw = await (await fetch('../sw.js')).text();
  vrai(sw.includes(`const VERSION = '${VERSION_SITE}'`), 'version');
  for (const f of ['js/grand-format.js', 'js/loupe.js']) vrai(sw.includes(`'${f}'`), f);
});

if (lusAvant === null) localStorage.removeItem(CLE_LUS); else localStorage.setItem(CLE_LUS, lusAvant);

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-gf');
bilan.textContent = ko.length ? `${ko.length} échec(s) sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-gf').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = r.ok ? `✓ ${r.nom}` : `✗ ${r.nom} — ${r.msg}`;
  return li;
}));
window.resultatsGrandFormat = resultats;
