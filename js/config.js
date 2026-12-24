// Adresse des données : la seule constante à changer si le dépôt de données déménage.
// Dépôt public, lu sans jeton (CORS ouvert). Format : docs/contrat-editions.md.
export const SOURCE_DONNEES = 'https://raw.githubusercontent.com/Thot-boomerang/actu-editions/main/';

// Repli pour les tests locaux seulement (site servi depuis la racine du dépôt de code) :
// http://localhost:8000/web/?exemples lit ../docs/exemples/. Ignoré hors de localhost.
export const REPLI_EXEMPLES = '../docs/exemples/';

// Notifications du site (Web Push) : adresse du Cloudflare Worker qui garde les abonnements et envoie les notifications
// (dossier push/ du dépôt de code), sans « / » final, par exemple 'https://isoloir-push.<compte>.workers.dev'.
// Vide : tout ce qui touche aux notifications reste caché sur le site (cloche, carte de l'accueil, réglages).
// Si le Worker n'est pas sur *.workers.dev, ajouter son adresse à « connect-src » dans index.html.
export const ADRESSE_NOTIFICATIONS = 'https://isoloir-push.isoloir-push.workers.dev';

// Dernière version de l'app Android (page « Installer Isoloir ») : release GitHub, fichier isoloir-<version>.apk.
// Sans réponse (limite de 60 appels par heure et par adresse IP), le bouton mène à la page de la dernière release.
export const API_DERNIERE_APK = 'https://api.github.com/repos/Thot-boomerang/actu-editions/releases/latest';

// Version du site, envoyée dans les statistiques anonymes (contrat, « Statistiques anonymes »).
// Toujours la même valeur que VERSION dans sw.js (vérifié par tests/stats.html) : changer les deux ensemble.
export const VERSION_SITE = 'v45';

// Adresse publique du site : les liens partagés pointent ici (contrat, « Partager »), lisibles sur tous les téléphones.
export const ADRESSE_SITE = 'https://thot-boomerang.github.io/isoloir/';

// L'hebdo en PDF (redaction/journal/), un numéro par semaine : toujours la même adresse.
export const ADRESSE_JOURNAL = 'https://github.com/Thot-boomerang/actu-editions/releases/download/journal/isoloir-journal.pdf';

// Page d'installation (les 3 versions : Android, iPhone, Web) : le lien envoyé par « Inviter des amis ».
export const ADRESSE_INSTALLER = `${ADRESSE_SITE}installer`;
