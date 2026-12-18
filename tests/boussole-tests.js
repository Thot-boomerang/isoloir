// Tests du calcul de la boussole (web/js/boussole-calcul.js), sans dépendance.
import * as B from '../js/boussole-calcul.js';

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
 * `nb` questions ordonnées a/b/c. `profils` : { candidat: fonction(i) → option | 'sans' | null }.
 */
function serie(nb, profils, opts = {}) {
  return Array.from({ length: nb }, (_, i) => {
    const pos = {};
    for (const [c, f] of Object.entries(profils)) { const o = f(i); if (o) pos[c] = o; }
    return question(`q${i}`, ABC, true, pos, opts);
  });
}
const tout = (o) => () => o;
const lecteur = (qs, f) => Object.fromEntries(qs.map((q, i) => [q.id, f(i)]).filter(([, v]) => v));

// ---------- Accord par question ----------

test('accord ordonné : 1 − écart / (n − 1)', () => {
  const q = question('q', ['a', 'b', 'c', 'd'], true);
  proche(B.accord(q, 'a', 'a'), 1);
  proche(B.accord(q, 'a', 'b'), 2 / 3);
  proche(B.accord(q, 'b', 'd'), 1 / 3);
  proche(B.accord(q, 'a', 'd'), 0);
  proche(B.accord(q, 'd', 'a'), 0, 'symétrique');
});

test('accord ordonné à 2 options : 1 ou 0', () => {
  const q = question('q', ['oui', 'non'], true);
  proche(B.accord(q, 'oui', 'oui'), 1);
  proche(B.accord(q, 'oui', 'non'), 0);
});

test('accord non ordonné : 1 si même option, sinon 0', () => {
  const q = question('q', ['a', 'b', 'c', 'd'], false);
  proche(B.accord(q, 'b', 'b'), 1);
  proche(B.accord(q, 'a', 'b'), 0);
  proche(B.accord(q, 'a', 'd'), 0);
});

test('option « autre » : 1 si les deux, sinon 0 ; hors de l’échelle', () => {
  const q = question('retraite', ['60', '62', '64', '65-plus', 'autre'], true);
  proche(B.accord(q, 'autre', 'autre'), 1);
  proche(B.accord(q, 'autre', '60'), 0);
  proche(B.accord(q, '65-plus', 'autre'), 0);
  proche(B.accord(q, '60', '65-plus'), 0, '60 contre 65 ans ou plus : les deux bouts');
  proche(B.accord(q, '62', '64'), 2 / 3, 'n = 4 options sans « autre »');
  const nonOrd = question('x', ['a', 'b', 'autre'], false);
  proche(B.accord(nonOrd, 'autre', 'autre'), 1);
  proche(B.accord(nonOrd, 'a', 'autre'), 0);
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

test('« Sans avis » ne compte pas ; 15 réponses au moins pour un résultat', () => {
  const qs = serie(20, { x: tout('a'), y: tout('b'), z: tout('c') });
  const r14 = B.calculer(qs, lecteur(qs, (i) => (i < 14 ? { option: 'a' } : { option: null })), [cand('x'), cand('y'), cand('z')]);
  egal([r14.nbReponses, r14.pret, r14.resultats.length], [14, false, 0], '14 réponses');
  egal(r14.compares.length, 3, 'le calcul est fait, mais rien n’est montré');
  const r15 = B.calculer(qs, lecteur(qs, (i) => (i < 15 ? { option: 'a' } : null)), [cand('x'), cand('y'), cand('z')]);
  egal([r15.nbReponses, r15.pret, r15.resultats.length], [15, true, 3], '15 réponses');
  egal(r15.resultats.map((x) => x.candidat.id), ['x', 'y', 'z']);
  egal(r15.resultats.map((x) => x.pourcent), [100, 50, 0]);
});

test('poids : « C’est important pour moi » compte double', () => {
  // 15 questions : le lecteur répond « a » partout et marque les 5 premières comme importantes.
  // x est d'accord sur les 5 importantes (accord 1) et opposé sur les 10 autres (accord 0) : 5×2 / (5×2 + 10) = 0,5.
  const qs = serie(15, { x: (i) => (i < 5 ? 'a' : 'c'), y: tout('a'), z: tout('c') });
  const rep = lecteur(qs, (i) => ({ option: 'a', important: i < 5 }));
  const r = B.calculer(qs, rep, [cand('x'), cand('y'), cand('z')]);
  const x = r.compares.find((c) => c.candidat.id === 'x');
  proche(x.proximite, 0.5, 'avec les poids');
  egal(x.pourcent, 50);
  const sansPoids = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x')]).compares[0];
  proche(sansPoids.proximite, 1 / 3, 'sans les poids');
});

test('proximité arrondie à l’unité', () => {
  // 15 questions ; x : 14 accords à 1 et 1 à 0,5 → 14,5 / 15 = 96,67 % → 97 %.
  const qs = serie(15, { x: (i) => (i === 0 ? 'b' : 'a'), y: tout('b'), z: tout('c') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x'), cand('y'), cand('z')]);
  egal(r.compares[0].pourcent, 97);
});

test('comparés : au moins 7 questions communes ; de 7 à 9, « peu de questions »', () => {
  // 14 réponses : 7 communes font juste la moitié.
  const qs = serie(14, { six: (i) => (i < 6 ? 'a' : null), sept: (i) => (i < 7 ? 'a' : 'sans'), neuf: (i) => (i < 9 ? 'a' : null),
    dix: (i) => (i < 10 ? 'a' : null), rien: () => 'sans', y: tout('b') });
  const cs = ['six', 'sept', 'neuf', 'dix', 'rien', 'y'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.compares.map((c) => [c.candidat.id, c.communes, c.peu]).sort(),
    [['dix', 10, false], ['neuf', 9, true], ['sept', 7, true], ['y', 14, false]], '`sans_position` ne compte pas');
  egal(r.exclus.map((c) => [c.candidat.id, c.communes, c.raison]), [['six', 6, 'peu'], ['rien', 0, 'aucune']]);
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

test('candidats retirés exclus du calcul et de la liste à part', () => {
  const qs = serie(15, { parti: tout('a'), x: tout('a'), y: tout('b'), z: tout('c') });
  const cs = [cand('parti', 'retire'), cand('x'), cand('y', 'pressenti'), cand('z')];
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.compares.map((c) => c.candidat.id), ['x', 'y', 'z']);
  egal(r.exclus.length, 0);
});

// ---------- Classement ----------

test('3 résultats, du plus proche au moins proche', () => {
  const qs = serie(15, { v: tout('c'), w: tout('a'), x: (i) => (i < 5 ? 'a' : 'b'), y: tout('b') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('v'), cand('w'), cand('x'), cand('y')]);
  egal(r.resultats.map((c) => c.candidat.id), ['w', 'x', 'y']);
  egal(r.compares.map((c) => c.candidat.id), ['w', 'x', 'y', 'v'], 'liste complète');
});

test('égalité au 3e rang : les 4 sont montrés', () => {
  const qs = serie(15, { a1: tout('a'), a2: (i) => (i < 10 ? 'a' : 'b'), t1: tout('b'), t2: tout('b'), loin: tout('c') });
  const cs = ['loin', 't2', 't1', 'a2', 'a1'].map((id) => cand(id));
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.resultats.map((c) => c.candidat.id), ['a1', 'a2', 't1', 't2'], 'à égalité : ordre alphabétique');
});

test('égalité : d’abord le plus de questions communes, puis l’alphabet', () => {
  // m et n : 100 % ; m sur 12 questions, n sur 15 → n d'abord. b et c : 50 % sur 15 → ordre alphabétique.
  const qs = serie(15, { m: (i) => (i < 12 ? 'a' : null), n: tout('a'), c: tout('b'), b: tout('b') });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('m'), cand('c'), cand('b'), cand('n')]);
  egal(r.compares.map((x) => x.candidat.id), ['n', 'm', 'b', 'c']);
  egal(r.resultats.map((x) => x.candidat.id), ['n', 'm', 'b', 'c'], 'c, à égalité de proximité avec le 3e, est montré aussi');
});

test('même proximité que le 3e mais moins de questions communes : pas montré', () => {
  // a, b, c : 100 % sur 15 questions ; d : 100 % sur 12 seulement → classé 4e, pas ex æquo.
  const qs = serie(15, { a: tout('a'), b: tout('a'), c: tout('a'), d: (i) => (i < 12 ? 'a' : null) });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('d'), cand('c'), cand('b'), cand('a')]);
  egal(r.compares.map((x) => x.candidat.id), ['a', 'b', 'c', 'd']);
  egal(r.resultats.map((x) => x.candidat.id), ['a', 'b', 'c'], 'd n’est pas à égalité avec c');
});

test('ordre alphabétique : nom sans accents ni majuscules', () => {
  const qs = serie(15, { x1: tout('a'), x2: tout('a'), x3: tout('a') });
  const cs = [{ id: 'x1', nom: 'Éva Zed', statut: 'declare' }, { id: 'x2', nom: 'eric Zed', statut: 'declare' }, { id: 'x3', nom: 'Emma Zed', statut: 'declare' }];
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), cs);
  egal(r.resultats.map((x) => x.candidat.nom), ['Emma Zed', 'eric Zed', 'Éva Zed']);
});

test('moins de 3 candidats comparables : aucun classement', () => {
  const qs = serie(15, { x: tout('a'), y: tout('b'), peu: (i) => (i < 3 ? 'a' : null) });
  const r = B.calculer(qs, lecteur(qs, () => ({ option: 'a' })), [cand('x'), cand('y'), cand('peu')]);
  egal([r.pret, r.compares.length, r.resultats.length], [true, 2, 0]);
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

// ---------- Duel et mélange ----------

test('duel : les cinq pastilles', () => {
  const q = question('q', ['a', 'b', 'c', 'autre'], true, { x: 'a', y: 'b', z: 'c', w: 'a', s: 'sans', o: 'autre', p: 'autre' });
  egal(B.duel(q, 'x', 'w'), 'meme');
  egal(B.duel(q, 'x', 'y'), 'proches');
  egal(B.duel(q, 'x', 'z'), 'opposes');
  egal(B.duel(q, 'x', 'o'), 'non_comparable', '`autre` face à une option de l’échelle');
  egal(B.duel(q, 'o', 'p'), 'meme', '`autre` des deux côtés');
  egal(B.duel(q, 'x', 's'), 'non_comparable');
  egal(B.duel(q, 'x', 'inconnu'), 'non_comparable');
  const nonOrd = question('n', [...ABC, 'autre'], false, { x: 'a', y: 'b', w: 'a', o: 'autre' });
  egal(B.duel(nonOrd, 'x', 'y'), 'differents', 'question sans échelle');
  egal(B.duel(nonOrd, 'x', 'o'), 'differents', 'sans échelle, `autre` est une option comme une autre');
  egal(B.duel(nonOrd, 'x', 'w'), 'meme');
});

test('mélange : mêmes éléments, ordre changé selon le hasard', () => {
  const t = [1, 2, 3, 4, 5];
  const m = B.melanger(t, () => 0);
  egal([...m].sort(), t);
  egal(m, [2, 3, 4, 5, 1]);
  egal(t, [1, 2, 3, 4, 5], 'la liste d’origine ne change pas');
});

// ---------- Détail des convergences et divergences (18/12/2026) ----------

test('étiquettes : 1 D’accord, ≥ 0,5 Proche, > 0 Plutôt éloigné, 0 Opposé', () => {
  egal([1, 0.75, 0.5, 0.4999, 0.25, 1e-12, 0].map(B.etiquetteAccord), ['daccord', 'proche', 'proche', 'eloigne', 'eloigne', 'oppose', 'oppose']);
  egal(['daccord', 'proche', 'eloigne', 'oppose'].map((e) => B.LIBELLES_ACCORD[e]), ['D’accord', 'Proche', 'Plutôt éloigné', 'Opposé']);
});

// Cas chiffré : un candidat x, 12 questions, le lecteur répond à 11 (une « Sans avis »).
function casDetail() {
  const q = (id, axe, options, ordonnee, rep) => ({ ...question(id, options, ordonnee, {}), axe, reponses: rep ? [{ candidat: 'x', ...rep, source: { nom: 'Source ' + id, url: 'https://exemple.org/' + id, date: '2026-12-01' } }] : [] });
  const pos = (option) => ({ statut: 'position', option, formulation: 'Formulation ' + option });
  const questions = [
    q('q1', 'ecologie', ABC, true, pos('a')), // lecteur a : accord 1
    q('q2', 'international', ABC, true, pos('b')), // lecteur a : 0,5
    q('q3', 'autres', ['a', 'b', 'c', 'd', 'e'], true, pos('d')), // lecteur a : 1 − 3/4 = 0,25
    q('q4', 'securite', ABC, true, pos('c')), // lecteur a : 0
    q('q5', 'economie_emploi', ABC, false, pos('a')), // lecteur b, important : 0
    q('q6', 'services_publics', ABC, true, { statut: 'sans_position', precision: 'Pas encore de programme' }),
    q('q7', 'autres', ABC, true, { statut: 'ambigu', precision: 'Avis partagé' }), // important
    q('q8', 'autres', ABC, true, null), // aucune réponse
    q('q9', 'ecologie', ABC, true, pos('a')), // lecteur « Sans avis » : absente du détail
    q('q10', 'autres', ABC, true, pos('zzz')), // option inconnue : pas encore vérifié
    q('q11', 'ecologie', ABC, true, pos('b')), // lecteur a, important : 0,5
    q('q12', 'international', ABC, true, pos('a')), // lecteur a : 1
  ];
  const reponses = {
    q1: { option: 'a' }, q2: { option: 'a' }, q3: { option: 'a' }, q4: { option: 'a' }, q5: { option: 'b', important: true },
    q6: { option: 'a' }, q7: { option: 'b', important: true }, q8: { option: 'c' }, q9: { option: null }, q10: { option: 'a' },
    q11: { option: 'a', important: true }, q12: { option: 'a' },
  };
  return { questions, reponses };
}

test('détail : trois groupes, étiquettes et accords sur un cas chiffré', () => {
  const { questions, reponses } = casDetail();
  const d = B.detail(questions, reponses, cand('x'));
  egal(d.total, 11, 'toutes les réponses sauf « Sans avis »');
  egal(d.convergences.map((l) => [l.q.id, l.etiquette]), [['q11', 'proche'], ['q2', 'proche'], ['q12', 'daccord'], ['q1', 'daccord']]);
  egal(d.divergences.map((l) => [l.q.id, l.etiquette]), [['q5', 'oppose'], ['q4', 'oppose'], ['q3', 'eloigne']]);
  egal(d.sansPosition.map((l) => [l.q.id, l.etat, l.raison]), [['q7', 'ambigu', 'Avis partagé'], ['q6', 'sans_position', 'Pas encore de programme'], ['q8', 'non_verifie', null], ['q10', 'non_verifie', null]]);
  proche(d.divergences[2].accord, 0.25, 'q3');
  egal(d.convergences[0].important, true, '« important pour moi » gardé');
  egal([d.convergences[0].optionLecteur, d.convergences[0].optionCandidat], ['a', 'b'], 'réponse du lecteur et du candidat');
  egal(d.convergences[0].reponse.source.url, 'https://exemple.org/q11', 'source de la position');
});

test('détail : tri = « importantes », puis ordre des grands thèmes, puis ordre des questions', () => {
  const { questions, reponses } = casDetail();
  const d = B.detail(questions, reponses, cand('x'));
  // q11 (écologie, importante) passe devant q2 et q12 (international) ; q2 avant q12 (ordre du fichier).
  egal(d.convergences.map((l) => l.q.axe), ['ecologie', 'international', 'international', 'ecologie']);
  egal(B.ORDRE_THEMES, ['international', 'economie_emploi', 'services_publics', 'securite', 'ecologie', 'autres']);
  const sansAxe = { ...questions[0], id: 'qs', axe: 'inconnu' };
  const d2 = B.detail([sansAxe, questions[11]], { qs: { option: 'a' }, q12: { option: 'a' } }, cand('x'));
  egal(d2.convergences.map((l) => l.q.id), ['q12', 'qs'], 'axe inconnu = autres sujets, en dernier');
});

test('détail : même accord que la proximité (convergences + divergences = questions communes)', () => {
  const { questions, reponses } = casDetail();
  const r = B.calculer(questions, reponses, [cand('x')]);
  const x = r.compares.find((c) => c.candidat.id === 'x');
  if (!x) throw new Error('x devrait être comparé (7 questions communes sur 11)');
  const d = B.detail(questions, reponses, cand('x'));
  egal(d.convergences.length + d.divergences.length, x.communes);
  // (1 + 0,5 + 0,25 + 0 + 0×2 + 0,5×2 + 1) / 9 = 0,41666…
  proche(x.proximite, 3.75 / 9);
  egal(x.pourcent, 42);
  const parQ = new Map([...d.convergences, ...d.divergences].map((l) => [l.q.id, l.accord]));
  for (const dd of x.details) proche(parQ.get(dd.q.id), dd.accord, dd.q.id);
});

test('autre candidat : les comparés par ordre alphabétique (accents et majuscules ignorés)', () => {
  const c = (id, nom) => ({ candidat: { id, nom }, pourcent: 50 });
  egal(B.choixAutreCandidat([c('z', 'Zoé Z'), c('e', 'Émile E'), c('b', 'bob B'), c('a', 'Ada A')]).map((x) => x.candidat.id), ['a', 'b', 'e', 'z']);
  egal(B.choixAutreCandidat([]), []);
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
