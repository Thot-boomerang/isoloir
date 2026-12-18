// Partager (contrat, « Partager ») : article, fiche candidat, dossier, vérification.
// Le lien pointe toujours vers le site public (lisible sur tous les téléphones), jamais vers l'adresse locale.
// Texte partagé : le titre, puis le lien, et « via Isoloir ». Feuille de partage du téléphone (navigator.share),
// sinon copie du lien dans le presse-papiers et un petit message « Lien copié ».
import { h, icone, idValide } from './outils.js';
import { ADRESSE_SITE, ADRESSE_INSTALLER } from './config.js';

const CHEMINS = { article: 'article', candidat: 'candidat', dossier: 'dossier', verification: 'verification' };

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
  return (await copier(d.text, nav)) ? 'copie' : 'echec';
}

async function copier(texte, nav) {
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(texte);
      return true;
    }
  } catch { /* on essaie l'ancienne méthode */ }
  try {
    const zone = h('textarea', { readonly: true, 'aria-hidden': 'true', class: 'copie-cachee' });
    zone.value = texte;
    document.body.appendChild(zone);
    zone.select();
    const ok = document.execCommand('copy');
    zone.remove();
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

/** Bouton « Partager ». `sombre` : sur fond noir (Géopolitique). */
export function boutonPartager(type, id, titre, { sombre = false, classe = '' } = {}) {
  const d = donneesPartage(type, id, titre);
  if (!d) return null;
  return h('button', { type: 'button', class: `btn-action btn-partager${sombre ? ' sombre' : ''} ${classe}`.trim(), onclick: async () => {
    const r = await partager(d);
    if (r === 'copie') annoncer('Lien copié');
    else if (r === 'echec') annoncer('Impossible de copier le lien');
  } }, icone('partager', 18), h('span', null, 'Partager'));
}
