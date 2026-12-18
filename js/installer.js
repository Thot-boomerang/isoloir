// Page « Installer Isoloir » (installer/index.html) : les 3 versions (Android, iPhone, Web), celle de l'appareil en premier,
// le QR code vers la page elle-même, les étapes illustrées et le dernier APK publié.
// Sans JavaScript, la page montre tout (les 3 versions dans l'ordre Android, iPhone, Web, puis toutes les étapes).
import { detecterPlateforme, modeEcranAccueil, choisirApk, ordreVersions } from './plateforme.js';
import { qrSvg } from './qr.js';
import { API_DERNIERE_APK } from './config.js';
import { compterEcran, suivreConnexions } from './stats.js';

// Ouverte depuis l'écran d'accueil (app web) : on va directement au site.
if (modeEcranAccueil()) location.replace('../');
// Statistiques anonymes (contrat) : onglet « installer », réservé au site ; une connexion au chargement et au retour
// sur l'onglet après 30 minutes. Refus : interrupteur de #/notifications.
else {
  suivreConnexions(() => 'installer');
  compterEcran('installer');
}

const p = detecterPlateforme({ ua: navigator.userAgent, pointsTactiles: navigator.maxTouchPoints || 0 });
const corps = document.body;
// ?pour=android|iphone|web : pour montrer la page comme sur un autre appareil (lien envoyé, test).
const demande = new URLSearchParams(location.search).get('pour');

// 1. Les 3 versions : celle de l'appareil d'abord, marquée « Pour cet appareil » ; les 3 restent toujours visibles.
const ordre = ordreVersions(p.os, demande);
const liste = document.querySelector('.inst-versions');
for (const v of ordre) {
  const li = liste.querySelector(`[data-version="${v.id}"]`);
  li.classList.toggle('inst-version-ici', v.pourCetAppareil);
  li.querySelector('.inst-pour-ici').hidden = !v.pourCetAppareil;
  liste.appendChild(li);
}
corps.dataset.version = ordre[0].id;

// 2. Les étapes : sur téléphone, seules celles de l'appareil (les autres à un toucher) ; sur ordinateur, toutes, avec le QR code en haut.
const choix = document.querySelector('.inst-choix');
const boutons = [...document.querySelectorAll('.inst-choix-btn')];
function montrer(pour) {
  corps.dataset.pour = pour;
  boutons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pour === pour)));
}
montrer(ordre[0].id === 'web' ? 'tout' : ordre[0].id);
if (corps.dataset.pour !== 'tout') {
  choix.hidden = false;
  boutons.forEach((b) => b.addEventListener('click', () => montrer(b.dataset.pour)));
  // Sur téléphone, le QR code (pour un autre téléphone) passe en bas.
  document.querySelector('.inst-grille').after(document.querySelector('.inst-qr'));
}
if (p.os === 'ios' && p.safari) document.getElementById('note-safari').hidden = true;

// « Ajouter à l'écran d'accueil » ouvre les étapes Safari ; « Télécharger l'app » montre, en plus, les étapes Android.
document.querySelector('[data-montrer="iphone"]').addEventListener('click', (e) => {
  e.preventDefault();
  if (corps.dataset.pour !== 'tout') montrer('iphone');
  document.getElementById('iphone').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.querySelectorAll('[data-apk]').forEach((a) => a.addEventListener('click', () => {
  if (corps.dataset.pour !== 'tout') montrer('android');
}));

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
  const detail = [`Isoloir ${info.version}`.trim(), info.taille].filter(Boolean).join(' · ');
  document.querySelectorAll('[data-apk]').forEach((a) => { a.href = info.url; });
  document.querySelectorAll('[data-apk-detail]').forEach((s) => { s.textContent = detail; });
}
if (p.os !== 'ios') chercherApk().catch(() => { /* le lien vers la page de la release reste */ });
