// Tests des nouveautés du 18/12/2026 (contrat : agenda.json, glossaire.json, verifications.json, Suivre, Partager, Écouter).
// Sans dépendance ; les données sont servies par un faux `fetch` : rien ne part sur le réseau.
const resultats = [];
async function test(nom, f) {
  try { await f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
const espaces = (t) => String(t).replace(/[  ]/g, ' ');

// ---------- Faux dépôt ----------

const SRC = [{ nom: 'Légifrance', url: 'https://www.legifrance.gouv.fr/x', date: '2026-12-18' }];
const ED = {
  schema_version: 1, id: '2026-12-18-1155', creneau: '1155', publie_le: '2026-12-18T11:55:00+01:00', titre_edition: 'Le point de midi',
  essentiel: [
    { titre: 'Le 49.3 encore utilisé', texte: 'Le gouvernement a utilisé le 49-3 pour le budget. Les parrainages commencent.', article_id: 'p-budget' },
    { titre: 'Sans lien', texte: 'Rien à souligner ici.' },
  ],
  presidentielle: [{ id: 'p-budget', rubrique: 'campagne', importance: 1, titre: 'Budget : le 49.3', chapo: 'Le gouvernement a engagé sa responsabilité avec le 49.3.',
    resume: 'Le **49.3** permet d’adopter un texte sans vote. « Le 49.3 est un déni », a dit une députée. Puis l’article 49.3 a encore servi.',
    candidats: ['cand-a'], sources: SRC, publie_le: '2026-12-18T09:00:00+01:00' }],
  monde: [],
};
const LATEST = {
  schema_version: 1, genere_le: '2026-12-18T12:03:00+01:00',
  derniere_edition: { id: ED.id, chemin: 'editions/2026-12-18/1155.json', creneau: '1155', publie_le: ED.publie_le },
  editions_recentes: [],
};
const INDEX = { schema_version: 1, candidats: [
  { id: 'cand-a', nom: 'Alice Exemple', nom_court: 'Exemple', parti: 'Parti A', couleur: '#224488', statut: 'declare' },
  { id: 'cand-b', nom: 'Bruno Témoin', nom_court: 'Témoin', parti: 'Parti B', couleur: '#884422', statut: 'declare' },
] };
const AGENDA = {
  schema_version: 1, mis_a_jour: '2026-12-18T11:25:00+01:00',
  premier_tour: { date: '2027-04-11', statut: 'prevu', sources: SRC },
  second_tour: { date: '2027-04-25', statut: 'officiel', sources: SRC },
  evenements: [
    { id: 'meeting-a', date: '2026-12-20', heure: '15:00', precision: 'jour', titre: 'Meeting de lancement', type: 'campagne', texte: 'Grand meeting.', candidats: ['cand-a'], sources: SRC },
    { id: 'ancien', date: '2026-12-01', heure: null, precision: 'jour', titre: 'Congrès passé', type: 'parti', texte: 'Fini.', candidats: ['cand-b'], sources: SRC },
    { id: 'parrainages', date: '2027-03-01', heure: null, precision: 'mois', titre: 'Dépôt des parrainages', type: 'officiel', texte: 'Signatures.', candidats: [], sources: SRC },
    { id: 'debat', date: '2026-12-18', heure: '21:00', precision: 'a_confirmer', titre: 'Débat télévisé', type: 'debat', candidats: ['cand-a', 'cand-b'], sources: SRC },
    { id: 'sans-titre', date: '2026-12-22', type: 'debat' },
  ],
};
const GLOSSAIRE = { schema_version: 1, mis_a_jour: '2026-12-18', termes: [
  { id: '49-3', terme: '49.3', variantes: ['49-3', 'article 49.3'], definition: 'Article de la Constitution.', exemple: 'En 2023.', theme: 'institutions', sources: SRC },
  { id: 'parrainages', terme: 'parrainages', variantes: ['parrainage', '500 signatures'], definition: '500 signatures d’élus.', exemple: null, theme: 'election', sources: SRC },
  { id: 'etat', terme: 'État de droit', variantes: ['etat de droit'], definition: 'Les lois s’imposent à tous.', exemple: null, theme: 'justice', sources: SRC },
  { id: 'droit', terme: 'droit', variantes: [], definition: 'Les règles.', exemple: null, theme: 'justice', sources: SRC },
  { id: 'cens', terme: 'censure', variantes: ['motion de censure'], definition: 'Vote pour renverser le gouvernement.', exemple: null, theme: 'institutions', sources: SRC },
  { definition: 'sans id' },
] };
const VERIFS = { schema_version: 1, mis_a_jour: '2026-12-19', verifications: [
  { id: 'v-ancienne', date: '2026-12-12', candidat: 'cand-b', citation: 'Le chômage a baissé.', dite_le: '2026-12-08', contexte: 'sur une radio',
    source_citation: SRC[0], verdict: 'vrai', en_bref: 'Oui.', explication: 'Selon l’Insee.', sources: SRC },
  { id: 'v-recente', date: '2026-12-19', candidat: 'cand-a', citation: 'La dette a doublé en cinq ans, et le 49.3 n’y change rien, croyez-moi bien.', dite_le: '2026-12-15', contexte: 'sur France Inter',
    source_citation: SRC[0], verdict: 'trompeur', en_bref: 'Chiffre exact, comparaison trompeuse.', explication: 'Le **49.3** n’a rien à voir.', sources: SRC },
  { id: 'v-mauvaise', candidat: 'cand-a', citation: 'x', verdict: 'archi-faux' },
] };

let fichiers = {};
const fetchVrai = window.fetch;
window.fetch = async (url) => {
  const u = String(url);
  const cle = Object.keys(fichiers).find((k) => u.endsWith('/' + k) || u === k);
  if (!cle) return new Response('absent', { status: 404 });
  return new Response(JSON.stringify(fichiers[cle]), { status: 200, headers: { 'content-type': 'application/json' } });
};
const BASE = { 'latest.json': LATEST, 'editions/2026-12-18/1155.json': ED, 'candidats/index.json': INDEX };
const servir = (avec) => { fichiers = { ...BASE, ...(avec ? { 'agenda.json': AGENDA, 'glossaire.json': GLOSSAIRE, 'verifications.json': VERIFS } : {}) }; };

const D = await import('../js/donnees.js');
const A = await import('../js/agenda.js');
const G = await import('../js/glossaire.js');
const S = await import('../js/suivi.js');
const P = await import('../js/partager.js');
const E = await import('../js/ecouter.js');
const V = await import('../js/verifications.js');
const { vuePresidentielle } = await import('../js/presidentielle.js');
const { vueArticle, texteAEcouter } = await import('../js/article.js');

const MAINTENANT = new Date('2026-12-18T12:30:00+01:00');

// ---------- Lecture et absence des fichiers ----------

await test('lecture : agenda trié, événement sans titre ignoré, précision et type contrôlés', () => {
  const ag = D.lireAgenda(AGENDA);
  egal(ag.evenements.map((e) => e.id), ['ancien', 'debat', 'meeting-a', 'parrainages']);
  egal(ag.premierTour.statut, 'prevu');
  egal(ag.secondTour.statut, 'officiel');
  egal(D.lireAgenda({ ...AGENDA, premier_tour: null }).premierTour, null, 'premier tour null');
  egal(D.lireAgenda({ schema_version: 2 }), null, 'autre version');
  egal(D.lireAgenda(null), null);
});
await test('lecture : glossaire et vérifications (entrées invalides ignorées, plus récente d’abord)', () => {
  egal(D.lireGlossaire(GLOSSAIRE).map((t) => t.id), ['49-3', 'parrainages', 'etat', 'droit', 'cens']);
  egal(D.lireGlossaire({ schema_version: 1, termes: 'non' }), null);
  egal(D.lireVerifications(VERIFS).map((v) => v.id), ['v-recente', 'v-ancienne']);
  egal(D.lireVerifications({ schema_version: 1 }), null);
});
await test('absence des trois fichiers : accueil sans compte à rebours ni Vrai ou faux, pages « bientôt », rien de souligné', async () => {
  servir(false); D.viderMemoire();
  egal(await D.agendaLu(), null);
  egal(await D.glossaireLu(), null);
  egal(await D.verificationsLues(), null);
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'essentiel');
  egal(page.querySelector('.carte-compte'), null, 'compte à rebours caché');
  egal(page.querySelector('.carte-vraifaux'), null, 'Vrai ou faux caché');
  egal(page.querySelector('.mot-glossaire'), null, 'pas de mot souligné');
  egal(!!page.querySelector('.essentiel'), true, 'L’essentiel toujours là');
  const agenda = await A.vueAgenda();
  if (!/arrive bientôt/.test(agenda.textContent)) throw new Error('page calendrier sans message');
  const lex = await G.vueLexique();
  if (!/arrive bientôt/.test(lex.textContent)) throw new Error('lexique sans message');
  const verifs = await V.vueVerifications();
  if (!/arrive bientôt/.test(verifs.textContent)) throw new Error('vérifications sans message');
  let erreur = null;
  try { await V.vueVerification({ id: 'v-recente' }); } catch (e) { erreur = e.message; }
  egal(erreur, 'absent', 'détail introuvable');
});
await test('présence : accueil avec compte à rebours, carte Vrai ou faux (la plus récente) et mots soulignés dans L’essentiel', async () => {
  servir(true); D.viderMemoire();
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'essentiel');
  if (!page.querySelector('.carte-compte')) throw new Error('compte à rebours absent');
  egal(page.querySelector('.carte-compte').getAttribute('href'), '#/agenda');
  if (!/La dette a doublé/.test(page.querySelector('.carte-vraifaux').textContent)) throw new Error('pas la plus récente');
  const mots = [...page.querySelectorAll('.essentiel .mot-glossaire')].map((m) => m.textContent);
  egal(mots, ['49-3', 'parrainages'], 'première occurrence, pas dans les titres');
  egal(page.querySelector('.essentiel strong .mot-glossaire'), null, 'jamais dans le titre');
  egal(page.querySelector('.essentiel-titre-lien').getAttribute('href'), '#/article/p-budget', 'titre = lien');
  egal(page.querySelector('a .mot-glossaire'), null, 'jamais dans un lien');
});

// ---------- Compte à rebours et calendrier ----------

await test('compte à rebours : jours avant le premier tour (heure de Paris), puis le second, puis rien', () => {
  const ag = D.lireAgenda(AGENDA);
  egal(A.compteARebours(ag, MAINTENANT), { tour: 'premier', jours: 114, date: '2027-04-11', statut: 'prevu', sources: SRC });
  egal(A.compteARebours(ag, new Date('2027-04-10T23:30:00Z')).jours, 0, 'minuit passé à Paris : jour J');
  egal(A.libelleJours(0), 'Aujourd’hui');
  egal(A.libelleJours(114), 'J-114');
  const entre = A.compteARebours(ag, new Date('2027-04-12T10:00:00+02:00'));
  egal([entre.tour, entre.jours], ['second', 13]);
  egal(A.compteARebours(ag, new Date('2027-04-26T10:00:00+02:00')), null, 'après l’élection');
  egal(A.compteARebours(D.lireAgenda({ ...AGENDA, premier_tour: null, second_tour: null }), MAINTENANT), null, 'sans date');
});
await test('carte du compte à rebours : « date prévue » si prévu, rien si null', () => {
  const ag = D.lireAgenda(AGENDA);
  const c = A.carteCompteARebours(ag, MAINTENANT);
  egal(c.querySelector('.compte-jours').textContent, 'J-114');
  if (!/date prévue, pas encore officielle/.test(c.textContent)) throw new Error('mention « prévue » absente');
  if (!/Dimanche 11 avril 2027/.test(espaces(c.textContent))) throw new Error('date longue : ' + c.textContent);
  const officiel = A.carteCompteARebours(D.lireAgenda({ ...AGENDA, premier_tour: { date: '2027-04-11', statut: 'officiel' } }), MAINTENANT);
  egal(officiel.querySelector('.compte-prevu'), null, 'officiel : pas de mention');
  egal(A.carteCompteARebours(D.lireAgenda({ ...AGENDA, premier_tour: null, second_tour: null }), MAINTENANT), null);
});
await test('calendrier : à venir (le jour même et le mois en cours comptent), passé du plus récent au plus ancien, par mois', () => {
  const ag = D.lireAgenda(AGENDA);
  const { aVenir, passes } = A.separer(ag.evenements, MAINTENANT);
  egal(aVenir.map((e) => e.id), ['debat', 'meeting-a', 'parrainages']);
  egal(passes.map((e) => e.id), ['ancien']);
  egal(A.parMois(aVenir).map(([m, l]) => [m, l.length]), [['Décembre 2026', 2], ['Mars 2027', 1]]);
  egal(A.aVenir({ date: '2026-12-01', precision: 'mois' }, '2026-12-18'), true, 'mois en cours');
});
await test('page #/agenda : compte, « (à confirmer) », type, candidats, Passé replié', async () => {
  servir(true); D.viderMemoire();
  const p = await A.vueAgenda();
  if (!p.querySelector('.carte-tours')) throw new Error('compte absent');
  const passe = p.querySelector('details.agenda-passe');
  egal(passe.open, false, 'Passé replié');
  const debat = [...p.querySelectorAll('#a-venir .evenement')].find((e) => /Débat télévisé/.test(e.textContent));
  egal(debat.querySelector('.a-confirmer').textContent.trim(), '(à confirmer)');
  egal(debat.querySelector('.badge-type').textContent, 'Débat');
  egal(debat.querySelectorAll('.bulle').length, 2, 'les deux candidats');
  egal(espaces(debat.querySelector('.evenement-heure').textContent), '21 h');
});
const sansDechet = (p, quoi) => { const t = p.textContent; if (/\[object|\bnull\b|\bundefined\b/.test(t)) throw new Error(`${quoi} : texte parasite dans « ${t.slice(0, 120)} »`); };
await test('pages complètes : Lexique par thème, calendrier sans passé, Vrai ou faux (aucun texte parasite)', async () => {
  servir(true); D.viderMemoire();
  const lex = await G.vueLexique();
  sansDechet(lex, 'lexique');
  if (lex.querySelectorAll('section.bloc .lexique-terme').length !== D.lireGlossaire(GLOSSAIRE).length) throw new Error('un mot manque dans le lexique');
  if (!lex.querySelector('section#lexique-institutions .lexique-mot')) throw new Error('thème Institutions absent');
  const futurSeul = { ...AGENDA, evenements: AGENDA.evenements.filter((e) => e.id !== 'ancien') };
  fichiers['agenda.json'] = futurSeul; D.viderMemoire();
  const ag = await A.vueAgenda();
  sansDechet(ag, 'agenda sans passé');
  if (ag.querySelector('details.agenda-passe')) throw new Error('bloc Passé vide affiché');
  servir(true); D.viderMemoire();
  sansDechet(await V.vueVerifications(), 'vrai ou faux');
});

// ---------- Mots expliqués ----------

const gl = G.preparerGlossaire(D.lireGlossaire(GLOSSAIRE));
const mots = (t, vus, g = 0) => G.reperer(t, gl, vus, g).passages.map((p) => t.slice(p.debut, p.fin));

await test('glossaire : accents, casse et espaces insécables ignorés', () => {
  egal(mots('Le respect de l’ETAT DE DROIT.'), ['ETAT DE DROIT']);
  egal(mots('Un etat de droit solide.'), ['etat de droit']);
  egal(mots('Le 49‑3 est passé.'), ['49‑3'], 'trait d’union insécable');
});
await test('glossaire : mots entiers seulement', () => {
  egal(mots('Les droits de l’homme, adroit et 149.3 ne comptent pas.'), []);
  egal(mots('Le parrainage, puis les parrainages.'), ['parrainage'], 'une seule fois par terme');
});
await test('glossaire : la variante la plus longue d’abord, pas de chevauchement', () => {
  egal(mots('Il a déposé une motion de censure.'), ['motion de censure']);
  egal(mots('L’article 49.3 de la Constitution.'), ['article 49.3']);
  egal(mots('L’État de droit et le droit.'), ['État de droit', 'droit'], '« droit » plus loin, à part');
});
await test('glossaire : jamais entre guillemets, même coupé en plusieurs morceaux', () => {
  egal(mots('« Le 49.3 est un déni », dit-elle, puis le 49.3 revient.'), ['49.3']);
  const t = 'Il dit « le 49.3 est un déni » puis parle du 49.3.';
  const r = G.reperer(t, gl);
  egal(r.passages.length, 1);
  egal(r.passages[0].debut, t.lastIndexOf('49.3'));
  const debut = G.reperer('« Je cite le', gl);
  egal(debut.guillemets, 1, 'guillemet ouvert');
  egal(mots(' 49.3 » et le 49.3', new Set(), debut.guillemets).length, 1);
  egal(mots('Le "49.3" puis le 49.3.'), ['49.3']);
});
await test('glossaire : termes déjà vus sur la page sautés', () => {
  egal(mots('Le 49.3 et les parrainages.', new Set(['49-3'])), ['parrainages']);
});
await test('glossaire dans un article : première occurrence, pas dans le titre, la citation ni le gras de guillemets', async () => {
  servir(true); D.viderMemoire();
  const { noeud } = await vueArticle({ id: 'p-budget' });
  const soul = [...noeud.querySelectorAll('.mot-glossaire')];
  egal(soul.length, 1, 'une seule fois sur la page');
  egal(soul[0].closest('.chapo') !== null, true, 'dans le chapô (premier texte lu)');
  egal(noeud.querySelector('h1 .mot-glossaire'), null);
  egal(soul[0].getAttribute('role'), 'button');
  egal(soul[0].getAttribute('tabindex'), '0', 'accessible au clavier');
});
await test('fenêtre de définition : ouverture au toucher, fermeture au toucher ailleurs et avec Échap', async () => {
  const p = document.createElement('p');
  p.textContent = 'Le gouvernement utilise le 49.3 encore.';
  document.body.appendChild(p);
  G.souligner(p, gl);
  const m = p.querySelector('.mot-glossaire');
  m.click();
  const f = document.querySelector('.definition');
  if (!f) throw new Error('fenêtre absente');
  egal(f.querySelector('.definition-terme').textContent, '49.3');
  egal(m.getAttribute('aria-expanded'), 'true');
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  egal(document.querySelector('.definition'), null, 'fermée au toucher ailleurs');
  m.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  egal(!!document.querySelector('.definition'), true, 'ouverte au clavier');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  egal(document.querySelector('.definition'), null, 'fermée avec Échap');
  egal(document.activeElement, m, 'le focus revient au mot');
  p.remove();
});

// ---------- Suivre ses candidats ----------

const memoire = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

await test('suivi : étoile ajoutée puis retirée, gardée dans le stockage local', () => {
  const st = memoire();
  egal(S.lireSuivis(st), []);
  egal(S.basculerSuivi('cand-a', st), ['cand-a']);
  egal(S.estSuivi('cand-a', st), true);
  egal(S.basculerSuivi('cand-a', st), []);
  st.setItem('actu.suivis', '["../pirate", "cand-b"]');
  egal(S.lireSuivis(st), ['cand-b'], 'identifiant invalide ignoré');
});
const FICHE1 = { id: 'cand-a', mis_a_jour: '2026-12-17T10:00:00+01:00', controverses: [{}], programme: [{ propositions: [{}, {}] }], votes: [], positions: [{}] };
const SOND = [{ id: 's1', institut: 'Ifop', resultats: { 'cand-a': 20 } }, { id: 's2', institut: 'Elabe', resultats: { 'cand-b': 12 } }];
await test('détection du nouveau : premier passage = point de départ, puis seulement ce qui est arrivé', () => {
  const avant = S.etatCandidat('cand-a', { articles: ED.presidentielle, sondages: SOND, fiche: FICHE1, verifications: [], evenements: [] });
  egal(S.nouveautes(null, avant), null, 'premier passage');
  const vu = S.instantane(avant, null, 1);
  egal(S.nouveautes(vu, avant), [], 'rien de neuf');
  const apres = S.etatCandidat('cand-a', {
    articles: [...ED.presidentielle, { id: 'p-neuf', titre: 'Nouveau meeting', candidats: ['cand-a'], publie_le: '2026-12-19T09:00:00+01:00' }, { id: 'p-autre', titre: 'Autre', candidats: ['cand-b'] }],
    sondages: [...SOND, { id: 's3', institut: 'Ipsos', resultats: { 'cand-a': 21 }, terrain_fin: '2026-12-18' }, { id: 's4', institut: 'Odoxa', resultats: { 'cand-b': 9 } }],
    fiche: { ...FICHE1, mis_a_jour: '2026-12-19T08:00:00+01:00', controverses: [{}, {}] },
    verifications: D.lireVerifications(VERIFS), evenements: D.lireAgenda(AGENDA).evenements,
  });
  const n = S.nouveautes(vu, apres);
  egal(n.map((x) => [x.type, x.texte]), [
    ['article', 'Nouveau meeting'], ['sondage', 'Nouveau sondage Ipsos'], ['fiche', 'Sa fiche : nouvelle casserole'],
    ['verification', '« La dette a doublé en cinq ans, et le 49.3 n’y change rien, croyez-moi bien. »'],
    ['agenda', 'Débat télévisé'], ['agenda', 'Meeting de lancement']]);
  egal(n[0].lien, '#/article/p-neuf');
});
await test('détection du nouveau : fiche modifiée sans changement compté, fichier absent sans fausse alerte', () => {
  const avant = S.etatCandidat('cand-a', { fiche: FICHE1 });
  const vu = S.instantane(avant, null, 1);
  const n = S.nouveautes(vu, S.etatCandidat('cand-a', { fiche: { ...FICHE1, mis_a_jour: '2026-12-20T08:00:00+01:00' } }));
  egal(n.map((x) => x.texte), ['Sa fiche a été mise à jour']);
  // Sondages illisibles aujourd'hui : les ids vus restent ; demain, seul le vrai nouveau ressort.
  const sansSond = { ...S.etatCandidat('cand-a', { sondages: [] }), sondagesLus: false };
  const garde = S.instantane(sansSond, S.instantane(S.etatCandidat('cand-a', { sondages: SOND }), null, 1), 2);
  egal(garde.s, ['s1']);
  egal(S.nouveautes(garde, S.etatCandidat('cand-a', { sondages: SOND })).length, 0);
});

// ---------- Partager ----------

await test('liens de partage : site public, chemins du contrat, texte titre + lien + « via Isoloir »', () => {
  egal(P.lienPartage('article', 'p-budget'), 'https://thot-boomerang.github.io/actu-site/#/article/p-budget');
  egal(P.lienPartage('candidat', 'cand-a'), 'https://thot-boomerang.github.io/actu-site/#/candidat/cand-a');
  egal(P.lienPartage('dossier', 'guerre-ukraine'), 'https://thot-boomerang.github.io/actu-site/#/dossier/guerre-ukraine');
  egal(P.lienPartage('verification', 'v-recente'), 'https://thot-boomerang.github.io/actu-site/#/verification/v-recente');
  egal(P.lienPartage('article', '../x'), null, 'identifiant refusé');
  egal(P.lienPartage('inconnu', 'x'), null);
  egal(P.donneesPartage('article', 'p-budget', '  Budget :\nle 49.3 '), {
    title: 'Budget : le 49.3', text: 'Budget : le 49.3\nhttps://thot-boomerang.github.io/actu-site/#/article/p-budget\nvia Isoloir',
    url: 'https://thot-boomerang.github.io/actu-site/#/article/p-budget' });
});
await test('partager : feuille du téléphone, annulation, sinon copie du lien', async () => {
  const d = P.donneesPartage('article', 'p-budget', 'Budget');
  let recu = null;
  egal(await P.partager(d, { share: async (x) => { recu = x; } }), 'partage');
  egal(recu, { title: 'Budget', text: d.text });
  egal(await P.partager(d, { share: async () => { throw new DOMException('non', 'AbortError'); } }), 'annule');
  let copie = null;
  egal(await P.partager(d, { clipboard: { writeText: async (t) => { copie = t; } } }), 'copie');
  egal(copie, d.text);
});

// ---------- Écouter ----------

await test('écouter : texte sans Markdown ni adresses, découpé aux fins de phrase', () => {
  egal(E.texteLisible('Le **49.3** : voir [le site](https://exemple.org). Puis https://x.org fin.\n\n- un\n- deux'), 'Le 49.3 : voir le site. Puis fin. un. deux.');
  const m = E.decouper('Phrase une. Le 49.3 ne coupe pas ici. Fin !', 25);
  egal(m, ['Phrase une.', 'Le 49.3 ne coupe pas ici.', 'Fin !']);
  egal(E.decouper('a, '.repeat(200), 100).every((x) => x.length <= 100), true, 'morceaux bornés');
  egal(E.voixFrancaises([{ lang: 'en-US' }, { lang: 'fr-CA', name: 'Amélie' }, { lang: 'fr_FR', name: 'Thomas' }]).map((v) => v.name), ['Thomas', 'Amélie']);
});
await test('écouter : l’article lu = titre puis texte, sans sources', () => {
  const t = texteAEcouter(ED.presidentielle[0]);
  if (!t.startsWith('Budget : le 49.3. Le gouvernement')) throw new Error(t);
  if (/legifrance|https/.test(t)) throw new Error('source lue');
});

window.fetch = fetchVrai;

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan-nouv');
bilan.textContent = ko.length ? `${ko.length} échec(s) sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste-nouv').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = r.ok ? `✓ ${r.nom}` : `✗ ${r.nom} — ${r.msg}`;
  return li;
}));
window.resultatsNouveautes = resultats;
