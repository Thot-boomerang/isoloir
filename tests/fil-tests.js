// Tests des articles gardés (fil.json), des dates des cartes et de l'en-tête, sans dépendance.
// Les données sont servies par un faux `fetch` : rien ne part sur le réseau.
import { dateCarte, dateTampon, dateDuJour, misAJour } from '../js/outils.js';

const resultats = [];
async function test(nom, f) {
  try { await f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
const espaces = (t) => String(t).replace(/[  ]/g, ' '); // l'affichage protège les espaces (typographie française)

// ---------- Faux dépôt de données ----------

const art = (id, extra = {}) => ({
  id, rubrique: 'monde', importance: 2, titre: `Titre ${id}`, chapo: 'Chapô.', resume: 'Résumé.', sources: [{ nom: 'AFP', url: 'https://example.org', date: '2026-12-10' }],
  publie_le: '2026-12-17T10:00:00+01:00', ...extra,
});
const ED = {
  schema_version: 1, id: '2026-12-18-1155', creneau: '1155', publie_le: '2026-12-18T11:55:00+01:00', titre_edition: 'Le point de midi',
  essentiel: [],
  presidentielle: [art('p-neuf', { rubrique: 'campagne', nouveau: true, publie_le: '2026-12-18T09:00:00+01:00' })],
  monde: [art('m-europe-neuf', { region: 'Europe', nouveau: true, publie_le: '2026-12-18T08:15:00+01:00' })],
};
const LATEST = {
  schema_version: 1, genere_le: '2026-12-18T12:03:00+01:00',
  derniere_edition: { id: ED.id, chemin: 'editions/2026-12-18/1155.json', creneau: '1155', publie_le: ED.publie_le },
  editions_recentes: [{ id: ED.id, chemin: 'editions/2026-12-18/1155.json', creneau: '1155', publie_le: ED.publie_le }],
};
const ANCIEN = art('m-europe-ancien', { region: 'Europe', publie_le: '2026-12-08T19:40:00+01:00', edition_id: '2026-12-08-2000', partie: 'monde', nouveau: 1 });
const FIL = {
  schema_version: 1, genere_le: '2026-12-18T12:03:00+01:00', fenetre_jours: 30, max_par_onglet: 10,
  articles: [
    { ...ED.presidentielle[0], edition_id: ED.id, partie: 'presidentielle' },
    { ...ED.monde[0], edition_id: ED.id, partie: 'monde' },
    art('m-asie', { region: 'Asie', positif: true, publie_le: '2026-12-16T07:00:00+01:00', edition_id: '2026-12-16-1155', partie: 'monde', nouveau: false }),
    art('p-sondage', { rubrique: 'sondage', publie_le: '2026-12-12T18:00:00+01:00', edition_id: '2026-12-12-2000', partie: 'presidentielle' }),
    ANCIEN, // `nouveau: 1` (pas exactement true) : pas de « Nouveau »
    { titre: 'sans id' },
  ],
  onglets: {
    monde: ['m-europe-neuf', 'm-asie', 'm-europe-ancien'],
    'monde/Europe': ['m-europe-neuf', 'm-europe-ancien', 'inconnu'],
    'monde/Asie': ['m-asie'],
    positif: ['m-asie'],
    presidentielle: ['p-neuf', 'p-sondage'],
    'presidentielle/campagne': ['p-neuf'],
    'presidentielle/sondage': ['p-sondage'],
  },
};

let fichiers = {};
const fetchVrai = window.fetch;
window.fetch = async (url) => {
  const u = String(url);
  const cle = Object.keys(fichiers).find((k) => u.endsWith('/' + k) || u === k);
  if (!cle) return new Response('absent', { status: 404 });
  return new Response(JSON.stringify(fichiers[cle]), { status: 200, headers: { 'content-type': 'application/json' } });
};
const servir = (avecFil) => {
  fichiers = { 'latest.json': LATEST, 'editions/2026-12-18/1155.json': ED, ...(avecFil ? { 'fil.json': FIL } : {}) };
};

const D = await import('../js/donnees.js');
const { vueGeopolitique } = await import('../js/geopolitique.js');
const { vueArticle } = await import('../js/article.js');
const { vuePresidentielle } = await import('../js/presidentielle.js');
const { carteArticle, dateEdition } = await import('../js/composants.js');

const MAINTENANT = new Date('2026-12-18T12:30:00+01:00');

// ---------- Dates ----------

await test('date de carte : jour même et veille, la date avec l’heure (heure de Paris)', () => {
  egal(espaces(dateCarte('2026-12-18T19:40:00+01:00', { maintenant: MAINTENANT })), 'Vendredi 18 déc. · 19 h 40');
  egal(espaces(dateCarte('2026-12-17T08:15:00+01:00', { maintenant: MAINTENANT })), 'Jeudi 17 déc. · 8 h 15');
  egal(espaces(dateCarte('2026-12-17T07:15:00Z', { maintenant: MAINTENANT })), 'Jeudi 17 déc. · 8 h 15', 'UTC ramené à Paris');
  egal(espaces(dateCarte('2026-12-18T07:00:00+01:00', { maintenant: MAINTENANT })), 'Vendredi 18 déc. · 7 h', 'heure ronde');
});
await test('date de carte : plus ancien = jour de la semaine, sans heure', () => {
  egal(dateCarte('2026-12-15T14:23:00+01:00', { maintenant: MAINTENANT }), 'Mardi 15 déc.');
  egal(dateCarte('2026-12-01T10:00:00+01:00', { maintenant: MAINTENANT }), 'Mardi 1er déc.');
  egal(dateCarte('2025-12-15T10:00:00+01:00', { maintenant: MAINTENANT }), 'Lundi 15 déc. 2025', 'autre année');
  egal(dateCarte('2026-12-17T23:30:00Z', { maintenant: MAINTENANT }), 'Vendredi 18 déc. · 0 h 30', 'minuit passé à Paris');
});
await test('date de carte : haut d’un article (avecHeure), date seule, illisible', () => {
  egal(espaces(dateCarte('2026-12-15T14:05:00+01:00', { maintenant: MAINTENANT, avecHeure: true })), 'Mardi 15 déc. · 14 h 05');
  // Tampon de date des cartes (22/12/2026) : le jour seul.
  egal(dateTampon('2026-12-18T19:40:00+01:00', { maintenant: MAINTENANT }), 'Vendredi 18 déc.');
  egal(dateTampon('2026-12-17T08:15:00+01:00', { maintenant: MAINTENANT }), 'Jeudi 17 déc.');
  egal(dateTampon('2026-12-15T14:23:00+01:00', { maintenant: MAINTENANT }), 'Mardi 15 déc.');
  egal(dateTampon('pas une date', { maintenant: MAINTENANT }), '');
  egal(dateCarte('2026-12-17', { maintenant: MAINTENANT }), 'Jeudi 17 déc.', 'date seule');
  egal(dateCarte('2026-12-15', { maintenant: MAINTENANT, avecHeure: true }), 'Mardi 15 déc.', 'date seule, pas d’heure');
  egal(dateCarte('n’importe quoi', { maintenant: MAINTENANT }), '');
  egal(dateCarte(undefined), '');
});
await test('en-tête : date du jour et « mis à jour à »', () => {
  egal(dateDuJour(MAINTENANT), 'Vendredi 18 déc.');
  egal(dateDuJour(new Date('2026-12-17T23:30:00Z')), 'Vendredi 18 déc.', 'jour de Paris, pas UTC');
  egal(espaces(misAJour('2026-12-18T11:55:00+01:00', MAINTENANT)), 'mis à jour à 11 h 55');
  egal(espaces(misAJour('2026-12-17T19:55:00+01:00', MAINTENANT)), 'mis à jour le jeudi 17 déc. à 19 h 55');
  egal(espaces(misAJour('2026-12-15T19:55:00+01:00', MAINTENANT)), 'mis à jour le mardi 15 déc. à 19 h 55');
  egal(misAJour(null, MAINTENANT), '');
  const p = dateEdition({ publie_le: '2026-12-18T11:55:00+01:00' }, MAINTENANT);
  egal(espaces(p.querySelector('.entete-jour').textContent), 'Vendredi 18 déc.');
  egal(espaces(p.querySelector('.entete-maj').textContent), 'mis à jour à 11 h 55');
  egal(dateEdition(null, MAINTENANT).querySelector('.entete-maj'), null, 'sans édition : la date seule');
});

// ---------- Lecture du fil ----------

await test('lireFil : refuse un fichier illisible, ignore les articles sans id, nouveau strict', () => {
  egal(D.lireFil(null), null);
  egal(D.lireFil({ schema_version: 2, articles: [], onglets: {} }), null, 'autre version');
  egal(D.lireFil({ schema_version: 1, articles: {}, onglets: {} }), null, 'articles pas une liste');
  egal(D.lireFil({ schema_version: 1, articles: [], onglets: [] }), null, 'onglets pas un objet');
  const fl = D.lireFil(FIL);
  egal(fl.parId.size, 5);
  egal(fl.parId.get('m-asie').nouveau, false);
  egal(fl.parId.get('p-neuf').nouveau, true);
});
await test('articlesOnglet : ordre du fil, id inconnu ignoré, clé absente = onglet vide', () => {
  const fl = D.lireFil(FIL);
  const r = D.articlesOnglet(fl, 'monde/Europe', { repli: ED.monde });
  egal(r.depuisFil, true);
  egal(r.articles.map((a) => a.id), ['m-europe-neuf', 'm-europe-ancien']);
  egal(D.articlesOnglet(fl, 'monde/Afrique', { repli: ED.monde }).articles, [], 'clé absente');
});
await test('articlesOnglet : sans fil, les articles de la dernière édition', () => {
  const r = D.articlesOnglet(null, 'monde/Europe', { repli: ED.monde });
  egal(r.depuisFil, false);
  egal(r.articles.map((a) => a.id), ['m-europe-neuf']);
});
await test('articlesOnglet : fil plus ancien que l’édition = articles de l’édition ajoutés, 10 au plus', () => {
  const vieux = { ...FIL, genere_le: '2026-12-17T20:03:00+01:00', onglets: { 'monde/Europe': Array.from({ length: 10 }, (_, i) => `e${i}`) },
    articles: Array.from({ length: 10 }, (_, i) => art(`e${i}`, { region: 'Europe', publie_le: `2026-12-${String(16 - i).padStart(2, '0')}T10:00:00+01:00`, nouveau: true })) };
  const fl = D.lireFil(vieux);
  const r = D.articlesOnglet(fl, 'monde/Europe', { ed: ED, garde: (a) => ED.monde.includes(a) && a.region === 'Europe', genereLatest: LATEST.genere_le });
  egal(r.articles.length, 10);
  egal(r.articles[0].id, 'm-europe-neuf', 'le plus récent en tête');
  egal(r.articles[9].id, 'e8', 'le plus ancien sort');
  egal(r.articles.slice(1).some((a) => a.nouveau), false, '« Nouveau » seulement pour la dernière édition');
  // Fil à jour : rien n'est ajouté.
  const aJour = D.articlesOnglet(D.lireFil(FIL), 'monde/Asie', { ed: ED, garde: () => true, genereLatest: LATEST.genere_le });
  egal(aJour.articles.map((a) => a.id), ['m-asie']);
});

// ---------- Écrans ----------

await test('Géopolitique avec fil : compteurs des onglets, article ancien daté, pas de « Nouveau » ancien', async () => {
  servir(true); D.viderMemoire();
  const page = await vueGeopolitique('europe');
  const nb = Object.fromEntries([...page.querySelectorAll('.sous-onglet')].map((a) => [a.firstChild.textContent, a.querySelector('.sous-onglet-nb')?.textContent ?? null]));
  egal(nb, { Tout: '3', Europe: '2', 'Moyen-Orient': '0', Afrique: '0', 'Amériques': '0', Asie: '1', Monde: '0', Positif: null });
  const cartes = [...page.querySelectorAll('.carte-article')];
  egal(cartes.map((c) => c.getAttribute('href')), ['#/article/m-europe-neuf', '#/article/m-europe-ancien']);
  egal(cartes.map((c) => !!c.querySelector('.badge-nouveau')), [true, false]);
  const date = cartes[1].querySelector('.tampon-date');
  egal(date.getAttribute('datetime'), ANCIEN.publie_le);
  if (!/^(?:Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d/.test(espaces(date.textContent))) throw new Error('date de carte inattendue : ' + date.textContent);
});
await test('Géopolitique : « Tout » par défaut, Positif depuis le fil', async () => {
  servir(true); D.viderMemoire();
  const tout = await vueGeopolitique();
  egal(tout.querySelector('.sous-onglet[aria-current]').firstChild.textContent, 'Tout');
  egal(tout.querySelectorAll('#articles-monde .carte-article').length, 3);
  const pos = await vueGeopolitique('positif');
  egal([...pos.querySelectorAll('#positif .carte-article')].map((c) => c.getAttribute('href')), ['#/article/m-asie']);
});
await test('Géopolitique sans fil : repli sur la dernière édition', async () => {
  servir(false); D.viderMemoire();
  const page = await vueGeopolitique('europe');
  egal([...page.querySelectorAll('.carte-article')].map((c) => c.getAttribute('href')), ['#/article/m-europe-neuf']);
  const asie = [...page.querySelectorAll('.sous-onglet')].find((a) => a.firstChild.textContent === 'Asie');
  egal(asie.querySelector('.sous-onglet-nb').textContent, '0');
});
await test('L’actu en détail : fil et filtres de rubrique, sinon l’édition', async () => {
  servir(true); D.viderMemoire();
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'actu');
  egal([...page.querySelectorAll('#articles .carte-article')].map((c) => c.getAttribute('href')), ['#/article/p-neuf', '#/article/p-sondage']);
  egal([...page.querySelectorAll('#articles .puce.filtre')].map((b) => espaces(b.textContent)), ['Toutes2', 'Sondage1', 'Campagne1']);
  servir(false); D.viderMemoire();
  const sans = await vuePresidentielle({ visitePrecedente: 0 }, 'actu');
  egal([...sans.querySelectorAll('#articles .carte-article')].map((c) => c.getAttribute('href')), ['#/article/p-neuf']);
});
await test('Ouverture d’un article ancien (seulement dans le fil)', async () => {
  servir(true); D.viderMemoire();
  const t = await D.article('m-europe-ancien');
  egal(t.article.id, 'm-europe-ancien');
  egal(t.edition, null);
  const vue = await vueArticle({ id: 'm-europe-ancien' });
  egal(vue.onglet, 'monde', 'rangé dans Monde');
  egal(vue.noeud.querySelector('h1').textContent, 'Titre m-europe-ancien');
  const date = espaces(vue.noeud.querySelector('.entete-article .carte-date').textContent);
  if (!/^(?:Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) 8 déc\. · 19 h 40$/.test(date)) throw new Error('date en haut de l’article : ' + date);
  // L'article de la dernière édition se trouve toujours d'abord dans l'édition.
  egal((await D.article('p-neuf')).edition.id, ED.id);
  // Sans fil, un article absent des éditions récentes n'existe pas.
  servir(false); D.viderMemoire();
  egal(await D.article('m-europe-ancien'), null);
});
await test('Carte d’article : « Nouveau » seulement pour nouveau: true', () => {
  egal(!!carteArticle(art('x', { nouveau: 'oui' })).querySelector('.badge-nouveau'), false);
  egal(!!carteArticle(art('x', { nouveau: true })).querySelector('.badge-nouveau'), true);
});

window.fetch = fetchVrai;

// ---------- Bilan ----------
const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-fil');
bilan.textContent = ko.length ? `${ko.length} échec(s) sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-fil').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = r.ok ? `✓ ${r.nom}` : `✗ ${r.nom} — ${r.msg}`;
  return li;
}));
window.resultatsFil = resultats;
