// Tests de la barre du bas à 5 onglets (lot 44, comme l'app 1.12) et de la redirection des anciennes adresses.
// Sans dépendance. Les données sont celles du dépôt (docs/exemples/), servies par un faux `fetch` puis par le site lui-même
// (`?exemples`) dans le cadre : rien n'est lu sur le dépôt des éditions.
import { ONGLETS, ROUTES, redirection, trouverRoute, statDe, cheminDe, memeOnglet } from '../js/navigation.js';
import { ONGLETS_STATS } from '../js/stats.js';
import { SOURCE_DONNEES } from '../js/config.js';
import { EDITION_TEST } from '../js/boussole.js';

const resultats = [];
async function test(nom, f) {
  try { await f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
function vrai(v, quoi) { if (!v) throw new Error(quoi); }
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function jusqua(f, quoi, ms = 8000) {
  const fin = Date.now() + ms;
  for (;;) {
    let v; try { v = f(); } catch { v = false; }
    if (v) return v;
    if (Date.now() > fin) throw new Error(`délai dépassé : ${quoi}`);
    await attendre(50);
  }
}

// Anciennes adresses du site à 3 onglets → onglet du bas attendu (et nouvelle adresse).
const ANCIENNES = [
  ['/', '/', 'accueil'],
  ['/presidentielle', '/', 'accueil'],
  ['/candidats', '/candidats', 'candidats'],
  ['/actu', '/actu', 'essentiel'],
  ['/geopolitique', '/monde', 'monde'],
  ['/geopolitique/europe', '/monde/europe', 'monde'],
  ['/geopolitique/moyen-orient', '/monde/moyen-orient', 'monde'],
  ['/geopolitique/afrique', '/monde/afrique', 'monde'],
  ['/geopolitique/ameriques', '/monde/ameriques', 'monde'],
  ['/geopolitique/asie', '/monde/asie', 'monde'],
  ['/geopolitique/monde', '/monde/monde', 'monde'],
  ['/geopolitique/positif', '/monde/positif', 'monde'],
  ['/verifications', '/verifications', 'vraifaux'],
  // Liens partagés, notifications du site (#/, #/quiz, #/article/<id>) : adresse inchangée.
  ['/article/2026-12-18-p-budget', '/article/2026-12-18-p-budget', 'accueil'],
  ['/candidat/cand-a', '/candidat/cand-a', 'candidats'],
  ['/dossier/guerre-ukraine', '/dossier/guerre-ukraine', 'monde'],
  ['/verification/v-1', '/verification/v-1', 'vraifaux'],
  ['/quiz', '/quiz', 'candidats'],
];

// ---------- Onglets, routes, redirections (sans affichage) ----------

await test('5 onglets dans l’ordre de l’app, libellés et adresses', () => {
  egal(ONGLETS.map((o) => [o.id, o.libelle, o.href]), [
    ['accueil', 'Accueil', '#/'], ['candidats', 'Candidats', '#/candidats'], ['monde', 'Monde', '#/monde'],
    ['essentiel', 'L’essentiel', '#/essentiel'], ['vraifaux', 'Debunk', '#/verifications'],
  ]);
});

await test('chaque onglet ouvre sa propre route, comptée sous un nom du contrat', () => {
  const stats = { accueil: 'accueil', candidats: 'candidats', monde: 'monde', essentiel: 'essentiel', vraifaux: 'verifications' };
  for (const o of ONGLETS) {
    const t = trouverRoute(cheminDe(o.href));
    vrai(t, `pas de route pour ${o.href}`);
    egal(t.route.onglet, o.id, `${o.href} : onglet`);
    egal(t.route.sous, true, `${o.href} : position gardée au retour`);
    egal(statDe(t.route, t.params), stats[o.id], `${o.href} : statistique`);
  }
});

await test('anciennes adresses : redirigées vers le nouvel onglet (ou inchangées)', () => {
  for (const [ancienne, nouvelle, onglet] of ANCIENNES) {
    const r = redirection(ancienne);
    egal(r ?? ancienne, nouvelle, `${ancienne} :`);
    egal(redirection(nouvelle), null, `${nouvelle} ne doit plus être redirigée`);
    const t = trouverRoute(nouvelle);
    vrai(t, `pas de route pour ${nouvelle}`);
    egal(t.route.onglet, onglet, `${ancienne} → onglet`);
  }
});

await test('Monde : un sous-onglet par continent, Positif compté à part', () => {
  for (const c of ['europe', 'moyen-orient', 'afrique', 'ameriques', 'asie', 'monde']) {
    const t = trouverRoute(`/monde/${c}`);
    egal([t.route.nom, t.params[0], statDe(t.route, t.params)], ['monde', c, 'monde'], c);
  }
  const p = trouverRoute('/monde/positif');
  egal(statDe(p.route, p.params), 'positif');
});

await test('L’actu en détail (#/actu) : onglet L’essentiel, à la section des articles, comptée « actu »', () => {
  const t = trouverRoute('/actu');
  egal([t.route.nom, t.route.onglet, t.route.ancre, statDe(t.route, t.params)], ['essentiel', 'essentiel', 'articles', 'actu']);
});

await test('statistiques : toute route compte sous un nom admis par le contrat', () => {
  const exemples = ['/', '/candidats', '/monde', '/monde/asie', '/monde/positif', '/essentiel', '/actu', '/verifications', '/verification/v',
    '/sondages', '/guide-sondages', '/comparateur', '/comparateur/duel/a/b', '/comparateur/economie-emploi', '/boussole', '/boussole/autre',
    '/boussole/detail/a', '/echiquier', '/casseroles', '/quiz', '/quiz/semaine/2026-12-20', '/quiz/libre', '/candidat/a/promesses/securite',
    '/mes-candidats', '/agenda', '/lexique', '/notifications', '/article/a', '/dossier/d'];
  for (const c of exemples) {
    const t = trouverRoute(c);
    vrai(t, `pas de route pour ${c}`);
    vrai(ONGLETS_STATS.includes(statDe(t.route, t.params)), `${c} : « ${statDe(t.route, t.params)} » hors du contrat`);
  }
  egal(ROUTES.every((r) => ONGLETS.some((o) => o.id === r.onglet)), true, 'chaque route allume un des 5 onglets');
  egal(trouverRoute('/inconnu'), null, 'page inconnue');
  egal(trouverRoute('/geopolitique'), null, 'l’ancienne adresse n’a plus de vue à elle');
});

await test('adresse lue et onglet déjà ouvert', () => {
  egal([cheminDe(''), cheminDe('#'), cheminDe('#/'), cheminDe('#/monde/europe'), cheminDe('#/candidat/%C3%A9')], ['/', '/', '/', '/monde/europe', '/candidat/é']);
  egal(cheminDe('#/%E0%A4%A'), '/%E0%A4%A', 'adresse mal encodée gardée');
  egal([memeOnglet('', '#/'), memeOnglet('#/', '#/'), memeOnglet('#/monde', '#/monde'), memeOnglet('#/monde/asie', '#/monde')], [true, true, true, false]);
});

await test('icônes au trait des 5 onglets (dessins de l’app)', async () => {
  const { icone } = await import('../js/outils.js');
  for (const o of ONGLETS) {
    const svg = icone(o.icone, 22);
    vrai(svg.querySelectorAll('path').length > 0, `icône « ${o.icone} » vide`);
    egal([svg.getAttribute('fill'), svg.getAttribute('stroke')], ['none', 'currentColor'], o.icone);
  }
});

// ---------- Contenu de chaque onglet (données d'exemple du dépôt, faux fetch) ----------

const fetchVrai = window.fetch;
const EXEMPLES = new URL('../../docs/exemples/', location.href).href;
window.fetch = (url, opts) => {
  const u = String(url);
  if (!u.startsWith(SOURCE_DONNEES)) return Promise.resolve(new Response('absent', { status: 404 }));
  return fetchVrai(EXEMPLES + u.slice(SOURCE_DONNEES.length), opts);
};
const P = await import('../js/presidentielle.js');
const G = await import('../js/geopolitique.js');
const ctx = { visitePrecedente: 0 };
const liens = (page) => [...page.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href'));
function liensValides(page, quoi) {
  for (const href of liens(page)) {
    const c = cheminDe(href);
    egal(redirection(c), null, `${quoi} : lien vers une ancienne adresse ${href}`);
    vrai(trouverRoute(c), `${quoi} : lien sans page ${href}`);
  }
}

await test('Accueil à 3 blocs : le test en haut (en bas une fois fait), 3 infos du jour + « Voir plus », un Debunk', async () => {
  localStorage.removeItem('actu.boussole');
  const page = await P.vueAccueil(ctx);
  egal(page.querySelector('h1').textContent, 'Présidentielle');
  egal(page.querySelector('.sous-onglets'), null, 'sous-onglets');
  const blocs = () => [...page.querySelectorAll(':scope > .carte-test, :scope > #infos-jour, :scope > .debunk-accueil')].map((b) => b.id || b.className.split(' ')[0]);
  egal(blocs()[0], 'carte-test', 'le test en haut');
  egal(page.querySelector('.carte-test .btn-quiz').textContent, 'Faites le test');
  egal(page.querySelector('.carte-test-titre').textContent.replace(/\s/g, ' '), 'Quel candidat est le plus proche de vous ?');
  vrai(page.querySelectorAll('#infos-jour .info-jour').length >= 1 && page.querySelectorAll('#infos-jour .info-jour').length <= 3, '1 à 3 infos');
  vrai(page.querySelector('#infos-jour a.voir-plus[href="#/essentiel"]'), 'Voir plus → L’essentiel');
  egal(page.querySelector('#sondages'), null, 'les sondages sont dans l’onglet Candidats');
  egal(page.querySelector('details.essentiel'), null, 'le brief est dans l’onglet L’essentiel');
  liensValides(page, 'Accueil');
  // Test fait : il passe en bas et devient « Revoir mes résultats / Refaire le test ».
  localStorage.setItem('actu.boussole', JSON.stringify({ ordre: ['q'], reponses: { q: { option: 'a' } }, pos: 0, fini: true, edition: EDITION_TEST, resultat: { top: [] } }));
  const apres = await P.vueAccueil(ctx);
  const enfants = [...apres.querySelectorAll(':scope > .carte-test, :scope > #infos-jour, :scope > .debunk-accueil')];
  egal(enfants[enfants.length - 1].classList.contains('carte-test'), true, 'le test en bas');
  egal([...apres.querySelectorAll('.carte-test .btn-quiz')].map((b) => b.textContent), ['Revoir mes résultats', 'Refaire le test']);
  // Résultat d'avant le test renouvelé (sans « edition ») : la carte remonte et invite à le refaire.
  localStorage.setItem('actu.boussole', JSON.stringify({ ordre: ['q'], reponses: { q: { option: 'a' } }, pos: 0, fini: true, resultat: { top: [] } }));
  const vieux = await P.vueAccueil(ctx);
  const ordre = [...vieux.querySelectorAll(':scope > .carte-test, :scope > #infos-jour')];
  egal(ordre[0].classList.contains('carte-test'), true, 'le test renouvelé en haut');
  egal([...vieux.querySelectorAll('.carte-test .btn-quiz')].map((b) => b.textContent), ['Refaire le test', 'Revoir mes résultats']);
  localStorage.removeItem('actu.boussole');
});

await test('À la une (ordinateur) : le plus important des dernières 24 h, puis le plus récent ; la photo passe devant pour le monde', async () => {
  const { choisirUne } = await import('../js/presidentielle.js');
  const a = (id, publie_le, importance, image) => ({ id, titre: id, publie_le, importance, rubrique: 'monde', image });
  const photo = { type: 'photo', url: 'https://raw.githubusercontent.com/x/y/main/images/z.jpg' };
  const l = [a('recent', '2026-12-23T10:00:00+01:00', 2), a('majeur', '2026-12-22T17:00:00+01:00', 1), a('majeur-vieux', '2026-12-20T10:00:00+01:00', 1),
    a('photo', '2026-12-23T08:00:00+01:00', 3, photo)];
  egal([choisirUne(l).id, choisirUne(l, { avecPhoto: true }).id, choisirUne([])], ['majeur', 'photo', null]);
});

await test('Rien ne disparaît : ce qui a quitté l’accueil est dans un autre onglet', async () => {
  const cand = await P.vueCandidats(ctx);
  vrai(cand.querySelector('a.gros-bouton[href="#/comparateur"]'), 'Comparer (Candidats)');
  vrai(cand.querySelector('a.gros-bouton[href="#/boussole"]'), 'le test (Candidats)');
  vrai(cand.querySelector('a[href="#/quiz"], a[href^="#/quiz/"]'), 'quiz (Candidats)');
  vrai(cand.querySelector('a[href="#/mes-candidats"]'), 'Mes candidats (Candidats)');
  const ess = await P.vueEssentiel(ctx);
  vrai(ess.querySelector('details.essentiel'), 'le brief (L’essentiel)');
  vrai(ess.querySelector('#articles'), 'L’actu en détail (L’essentiel)');
});

await test('Candidats : recherche, Comparer et le test, sondages (comme l’app), échiquier, casseroles, la liste', async () => {
  const page = await P.vueCandidats(ctx);
  egal(page.querySelector('h1').textContent, 'Candidats');
  egal(page.querySelector('.sous-onglets'), null, 'sous-onglets');
  vrai(page.querySelector('#candidats > .recherche-haut'), 'recherche en haut');
  egal([...page.querySelectorAll('.gros-bouton')].map((a) => a.getAttribute('href')), ['#/comparateur', '#/boussole']);
  vrai(page.querySelector('#sondages .bloc-titre'), 'bloc Sondages');
  vrai(page.querySelector('#sondages a[href="#/sondages"]'), 'lien vers tous les sondages');
  vrai(page.querySelector('a[href="#/echiquier"]') && page.querySelector('a[href="#/casseroles"]'), 'échiquier et casseroles');
  vrai(page.querySelectorAll('.grille-bulles .bulle').length > 0, 'liste des candidats');
  liensValides(page, 'Candidats');
});

await test('L’essentiel : le brief déplié, puis L’actu en détail avec ses filtres', async () => {
  const page = await P.vueEssentiel(ctx);
  egal(page.querySelector('h1').textContent, 'L’essentiel');
  const brief = page.querySelector('details.essentiel');
  vrai(brief && brief.open, 'brief déplié');
  egal(page.querySelector('#articles .bloc-titre').textContent, 'L’actu en détail');
  vrai(page.querySelectorAll('#articles .carte-article').length > 0, 'articles');
  // #/actu (ancienne adresse et lien de l'accueil) : la même page.
  const actu = await P.vuePresidentielle(ctx, 'actu');
  egal(actu.querySelector('h1').textContent, 'L’essentiel');
  liensValides(page, 'L’essentiel');
});

await test('Monde : en-tête Monde, sous-onglets Tout, continents, Positif vers #/monde…', async () => {
  const page = await G.vueGeopolitique();
  egal(page.querySelector('h1').textContent, 'Monde');
  egal([...page.querySelectorAll('.sous-onglet')].map((a) => a.getAttribute('href')),
    ['#/monde', '#/monde/europe', '#/monde/moyen-orient', '#/monde/afrique', '#/monde/ameriques', '#/monde/asie', '#/monde/monde', '#/monde/positif']);
  const europe = await G.vueGeopolitique('europe');
  egal(europe.querySelector('.sous-onglet[aria-current]').getAttribute('href'), '#/monde/europe');
  liensValides(page, 'Monde');
  liensValides(europe, 'Monde · Europe');
});

window.fetch = fetchVrai;

// ---------- Le vrai site dans un cadre : redirections, historique, libellés ----------

// Le site installe son service worker (localhost) : s'il n'y en avait pas avant ces tests, on l'enlève à la fin,
// pour que les autres pages de test ne soient pas servies par lui.
const swAvant = 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0;

function cadre(largeur, adresse) {
  const f = document.createElement('iframe');
  f.style.width = `${largeur}px`;
  f.title = `Site à ${largeur} px`;
  f.src = new URL(`../index.html?exemples${adresse}`, location.href).href;
  document.getElementById('cadres').appendChild(f);
  return new Promise((ok) => f.addEventListener('load', () => ok(f), { once: true }));
}
const onglet = (w) => w.document.querySelector('.onglet[aria-current="page"]');
const pret = (w) => w.document.querySelectorAll('#onglets .onglet').length === 5 && !w.document.getElementById('vue').hasAttribute('aria-busy')
  && !!onglet(w) && !!w.document.querySelector('#vue h1'); // page vraiment affichée, pas seulement la barre

await test('site (375 px) : ancienne adresse #/geopolitique/europe → #/monde/europe, onglet Monde allumé', async () => {
  const f = await cadre(375, '#/geopolitique/europe');
  const w = f.contentWindow;
  await jusqua(() => w.location.hash === '#/monde/europe' && pret(w), 'redirection');
  egal(onglet(w).getAttribute('href'), '#/monde');
  egal(w.document.querySelector('#vue h1').textContent, 'Monde');
  egal(w.document.querySelector('.sous-onglet[aria-current]').getAttribute('href'), '#/monde/europe');
});

await test('site (375 px) : ancienne adresse ouverte depuis une autre page (#/geopolitique, #/presidentielle)', async () => {
  const f = await cadre(375, '#/lexique');
  const w = f.contentWindow;
  await jusqua(() => pret(w) && w.location.hash === '#/lexique', 'lexique');
  // L'adresse est remplacée (location.replace, js/app.js). Le nombre d'entrées de l'historique ne se vérifie pas ici :
  // dans un cadre, Chrome change lui-même en remplacement les changements d'adresse lancés par un script.
  w.location.hash = '#/geopolitique';
  await jusqua(() => w.location.hash === '#/monde' && pret(w), 'redirection vers #/monde');
  egal([onglet(w).getAttribute('href'), w.document.querySelector('#vue h1').textContent], ['#/monde', 'Monde']);
  w.location.hash = '#/presidentielle';
  await jusqua(() => w.location.hash === '#/' && pret(w), 'redirection vers #/');
  egal([onglet(w).getAttribute('href'), w.document.querySelector('#vue h1').textContent], ['#/', 'Présidentielle']);
  egal(typeof (w.history.state && w.history.state.p), 'number', 'profondeur notée pour le bouton retour des pages');
});

await test('site : #/actu ouvre L’essentiel à la section L’actu en détail', async () => {
  const f = await cadre(375, '#/actu');
  const w = f.contentWindow;
  await jusqua(() => pret(w) && w.document.getElementById('articles'), 'page');
  egal(onglet(w).getAttribute('href'), '#/essentiel');
  await jusqua(() => w.scrollY > 0, 'défilé jusqu’à la section', 2000);
  const haut = w.document.getElementById('articles').getBoundingClientRect().top;
  // Section en haut de l'écran, ou page trop courte : défilée jusqu'en bas (données d'exemple, peu d'articles).
  const enBas = w.scrollY >= w.document.documentElement.scrollHeight - w.innerHeight - 1;
  vrai(haut >= 0 && (haut < 40 || enBas), `section visible en haut de l’écran (à ${Math.round(haut)} px, défilé de ${Math.round(w.scrollY)} px)`);
});

for (const largeur of [375, 320]) {
  await test(`site (${largeur} px) : les 5 libellés tiennent sans être coupés, pastille « Nouveau » comprise`, async () => {
    const f = await cadre(largeur, '#/candidats');
    const w = f.contentWindow;
    await jusqua(() => pret(w), 'site prêt');
    await w.document.fonts.ready;
    const d = w.document;
    d.querySelector('.onglet-nouveau').hidden = false; // la pastille, même sans vérification nouvelle
    const nav = d.getElementById('onglets').getBoundingClientRect();
    egal(nav.right <= w.innerWidth + 0.5 && nav.left >= 0, true, 'barre dans l’écran');
    for (const a of d.querySelectorAll('#onglets .onglet')) {
      const lib = a.querySelector('.onglet-libelle');
      const r = lib.getBoundingClientRect(); const ra = a.getBoundingClientRect();
      vrai(lib.scrollWidth <= lib.clientWidth + 0.5, `« ${lib.textContent} » coupé`);
      vrai(r.left >= ra.left - 0.5 && r.right <= ra.right + 0.5, `« ${lib.textContent} » déborde de son onglet (${Math.round(r.width)} px dans ${Math.round(ra.width)} px)`);
      vrai(r.height < 20, `« ${lib.textContent} » sur deux lignes`);
    }
    const pastille = d.querySelector('.onglet-nouveau').getBoundingClientRect();
    const vf = d.querySelector('.onglet-vraifaux').getBoundingClientRect();
    vrai(pastille.left >= vf.left - 0.5 && pastille.right <= vf.right + 0.5, 'pastille « Nouveau » dans l’onglet Vrai/Faux');
  });
}

if ('serviceWorker' in navigator && !swAvant) {
  for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
}

// ---------- Bilan ----------

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-nav');
bilan.textContent = ko.length ? `${ko.length} échec(s) sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-nav').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = r.ok ? `✓ ${r.nom}` : `✗ ${r.nom} — ${r.msg}`;
  return li;
}));
window.resultatsNavigation = resultats;
