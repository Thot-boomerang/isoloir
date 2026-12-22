// Tests des statistiques anonymes (docs/contrat-editions.md, « Statistiques anonymes »). Sans dépendance.
import { compteurStats, articlesDuBilan, jourParis, lundi, ecartJours, moisPrecedent, ONGLETS_STATS, noterAncienVisiteur, regleConnexions, DELAI_CONNEXION } from '../js/stats.js';
import { VERSION_SITE } from '../js/config.js';

const tests = [];
const test = (nom, f) => tests.push({ nom, f });
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
function vrai(v, quoi) { if (!v) throw new Error(quoi); }

/** Faux localStorage. */
function faux() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
/** Faux serveur : `mode` = 'ok' | 'hors-ligne' | 400 | 500. */
function serveur(mode = 'ok') {
  const s = { mode, recus: [], appels: [] };
  s.f = async (url, opts) => {
    s.appels.push({ url, opts });
    if (s.mode === 'hors-ligne') throw new TypeError('Failed to fetch');
    if (typeof s.mode === 'number') return { ok: false, status: s.mode };
    s.recus.push(JSON.parse(opts.body));
    return { ok: true, status: 204 };
  };
  return s;
}
/** Horloge réglable : `a('2026-12-18T09:00:00+01:00')`. */
function horloge(debut) {
  const h = { t: new Date(debut) };
  h.maintenant = () => h.t;
  h.a = (iso) => { h.t = new Date(iso); };
  return h;
}
const BASE = 'https://isoloir-push.exemple.workers.dev';
function nouveau({ debut = '2026-12-18T09:00:00+01:00', mode = 'ok', base = BASE, stockage = faux(), envoiPossible = true } = {}) {
  const h = horloge(debut); const s = serveur(mode);
  const c = compteurStats({ stockage, maintenant: h.maintenant, base, f: s.f, version: 'v18', envoiPossible });
  return { c, h, s, stockage };
}
const etat = (stockage) => JSON.parse(stockage.getItem('actu.stats') || 'null');

// ---------- Dates ----------

test('Jour à Paris : minuit de Paris, pas minuit UTC (hiver et été)', () => {
  egal(jourParis(new Date('2026-12-18T22:59:00Z')), '2026-12-18', 'hiver 23 h 59 à Paris :');
  egal(jourParis(new Date('2026-12-18T23:00:00Z')), '2026-12-19', 'hiver minuit à Paris :');
  egal(jourParis(new Date('2027-07-01T21:59:00Z')), '2027-07-01', 'été 23 h 59 à Paris :');
  egal(jourParis(new Date('2027-07-01T22:00:00Z')), '2027-07-02', 'été minuit à Paris :');
  egal(jourParis(new Date('2027-03-28T01:30:00Z')), '2027-03-28', 'jour du changement d’heure :');
});

test('Semaine du lundi au dimanche', () => {
  egal(lundi('2026-12-14'), '2026-12-14');
  egal(lundi('2026-12-18'), '2026-12-14');
  egal(lundi('2026-12-20'), '2026-12-14', 'dimanche :');
  egal(lundi('2026-12-21'), '2026-12-21');
  egal(lundi('2027-01-01'), '2026-12-28', 'changement d’année :');
  egal(ecartJours('2026-12-28', '2027-01-04'), 7);
});

// ---------- Comptage ----------

test('Ouvertures d’écran comptées par onglet, liste fermée, 500 au plus', () => {
  const { c, stockage } = nouveau();
  c.compter('accueil'); c.compter('accueil'); c.compter('fiche'); c.compter('installer');
  egal(c.compter('inconnu'), false, 'clé inconnue :');
  egal(c.compter('Accueil'), false, 'casse :');
  egal(etat(stockage).onglets, { accueil: 2, fiche: 1, installer: 1 });
  for (let i = 0; i < 520; i++) c.compter('monde');
  egal(etat(stockage).onglets.monde, 500, 'plafond :');
});

test('Aucun cookie : rien n’est écrit dans document.cookie', () => {
  const avant = document.cookie;
  const { c } = nouveau();
  c.compter('accueil');
  egal(document.cookie, avant);
});

test('Rien n’est envoyé le jour même : le bilan part le lendemain', async () => {
  const { c, h, s } = nouveau();
  c.compter('accueil');
  egal(await c.envoyer(), 0, 'le jour même :');
  egal(s.appels.length, 0);
  h.a('2026-12-19T08:00:00+01:00');
  c.compter('accueil');
  egal(await c.envoyer(), 1, 'le lendemain :');
  egal(s.recus.map((b) => b.jour), ['2026-12-18']);
  egal(await c.envoyer(), 0, 'pas deux fois :');
});

test('Bascule à minuit, heure de Paris (23 h 50 puis 0 h 10)', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-18T23:50:00+01:00' });
  c.compter('actu');
  h.a('2026-12-19T00:10:00+01:00'); // encore le 18 en UTC
  c.compter('accueil');
  await c.envoyer();
  egal(s.recus.length, 1);
  egal(s.recus[0].jour, '2026-12-18');
  egal(s.recus[0].onglets, { actu: 1 });
});

test('Site resté ouvert après minuit : le bilan de la veille part à l’écran suivant', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-18T22:00:00+01:00' });
  c.compter('accueil'); c.compter('article');
  h.a('2026-12-19T00:30:00+01:00');
  await c.envoyer(); // ouverture sans écran (au calme) : la veille est close quand même
  egal(s.recus.map((b) => [b.jour, b.onglets]), [['2026-12-18', { accueil: 1, article: 1 }]]);
});

test('Jour sans usage : aucun bilan', async () => {
  const { c, h, s } = nouveau();
  c.compter('accueil');
  h.a('2026-12-21T09:00:00+01:00'); // 19 et 20 sans usage
  c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => b.jour), ['2026-12-18']);
});

test('Bilan conforme : exactement les champs du contrat, sans identifiant, moins de 2 048 octets', async () => {
  const { c, h, s, stockage } = nouveau();
  for (const o of ONGLETS_STATS) for (let i = 0; i < 500; i++) c.compter(o);
  h.a('2026-12-19T07:00:00+01:00');
  c.compter('accueil');
  await c.envoyer();
  const b = s.recus[0];
  egal(Object.keys(b), ['jour', 'source', 'version', 'onglets', 'ouvertures', 'premiere_fois'], 'champs :');
  egal([b.jour, b.source, b.version, b.premiere_fois], ['2026-12-18', 'site', 'v18', true]);
  egal(Object.keys(b.onglets), ONGLETS_STATS, 'onglets :');
  vrai(Object.values(b.onglets).every((n) => n === 500), 'compteurs plafonnés à 500');
  vrai(new TextEncoder().encode(JSON.stringify(b)).length <= 2048, 'taille');
  // Rien d'identifiant dans ce qui est gardé : pas d'heure, pas de nombre au hasard, pas de navigateur.
  const garde = stockage.getItem('actu.stats');
  vrai(!/\d{10,}|T\d\d:|Mozilla|uuid|id"/i.test(garde), `état local : ${garde}`);
  const appel = s.appels[0];
  egal(appel.url, `${BASE}/stat`);
  egal([appel.opts.method, appel.opts.credentials, appel.opts.referrerPolicy, appel.opts.headers['Content-Type']],
    ['POST', 'omit', 'no-referrer', 'application/json'], 'requête :');
});

test('Articles lus : comptés par id, 10 au plus dans le bilan du lendemain', async () => {
  const { c, h, s, stockage } = nouveau();
  c.compter('article', '2026-12-21-macron-liban-noel');
  c.compter('article', '2026-12-21-macron-liban-noel');
  c.compter('article', '2026-12-20-soudan-nyala-drones');
  c.compter('fiche', '2026-12-21-x'); // pas un article : ignoré
  c.compter('article', '../secret'); // id mal formé : ignoré
  for (let i = 1; i <= 12; i++) c.compter('article', `2026-12-19-a${i}`);
  h.a('2026-12-19T08:00:00+01:00');
  c.compter('accueil');
  await c.envoyer();
  const b = s.recus[0];
  egal(Object.keys(b.articles).length, 10, 'dix au plus :');
  egal(b.articles['2026-12-21-macron-liban-noel'], 2);
  vrai(!('2026-12-21-x' in b.articles) && !('../secret' in b.articles), 'ids filtrés');
  vrai(new TextEncoder().encode(JSON.stringify(b)).length <= 2048, 'taille');
  egal(etat(stockage).articles, {}, 'jour neuf vide :');
  egal(articlesDuBilan({}), null);
});

test('premiere_fois : vrai au tout premier bilan seulement', async () => {
  const { c, h, s } = nouveau();
  for (const jour of ['18', '19', '20', '21']) {
    h.a(`2026-12-${jour}T10:00:00+01:00`);
    c.compter('accueil');
  }
  await c.envoyer();
  egal(s.recus.map((b) => b.premiere_fois), [true, false, false]);
});

test('Navigateur déjà venu avant les statistiques : premiere_fois faux', async () => {
  const stockage = faux();
  noterAncienVisiteur(Date.parse('2026-12-10'), stockage);
  const { c, h, s } = nouveau({ stockage });
  c.compter('accueil');
  h.a('2026-12-19T10:00:00+01:00');
  c.compter('accueil');
  await c.envoyer();
  egal(s.recus[0].premiere_fois, false);
  const neuf = faux();
  noterAncienVisiteur(0, neuf);
  egal(neuf.getItem('actu.stats.deja'), null, 'premier passage :');
});

// ---------- Semaines ----------

test('jours_semaine : dans le bilan du premier jour d’une nouvelle semaine, jours d’usage de la précédente', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-14T08:00:00+01:00' });
  // Lundi 14, mercredi 16 (deux fois), vendredi 18, dimanche 20 ; puis mardi 22 (lundi 21 sans usage), mercredi 23, jeudi 24.
  for (const j of ['14', '16', '16', '18', '20', '22', '23', '24']) {
    h.a(`2026-12-${j}T12:00:00+01:00`);
    c.compter('accueil');
    await c.envoyer();
  }
  egal(s.recus.map((b) => [b.jour, b.jours_semaine ?? null]), [
    ['2026-12-14', null], ['2026-12-16', null], ['2026-12-18', null], ['2026-12-20', null],
    ['2026-12-22', 4], ['2026-12-23', null],
  ]);
});

test('jours_semaine absent si la semaine précédente était vide', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-07T08:00:00+01:00' });
  c.compter('accueil');
  h.a('2026-12-22T08:00:00+01:00'); c.compter('accueil'); // semaine du 14 vide
  h.a('2026-12-23T08:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => 'jours_semaine' in b), [false]);
  egal(s.recus.map((b) => b.jour), ['2026-12-22'], 'le bilan du 7 est trop vieux (plus de 7 jours) :');
});

test('Bascule de semaine à minuit de Paris, dimanche soir → lundi', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-20T23:30:00+01:00' }); // dimanche
  c.compter('accueil');
  h.a('2026-12-21T00:15:00+01:00'); c.compter('accueil'); // lundi à Paris, encore dimanche en UTC
  h.a('2026-12-22T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, b.jours_semaine ?? null]), [['2026-12-20', null], ['2026-12-21', 1]]);
});

// ---------- Connexions (`ouvertures`, lot 47) ----------

/** Règle des 30 minutes avec une horloge en millisecondes. */
function regle() {
  const r = { t: 0, connexions: [] };
  r.regle = regleConnexions({ maintenant: () => r.t, surConnexion: (raison) => r.connexions.push(raison) });
  r.min = (n) => { r.t += n * 60000; };
  return r;
}

test('Connexion : une au chargement de la page', () => {
  const r = regle();
  r.regle.chargement();
  egal(r.connexions, ['chargement']);
  egal(DELAI_CONNEXION, 30 * 60 * 1000);
});

test('Règle des 30 minutes : retour après 29 min 59 s, rien ; après 30 min tout juste ou plus, une connexion', () => {
  const r = regle();
  r.regle.chargement();
  r.regle.cache(); r.t += 30 * 60000 - 1000; egal(r.regle.visible(), false, '29 min 59 s :');
  r.regle.cache(); r.min(30); egal(r.regle.visible(), true, '30 min :');
  r.regle.cache(); r.min(240); egal(r.regle.visible(), true, '4 h :');
  egal(r.connexions, ['chargement', 'retour', 'retour']);
});

test('Règle des 30 minutes : les absences courtes ne s’additionnent pas', () => {
  const r = regle();
  r.regle.chargement();
  for (let i = 0; i < 5; i++) { r.regle.cache(); r.min(20); r.regle.visible(); r.min(5); }
  egal(r.connexions, ['chargement'], '5 × 20 min :');
  r.regle.visible(); // déjà visible : rien
  egal(r.connexions.length, 1);
  r.regle.cache(); r.min(10); r.regle.cache(); r.min(25); // « caché » deux fois de suite : on compte depuis le premier
  egal(r.regle.visible(), true, '35 min :');
});

test('ouvertures : connexions du jour dans le bilan, 200 au plus, remises à zéro chaque jour', async () => {
  const { c, h, s } = nouveau();
  c.connexion(); c.compter('accueil');
  c.connexion(); c.connexion();
  h.a('2026-12-19T08:00:00+01:00');
  for (let i = 0; i < 250; i++) c.connexion();
  c.compter('accueil');
  h.a('2026-12-20T08:00:00+01:00');
  c.connexion(); c.compter('monde');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, b.ouvertures]), [['2026-12-18', 3], ['2026-12-19', 200]]);
});

test('ouvertures : connexion après minuit comptée pour le nouveau jour', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-18T23:20:00+01:00' });
  c.connexion(); c.compter('accueil');
  h.a('2026-12-19T00:05:00+01:00'); // retour après 45 min : nouveau jour à Paris
  c.connexion(); c.compter('accueil');
  h.a('2026-12-20T09:00:00+01:00'); c.connexion(); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, b.ouvertures]), [['2026-12-18', 1], ['2026-12-19', 1]]);
});

test('ouvertures : refus ou adresse vide, rien n’est compté', () => {
  const coupe = nouveau();
  coupe.c.regler(false);
  egal(coupe.c.connexion(), false);
  egal(coupe.stockage.getItem('actu.stats'), null);
  const vide = nouveau({ base: '' });
  egal(vide.c.connexion(), false);
});

test('ouvertures : jour commencé avant la v21 (sans compteur) : pas de champ ouvertures', async () => {
  const stockage = faux();
  stockage.setItem('actu.stats', JSON.stringify({ jour: '2026-12-18', onglets: { accueil: 2 }, semaine: '2026-12-14', jours: 1, attente: [] }));
  const { c, h, s } = nouveau({ stockage, debut: '2026-12-19T09:00:00+01:00' });
  c.connexion(); c.compter('accueil');
  h.a('2026-12-20T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, 'ouvertures' in b ? b.ouvertures : 'absent']), [['2026-12-18', 'absent'], ['2026-12-19', 1]]);
});

// ---------- Mois (`jours_mois`, lot 47) ----------

test('Mois précédent, y compris janvier → décembre', () => {
  egal(moisPrecedent('2027-01'), '2026-12');
  egal(moisPrecedent('2026-12'), '2026-11');
  egal(moisPrecedent('2027-10'), '2027-09');
});

test('jours_mois : dans le bilan du premier jour d’un nouveau mois, jours d’usage du mois précédent (décembre → janvier)', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-05T08:00:00+01:00' });
  // Décembre : 5, 18 (deux fois), 26, 31 ; janvier : 2 (le 1er sans usage), 3, 4.
  for (const d of ['2026-12-05', '2026-12-18', '2026-12-18', '2026-12-26', '2026-12-31', '2027-01-02', '2027-01-03', '2027-01-04']) {
    h.a(`${d}T12:00:00+01:00`);
    c.compter('accueil');
    await c.envoyer();
  }
  // Les bilans du 5 et du 18 sont trop vieux quand le jour suivant d'usage arrive (plus de 7 jours) : abandonnés.
  egal(s.recus.map((b) => [b.jour, b.jours_mois ?? null]), [
    ['2026-12-26', null], ['2026-12-31', null], ['2027-01-02', 4], ['2027-01-03', null],
  ]);
  egal(s.recus.map((b) => b.jours_semaine ?? null), [1, 1, null, null], 'jours_semaine, indépendant :');
});

test('jours_mois : bascule à minuit de Paris le 31 décembre, encore le 31 en UTC', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-31T23:30:00+01:00' });
  c.compter('accueil');
  h.a('2027-01-01T00:15:00+01:00'); c.compter('accueil'); // 23 h 15 UTC le 31
  h.a('2027-01-02T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, b.jours_mois ?? null]), [['2026-12-31', null], ['2027-01-01', 1]]);
});

test('jours_mois : absent si le mois précédent était vide, plafonné à 31, et pas pour un autre mois que le précédent', async () => {
  const { c, h, s } = nouveau({ debut: '2026-11-20T08:00:00+01:00' });
  c.compter('accueil'); // novembre
  h.a('2027-01-05T08:00:00+01:00'); c.compter('accueil'); // décembre vide
  h.a('2027-01-06T08:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(s.recus.map((b) => [b.jour, 'jours_mois' in b]), [['2027-01-05', false]]);
  // Mars : 31 jours d'usage, puis le 1er avril.
  const m = nouveau({ debut: '2027-03-01T08:00:00+01:00' });
  for (let d = 1; d <= 31; d++) { m.h.a(`2027-03-${String(d).padStart(2, '0')}T12:00:00+01:00`); m.c.compter('accueil'); await m.c.envoyer(); }
  m.h.a('2027-04-01T12:00:00+02:00'); m.c.compter('accueil');
  m.h.a('2027-04-02T12:00:00+02:00'); m.c.compter('accueil'); await m.c.envoyer();
  egal(m.s.recus.filter((b) => b.jours_mois).map((b) => [b.jour, b.jours_mois]), [['2027-04-01', 31]]);
});

test('Bilan complet conforme au contrat : ordre et bornes des champs', async () => {
  const { c, h, s } = nouveau({ debut: '2026-12-28T09:00:00+01:00' });
  c.connexion(); c.compter('accueil');
  h.a('2027-01-01T09:00:00+01:00'); c.connexion(); c.connexion(); c.compter('quiz');
  h.a('2027-01-04T09:00:00+01:00'); c.connexion(); c.compter('accueil');
  h.a('2027-01-05T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  const b = s.recus.find((x) => x.jour === '2027-01-04');
  egal(Object.keys(b), ['jour', 'source', 'version', 'onglets', 'ouvertures', 'jours_semaine', 'premiere_fois'], 'champs (4 janvier) :');
  egal([b.ouvertures, b.jours_semaine], [1, 2]);
  const j1 = s.recus.find((x) => x.jour === '2027-01-01');
  egal(Object.keys(j1), ['jour', 'source', 'version', 'onglets', 'ouvertures', 'jours_mois', 'premiere_fois'], 'champs (1er janvier) :');
  egal([j1.ouvertures, j1.jours_mois], [2, 1]);
});

test('Connexions branchées : le site et la page d’installation appellent suivreConnexions', async () => {
  const app = await (await fetch('../js/app.js', { cache: 'no-store' })).text();
  const inst = await (await fetch('../js/installer.js', { cache: 'no-store' })).text();
  vrai(/suivreConnexions\(\(\) => statCourante\)/.test(app), 'app.js');
  vrai(/suivreConnexions\(\(\) => 'installer'\)/.test(inst), 'installer.js');
});

// ---------- Refus ----------

test('Activé par défaut ; coupé : rien compté ni envoyé, compteurs et bilans en attente effacés', async () => {
  const { c, h, s, stockage } = nouveau({ mode: 'hors-ligne' });
  egal(c.accepte(), true, 'par défaut :');
  c.compter('accueil');
  h.a('2026-12-19T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(etat(stockage).attente.length, 1, 'en attente avant le refus :');
  c.regler(false);
  egal(c.accepte(), false);
  egal(stockage.getItem('actu.stats'), null, 'compteurs effacés :');
  egal(c.compter('accueil'), false);
  s.mode = 'ok';
  h.a('2026-12-20T09:00:00+01:00');
  egal(await c.envoyer(), 0);
  egal(stockage.getItem('actu.stats'), null, 'toujours rien :');
  egal(s.recus.length, 0);
  c.regler(true);
  egal(c.compter('accueil'), true, 'réactivé :');
});

// ---------- Hors ligne ----------

test('Hors ligne : le bilan attend, puis repart à une ouverture suivante', async () => {
  const { c, h, s, stockage } = nouveau({ mode: 'hors-ligne' });
  c.compter('accueil');
  h.a('2026-12-19T09:00:00+01:00'); c.compter('quiz');
  egal(await c.envoyer(), 0);
  egal(etat(stockage).attente.map((b) => b.jour), ['2026-12-18']);
  h.a('2026-12-21T09:00:00+01:00'); // toujours hors ligne
  egal(await c.envoyer(), 0);
  egal(etat(stockage).attente.map((b) => b.jour), ['2026-12-18', '2026-12-19']);
  s.mode = 'ok';
  egal(await c.envoyer(), 2);
  egal(s.recus.map((b) => [b.jour, b.onglets]), [['2026-12-18', { accueil: 1 }], ['2026-12-19', { quiz: 1 }]]);
  egal(etat(stockage).attente, [], 'file vide :');
});

test('Hors ligne plus de 7 jours : le bilan est abandonné', async () => {
  const { c, h, s, stockage } = nouveau({ mode: 'hors-ligne' });
  c.compter('accueil');
  h.a('2026-12-25T09:00:00+01:00'); await c.envoyer();
  egal(etat(stockage).attente.map((b) => b.jour), ['2026-12-18'], '7 jours après : gardé');
  h.a('2026-12-26T09:00:00+01:00');
  s.mode = 'ok';
  await c.envoyer();
  egal(s.recus.length, 0, '8 jours après :');
  egal(etat(stockage).attente, []);
});

test('Refus du serveur (400) : pas renvoyé ; serveur indisponible (500) : renvoyé', async () => {
  const { c, h, s, stockage } = nouveau({ mode: 400 });
  c.compter('accueil');
  h.a('2026-12-19T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(etat(stockage).attente, [], 'après 400 :');
  s.mode = 500;
  h.a('2026-12-20T09:00:00+01:00'); c.compter('accueil');
  await c.envoyer();
  egal(etat(stockage).attente.map((b) => b.jour), ['2026-12-19'], 'après 500 :');
});

test('Le compteur du jour continue pendant un envoi', async () => {
  const { c, h, s, stockage } = nouveau();
  c.compter('accueil');
  h.a('2026-12-19T09:00:00+01:00');
  const envoi = c.envoyer();
  c.compter('fiche');
  await envoi;
  egal(s.recus.length, 1);
  egal(etat(stockage).onglets, { fiche: 1 });
});

// ---------- Adresse vide, test local ----------

test('Adresse du serveur vide : rien n’est compté ni envoyé', async () => {
  const { c, h, s, stockage } = nouveau({ base: '' });
  egal(c.compter('accueil'), false);
  h.a('2026-12-19T09:00:00+01:00');
  egal(await c.envoyer(), 0);
  egal(stockage.getItem('actu.stats'), null);
  egal(s.appels.length, 0);
});

test('Site servi en local (pas https) : compté mais jamais envoyé', async () => {
  const { c, h, s } = nouveau({ envoiPossible: false });
  c.compter('accueil');
  h.a('2026-12-19T09:00:00+01:00'); c.compter('accueil');
  egal(await c.envoyer(), 0);
  egal(s.appels.length, 0);
});

// ---------- Cohérence avec le site ----------

test('VERSION_SITE (js/config.js) = VERSION de sw.js', async () => {
  const sw = await (await fetch('../sw.js', { cache: 'no-store' })).text();
  const m = /const VERSION = '([^']+)'/.exec(sw);
  vrai(m, 'VERSION introuvable dans sw.js');
  egal(m[1], VERSION_SITE);
  vrai(VERSION_SITE.length <= 12, '12 caractères au plus');
  vrai(sw.includes("'js/stats.js'"), 'js/stats.js dans la liste SITE');
  return VERSION_SITE;
});

test('Chaque écran du site est compté dans un onglet de la liste du contrat', async () => {
  // Les routes vivent dans js/navigation.js depuis le lot 44 (barre du bas à 5 onglets).
  const app = await (await fetch('../js/navigation.js', { cache: 'no-store' })).text();
  const routes = app.split('\n').filter((l) => /^\s*\{ re: /.test(l));
  vrai(routes.length >= 20, `routes lues : ${routes.length}`);
  const sans = routes.filter((l) => !/ stat: /.test(l));
  egal(sans, [], 'routes sans stat :');
  const cles = [...app.matchAll(/stat: '([a-z_]+)'/g), ...app.matchAll(/\? '([a-z_]+)' : '([a-z_]+)'/g)].flatMap((m) => m.slice(1));
  vrai(cles.includes('positif') && cles.includes('monde'), 'Monde : monde et positif');
  for (const k of cles) vrai(ONGLETS_STATS.includes(k), `onglet hors contrat : ${k}`);
  const inst = await (await fetch('../js/installer.js', { cache: 'no-store' })).text();
  vrai(inst.includes("compterEcran('installer')"), 'page d’installation comptée');
  return `${routes.length} routes`;
});

test('Mentions « Rien n’est collecté » remplacées par celle du contrat', async () => {
  const mention = 'pas de compte, pas de nom, pas de pisteur. Seulement des compteurs anonymes, que vous pouvez couper.';
  const notif = await (await fetch('../js/notifications.js', { cache: 'no-store' })).text();
  const inst = await (await fetch('../installer/index.html', { cache: 'no-store' })).text();
  for (const [nom, t] of [['notifications.js', notif], ['installer/index.html', inst]]) {
    vrai(!/Rien n’est collecté/.test(t), `${nom} dit encore « Rien n’est collecté »`);
    vrai(t.includes(mention), `${nom} : mention du contrat absente`);
  }
  vrai(/connect-src[^;]*https:\/\/\*\.workers\.dev/.test(inst), 'CSP de la page d’installation : *.workers.dev');
});

// ---------- Lancement ----------

const resultats = [];
for (const t of tests) {
  try {
    const note = await t.f();
    resultats.push({ nom: t.nom + (typeof note === 'string' ? ` (${note})` : ''), ok: true });
  } catch (e) { resultats.push({ nom: t.nom, ok: false, msg: e.message }); }
}
const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan');
bilan.textContent = ko.length ? `${ko.length} test(s) en échec sur ${resultats.length}` : `${resultats.length} tests, tous verts`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = `${r.ok ? '✓' : '✗'} ${r.nom}${r.ok ? '' : ` — ${r.msg}`}`;
  return li;
}));
window.resultatsTests = resultats;
