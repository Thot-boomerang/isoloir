// Ligne discrète « Partager → Sur l'écran d'accueil », pour Safari sur iPhone / iPad,
// lors de la première visite seulement, jamais une fois le site ouvert depuis l'écran d'accueil.
import { h, icone } from './outils.js';
import { modeEcranAccueil, plateformeActuelle } from './plateforme.js';

export { modeEcranAccueil };

const CLE = 'actu.aideInstallationVue';

function safariIos() {
  const p = plateformeActuelle();
  return p.os === 'ios' && p.safari;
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
    h('span', null, 'Pour l’avoir comme une app : ', h('strong', null, 'Partager'), ' → ', h('strong', null, 'Sur l’écran d’accueil'), '. ', h('a', { href: 'installer/' }, 'Voir comment')),
    h('button', { type: 'button', class: 'btn-fermer', 'aria-label': 'Masquer ce conseil', onclick: () => { afficherCetteVisite = false; el.remove(); } }, icone('fermer', 18)));
  return el;
}
