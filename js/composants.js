// Briques d'interface partagées entre les écrans.
import { h, icone, couleurSure, texteSur, initiales, vignette, dateHeure, dateCourte, dateTampon, dateDuJour, misAJour, liste, RUBRIQUES } from './outils.js';
import { imageArticle } from './image-article.js';
import { lienReglages } from './notifications.js';

// Onglet du bas (js/navigation.js) → son adresse ; inconnu : l'accueil.
const REPLI_RETOUR = { accueil: '#/', candidats: '#/candidats', monde: '#/monde', essentiel: '#/essentiel', vraifaux: '#/verifications' };

/**
 * Barre du haut des écrans de détail : bouton retour et titre court.
 * `ongletParDefaut` : où aller sans page du site derrière (lien partagé ouvert directement) : un onglet, ou une adresse `#/…`.
 */
export function barreRetour(titre, ongletParDefaut, sombre = false) {
  const retour = () => {
    if (history.state && history.state.p > 0) history.back();
    else location.hash = String(ongletParDefaut || '').startsWith('#/') ? ongletParDefaut : REPLI_RETOUR[ongletParDefaut] || '#/';
  };
  return h('header', { class: 'barre-retour' + (sombre ? ' sombre' : '') },
    h('button', { class: 'btn-retour', type: 'button', 'aria-label': 'Retour', onclick: retour }, icone('retour', 24)),
    h('span', { class: 'barre-titre' }, titre));
}

/** En-tête coloré des onglets. `edition` : la date du jour bien lisible, et en petit l'heure de la dernière édition. */
export function enTete({ surtitre, titre, edition, sombre }) {
  return h('header', { class: 'entete' + (sombre ? ' sombre' : '') },
    h('p', { class: 'entete-marque' }, h('span', { class: 'logo-point', 'aria-hidden': 'true' }), h('span', { class: 'entete-nom' }, 'Isoloir'), surtitre ? h('span', { class: 'entete-sur' }, h('span', null, ' · '), surtitre) : null, lienReglages()),
    h('h1', { class: 'entete-titre' }, titre),
    edition !== undefined ? dateEdition(edition) : null);
}

/** « Jeudi 18 déc. » en gros, « mis à jour à 11 h 55 » en petit dessous (contrat, « fil.json » : en-tête des écrans d'actualité). */
export function dateEdition(ed, maintenant = new Date()) {
  const maj = ed && misAJour(ed.publie_le, maintenant);
  return h('p', { class: 'entete-date' },
    h('span', { class: 'entete-jour' }, dateDuJour(maintenant)),
    maj ? h('time', { class: 'entete-maj', datetime: ed.publie_le }, maj) : null);
}

/** Bulle ronde d'un candidat (photo ou initiales), libellé = nom_court. Même forme pour tous. */
export function bulle(c, { recent = false, taille = 'normale', lien = true } = {}) {
  const coul = couleurSure(c.couleur);
  const nomCourt = c.nom_court || deduireNomCourt(c.nom);
  const rond = h('span', { class: 'bulle-rond' + (recent ? ' recent' : ''), style: { '--c': coul, '--t': texteSur(coul) } },
    h('span', { class: 'bulle-init', 'aria-hidden': 'true' }, initiales(c.nom)));
  const src = vignette(c.photo_url, taille === 'grande' ? 250 : 120);
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.remove());
    rond.appendChild(img);
  }
  const contenu = [rond, taille === 'grande' ? null : h('span', { class: 'bulle-nom' }, nomCourt)];
  if (!lien) return h('span', { class: 'bulle ' + taille }, contenu);
  return h('a', { class: 'bulle ' + taille, href: `#/candidat/${c.id}`, 'aria-label': c.nom || nomCourt }, contenu);
}

export function deduireNomCourt(nom) {
  const mots = String(nom || '').trim().split(/\s+/);
  return mots.length > 1 ? mots.slice(1).join(' ') : mots[0] || '?';
}

/** Carte d'article dans une liste. `image` : photo ou carte sous le titre (articles monde, listes de Géopolitique). */
export function carteArticle(a, { candidatsParId, dossiersParId, image = false } = {}) {
  const rub = RUBRIQUES[a.rubrique] ? a.rubrique : 'neutre';
  const nbSources = liste(a.sources).length;
  const dossiers = liste(a.dossiers).map((id) => dossiersParId && dossiersParId.get(id)).filter(Boolean);
  const tampon = dateTampon(a.publie_le);
  return h('a', { class: `carte-article rub-${rub}` + (a.importance === 1 ? ' majeur' : ''), href: `#/article/${a.id}` },
    h('p', { class: 'etiquette' }, RUBRIQUES[a.rubrique] || 'Actu', a.nouveau === true ? h('span', { class: 'badge-nouveau' }, 'Nouveau') : null,
      // Tampon de date en haut à droite (22/12/2026) : on voit d'un coup d'œil de quand date l'article.
      tampon ? h('time', { class: 'tampon-date', datetime: a.publie_le, 'aria-label': `Publié : ${tampon}` }, tampon) : null),
    h('h3', { class: 'carte-titre' }, a.titre || 'Sans titre'),
    image ? imageArticle(a, { dansCarte: true }) : null,
    a.chapo ? h('p', { class: 'carte-chapo' }, a.chapo) : null,
    dossiers.length ? h('p', { class: 'carte-fiches' }, 'Fiche : ', dossiers.map((d, i) => [i ? ', ' : '', d.titre])) : null,
    nbSources ? h('p', { class: 'carte-meta' }, `${nbSources} source${nbSources > 1 ? 's' : ''}`) : null);
}

export function chargement() {
  return h('div', { class: 'chargement', role: 'status' }, h('span', { class: 'roue', 'aria-hidden': 'true' }), 'Chargement…');
}

export function messageErreur(err, reessayer) {
  const code = err && err.message;
  const texte = code === 'absent' ? 'Cette page n’existe pas ou plus.'
    : code === 'reseau' ? 'Pas de connexion, et cette page n’a pas encore été enregistrée pour la lecture hors ligne.'
      : 'Les données n’ont pas pu être lues. Réessayez dans un instant.';
  return h('div', { class: 'vide erreur' },
    h('p', null, texte),
    code !== 'absent' && reessayer ? h('button', { class: 'btn', type: 'button', onclick: reessayer }, 'Réessayer') : null,
    h('p', null, h('a', { href: '#/' }, 'Revenir à l’accueil')));
}

export function vide(texte) {
  return h('p', { class: 'vide' }, texte);
}

export function majLe(iso) {
  if (!iso) return null;
  return h('p', { class: 'maj' }, 'Mis à jour le ', iso.includes('T') ? dateHeure(iso, true) : dateCourte(iso));
}

/** Défile jusqu'à un bloc de la page sans toucher à l'adresse (la navigation passe par #/…). */
export function puceAncre(libelle, cible) {
  return h('button', { class: 'puce', type: 'button', onclick: () => {
    const el = document.getElementById(cible);
    if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } }, libelle);
}

/**
 * Sous-onglets collants sous l'en-tête. Ce sont des liens : chaque sous-onglet a son adresse (le retour marche).
 * `items` : [{ id, libelle, href, nb }]. Ils défilent horizontalement si la largeur manque.
 */
export function sousOnglets(items, actif, { sombre = false, label = 'Sous-onglets' } = {}) {
  const rail = h('div', { class: 'sous-onglets-rail' }, items.map((i) => h('a', {
    class: 'sous-onglet' + (typeof i.nb === 'number' && !i.nb ? ' vide-nb' : ''), href: i.href, 'aria-current': i.id === actif ? 'page' : null,
  }, i.libelle, typeof i.nb === 'number' ? h('span', { class: 'sous-onglet-nb' }, String(i.nb)) : null)));
  // Une fois affiché, l'onglet actif est ramené au centre de la barre s'il dépasse.
  requestAnimationFrame(() => {
    const a = rail.querySelector('[aria-current]');
    if (a && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = a.offsetLeft - (rail.clientWidth - a.offsetWidth) / 2;
  });
  return h('nav', { class: 'sous-onglets' + (sombre ? ' sombre' : ''), 'aria-label': label }, rail);
}
