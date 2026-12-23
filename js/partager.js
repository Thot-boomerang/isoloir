// Partager (contrat, « Partager ») : article, fiche candidat, dossier, vérification, grand format.
// Le lien pointe toujours vers le site public (lisible sur tous les téléphones), jamais vers l'adresse locale.
// Texte partagé : le titre, puis le lien, et « via Isoloir ». Feuille de partage du téléphone (navigator.share),
// sinon copie du lien dans le presse-papiers et un petit message « Lien copié ».
import { h, icone, idValide } from './outils.js';
import { ADRESSE_SITE, ADRESSE_INSTALLER } from './config.js';

const CHEMINS = { article: 'article', candidat: 'candidat', dossier: 'dossier', verification: 'verification', 'grand-format': 'grand-format' };

/** Lien public d'une page : `…/isoloir/#/article/<id>`. Null si le type ou l'identifiant ne vont pas. */
export function lienPartage(type, id, base = ADRESSE_SITE) {
  if (!CHEMINS[type] || !idValide(id)) return null;
  return `${String(base).replace(/\/*$/, '/')}#/${CHEMINS[type]}/${id}`;
}

/** Ce qu'on envoie à la feuille de partage : `{ title, text, url }`. `text` = titre, lien, « via Isoloir » (une ligne chacun). */
export function donneesPartage(type, id, titre, base = ADRESSE_SITE) {
  const url = lienPartage(type, id, base);
  if (!url) return null;
  const t = String(titre || 'Isoloir').replace(/\s+/g, ' ').trim();
  return { title: t, text: `${t}\n${url}\nvia Isoloir`, url };
}

/**
 * « Inviter des amis » : le lien de la page d'installation, avec un texte qui présente les 3 versions.
 * Même forme que donneesPartage : `{ title, text, url }`, le lien dans le texte.
 */
export function donneesInvitation(lien = ADRESSE_INSTALLER) {
  const text = [
    'Isoloir : la présidentielle 2027 et le monde, expliqués simplement. Gratuit, sans pub, sans compte.',
    'Il existe en 3 versions :',
    '• Android : l’app à télécharger',
    '• iPhone : le site à ajouter à l’écran d’accueil depuis Safari',
    '• Web : dans n’importe quel navigateur, sur ordinateur aussi',
    `Pour choisir la tienne : ${lien}`,
  ].join('\n');
  return { title: 'Isoloir', text, url: lien };
}

/**
 * Partage : la feuille du téléphone si elle existe (titre et texte complet, sans `url` à part : certaines apps
 * l'ajouteraient une deuxième fois), sinon la copie du texte. Renvoie 'partage', 'annule', 'copie' ou 'echec'.
 */
export async function partager(d, nav = navigator) {
  if (!d) return 'echec';
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title: d.title, text: d.text });
      return 'partage';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'annule';
      // Autre refus (pas de geste, type refusé) : on copie.
    }
  }
  return (await copierTexte(d.text, nav)) ? 'copie' : 'echec';
}

/**
 * Copie un texte dans le presse-papiers. Vrai si c'est fait. `dans` : où poser le champ caché de l'ancienne méthode
 * (une fenêtre ouverte rend le reste de la page inerte : il faut alors le poser dedans).
 */
export async function copierTexte(texte, nav = navigator, dans = document.body) {
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(texte);
      return true;
    }
  } catch { /* on essaie l'ancienne méthode */ }
  try {
    const zone = h('textarea', { readonly: true, 'aria-hidden': 'true', class: 'copie-cachee' });
    zone.value = texte;
    const avant = document.activeElement;
    dans.appendChild(zone);
    zone.select();
    const ok = document.execCommand('copy');
    zone.remove();
    if (avant && avant.focus) avant.focus({ preventScroll: true });
    return ok;
  } catch { return false; }
}

let minuterie = 0;
/** Petit message en bas de l'écran (« Lien copié »), lu par les lecteurs d'écran. */
export function annoncer(texte) {
  let el = document.getElementById('message-bref');
  if (!el) {
    el = h('p', { id: 'message-bref', class: 'message-bref', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(el);
  }
  el.textContent = texte;
  el.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => el.classList.remove('visible'), 2600);
}

/**
 * Bouton « Partager ». `sombre` : sur fond noir (Géopolitique). `story` (articles et grands formats) : la fonction qui
 * ouvre la story ; le bouton propose alors « Envoyer le lien » et « Mettre en story » au lieu de partager tout de suite.
 */
export function boutonPartager(type, id, titre, { sombre = false, classe = '', story = null } = {}) {
  const d = donneesPartage(type, id, titre);
  if (!d) return null;
  const envoyer = async () => {
    const r = await partager(d);
    if (r === 'copie') annoncer('Lien copié');
    else if (r === 'echec') annoncer('Impossible de copier le lien');
  };
  const bouton = h('button', { type: 'button', class: `btn-action btn-partager${sombre ? ' sombre' : ''} ${classe}`.trim() }, icone('partager', 18), h('span', null, 'Partager'));
  if (!story) { bouton.addEventListener('click', envoyer); return bouton; }
  return menuPartager(bouton, [['lien', 'Envoyer le lien', envoyer], ['story', 'Mettre en story', story]]);
}

/** Petit menu sous un bouton. `choix` : [icône, libellé, action] ; l'action part dans le toucher lui-même (iOS l'exige). */
function menuPartager(bouton, choix) {
  const lignes = choix.map(([ic, libelle, action]) => h('button', { type: 'button', class: 'menu-partage-choix', role: 'menuitem', tabindex: '-1', onclick: () => { fermer(true); action(); } },
    icone(ic, 20), h('span', null, libelle)));
  const menu = h('div', { class: 'menu-partage', role: 'menu', 'aria-label': 'Partager', hidden: true }, lignes);
  const bloc = h('div', { class: 'bloc-partage' }, bouton, menu);
  bouton.setAttribute('aria-haspopup', 'menu');
  bouton.setAttribute('aria-expanded', 'false');

  const dehors = (e) => { if (!bloc.contains(e.target)) fermer(false); };
  function fermer(rendreFocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    bouton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', dehors, true);
    window.removeEventListener('hashchange', partir);
    if (rendreFocus) bouton.focus({ preventScroll: true });
  }
  function partir() { fermer(false); }
  function ouvrir() {
    menu.hidden = false;
    // Aligné sur le bouton, sans jamais sortir de l'écran à droite.
    menu.style.left = '0px';
    const trop = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
    if (trop > 0) menu.style.left = `${-Math.ceil(trop)}px`;
    bouton.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', dehors, true);
    window.addEventListener('hashchange', partir);
    lignes[0].focus({ preventScroll: true });
    menu.scrollIntoView({ block: 'nearest' });
  }
  bouton.addEventListener('click', () => { if (menu.hidden) ouvrir(); else fermer(true); });
  bloc.addEventListener('focusout', (e) => { if (e.relatedTarget && !bloc.contains(e.relatedTarget)) fermer(false); });
  menu.addEventListener('keydown', (e) => {
    const i = lignes.indexOf(document.activeElement);
    const vers = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: lignes.length - 1 }[e.key];
    if (e.key === 'Escape') fermer(true);
    else if (vers !== undefined) lignes[(vers + lignes.length) % lignes.length].focus();
    else return;
    e.preventDefault();
  });
  return bloc;
}
