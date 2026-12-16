# Isoloir — site web (iPhone et tout navigateur)

Site statique pour les personnes qui ne peuvent pas installer l'APK. Il lit les mêmes données publiques que l'app
(`Thot-boomerang/actu-editions`, format `docs/contrat-editions.md`), sans jeton, sans compte, sans notification.

- HTML, CSS et JavaScript simples (modules ES) : pas de npm, pas d'étape de build.
- Seule dépendance externe : Leaflet 1.9.4 (unpkg, `integrity` SRI), chargé uniquement sur les fiches pays / conflits,
  avec les tuiles OpenStreetMap.
- Polices Inter et Bricolage Grotesque en woff2, réduites aux caractères latins (licence OFL dans `polices/`).
- Lecture hors ligne : `sw.js` garde le site et les dernières données lues (2 éditions au plus).

## Adresse des données

Une seule constante : `SOURCE_DONNEES` dans `js/config.js`.
Test local avec les exemples du dépôt : depuis la racine du dépôt de code,
`python3 -m http.server 8000`, puis `http://localhost:8000/web/?exemples`.
`?aide` (en local seulement) force l'affichage du conseil « Partager → Sur l'écran d'accueil ».

## Navigation

`#/` (Présidentielle · L'essentiel), `#/candidats`, `#/actu`, `#/geopolitique` (Europe), `#/geopolitique/<continent>`
(`moyen-orient`, `afrique`, `ameriques`, `asie`, `monde`, `positif`), `#/sondages`, `#/guide-sondages`, `#/comparateur` (entrée : six tuiles de grands thèmes, et le duel), `#/echiquier`, `#/casseroles` (tri par ordre alphabétique ou par nombre d'affaires),
`#/candidat/<id>` (Résumé), `#/candidat/<id>/promesses[/<thème>]` (thème : `international`, `economie-emploi`, `services-publics`,
`securite`, `ecologie`, `autres`), `#/candidat/<id>/casseroles`, `#/candidat/<id>/parcours`, `#/dossier/<id>`, `#/article/<id>`.
Quiz « Qui propose quoi ? » : `#/quiz` (quiz de la semaine, quiz libre avec filtre par grand thème, quiz précédents),
`#/quiz/semaine/<AAAA-MM-JJ>`, `#/quiz/libre[/<thème>]`. Sans `quiz/index.json`, les entrées disent « Le quiz arrive bientôt ».
Scores, réponses et série en cours restent dans le navigateur (`localStorage`, clés `actu.quiz.*`).
Comparer : `#/comparateur/<thème>` (même thèmes que ci-dessus, barre de candidats fixe, 2 à 4 candidats choisis),
`#/comparateur/tout` (toutes les questions), `#/comparateur/duel[/<id A>[/<id B>]]` (deux candidats côte à côte, bilan en tête).
Boussole des programmes : `#/boussole`. Le calcul suit `docs/contrat-editions.md` (section boussole) et vit à part, dans
`js/boussole-calcul.js` (aucune dépendance) ; ses tests s'ouvrent dans le navigateur : `tests/boussole.html` (avec ceux de l'image des articles)
(serveur local, puis lire le bilan en haut de page). Les réponses restent dans le navigateur (`localStorage`, clé `actu.boussole`).

Photos : seules les adresses `raw.githubusercontent.com/…/photos/…` (dépôt des éditions) et Wikimedia sont affichées.

Image des articles monde (contrat, « Image d'un article ») : `js/image-article.js`, sous le titre des cartes d'articles
de Géopolitique (onglets par continent et Positif) et en haut de l'article. Photo (copie `raw.githubusercontent.com/…/images/…jpg`
seulement ; légende, puis « crédit · licence », en lien vers la page Commons sur l'article), carte fixe avec un point
(`type: "carte"`), sinon carte du premier dossier lié ; une photo qui ne charge pas est remplacée par cette carte.
Les cartes Leaflet sont partagées avec les fiches dans `js/carte.js` et ne se dessinent qu'à l'approche de l'écran.
Le service worker garde les photos des candidats et les images d'articles (cache `actu-images`, 150 au plus).
Tests : `tests/boussole.html` (section « Image des articles monde »).

## Publier sur GitHub Pages

Copier **le contenu** de ce dossier `web/` (pas `README.md`, facultatif) à la racine de la branche publiée,
dans le dépôt public de données ou dans un dépôt public dédié :
`index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `polices/`, `icones/`.
`sw.js` doit rester à côté d'`index.html` (il ne gère que son dossier).
Dans le dépôt : Settings → Pages → Source « Deploy from a branch », branche et dossier choisis, puis « Enforce HTTPS ».

Après une mise à jour du site, changer `VERSION` dans `sw.js` si la liste `SITE` a changé
(sinon le service worker prend de toute façon la version réseau quand il y a du réseau).
