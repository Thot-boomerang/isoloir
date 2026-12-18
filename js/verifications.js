// « Vrai ou faux ? » (contrat, « verifications.json ») : une déclaration d'un candidat, vérifiée à partir des faits.
// Carte sur l'accueil Présidentielle, liste #/verifications, détail #/verification/<id>, et rappel sur la fiche du candidat.
// Verdict en badge à 6 niveaux, couleurs calmes et lisibles (texte foncé sur fond clair, contraste ≥ 4,5:1),
// toujours avec un mot et un signe : la couleur n'est jamais seule à porter le sens.
import { h, icone, md, liste, listeSources, lienExterne, nomCourtSource, dateCourte } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, deduireNomCourt } from './composants.js';
import { boutonPartager } from './partager.js';
import { soulignerPage } from './glossaire.js';

export const VERDICTS = {
  vrai: { libelle: 'Vrai', icone: 'coche', sens: 'Ce qui est dit correspond aux faits.' },
  plutot_vrai: { libelle: 'Plutôt vrai', icone: 'coche', sens: 'Juste pour l’essentiel, avec une imprécision.' },
  trompeur: { libelle: 'Trompeur', icone: 'attention', sens: 'Le chiffre est exact, mais présenté de façon à tromper.' },
  plutot_faux: { libelle: 'Plutôt faux', icone: 'tilde', sens: 'L’essentiel ne correspond pas aux faits.' },
  faux: { libelle: 'Faux', icone: 'fermer', sens: 'Les faits disent le contraire.' },
  inverifiable: { libelle: 'Invérifiable', icone: 'question', sens: 'Aucune donnée fiable ne permet de trancher.' },
};

export function badgeVerdict(verdict, grand = false) {
  const v = VERDICTS[verdict];
  if (!v) return null;
  return h('span', { class: `badge-verdict verdict-${verdict}${grand ? ' grand' : ''}` }, icone(v.icone, grand ? 18 : 14), v.libelle);
}

/** Qui, quand, où : « Jean Dupont, le 15 déc. 2026, sur France Inter ». */
export function quiQuandOu(v, c) {
  return [c ? c.nom : null, v.dite_le ? `le ${dateCourte(v.dite_le)}` : null, v.contexte].filter(Boolean).join(', ');
}

async function donnees() {
  const [verifs, index] = await Promise.all([D.verificationsLues(), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  return { verifs, parId: new Map(liste(index.candidats).filter((c) => c && c.id).map((c) => [c.id, c])) };
}

// ---------- Accueil ----------

/** Carte de l'accueil : la dernière vérification, vers la liste. Rien sans vérification. */
export async function carteVraiFaux() {
  const { verifs, parId } = await donnees().catch(() => ({ verifs: null }));
  if (!verifs || !verifs.length) return null;
  const v = verifs[0];
  const c = parId.get(v.candidat);
  return h('a', { class: 'carte-entree carte-vraifaux', href: '#/verifications' },
    h('span', { class: 'carte-entree-icone', 'aria-hidden': 'true' }, icone('verif', 24)),
    h('span', { class: 'carte-entree-texte' },
      h('span', { class: 'carte-entree-sur' }, 'Vrai ou faux ?'),
      h('strong', { class: 'carte-entree-titre vraifaux-citation' }, '« ', v.citation, ' »'),
      h('span', { class: 'vraifaux-pied' }, badgeVerdict(v.verdict), c ? h('span', { class: 'carte-entree-detail' }, c.nom_court || deduireNomCourt(c.nom)) : null),
      h('span', { class: 'carte-entree-detail' }, verifs.length > 1 ? `Les ${verifs.length} déclarations vérifiées` : 'Une déclaration vérifiée chaque samedi')),
    icone('suite', 22));
}

// ---------- Liste ----------

export async function vueVerifications() {
  const { verifs, parId } = await donnees();
  const page = h('div', { class: 'page page-verifs' }, barreRetour('Vrai ou faux ?', 'presidentielle'));
  const contenu = h('div', { class: 'contenu' }, h('h1', { class: 'titre-page' }, 'Vrai ou faux ?'));
  page.appendChild(contenu);
  if (!verifs || !verifs.length) {
    contenu.appendChild(vide('« Vrai ou faux ? » arrive bientôt : chaque samedi, une déclaration d’un candidat vérifiée à partir des faits.'));
    return page;
  }
  contenu.append(
    h('p', { class: 'aide verifs-intro' }, 'Chaque samedi, une déclaration publique d’un candidat, vérifiée à partir des chiffres officiels et des cellules de vérification. Des déclarations marquantes de tous les bords, vraies comme fausses.'),
    echelle(),
    h('div', { class: 'liste-cartes' }, verifs.map((v) => carteVerification(v, parId.get(v.candidat)))));
  return page;
}

/** Légende des 6 verdicts (dépliable). */
function echelle() {
  return h('details', { class: 'verifs-echelle' },
    h('summary', null, icone('info', 18), 'Que veulent dire les verdicts ?'),
    h('dl', null, Object.entries(VERDICTS).map(([k, v]) => [h('dt', null, badgeVerdict(k)), h('dd', null, v.sens)])));
}

/** Carte d'une vérification dans une liste (liste complète ou fiche du candidat). */
export function carteVerification(v, c, { avecCandidat = true } = {}) {
  return h('a', { class: 'carte-verif', href: `#/verification/${v.id}` },
    avecCandidat && c ? h('span', { class: 'carte-verif-qui' }, bulle(c, { taille: 'tete', lien: false }), h('span', null, c.nom)) : null,
    h('span', { class: 'carte-verif-citation' }, '« ', v.citation, ' »'),
    h('span', { class: 'carte-verif-pied' }, badgeVerdict(v.verdict),
      v.dite_le ? h('span', { class: 'carte-verif-date' }, `Dit le ${dateCourte(v.dite_le)}`) : null),
    v.en_bref ? h('span', { class: 'carte-verif-bref' }, v.en_bref) : null);
}

// ---------- Détail ----------

export async function vueVerification({ id }) {
  const { verifs, parId } = await donnees();
  const v = liste(verifs).find((x) => x.id === id);
  if (!v) throw new Error('absent');
  const c = parId.get(v.candidat);
  const src = v.source_citation;
  const corps = h('div', { class: 'contenu verif-corps' },
    h('section', { class: 'verif-verdict' },
      h('p', { class: 'etiquette' }, 'Verdict'),
      badgeVerdict(v.verdict, true),
      v.en_bref ? h('p', { class: 'verif-bref' }, v.en_bref) : null),
    v.explication ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, 'Ce que disent les faits'), md(v.explication, 'md texte-article')) : null,
    v.sources.length ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, 'Sources'), listeSources(v.sources)) : null,
    h('div', { class: 'actions-page' },
      boutonPartager('verification', v.id, `Vrai ou faux ? « ${v.citation} »${c ? ` (${c.nom})` : ''}`),
      c ? h('a', { class: 'btn-action', href: `#/candidat/${c.id}` }, icone('suite', 18), h('span', null, `La fiche de ${c.nom_court || deduireNomCourt(c.nom)}`)) : null),
    h('p', { class: 'aide verif-note' }, h('a', { href: '#/verifications' }, 'Toutes les vérifications'), v.date ? ` · Vérification publiée le ${dateCourte(v.date)}` : null));
  await soulignerPage([corps.querySelector('.verif-bref'), corps.querySelector('.texte-article')].filter(Boolean));
  return h('div', { class: 'page page-verif' },
    barreRetour('Vrai ou faux ?', 'presidentielle'),
    h('header', { class: 'entete-verif' },
      h('h1', { class: 'cache-visuel' }, c ? `Vrai ou faux ? Une déclaration de ${c.nom}` : 'Vrai ou faux ?'),
      h('p', { class: 'etiquette', 'aria-hidden': 'true' }, 'Vrai ou faux ?'),
      c ? h('a', { class: 'verif-qui', href: `#/candidat/${c.id}` }, bulle(c, { taille: 'tete', lien: false }), h('span', null, c.nom)) : null,
      h('figure', { class: 'verif-citation' },
        h('blockquote', null, h('p', { class: 'verif-citation-texte' }, '« ', v.citation, ' »')),
        h('figcaption', null, '— ', quiQuandOu(v, c) || 'Déclaration publique',
          src ? h('span', { class: 'verif-source-citation' }, lienExterne(src.url, `Où l’entendre ou la lire : ${nomCourtSource(src)}`)) : null))),
    corps);
}

// ---------- Fiche candidat ----------

/** Section « Vrai ou faux ? » de la fiche : ses déclarations vérifiées (rien s'il n'y en a pas). */
export async function blocVerificationsCandidat(c) {
  const verifs = liste(await D.verificationsLues().catch(() => null)).filter((v) => v.candidat === c.id);
  if (!verifs.length) return null;
  return h('section', { class: 'bloc-fiche' },
    h('h2', { class: 'titre-fiche' }, 'Vrai ou faux ?'),
    h('p', { class: 'aide' }, verifs.length > 1 ? `${verifs.length} de ses déclarations vérifiées à partir des faits.` : 'Une de ses déclarations, vérifiée à partir des faits.'),
    h('div', { class: 'liste-cartes' }, verifs.slice(0, 3).map((v) => carteVerification(v, c, { avecCandidat: false }))),
    h('a', { class: 'lien-suite', href: '#/verifications' }, 'Toutes les vérifications', icone('suite', 18)));
}
