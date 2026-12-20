// Page « Installer Isoloir » (installer/index.html) : les 3 versions (Android, iPhone, Web), celle de l'appareil en premier,
// le QR code vers la page elle-même, les étapes illustrées et le dernier APK publié.
// Sans JavaScript, la page montre tout (les 3 versions dans l'ordre Android, iPhone, Web, puis toutes les étapes).
import { detecterPlateforme, modeEcranAccueil, choisirApk, ordreVersions, navigateurIntegre, navigateurConseille, gesteSortie, APPS_INTEGREES } from './plateforme.js';
import { qrSvg } from './qr.js';
import { typo } from './outils.js';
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

// 0. Navigateur intégré d'une app (Messenger, Instagram, Facebook, Snapchat…) : il n'installe rien et ne garde rien.
// D'abord, en grand : rouvrir la page dans Safari (iPhone) ou Chrome (Android), avec le geste vérifié de l'app,
// sinon une consigne générale, et « Copier le lien » en secours. `?integre=<app>` le montre (test, captures).
const ici = new URL(location.href);
ici.search = ''; ici.hash = '';
const simule = new URLSearchParams(location.search).get('integre');
const integre = Object.hasOwn(APPS_INTEGREES, simule || '')
  ? { app: simule, nom: APPS_INTEGREES[simule], os: demande === 'iphone' ? 'ios' : demande === 'android' ? 'android' : p.os }
  : navigateurIntegre({ ua: navigator.userAgent, pointsTactiles: navigator.maxTouchPoints || 0, ecranAccueil: modeEcranAccueil() });
if (integre) {
  const nav = navigateurConseille(integre.os);
  const geste = gesteSortie(integre.app, integre.os);
  corps.classList.add('dans-une-app');
  document.getElementById('inst-integre').hidden = false;
  document.getElementById('titre-integre').textContent = nav === 'votre navigateur' ? 'Ouvrez cette page dans votre navigateur' : `Ouvrez cette page dans ${nav}`;
  document.getElementById('integre-pourquoi').textContent = typo(integre.app === 'autre'
    ? 'Cette page est ouverte dans le navigateur d’une app. Il ne peut pas installer Isoloir et ne garde pas vos résultats.'
    : `Cette page est ouverte dans le navigateur ${/^[aeiouyéèAEIOUYÉ]/.test(integre.nom) ? 'd’' : 'de '}${integre.nom}. Il ne peut pas installer Isoloir et ne garde pas vos résultats.`);
  document.getElementById('integre-etapes').replaceChildren(...geste.etapes.map((t, i) => {
    const li = document.createElement('li');
    if (geste.verifie) li.appendChild(illustrationMenu(i));
    const span = document.createElement('span');
    span.textContent = typo(t);
    li.appendChild(span);
    return li;
  }));
  document.getElementById('integre-source').textContent = typo(geste.verifie
    ? `D’après l’aide officielle ${integre.app === 'instagram' ? 'd’Instagram' : 'de Facebook'} (consultée le 18 décembre 2026). Les menus changent parfois d’une version à l’autre : si vous ne trouvez pas, copiez le lien.`
    : 'Chaque app range ce menu à sa façon : le plus sûr est de copier le lien.');
}
brancherCopie(document.getElementById('integre-copier'), document.getElementById('integre-message'), false);
brancherCopie(document.getElementById('envoyer-lien'), document.getElementById('envoyer-message'), true);

/** Petite illustration d'une étape : le menu « ··· » en haut à droite (0), puis la ligne à choisir (1). */
function illustrationMenu(etape) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'ill-menu');
  svg.setAttribute('aria-hidden', 'true');
  const forme = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
    return el;
  };
  forme('rect', { class: 'ill-cadre', x: 3, y: 3, width: 58, height: 58, rx: 10 });
  if (etape === 2) {
    // Le vrai navigateur : une barre d'adresse et le globe du web.
    forme('rect', { class: 'ill-barre', x: 6, y: 6, width: 52, height: 12, rx: 6 });
    forme('rect', { class: 'ill-gris', x: 12, y: 10, width: 34, height: 4, rx: 2 });
    forme('circle', { class: 'ill-repere', cx: 32, cy: 39, r: 13 });
    forme('path', { class: 'ill-trait', d: 'M19 39h26M32 26c-4.5 4-4.5 22 0 26M32 26c4.5 4 4.5 22 0 26' });
    return svg;
  }
  forme('rect', { class: 'ill-barre', x: 6, y: 6, width: 52, height: 12, rx: 4 });
  forme('rect', { class: 'ill-gris', x: 10, y: 10, width: 20, height: 4, rx: 2 });
  [44, 49, 54].forEach((cx) => forme('circle', { class: 'ill-primaire', cx, cy: 12, r: 1.8 }));
  if (etape === 0) forme('circle', { class: 'ill-repere', cx: 49, cy: 12, r: 8 });
  else {
    forme('rect', { class: 'ill-boite', x: 18, y: 20, width: 40, height: 34, rx: 5 });
    forme('rect', { class: 'ill-gris', x: 22, y: 26, width: 26, height: 3.5, rx: 1.75 });
    forme('rect', { class: 'ill-actif', x: 22, y: 35, width: 30, height: 3.5, rx: 1.75 });
    forme('rect', { class: 'ill-gris', x: 22, y: 44, width: 22, height: 3.5, rx: 1.75 });
    forme('rect', { class: 'ill-repere', x: 19.5, y: 31, width: 37, height: 11.5, rx: 5.75 });
  }
  return svg;
}

/**
 * « Copier le lien » (navigateur intégré) et « Envoyer le lien » (feuille de partage si elle existe, sinon copie).
 * Le lien est celui de cette page, sans paramètre.
 */
function brancherCopie(bouton, message, partagerSiPossible) {
  if (!bouton) return;
  bouton.addEventListener('click', async () => {
    const lien = ici.href.replace(/\/index\.html$/, '/');
    if (partagerSiPossible && typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Installer Isoloir', text: `Isoloir : ${lien}` }); message.textContent = ''; return; } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    let ok = false;
    try { await navigator.clipboard.writeText(lien); ok = true; } catch {
      try {
        const zone = document.createElement('textarea');
        zone.value = lien; zone.readOnly = true; zone.className = 'copie-cachee';
        document.body.appendChild(zone); zone.select(); ok = document.execCommand('copy'); zone.remove();
      } catch { ok = false; }
    }
    message.textContent = typo(ok
      ? (partagerSiPossible ? 'Lien copié : collez-le dans un message ou un e-mail pour vous l’envoyer.' : `Lien copié. Ouvrez ${navigateurConseille((integre && integre.os) || p.os)}, touchez la barre d’adresse et collez-le.`)
      : `Copie impossible : recopiez l’adresse ${ici.host}${ici.pathname.replace(/\/(index\.html)?$/, '')}`);
  });
}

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
  // Les onglets juste sous le titre « 3 versions », puis la carte de la version choisie ; « Le mieux… » et le QR code
  // (pour un autre téléphone) passent en bas, après les étapes (20/12/2026, onglets en haut comme avant le lot 41).
  document.getElementById('titre-versions').after(choix);
  document.querySelector('.inst-grille').after(document.querySelector('.inst-pourquoi'), document.querySelector('.inst-qr'));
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
