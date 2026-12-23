# Isoloir — site web (iPhone et tout navigateur)

Site statique pour les personnes qui ne peuvent pas installer l'APK. Il lit les mêmes données publiques que l'app
(`Thot-boomerang/actu-editions`, format `docs/contrat-editions.md`), sans jeton, sans compte. Notifications facultatives (Web Push, voir plus bas).

- HTML, CSS et JavaScript simples (modules ES) : pas de npm, pas d'étape de build.
- Seule dépendance externe : Leaflet 1.9.4 (unpkg, `integrity` SRI), chargé uniquement sur les fiches pays / conflits,
  avec les tuiles OpenStreetMap France (`osmfr`, noms en français ; conditions : site public, sans but lucratif, trafic
  modéré, attribution visible avec lien vers osm.org/copyright — voir `js/carte.js`).
- Polices Inter et Bricolage Grotesque en woff2, réduites aux caractères latins (licence OFL dans `polices/`).
- Lecture hors ligne : `sw.js` garde le site et les dernières données lues (2 éditions au plus).

## Adresse des données

Une seule constante : `SOURCE_DONNEES` dans `js/config.js`.
Test local avec les exemples du dépôt : depuis la racine du dépôt de code,
`python3 -m http.server 8000`, puis `http://localhost:8000/web/?exemples`.
`?aide` (en local seulement) force l'affichage du conseil « Partager → Sur l'écran d'accueil ».

## Navigation

**Ordinateur (v40, 1000 px et plus)** : `#lateral` (index.html) devient une barre à gauche avec les onglets et les raccourcis
(`RACCOURCIS`, js/navigation.js) ; styles à la fin de `css/site.css`, sous `body.site`. Règles : docs/design.md.

Barre du bas à 5 onglets, comme l'app 1.12 (lot 44) : **Accueil** `#/`, **Candidats** `#/candidats`, **Monde** `#/monde`,
**L'essentiel** `#/essentiel`, **Debunk** `#/verifications` (« Vrai/Faux » jusqu'au lot 47 ; la statistique garde l'id `verifications`). Onglets, routes et anciennes adresses : `js/navigation.js`
(sans dépendance ; `js/app.js` n'y ajoute que la vue de chaque route). Icônes au trait de l'app (`accueil`, `candidats`,
`monde`, `essentiel`, `verif` dans `js/outils.js`, trait 1,8). Les 5 libellés tiennent jusqu'à 320 px de large.
- Accueil (3 blocs depuis le lot 47, comme l'app 1.15) : le test « Quel candidat est le plus proche de vous ? » en haut
  (en bas une fois fait, avec « Revoir mes résultats » / « Refaire le test »), les 3 infos du jour (titres de L'essentiel,
  « Voir plus » → `#/essentiel`), un Debunk (« Voir plus » → `#/verifications`). Le reste est ailleurs : compte à rebours en
  tête de L'essentiel ; Comparer, quiz, Mes candidats dans Candidats ; notifications par la cloche de l'en-tête.
- Candidats : recherche, Comparer et le test, échiquier, Mes candidats, quiz, **sondages** (moyenne, vers `#/sondages`,
  comme dans l'app ; avant le lot 44, sur l'accueil), casseroles, la liste.
- Monde : `#/monde` (Tout), `#/monde/<continent>` (`europe`, `moyen-orient`, `afrique`, `ameriques`, `asie`, `monde`), `#/monde/positif`.
- L'essentiel : le brief de la dernière édition déplié, puis **L'actu en détail** (articles de la présidentielle, filtres par
  rubrique). `#/actu` ouvre cette page à la section L'actu en détail (statistique `actu`). L'archive des éditions de l'app n'existe pas sur le site.
- Écrans de détail : la barre reste visible, avec l'onglet d'où l'on vient dans l'app (sondages, comparateur, boussole,
  échiquier, casseroles, quiz, fiche candidat, Mes candidats → Candidats ; calendrier, lexique, réglages, article → Accueil ;
  article monde, fiche pays → Monde ; vérification → Debunk).
- **Anciennes adresses** (site à 3 onglets, jusqu'à la v19) : `#/presidentielle` → `#/`, `#/geopolitique` → `#/monde`,
  `#/geopolitique/<x>` → `#/monde/<x>`, par `location.replace` (pas d'entrée de plus dans l'historique : le retour les saute).
  `#/`, `#/candidats`, `#/actu`, `#/verifications`, les liens partagés et ceux des notifications n'ont pas changé.
- Tests : `tests/navigation.html` (onglets, routes, redirections, statistiques, contenu de chaque onglet, puis le site dans
  un cadre de 375 et 320 px : redirections, libellés non coupés, pastille « Nouveau »).

Autres adresses : `#/sondages`, `#/guide-sondages`, `#/comparateur` (entrée : six tuiles de grands thèmes, et le duel), `#/echiquier`, `#/casseroles` (tri par ordre alphabétique ou par nombre d'affaires),
`#/candidat/<id>` (Résumé), `#/candidat/<id>/promesses[/<thème>]` (thème : `international`, `economie-emploi`, `services-publics`,
`securite`, `ecologie`, `autres`), `#/candidat/<id>/casseroles`, `#/candidat/<id>/parcours`, `#/dossier/<id>`, `#/article/<id>`,
`#/agenda`, `#/mes-candidats`, `#/lexique`, `#/verifications` (onglet Vrai/Faux), `#/verification/<id>` (lots 37 et 43, plus bas).
Quiz « Qui propose quoi ? » : `#/quiz` (quiz de la semaine, quiz libre avec filtre par grand thème, quiz précédents),
`#/quiz/semaine/<AAAA-MM-JJ>`, `#/quiz/libre[/<thème>]`. Sans `quiz/index.json`, les entrées disent « Le quiz arrive bientôt ».
Scores, réponses et série en cours restent dans le navigateur (`localStorage`, clés `actu.quiz.*`).
Comparer : `#/comparateur/<thème>` (même thèmes que ci-dessus, barre de candidats fixe, 2 à 4 candidats choisis),
`#/comparateur/tout` (toutes les questions), `#/comparateur/duel[/<id A>[/<id B>]]` (deux candidats côte à côte, bilan en tête).
Le test « Quel candidat est le plus proche de vous ? » (ex-boussole, refait au lot 47 comme l'app 1.15) : `#/boussole`.
Test rapide (questions `boussole`), puis « Affiner avec N questions de plus » (`boussole_approfondi`) ; aide « ? » (`aide`,
sinon les mots du glossaire repérés) ; top 4 (avec les ex æquo du 4e), « Voir tous les candidats » (« d'accord sur N questions ») ;
« Partager mes résultats » (`js/partage-test.js` : image 1080 × 1080 dessinée dans le navigateur, feuille de partage, sinon
téléchargement + copie du texte ; rien n'est envoyé) ; carte des notifications (jamais activées sans toucher) ; résultats gardés
(`localStorage`). **Profil politique du lecteur** en tête du résultat (`js/profil-calcul.js`, sans dépendance) : 4 jauges
calculées sur les seules réponses du lecteur (`options[].axes`), nom du profil le plus proche dans `candidats/profils.json`
seulement si les 4 axes ont chacun 4 réponses (sinon « Profil incomplet… », et pas de profil dans le partage),
familles proches, « Comment c'est calculé ? » ; nom du profil dans l'image et le texte partagés. Sans `profils.json` ou sans
`axes` (données d'avant le lot 45), pas de bloc profil. Essai local : `?essai` (sur localhost seulement) lit
`tests/donnees/comparateur-essai.json` et `tests/donnees/profils-essai.json`, fabriqués (non commités) par
`python3 tests/donnees/fabriquer-essai.py <vrai comparateur.json> <glossaire.json>` depuis `web/`. Le calcul suit `docs/contrat-editions.md` (section boussole) et vit à part, dans
`js/boussole-calcul.js` (aucune dépendance) ; ses tests s'ouvrent dans le navigateur : `tests/boussole.html` (avec ceux de l'image des articles)
(serveur local, puis lire le bilan en haut de page). Les réponses restent dans le navigateur (`localStorage`, clé `actu.boussole`).
Détail des convergences et divergences (lot 43, contrat du 18/12/2026) : bouton « Voir tout le détail » sur chacune des 3 cartes →
`#/boussole/detail/<id>` (3 groupes, étiquettes D'accord / Proche / Plutôt éloigné / Opposé, « Sans position connue » avec la raison,
« Important pour moi », source ; tri : importantes, puis ordre des grands thèmes) ; « Comparer mes réponses avec un autre candidat »
→ `#/boussole/autre` (comparés par ordre alphabétique, sans pourcentage). Calcul : `detail`, `etiquetteAccord`, `choixAutreCandidat`
dans `js/boussole-calcul.js`. Le retour au résultat retrouve la même hauteur et les repliés ouverts.
Recherche des candidats (lot 43) : champ tout en haut de `#/candidats` ; dès la première lettre, seuls les résultats s'affichent
(accents, majuscules, tirets ignorés ; prénom, nom, nom court, parti ; noms d'abord), croix et « Effacer la recherche » pour vider
(`filtrerCandidats` dans `js/outils.js`, même règle que l'app 1.12).
Candidatures liées (lot 49, contrat du 19/12/2026, `candidatures_liees` de `candidats/index.json`, par exemple Le Pen et
Bardella) : `js/liees.js` (sans dépendance) lit les groupes (ignorés s'ils ont moins de 2 membres non retirés). Bandeau
« Un seul des deux sera candidat » en haut de la fiche de chaque membre ; dans la liste et la recherche, le remplaçant
possible juste après son titulaire, avec la mention ; dans le test, le groupe compte pour un seul candidat (`regrouper` dans
`js/boussole-calcul.js`, même règle que l'app : titulaire s'il est comparé, sinon le premier membre comparé ; M compté une fois),
nommé par `libelle` dans le top 4, le classement, le détail (« Calculé sur les positions de… ») et le partage.

Articles gardés (contrat, « `fil.json` ») : L'actu en détail (et ses filtres de rubrique), Monde (Tout et
chaque continent, compteurs compris) et Positif montrent les 10 articles les plus récents de chaque onglet sur 30 jours,
lus dans `fil.json` (`js/donnees.js`, `articlesOnglet`) ; sans ce fichier, ceux de la dernière édition. L'essentiel,
les titres du moment et les notifications restent ceux de la dernière édition. `#/article/<id>` cherche dans la dernière
édition, puis dans le fil, puis dans les éditions récentes. Chaque carte porte sa date (« Aujourd'hui · 19 h 40 »,
« Hier · 8 h 15 », « Mar. 15 déc. ») ; l'en-tête montre la date du jour et « mis à jour à 11 h 55 ».
Tests : `tests/fil.html`.

Photos : seules les adresses `raw.githubusercontent.com/…/photos/…` (dépôt des éditions) et Wikimedia sont affichées.

Image des articles monde (contrat, « Image d'un article ») : `js/image-article.js`, sous le titre des cartes d'articles
de Monde (onglets par continent et Positif) et en haut de l'article. Photo (copie `raw.githubusercontent.com/…/images/…jpg`
seulement ; légende, puis « crédit · licence », en lien vers la page Commons sur l'article), carte fixe avec un point
(`type: "carte"`), sinon carte du premier dossier lié ; une photo qui ne charge pas est remplacée par cette carte.
Les cartes Leaflet sont partagées avec les fiches dans `js/carte.js` et ne se dessinent qu'à l'approche de l'écran.
Le service worker garde les photos des candidats et les images d'articles (cache `actu-images`, 150 au plus).
Tests : `tests/boussole.html` (section « Image des articles monde »).

## Grand format

L'article long de la semaine (contrat et `docs/design.md`, « Grand format ») : `js/grand-format.js`, données lues et vérifiées
dans `js/donnees.js` (`grandsFormatsLus`, `grandFormat`). Tout est facultatif : sans `grands-formats/index.json`, ni sous-onglet ni carte.
- `#/grand-format` : sous-onglet de L'essentiel, les 10 derniers en grandes cartes ; `#/grand-format/<id>` : la lecture.
- Accueil : carte sous le premier bloc, 7 jours, jusqu'à l'ouverture de l'article (`actu.grandformat.lus` dans le navigateur).
- Un bloc inconnu, vide, ou une image hors du dossier `images/` du dépôt est ignoré. Une image du texte qui ne charge pas garde sa place.
- `js/loupe.js` : image en grand (deux doigts, double toucher, molette, touches `+` `-` `0`).
- Statistiques : liste `essentiel`, lecture `article` avec l'id dans `articles`.
- Tests : `tests/grand-format.html`. Exemple en local : `?exemples#/grand-format`.

## Mettre en story (23/12/2026)

Sur un article et un grand format, « Partager » (`js/partager.js`) ouvre un menu : « Envoyer le lien » et « Mettre en story ».
Fiches, dossiers et debunks gardent le partage direct. Règles : contrat, « Mettre en story » ; mesures : `docs/design.md`,
« Story d'un article ».

- `js/story.js` : contenu (sources, crédit, mention « Photo d'illustration »), mise en page du texte, dessin 1080 × 1920
  (photo, sinon candidats cités, sinon logo), aperçu. JPEG, fabriqué sur l'appareil ; rien n'est envoyé ni compté.
- `js/image-partage.js` : outils communs avec l'image du test (`js/partage-test.js`) : polices, chargement des images en CORS
  (6 s au plus), lignes, portraits, feuille de partage, téléchargement.
- L'aperçu montre le canvas lui-même : la CSP (`img-src`) n'accepte pas les adresses `blob:`.
- Le lien est copié au toucher de « Mettre en story » ; le bouton de partage n'est actif qu'une fois l'image prête (iOS).
- Tests : `tests/story.html`.

## Calendrier, Mes candidats, mots expliqués, Vrai ou faux, Écouter, Partager (lot 37)

Données (contrat : `agenda.json`, `glossaire.json`, `verifications.json`) lues par `js/donnees.js` (`agendaLu`,
`glossaireLu`, `verificationsLues` : jamais d'erreur, `null` si le fichier manque). **Fichier absent : la partie est cachée**
(pas de compte à rebours ni de carte Vrai ou faux sur l'accueil, rien de souligné) et sa page dit « arrive bientôt ».
Les trois fichiers sont lus au repos après le premier affichage, puis gardés par le service worker comme les autres données.

- Calendrier : `#/agenda` (`js/agenda.js`). Carte « J-xx avant le premier tour » en tête de L'essentiel (heure de Paris ;
  « date prévue, pas encore officielle » si `statut: "prevu"` ; puis le second tour ; rien après). À venir par mois,
  Passé replié ; une date au mois s'affiche « février 2027 » et compte comme à venir pendant ce mois.
- Mes candidats : étoile sur la fiche et sur chaque bulle de la liste (`js/suivi.js`). `#/mes-candidats` montre, pour chaque
  candidat suivi, ce qui est nouveau depuis la dernière visite de cette page (articles, sondages, vérifications, rendez-vous
  à venir, fiche mise à jour). La première visite sert de point de départ ; un fichier non lu ne crée pas de fausse alerte.
  Stockage local seulement (`actu.suivis`, `actu.suivis.vu`), jamais envoyé. Dans `#/notifications`, l'interrupteur
  « Mes candidats suivis » (`actu.notifications.suivis`) reste local : le Worker ne reçoit pas la liste.
- Mots expliqués : `js/glossaire.js` souligne en pointillé la première occurrence de chaque terme sur la page (L'essentiel,
  article, fiche, dossier, vérification), jamais dans un titre, un lien, un bouton, une source ni entre guillemets.
  Accents, casse et espaces insécables ignorés ; mots entiers ; variante la plus longue d'abord. Toucher ou Entrée : petite
  fenêtre (définition, exemple, lien vers le lexique), fermée par un toucher ailleurs, Échap ou en changeant de page.
  Lexique par thème : `#/lexique`.
- Vrai ou faux ? : `#/verifications`, `#/verification/<id>` (`js/verifications.js`) ; carte sur L'essentiel (la plus récente),
  trois dernières sur la fiche du candidat. Six verdicts, chacun avec une icône et une couleur lisible.
  **Lot 43 (comme l'app 1.12)** : onglet « Vrai/Faux » de la barre du bas (5e onglet depuis le lot 44).
  Déclarations et rumeurs (`genre` absent = déclaration, `rubrique` absente = présidentielle, genre inconnu ou texte manquant : ignorée).
  Filtres Tout / Rumeurs / Déclarations / Présidentielle / Monde avec leur nombre ; carte : genre (et « Monde »), date, verdict en tampon,
  affirmation (ou citation et auteur), `en_bref`. Détail d'une rumeur : ce qui circule, où (`circule_sur`), repérée le (`vue_le`),
  candidat visé, verdict, faits, sources (jamais de lien vers la publication d'origine). Pastille « Nouveau » sur l'onglet tant que
  la plus récente n'a pas été vue (`actu.vraifaux.vu`, navigateur seulement). « Mes candidats » : « Une rumeur à son sujet vérifiée ».
- Écouter (`js/ecouter.js`) : sur L'essentiel et chaque article, `speechSynthesis` en français (bouton caché sans voix
  française). Pause / Reprendre, Arrêter, réglage de la voix et de la vitesse (`actu.ecoute`). Le texte est découpé en
  phrases toutes mises en file dans le toucher (exigence de Safari iOS) ; la lecture s'arrête en quittant la page.
- Partager (`js/partager.js`) : article, fiche, dossier, vérification. `navigator.share` (titre, lien
  `ADRESSE_SITE#/<type>/<id>` de `js/config.js`, « via Isoloir »), sinon copie du lien et « Lien copié ».
- Tests : `tests/nouveautes.html` (rumeurs, onglet Vrai/Faux, recherche des candidats, lecture et absence des fichiers, compte à rebours, détection du nouveau, repérage du
  glossaire, fenêtre de définition, liens de partage, texte lu).

## Page « Installer Isoloir » (lot 30, 3 versions depuis le lot 47)

**Navigateurs intégrés** (lot 47b) : ouverte depuis Messenger, Instagram, Facebook, Snapchat ou TikTok (agent utilisateur,
`navigateurIntegre` dans `js/plateforme.js`), la page montre d'abord, en grand, « Ouvrez cette page dans Safari / Chrome »,
le geste (`gesteSortie` : précis seulement pour Facebook et Instagram, d'après leur aide officielle consultée le 18/12/2026 ;
sinon copier le lien) et « Copier le lien ». `?integre=messenger|instagram|facebook|snapchat|tiktok|autre` (avec `?pour=`) le
simule. Sur le site, un bandeau discret (`#bandeau-integre`, `js/app.js`) renvoie à cette page.

**Isoloir existe en 3 versions**, présentées en haut de la page, toujours toutes les trois : **Android** (« Télécharger l’app »,
le dernier APK), **iPhone** (« Ajouter à l’écran d’accueil », ouvre les étapes Safari) et **Web** (« Ouvrir Isoloir dans le
navigateur », vers le site, pour ordinateur, tablette et tout téléphone). La version de l’appareil passe en premier, bordée et
marquée « Pour cet appareil » (`ordreVersions` dans `js/plateforme.js` ; ordinateur : Web, Android, iPhone). Sur ordinateur, le
QR code « Sur ton téléphone, scanne ce code » est à droite des 3 versions ; sur téléphone, il passe en bas
(« Pour un autre téléphone, visez ce code »). `?pour=android|iphone|web` montre la page comme sur un autre appareil.

`installer/index.html`, adresse courte : `…/isoloir/installer` (GitHub Pages ajoute le « / » final).
Pensée pour être projetée en classe : sur ordinateur, un grand QR code vers la page elle-même (dessiné par `js/qr.js`,
sans dépendance) et les deux marches à suivre côte à côte. Sur téléphone, elle reconnaît Android ou iPhone (`js/plateforme.js`)
et ne montre que la bonne marche à suivre (l'autre est à un toucher, « Les étapes pour : Android / iPhone »).
Android : bouton « Télécharger l'app » vers le fichier `isoloir-<version>.apk` de la dernière release (API GitHub,
`API_DERNIERE_APK` dans `js/config.js` ; sans réponse, le bouton mène à la page de la release), 3 étapes illustrées.
iPhone : Partager → Sur l'écran d'accueil, puis ouvrir Isoloir et activer les notifications. Ouverte depuis l'écran d'accueil,
la page renvoie au site.

**Aperçu du lien** (WhatsApp, SMS, Messenger…) : balises Open Graph et Twitter dans `index.html` et `installer/index.html`
(titre « Isoloir · la présidentielle 2027 et le monde, expliqués simplement », description « Gratuit, sur Android, iPhone et
le web. Sans pub, sans compte. »), image `icones/apercu.png` (1200 × 630, adresse absolue sur le site publié). Source :
`icones/apercu.svg` ; pour la refaire, depuis `web/` :
`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 --screenshot=icones/apercu.png "file://$PWD/icones/apercu.svg"`.
Les messageries gardent l’aperçu en cache : après un changement, il peut falloir du temps (ou un lien avec `?v=2`).

**Inviter des amis** (lot 47) : carte de `#/notifications` (« Notifications et réglages »), qui partage le lien
`ADRESSE_INSTALLER` (`js/config.js`) avec un texte qui présente les 3 versions (`donneesInvitation` dans `js/partager.js`) ;
sans feuille de partage, le texte et le lien sont copiés (« Texte et lien copiés »).
**Sur ordinateur** (ni téléphone ni tablette reconnus, hors écran d’accueil), une petite ligne grise en bas de chaque page,
« Version web · aussi sur Android et iPhone », mène à la page d’installation (`mentionVersionWeb` dans `js/installation.js`).

## Notifications (Web Push, lot 30)

- Une constante : `ADRESSE_NOTIFICATIONS` dans `js/config.js`, l'adresse du Cloudflare Worker (dossier `push/` du dépôt de code).
  **Vide : tout reste caché** (cloche de l'en-tête, carte de l'accueil, réglages). Worker hors `*.workers.dev` : ajouter son
  adresse à `connect-src` dans `index.html`.
- Réglages : `#/notifications` (cloche en haut à droite des en-têtes). Carte discrète sur L'essentiel tant que ce n'est pas
  activé, masquable (`actu.notifications.carteMasquee`).
- La demande d'autorisation ne part qu'au clic sur « Activer les notifications ». Chaque changement (créneaux 0655, 1155, 1955 ;
  « Seulement la plus importante » ; quiz du dimanche) est envoyé au Worker (`POST /abonnement`) et n'est gardé que si le
  Worker l'a reçu. « Tout couper » : `POST /desabonnement`, puis `unsubscribe()`.
- iPhone hors écran d'accueil : pas de bouton (Apple ne le permet pas), les étapes pour ajouter le site à l'écran d'accueil.
- `sw.js` : `push` (titre, texte, icône, petite icône `icones/badge-96.png`, `tag`), `notificationclick` (ouvre ou montre le site
  sur `url`, seulement une page du site), `pushsubscriptionchange` (réabonnement avec les réglages gardés dans le cache
  `actu-reglages`).
- Réglages : l'écran s'appelle « Notifications et réglages » (interrupteur des statistiques anonymes en bas).
- Tests : `tests/installation.html` (détection du téléphone, QR code relu par le décodeur du navigateur, dernier APK,
  préférences envoyées à un faux Worker).

## Statistiques anonymes (lot 40)

Contrat : `docs/contrat-editions.md`, « Statistiques anonymes ». Module `js/stats.js`, sans cookie ni identifiant.
- Chaque écran ouvert est compté dans `localStorage` (`actu.stats`) sous un onglet de la liste fermée du contrat
  (`stat` de chaque route dans `js/navigation.js` ; `#/` = `accueil`, `#/essentiel` = `essentiel`, `#/monde…` = `monde` (`positif` pour Positif), `#/casseroles` = `candidats`, `#/guide-sondages` = `sondages`,
  `#/notifications` = `reglages`, page d'installation = `installer`).
- Jours à l'heure de Paris. Au premier écran d'un nouveau jour (ou à l'ouverture), le bilan de la veille part vers
  `POST ADRESSE_NOTIFICATIONS/stat` (`source: "site"`, `version` = `VERSION_SITE` de `js/config.js`, égale à `VERSION` de `sw.js`).
  `jours_semaine` dans le bilan du premier jour d'usage d'une semaine, si la semaine précédente a servi ; `premiere_fois`
  au tout premier bilan d'un navigateur (pas pour un navigateur déjà venu avant ce lot).
- Depuis la v21 (lot 47) : `ouvertures`, le nombre de connexions du jour : chargement de la page, ou retour sur l'onglet resté
  caché au moins 30 minutes (`regleConnexions`, `suivreConnexions` ; l'écran revu compte aussi comme une ouverture d'écran) ;
  `jours_mois` dans le bilan du premier jour d'usage d'un mois, si le mois précédent a servi (jours d'usage de ce mois, 1 à 31).
  Un jour commencé avant la v21 part sans `ouvertures` ; le premier `jours_mois` (janvier 2027) ne compte que les jours de
  décembre depuis la v21.
- Échec réseau ou serveur indisponible : le bilan attend (7 jours au plus). Refus du serveur (400) : abandonné.
- Interrupteur « Statistiques anonymes » dans `#/notifications` (« Notifications et réglages ») : coupé (`actu.stats.coupe`),
  rien n'est compté ni envoyé, compteurs effacés. `ADRESSE_NOTIFICATIONS` vide : rien n'est compté.
- Rien ne part d'un site servi en `http://` (test local) : seulement du site publié en https.
- Tests : `tests/stats.html`.

## Publier sur GitHub Pages

Copier **le contenu** de ce dossier `web/` (pas `README.md`, facultatif) à la racine de la branche publiée,
dans le dépôt public de données ou dans un dépôt public dédié :
`index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `polices/`, `icones/`, `installer/`.
`sw.js` doit rester à côté d'`index.html` (il ne gère que son dossier).
Dans le dépôt : Settings → Pages → Source « Deploy from a branch », branche et dossier choisis, puis « Enforce HTTPS ».

Après une mise à jour du site, changer `VERSION` dans `sw.js` (et `VERSION_SITE` dans `js/config.js`, même valeur) si la liste `SITE` a changé
(sinon le service worker prend de toute façon la version réseau quand il y a du réseau).
