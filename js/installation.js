// Ligne discrète « Partager → Sur l'écran d'accueil », pour Safari sur iPhone / iPad,
// lors de la première visite seulement, jamais une fois le site ouvert depuis l'écran d'accueil.
import { h, icone } from './outils.js';

const CLE = 'actu.aideInstallationVue';

export const modeEcranAccueil = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function safariIos() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // Les autres navigateurs iOS (Chrome, Firefox, Edge…) ajoutent leur marque à l'agent utilisateur.
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
}

let afficherCetteVisite = null;

export function aideInstallation() {
  if (afficherCetteVisite === null) {
    let dejaVue = false;
    try { dejaVue = localStorage.getItem(CLE) === '1'; localStorage.setItem(CLE, '1'); } catch { /* navigation privée */ }
    // Test local : « ?aide » force l'affichage dans un navigateur de bureau.
    const forcer = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('aide');
    afficherCetteVisite = forcer || (!dejaVue && !modeEcranAccueil() && safariIos());
  }
  if (!afficherCetteVisite) return null;
  const el = h('p', { class: 'aide-installation' },
    icone('partager', 18),
    h('span', null, 'Pour l’avoir comme une app : ', h('strong', null, 'Partager'), ' → ', h('strong', null, 'Sur l’écran d’accueil'), '.'),
    h('button', { type: 'button', class: 'btn-fermer', 'aria-label': 'Masquer ce conseil', onclick: () => { afficherCetteVisite = false; el.remove(); } }, icone('fermer', 18)));
  return el;
}
