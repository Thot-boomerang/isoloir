// Navigation du site : les 5 onglets de la barre du bas (comme l'app 1.12, docs/design.md, « Barre du bas, 5 onglets »),
// les routes `#/…` et la redirection des anciennes adresses. Sans dépendance : testé par tests/navigation.html.

/** Les cinq onglets, dans l'ordre de l'app : Accueil, Candidats, Monde, L'essentiel, Debunk (avant le 19/12/2026 : « Vrai/Faux »). */
export const ONGLETS = Object.freeze([
  { id: 'accueil', libelle: 'Accueil', href: '#/', icone: 'accueil' },
  { id: 'candidats', libelle: 'Candidats', href: '#/candidats', icone: 'candidats' },
  { id: 'monde', libelle: 'Monde', href: '#/monde', icone: 'monde' },
  { id: 'essentiel', libelle: 'L’essentiel', href: '#/essentiel', icone: 'essentiel' },
  { id: 'vraifaux', libelle: 'Debunk', href: '#/verifications', icone: 'verif' },
]);

/**
 * Raccourcis de la barre de gauche (ordinateur seulement, 1000 px et plus) : les écrans qui, sur téléphone, s'ouvrent
 * depuis les onglets. `routes` : les noms de ROUTES qui allument le raccourci.
 */
export const RACCOURCIS = Object.freeze([
  { titre: 'Choisir', liens: [
    { libelle: 'Faire le test', href: '#/boussole', icone: 'boussole', routes: ['boussole', 'boussole-comment', 'boussole-autre', 'boussole-detail'] },
    { libelle: 'Comparer', href: '#/comparateur', icone: 'comparer', routes: ['comparateur', 'comparateur-theme', 'duel'] },
    { libelle: 'Sondages', href: '#/sondages', icone: 'cases', routes: ['sondages', 'guide-sondages'] },
    { libelle: 'Échiquier politique', href: '#/echiquier', icone: 'echiquier', routes: ['echiquier'] },
    { libelle: 'Casseroles', href: '#/casseroles', icone: 'casserole', routes: ['casseroles'] },
    { libelle: 'Mes candidats', href: '#/mes-candidats', icone: 'etoile', routes: ['mes-candidats'] },
  ] },
  { titre: 'Comprendre', liens: [
    { libelle: 'Quiz', href: '#/quiz', icone: 'question', routes: ['quiz', 'quiz-semaine', 'quiz-libre'] },
    { libelle: 'Calendrier', href: '#/agenda', icone: 'calendrier', routes: ['agenda'] },
    { libelle: 'Lexique', href: '#/lexique', icone: 'livre', routes: ['lexique'] },
  ] },
]);

/**
 * Anciennes adresses (site à 3 onglets, jusqu'à la v19) → nouvelle adresse. Liens partagés, favoris, QR code et
 * notifications du site continuent de marcher : l'adresse est remplacée sans ajouter d'entrée à l'historique.
 * `#/`, `#/candidats`, `#/actu`, `#/verifications` et les pages de détail n'ont pas changé d'adresse.
 */
const REDIRECTIONS = [
  [/^\/presidentielle$/, () => '/'],
  [/^\/geopolitique$/, () => '/monde'],
  [/^\/geopolitique\/([^/]+)$/, (sous) => `/monde/${sous}`],
];

/** Nouvelle adresse pour une ancienne (`chemin` sans le « # »), sinon null. */
export function redirection(chemin) {
  for (const [re, vers] of REDIRECTIONS) {
    const m = re.exec(chemin);
    if (m) return vers(...m.slice(1));
  }
  return null;
}

// `nom` : la vue à afficher (table VUES de js/app.js). `onglet` : l'onglet du bas allumé.
// `sous` : écran d'un onglet ou d'un sous-onglet (position gardée au retour ; voisins dans `groupe`).
// `stat` : onglet compté dans les statistiques anonymes (liste fermée du contrat, js/stats.js), ou fonction des paramètres.
// `ancre` : bloc de la page à montrer à l'arrivée (id).
export const ROUTES = Object.freeze([
  { re: /^\/?$/, nom: 'accueil', onglet: 'accueil', sous: true, stat: 'accueil', titre: 'Accueil' },
  { re: /^\/candidats$/, nom: 'candidats', onglet: 'candidats', sous: true, stat: 'candidats', titre: 'Candidats' },
  { re: /^\/monde(?:\/([^/]+))?$/, nom: 'monde', onglet: 'monde', sous: true, stat: (id) => (id === 'positif' ? 'positif' : 'monde'), titre: 'Monde' },
  { re: /^\/essentiel$/, nom: 'essentiel', onglet: 'essentiel', sous: true, stat: 'essentiel', titre: 'L’essentiel' },
  // L'actu en détail : dans l'onglet L'essentiel, sous le brief (lien « Toute l'actu en détail » de l'accueil).
  { re: /^\/actu$/, nom: 'essentiel', onglet: 'essentiel', stat: 'actu', ancre: 'articles', titre: 'L’actu en détail' },
  // Grand format (contrat, 22/12/2026) : la liste est un sous-onglet de L'essentiel ; la lecture garde sa position au
  // retour d'une fiche ou d'un dossier.
  { re: /^\/grand-format$/, nom: 'grands-formats', onglet: 'essentiel', sous: true, stat: 'essentiel', titre: 'Grand format' },
  { re: /^\/grand-format\/([^/]+)$/, nom: 'grand-format', onglet: 'essentiel', stat: 'article', garderPosition: true, titre: 'Grand format' },
  // Onglet Debunk (contrat, 18 et 19/12/2026) : la liste ; le détail garde son adresse (liens partagés).
  { re: /^\/verifications$/, nom: 'verifications', onglet: 'vraifaux', sous: true, stat: 'verifications', titre: 'Debunk' },
  { re: /^\/verification\/([^/]+)$/, nom: 'verification', onglet: 'vraifaux', stat: 'verifications', titre: 'Debunk' },
  // Écrans ouverts depuis l'onglet Candidats (et les cartes de l'accueil), comme dans l'app.
  { re: /^\/sondages$/, nom: 'sondages', onglet: 'candidats', stat: 'sondages', titre: 'Sondages' },
  { re: /^\/guide-sondages$/, nom: 'guide-sondages', onglet: 'candidats', stat: 'sondages', titre: 'Comment lire les sondages' },
  { re: /^\/comparateur$/, nom: 'comparateur', onglet: 'candidats', stat: 'comparateur', titre: 'Comparer les candidats' },
  { re: /^\/comparateur\/duel(?:\/([^/]+))?(?:\/([^/]+))?$/, nom: 'duel', onglet: 'candidats', stat: 'comparateur', titre: 'Duel' },
  // Thèmes du comparateur : retour depuis une fiche à la même hauteur de page.
  { re: /^\/comparateur\/([^/]+)$/, nom: 'comparateur-theme', onglet: 'candidats', sous: true, stat: 'comparateur', groupe: () => 'comparateur', titre: 'Comparer' },
  // Test « Quel candidat est le plus proche de vous ? » (adresse et statistique `boussole` inchangées) : le retour depuis
  // le détail d'un candidat retrouve le résultat à la même hauteur (`garderPosition`).
  { re: /^\/boussole$/, nom: 'boussole', onglet: 'candidats', stat: 'boussole', garderPosition: true, titre: 'Le test' },
  { re: /^\/boussole\/comment$/, nom: 'boussole-comment', onglet: 'candidats', stat: 'boussole', titre: 'Comment marche le test ?' },
  { re: /^\/boussole\/autre$/, nom: 'boussole-autre', onglet: 'candidats', stat: 'boussole', garderPosition: true, titre: 'Voir un autre candidat' },
  { re: /^\/boussole\/detail\/([^/]+)$/, nom: 'boussole-detail', onglet: 'candidats', stat: 'boussole', titre: 'Détail de vos réponses' },
  { re: /^\/echiquier$/, nom: 'echiquier', onglet: 'candidats', stat: 'echiquier', titre: 'Échiquier politique' },
  { re: /^\/casseroles$/, nom: 'casseroles', onglet: 'candidats', stat: 'candidats', titre: 'Casseroles' },
  { re: /^\/quiz$/, nom: 'quiz', onglet: 'candidats', stat: 'quiz', titre: 'Quiz' },
  { re: /^\/quiz\/semaine\/([^/]+)$/, nom: 'quiz-semaine', onglet: 'candidats', stat: 'quiz', titre: 'Le quiz de la semaine' },
  { re: /^\/quiz\/libre(?:\/([^/]+))?$/, nom: 'quiz-libre', onglet: 'candidats', stat: 'quiz', titre: 'Quiz libre' },
  { re: /^\/candidat\/([^/]+)(?:\/(promesses|casseroles|parcours)(?:\/([^/]+))?)?$/, nom: 'candidat', onglet: 'candidats', sous: true, stat: 'fiche',
    groupe: (id) => `candidat:${id}`, titre: 'Candidat' },
  { re: /^\/mes-candidats$/, nom: 'mes-candidats', onglet: 'candidats', stat: 'mes_candidats', titre: 'Mes candidats' },
  // Écrans ouverts depuis l'accueil.
  { re: /^\/agenda$/, nom: 'agenda', onglet: 'accueil', stat: 'calendrier', titre: 'Calendrier de la campagne' },
  { re: /^\/lexique$/, nom: 'lexique', onglet: 'accueil', stat: 'lexique', titre: 'Lexique' },
  { re: /^\/notifications$/, nom: 'notifications', onglet: 'accueil', stat: 'reglages', titre: 'Notifications et réglages' },
  // Un article monde allume l'onglet Monde (js/article.js le précise une fois l'article lu).
  { re: /^\/article\/([^/]+)$/, nom: 'article', onglet: 'accueil', stat: 'article', titre: 'Article' },
  { re: /^\/dossier\/([^/]+)$/, nom: 'dossier', onglet: 'monde', stat: 'dossier', titre: 'Fiche' },
]);

/** La route d'un chemin (`/monde/europe`) : `{ route, params }`, ou null (page inconnue). */
export function trouverRoute(chemin) {
  for (const route of ROUTES) {
    const m = route.re.exec(chemin);
    if (m) return { route, params: m.slice(1) };
  }
  return null;
}

/** Onglet des statistiques anonymes pour une route et ses paramètres. */
export function statDe(route, params = []) {
  return typeof route.stat === 'function' ? route.stat(...params) : route.stat;
}

/** Chemin de l'adresse (`#/monde/europe` → `/monde/europe`, vide → `/`). */
export function cheminDe(hash) {
  let c = String(hash || '').replace(/^#/, '');
  try { c = decodeURIComponent(c); } catch { /* adresse mal encodée : gardée telle quelle */ }
  return c || '/';
}

/** L'onglet déjà ouvert est-il celui de ce lien ? (`#/` et une adresse vide reviennent au même). */
export function memeOnglet(hash, href) {
  const norme = (x) => (x === '' || x === '#' || x === '#/' ? '#/' : x);
  return norme(String(hash || '')) === norme(href);
}
