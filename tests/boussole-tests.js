// Tests du calcul de la boussole (web/js/boussole-calcul.js), sans dépendance.
import * as B from '../js/boussole-calcul.js';
import * as P from '../js/partage-test.js';
import * as PR from '../js/profil-calcul.js';
import * as BV from '../js/boussole.js';
import { preparerGlossaire } from '../js/glossaire.js';
import * as L from '../js/liees.js';
import * as CA from '../js/candidat.js';

const resultats = [];
function test(nom, f) {
  try { f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, msg: e.message }); }
}
function egal(obtenu, attendu, quoi = '') {
  const o = JSON.stringify(obtenu); const a = JSON.stringify(attendu);
  if (o !== a) throw new Error(`${quoi} attendu ${a}, obtenu ${o}`);
}
function proche(obtenu, attendu, quoi = '') {
  if (Math.abs(obtenu - attendu) > 1e-9) throw new Error(`${quoi} attendu ${attendu}, obtenu ${obtenu}`);
}

// ---------- Fabrication de données ----------

/** Question : `pos` = { candidat: option | 'sans' | 'ambigu' }. */
function question(id, options, ordonnee, pos = {}, extra = {}) {
  return {
    id, axe: 'autres', question: `Question ${id} ?`, ordonnee,
    options: options.map((o) => ({ id: o, libelle: o })),
    reponses: Object.entries(pos).map(([candidat, o]) => (o === 'sans' ? { candidat, statut: 'sans_position' }
      : o === 'ambigu' ? { candidat, statut: 'ambigu', precision: '…', source: { date: '2026-12-01' } }
        : { candidat, statut: 'position', option: o, formulation: `${candidat} : ${o}`, source: { date: '2026-12-01' } })),
    ...extra,
  };
}
const cand = (id, statut = 'declare') => ({ id, nom: id, statut });
const ABC = ['a', 'b', 'c'];

/**
 * `nb` questions ordonnées a/b/c où « a » et « b », « b » et « c » vont dans le même sens (accord 0,5). `profils` : { candidat: fonction(i) → option | 'sans' | null }.
 */
function serie(nb, profils, opts = {}) {
  return Array.from({ length: nb }, (_, i) => {
    const pos = {};
    for (const [c, f] of Object.entries(profils)) { const o = f(i); if (o) pos[c] = o; }
    return question(`q${i}`, ABC, true, pos, { accords_partiels: [['a', 'b'], ['b', 'c']], ...opts });
  });
}
const tout = (o) => () => o;
const lecteur = (qs, f) => Object.fromEntries(qs.map((q, i) => [q.id, f(i)]).filter(([, v]) => v));

// ---------- Accord par question ----------

test('accord : même option 1, même sens (`accords_partiels`) 0,5, tout le reste 0', () => {
  const q = question('q', ['plus', 'stable', 'moins', 'moitie'], true, {}, { accords_partiels: [['moins', 'moitie']] });
  egal([B.accord(q, 'stable', 'stable'), B.accord(q, 'moins', 'moitie'), B.accord(q, 'moitie', 'moins')], [1, 0.5, 0.5]);
  egal([B.accord(q, 'stable', 'moins'), B.accord(q, 'stable', 'plus'), B.accord(q, 'plus', 'moitie')], [0, 0, 0], 'garder n’est jamais proche de réduire :');
});

test('accord : sans `accords_partiels` (ou illisible), deux réponses différentes ne sont jamais proches', () => {
  for (const extra of [{}, { accords_partiels: null }, { accords_partiels: 'a' }, { accords_partiels: [['a'], 'ab', ['a', 'b', 'c'], null] }]) {
    const q = question('q', ABC, true, {}, extra);
    egal([B.accord(q, 'a', 'b'), B.accord(q, 'b', 'b')], [0, 1], JSON.stringify(extra));
  }
  const nonOrd = question('x', ['a', 'b', 'autre'], false, {}, { accords_partiels: [['a', 'b']] });
  egal([B.accord(nonOrd, 'a', 'b'), B.accord(nonOrd, 'a', 'autre'), B.accord(nonOrd, 'autre', 'autre')], [0.5, 0, 1], 'même règle sans échelle');
});

// ---------- Réponses des candidats ----------

test('position : seulement `statut` = position avec une option connue', () => {
  const q = question('q', ABC, true, { x: 'a', y: 'sans', z: 'ambigu' });
  q.reponses.push({ candidat: 'w', statut: 'position', option: 'inconnue', source: { date: '2026-12-01' } });
  egal(B.positionDe(q, 'x'), 'a');
  egal(B.positionDe(q, 'y'), null);
  egal(B.positionDe(q, 'z'), null);
  egal(B.positionDe(q, 'w'), null);
  egal(B.positionDe(q, 'absent'), null);
});

test('plusieurs réponses du même candidat : la plus récente compte', () => {
  const q = question('q', ABC, true);
  q.reponses = [
    { candidat: 'x', statut: 'position', option: 'a', source: { date: '2026-10-01' } },
    { candidat: 'x', statut: 'position', option: 'c', source: { date: '2026-12-01' } },
    { candidat: 'x', statut: 'position', option: 'b', source: { date: '2026-11-01' } },
  ];
  egal(B.positionDe(q, 'x'), 'c');
});

test('à date égale ou sans date : la dernière du fichier compte', () => {
  const q = question('q', ABC, true);
  q.reponses = [
    { candidat: 'x', statut: 'position', option: 'a', source: { date: '2026-12-01' } },
    { candidat: 'x', statut: 'position', option: 'b', source: { date: '2026-12-01' } },
    { candidat: 'y', statut: 'position', option: 'c' },
    { candidat: 'y', statut: 'position', option: 'a' },
  ];
  egal([B.positionDe(q, 'x'), B.positionDe(q, 'y')], ['b', 'a']);
});

// ---------- Choix des questions ----------

test('questions : celles marquées `boussole: true`', () => {
  const qs = [question('q1', ABC, true, {}, { boussole: true }), question('q2', ABC, true), question('q3', ABC, false, {}, { boussole: true })];
  egal(B.questionsBoussole({ questions: qs }, []).map((q) => q.id), ['q1', 'q3']);
});

test('sans question marquée : ordonnées où ≥ 10 non retirés ont une position, à gauche, au centre et à droite', () => {
  const fam = (id, famille, statut = 'declare') => ({ id, nom: id, statut, famille });
  const cs = [
    ...['g1', 'g2', 'g3', 'g4', 'g5'].map((id) => fam(id, 'gauche_radicale')),
    ...['c1', 'c2'].map((id) => fam(id, 'centre_droit')),
    ...['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => fam(id, 'extreme_droite')),
    fam('r', 'centre', 'retire'),
  ];
  const pos = (ids) => Object.fromEntries(ids.map((id) => [id, 'a']));
  const G = ['g1', 'g2', 'g3', 'g4']; const D = ['d1', 'd2', 'd3', 'd4'];
  const qs = [
    question('dix', ABC, true, pos([...G, 'c1', 'c2', ...D])), // 4 + 2 + 4 = 10, trois bords
    question('neuf', ABC, true, pos([...G, 'c1', ...D])), // 9
    question('neuf-plus-retire', ABC, true, pos([...G, 'c1', ...D, 'r'])), // le retiré ne compte pas : 9
    question('dix-sans-centre', ABC, true, pos([...G, 'g5', ...D, 'd5'])), // 10, sans centre
    question('neuf-plus-sans-position', ABC, true, { ...pos([...G, 'c1', ...D]), d5: 'sans' }), // 9
    question('dix-non-ordonnee', ABC, false, pos([...G, 'c1', 'c2', ...D])),
  ];
  egal(B.questionsBoussole({ questions: qs }, cs).map((q) => q.id), ['dix']);
});

// ---------- Proximité, poids, seuils ----------

test('seuils du 21/12/2026 : 20 réponses, 10 questions communes (12 au test approfondi), « peu » sous 12', () => {
  egal([B.MIN_REPONSES, B.MIN_COMMUNES, B.MIN_COMMUNES_APPROFONDI, B.PEU_COMMUNES], [20, 10, 12, 12]);
});

test('« Sans avis » ne compte pas ; 20 réponses au moins pour un résultat', () => {
  const qs = serie(24, { x: tout('a'), y: tout('b'), z: tout('c'), w: tout('c') });
  const r19 = B.calculer(qs, lecteur(qs, (i) => (i < 19 ? { option: 'a' } : { option: null })), [cand('x'), cand('y'), cand('z'), cand('w')]);
  egal([r19.nbReponses, r19.pret, r19.resultats.length], [19, false, 0], '19 réponses');
  egal(r19.compares.length, 4, 'le calcul est fait, mais rien n’est montré');
  const r20 = B.calculer(qs, lecteur(qs, (i) => (i < 20 ? { option: 'a' } : null)), [cand('x'), cand('y'), cand('z'), cand('w')]);
  egal([r20.nbReponses, r20.pret, r20.resultats.length], [20, true, 4], '20 réponses');
  egal(r20.resultats.map((x) => x.candidat.id), ['x', 'y', 'w', 'z']);
  egal(r20.resultats.map((x) => x.pourcent), [100, 50, 0, 0]);
});

test('importance : « Compte peu » 0,5, « Normal » 1, « Très important » 2 ; ancien « important » = 2', () => {
  egal(B.IMPORTANCES.map((i) => [i.id, i.poids, i.libelle]), [['peu', 0.5, 'Compte peu pour moi'], ['normal', 1, 'Normal'], ['tres', 2, 'Très important']]);
  egal([B.poidsDe({ option: 'a' }), B.poidsDe({ option: 'a', importance: 'peu' }), B.poidsDe({ option: 'a', importance: 'normal' }),
    B.poidsDe({ option: 'a', importance: 'tres' }), B.poidsDe({ option: 'a', important: true }), B.poidsDe({ option: 'a', important: false }), B.poidsDe(null)],
  [1, 0.5, 1, 2, 2, 1, 1]);
  egal(B.poidsDe({ option: 'a', important: true, importance: 'peu' }), 0.5, '`importance` l’emporte sur l’ancien champ');
  egal(B.poidsDe({ option: 'a', importance: 'n’importe quoi' }), 1, 'valeur inconnue : Normal');
  egal([B.importanceDe({ important: true }), B.importanceDe({}), B.importanceDe({ importance: 'peu' })], ['tres', 'normal', 'peu']);
});

test('importance : « Compte peu pour moi » compte pour moitié', () => {
  // 15 questions, lecteur « a » partout ; x d'accord sur les 5 premières (« Normal »), opposé sur les 10 autres (« Compte peu »).
  // 5×1 / (5×1 + 10×0,5) = 0,5.
  const qs = serie(15, { x: (i) => (i < 5 ? 'a' : 'c') });
  const r = B.calculer(qs, lecteur(qs, (i) => ({ option: 'a', importance: i < 5 ? 'normal' : 'peu' })), [cand('x')]);
  proche(r.compares[0].proximite, 0.5);
  egal(r.compares[0].details.map((d) => d.poids).slice(4, 6), [1, 0.5]);
});

test('poids : « Très important » (et l’ancien « important pour moi ») compte double', () => {
  // 15 questions : le lecteur répond « a » partout et marque les 5 premières comme importantes.
  // x est d'accord sur les 5 importantes (accord 1) et opposé sur les 10 autres (accord 0) : 5×2 / (5×2 + 10) = 0,5.
  const qs = serie(15, { x: (i) => (i < 5 ? 'a' : 'c'), y: tout('a'), z: tout('c') });
  const rep = lecteur(qs, (i) => ({ option: 'a', important: i < 5 }));
  const r = B.calculer(qs, rep, [cand('x'), cand('y'), cand('z')]);
  const x = r.compares.find((c) => c.candidat.id === 'x');
  proche(x.proximite, 0.5, 'avec les poids');
  egal(x.pourcent, 50);
  const neuf = B.calculer(qs, lecteur(qs, (i) => ({ option: 'a', importance: i < 5 ? 'tres' : 'normal' })), [cand('x')]).compares[0];
  proche(neuf.proximite, 0.5, '« Très important » = ancien « important »');
  const sansPoids = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x')]).compares[0];
  proche(sansPoids.proximite, 1 / 3, 'sans les poids');
});

test('proximité arrondie à l’unité', () => {
  // 15 questions ; x : 14 accords à 1 et 1 à 0,5 → 14,5 / 15 = 96,67 % → 97 %.
  const qs = serie(15, { x: (i) => (i === 0 ? 'b' : 'a'), y: tout('b'), z: tout('c') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x'), cand('y'), cand('z')]);
  egal(r.compares[0].pourcent, 97);
});

test('comparés : au moins 10 questions communes ; 10 ou 11, « peu de questions »', () => {
  // 20 réponses : 10 communes font juste la moitié.
  const qs = serie(20, { neuf: (i) => (i < 9 ? 'a' : null), dix: (i) => (i < 10 ? 'a' : 'sans'), onze: (i) => (i < 11 ? 'a' : null),
    douze: (i) => (i < 12 ? 'a' : null), rien: () => 'sans', y: tout('b') });
  const cs = ['neuf', 'dix', 'onze', 'douze', 'rien', 'y'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.compares.map((c) => [c.candidat.id, c.communes, c.peu]).sort(),
    [['dix', 10, true], ['douze', 12, false], ['onze', 11, true], ['y', 20, false]], '`sans_position` ne compte pas');
  egal(r.exclus.map((c) => [c.candidat.id, c.communes, c.raison]), [['neuf', 9, 'peu'], ['rien', 0, 'aucune']]);
  egal(r.nbSuivis, 6, 'candidats non retirés');
  egal(B.calculer(qs, {}, [...cs, cand('parti', 'retire')]).nbSuivis, 6, 'un retiré ne compte pas');
});

test('comparés : au moins la moitié des réponses du lecteur', () => {
  // 22 réponses : 10 communes ne suffisent pas (moins de 11), 11 suffisent.
  const qs = serie(22, { dix: (i) => (i < 10 ? 'a' : null), onze: (i) => (i < 11 ? 'a' : null), y: tout('b'), z: tout('c') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('dix'), cand('onze'), cand('y'), cand('z')]);
  egal(r.compares.map((c) => c.candidat.id), ['onze', 'y', 'z']);
  egal(r.exclus.map((c) => [c.candidat.id, c.raison]), [['dix', 'moitie']]);
});

test('`ambigu` ne compte ni pour ni contre', () => {
  const qs = serie(15, { x: (i) => (i < 12 ? 'a' : 'ambigu'), y: tout('b'), z: tout('c') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x'), cand('y'), cand('z')]);
  const x = r.compares.find((c) => c.candidat.id === 'x');
  egal([x.communes, x.pourcent], [12, 100]);
});

test('seuls les candidats déclarés sont comparés : ni retirés, ni pressentis (contrat, 24/12/2026)', () => {
  const qs = serie(15, { parti: tout('a'), x: tout('a'), y: tout('b'), z: tout('c'), p: tout('a') });
  const cs = [cand('parti', 'retire'), cand('x'), cand('y'), cand('z'), cand('p', 'pressenti')];
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.compares.map((c) => c.candidat.id), ['x', 'y', 'z']);
  egal(r.exclus.length, 0);
});

// ---------- Classement ----------

test('4 résultats, du plus proche au moins proche ; le classement complet a tout le monde', () => {
  const qs = serie(20, { u: tout('c'), v: (i) => (i < 3 ? 'b' : 'c'), w: tout('a'), x: (i) => (i < 5 ? 'a' : 'b'), y: tout('b') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), ['u', 'v', 'w', 'x', 'y'].map((id) => cand(id)));
  egal(r.resultats.map((c) => c.candidat.id), ['w', 'x', 'y', 'v']);
  egal(r.compares.map((c) => c.candidat.id), ['w', 'x', 'y', 'v', 'u'], 'liste complète');
  egal(B.NB_RESULTATS, 4);
});

test('égalité au 4e rang : les 5 sont montrés', () => {
  const qs = serie(20, { a1: tout('a'), a2: (i) => (i < 10 ? 'a' : 'b'), a3: (i) => (i < 5 ? 'a' : 'b'), t1: tout('b'), t2: tout('b'), loin: tout('c') });
  const cs = ['loin', 't2', 't1', 'a3', 'a2', 'a1'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.resultats.map((c) => c.candidat.id), ['a1', 'a2', 'a3', 't1', 't2'], 'à égalité : ordre alphabétique');
});

test('égalité : d’abord le plus de questions communes, puis l’alphabet', () => {
  // m et n : 100 % ; m sur 12 questions, n sur 20 → n d'abord. b et c : 50 % sur 20 → ordre alphabétique.
  const qs = serie(20, { m: (i) => (i < 12 ? 'a' : null), n: tout('a'), c: tout('b'), b: tout('b'), d: tout('b') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('m'), cand('c'), cand('d'), cand('b'), cand('n')]);
  egal(r.compares.map((x) => x.candidat.id), ['n', 'm', 'b', 'c', 'd']);
  egal(r.resultats.map((x) => x.candidat.id), ['n', 'm', 'b', 'c', 'd'], 'd, à égalité avec le 4e, est montré aussi');
});

test('même proximité que le 4e mais moins de questions communes : pas montré', () => {
  // a, b, c, e : 100 % sur 20 questions ; d : 100 % sur 12 seulement → classé 5e, pas ex æquo.
  const qs = serie(20, { a: tout('a'), b: tout('a'), c: tout('a'), e: tout('a'), d: (i) => (i < 12 ? 'a' : null) });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('d'), cand('e'), cand('c'), cand('b'), cand('a')]);
  egal(r.compares.map((x) => x.candidat.id), ['a', 'b', 'c', 'e', 'd']);
  egal(r.resultats.map((x) => x.candidat.id), ['a', 'b', 'c', 'e'], 'd n’est pas à égalité avec e');
});

test('ordre alphabétique : nom sans accents ni majuscules', () => {
  const qs = serie(20, { x1: tout('a'), x2: tout('a'), x3: tout('a'), x4: tout('a') });
  const cs = [{ id: 'x1', nom: 'Éva Zed', statut: 'declare' }, { id: 'x2', nom: 'eric Zed', statut: 'declare' }, { id: 'x3', nom: 'Emma Zed', statut: 'declare' }, { id: 'x4', nom: 'Zoé Abel', statut: 'declare' }];
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.resultats.map((x) => x.candidat.nom), ['Emma Zed', 'eric Zed', 'Éva Zed', 'Zoé Abel']);
});

test('moins de 4 candidats comparables : aucun classement', () => {
  const qs = serie(20, { x: tout('a'), y: tout('b'), z: tout('c'), peu: (i) => (i < 3 ? 'a' : null) });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x'), cand('y'), cand('z'), cand('peu')]);
  egal([r.pret, r.compares.length, r.resultats.length], [true, 3, 0]);
});

// ---------- Test approfondi et « d'accord sur N questions » (contrat, 19/12/2026) ----------

test('approfondi : questions `boussole_approfondi` sans `boussole`, sans doublon ; aucune → liste vide', () => {
  const qs = [question('r1', ABC, true, {}, { boussole: true }), question('a1', ABC, true, {}, { boussole_approfondi: true }),
    question('deux', ABC, true, {}, { boussole: true, boussole_approfondi: true }), question('a2', ABC, false, {}, { boussole_approfondi: true }),
    question('a1', ABC, true, {}, { boussole_approfondi: true }), question('rien', ABC, true)];
  const rapides = B.questionsBoussole({ questions: qs }, []);
  egal(rapides.map((q) => q.id), ['r1', 'deux']);
  egal(B.questionsApprofondi({ questions: qs }, rapides).map((q) => q.id), ['a1', 'a2']);
  egal(B.questionsApprofondi({ questions: [question('r1', ABC, true, {}, { boussole: true })] }, []), [], 'données d’avant le lot 45');
  egal(B.questionsApprofondi(null), []);
});

test('approfondi : au moins 12 questions communes et le tiers des réponses (rapide : 10 et la moitié)', () => {
  // 36 réponses : 11 communes → pas assez ; 12 communes → comparé au test approfondi (12 × 3 = 36), pas au rapide (moitié = 18).
  const qs = serie(36, { onze: (i) => (i < 11 ? 'a' : null), douze: (i) => (i < 12 ? 'a' : null), y: tout('b'), z: tout('c'), w: tout('a') });
  const cs = ['onze', 'douze', 'y', 'z', 'w'].map((id) => cand(id));
  const rep = lecteur(qs, () => ({ option: 'a' }));
  const app = B.calculer(qs, rep, cs, { niveau: 'approfondi' });
  egal(app.niveau, 'approfondi');
  egal(app.compares.map((c) => c.candidat.id), ['w', 'douze', 'y', 'z']);
  egal(app.exclus.map((c) => [c.candidat.id, c.raison]), [['onze', 'peu']]);
  const rap = B.calculer(qs, rep, cs);
  egal(rap.exclus.map((c) => [c.candidat.id, c.raison]), [['onze', 'moitie'], ['douze', 'moitie']]);
  // 40 réponses : 13 communes, moins du tiers → raison `tiers`.
  const qs40 = serie(40, { treize: (i) => (i < 13 ? 'a' : null), y: tout('b') });
  egal(B.calculer(qs40, lecteur(qs40, () => ({ option: 'a' })), [cand('treize'), cand('y')], { niveau: 'approfondi' }).exclus.map((c) => c.raison), ['tiers']);
});

test('approfondi : le résultat porte sur les réponses des deux niveaux', () => {
  const rapides = serie(20, { x: tout('a'), y: tout('b'), z: tout('c'), w: tout('a') });
  const approf = serie(30, { x: tout('c'), y: tout('b'), z: tout('c'), w: tout('a') }).map((q) => ({ ...q, id: `p${q.id}` }));
  const rep = { ...lecteur(rapides, () => ({ option: 'a' })), ...lecteur(approf, () => ({ option: 'a' })) };
  const cs = ['x', 'y', 'z', 'w'].map((id) => cand(id));
  const r = B.calculer([...rapides, ...approf], rep, cs, { niveau: 'approfondi' });
  egal(r.nbReponses, 50);
  egal(r.compares.map((c) => [c.candidat.id, c.communes, c.pourcent]), [['w', 50, 100], ['y', 50, 50], ['x', 50, 40], ['z', 50, 0]]);
  egal(B.calculer(rapides, rep, cs).compares.map((c) => c.candidat.id), ['w', 'x', 'y', 'z'], 'le rapide ne lit que ses 20 questions');
});

test('« d’accord sur N questions » : la même réponse seulement', () => {
  // 15 questions a/b/c ; lecteur « a » ; x : 5 × a (1), 5 × b (0,5), 5 × c (0) → d'accord sur 5.
  const qs = serie(15, { x: (i) => (i < 5 ? 'a' : i < 10 ? 'b' : 'c'), y: tout('c'), z: (i) => (i < 14 ? 'b' : 'a'), w: tout('a') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), ['x', 'y', 'z', 'w'].map((id) => cand(id)));
  egal(r.compares.map((c) => [c.candidat.id, c.nbAccords]), [['w', 15], ['z', 1], ['x', 5], ['y', 0]]);
  const d = B.detail(qs, lecteur(qs, () => ({ option: 'a' })), cand('x'));
  egal([d.convergences.length, d.memeSens.length], [5, 5], 'le détail range les demi-points à part');
});

// ---------- 1 ou 2 réponses (24/12/2026) ----------

test('deux réponses du lecteur : d’accord si le candidat défend l’une des deux', () => {
  const qs = serie(15, { x: tout('b'), y: tout('c'), z: tout('a'), w: tout('b') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a', option2: 'b' })), ['x', 'y', 'z', 'w'].map((id) => cand(id)));
  egal(r.compares.map((c) => [c.candidat.id, c.pourcent, c.communes]), [['w', 100, 15], ['x', 100, 15], ['z', 100, 15], ['y', 50, 15]], 'y : « c » va dans le même sens que « b », demi-point');
});

test('deux réponses du candidat (`deuxieme`) : chacune compte, avec sa phrase et sa source', () => {
  const src = (n) => ({ nom: n, url: 'https://exemple.org/' + n, date: '2026-12-01' });
  const q = { ...question('q', ABC, false, {}), reponses: [{ candidat: 'x', statut: 'position', option: 'a', formulation: 'Un', source: src('un'), deuxieme: { option: 'c', formulation: 'Deux', source: src('deux') } }] };
  egal(B.positionsDe(q, 'x'), ['a', 'c']);
  const r = B.reponseDe(q, 'x');
  egal([B.reponsePour(r, 'a').formulation, B.reponsePour(r, 'c').formulation, B.reponsePour(r, 'c').source.nom], ['Un', 'Deux', 'deux']);
  egal(['a', 'b', 'c'].map((o) => B.accordMultiple(q, [o], B.positionsDe(q, 'x'))), [1, 0, 1]);
  egal(B.detail([q], { q: { option: 'b', option2: 'c' } }, cand('x')).convergences.map((l) => [l.optionsLecteur, l.optionsCandidat]), [[['b', 'c'], ['a', 'c']]]);
});

test('deux réponses : option inconnue ou en double ignorée, « Sans avis » = aucune', () => {
  const q = question('q', ABC, false, {});
  egal(B.optionsLecteur(q, { option: 'a', option2: 'a' }), ['a']);
  egal(B.optionsLecteur(q, { option: 'a', option2: 'zzz' }), ['a']);
  egal(B.optionsLecteur(q, { option: 'zzz', option2: 'b' }), ['b']);
  egal(B.optionsLecteur(q, { option: null }), []);
  const p = { ...q, reponses: [{ candidat: 'x', statut: 'position', option: 'a', deuxieme: { option: 'zzz' } }] };
  egal(B.positionsDe(p, 'x'), ['a']);
});

// ---------- Accords et désaccords forts ----------

test('2 accords forts et 2 désaccords forts', () => {
  const q = (id) => question(id, ['a', 'b', 'c', 'd', 'e'], true);
  const d = [
    { q: q('1'), accord: 0.75, poids: 1 }, { q: q('2'), accord: 1, poids: 1 }, { q: q('3'), accord: 1, poids: 2 },
    { q: q('4'), accord: 0.5, poids: 2 }, { q: q('5'), accord: 0.25, poids: 1 }, { q: q('6'), accord: 0, poids: 1 },
  ];
  const p = B.pointsForts(d);
  egal(p.accords.map((x) => x.q.id), ['3', '2']);
  egal(p.desaccords.map((x) => x.q.id), ['6', '5']);
  egal(B.pointsForts(d.slice(3, 4)), { accords: [], desaccords: [] }, 'accord moyen : ni l’un ni l’autre');
});

// ---------- Duel et ordre des questions ----------

test('duel : les cinq pastilles', () => {
  const q = question('q', ['a', 'b', 'c', 'autre'], true, { x: 'a', y: 'b', z: 'c', w: 'a', s: 'sans', o: 'autre', p: 'autre' }, { accords_partiels: [['b', 'a']] });
  egal(B.duel(q, 'x', 'w'), 'meme');
  egal(B.duel(q, 'x', 'y'), 'proches');
  egal(B.duel(q, 'x', 'z'), 'opposes');
  egal(B.duel(q, 'y', 'z'), 'opposes', 'voisines sur l’échelle, mais pas dans le même sens');
  egal(B.duel(q, 'x', 'o'), 'non_comparable', '`autre` face à une option de l’échelle');
  egal(B.duel(q, 'o', 'p'), 'meme', '`autre` des deux côtés');
  egal(B.duel(q, 'x', 's'), 'non_comparable');
  egal(B.duel(q, 'x', 'inconnu'), 'non_comparable');
  const nonOrd = question('n', [...ABC, 'autre'], false, { x: 'a', y: 'b', w: 'a', o: 'autre' });
  egal(B.duel(nonOrd, 'x', 'y'), 'differents', 'question sans échelle');
  egal(B.duel(nonOrd, 'x', 'o'), 'differents', 'sans échelle, `autre` est une option comme une autre');
  egal(B.duel(nonOrd, 'x', 'w'), 'meme');
});

test('ordre des questions : celui du fichier, le même pour tout le monde (contrat, 23/12/2026)', () => {
  egal(typeof B.melanger, 'undefined', 'plus aucun tirage au hasard');
  const qs = ['z', 'a', 'm'].map((id) => question(id, ABC, true, {}, { boussole: true }));
  egal(B.questionsBoussole({ questions: qs }, []).map((q) => q.id), ['z', 'a', 'm']);
});

// ---------- Détail des convergences et divergences (18/12/2026) ----------

test('étiquettes : 1 D’accord, 0,5 même direction, 0 Pas d’accord', () => {
  egal([1, 0.5, 0].map(B.etiquetteAccord), ['daccord', 'proche', 'oppose']);
  egal(['daccord', 'proche', 'oppose'].map((e) => B.LIBELLES_ACCORD[e]), ['D’accord', 'Même direction : ½ point', 'Pas d’accord']);
});

// Cas chiffré : un candidat x, 12 questions, le lecteur répond à 11 (une « Sans avis »).
function casDetail() {
  const q = (id, axe, options, ordonnee, rep) => ({ ...question(id, options, ordonnee, {}), axe, accords_partiels: ordonnee ? [['a', 'b']] : [], reponses: rep ? [{ candidat: 'x', ...rep, source: { nom: 'Source ' + id, url: 'https://exemple.org/' + id, date: '2026-12-01' } }] : [] });
  const pos = (option) => ({ statut: 'position', option, formulation: 'Formulation ' + option });
  const questions = [
    q('q1', 'ecologie', ABC, true, pos('a')), // lecteur a : accord 1
    q('q2', 'international', ABC, true, pos('b')), // lecteur a : 0,5
    q('q3', 'autres', ['a', 'b', 'c', 'd', 'e'], true, pos('d')), // lecteur a : 0
    q('q4', 'securite', ABC, true, pos('c')), // lecteur a : 0
    q('q5', 'economie_emploi', ABC, false, pos('a')), // lecteur b, important : 0
    q('q6', 'services_publics', ABC, true, { statut: 'sans_position', precision: 'Pas encore de programme' }),
    q('q7', 'autres', ABC, true, { statut: 'ambigu', precision: 'Avis partagé' }), // important
    q('q8', 'autres', ABC, true, null), // aucune réponse
    q('q9', 'ecologie', ABC, true, pos('a')), // lecteur « Sans avis » : absente du détail
    q('q10', 'autres', ABC, true, pos('zzz')), // option inconnue : pas encore vérifié
    q('q11', 'ecologie', ABC, true, pos('b')), // lecteur a, important : 0,5
    q('q12', 'international', ABC, true, pos('a')), // lecteur a, « Compte peu » : 1
  ];
  const reponses = {
    q1: { option: 'a' }, q2: { option: 'a' }, q3: { option: 'a' }, q4: { option: 'a' }, q5: { option: 'b', important: true },
    q6: { option: 'a' }, q7: { option: 'b', important: true }, q8: { option: 'c' }, q9: { option: null }, q10: { option: 'a' },
    q11: { option: 'a', importance: 'tres' }, q12: { option: 'a', importance: 'peu' },
  };
  return { questions, reponses };
}

test('détail : quatre groupes, étiquettes et accords sur un cas chiffré', () => {
  const { questions, reponses } = casDetail();
  const d = B.detail(questions, reponses, cand('x'));
  egal(d.total, 11, 'toutes les réponses sauf « Sans avis »');
  egal(d.convergences.map((l) => [l.q.id, l.etiquette]), [['q12', 'daccord'], ['q1', 'daccord']], 'd’accord : la même réponse seulement');
  egal(d.memeSens.map((l) => [l.q.id, l.etiquette]), [['q11', 'proche'], ['q2', 'proche']]);
  egal(d.divergences.map((l) => [l.q.id, l.etiquette]), [['q5', 'oppose'], ['q4', 'oppose'], ['q3', 'oppose']]);
  egal(d.sansPosition.map((l) => [l.q.id, l.etat, l.raison]), [['q7', 'ambigu', 'Avis partagé'], ['q6', 'sans_position', 'Pas encore de programme'], ['q8', 'non_verifie', null], ['q10', 'non_verifie', null]]);
  proche(d.divergences[2].accord, 0, 'q3');
  egal(d.memeSens[0].important, true, '« Très important » gardé');
  egal(d.sansPosition[0].important, true, 'ancien « important » = « Très important »');
  egal([...d.memeSens, ...d.convergences].map((l) => l.poids), [2, 1, 0.5, 1], 'poids de chaque réponse');
  egal([d.memeSens[0].optionsLecteur, d.memeSens[0].optionsCandidat], [['a'], ['b']], 'réponse du lecteur et du candidat');
  egal(d.memeSens[0].reponse.source.url, 'https://exemple.org/q11', 'source de la position');
});

test('détail : tri = « importantes », puis ordre des grands thèmes, puis ordre des questions', () => {
  const { questions, reponses } = casDetail();
  const d = B.detail(questions, reponses, cand('x'));
  // q11 (écologie, importante) passe devant q2 (international) ; q12 (international) avant q1 (écologie).
  egal(d.memeSens.map((l) => l.q.axe), ['ecologie', 'international']);
  egal(d.convergences.map((l) => l.q.axe), ['international', 'ecologie']);
  egal(B.ORDRE_THEMES, ['international', 'economie_emploi', 'services_publics', 'securite', 'ecologie', 'autres']);
  const sansAxe = { ...questions[0], id: 'qs', axe: 'inconnu' };
  const d2 = B.detail([sansAxe, questions[11]], { qs: { option: 'a' }, q12: { option: 'a' } }, cand('x'));
  egal(d2.convergences.map((l) => l.q.id), ['q12', 'qs'], 'axe inconnu = autres sujets, en dernier');
});

test('détail : même accord que la proximité (les trois groupes avec position = questions communes)', () => {
  const cas = casDetail();
  // 3 questions de plus où x est d'accord, pour atteindre 10 questions communes (12 sur 14 réponses).
  const plus = serie(3, { x: tout('a') }).map((q) => ({ ...q, id: `plus-${q.id}` }));
  const questions = [...cas.questions, ...plus];
  const reponses = { ...cas.reponses, ...lecteur(plus, () => ({ option: 'a' })) };
  const r = B.calculer(questions, reponses, [cand('x')]);
  const x = r.compares.find((c) => c.candidat.id === 'x');
  if (!x) throw new Error('x devrait être comparé (12 questions communes sur 14)');
  const d = B.detail(questions, reponses, cand('x'));
  egal(d.convergences.length + d.memeSens.length + d.divergences.length, x.communes);
  // (1 + 0,5 + 0 + 0 + 0×2 + 0,5×2 + 1×0,5 + 3) / (1 + 1 + 1 + 1 + 2 + 2 + 0,5 + 3) = 6 / 11,5
  proche(x.proximite, 6 / 11.5);
  egal(x.pourcent, 52);
  const parQ = new Map([...d.convergences, ...d.memeSens, ...d.divergences].map((l) => [l.q.id, l.accord]));
  for (const dd of x.details) proche(parQ.get(dd.q.id), dd.accord, dd.q.id);
});

test('autre candidat : les comparés par ordre alphabétique (accents et majuscules ignorés)', () => {
  const c = (id, nom) => ({ candidat: { id, nom }, pourcent: 50 });
  egal(B.choixAutreCandidat([c('z', 'Zoé Z'), c('e', 'Émile E'), c('b', 'bob B'), c('a', 'Ada A')]).map((x) => x.candidat.id), ['a', 'b', 'e', 'z']);
  egal(B.choixAutreCandidat([]), []);
});

// ---------- Petit texte sous le pourcentage ----------
test('petit texte en 3 parties : thèmes qui rapprochent, qui éloignent, score face à la moyenne (contrat, 24/12/2026)', () => {
  const d = (axe, oui, non, demi = 0) => [...Array(oui).fill(1), ...Array(non).fill(0), ...Array(demi).fill(0.5)].map((accord) => ({ q: { axe }, accord }));
  const x = { pourcent: 41, details: [...d('economie_emploi', 4, 2), ...d('services_publics', 3, 1, 1), ...d('ecologie', 0, 5), ...d('securite', 1, 2), ...d('inconnu', 1, 1), ...d('international', 1, 0)] };
  const t = B.texteProximite(x, [x, { pourcent: 25 }, { pourcent: 18 }]);
  egal(t.map((p) => p.titre), ['Ce qui vous rapproche', 'Ce qui vous éloigne', 'Que veut dire 41\u00a0% ?']);
  egal(t[0].texte, 'Vos idées se rejoignent surtout sur l’économie et l’emploi (4 accords sur 6 questions) et sur les services publics (3 sur 5).');
  egal(t[1].texte, 'Vos idées s’éloignent surtout sur l’écologie et l’énergie (5 désaccords sur 5 questions) et sur la sécurité et la justice (2 sur 3).');
  egal(t[2].texte.startsWith('En moyenne, les candidats sont à 28\u00a0% avec vous. Ce score est 13 points au-dessus. 100\u00a0% n’existe presque jamais'), true);
  const y = { pourcent: 20, details: [...d('autres', 1, 1), ...d('ecologie', 1, 1)] };
  const u = B.texteProximite(y, [x, y]);
  egal([u[0].texte, u[1].texte], ['Aucun grand sujet ne vous rapproche vraiment : vos accords sont dispersés.', 'Aucun grand sujet ne vous sépare vraiment : vos désaccords sont dispersés.']);
  egal(/11 points en dessous/.test(u[2].texte), true);
  egal(/Ce score est dans la moyenne/.test(B.texteProximite(y, [y])[2].texte), true);
});

// ---------- Profil politique du lecteur (contrat, 19/12/2026) ----------

/** Question notée : `notes` = { option: { axe: note } }. */
const qAxes = (id, notes) => ({ id, question: `${id} ?`, options: Object.entries(notes).map(([o, axes]) => ({ id: o, libelle: o, axes })) });
const PROFILS = { profils: [
  { id: 'gauche-eco', nom: 'A', prototype: { economie: -0.6, societe: -0.6, europe: -0.6, ecologie: -0.6 }, familles_proches: ['gauche'] },
  { id: 'droite-eco', nom: 'B', prototype: { economie: 0.6, societe: 0.6, europe: 0.6, ecologie: 0.6 }, familles_proches: ['droite'] },
  { id: 'milieu', nom: 'C', prototype: { economie: 0, societe: 0, europe: 0, ecologie: 0 }, familles_proches: ['centre'] },
] };
const qsEco = [1, 2, 3, 4, 5].map((i) => qAxes(`e${i}`, { g: { economie: -2 }, m: { economie: -1 }, d: { economie: 2 }, rien: {} }));

test('profil : moyenne des notes choisies divisée par 2, « important » compte double', () => {
  const rep = { e1: { option: 'g' }, e2: { option: 'g' }, e3: { option: 'm' }, e4: { option: 'd', important: true } };
  const r = PR.calculerProfil(qsEco, rep, PROFILS);
  // (−2 −2 −1 + 2×2) / (1+1+1+2) / 2 = −1 / 5 / 2 = −0,1
  proche(r.axes.economie.valeur, -0.1);
  egal([r.axes.economie.n, r.axes.economie.assez, r.axes.economie.intensite, r.axes.economie.cote], [4, true, 'au milieu', null]);
});

test('profil : il faut au moins 3 réponses sur un axe ; « Sans avis » et options sans note ne comptent pas', () => {
  const rep = { e1: { option: 'g' }, e2: { option: 'g' }, e3: { option: null }, e5: { option: 'rien' } };
  const r0 = PR.calculerProfil(qsEco, rep, PROFILS);
  egal([PR.AXES.every((x) => !r0.axes[x].assez), r0.complet, r0.nom], [true, false, null], 'aucun axe noté : profil incomplet :');
  const qs = [...qsEco, ...[1, 2, 3, 4].map((i) => qAxes(`s${i}`, { o: { societe: 2 }, l: { societe: -2 } }))];
  const r = PR.calculerProfil(qs, { ...rep, s1: { option: 'o' }, s2: { option: 'o' }, s3: { option: 'o' }, s4: { option: 'o' } }, PROFILS);
  egal([r.axes.economie.n, r.axes.economie.assez, r.axes.economie.valeur], [2, false, 0], 'économie : 2 réponses');
  egal(PR.texteJauge('economie', r.axes.economie), 'Pas assez de réponses sur ce sujet');
  egal([r.axes.societe.valeur, r.axes.societe.intensite, PR.texteJauge('societe', r.axes.societe)], [1, 'nettement', 'Nettement : ordre, autorité']);
  egal([r.complet, r.nom], [false, null], 'un axe noté sur 4 : profil incomplet, pas de nom :');
});

test('profil : mots d’intensité (nettement > 0,6, plutôt de 0,2 à 0,6, au milieu < 0,2)', () => {
  egal([0.61, 0.6, 0.6 + 1e-12, 0.2, 0.2 - 1e-12, 0.19, -0.19, -0.2, -0.6, -0.61, 0].map(PR.intensite),
    ['nettement', 'plutôt', 'plutôt', 'plutôt', 'plutôt', 'au milieu', 'au milieu', 'plutôt', 'plutôt', 'nettement', 'au milieu']);
  egal(PR.texteJauge('europe', { assez: true, valeur: -0.3, intensite: 'plutôt', cote: 'moins' }), 'Plutôt : plus d’Europe');
  egal(PR.texteJauge('ecologie', { assez: true, valeur: 0.1, intensite: 'au milieu', cote: null }), 'Au milieu');
});

test('profil : prototype le plus proche (distance euclidienne), égalité au premier du fichier', () => {
  const ps = PR.profilsValides(PROFILS);
  egal(PR.profilLePlusProche({ economie: -0.5, societe: -0.2, europe: -0.4, ecologie: -0.7 }, ps).id, 'gauche-eco');
  egal(PR.profilLePlusProche({ economie: 0.1, societe: 0, europe: -0.1, ecologie: 0 }, ps).id, 'milieu');
  // À égale distance de A et de B : A, le premier.
  const egaux = { profils: [PROFILS.profils[1], PROFILS.profils[0]] };
  egal(PR.profilLePlusProche({ economie: 0, societe: 0, europe: 0, ecologie: 0 }, PR.profilsValides(egaux)).id, 'droite-eco');
  egal(PR.profilLePlusProche({ economie: 0.6, societe: -0.6, europe: 0, ecologie: 0 }, ps).id, 'milieu');
});

test('profil : absent sans profils, sans notes d’axes (données actuelles) ou avec des profils mal formés', () => {
  const rep = Object.fromEntries(qsEco.map((q) => [q.id, { option: 'd' }]));
  egal(PR.calculerProfil(qsEco, rep, null), null, 'pas de fichier');
  egal(PR.calculerProfil(qsEco, rep, { profils: [{ id: 'x', nom: 'X' }] }), null, 'sans prototype');
  egal(PR.profilsValides({ profils: [{ id: 'x', nom: 'X', prototype: { economie: 2, europe: 'a' } }] })[0].prototype,
    { economie: 1, societe: 0, europe: 0, ecologie: 0 }, 'prototype borné, clé absente ou illisible à 0 :');
  const sansAxes = qsEco.map((q) => ({ ...q, options: q.options.map(({ id, libelle }) => ({ id, libelle })) }));
  egal(PR.calculerProfil(sansAxes, rep, PROFILS), null, 'pas de notes');
  egal(PR.calculerProfil(qsEco, rep, PROFILS).nom, null, 'économie seule notée : incomplet :');
});

test('profil : nom composé à partir des sujets qui penchent, du plus fort au moins fort (contrat, 24/12/2026)', () => {
  for (const [v, nom] of [
    [{ economie: -0.5, societe: 0.3, europe: 0.3, ecologie: -0.7 }, 'Écologiste à tendance sociale, conservatrice et souverainiste'],
    [{ economie: 0, societe: 0.45, europe: 0.4, ecologie: -0.5 }, 'Écologiste à tendance conservatrice et souverainiste'],
    [{ economie: -0.8, societe: -0.3, europe: -0.25, ecologie: -0.7 }, 'Social et écologiste à tendance progressiste et pro-européenne'],
    [{ economie: 0.1, societe: 0.1, europe: 0, ecologie: -0.5 }, 'Écologiste avant tout, modéré sur le reste'],
    [{ economie: 0.4, societe: 0, europe: 0, ecologie: 0.3 }, 'Libéral avant tout, l’écologie au second plan'],
    [{ economie: -0.7, societe: 0, europe: 0, ecologie: -0.7 }, 'Social et écologiste, modéré sur le reste'],
    [{ economie: 0.1, societe: 0.05, europe: -0.15, ecologie: 0 }, 'Modéré à légère tendance pro-européenne'],
    [{ economie: 0, societe: 0.05, europe: 0, ecologie: 0.15 }, 'Modéré, au cas par cas'],
    [{ economie: 0, societe: 0, europe: 0.1, ecologie: 0.3 }, 'Modéré, l’écologie au second plan'],
    [{ economie: 0.3, societe: 0.3 }, 'Libéral à tendance conservatrice'],
    [{ economie: 0.9 }, 'Libéral avant tout'],
    [{ economie: 0.7, societe: 0.8, europe: 0.9, ecologie: -0.7 }, 'Souverainiste et conservateur à tendance libérale et écologiste'],
    [{ economie: -0.2, societe: 0.19, europe: 0, ecologie: 0 }, 'Social avant tout, modéré sur le reste'],
    [{ economie: 0.4, societe: -0.3, europe: -0.5, ecologie: 0.4 }, 'Pro-européen à tendance libérale et progressiste'],
    [{ economie: 0.7, societe: 0.65, europe: 0.5, ecologie: 0.5 }, 'Libéral et conservateur à tendance souverainiste'],
  ]) egal(PR.nomProfil(v), nom);
});

test('profil : nom dès 3 axes notés, sur ces seuls axes ; familles proches si 3 sujets penchent', () => {
  const q4 = (axe, sens) => [1, 2, 3, 4].map((i) => qAxes(`${axe}${i}`, { a: { [axe]: 2 * sens }, b: { [axe]: -2 * sens } }));
  const qs = [...q4('economie', -1), ...q4('societe', -1), ...q4('europe', -1), ...q4('ecologie', -1)];
  const tout = Object.fromEntries(qs.map((q) => [q.id, { option: 'a' }]));
  const r = PR.calculerProfil(qs, tout, PROFILS);
  egal([r.complet, r.nom, r.profil.id, r.point], [true, 'Social et progressiste à tendance pro-européenne et écologiste', 'gauche-eco', { economie: -1, societe: -1, europe: -1, ecologie: -1 }]);
  // L'écologie avec 2 réponses : ni dans le nom, ni comptée comme « au milieu ».
  const sansUne = { ...tout };
  delete sansUne.ecologie4; delete sansUne.ecologie3;
  const r2 = PR.calculerProfil(qs, sansUne, PROFILS);
  egal([r2.complet, r2.nom, r2.axes.ecologie.assez], [false, 'Social et progressiste à tendance pro-européenne', false]);
  // Deux axes sans assez de réponses, moins de 25 réponses : pas de nom.
  delete sansUne.europe4; delete sansUne.europe3;
  egal(PR.calculerProfil(qs, sansUne, PROFILS).nom, null);
  egal([PR.texteIncomplet(20), PR.texteIncomplet(24)], ['Encore 5 réponses pour découvrir ton profil', 'Encore 1 réponse pour découvrir ton profil']);
  // Moins de 3 sujets qui penchent : pas de familles ; un prototype du mauvais côté n'est jamais pris.
  const ps = PR.profilsValides(PROFILS);
  egal(PR.prototypeProche({ economie: 0.5, societe: 0.5, europe: 0, ecologie: 0 }, ps), null);
  egal(PR.prototypeProche({ economie: 0.5, societe: 0.5, europe: 0.5, ecologie: 0 }, ps).id, 'droite-eco');
  egal(PR.prototypeProche({ economie: 0.5, societe: 0.5, europe: -0.5, ecologie: 0 }, ps), null);
});

test('profil : toujours un nom dès 25 réponses, même sur un seul axe (contrat, 24/12/2026)', () => {
  const qs = Array.from({ length: 27 }, (_, i) => qAxes(`e${i}`, { g: { economie: -2 }, d: { economie: 2 } }));
  const rep = (n) => Object.fromEntries(qs.map((q, i) => [q.id, { option: i < n ? 'g' : null }]));
  egal(PR.calculerProfil(qs, rep(24), PROFILS).nom, null, '24 réponses et 2 « Sans avis »');
  const r = PR.calculerProfil(qs, rep(25), PROFILS);
  egal([r.nb, r.nom, r.complet], [25, 'Social avant tout', false]);
});

test('profil : notes hors de −2…2 ou non entières ignorées ; profil calculé sans les candidats', () => {
  const qs = [1, 2, 3, 4].map((i) => qAxes(`x${i}`, { a: { europe: 3, ecologie: 1.5, economie: -2 } }));
  const r = PR.calculerProfil(qs, Object.fromEntries(qs.map((q) => [q.id, { option: 'a' }])), PROFILS);
  egal([r.axes.europe.n, r.axes.ecologie.n, r.axes.economie.valeur], [0, 0, -1]);
});

test('profil : partage « Mon profil : … Mon top 4 : … » (comme l’app 1.15)', () => {
  egal(P.texteTop(['Ada Un', 'Bob Deux', 'Cléo Trois', 'Dan Quatre'], 'https://x.test/i', 'Modéré, à la carte'),
    'Mon profil : Modéré, à la carte. Mon top 4 : Ada Un, Bob Deux, Cléo Trois, Dan Quatre. Et toi, c’est qui ton top 4 ? Fais le test : https://x.test/i');
});

test('profil : textes du contrat (« Tes réponses dessinent un profil », jamais « Tu es », 4 phrases pour le calcul)', () => {
  egal(PR.COMMENT_CALCULE.length, 4);
  egal(PR.COMMENT_CALCULE.some((t) => /choix de la rédaction/.test(t) && /même pour tout le monde/.test(t)), true);
  egal(PR.COMMENT_CALCULE.some((t) => /\bTu es\b/i.test(t)), false);
});

// ---------- Partager mes résultats (contrat, 19/12/2026) ----------

test('partage : texte mot pour mot du contrat, avec le lien de la page d’installation', () => {
  egal(P.texteTop(['Ada Un', 'Bob Deux', 'Cléo Trois', 'Dan Quatre']),
    'Mon top 4 sur Isoloir : Ada Un, Bob Deux, Cléo Trois, Dan Quatre. Et toi, c’est qui ton top 4 ? Fais le test : https://thot-boomerang.github.io/isoloir/installer');
});

test('partage : une ligne d’image n’a que nom, proximité, couleur et photo sûre (ni réponse ni question)', () => {
  const l = P.ligneImage({ candidat: { id: 'a', nom: 'Ada Un', couleur: '#123456', photo_url: 'https://exemple.org/x.jpg' }, pourcent: 72, details: [{ q: { question: 'Q ?' } }] });
  egal(Object.keys(l).sort(), ['couleur', 'initiales', 'nom', 'photo', 'pourcent']);
  egal([l.nom, l.pourcent, l.couleur, l.photo, l.initiales], ['Ada Un', 72, '#123456', null, 'AU']);
});

const partages = [];
async function testAsync(nom, f) {
  try { await f(); partages.push({ nom, ok: true }); } catch (e) { partages.push({ nom, ok: false, msg: e.message }); }
}
await testAsync('partage : image avec le nom du profil sous le titre, toujours 1080 × 1080', async () => {
  const cv = await P.dessinerImage({ lignes: [1, 2, 3, 4].map((i) => ({ nom: `Candidat ${i}`, pourcent: 80 - i, couleur: '#335577', photo: null, initiales: 'C' })),
    niveau: 'approfondi', profil: 'Écologiste à tendance sociale, conservatrice et souverainiste', photos: false });
  if (cv.width !== 1080 || cv.height !== 1080) throw new Error('taille');
});
await testAsync('partage : image carrée 1080 × 1080 en PNG, dessinée sans réseau', async () => {
  const lignes = ['Ada Un', 'Bob Deux', 'Cléo Trois', 'Dan Quatre'].map((nom, i) => ({ nom, pourcent: 80 - i * 10, couleur: '#4A2BB8', photo: null, initiales: 'XX' }));
  const cv = await P.dessinerImage({ lignes, niveau: 'rapide' });
  egal([cv.width, cv.height], [1080, 1080]);
  const blob = await P.fabriquerImage({ lignes, niveau: 'approfondi' });
  egal(blob.type, 'image/png');
  const img = await createImageBitmap(blob);
  egal([img.width, img.height], [1080, 1080]);
});
await testAsync('partage : feuille de partage avec le fichier et le texte, sinon téléchargement et copie', async () => {
  const blob = new Blob(['x'], { type: 'image/png' });
  const recu = [];
  const nav = { canShare: (d) => Array.isArray(d.files) && d.files.length === 1, share: async (d) => { recu.push(d); } };
  egal(await P.partagerImage(blob, 'texte', { nav, telecharger: () => { throw new Error('pas de téléchargement'); } }), 'partage');
  egal([recu[0].files[0].name, recu[0].files[0].type, recu[0].text], ['isoloir-mon-top-4.png', 'image/png', 'texte']);
  const sansFichier = { canShare: () => false, share: async () => { throw new Error('non'); } };
  const copies = [];
  egal(await P.partagerImage(blob, 'texte', { nav: sansFichier, telecharger: () => true, copier: async (t) => { copies.push(t); return true; } }), 'telecharge');
  egal(copies, ['texte']);
  egal(await P.partagerImage(blob, 't', { nav: {}, telecharger: () => true, copier: async () => false }), 'telecharge-sans-texte');
  const annule = { canShare: () => true, share: async () => { const e = new Error('a'); e.name = 'AbortError'; throw e; } };
  egal(await P.partagerImage(blob, 't', { nav: annule, telecharger: () => true, copier: async () => true }), 'annule');
  if (!/téléchargée/.test(P.messagePartage('telecharge')) || !/copié/.test(P.messagePartage('telecharge'))) throw new Error('message');
  egal(P.messagePartage('partage'), null);
});
resultats.push(...partages);

// ---------- Aide « ? » (contrat, 19/12/2026) ----------

const gl = preparerGlossaire([{ id: 'ric', terme: 'RIC', variantes: ['référendum d’initiative citoyenne'], definition: 'Un vote demandé par des citoyens.' },
  { id: 'smic', terme: 'Smic', variantes: [], definition: 'Le salaire minimum.' }]);
test('aide « ? » : texte de l’aide puis définitions des termes ; sans aide, les mots repérés ; rien sinon', () => {
  const q = { id: 'q', question: 'Faut-il un RIC ?', options: [{ id: 'a', libelle: 'Oui' }, { id: 'b', libelle: 'Non' }] };
  const avec = BV.contenuAide({ ...q, aide: { texte: 'Explication.', termes: ['smic', 'inconnu'] } }, gl);
  egal([avec.texte, avec.termes.map((t) => t.id)], ['Explication.', ['smic']]);
  egal(BV.contenuAide(q, gl).termes.map((t) => t.id), ['ric'], 'repéré dans la question');
  egal(BV.contenuAide({ ...q, question: 'Faut-il des trains ?' }, gl), null);
  egal(BV.contenuAide({ ...q, aide: { texte: '', termes: [] } }, gl), null, 'aide vide : pas de bouton');
});

// ---------- Candidatures liées : « un seul des deux sera candidat » (contrat, 19/12/2026) ----------

const indexLie = (cs, groupes) => ({ candidats: cs, candidatures_liees: groupes });
const groupeRN = (extra = {}) => ({ id: 'rn', candidats: ['tit', 'rem'], titulaire: 'tit', libelle: 'Tit ou Rem (P)', explication: 'Un seul des deux.',
  sources: [{ nom: 'Journal', url: 'https://exemple.fr/a', date: '2026-12-11' }], ...extra });

test('liées : groupe absent ou illisible → aucun groupe ; calcul inchangé', () => {
  const cs = ['tit', 'rem', 'x', 'y'].map((id) => cand(id));
  egal(L.lireLiees({ candidats: cs }), []);
  egal(L.lireLiees(indexLie(cs, 'n’importe quoi')), []);
  egal(L.lireLiees(null), []);
  const qs = serie(15, { tit: tout('a'), rem: tout('a'), x: tout('b'), y: tout('c') });
  const sans = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  const vide = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees({ candidats: cs }) });
  egal(vide.compares.map((x) => x.candidat.id), sans.compares.map((x) => x.candidat.id));
  egal([vide.nbSuivis, sans.nbSuivis], [4, 4]);
});

test('liées : groupe ignoré s’il a moins de 2 membres non retirés (ou des ids inconnus) ; un candidat dans un seul groupe', () => {
  const cs = [cand('tit'), cand('rem', 'retire'), cand('x'), cand('y')];
  egal(L.lireLiees(indexLie(cs, [groupeRN()])), [], 'remplaçant retiré');
  egal(L.lireLiees(indexLie(cs, [groupeRN({ candidats: ['tit', 'inconnu'] })])), [], 'id inconnu');
  const cs2 = ['tit', 'rem', 'x', 'y'].map((id) => cand(id));
  const g = L.lireLiees(indexLie(cs2, [groupeRN(), { id: 'autre', candidats: ['rem', 'x'], titulaire: 'x', libelle: 'X' }]));
  egal(g.map((x) => [x.id, x.membres.map((c) => c.id)]), [['rn', ['tit', 'rem']]], 'rem est déjà dans rn : le 2e groupe n’a plus qu’un membre');
  egal([g[0].titulaire.id, g[0].autres.map((c) => c.id), g[0].libelle, g[0].sources.length], ['tit', ['rem'], 'Tit ou Rem (P)', 1]);
  egal(L.titreLiees(g[0]), 'Un seul des deux sera candidat');
  const trois = L.lireLiees(indexLie(cs2, [groupeRN({ candidats: ['tit', 'rem', 'x'] })]));
  egal(L.titreLiees(trois[0]), 'Un seul des trois sera candidat');
  // Groupe ignoré : le calcul garde chaque candidat à part.
  const qs = serie(15, { tit: tout('a'), x: tout('b'), y: tout('c'), rem: tout('a') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  egal([r.compares.map((x) => x.candidat.id), r.nbSuivis], [['tit', 'x', 'y'], 3]);
});

test('liées : une seule ligne, celle du titulaire comparé ; top 4 sans doublon ; compte M une fois', () => {
  // rem est le plus proche de tous, tit 2e : le groupe est classé à la place de tit (proximité du titulaire).
  const qs = serie(20, { rem: tout('a'), tit: (i) => (i < 10 ? 'a' : 'b'), x: (i) => (i < 5 ? 'a' : 'b'), y: tout('b'), z: tout('c'), w: (i) => (i < 5 ? 'b' : 'c') });
  const cs = ['tit', 'rem', 'x', 'y', 'z', 'w'].map((id) => cand(id));
  const sans = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(sans.resultats.map((x) => x.candidat.id), ['rem', 'tit', 'x', 'y'], 'sans groupe : les deux dans le top 4');
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  egal(r.resultats.map((x) => x.candidat.id), ['tit', 'x', 'y', 'w'], 'top 4 sans doublon');
  egal(r.compares.map((x) => x.candidat.id), ['tit', 'x', 'y', 'w', 'z'], 'classement complet sans rem');
  egal([r.compares.length, r.nbSuivis], [5, 5], '« 5 candidats comparés sur 5 »');
  const g = r.compares[0];
  egal([g.groupe.libelle, g.pourcent, g.membresCompares.map((x) => [x.candidat.id, x.pourcent])], ['Tit ou Rem (P)', 75, [['tit', 75], ['rem', 100]]]);
  egal(new Set(r.resultats.map((x) => x.candidat.id)).size, r.resultats.length);
  egal(P.ligneImage({ ...g, candidat: { ...g.groupe.titulaire, nom: g.groupe.libelle } }).nom, 'Tit ou Rem (P)', 'partage : le libellé');
});

test('liées : titulaire non comparé → le premier membre comparé ; aucun comparé → une ligne dans « pas assez »', () => {
  const qs = serie(15, { tit: (i) => (i < 3 ? 'a' : null), rem: tout('b'), x: tout('a'), y: tout('c'), z: tout('b') });
  const cs = ['tit', 'rem', 'x', 'y', 'z'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  const g = r.compares.find((x) => x.groupe);
  egal([g.candidat.id, g.membresCompares.length], ['rem', 1], 'proximité de rem');
  egal(r.exclus.map((x) => x.candidat.id), [], 'tit ne figure pas dans « pas assez de positions »');
  egal([r.compares.length, r.nbSuivis], [4, 4]);
  // 3 membres, titulaire non comparé : le premier comparé dans l'ordre du groupe.
  const qs3 = serie(15, { a: (i) => (i < 3 ? 'a' : null), b: tout('c'), c: tout('a'), x: tout('a'), y: tout('b'), z: tout('c') });
  const cs3 = ['a', 'b', 'c', 'x', 'y', 'z'].map((id) => cand(id));
  const r3 = B.calculer(qs3, lecteur(qs3, () => ({ option: 'a' })), cs3,
    { groupes: L.lireLiees(indexLie(cs3, [{ id: 'g3', candidats: ['a', 'b', 'c'], titulaire: 'a', libelle: 'A, B ou C' }])) });
  egal(r3.compares.find((x) => x.groupe).candidat.id, 'b', 'b vient avant c dans le groupe, même s’il est moins proche');
  egal(r3.nbSuivis, 4);
  // Aucun membre comparé : le groupe va une fois dans « pas assez de positions connues ».
  const qs0 = serie(15, { tit: (i) => (i < 3 ? 'a' : null), rem: () => 'sans', x: tout('a'), y: tout('b'), z: tout('c'), w: tout('a') });
  const cs0 = ['tit', 'rem', 'x', 'y', 'z', 'w'].map((id) => cand(id));
  const r0 = B.calculer(qs0, lecteur(qs0, () => ({ option: 'a' })), cs0, { groupes: L.lireLiees(indexLie(cs0, [groupeRN()])) });
  egal(r0.exclus.map((x) => [x.candidat.id, x.groupe && x.groupe.libelle]), [['tit', 'Tit ou Rem (P)']]);
  egal([r0.compares.length, r0.nbSuivis], [4, 5], '« 4 candidats comparés sur 5 »');
});

test('liées : à égalité parfaite, le groupe se range par son libellé (le nom affiché), comme dans l’app', () => {
  // Tous à 100 % sur 20 questions : ordre alphabétique ; le groupe (membre retenu « zz ») se range à « Bb ou Zz ».
  const qs = serie(20, { zz: tout('a'), yy: tout('a'), a: tout('a'), c: tout('a'), d: tout('a') });
  const cs = [{ id: 'zz', nom: 'Zz', statut: 'declare' }, { id: 'yy', nom: 'Yy', statut: 'declare' }, ...['a', 'c', 'd'].map((id) => ({ id, nom: id.toUpperCase(), statut: 'declare' }))];
  const g = L.lireLiees(indexLie(cs, [{ id: 'g', candidats: ['zz', 'yy'], titulaire: 'zz', libelle: 'Bb ou Zz' }]));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: g });
  egal(r.compares.map((x) => x.candidat.id), ['a', 'zz', 'c', 'd']);
  egal(r.resultats.map((x) => x.candidat.id), ['a', 'zz', 'c', 'd']);
});

test('liées : remplaçant pressenti, le titulaire a sa ligne et son nom (contrat, 24/12/2026)', () => {
  const qs = serie(20, { tit: tout('a'), rem: tout('a'), x: tout('b'), y: tout('c'), z: tout('b') });
  const cs = [cand('tit'), cand('rem', 'pressenti'), cand('x'), cand('y'), cand('z')];
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  egal([r.compares.map((x) => x.candidat.id), r.compares.some((x) => x.groupe), r.nbSuivis], [['tit', 'x', 'z', 'y'], false, 4]);
});

test('liées : le regroupement peut faire tomber sous 4 comparés (aucun classement)', () => {
  const qs = serie(20, { tit: tout('a'), rem: tout('a'), x: tout('b'), y: tout('c') });
  const cs = ['tit', 'rem', 'x', 'y'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  egal([r.compares.length, r.resultats.length, r.nbSuivis], [3, 0, 3]);
});

test('liées : liste des candidats, le remplaçant juste sous le titulaire (tous ordres, recherche comprise)', () => {
  const cs = ['rem', 'a', 'b', 'tit', 'c'].map((id) => cand(id));
  const g = L.lireLiees(indexLie(cs, [groupeRN()]));
  egal(L.placerRemplacants(cs, g).map((x) => [x.c.id, x.remplacant, x.sous]),
    [['a', false, false], ['b', false, false], ['tit', false, false], ['rem', true, true], ['c', false, false]]);
  egal(L.placerRemplacants([...cs].reverse(), g).map((x) => x.c.id), ['c', 'tit', 'rem', 'b', 'a'], 'ordre inverse');
  egal(L.placerRemplacants([cs[0]], g).map((x) => [x.c.id, x.remplacant, x.sous]), [['rem', true, false]], 'remplaçant seul : même mention');
  egal(L.placerRemplacants(cs, []).map((x) => x.c.id), ['rem', 'a', 'b', 'tit', 'c'], 'sans groupe : rien ne bouge');
  egal(L.groupeDe(g, 'rem').id, 'rn');
  egal(L.groupeDe(g, 'a'), null);
});

// ---------- Résultat serré, candidats retirés du top, histoire du parti (contrat, 21/12/2026) ----------

/** Un résultat fabriqué : `pcts` = pourcentages des comparés, dans l'ordre. */
const resultatFabrique = (pcts, pret = true) => {
  const compares = pcts.map((p, i) => ({ candidat: cand(`c${i}`), proximite: p / 100, pourcent: p, communes: 20 }));
  return { pret, nbReponses: 20, compares, resultats: pret && compares.length >= 4 ? compares.slice(0, 4) : [] };
};

test('résultat serré : 1er sous 60 % et au plus 10 points avec le 8e', () => {
  egal(B.resultatSerre(resultatFabrique([59, 58, 55, 54, 53, 52, 50, 49, 30])), { de: 49, a: 59 });
  egal(B.resultatSerre(resultatFabrique([60, 58, 55, 54, 53, 52, 50, 50, 30])), null, '1er à 60 % : pas serré');
  egal(B.resultatSerre(resultatFabrique([59, 58, 55, 54, 53, 52, 50, 48, 30])), null, '11 points d’écart');
  egal(B.resultatSerre(resultatFabrique([59, 58, 55, 54, 53, 30])), null, 'moins de 8 : le dernier (29 points)');
  egal(B.resultatSerre(resultatFabrique([45, 44, 40, 38, 35])), { de: 35, a: 45 }, 'moins de 8 : le dernier (10 points)');
  egal(B.resultatSerre(resultatFabrique([45, 44, 40], true)), null, 'pas de top : rien');
  egal(B.resultatSerre(resultatFabrique([45, 44, 40, 38], false)), null, 'pas prêt : rien');
});

test('résultat serré : sur le calcul réel (lecteur au milieu)', () => {
  // Lecteur « b » partout : chaque candidat d'un bout est à 50 %.
  const qs = serie(20, { x: tout('a'), y: tout('c'), z: (i) => (i % 2 ? 'a' : 'c'), w: tout('a'), v: (i) => (i < 2 ? 'b' : 'c') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'b' })), ['x', 'y', 'z', 'w', 'v'].map((id) => cand(id)));
  egal(B.resultatSerre(r), { de: 50, a: 55 });
});

test('retirés du top : les suivants prennent leur place, même règle d’égalité', () => {
  const r = resultatFabrique([90, 80, 70, 60, 50, 50, 40]);
  egal(B.premiersSansRetires(r).map((x) => x.candidat.id), ['c0', 'c1', 'c2', 'c3'], 'aucun retiré : le top du calcul');
  egal(B.premiersSansRetires(r, new Set()).map((x) => x.candidat.id), ['c0', 'c1', 'c2', 'c3']);
  egal(B.premiersSansRetires(r, new Set(['c1'])).map((x) => x.candidat.id), ['c0', 'c2', 'c3', 'c4', 'c5'], 'c4 et c5 ex æquo au 4e rang');
  egal(B.premiersSansRetires(r, new Set(['c0', 'c1', 'c2', 'inconnu'])).map((x) => x.candidat.id), ['c3', 'c4', 'c5', 'c6']);
  egal(B.premiersSansRetires(r, new Set(['c0', 'c1', 'c2', 'c3'])).map((x) => x.candidat.id), [], 'moins de 4 restants : personne mis en avant seul');
  egal(r.compares.length, 7, 'le classement complet ne change pas');
  egal(B.premiersSansRetires(resultatFabrique([90, 80, 70, 60], false), new Set(['c0'])), [], 'pas prêt');
});

test('retirés du top : une ligne de candidatures liées est retirée si un de ses membres l’est', () => {
  const qs = serie(20, { tit: tout('a'), rem: tout('a'), x: tout('b'), y: tout('c'), z: tout('b'), w: tout('c') });
  const cs = ['tit', 'rem', 'x', 'y', 'z', 'w'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs, { groupes: L.lireLiees(indexLie(cs, [groupeRN()])) });
  egal(B.idsLigne(r.compares[0]), ['tit', 'rem']);
  egal(B.premiersSansRetires(r, new Set(['rem'])).map((x) => x.candidat.id), ['x', 'z', 'w', 'y']);
  egal(B.estRetire(r.compares[1], new Set(['rem'])), false);
});

test('retirer : liste par parti, partis dans l’ordre alphabétique, « Sans parti » à la fin', () => {
  const l = (id, nom, parti) => ({ candidat: { id, nom, parti } });
  const g = BV.parParti([l('a', 'Zoé', 'Parti B'), l('b', 'Ali', 'Parti A'), l('c', 'Bob', null), l('d', 'Ana', 'Parti B')]);
  egal(g.map((x) => [x.parti, x.lignes.map((y) => y.candidat.id)]), [['Parti A', ['b']], ['Parti B', ['d', 'a']], ['', ['c']]]);
  const g2 = BV.parParti([l('e', 'Eve', 'Sans étiquette'), l('f', 'Fred', 'Sans étiquette (« Le Peuple français »)'), l('h', 'Hugo', 'SANS PARTI'),
    l('i', 'Ines', 'Sans-culottes unis'), l('j', 'Jo', '')]);
  egal(g2.map((x) => [x.parti, x.lignes.map((y) => y.candidat.id)]), [['Sans-culottes unis', ['i']], ['', ['e', 'f', 'h', 'j']]],
    '« Sans étiquette » et « Sans parti » ne sont pas des partis à cocher');
  egal([BV.sansParti('Sans Etiquette'), BV.sansParti(null), BV.sansParti('Sansétiquette'), BV.sansParti('Renaissance')], [true, true, false, false]);
  egal(BV.TEXTE_RETIRER, 'Il y a des candidats ou des partis pour lesquels vous ne voteriez jamais, quelle qu’en soit la raison ? Retirez-les de votre top. Le calcul ne change pas.');
});

test('retirer : une case par parti de plusieurs candidats (mixte si un seul est retiré), une seule ligne sinon', () => {
  const l = (id, parti) => ({ candidat: { id, nom: id.toUpperCase(), parti } });
  const r = { compares: [l('a', 'Parti A'), l('b', 'Parti A'), l('c', 'Parti C'), l('d', null)] };
  let redessine = 0;
  const bloc = BV.blocRetirer(r, new Set(['a']), () => { redessine += 1; });
  const tetes = [...bloc.querySelectorAll('.bouss-retirer-tete')];
  egal(tetes.map((t) => t.textContent.replace(/\s+/g, ' ').trim()), ['Parti A · tout le parti (2 candidats)']);
  const caseA = tetes[0].querySelector('input');
  egal([caseA.checked, caseA.indeterminate], [false, true], 'un des deux retiré');
  egal(bloc.querySelectorAll('.bouss-retirer-ligne').length, 4, 'une case par candidat');
  egal(bloc.querySelector('.bouss-retirer-remettre').textContent, 'Tout remettre');
  egal(bloc.querySelector('.bouss-retirer').hidden, true, 'replié tant qu’on n’a pas touché le bouton');
  caseA.checked = true; caseA.dispatchEvent(new Event('change'));
  egal(redessine, 1);
  egal(JSON.parse(localStorage.getItem('actu.boussole.retires')).sort(), ['a', 'b'], 'cocher le parti retire ses deux candidats');
  egal([...BV.lireRetires()].sort(), ['a', 'b']);
  localStorage.removeItem('actu.boussole.retires');
});

test('« Comment marche le test ? » : les 5 parties du contrat, sans nombre de questions écrit en dur', () => {
  egal(BV.COMMENT_MARCHE.map((p) => p.titre), ['Les questions', 'Les positions des candidats', 'Le calcul', 'Les limites', 'Ce que le test ne fait pas']);
  const tout_ = BV.COMMENT_MARCHE.flatMap((p) => p.textes).join(' ');
  if (/\b(20|30|50)\b/.test(tout_)) throw new Error('un nombre de questions écrit en dur');
  const page = BV.vueCommentTest();
  egal(page.querySelectorAll('.bouss-comment-partie').length, 5);
});

test('profil : l’importance pondère les jauges (0,5, 1, 2)', () => {
  // e1..e4 : 2 × « g » (−2, Compte peu) et 2 × « d » (+2, Normal) → (−2×0,5×2 + 2×1×2) / (0,5×2 + 2) / 2 = 2 / 3 / 2 = 1/3.
  const rep = { e1: { option: 'g', importance: 'peu' }, e2: { option: 'g', importance: 'peu' }, e3: { option: 'd' }, e4: { option: 'd' } };
  const p = PR.calculerProfil(qsEco, rep, PROFILS);
  proche(p.axes.economie.valeur, 1 / 3);
  const ancien = PR.calculerProfil(qsEco, { ...rep, e3: { option: 'd', important: true }, e4: { option: 'd', important: true } }, PROFILS);
  proche(ancien.axes.economie.valeur, (-2 + 8) / 5 / 2, 'ancien « important » = 2');
});

test('fiche : « Histoire du parti » repliée, texte, dates et sources ; absente sans `histoire_parti`', () => {
  egal(CA.blocHistoireParti({ id: 'x' }), null);
  egal(CA.blocHistoireParti({ id: 'x', histoire_parti: { parti: 'P', texte: '  ' } }), null, 'sans texte');
  const b = CA.blocHistoireParti({ id: 'x', histoire_parti: { parti: 'Parti d’essai', texte: 'Premier paragraphe.\n\nSecond paragraphe.',
    dates: [{ date: '1972', fait: 'Fondation.' }, { date: '2018', fait: 'Changement de nom.' }],
    sources: [{ nom: 'Vie publique', url: 'https://www.vie-publique.fr/', date: '2026-12-21' }, { nom: 'Le Monde', url: 'https://www.lemonde.fr/', date: '2026-12-20' }],
    mis_a_jour: '2026-12-21' } });
  const d = b.querySelector('details.histoire-parti');
  egal(d.open, false, 'repliée par défaut');
  egal(d.querySelector('.histoire-parti-titre').textContent, 'Histoire du parti');
  egal(d.querySelector('.histoire-parti-nom').textContent, 'Parti d’essai');
  egal(d.querySelectorAll('.histoire-parti-texte p').length, 2);
  egal([...d.querySelectorAll('.histoire-parti-dates li')].map((li) => li.firstChild.textContent), ['1972', '2018']);
  egal(d.querySelectorAll('.sources li').length, 2);
});

// ---------- Affichage ----------

const ko = resultats.filter((r) => !r.ok);
const bilan = document.getElementById('bilan');
bilan.textContent = ko.length ? `${ko.length} test(s) en échec sur ${resultats.length}` : `${resultats.length} tests réussis`;
bilan.className = ko.length ? 'ko' : 'ok';
document.getElementById('liste').replaceChildren(...resultats.map((r) => {
  const li = document.createElement('li');
  li.className = r.ok ? 'ok' : 'ko';
  li.textContent = (r.ok ? '✓ ' : '✕ ') + r.nom + (r.msg ? ` — ${r.msg}` : '');
  return li;
}));
window.resultatsTests = { total: resultats.length, echecs: ko.map((r) => `${r.nom} — ${r.msg}`) };
