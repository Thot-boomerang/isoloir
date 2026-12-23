// Image en grand (Grand format) : plein écran sur fond noir, l'image entière puis zoom à deux doigts, molette, double
// toucher (ou touches + et −), et glisser une fois agrandie. Se ferme avec le bouton, Échap, un toucher hors de l'image,
// ou en changeant de page. Aucune dépendance ; les positions passent par `style` en JavaScript (compatible avec la CSP).
import { h, icone } from './outils.js';

export const ZOOM_MAX = 5;
const ZOOM_DOUBLE = 2.5;

/**
 * Zoom d'un facteur `f` autour du point (`px`, `py`), mesuré depuis le centre de la zone. `t` : `{ e, x, y }` (échelle et
 * décalage) ; `image` et `zone` : `{ l, h }`, tailles affichées sans zoom. L'image agrandie ne quitte jamais l'écran.
 */
export function zoomer(t, f, px, py, image, zone) {
  const e = Math.min(ZOOM_MAX, Math.max(1, t.e * f));
  const r = e / t.e;
  return borner({ e, x: px - (px - t.x) * r, y: py - (py - t.y) * r }, image, zone);
}

/** Décalage ramené dans les limites : centré tant que l'image tient dans la zone, sinon bord à bord au plus. */
export function borner(t, image, zone) {
  const max = (i, z) => Math.max(0, (i * t.e - z) / 2);
  const entre = (v, m) => Math.min(m, Math.max(-m, v)) || 0;
  return { e: t.e, x: entre(t.x, max(image.l, zone.l)), y: entre(t.y, max(image.h, zone.h)) };
}

/** Vrai si le navigateur sait ouvrir une fenêtre plein écran (<dialog>, Safari 15.4 et plus). Sinon l'image reste simple. */
export const loupePossible = () => typeof HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function';

/**
 * Montre une fenêtre plein écran : page figée derrière, fermée (et retirée) par Échap, un changement de page ou `close()`.
 * Sert à l'image en grand et à l'aperçu d'une story. `quandFermee` : appelée une fois la fenêtre retirée.
 */
export function montrerFenetre(fenetre, quandFermee = null) {
  const quitter = () => { if (fenetre.open) fenetre.close(); };
  window.addEventListener('hashchange', quitter);
  fenetre.addEventListener('close', () => {
    window.removeEventListener('hashchange', quitter);
    document.documentElement.classList.remove('page-figee');
    fenetre.remove();
    if (quandFermee) quandFermee();
  }, { once: true });
  document.body.appendChild(fenetre);
  document.documentElement.classList.add('page-figee');
  fenetre.showModal();
}

/** Ouvre l'image en grand. `clair` : fond blanc sous l'image (cartes et graphiques). Renvoie la fenêtre. */
export function ouvrirLoupe({ src, alt = '', legende = '', clair = false }) {
  const img = h('img', { class: 'loupe-image' + (clair ? ' clair' : ''), src, alt, draggable: 'false', referrerpolicy: 'no-referrer' });
  const zone = h('div', { class: 'loupe-zone' }, img);
  const fermer = h('button', { type: 'button', class: 'loupe-fermer', 'aria-label': 'Fermer l’image' }, icone('fermer', 24));
  const fenetre = h('dialog', { class: 'loupe', 'aria-label': 'Image en grand' }, zone, legende ? h('p', { class: 'loupe-legende' }, legende) : null, fermer);

  let t = { e: 1, x: 0, y: 0 };
  const tailles = () => [{ l: img.offsetWidth, h: img.offsetHeight }, { l: zone.clientWidth, h: zone.clientHeight }];
  const poser = (nouveau) => {
    t = nouveau;
    img.style.transform = t.e === 1 ? '' : `translate(${t.x}px, ${t.y}px) scale(${t.e})`;
    zone.classList.toggle('agrandie', t.e > 1);
  };
  // Point de l'écran, mesuré depuis le centre de la zone.
  const depuisCentre = (x, y) => { const r = zone.getBoundingClientRect(); return [x - r.left - r.width / 2, y - r.top - r.height / 2]; };
  const zoomA = (f, x, y) => poser(zoomer(t, f, ...depuisCentre(x, y), ...tailles()));
  const zoomCentre = (f) => poser(zoomer(t, f, 0, 0, ...tailles()));

  const doigts = new Map();
  let bouge = false;
  let dernierToucher = null;
  zone.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (!doigts.size) bouge = false;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (doigts.size > 1) bouge = true;
    try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ }
  });
  zone.addEventListener('pointermove', (e) => {
    const p = doigts.get(e.pointerId);
    if (!p) return;
    const autre = [...doigts].find(([id]) => id !== e.pointerId);
    if (autre) {
      const a = autre[1];
      const avant = Math.hypot(p.x - a.x, p.y - a.y);
      const apres = Math.hypot(e.clientX - a.x, e.clientY - a.y);
      // Les deux doigts qui se déplacent ensemble font aussi glisser l'image.
      const glisse = borner({ e: t.e, x: t.x + (e.clientX - p.x) / 2, y: t.y + (e.clientY - p.y) / 2 }, ...tailles());
      t = glisse;
      zoomA(avant > 0 ? apres / avant : 1, (e.clientX + a.x) / 2, (e.clientY + a.y) / 2);
    } else {
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) bouge = true;
      if (t.e > 1) poser(borner({ e: t.e, x: t.x + e.clientX - p.x, y: t.y + e.clientY - p.y }, ...tailles()));
    }
    p.x = e.clientX; p.y = e.clientY;
  });
  const lever = (e) => {
    if (!doigts.delete(e.pointerId) || doigts.size || bouge || e.type === 'pointercancel') return;
    const r = img.getBoundingClientRect();
    const dedans = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!dedans) { e.preventDefault(); fenetre.close(); return; }
    const d = dernierToucher;
    if (d && e.timeStamp - d.quand < 350 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 40) {
      dernierToucher = null;
      if (t.e > 1) poser({ e: 1, x: 0, y: 0 }); else zoomA(ZOOM_DOUBLE, e.clientX, e.clientY);
    } else dernierToucher = { quand: e.timeStamp, x: e.clientX, y: e.clientY };
  };
  zone.addEventListener('pointerup', lever);
  zone.addEventListener('pointercancel', lever);
  zone.addEventListener('wheel', (e) => { e.preventDefault(); zoomA(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY); }, { passive: false });
  fenetre.addEventListener('keydown', (e) => {
    if (e.key === '+' || e.key === '=') zoomCentre(1.4);
    else if (e.key === '-') zoomCentre(1 / 1.4);
    else if (e.key === '0') poser({ e: 1, x: 0, y: 0 });
    else return;
    e.preventDefault();
  });

  const recaler = () => poser(borner(t, ...tailles()));
  fermer.addEventListener('click', () => fenetre.close());
  window.addEventListener('resize', recaler);
  montrerFenetre(fenetre, () => window.removeEventListener('resize', recaler));
  return fenetre;
}
