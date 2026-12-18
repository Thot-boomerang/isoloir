// « Vrai ou faux ? » (contrat, « verifications.json », rumeurs ajoutées le 18/12/2026) : déclarations de candidats et
// rumeurs, vérifiées à partir des faits. Onglet « Vrai/Faux » de la barre du bas (#/verifications, comme l'app 1.12),
// détail #/verification/<id> (adresse des liens partagés), carte sur l'accueil Présidentielle et rappel sur la fiche.
// Verdict en tampon à 6 niveaux, couleurs calmes et lisibles (texte foncé sur fond clair, contraste ≥ 4,5:1),
// toujours avec un mot et un signe : la couleur n'est jamais seule à porter le sens.
import { h, icone, md, liste, listeSources, lienExterne, nomCourtSource, dateCourte } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, enTete, deduireNomCourt } from './composants.js';
import { boutonPartager } from './partager.js';
import { soulignerPage } from './glossaire.js';

export const VERDICTS = {
  vrai: { libelle: 'Vrai', icone: 'coche', sens: 'Les faits confirment ce qui est dit.' },
  plutot_vrai: { libelle: 'Plutôt vrai', icone: 'coche', sens: 'Juste pour l’essentiel, avec une imprécision.' },
  trompeur: { libelle: 'Trompeur', icone: 'attention', sens: 'Chiffre ou image exacts, mais présentés pour tromper (photo sortie de son contexte, vieille vidéo…).' },
  plutot_faux: { libelle: 'Plutôt faux', icone: 'tilde', sens: 'Une part de vrai, mais l’essentiel est faux.' },
  faux: { libelle: 'Faux', icone: 'fermer', sens: 'Les faits contredisent ce qui est dit.' },
  inverifiable: { libelle: 'Invérifiable', icone: 'question', sens: 'Aucune donnée fiable ne permet de trancher.' },
};

export const NEUTRALITE = 'Les déclarations sont choisies parmi tous les bords, parce qu’elles ont marqué la campagne, pas pour équilibrer les verdicts : pas plus de 2 par candidat sur 8 semaines. Les rumeurs sont vérifiées quel que soit le camp qu’elles visent ou servent.';
export const REGLE_RUMEURS = 'Isoloir ne vérifie qu’une rumeur déjà démontée par une cellule de vérification ou contredite par une source officielle. Pour ne pas la propager, aucun lien ne mène à la publication d’origine : les sources sont les articles qui la vérifient.';

export function badgeVerdict(verdict, grand = false) {
  const v = VERDICTS[verdict];
  if (!v) return null;
  return h('span', { class: `badge-verdict verdict-${verdict}${grand ? ' grand' : ''}` }, icone(v.icone, grand ? 18 : 14), v.libelle);
}

/** Le verdict en grand tampon : cadre épais, légèrement penché, mot en capitales (même idée que l'app). */
export function tamponVerdict(verdict) {
  const v = VERDICTS[verdict];
  if (!v) return null;
  return h('span', { class: `tampon-verdict verdict-${verdict}`, role: 'img', 'aria-label': `Verdict : ${v.libelle}` },
    icone(v.icone, 24), h('span', { class: 'tampon-mot' }, v.libelle));
}

/** La citation entre guillemets, jamais reformulée (guillemets déjà présents retirés). */
export function entreGuillemets(t) {
  const s = String(t || '').trim().replace(/^«\s*/, '').replace(/\s*»$/, '').replace(/^["“”]+|["“”]+$/g, '').trim();
  return `« ${s} »`;
}

/** Ce qui est vérifié, prêt à afficher : l'affirmation d'une rumeur telle quelle, la citation entre guillemets. */
export const texteAffiche = (v) => (v.genre === 'rumeur' ? v.affirmation : entreGuillemets(v.citation));

/** Qui, quand, où : « Jean Dupont, le 15 déc. 2026, sur France Inter ». */
export function quiQuandOu(v, c) {
  return [c ? c.nom : null, v.dite_le ? `le ${dateCourte(v.dite_le)}` : null, v.contexte].filter(Boolean).join(', ');
}

const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const pluriel = (n, un, plusieurs) => (n > 1 ? plusieurs : un);

/** Genre (« Rumeur » ou « Déclaration »), puis « Monde » pour l'actualité internationale ; `fin` à droite. */
function etiquettes(v, fin = null) {
  const rumeur = v.genre === 'rumeur';
  return h('span', { class: 'verif-etiquettes' },
    h('span', { class: 'pastille-genre' + (rumeur ? ' rumeur' : '') }, rumeur ? 'Rumeur' : 'Déclaration'),
    v.rubrique === 'monde' ? h('span', { class: 'pastille-genre monde' }, 'Monde') : null,
    fin);
}

async function donnees() {
  const [verifs, index] = await Promise.all([D.verificationsLues(), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  return { verifs, parId: new Map(liste(index.candidats).filter((c) => c && c.id).map((c) => [c.id, c])) };
}

/** Prévient la barre du bas : la pastille « Nouveau » se recalcule (js/app.js). */
export function signalerVraiFaux() {
  window.dispatchEvent(new Event('actu:vraifaux'));
}

// ---------- Accueil ----------

/** Carte de l'accueil : la dernière vérification, vers l'onglet Vrai/Faux. Rien sans vérification. */
export async function carteVraiFaux() {
  const { verifs, parId } = await donnees().catch(() => ({ verifs: null }));
  if (!verifs || !verifs.length) return null;
  const v = verifs[0];
  const c = v.genre === 'rumeur' ? null : parId.get(v.candidat);
  return h('a', { class: 'carte-entree carte-vraifaux', href: `#/verification/${v.id}` },
    h('span', { class: 'carte-entree-icone', 'aria-hidden': 'true' }, icone('verif', 24)),
    h('span', { class: 'carte-entree-texte' },
      h('span', { class: 'carte-entree-sur' }, v.genre === 'rumeur' ? 'Vrai ou faux ? · Rumeur' : 'Vrai ou faux ? · Déclaration'),
      h('strong', { class: 'carte-entree-titre vraifaux-citation' }, texteAffiche(v)),
      h('span', { class: 'vraifaux-pied' }, badgeVerdict(v.verdict), c ? h('span', { class: 'carte-entree-detail' }, c.nom_court || deduireNomCourt(c.nom)) : null),
      verifs.length > 1 ? h('span', { class: 'carte-entree-detail' }, `Les ${verifs.length} vérifications dans l’onglet Vrai/Faux`) : null),
    icone('suite', 22));
}

// ---------- Onglet Vrai/Faux ----------

const etat = { filtre: 'tout' }; // gardé pendant la visite

export async function vueVerifications() {
  const { verifs, parId } = await donnees();
  const contenu = h('div', { class: 'contenu contenu-vraifaux' },
    h('p', { class: 'aide verifs-intro' }, 'Rumeurs et déclarations de candidats, vérifiées à partir des faits et des cellules de vérification de la presse.'));
  const page = h('div', { class: 'page page-verifs' },
    enTete({ surtitre: 'Rumeurs et déclarations', titre: 'Vrai/Faux' }),
    contenu);
  if (!verifs) {
    contenu.append(vide('« Vrai ou faux ? » arrive bientôt : les rumeurs qui circulent et des déclarations de candidats, vérifiées à partir des faits.'), pied());
    return page;
  }
  // L'onglet est vu : la pastille « Nouveau » disparaît.
  if (verifs.length) D.noterVerificationVue(verifs[0].id);
  signalerVraiFaux();
  if (!verifs.length) {
    contenu.append(echelle(), vide('Aucune vérification pour l’instant.'), pied());
    return page;
  }
  if (!D.FILTRES_VRAI_FAUX.some((f) => f.id === etat.filtre)) etat.filtre = 'tout';
  const zone = h('div', { class: 'liste-cartes liste-verifs' });
  const compte = h('p', { class: 'compte', 'aria-live': 'polite' });
  const puces = {};
  const maj = () => {
    const f = D.FILTRES_VRAI_FAUX.find((x) => x.id === etat.filtre);
    const l = verifs.filter(f.garde);
    zone.replaceChildren(...(l.length ? l.map((v) => carteVerification(v, parId.get(v.candidat)))
      : [vide(f.id === 'rumeurs' ? 'Aucune rumeur vérifiée pour l’instant.'
        : f.id === 'declarations' ? 'Aucune déclaration vérifiée pour l’instant.'
          : 'Aucune vérification dans cette rubrique pour l’instant.')]));
    compte.textContent = `${l.length} vérification${l.length > 1 ? 's' : ''}`;
    for (const [id, b] of Object.entries(puces)) b.setAttribute('aria-pressed', String(etat.filtre === id));
  };
  const barre = h('div', { class: 'filtres filtres-verifs', role: 'group', 'aria-label': 'Filtrer les vérifications' },
    D.FILTRES_VRAI_FAUX.map((f) => {
      puces[f.id] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { etat.filtre = f.id; maj(); } },
        f.libelle, h('span', { class: 'puce-nb' }, String(verifs.filter(f.garde).length)));
      return puces[f.id];
    }));
  maj();
  contenu.append(barre, echelle(), compte, zone, pied());
  return page;
}

/** Pied de l'onglet : neutralité et règle des rumeurs. */
function pied() {
  return h('div', { class: 'verifs-pied' }, h('p', null, NEUTRALITE), h('p', null, REGLE_RUMEURS));
}

/** Légende des 6 verdicts (dépliable). */
function echelle() {
  return h('details', { class: 'verifs-echelle' },
    h('summary', null, icone('info', 18), 'Comment lire les verdicts'),
    h('dl', null, Object.entries(VERDICTS).map(([k, v]) => [h('dt', null, badgeVerdict(k)), h('dd', null, v.sens)])));
}

/** Carte d'une vérification : genre, verdict en tampon, affirmation (ou citation et auteur), puis « en bref ». */
export function carteVerification(v, c, { avecCandidat = true } = {}) {
  const rumeur = v.genre === 'rumeur';
  const qui = !rumeur ? quiQuandOu(v, avecCandidat ? c : null) : '';
  return h('a', { class: 'carte-verif' + (rumeur ? ' rumeur' : ''), href: `#/verification/${v.id}` },
    etiquettes(v, v.date ? h('time', { class: 'carte-verif-date', datetime: v.date }, dateCourte(v.date)) : null),
    h('span', { class: 'carte-verif-tampon' }, tamponVerdict(v.verdict)),
    rumeur ? h('span', { class: 'carte-verif-affirmation' }, v.affirmation)
      : [h('span', { class: 'carte-verif-citation' }, entreGuillemets(v.citation)),
        qui ? h('span', { class: 'carte-verif-qui' }, avecCandidat && c ? bulle(c, { taille: 'tete', lien: false }) : null, h('span', null, majuscule(qui))) : null],
    v.en_bref ? h('span', { class: 'carte-verif-bref' }, v.en_bref) : null);
}

// ---------- Détail ----------

export async function vueVerification({ id }) {
  const { verifs, parId } = await donnees();
  const v = liste(verifs).find((x) => x.id === id);
  if (!v) throw new Error('absent');
  const rumeur = v.genre === 'rumeur';
  const c = parId.get(v.candidat);
  const corps = h('div', { class: 'contenu verif-corps' },
    h('section', { class: 'verif-verdict' },
      h('p', { class: 'etiquette' }, 'Notre verdict'),
      tamponVerdict(v.verdict),
      v.en_bref ? h('p', { class: 'verif-bref' }, v.en_bref) : null),
    v.explication ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, 'Ce que disent les faits'), md(v.explication, 'md texte-article')) : null,
    v.sources.length ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, pluriel(v.sources.length, 'Source', 'Sources')), listeSources(v.sources)) : null,
    h('div', { class: 'actions-page' },
      boutonPartager('verification', v.id, rumeur ? `Vrai ou faux ? ${v.affirmation}` : `Vrai ou faux ? ${entreGuillemets(v.citation)}${c ? ` (${c.nom})` : ''}`),
      c ? h('a', { class: 'btn-action', href: `#/candidat/${c.id}` }, icone('suite', 18), h('span', null, `La fiche de ${c.nom_court || deduireNomCourt(c.nom)}`)) : null),
    h('p', { class: 'aide verif-note' }, h('a', { href: '#/verifications' }, 'Toutes les vérifications'), v.date ? ` · Vérification publiée le ${dateCourte(v.date)}` : null),
    h('p', { class: 'verifs-pied verif-pied' }, rumeur ? REGLE_RUMEURS : NEUTRALITE));
  await soulignerPage([corps.querySelector('.verif-bref'), corps.querySelector('.texte-article')].filter(Boolean));
  // Ouvrir la plus récente vaut une visite de l'onglet.
  if (verifs[0] && verifs[0].id === v.id) { D.noterVerificationVue(v.id); signalerVraiFaux(); }
  return h('div', { class: 'page page-verif' },
    barreRetour('Vrai ou faux ?', 'vraifaux'),
    rumeur ? enteteRumeur(v, c) : enteteDeclaration(v, c),
    corps);
}

/** Déclaration : ses mots exacts, qui, quand, où, et où les lire. */
function enteteDeclaration(v, c) {
  const src = v.source_citation;
  return h('header', { class: 'entete-verif' },
    h('h1', { class: 'cache-visuel' }, c ? `Vrai ou faux ? Une déclaration de ${c.nom}` : 'Vrai ou faux ? Une déclaration'),
    etiquettes(v),
    c ? h('a', { class: 'verif-qui', href: `#/candidat/${c.id}` }, bulle(c, { taille: 'tete', lien: false }), h('span', null, c.nom)) : null,
    h('figure', { class: 'verif-citation' },
      h('blockquote', null, h('p', { class: 'verif-citation-texte' }, entreGuillemets(v.citation))),
      h('figcaption', null, '— ', quiQuandOu(v, c) || 'Déclaration publique',
        src ? h('span', { class: 'verif-source-citation' }, lienExterne(src.url, `Où l’entendre ou la lire : ${nomCourtSource(src)}`)) : null)));
}

/** Rumeur : ce qu'elle prétend, où et depuis quand elle circule, le candidat visé s'il y en a un. Jamais de lien vers l'original. */
function enteteRumeur(v, c) {
  return h('header', { class: 'entete-verif rumeur' },
    h('h1', { class: 'cache-visuel' }, 'Vrai ou faux ? Une rumeur vérifiée'),
    etiquettes(v),
    h('p', { class: 'etiquette verif-circule-etiquette' }, 'Ce qui circule'),
    h('p', { class: 'verif-affirmation' }, v.affirmation),
    v.circule_sur || v.vue_le ? h('div', { class: 'verif-circule' },
      v.circule_sur ? [h('p', { class: 'verif-circule-titre' }, 'Où elle circule'), h('p', null, majuscule(v.circule_sur))] : null,
      v.vue_le ? h('p', { class: 'verif-circule-date' }, `Repérée pour la première fois le ${dateCourte(v.vue_le)}`) : null) : null,
    c ? h('div', { class: 'verif-concerne' },
      h('p', { class: 'verif-circule-titre' }, 'Concerne'),
      h('a', { class: 'verif-qui', href: `#/candidat/${c.id}` }, bulle(c, { taille: 'tete', lien: false }), h('span', null, c.nom))) : null);
}

// ---------- Fiche candidat ----------

/** Section « Vrai ou faux ? » de la fiche : ses déclarations vérifiées et les rumeurs à son sujet (rien s'il n'y en a pas). */
export async function blocVerificationsCandidat(c) {
  const verifs = liste(await D.verificationsLues().catch(() => null)).filter((v) => v.candidat === c.id);
  if (!verifs.length) return null;
  const nd = verifs.filter((v) => v.genre === 'declaration').length;
  const nr = verifs.length - nd;
  const morceaux = [
    nd ? (nd > 1 ? `${nd} de ses déclarations` : 'une de ses déclarations') : null,
    nr ? (nr > 1 ? `${nr} rumeurs à son sujet` : 'une rumeur à son sujet') : null,
  ].filter(Boolean).join(' et ');
  return h('section', { class: 'bloc-fiche' },
    h('h2', { class: 'titre-fiche' }, 'Vrai ou faux ?'),
    h('p', { class: 'aide' }, `${majuscule(morceaux)}, ${verifs.length > 1 ? 'vérifiées' : 'vérifiée'} à partir des faits.`),
    h('div', { class: 'liste-cartes' }, verifs.slice(0, 3).map((v) => carteVerification(v, c, { avecCandidat: false }))),
    h('a', { class: 'lien-suite', href: '#/verifications' }, 'Toutes les vérifications', icone('suite', 18)));
}
