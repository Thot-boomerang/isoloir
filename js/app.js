// Point d'entrée : navigation par l'adresse (#/…), barre d'onglets, bandeau hors ligne, service worker.
import { h, icone, idValide } from './outils.js';
import { etat, viderMemoire } from './donnees.js';
import { chargement, messageErreur } from './composants.js';
import { vuePresidentielle } from './presidentielle.js';
import { vueSondages, vueGuideSondages } from './sondages.js';
import { vueCandidat } from './candidat.js';
import { vueArticle } from './article.js';
import { vueGeopolitique, vueDossier } from './geopolitique.js';
import { vueEchiquier } from './echiquier.js';
import { vueComparateur, vueDuel } from './comparateur.js';
import { vueBoussole, vueDetailBoussole, vueAutreCandidat } from './boussole.js';
import { vueCasseroles } from './casseroles.js';
import { vueQuiz, vuePartie } from './quiz.js';
import { vueNotifications } from './notifications.js';
import { vueAgenda } from './agenda.js';
import { vueLexique } from './glossaire.js';
import { vueVerifications, vueVerification } from './verifications.js';
import { vueMesCandidats } from './suivi.js';
import { compterEcran, envoyerPlusTard, noterAncienVisiteur } from './stats.js';
import * as donnees from './donnees.js';

// Heure de la visite précédente : sert au contour jaune des bulles (candidat cité depuis).
const ctx = { visitePrecedente: 0 };
try {
  ctx.visitePrecedente = Number(localStorage.getItem('actu.derniereVisite')) || 0;
  localStorage.setItem('actu.derniereVisite', String(Date.now()));
} catch { /* stockage indisponible */ }
// Statistiques anonymes : un navigateur déjà venu avant leur arrivée ne compte pas comme une première visite.
noterAncienVisiteur(ctx.visitePrecedente);

// `sous` : écran d'un sous-onglet (même place dans l'historique que les onglets).
// `groupe` : écrans voisins entre lesquels la barre des sous-onglets reste en haut (par défaut : l'onglet du bas).
// `stat` : onglet compté dans les statistiques anonymes (liste fermée du contrat, js/stats.js), ou fonction des paramètres.
const ROUTES = [
  { re: /^\/?$|^\/presidentielle$/, onglet: 'presidentielle', sous: true, stat: 'accueil', vue: () => vuePresidentielle(ctx, 'essentiel'), titre: 'Présidentielle' },
  { re: /^\/candidats$/, onglet: 'presidentielle', sous: true, stat: 'candidats', vue: () => vuePresidentielle(ctx, 'candidats'), titre: 'Candidats' },
  { re: /^\/actu$/, onglet: 'presidentielle', sous: true, stat: 'actu', vue: () => vuePresidentielle(ctx, 'actu'), titre: 'L’actu en détail' },
  { re: /^\/geopolitique(?:\/([^/]+))?$/, onglet: 'geopolitique', sous: true, stat: (id) => (id === 'positif' ? 'positif' : 'monde'), vue: (id) => vueGeopolitique(id), titre: 'Géopolitique' },
  { re: /^\/sondages$/, onglet: 'presidentielle', stat: 'sondages', vue: () => vueSondages(), titre: 'Sondages' },
  { re: /^\/guide-sondages$/, onglet: 'presidentielle', stat: 'sondages', vue: () => vueGuideSondages(), titre: 'Comment lire les sondages' },
  { re: /^\/comparateur$/, onglet: 'presidentielle', stat: 'comparateur', vue: () => vueComparateur(), titre: 'Comparer les candidats' },
  { re: /^\/comparateur\/duel(?:\/([^/]+))?(?:\/([^/]+))?$/, onglet: 'presidentielle', stat: 'comparateur', vue: (a, b) => vueDuel(a, b), titre: 'Duel' },
  // Thèmes du comparateur : retour depuis une fiche à la même hauteur de page.
  { re: /^\/comparateur\/([^/]+)$/, onglet: 'presidentielle', sous: true, stat: 'comparateur', groupe: () => 'comparateur', vue: (slug) => vueComparateur({ slug }), titre: 'Comparer' },
  // Boussole : le retour depuis le détail d'un candidat retrouve le résultat à la même hauteur (`garderPosition`).
  { re: /^\/boussole$/, onglet: 'presidentielle', stat: 'boussole', garderPosition: true, vue: () => vueBoussole(), titre: 'Boussole des programmes' },
  { re: /^\/boussole\/autre$/, onglet: 'presidentielle', stat: 'boussole', garderPosition: true, vue: () => vueAutreCandidat(), titre: 'Comparer avec un autre candidat' },
  { re: /^\/boussole\/detail\/([^/]+)$/, onglet: 'presidentielle', stat: 'boussole', vue: (id) => vueDetailBoussole(id), titre: 'Détail de vos réponses' },
  { re: /^\/echiquier$/, onglet: 'presidentielle', stat: 'echiquier', vue: () => vueEchiquier(), titre: 'Échiquier politique' },
  { re: /^\/casseroles$/, onglet: 'presidentielle', stat: 'candidats', vue: () => vueCasseroles(), titre: 'Casseroles' },
  { re: /^\/quiz$/, onglet: 'presidentielle', stat: 'quiz', vue: () => vueQuiz(), titre: 'Quiz' },
  { re: /^\/quiz\/semaine\/([^/]+)$/, onglet: 'presidentielle', stat: 'quiz', vue: (id) => vuePartie({ semaine: id }), titre: 'Le quiz de la semaine' },
  { re: /^\/quiz\/libre(?:\/([^/]+))?$/, onglet: 'presidentielle', stat: 'quiz', vue: (slug) => vuePartie({ slug }), titre: 'Quiz libre' },
  { re: /^\/candidat\/([^/]+)(?:\/(promesses|casseroles|parcours)(?:\/([^/]+))?)?$/, onglet: 'presidentielle', sous: true, stat: 'fiche', groupe: (id) => `candidat:${id}`,
    vue: (id, onglet, axe) => vueCandidat({ id, onglet, axe }), titre: 'Candidat' },
  { re: /^\/agenda$/, onglet: 'presidentielle', stat: 'calendrier', vue: () => vueAgenda(), titre: 'Calendrier de la campagne' },
  { re: /^\/lexique$/, onglet: 'presidentielle', stat: 'lexique', vue: () => vueLexique(), titre: 'Lexique' },
  // Onglet Vrai/Faux (contrat, 18/12/2026) : la liste ; le détail garde son adresse (liens partagés).
  { re: /^\/verifications$/, onglet: 'vraifaux', sous: true, stat: 'verifications', vue: () => vueVerifications(), titre: 'Vrai/Faux' },
  { re: /^\/verification\/([^/]+)$/, onglet: 'vraifaux', stat: 'verifications', vue: (id) => vueVerification({ id }), titre: 'Vrai ou faux ?' },
  { re: /^\/mes-candidats$/, onglet: 'presidentielle', stat: 'mes_candidats', vue: () => vueMesCandidats(), titre: 'Mes candidats' },
  { re: /^\/notifications$/, onglet: 'presidentielle', stat: 'reglages', vue: () => vueNotifications(), titre: 'Notifications et réglages' },
  { re: /^\/dossier\/([^/]+)$/, onglet: 'geopolitique', stat: 'dossier', vue: (id) => vueDossier({ id }), titre: 'Fiche' },
  { re: /^\/article\/([^/]+)$/, onglet: 'presidentielle', stat: 'article', vue: (id) => vueArticle({ id }), titre: 'Article' },
];
const ONGLETS = [
  { id: 'presidentielle', libelle: 'Présidentielle', href: '#/', icone: 'urne' },
  { id: 'geopolitique', libelle: 'Géopolitique', href: '#/geopolitique', icone: 'globe' },
  { id: 'vraifaux', libelle: 'Vrai/Faux', href: '#/verifications', icone: 'verif' },
];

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
    if (location.hash === o.href || (o.id === 'presidentielle' && (location.hash === '' || location.hash === '#/'))) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  return liensOnglets[o.id];
}));

// Pastille « Nouveau » de l'onglet Vrai/Faux : la dernière vérification n'a pas encore été vue (localStorage).
async function majPastilleVraiFaux() {
  const verifs = await donnees.verificationsLues();
  const nouveau = donnees.aDuNouveauVraiFaux(verifs, donnees.derniereVerificationVue());
  const a = liensOnglets.vraifaux;
  a.querySelector('.onglet-nouveau').hidden = !nouveau;
  a.setAttribute('aria-label', nouveau ? 'Vrai/Faux, nouvelle vérification' : 'Vrai/Faux');
}
window.addEventListener('actu:vraifaux', () => { majPastilleVraiFaux(); });

function marquerOnglet(id) {
  for (const [cle, a] of Object.entries(liensOnglets)) {
    if (cle === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.body.dataset.onglet = id;
}

async function afficher() {
  const chemin = decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  const yAvant = window.scrollY;
  const cheminQuitte = routeCourante;
  if (routeCourante !== null) positions.set(routeCourante, yAvant);
  routeCourante = chemin;
  // Profondeur de l'entrée d'historique : le bouton « retour » de l'app ne fait history.back()
  // que s'il reste une page du site derrière (sinon, lien partagé ouvert directement : on va à l'onglet).
  if (history.state && typeof history.state.p === 'number') profondeur = history.state.p;
  else { profondeur += 1; history.replaceState({ p: profondeur }, ''); }

  let route = null; let params = [];
  for (const r of ROUTES) {
    const m = r.re.exec(chemin);
    if (m) { route = r; params = m.slice(1); break; }
  }
  const n = ++jeton;
  if (!route || params.some((x) => x !== undefined && x !== null && !idValide(x))) {
    marquerOnglet('presidentielle');
    vue.replaceChildren(messageErreur(new Error('absent')));
    return;
  }
  marquerOnglet(route.onglet);
  compterEcran(typeof route.stat === 'function' ? route.stat(...params) : route.stat);
  const groupeQuitte = routeAvant;
  const groupe = route.sous ? (route.groupe ? route.groupe(...params) : route.onglet) : null;
  routeAvant = groupe;
  vue.replaceChildren(chargement());
  vue.setAttribute('aria-busy', 'true');
  try {
    const res = await route.vue(...params);
    if (n !== jeton) return;
    const noeud = res instanceof Node ? res : res.noeud;
    if (res.onglet) marquerOnglet(res.onglet);
    vue.replaceChildren(noeud);
    const titre = noeud.querySelector('h1');
    document.title = titre && !['Présidentielle', 'Géopolitique'].includes(titre.textContent) ? `${titre.textContent} · Isoloir` : `Isoloir · ${route.titre}`;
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

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', afficher);
afficher().then(() => {
  // Calendrier, mots expliqués et « Vrai ou faux ? » lus une fois au calme : le service worker en garde une copie
  // pour la lecture hors ligne (fichiers absents : rien ne se passe).
  const auCalme = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  auCalme(() => { donnees.agendaLu(); donnees.glossaireLu(); majPastilleVraiFaux(); });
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
