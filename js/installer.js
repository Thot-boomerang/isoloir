// Page « Installer Isoloir » (installer/index.html) : reconnaît le téléphone, dessine le QR code vers la page elle-même,
// et cherche le dernier APK publié. Sans JavaScript, la page montre tout (Android et iPhone).
import { detecterPlateforme, modeEcranAccueil, choisirApk } from './plateforme.js';
import { qrSvg } from './qr.js';
import { API_DERNIERE_APK } from './config.js';
import { compterEcran } from './stats.js';

// Ouverte depuis l'écran d'accueil (app web) : on va directement au site.
if (modeEcranAccueil()) location.replace('../');
// Statistiques anonymes (contrat) : onglet « installer », réservé au site. Refus : interrupteur de #/notifications.
else compterEcran('installer');

const p = detecterPlateforme({ ua: navigator.userAgent, pointsTactiles: navigator.maxTouchPoints || 0 });
const corps = document.body;
const demande = new URLSearchParams(location.search).get('pour');
const choix = document.querySelector('.inst-choix');
const boutons = [...document.querySelectorAll('.inst-choix-btn')];

function montrer(pour) {
  corps.dataset.pour = pour;
  boutons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pour === pour)));
}

// Téléphone : seule la bonne marche à suivre (l'autre reste à un toucher). Ordinateur : tout, avec le QR code en grand.
if (['android', 'iphone'].includes(demande)) montrer(demande);
else if (p.os === 'android') montrer('android');
else if (p.os === 'ios') montrer('iphone');
else montrer('tout');
if (corps.dataset.pour !== 'tout') {
  choix.hidden = false;
  boutons.forEach((b) => b.addEventListener('click', () => montrer(b.dataset.pour)));
}
if (p.os === 'ios' && p.safari) document.getElementById('note-safari').hidden = true;

// QR code vers cette page (sans paramètre), et l'adresse courte à taper.
const ici = new URL(location.href);
ici.search = ''; ici.hash = '';
document.getElementById('qr-code').appendChild(qrSvg(ici.href, { titre: `QR code vers ${ici.href}` }));
document.getElementById('adresse').textContent = `${ici.host}${ici.pathname.replace(/\/(index\.html)?$/, '')}`;

async function chercherApk() {
  let info = null;
  try { info = JSON.parse(sessionStorage.getItem('actu.apk') || 'null'); } catch { /* rien */ }
  if (!info) {
    const r = await fetch(API_DERNIERE_APK, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    info = choisirApk(await r.json());
    if (!info) return;
    try { sessionStorage.setItem('actu.apk', JSON.stringify(info)); } catch { /* rien */ }
  }
  const lien = document.getElementById('lien-apk');
  lien.href = info.url;
  document.getElementById('apk-detail').textContent = [`Isoloir ${info.version}`.trim(), info.taille].filter(Boolean).join(' · ');
}
if (p.os !== 'ios') chercherApk().catch(() => { /* le lien vers la page de la release reste */ });
