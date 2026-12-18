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
