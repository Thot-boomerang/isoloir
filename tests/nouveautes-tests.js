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
await test('absence des trois fichiers : L’essentiel sans compte à rebours, accueil sans Debunk, pages « bientôt », rien de souligné', async () => {
  servir(false); D.viderMemoire();
  egal(await D.agendaLu(), null);
  egal(await D.glossaireLu(), null);
  egal(await D.verificationsLues(), null);
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'accueil');
  egal(page.querySelector('.debunk-accueil'), null, 'Debunk caché');
  egal(!!page.querySelector('#infos-jour .info-jour'), true, 'les infos du jour toujours là');
  const ess = await vuePresidentielle({ visitePrecedente: 0 }, 'essentiel');
  egal(ess.querySelector('.carte-compte'), null, 'compte à rebours caché');
  egal(ess.querySelector('.mot-glossaire'), null, 'pas de mot souligné');
  egal(!!ess.querySelector('.essentiel'), true, 'L’essentiel toujours là');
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
await test('présence : un Debunk (le plus récent) sur l’accueil ; compte à rebours et mots soulignés dans L’essentiel', async () => {
  servir(true); D.viderMemoire();
  const accueil = await vuePresidentielle({ visitePrecedente: 0 }, 'accueil');
  if (!/La dette a doublé/.test(accueil.querySelector('.debunk-accueil .carte-verif').textContent)) throw new Error('pas la plus récente');
  egal(accueil.querySelectorAll('.debunk-accueil .carte-verif').length, 1, 'un seul Debunk');
  egal(accueil.querySelector('.debunk-accueil a.voir-plus').getAttribute('href'), '#/verifications');
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'essentiel');
  if (!page.querySelector('.carte-compte')) throw new Error('compte à rebours absent');
  egal(page.querySelector('.carte-compte').getAttribute('href'), '#/agenda');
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
  const p = await A.vueAgenda(MAINTENANT);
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
  const ag = await A.vueAgenda(MAINTENANT);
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
  egal(P.lienPartage('article', 'p-budget'), 'https://thot-boomerang.github.io/isoloir/#/article/p-budget');
  egal(P.lienPartage('candidat', 'cand-a'), 'https://thot-boomerang.github.io/isoloir/#/candidat/cand-a');
  egal(P.lienPartage('dossier', 'guerre-ukraine'), 'https://thot-boomerang.github.io/isoloir/#/dossier/guerre-ukraine');
  egal(P.lienPartage('verification', 'v-recente'), 'https://thot-boomerang.github.io/isoloir/#/verification/v-recente');
  egal(P.lienPartage('article', '../x'), null, 'identifiant refusé');
  egal(P.lienPartage('inconnu', 'x'), null);
  egal(P.donneesPartage('article', 'p-budget', '  Budget :\nle 49.3 '), {
    title: 'Budget : le 49.3', text: 'Budget : le 49.3\nhttps://thot-boomerang.github.io/isoloir/#/article/p-budget\nvia Isoloir',
    url: 'https://thot-boomerang.github.io/isoloir/#/article/p-budget' });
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
  // La voix la plus naturelle passe devant, même canadienne ou en ligne.
  egal(E.voixFrancaises([{ lang: 'fr-FR', name: 'Thomas', localService: true }, { lang: 'fr-FR', name: 'Google français', localService: false },
    { lang: 'fr-CA', name: 'Amélie (Premium)', localService: true }, { lang: 'fr-FR', name: 'Microsoft Denise Online (Natural) - French (France)' },
    { lang: 'fr-FR', name: 'Audrey (Améliorée)', localService: true }]).map((v) => v.name),
  ['Microsoft Denise Online (Natural) - French (France)', 'Amélie (Premium)', 'Audrey (Améliorée)', 'Google français', 'Thomas']);
});
await test('écouter : l’article lu = titre puis texte, sans sources', () => {
  const t = texteAEcouter(ED.presidentielle[0]);
  if (!t.startsWith('Budget : le 49.3. Le gouvernement')) throw new Error(t);
  if (/legifrance|https/.test(t)) throw new Error('source lue');
});

// ---------- Lot 43 : onglet Vrai/Faux (rumeurs), recherche des candidats ----------

const fines = (t) => String(t).replace(/[\u00A0\u202F]/g, ' '); // espaces insécables de la typographie du site

const VERIFS2 = { schema_version: 1, mis_a_jour: '2026-12-20', verifications: [
  { id: 'd-ancienne', date: '2026-12-10', candidat: 'cand-a', rubrique: 'monde', citation: '« Le chômage a doublé. »', dite_le: '2026-12-08', contexte: 'sur une radio',
    source_citation: SRC[0], verdict: 'faux', en_bref: 'Il a baissé.', explication: 'Selon l’Insee.', sources: SRC },
  { id: 'r-monde', genre: 'rumeur', rubrique: 'monde', date: '2026-12-20', candidat: null, affirmation: 'Des publications affirment qu’un pays aurait reçu des avions (exemple).',
    circule_sur: 'sur X depuis le 12 décembre', vue_le: '2026-12-12', verdict: 'faux', en_bref: 'Les images datent de 2019.', explication: 'Selon une cellule de vérification.', sources: SRC },
  { id: 'r-cand', genre: 'rumeur', date: '2026-12-17', candidat: 'cand-b', affirmation: 'Une vidéo affirme que Bruno Témoin aurait dit X (exemple).',
    circule_sur: 'par messages WhatsApp', vue_le: '2026-12-15', verdict: 'plutot_faux', en_bref: 'La vidéo est coupée.', explication: 'Montage.', sources: SRC },
  { id: 'inconnu', genre: 'satire', date: '2026-12-21', affirmation: 'Genre inconnu', verdict: 'faux', sources: SRC },
  { id: 'r-sans-texte', genre: 'rumeur', date: '2026-12-21', citation: 'Une rumeur sans affirmation', verdict: 'faux', sources: SRC },
  { id: 'd-genre-vide', genre: ' ', date: '2026-12-01', candidat: 'cand-b', citation: 'Tout va bien.', verdict: 'vrai', sources: SRC },
] };

await test('rumeurs : lecture (genre absent = déclaration, rubrique absente = présidentielle, genre inconnu ou texte manquant ignorés)', () => {
  const l = D.lireVerifications(VERIFS2);
  egal(l.map((v) => [v.id, v.genre, v.rubrique]), [
    ['r-monde', 'rumeur', 'monde'], ['r-cand', 'rumeur', 'presidentielle'], ['d-ancienne', 'declaration', 'presidentielle'], ['d-genre-vide', 'declaration', 'presidentielle']]);
  egal([l[0].affirmation, l[0].circule_sur, l[0].vue_le, l[0].citation], ['Des publications affirment qu’un pays aurait reçu des avions (exemple).', 'sur X depuis le 12 décembre', '2026-12-12', null]);
  egal(D.texteVerifie(l[1]), 'Une vidéo affirme que Bruno Témoin aurait dit X (exemple).');
  egal(D.texteVerifie(l[2]), '« Le chômage a doublé. »');
  egal(V.texteAffiche(l[2]), '« Le chômage a doublé. »', 'guillemets jamais doublés');
  egal(['', null, undefined, 'declaration', 'rumeur', 'autre'].map(D.genreVerification), ['declaration', 'declaration', 'declaration', 'declaration', 'rumeur', null]);
});

await test('rumeurs : filtres Tout / Rumeurs / Déclarations / Présidentielle / Monde et pastille « Nouveau »', () => {
  const l = D.lireVerifications(VERIFS2);
  egal(D.FILTRES_VRAI_FAUX.map((f) => [f.libelle, l.filter(f.garde).length]), [['Tout', 4], ['Rumeurs', 2], ['Déclarations', 2], ['Présidentielle', 3], ['Monde', 1]]);
  egal(D.aDuNouveauVraiFaux(l, null), true, 'jamais vu');
  egal(D.aDuNouveauVraiFaux(l, 'r-monde'), false, 'la plus récente vue');
  egal(D.aDuNouveauVraiFaux(l, 'r-cand'), true, 'une plus récente est arrivée');
  egal(D.aDuNouveauVraiFaux([], null), false, 'liste vide');
  egal(D.aDuNouveauVraiFaux(null, null), false, 'fichier absent');
});

await test('onglet Debunk : filtres comptés, cartes (genre, tampon, affirmation ou citation, en bref), vue notée', async () => {
  fichiers = { ...BASE, 'verifications.json': VERIFS2 }; D.viderMemoire();
  localStorage.removeItem('actu.vraifaux.vu');
  const page = await V.vueVerifications();
  sansDechet(page, 'onglet Debunk');
  egal(page.querySelector('h1').textContent, 'Debunk');
  egal([...page.querySelectorAll('.filtres-verifs .puce')].map((b) => espaces(b.textContent)), ['Tout4', 'Rumeurs2', 'Déclarations2', 'Présidentielle3', 'Monde1']);
  const cartes = () => [...page.querySelectorAll('.carte-verif')];
  egal(cartes().length, 4);
  const c0 = cartes()[0];
  egal([...c0.querySelectorAll('.pastille-genre')].map((x) => x.textContent), ['Rumeur', 'Monde']);
  egal(c0.querySelector('.tampon-verdict').getAttribute('aria-label'), 'Verdict : Faux');
  egal(c0.querySelector('.carte-verif-affirmation').textContent, 'Des publications affirment qu’un pays aurait reçu des avions (exemple).');
  egal(c0.querySelector('.carte-verif-bref').textContent, 'Les images datent de 2019.');
  egal(c0.getAttribute('href'), '#/verification/r-monde');
  const decl = cartes()[2];
  egal(fines(decl.querySelector('.carte-verif-citation').textContent), '« Le chômage a doublé. »');
  if (!/Alice Exemple, le 8 déc\. 2026, sur une radio/.test(decl.querySelector('.carte-verif-qui').textContent)) throw new Error('auteur absent');
  egal(D.derniereVerificationVue(), 'r-monde', 'la plus récente est notée vue');
  page.querySelectorAll('.filtres-verifs .puce')[4].click();
  egal(cartes().map((c) => c.getAttribute('href')), ['#/verification/r-monde'], 'filtre Monde');
  page.querySelectorAll('.filtres-verifs .puce')[2].click();
  egal(cartes().length, 2, 'filtre Déclarations');
  page.querySelectorAll('.filtres-verifs .puce')[0].click();
  if (!/quel que soit le camp/.test(page.textContent) || !/aucun lien ne mène à la publication d’origine/.test(page.textContent)) throw new Error('pied absent');
  fichiers['verifications.json'] = { schema_version: 1, verifications: [] }; D.viderMemoire();
  const videP = await V.vueVerifications();
  if (!/Aucune vérification pour l’instant/.test(videP.textContent)) throw new Error('liste vide sans message');
  egal(videP.querySelector('.carte-verif'), null);
});

await test('détail d’une rumeur : ce qui circule, où, depuis quand, candidat visé, sources sans lien vers l’original', async () => {
  fichiers = { ...BASE, 'verifications.json': VERIFS2 }; D.viderMemoire();
  const p = await V.vueVerification({ id: 'r-cand' });
  sansDechet(p, 'détail rumeur');
  egal(p.querySelector('.verif-affirmation').textContent, 'Une vidéo affirme que Bruno Témoin aurait dit X (exemple).');
  const circ = espaces(p.querySelector('.verif-circule').textContent);
  if (!/Où elle circule/.test(circ) || !/Par messages WhatsApp/.test(circ) || !/Repérée pour la première fois le 15 déc\. 2026/.test(circ)) throw new Error(circ);
  if (!/^Concerne.*Bruno Témoin$/.test(p.querySelector('.verif-concerne').textContent)) throw new Error('candidat visé absent');
  egal(p.querySelector('.verif-citation'), null, 'pas de citation pour une rumeur');
  egal(p.querySelector('.tampon-verdict').getAttribute('aria-label'), 'Verdict : Plutôt faux');
  egal([...p.querySelectorAll('a.lien-ext')].map((a) => a.href), [SRC[0].url], 'seulement les sources de la vérification');
  if (!/aucun lien ne mène à la publication d’origine/.test(p.textContent)) throw new Error('règle des rumeurs absente');
  const sansCand = await V.vueVerification({ id: 'r-monde' });
  egal(sansCand.querySelector('.verif-concerne'), null, 'rumeur sans candidat');
  egal([...sansCand.querySelectorAll('.pastille-genre')].map((x) => x.textContent), ['Rumeur', 'Monde']);
  const decl = await V.vueVerification({ id: 'd-ancienne' });
  egal(fines(decl.querySelector('.verif-citation-texte').textContent), '« Le chômage a doublé. »');
  egal([...decl.querySelectorAll('.pastille-genre')].map((x) => x.textContent), ['Déclaration'], 'une déclaration est toujours présidentielle');
});

await test('rumeurs : fiche du candidat et « Mes candidats » (une rumeur à son sujet, pas une de ses déclarations)', async () => {
  fichiers = { ...BASE, 'verifications.json': VERIFS2 }; D.viderMemoire();
  const bloc = await V.blocVerificationsCandidat(INDEX.candidats[1]);
  egal(bloc.querySelector('.aide').textContent, 'Une de ses déclarations et une rumeur à son sujet, vérifiées à partir des faits.');
  const actuel = S.etatCandidat('cand-b', { verifications: D.lireVerifications(VERIFS2) });
  const n = S.nouveautes({ a: [], s: [], v: [], e: [] }, actuel);
  egal(n.map((x) => x.texte), ['Une rumeur à son sujet vérifiée : Une vidéo affirme que Bruno Témoin aurait dit X (exemple).', '« Tout va bien. »']);
});

await test('recherche des candidats : accents, majuscules, tirets ignorés ; noms d’abord, puis partis', async () => {
  const { filtrerCandidats, normaliserRecherche } = await import('../js/outils.js');
  const L = [
    { id: 'amelie', nom: 'Amélie Exemple', nom_court: 'Exemple', parti: 'Les Verts' },
    { id: 'jean-luc-melenchon', nom: 'Jean-Luc Mélenchon', nom_court: 'Mélenchon', parti: 'La France insoumise' },
    { id: 'zoe', nom: 'Zoé Test', nom_court: 'Test', parti: 'Parti des Mélèzes' },
    { id: 'marine-le-pen', nom: 'Marine Le Pen', nom_court: 'Le Pen', parti: 'Rassemblement national' },
  ];
  const ids = (q) => filtrerCandidats(L, q).map((c) => c.id);
  egal(normaliserRecherche('  Jean-Luc  MÉLENCHON ! '), 'jean luc melenchon');
  egal(ids('mel'), ['jean-luc-melenchon', 'amelie', 'zoe'], 'début de nom, puis nom qui contient, puis parti');
  egal(ids('MÉL'), ids('mel'), 'majuscules et accents');
  egal(ids('m'), ['jean-luc-melenchon', 'marine-le-pen', 'amelie', 'zoe'], 'dès la première lettre');
  egal(ids('jean luc'), ['jean-luc-melenchon'], 'tiret = espace');
  egal(ids('le pen'), ['marine-le-pen']);
  egal(ids('rassemblement'), ['marine-le-pen'], 'parti');
  egal(ids('melenchon insoumise'), ['jean-luc-melenchon'], 'mots sur le nom et le parti');
  egal(ids('   '), [], 'recherche vide');
  egal(ids('zzz'), []);
});

await test('onglet Candidats : un seul champ, tout en haut ; résultats seuls pendant la recherche ; bouton pour vider', async () => {
  fichiers = { ...BASE }; D.viderMemoire();
  const page = await vuePresidentielle({ visitePrecedente: 0 }, 'candidats');
  const champs = page.querySelectorAll('input[type="search"]');
  egal(champs.length, 1, 'un seul champ de recherche');
  const section = page.querySelector('#candidats');
  egal(section.firstElementChild.classList.contains('recherche-haut'), true, 'tout en haut');
  const champ = champs[0];
  const reste = section.querySelector('.candidats-reste');
  const res = section.querySelector('.recherche-resultats');
  egal([reste.hidden, res.hidden], [false, true], 'sans recherche');
  champ.value = 'TÉM'; champ.dispatchEvent(new Event('input'));
  egal([reste.hidden, res.hidden], [true, false], 'pendant la recherche');
  egal([...res.querySelectorAll('.ligne-cand strong')].map((x) => x.textContent), ['Bruno Témoin']);
  egal(res.querySelector('.compte').textContent, '1 candidat trouvé');
  egal(section.querySelector('.recherche-vider').hidden, false);
  champ.value = 'xyz'; champ.dispatchEvent(new Event('input'));
  if (!/Aucun candidat trouvé/.test(res.textContent)) throw new Error('aucun résultat sans message');
  res.querySelector('.recherche-effacer').click();
  egal([champ.value, reste.hidden, res.hidden, section.querySelector('.recherche-vider').hidden], ['', false, true, true], 'recherche vidée');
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
