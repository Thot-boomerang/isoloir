// Briques d'interface partagées entre les écrans.
import { h, icone, couleurSure, texteSur, initiales, vignette, dateHeure, dateCourte, dateRelative, liste, RUBRIQUES } from './outils.js';
import { imageArticle } from './image-article.js';
import { lienReglages } from './notifications.js';

/** Barre du haut des écrans de détail : bouton retour et titre court. */
export function barreRetour(titre, ongletParDefaut, sombre = false) {
  const retour = () => {
    if (history.state && history.state.p > 0) history.back();
    else location.hash = ongletParDefaut === 'geopolitique' ? '#/geopolitique' : '#/';
  };
  return h('header', { class: 'barre-retour' + (sombre ? ' sombre' : '') },
    h('button', { class: 'btn-retour', type: 'button', 'aria-label': 'Retour', onclick: retour }, icone('retour', 24)),
    h('span', { class: 'barre-titre' }, titre));
}

/** En-tête coloré des onglets. */
export function enTete({ surtitre, titre, pastille, sombre }) {
  return h('header', { class: 'entete' + (sombre ? ' sombre' : '') },
    h('p', { class: 'entete-marque' }, h('span', { class: 'logo-point', 'aria-hidden': 'true' }), h('span', { class: 'entete-nom' }, 'Isoloir'), surtitre ? h('span', { class: 'entete-sur' }, ' · ', surtitre) : null, lienReglages()),
    h('h1', { class: 'entete-titre' }, titre),
    pastille ? h('p', { class: 'pastille pastille-entete' }, pastille) : null);
}

/** Libellé de l'édition : « L'essentiel de 17 h · 14 déc. à 16 h 40 ». */
export function libelleEdition(ed) {
  if (!ed) return null;
  return [ed.titre_edition || 'Dernière édition', ed.publie_le ? ' · ' + dateHeure(ed.publie_le) : ''].join('');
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
  return h('a', { class: `carte-article rub-${rub}` + (a.importance === 1 ? ' majeur' : ''), href: `#/article/${a.id}` },
    h('p', { class: 'etiquette' }, RUBRIQUES[a.rubrique] || 'Actu', a.nouveau ? h('span', { class: 'badge-nouveau' }, 'Nouveau') : null),
    h('h3', { class: 'carte-titre' }, a.titre || 'Sans titre'),
    image ? imageArticle(a, { dansCarte: true }) : null,
    a.chapo ? h('p', { class: 'carte-chapo' }, a.chapo) : null,
    dossiers.length ? h('p', { class: 'carte-fiches' }, 'Fiche : ', dossiers.map((d, i) => [i ? ', ' : '', d.titre])) : null,
    h('p', { class: 'carte-meta' },
      a.publie_le && dateRelative(a.publie_le) ? h('time', { datetime: a.publie_le }, dateRelative(a.publie_le)) : null,
      a.publie_le && dateRelative(a.publie_le) && nbSources ? ' · ' : null,
      nbSources ? `${nbSources} source${nbSources > 1 ? 's' : ''}` : null));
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
