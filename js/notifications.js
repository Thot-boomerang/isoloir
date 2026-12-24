// Notifications du site (Web Push), réglées créneau par créneau : 6 h 55, 11 h 55, 19 h 55 (docs/contrat-editions.md).
// Le Cloudflare Worker (dossier push/) garde l'abonnement et envoie les notifications :
//   GET /cle → clé publique VAPID ; POST /abonnement { subscription, creneaux, principale_seulement, quiz } ;
//   POST /desabonnement { endpoint }.
// Tant que ADRESSE_NOTIFICATIONS (js/config.js) est vide, rien de tout cela n'apparaît.
// La demande d'autorisation ne part qu'au clic sur « Activer les notifications ».
import { h, icone } from './outils.js';
import { barreRetour } from './composants.js';
import { ADRESSE_NOTIFICATIONS } from './config.js';
import { plateformeActuelle, possibiliteNotifications, apiPush } from './plateforme.js';
import { lireSuivis } from './suivi.js';
import { statsSite } from './stats.js';
import { donneesInvitation, partager, annoncer } from './partager.js';

// « Mes candidats suivis » (contrat, « Suivre ses candidats ») : préférence gardée sur l'appareil seulement.
// Le serveur ne connaît pas les candidats suivis (ils ne sont jamais envoyés) : il ne peut pas encore s'en servir.
const CLE_SUIVIS = 'actu.notifications.suivis';
export function prefSuivis(stockage = localStorage) {
  try { return stockage.getItem(CLE_SUIVIS) === '1' && lireSuivis(stockage).length > 0; } catch { return false; }
}

export const CRENEAUX = [
  { id: '0655', libelle: 'Le matin', heure: '6 h 55' },
  { id: '1155', libelle: 'Le midi', heure: '11 h 55' },
  { id: '1955', libelle: 'Le soir', heure: '19 h 55' },
];
export const PREFS_DEFAUT = Object.freeze({ creneaux: ['0655', '1155', '1955'], principale_seulement: false, quiz: true });
const CLE_STOCKAGE = 'actu.notifications';
const CLE_CARTE = 'actu.notifications.carteMasquee';
// Date (ms) du dernier envoi réussi de l'abonnement au Worker. Le Worker efface un abonnement 90 jours après sa
// dernière confirmation : le site la renvoie, sans bruit, au plus tous les 15 jours.
const CLE_ENVOI = 'actu.notifications.envoye';
export const PROLONGER_APRES_MS = 15 * 86400000;
// Copie des réglages pour le service worker (il n'a pas accès à localStorage) : sert à se réabonner
// tout seul si le navigateur change l'abonnement (événement pushsubscriptionchange).
export const CACHE_REGLAGES = 'actu-reglages';

export const notificationsOuvertes = () => Boolean(ADRESSE_NOTIFICATIONS);

// ---------- Fonctions pures (testées dans tests/installation.html) ----------

/** Préférences propres : créneaux connus, dans l'ordre de la journée, sans doublon. */
export function normaliserPreferences(p) {
  const src = p && typeof p === 'object' ? p : {};
  const choisis = Array.isArray(src.creneaux) ? src.creneaux : PREFS_DEFAUT.creneaux;
  return {
    creneaux: CRENEAUX.map((c) => c.id).filter((id) => choisis.includes(id)),
    principale_seulement: src.principale_seulement === true,
    quiz: src.quiz !== false,
  };
}

/** Ajoute ou retire un créneau. */
export function basculerCreneau(prefs, id, actif) {
  const p = normaliserPreferences(prefs);
  const autres = p.creneaux.filter((c) => c !== id);
  return normaliserPreferences({ ...p, creneaux: actif ? [...autres, id] : autres });
}

export const urlWorker = (base, chemin) => `${String(base).replace(/\/+$/, '')}${chemin}`;

export function corpsAbonnement(abonnement, prefs) {
  const p = normaliserPreferences(prefs);
  const sub = abonnement && typeof abonnement.toJSON === 'function' ? abonnement.toJSON() : abonnement;
  return { subscription: sub, creneaux: p.creneaux, principale_seulement: p.principale_seulement, quiz: p.quiz };
}

async function poster(f, url, corps) {
  const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  if (!r.ok) throw Object.assign(new Error(`Le serveur des notifications a répondu ${r.status}`), { statut: r.status });
  return r;
}

/** Message à montrer quand l'envoi au Worker échoue (400 : la notification de confirmation n'est pas passée ;
 * 503 : trop d'inscriptions aujourd'hui ou serveur indisponible). */
export function messageEchec(e) {
  if (e && e.statut === 400) return 'La notification de confirmation n’a pas pu être envoyée. Réessayez dans un instant.';
  if (e && e.statut === 503) return 'Le serveur des notifications est saturé pour le moment. Réessayez plus tard.';
  return 'Ça n’a pas marché. Vérifiez la connexion, puis réessayez.';
}

export const envoyerAbonnement = (base, abonnement, prefs, f) => poster(f, urlWorker(base, '/abonnement'), corpsAbonnement(abonnement, prefs));
export const envoyerDesabonnement = (base, endpoint, f) => poster(f, urlWorker(base, '/desabonnement'), { endpoint });

/** Clé publique VAPID : texte brut, ou JSON (« "…" », { cle }, { publicKey }, { key }). */
export async function lireCle(base, f) {
  const r = await f(urlWorker(base, '/cle'), { headers: { Accept: 'application/json, text/plain' } });
  if (!r.ok) throw new Error(`Clé indisponible (${r.status})`);
  return extraireCle(await r.text());
}
export function extraireCle(texte) {
  let t = String(texte).trim();
  if (t.startsWith('{') || t.startsWith('"')) {
    const j = JSON.parse(t);
    t = typeof j === 'string' ? j : (j.cle || j.cle_publique || j.publicKey || j.key || '');
  }
  if (!/^[A-Za-z0-9_-]{40,}={0,2}$/.test(t)) throw new Error('Clé publique illisible');
  return t;
}

/** Clé base64url → octets (applicationServerKey). */
export function cleEnOctets(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---------- Contrôleur (dépendances injectées : faux Worker et faux PushManager dans les tests) ----------

/**
 * `base` : adresse du Worker ; `f` : fetch ; `pushManager()` : promesse du PushManager du service worker ;
 * `demanderPermission()` : promesse 'granted' | 'denied' | 'default' ; `stockage` : localStorage ou équivalent ;
 * `memoriser(base, prefs | null)` : copie pour le service worker (facultatif).
 */
export function controleurNotifications({ base, f, pushManager, demanderPermission, stockage, memoriser = async () => {} }) {
  const lire = () => {
    try { return JSON.parse(stockage.getItem(CLE_STOCKAGE) || 'null') || {}; } catch { return {}; }
  };
  const ecrire = (actif, prefs) => {
    try { stockage.setItem(CLE_STOCKAGE, JSON.stringify({ actif, prefs })); } catch { /* navigation privée */ }
  };
  const noterEnvoi = (quand) => {
    try { stockage.setItem(CLE_ENVOI, String(quand)); } catch { /* navigation privée */ }
  };
  let clePromise = null;
  const cle = () => {
    if (!clePromise) clePromise = lireCle(base, f).catch((e) => { clePromise = null; throw e; });
    return clePromise;
  };
  const c = {
    prefs: normaliserPreferences(lire().prefs),
    actif: lire().actif === true,
    /** Précharge la clé (le clic « Activer » n'attend alors plus le réseau). */
    prechargerCle: () => cle().catch(() => null),
    /** Relit l'état réel : y a-t-il un abonnement dans ce navigateur ? */
    async verifier() {
      const pm = await pushManager();
      const sub = await pm.getSubscription();
      c.actif = Boolean(sub);
      ecrire(c.actif, c.prefs);
      return c.actif;
    },
    /** Demande l'autorisation, s'abonne, envoie les préférences. Renvoie 'actif', 'refuse' ou 'ignore'. */
    async activer() {
      const perm = await demanderPermission();
      if (perm !== 'granted') return perm === 'denied' ? 'refuse' : 'ignore';
      const pm = await pushManager();
      let sub = await pm.getSubscription();
      if (!sub) sub = await pm.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(await cle()) });
      await envoyerAbonnement(base, sub, c.prefs, f);
      noterEnvoi(Date.now());
      c.actif = true;
      ecrire(true, c.prefs);
      await memoriser(base, c.prefs);
      return 'actif';
    },
    /** Nouvelles préférences : envoyées au Worker, gardées seulement si le Worker les a reçues. */
    async changer(nouvelles) {
      const prefs = normaliserPreferences(nouvelles);
      const pm = await pushManager();
      const sub = await pm.getSubscription();
      if (!sub) { c.actif = false; ecrire(false, c.prefs); throw new Error('abonnement-perdu'); }
      await envoyerAbonnement(base, sub, prefs, f);
      noterEnvoi(Date.now());
      c.prefs = prefs;
      ecrire(true, prefs);
      await memoriser(base, prefs);
      return prefs;
    },
    /** Renvoie l'abonnement au Worker s'il ne l'a pas reçu depuis 15 jours (il l'efface après 90 jours sans
     * nouvelle). Rien si les notifications ne sont pas actives. Renvoie true si l'abonnement est parti. */
    async prolonger(maintenant = Date.now()) {
      if (lire().actif !== true) return false;
      let dernier = 0;
      try { dernier = Number(stockage.getItem(CLE_ENVOI)) || 0; } catch { /* rien */ }
      if (maintenant - dernier < PROLONGER_APRES_MS) return false;
      const pm = await pushManager();
      const sub = await pm.getSubscription();
      if (!sub) return false;
      await envoyerAbonnement(base, sub, c.prefs, f);
      noterEnvoi(maintenant);
      return true;
    },
    /** « Tout couper » : le Worker oublie l'abonnement, puis le navigateur le supprime. */
    async toutCouper() {
      const pm = await pushManager();
      const sub = await pm.getSubscription();
      let serveurPrevenu = true;
      if (sub) {
        try { await envoyerDesabonnement(base, sub.endpoint, f); } catch { serveurPrevenu = false; }
        await sub.unsubscribe();
      }
      c.actif = false;
      ecrire(false, c.prefs);
      await memoriser(base, null);
      return serveurPrevenu;
    },
  };
  return c;
}

// ---------- Branchement sur le navigateur ----------

const avecDelai = (promesse, ms, message) => Promise.race([promesse, new Promise((_, ko) => setTimeout(() => ko(new Error(message)), ms))]);

let controleur = null;
function controleurSite() {
  if (!controleur) {
    controleur = controleurNotifications({
      base: ADRESSE_NOTIFICATIONS,
      f: (...a) => fetch(...a),
      pushManager: () => avecDelai(navigator.serviceWorker.ready, 8000, 'service-worker').then((reg) => reg.pushManager),
      demanderPermission: () => Notification.requestPermission(),
      stockage: localStorage,
      memoriser: async (base, prefs) => {
        try {
          const cache = await caches.open(CACHE_REGLAGES);
          if (prefs) await cache.put('notifications.json', new Response(JSON.stringify({ base, prefs }), { headers: { 'Content-Type': 'application/json' } }));
          else await cache.delete('notifications.json');
        } catch { /* sans Cache Storage : pas de réabonnement automatique */ }
      },
    });
  }
  return controleur;
}

/** Au démarrage du site (au calme) : prolonge l'abonnement aux notifications si besoin, sans rien afficher. */
export function prolongerNotifications() {
  try {
    if (!notificationsOuvertes() || !('serviceWorker' in navigator) || !('Notification' in window)) return;
    if (Notification.permission !== 'granted' || lireLocal().actif !== true) return;
    controleurSite().prolonger().catch((e) => console.warn(e));
  } catch { /* rien */ }
}

function lireLocal() {
  try { return JSON.parse(localStorage.getItem(CLE_STOCKAGE) || 'null') || {}; } catch { return {}; }
}

/**
 * Carte « Suis la campagne de près » sous le résultat du test (contrat, 19/12/2026) : que proposer ?
 * null (rien : notifications fermées, déjà actives, ou impossibles ici), 'possible' (bouton « Activer ») ou
 * 'ecran-accueil' (iPhone hors écran d'accueil : il faut d'abord ajouter Isoloir à l'écran d'accueil).
 */
export function propositionNotifications() {
  try {
    if (!notificationsOuvertes() || lireLocal().actif === true) return null;
    const poss = possibiliteNotifications(plateformeActuelle(), apiPush());
    if (poss === 'possible') {
      if ('Notification' in window && Notification.permission === 'denied') return null;
      controleurSite().prechargerCle();
      return 'possible';
    }
    return poss === 'ecran-accueil' ? 'ecran-accueil' : null;
  } catch { return null; }
}

/** « Activer les notifications » de cette carte : la demande du navigateur, seulement après ce clic. 'actif', 'refuse', 'ignore' ou 'echec'. */
export async function activerNotifications() {
  try { return await controleurSite().activer(); } catch (e) { console.warn(e); return 'echec'; }
}

/** Cloche de l'en-tête (toutes les pages à en-tête), vers les réglages. */
export function lienReglages() {
  if (!notificationsOuvertes()) return null;
  return h('a', { class: 'btn-cloche', href: '#/notifications', 'aria-label': 'Notifications et réglages' }, icone('cloche', 22));
}

/** Carte discrète de l'accueil, tant que les notifications ne sont pas activées (masquable). */
export function carteNotificationsAccueil() {
  if (!notificationsOuvertes() || lireLocal().actif === true) return null;
  try { if (localStorage.getItem(CLE_CARTE) === '1') return null; } catch { /* rien */ }
  const poss = possibiliteNotifications(plateformeActuelle(), apiPush());
  if (poss !== 'possible' && poss !== 'ecran-accueil') return null;
  const el = h('div', { class: 'carte-notif' },
    h('a', { class: 'carte-notif-lien', href: '#/notifications' },
      h('span', { class: 'carte-notif-icone', 'aria-hidden': 'true' }, icone('cloche', 20)),
      h('span', { class: 'carte-notif-texte' },
        h('strong', null, 'Recevoir les infos à 6 h 55, 11 h 55 et 19 h 55'),
        h('span', null, poss === 'ecran-accueil' ? 'D’abord, ajoutez Isoloir à l’écran d’accueil.' : '0 à 2 infos à chaque fois. Vous choisissez les heures.'))),
    h('button', { type: 'button', class: 'btn-fermer', 'aria-label': 'Masquer cette carte', onclick: () => {
      try { localStorage.setItem(CLE_CARTE, '1'); } catch { /* rien */ }
      el.remove();
    } }, icone('fermer', 18)));
  return el;
}

/** Écran #/notifications (« Notifications et réglages ») : notifications, puis l'interrupteur des statistiques anonymes. */
export function vueNotifications() {
  const page = h('div', { class: 'page page-notifs' }, barreRetour('Notifications et réglages', 'accueil'));
  const contenu = h('div', { class: 'contenu' });
  page.appendChild(contenu);
  contenu.appendChild(h('h1', { class: 'titre-page' }, 'Notifications et réglages'));
  if (!notificationsOuvertes()) {
    contenu.append(h('p', { class: 'vide' }, 'Les notifications du site arrivent bientôt.'), carteInviter());
    return page;
  }
  contenu.appendChild(h('p', { class: 'notif-intro' },
    'Isoloir vous envoie l’essentiel trois fois par jour : ', h('strong', null, '0 à 2 infos'),
    ' à 6 h 55, 11 h 55 et 19 h 55. Vous choisissez les heures, et vous pouvez tout couper quand vous voulez.'));
  const zone = h('div', { class: 'notif-zone' });
  contenu.append(zone, carteInviter(), blocStatistiques(), notePrivee());

  const p = plateformeActuelle();
  const poss = possibiliteNotifications(p, apiPush());
  if (poss === 'ecran-accueil') zone.replaceChildren(blocEcranAccueil());
  else if (poss === 'mise-a-jour') zone.replaceChildren(blocInfo('attention', 'L’iPhone doit d’abord être mis à jour',
    'Les notifications d’un site demandent iOS 16.4 ou plus récent : Réglages → Général → Mise à jour logicielle.'));
  else if (poss === 'impossible') zone.replaceChildren(blocInfo('info', 'Ce navigateur ne reçoit pas de notifications',
    'Ouvrez Isoloir dans Chrome, Firefox, Edge ou Safari.', p.os === 'android' ? lienApp() : null));
  else brancherReglages(zone, p);
  return page;
}

/** Interrupteur « Mes candidats suivis » : coupé et grisé tant qu'aucun candidat n'est suivi ; gardé sur l'appareil. */
function ligneSuivis() {
  const suivis = lireSuivis();
  const b = h('button', { type: 'button', class: 'reglage', role: 'switch', disabled: !suivis.length },
    h('span', { class: 'reglage-texte' }, h('strong', null, 'Mes candidats suivis'),
      h('span', null, suivis.length ? 'Du nouveau sur un candidat suivi : une notification au plus par candidat et par créneau'
        : 'Suivez d’abord un candidat : l’étoile sur sa fiche')),
    h('span', { class: 'interrupteur', 'aria-hidden': 'true' }));
  const dessiner = () => b.setAttribute('aria-checked', String(prefSuivis()));
  b.addEventListener('click', () => {
    try { localStorage.setItem(CLE_SUIVIS, prefSuivis() ? '0' : '1'); } catch { /* rien */ }
    dessiner();
  });
  dessiner();
  return b;
}

function blocInfo(nomIcone, titre, texte, ...suite) {
  return h('div', { class: 'carte notif-info' },
    h('p', { class: 'notif-info-titre' }, icone(nomIcone, 22), h('strong', null, titre)),
    h('p', null, texte), ...suite);
}

function lienApp() {
  return h('a', { class: 'lien-suite', href: 'installer/' }, 'Sur Android, l’app Isoloir reçoit aussi les notifications', icone('suite', 18));
}

function blocEcranAccueil() {
  return h('div', { class: 'carte notif-info' },
    h('p', { class: 'notif-info-titre' }, icone('info', 22), h('strong', null, 'D’abord, ajoutez Isoloir à l’écran d’accueil')),
    h('p', null, 'Sur iPhone, un site ne peut envoyer des notifications que s’il est ouvert depuis l’écran d’accueil.'),
    h('ol', { class: 'notif-etapes' },
      h('li', null, 'Dans Safari, touchez ', h('strong', null, 'Partager'), ' ', h('span', { class: 'notif-pictos', 'aria-hidden': 'true' }, icone('partager', 16)), '.'),
      h('li', null, 'Choisissez ', h('strong', null, 'Sur l’écran d’accueil'), ', puis ', h('strong', null, 'Ajouter'), '.'),
      h('li', null, 'Ouvrez ', h('strong', null, 'Isoloir'), ' depuis l’écran d’accueil, puis revenez ici avec la cloche.')),
    h('a', { class: 'lien-suite', href: 'installer/' }, 'Voir les étapes en images', icone('suite', 18)));
}

/**
 * Carte « Inviter des amis » : partage le lien de la page d'installation avec un texte qui présente les 3 versions
 * (feuille de partage du téléphone, sinon copie du texte et du lien).
 */
export function carteInviter() {
  const bouton = h('button', { type: 'button', class: 'btn-inviter' }, icone('partager', 20), h('span', null, 'Partager'));
  bouton.addEventListener('click', async () => {
    const r = await partager(donneesInvitation());
    if (r === 'copie') annoncer('Texte et lien copiés');
    else if (r === 'echec') annoncer('Impossible de copier le lien');
  });
  return h('section', { class: 'carte carte-inviter', 'aria-labelledby': 'titre-inviter' },
    h('div', { class: 'carte-inviter-tete' },
      h('span', { class: 'carte-inviter-icone', 'aria-hidden': 'true' }, icone('candidats', 22)),
      h('h2', { id: 'titre-inviter', class: 'carte-inviter-titre' }, 'Inviter des amis')),
    h('p', null, 'Envoyez-leur le lien d’Isoloir : chacun choisit sa version, ',
      h('strong', null, 'Android'), ', ', h('strong', null, 'iPhone'), ' ou ', h('strong', null, 'web'), ' (sur ordinateur aussi).'),
    h('div', { class: 'carte-inviter-boutons' }, bouton, boutonQr()));
}

/**
 * Bouton « QR code » (22/12/2026) : une fenêtre montre le QR code de la page d'installation ; l'ami le scanne avec
 * l'appareil photo de son téléphone.
 */
function boutonQr() {
  const fermer = h('button', { type: 'button', class: 'btn-fermer-qr' }, 'Fermer');
  const fenetre = h('dialog', { class: 'fenetre-qr', 'aria-labelledby': 'titre-qr' },
    h('h2', { id: 'titre-qr', class: 'fenetre-qr-titre' }, 'Scannez pour installer Isoloir'),
    h('p', null, 'Avec l’appareil photo du téléphone. La page dit ensuite quoi installer.'),
    h('img', { src: 'icones/qr-installer.svg', width: '240', height: '240', alt: 'QR code de la page d’installation d’Isoloir' }),
    h('p', { class: 'fenetre-qr-lien' }, 'thot-boomerang.github.io/isoloir/installer'),
    fermer);
  fermer.addEventListener('click', () => fenetre.close());
  // Toucher hors de la carte : fermeture.
  fenetre.addEventListener('click', (e) => { if (e.target === fenetre) fenetre.close(); });
  const b = h('button', { type: 'button', class: 'btn-qr', 'aria-haspopup': 'dialog' }, 'QR code');
  b.addEventListener('click', () => {
    if (!fenetre.isConnected) document.body.appendChild(fenetre);
    if (typeof fenetre.showModal === 'function') fenetre.showModal(); else fenetre.setAttribute('open', '');
  });
  return b;
}

// Texte du contrat (« Statistiques anonymes »).
export const TEXTE_STATS = 'Isoloir compte, sans savoir qui vous êtes, combien de personnes l’utilisent et quels onglets servent le plus. '
  + 'Aucun identifiant, aucun cookie, aucune donnée personnelle.';
export const MENTION_PRIVEE = 'Aucune donnée personnelle : pas de compte, pas de nom, pas de pisteur. Seulement des compteurs anonymes, que vous pouvez couper.';

/** Interrupteur « Statistiques anonymes » (activé par défaut) : coupé, plus rien n'est compté ni envoyé, compteurs effacés. */
function blocStatistiques() {
  const s = statsSite();
  const b = h('button', { type: 'button', class: 'reglage', role: 'switch' },
    h('span', { class: 'reglage-texte' }, h('strong', null, 'Statistiques anonymes'), h('span', null, TEXTE_STATS)),
    h('span', { class: 'interrupteur', 'aria-hidden': 'true' }));
  const dessiner = () => b.setAttribute('aria-checked', String(s.accepte()));
  b.addEventListener('click', () => { s.regler(!s.accepte()); dessiner(); });
  dessiner();
  return h('section', { class: 'notif-groupe notif-stats' }, h('h2', { class: 'notif-groupe-titre' }, 'Vie privée'), b);
}

function notePrivee() {
  return h('p', { class: 'notif-privee' }, icone('bouclier', 18),
    h('span', null, `${MENTION_PRIVEE} Pour envoyer les notifications, `,
      'le serveur d’Isoloir garde seulement l’adresse technique anonyme donnée par le navigateur, avec les heures choisies. ',
      '« Tout couper » l’efface.'));
}

function brancherReglages(zone, p) {
  const c = controleurSite();
  c.prechargerCle();
  const statut = h('p', { class: 'notif-statut', role: 'status', 'aria-live': 'polite' });
  const dire = (texte, erreur = false) => { statut.textContent = texte; statut.classList.toggle('erreur', erreur); };

  const rendreInactif = (message) => {
    const bloque = 'Notification' in window && Notification.permission === 'denied';
    const bouton = h('button', { type: 'button', class: 'btn-activer' }, icone('cloche', 22), 'Activer les notifications');
    bouton.addEventListener('click', async () => {
      bouton.disabled = true;
      dire('Un instant…');
      try {
        const r = await c.activer(); // la demande d'autorisation part ici, au clic
        if (r === 'actif') { rendreActif('C’est activé. Prochaine info au prochain créneau.'); return; }
        rendreInactif(r === 'refuse' ? null : 'Les notifications ne sont pas encore autorisées.');
      } catch (e) {
        console.warn(e);
        bouton.disabled = false;
        dire(messageEchec(e), true);
      }
    });
    zone.replaceChildren(
      bloque
        ? blocInfo('attention', 'Les notifications sont bloquées pour ce site',
          p.os === 'ios'
            ? 'Pour les autoriser : Réglages de l’iPhone → Notifications → Isoloir.'
            : 'Pour les autoriser : touchez le petit cadenas (ou les réglages) à côté de l’adresse du site → Notifications → Autoriser. Puis rechargez la page.')
        : h('div', { class: 'notif-activer' },
          bouton,
          h('ul', { class: 'notif-apercu' }, CRENEAUX.map((cr) => h('li', null, h('strong', null, cr.heure), h('span', null, `${cr.libelle} : 0 à 2 infos`)))),
          h('p', { class: 'gris petit-texte' }, 'Ensuite, vous choisissez les heures. Le téléphone demandera d’autoriser Isoloir.')),
      statut,
      p.os === 'android' ? lienApp() : null);
    if (message) dire(message); else dire('');
  };

  const rendreActif = (message) => {
    let occupe = false;
    const interrupteurs = [];
    const envoyer = async (nouvelles) => {
      if (occupe) return;
      occupe = true;
      zone.classList.add('occupe');
      dire('Enregistrement…');
      try {
        await c.changer(nouvelles);
        dire('Enregistré.');
      } catch (e) {
        console.warn(e);
        if (e.message === 'abonnement-perdu') { rendreInactif('Le navigateur a coupé les notifications. Réactivez-les ici.'); return; }
        dire(e && e.statut === 503 ? 'Pas enregistré : le serveur est saturé pour le moment. Réessayez plus tard.' : 'Pas enregistré : vérifiez la connexion, puis réessayez.', true);
      } finally {
        occupe = false;
        zone.classList.remove('occupe');
        majControles();
      }
    };
    const ligne = (titre, detail, lire, appliquer) => {
      const b = h('button', { type: 'button', class: 'reglage', role: 'switch' },
        h('span', { class: 'reglage-texte' }, h('strong', null, titre), detail ? h('span', null, detail) : null),
        h('span', { class: 'interrupteur', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => envoyer(appliquer(!lire())));
      interrupteurs.push(() => b.setAttribute('aria-checked', String(lire())));
      return b;
    };
    const choix = (valeur, titre) => {
      const b = h('button', { type: 'button', class: 'choix', role: 'radio' }, titre);
      b.addEventListener('click', () => { if (c.prefs.principale_seulement !== valeur) envoyer({ ...c.prefs, principale_seulement: valeur }); });
      interrupteurs.push(() => b.setAttribute('aria-checked', String(c.prefs.principale_seulement === valeur)));
      return b;
    };
    const aucun = h('p', { class: 'notif-aucun' }, icone('info', 18), h('span'));
    const majControles = () => {
      interrupteurs.forEach((f) => f());
      aucun.hidden = c.prefs.creneaux.length > 0;
      aucun.lastChild.textContent = c.prefs.quiz
        ? 'Aucune heure choisie : vous ne recevrez que l’annonce du quiz, le dimanche midi.'
        : 'Aucune heure choisie : vous ne recevrez rien.';
    };

    zone.replaceChildren(
      h('p', { class: 'notif-etat' }, icone('coche', 20), 'Notifications activées sur cet appareil'),
      h('section', { class: 'notif-groupe' },
        h('h2', { class: 'notif-groupe-titre' }, 'Quand ?'),
        CRENEAUX.map((cr) => ligne(`${cr.libelle} · ${cr.heure}`, null,
          () => c.prefs.creneaux.includes(cr.id), (on) => basculerCreneau(c.prefs, cr.id, on))),
        aucun),
      h('section', { class: 'notif-groupe' },
        h('h2', { class: 'notif-groupe-titre' }, 'Combien ?'),
        h('div', { class: 'choix-rang', role: 'radiogroup', 'aria-label': 'Nombre d’infos par créneau' },
          choix(false, '2 infos par créneau'), choix(true, 'Seulement la plus importante'))),
      h('section', { class: 'notif-groupe' },
        h('h2', { class: 'notif-groupe-titre' }, 'En plus'),
        ligne('Quiz du dimanche', 'Le dimanche midi, quand le nouveau quiz est prêt', () => c.prefs.quiz, (on) => ({ ...c.prefs, quiz: on })),
        ligneSuivis()),
      statut,
      h('button', { type: 'button', class: 'btn btn-plein btn-couper', onclick: async (e) => {
        const b = e.currentTarget;
        if (occupe) return;
        occupe = true;
        b.disabled = true;
        dire('Un instant…');
        try {
          const prevenu = await c.toutCouper();
          rendreInactif(prevenu ? 'Tout est coupé. Vous pouvez réactiver quand vous voulez.' : 'Coupé sur cet appareil : vous ne recevrez plus rien.');
        } catch (err) {
          console.warn(err);
          occupe = false;
          b.disabled = false;
          dire('Ça n’a pas marché. Réessayez.', true);
        }
      } }, 'Tout couper'));
    majControles();
    dire(message || '');
  };

  // État réel : un abonnement existe-t-il dans ce navigateur ?
  zone.replaceChildren(h('p', { class: 'gris' }, 'Un instant…'));
  c.verifier()
    .then((actif) => (actif && Notification.permission === 'granted' ? rendreActif() : rendreInactif()))
    .catch((e) => { console.warn(e); rendreInactif(); });
}
