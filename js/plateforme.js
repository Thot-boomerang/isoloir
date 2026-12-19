// Reconnaître le téléphone : Android, iPhone / iPad, ou ordinateur. Fonctions pures (testées dans tests/installation.html).

/**
 * `ua` : agent utilisateur ; `pointsTactiles` : navigator.maxTouchPoints ; `ecranAccueil` : site ouvert depuis l'écran d'accueil.
 * Renvoie { os: 'android' | 'ios' | 'ordinateur', safari, versionIos, ecranAccueil }.
 */
export function detecterPlateforme({ ua = '', pointsTactiles = 0, ecranAccueil = false } = {}) {
  // iPadOS se présente comme un Mac, mais tactile.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && pointsTactiles > 1);
  const android = !ios && /Android/i.test(ua);
  let versionIos = null;
  if (ios) {
    // iPhone : « iPhone OS 17_4 » ; iPad en mode ordinateur : seulement « Version/17.4 » (son « Mac OS X 10_15 » ne compte pas).
    const m = (/iPhone|iPad|iPod/.test(ua) && /OS (\d+)_(\d+)/.exec(ua)) || /Version\/(\d+)\.(\d+)/.exec(ua);
    if (m) versionIos = Number(m[1]) + Number(m[2]) / 100;
  }
  // Les autres navigateurs iOS (Chrome, Firefox, Edge…) ajoutent leur marque à l'agent utilisateur.
  const safari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Instagram|FBAN|FBAV|Snapchat/.test(ua);
  return { os: ios ? 'ios' : android ? 'android' : 'ordinateur', safari, versionIos, ecranAccueil: Boolean(ecranAccueil) };
}

/** Le site est-il ouvert depuis l'écran d'accueil (app web) ? */
export const modeEcranAccueil = () => navigator.standalone === true
  || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);

export const plateformeActuelle = () => detecterPlateforme({
  ua: navigator.userAgent, pointsTactiles: navigator.maxTouchPoints || 0, ecranAccueil: modeEcranAccueil(),
});

/**
 * Que peut-on proposer pour les notifications ?
 * - 'ecran-accueil' : iPhone hors écran d'accueil (Apple n'envoie les notifications qu'aux sites ajoutés à l'écran d'accueil) ;
 * - 'mise-a-jour' : iPhone d'avant iOS 16.4 ;
 * - 'possible' : le navigateur sait recevoir des notifications ;
 * - 'impossible' : navigateur sans notifications (certains navigateurs intégrés, anciens navigateurs).
 * `api` : { push: bool } (présence de PushManager, Notification et serviceWorker).
 */
export function possibiliteNotifications(p, api) {
  if (p.os === 'ios') {
    if (p.versionIos !== null && p.versionIos < 16.04) return 'mise-a-jour';
    if (!p.ecranAccueil) return 'ecran-accueil';
  }
  return api.push ? 'possible' : 'impossible';
}

export const apiPush = () => ({
  push: typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
});

/** Lien direct vers le fichier isoloir-<version>.apk de la dernière release (repli : la page de la release). */
export function choisirApk(release) {
  const assets = release && Array.isArray(release.assets) ? release.assets : [];
  const apk = assets.find((a) => a && /^isoloir-[\w.-]+\.apk$/i.test(a.name || '') && /^https:\/\/github\.com\//.test(a.browser_download_url || ''));
  if (!apk) return null;
  const version = (/^isoloir-(.+)\.apk$/i.exec(apk.name) || [])[1] || '';
  const mo = apk.size ? `${(apk.size / 1048576).toFixed(1).replace('.', ',')} Mo` : '';
  return { url: apk.browser_download_url, version, taille: mo };
}

/** Les 3 versions d'Isoloir (page d'installation) : l'app Android, le site sur l'écran d'accueil de l'iPhone, le site web. */
export const VERSIONS = Object.freeze(['android', 'iphone', 'web']);

/** Version qui va à l'appareil : `os` de detecterPlateforme, ou `pour` demandé dans l'adresse (?pour=android|iphone|web). */
export function versionPourAppareil(os, pour = null) {
  if (VERSIONS.includes(pour)) return pour;
  return os === 'android' ? 'android' : os === 'ios' ? 'iphone' : 'web';
}

/**
 * Ordre des 3 versions sur la page d'installation : celle de l'appareil d'abord (marquée « Pour cet appareil »),
 * puis les deux autres dans l'ordre Android, iPhone, Web. Les 3 sont toujours là.
 * Renvoie [{ id, pourCetAppareil }].
 */
export function ordreVersions(os, pour = null) {
  const premiere = versionPourAppareil(os, pour);
  return [premiere, ...VERSIONS.filter((v) => v !== premiere)].map((id) => ({ id, pourCetAppareil: id === premiere }));
}

// ---------- Navigateurs intégrés (lot 47) ----------
// Un lien touché dans Messenger, Instagram, Facebook, Snapchat ou TikTok s'ouvre dans le navigateur intégré de l'app :
// il n'installe rien, ne garde pas les résultats et ne reçoit pas de notifications. Marqueurs de l'agent utilisateur
// relevés dans inapp-spy (github.com/shalanah/inapp-spy, juin 2026) et HackerNoon (« How to Detect Instagram, Facebook,
// and TikTok In-App Browsers », 25/11/2026). Les Messenger récents envoient le même agent utilisateur que Facebook :
// on ne les distingue que par les anciens marqueurs, sinon la page parle de « Facebook ou Messenger ».

/** Les apps reconnues, avec le nom affiché. */
export const APPS_INTEGREES = Object.freeze({
  messenger: 'Messenger',
  instagram: 'Instagram',
  facebook: 'Facebook ou Messenger',
  snapchat: 'Snapchat',
  tiktok: 'TikTok',
  autre: 'cette app',
});

/**
 * Le navigateur intégré d'une app, ou null (vrai navigateur, ou site ouvert depuis l'écran d'accueil).
 * Renvoie { app: 'messenger' | 'instagram' | 'facebook' | 'snapchat' | 'tiktok' | 'autre', nom, os: 'ios' | 'android' | 'ordinateur' }.
 * `autre` : une vue web sans marque connue (Android : « ; wv) » ; iPhone : pas de « Safari » dans l'agent utilisateur).
 */
export function navigateurIntegre({ ua = '', pointsTactiles = 0, ecranAccueil = false } = {}) {
  if (ecranAccueil) return null;
  const p = detecterPlateforme({ ua, pointsTactiles });
  let app = null;
  if (/FBAN\/Messenger|FB_IAB\/MESSENGER|\bFB[\w_]+\/Messenger/i.test(ua)) app = 'messenger';
  else if (/\bInstagram/i.test(ua)) app = 'instagram';
  else if (/FBAN\/|FBAV\/|FB_IAB\/|FBIOS|FB4A|MetaIAB/.test(ua)) app = 'facebook';
  else if (/Snapchat/i.test(ua)) app = 'snapchat';
  else if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) app = 'tiktok';
  else if (p.os === 'android' && /;\s*wv\)/.test(ua)) app = 'autre';
  else if (p.os === 'ios' && /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua)) app = 'autre';
  if (!app) return null;
  return { app, nom: APPS_INTEGREES[app], os: p.os };
}

/** Le navigateur intégré de la page en cours, ou null. */
export const navigateurIntegreActuel = () => navigateurIntegre({
  ua: navigator.userAgent, pointsTactiles: navigator.maxTouchPoints || 0, ecranAccueil: modeEcranAccueil(),
});

/** Le navigateur où rouvrir la page : Safari sur iPhone et iPad, Chrome sur Android (sinon « votre navigateur »). */
export const navigateurConseille = (os) => (os === 'ios' ? 'Safari' : os === 'android' ? 'Chrome' : 'votre navigateur');

/**
 * Le geste pour sortir du navigateur intégré, vérifié dans l'aide officielle de l'app (consultée le 18/12/2026),
 * sinon une consigne générale. Renvoie { verifie, etapes: [texte] } ; les étapes ne disent jamais un geste non vérifié.
 * - Facebook : facebook.com/help/289776536190480 (« Options » en haut à droite → « Ouvrir dans un navigateur externe ») ;
 * - Instagram : help.instagram.com/1076828371437103 (« More » en haut à droite → « Open in external browser » ; article
 *   seulement en anglais, l'app ouvre le navigateur par défaut du téléphone) ;
 * - Messenger, Snapchat, TikTok, autre : aucune aide officielle trouvée → consigne générale (copier le lien).
 */
export function gesteSortie(app, os) {
  const nav = navigateurConseille(os);
  if (app === 'facebook') {
    return { verifie: true, etapes: [
      'Touchez le menu « ··· » (Options) en haut à droite de la page.',
      'Choisissez « Ouvrir dans un navigateur externe ».',
      `La page s’ouvre dans ${nav === 'votre navigateur' ? nav : `le navigateur du téléphone (souvent ${nav})`}.`,
    ] };
  }
  if (app === 'instagram') {
    return { verifie: true, etapes: [
      'Touchez le menu « ··· » en haut à droite de la page.',
      'Choisissez l’option qui ouvre la page dans le navigateur (« Open in external browser » si Instagram est en anglais).',
      `La page s’ouvre dans le navigateur du téléphone${nav === 'votre navigateur' ? '' : ` (souvent ${nav})`}.`,
    ] };
  }
  return { verifie: false, etapes: [
    'Touchez le bouton « Copier le lien », juste en dessous.',
    `Ouvrez ${nav}, touchez la barre d’adresse et collez le lien.`,
    `Si ${APPS_INTEGREES[app] || 'l’app'} montre un menu « ··· » avec une option pour ouvrir la page dans le navigateur, elle fait la même chose.`,
  ] };
}
