// Adresse des données : la seule constante à changer si le dépôt de données déménage.
// Dépôt public, lu sans jeton (CORS ouvert). Format : docs/contrat-editions.md.
export const SOURCE_DONNEES = 'https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/';

// Repli pour les tests locaux seulement (site servi depuis la racine du dépôt de code) :
// http://localhost:8000/web/?exemples lit ../docs/exemples/. Ignoré hors de localhost.
export const REPLI_EXEMPLES = '../docs/exemples/';
