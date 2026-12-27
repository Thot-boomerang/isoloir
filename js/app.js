// Point d'entrée : navigation par l'adresse (#/…), barre des 5 onglets (comme l'app), bandeau hors ligne, service worker.
import { h, icone, idValide } from './outils.js';
import { etat, viderMemoire } from './donnees.js';
import { chargement, messageErreur } from './composants.js';
import { vueAccueil, vueCandidats, vueEssentiel } from './presidentielle.js';
import { ONGLETS, RACCOURCIS, redirection, trouverRoute, statDe, cheminDe, memeOnglet } from './navigation.js';
import { vueSondages, vueGuideSondages } from './sondages.js';
import { vueCandidat } from './candidat.js';
import { vueArticle } from './article.js';
import { vueGrandsFormats, vueGrandFormat, annoncerGrandFormat } from './grand-format.js';
import { vueGeopolitique, vueDossier } from './geopolitique.js';
import { vueEchiquier } from './echiquier.js';
import { vueComparateur, vueDuel } from './comparateur.js';
import { vueBoussole, vueDetailBoussole, vueAutreCandidat, vueCommentTest } from './boussole.js';
import { vueCasseroles } from './casseroles.js';
import { vueQuiz, vuePartie } from './quiz.js';
import { vueNotifications, prolongerNotifications } from './notifications.js';
import { vueAgenda } from './agenda.js';
import { vueLexique } from './glossaire.js';
import { vueVerifications, vueVerification } from './verifications.js';
import { vueMesCandidats } from './suivi.js';
import { compterEcran, envoyerPlusTard, noterAncienVisiteur, suivreConnexions } from './stats.js';
import { mentionVersionWeb } from './installation.js';
import { navigateurIntegreActuel, navigateurConseille } from './plateforme.js';
import * as donnees from './donnees.js';

// Heure de la visite précédente : sert au contour jaune des bulles (candidat cité depuis).
const ctx = { visitePrecedente: 0 };
try {
  ctx.visitePrecedente = Number(localStorage.getItem('actu.derniereVisite')) || 0;
  localStorage.setItem('actu.derniereVisite', String(Date.now()));
} catch { /* stockage indisponible */ }
// Statistiques anonymes : un navigateur déjà venu avant leur arrivée ne compte pas comme une première visite.
noterAncienVisiteur(ctx.visitePrecedente);
// Connexions (contrat, `ouvertures`) : une au chargement, une au retour sur l'onglet après 30 minutes (l'écran revu compte aussi).
let statCourante = 'accueil';
suivreConnexions(() => statCourante);

// Les vues de chaque route (js/navigation.js : routes, onglets, anciennes adresses).
const VUES = {
  accueil: () => vueAccueil(ctx),
  candidats: () => vueCandidats(ctx),
  monde: (id) => vueGeopolitique(id),
  essentiel: () => vueEssentiel(ctx),
  verifications: () => vueVerifications(),
  verification: (id) => vueVerification({ id }),
  sondages: () => vueSondages(),
  'guide-sondages': () => vueGuideSondages(),
  comparateur: () => vueComparateur(),
  duel: (a, b) => vueDuel(a, b),
  'comparateur-theme': (slug) => vueComparateur({ slug }),
  boussole: () => vueBoussole(),
  'boussole-autre': () => vueAutreCandidat(),
  'boussole-comment': () => vueCommentTest(),
  'boussole-detail': (id) => vueDetailBoussole(id),
  echiquier: () => vueEchiquier(),
  casseroles: () => vueCasseroles(),
  quiz: () => vueQuiz(),
  'quiz-semaine': (id) => vuePartie({ semaine: id }),
  'quiz-libre': (slug) => vuePartie({ slug }),
  candidat: (id, onglet, axe) => vueCandidat({ id, onglet, axe }),
  'mes-candidats': () => vueMesCandidats(),
  agenda: () => vueAgenda(),
  lexique: () => vueLexique(),
  notifications: () => vueNotifications(),
  article: (id) => vueArticle({ id }),
  'grands-formats': () => vueGrandsFormats(),
  'grand-format': (id) => vueGrandFormat({ id }),
  dossier: (id) => vueDossier({ id }),
};
// Titres d'onglet : la page garde le nom du site devant (« Isoloir · Monde »).
const TITRES_ONGLETS = new Set(['Présidentielle', 'Candidats', 'Monde', 'L’essentiel', 'Debunk']);

const vue = document.getElementById('vue');
const positions = new Map();
let routeCourante = null;
let routeAvant = null; // groupe de sous-onglets de l'écran précédent (null hors sous-onglets)
let jeton = 0;
let profondeur = -1;

// Barre d'onglets du bas.
const liensOnglets = {};
document.getElementById('onglets').replaceChildren(...ONGLETS.map((o) => {
  liensOnglets[o.id] = h('a', { class: 'onglet onglet-' + o.id, href: o.href },
    h('span', { class: 'onglet-icone' }, icone(o.icone, 22),
      o.id === 'vraifaux' ? h('span', { class: 'onglet-nouveau', hidden: true }, 'Nouveau') : null),
    h('span', { class: 'onglet-libelle' }, o.libelle));
  liensOnglets[o.id].addEventListener('click', (e) => {
    // Toucher l'onglet déjà ouvert remonte en haut de la page.
    if (memeOnglet(location.hash, o.href)) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  return liensOnglets[o.id];
}));

// Barre de gauche (ordinateur) : raccourcis vers les écrans ouverts depuis les onglets. Cachée sur téléphone (css/site.css).
const liensRaccourcis = [];
const zoneRaccourcis = document.getElementById('raccourcis');
if (zoneRaccourcis) {
  zoneRaccourcis.replaceChildren(...RACCOURCIS.map((g) => h('div', { class: 'raccourcis-groupe' },
    h('p', { class: 'raccourcis-titre' }, g.titre),
    g.liens.map((l) => {
      const a = h('a', { class: 'raccourci', href: l.href }, icone(l.icone, 18), h('span', null, l.libelle));
      liensRaccourcis.push([a, l.routes]);
      return a;
    }))));
}
function marquerRaccourci(nom) {
  for (const [a, routes] of liensRaccourcis) {
    if (routes.includes(nom)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

// Pastille « Nouveau » de l'onglet Debunk : la dernière vérification n'a pas encore été vue (localStorage).
async function majPastilleVraiFaux() {
  const verifs = await donnees.verificationsLues();
  const nouveau = donnees.aDuNouveauVraiFaux(verifs, donnees.derniereVerificationVue());
  const a = liensOnglets.vraifaux;
  a.querySelector('.onglet-nouveau').hidden = !nouveau;
  a.setAttribute('aria-label', nouveau ? 'Debunk, nouvelle vérification' : 'Debunk');
}
window.addEventListener('actu:vraifaux', () => { majPastilleVraiFaux(); });

function marquerOnglet(id) {
  for (const [cle, a] of Object.entries(liensOnglets)) {
    if (cle === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.body.dataset.onglet = id;
}

async function afficher() {
  const chemin = cheminDe(location.hash);
  // Ancienne adresse (site à 3 onglets) : remplacée par la nouvelle, sans entrée de plus dans l'historique.
  const nouvelle = redirection(chemin);
  if (nouvelle !== null) {
    location.replace('#' + nouvelle);
    return;
  }
  const yAvant = window.scrollY;
  const cheminQuitte = routeCourante;
  if (routeCourante !== null) positions.set(routeCourante, yAvant);
  routeCourante = chemin;
  // Profondeur de l'entrée d'historique : le bouton « retour » de l'app ne fait history.back()
  // que s'il reste une page du site derrière (sinon, lien partagé ouvert directement : on va à l'onglet).
  if (history.state && typeof history.state.p === 'number') profondeur = history.state.p;
  else { profondeur += 1; history.replaceState({ p: profondeur }, ''); }

  const trouvee = trouverRoute(chemin);
  const route = trouvee && trouvee.route;
  const params = trouvee ? trouvee.params : [];
  const n = ++jeton;
  marquerRaccourci(route ? route.nom : '');
  if (!route || params.some((x) => x !== undefined && x !== null && !idValide(x))) {
    marquerOnglet('accueil');
    vue.replaceChildren(messageErreur(new Error('absent')));
    return;
  }
  marquerOnglet(route.onglet);
  statCourante = statDe(route, params);
  compterEcran(statCourante, statCourante === 'article' ? params[0] : null); // article ou grand format : son id aussi
  const groupeQuitte = routeAvant;
  const groupe = route.sous ? (route.groupe ? route.groupe(...params) : route.onglet) : null;
  routeAvant = groupe;
  vue.replaceChildren(chargement());
  vue.setAttribute('aria-busy', 'true');
  try {
    const res = await VUES[route.nom](...params);
    if (n !== jeton) return;
    const noeud = res instanceof Node ? res : res.noeud;
    if (res.onglet) marquerOnglet(res.onglet);
    vue.replaceChildren(noeud);
    const titre = noeud.querySelector('h1');
    document.title = titre && !TITRES_ONGLETS.has(titre.textContent) ? `${titre.textContent} · Isoloir` : `Isoloir · ${route.titre}`;
    // Onglets et sous-onglets : on retrouve la position quittée (retour depuis un article).
    // Passage d'un sous-onglet à son voisin : la barre des sous-onglets reste en haut si on l'avait dépassée.
    let y = 0;
    if (route.sous) {
      const entete = noeud.querySelector('.entete, .entete-fiche');
      if (groupe && groupeQuitte === groupe && cheminQuitte !== chemin && entete) {
        // La barre du haut collante (fiche candidat) recouvre le haut : on s'arrête juste au-dessous.
        const barre = noeud.querySelector('.barre-retour');
        y = Math.min(yAvant, entete.getBoundingClientRect().bottom + window.scrollY - (barre ? barre.offsetHeight : 0));
      } else y = positions.get(chemin) || 0;
    } else if (route.garderPosition && cheminQuitte !== chemin) y = positions.get(chemin) || 0;
    else if (route.ancre) {
      // L'actu en détail : on arrive sur la section, juste sous l'en-tête (la position gardée gagne au retour d'un article).
      const cible = noeud.querySelector('#' + route.ancre);
      const barre = noeud.querySelector('.sous-onglets'); // barre collante : la section arrive dessous
      y = positions.get(chemin) || (cible ? Math.max(0, cible.getBoundingClientRect().top + window.scrollY - 8 - (barre ? barre.offsetHeight : 0)) : 0);
    }
    window.scrollTo(0, y);
  } catch (err) {
    if (n !== jeton) return;
    console.warn(err);
    vue.replaceChildren(messageErreur(err, () => { viderMemoire(); afficher(); }));
    window.scrollTo(0, 0);
  } finally {
    if (n === jeton) vue.removeAttribute('aria-busy');
  }
}

// Fenêtre « Grand format de la semaine » : à l'ouverture sur l'accueil, une fois par article. Jamais à la première visite,
// ni par-dessus un lien partagé ou une notification.
const RETOUR_MS = 30 * 60000;
function annoncer() {
  const surAccueil = () => statCourante === 'accueil' && document.visibilityState === 'visible';
  if (ctx.visitePrecedente && surAccueil()) annoncerGrandFormat(surAccueil).catch((e) => console.warn(e));
}
// Site gardé ouvert en arrière-plan (écran d'accueil du téléphone) : après une demi-heure, le retour vaut une ouverture.
let cacheDepuis = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { cacheDepuis = Date.now(); return; }
  if (cacheDepuis && Date.now() - cacheDepuis >= RETOUR_MS) { viderMemoire(); annoncer(); }
});

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', afficher);
afficher().then(() => {
  annoncer();
  // Calendrier, mots expliqués et Debunk lus une fois au calme : le service worker en garde une copie
  // pour la lecture hors ligne (fichiers absents : rien ne se passe).
  const auCalme = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  auCalme(() => { donnees.agendaLu(); donnees.glossaireLu(); majPastilleVraiFaux(); prolongerNotifications(); });
  envoyerPlusTard(); // bilans des jours précédents restés en attente (hors ligne)
});

// Bandeau hors ligne / données d'exemple.
const bandeau = document.getElementById('bandeau');
function majBandeau() {
  const horsLigne = etat.horsLigne || !navigator.onLine;
  bandeau.hidden = !(horsLigne || etat.exemples);
  bandeau.replaceChildren(...(horsLigne
    ? [icone('horsligne', 16), h('span', null, 'Hors ligne · dernière édition enregistrée')]
    : etat.exemples ? [h('span', null, 'Données d’exemple (test local)')] : []));
}
etat.ecouteurs.add(majBandeau);
// Retour du réseau : on oublie les copies lues hors ligne, la prochaine page relira les données à jour.
window.addEventListener('online', () => { etat.horsLigne = false; viderMemoire(); majBandeau(); envoyerPlusTard(); });
window.addEventListener('offline', majBandeau);
majBandeau();

// Ouvert dans le navigateur intégré d'une app (Messenger, Instagram, Facebook, Snapchat…) : il ne garde ni les résultats
// ni les notifications. Bandeau discret vers la page d'installation (masquable pour la visite).
(function bandeauIntegre(el) {
  const ni = navigateurIntegreActuel();
  if (!el || !ni) return;
  try { if (sessionStorage.getItem('actu.bandeauIntegre') === '0') return; } catch { /* rien */ }
  const nav = ni.os === 'ios' || ni.os === 'android' ? navigateurConseille(ni.os) : 'Safari ou Chrome';
  el.replaceChildren(icone('attention', 16),
    h('span', null, `Ouvre Isoloir dans ${nav} pour garder tes résultats. `, h('a', { href: 'installer/' }, 'Comment faire')),
    h('button', { type: 'button', class: 'btn-fermer', 'aria-label': 'Masquer ce conseil', onclick: () => {
      el.hidden = true;
      try { sessionStorage.setItem('actu.bandeauIntegre', '0'); } catch { /* rien */ }
    } }, icone('fermer', 16)));
  el.hidden = false;
  document.body.classList.add('avec-bandeau-integre');
}(document.getElementById('bandeau-integre')));

// Sur ordinateur : petite mention « Version web · aussi sur Android et iPhone », vers la page d'installation.
mentionVersionWeb(document.getElementById('mention-web'));

// Lecture hors ligne : le service worker garde le site et les dernières données lues.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker non installé', e));
  // Toucher une notification alors que le site est déjà ouvert : le service worker demande d'aller à l'article.
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type !== 'ouvrir' || typeof d.url !== 'string') return;
    try {
      const u = new URL(d.url, location.href);
      if (u.origin === location.origin) location.href = u.href;
    } catch { /* adresse invalide */ }
  });
}
