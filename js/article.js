// Écran Article : titre, chapô, résumé, « Pour comprendre », citations, liens vers fiches et sources.
import { h, md, liste, source, listeSources, dateCarte, RUBRIQUES } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle } from './composants.js';
import { imageArticle } from './image-article.js';
import { boutonEcouter, texteLisible } from './ecouter.js';
import { boutonPartager } from './partager.js';
import { soulignerPage } from './glossaire.js';

/** Ce que lit « Écouter » : le titre, puis le texte (chapô, résumé, « Pour comprendre », citations), sans sources ni liens. */
export function texteAEcouter(a) {
  const point = (t) => (t && !/[.!?…»]$/.test(t.trim()) ? `${t.trim()}.` : t || '');
  return [point(a.titre), point(texteLisible(a.chapo || '')), texteLisible(a.resume || ''),
    a.pour_comprendre ? `Pour comprendre. ${texteLisible(a.pour_comprendre)}` : '',
    ...liste(a.citations).filter((c) => c && c.texte).map((c) => `${c.auteur ? `${c.auteur} : ` : 'Citation : '}« ${c.texte} ».`)]
    .filter(Boolean).join(' ');
}

export async function vueArticle({ id }) {
  const [trouve, index, dossiers] = await Promise.all([
    D.article(id),
    D.siPossible(D.indexCandidats(), { candidats: [] }),
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
  ]);
  if (!trouve) throw new Error('absent');
  const { article: a, edition } = trouve;
  // `edition` est null quand l'article vient du fil (une édition plus ancienne) : `partie` dit alors où il était.
  const monde = a.rubrique === 'monde' || a.partie === 'monde' || (!!edition && liste(edition.monde).includes(a));
  const quand = dateCarte(a.publie_le, { avecHeure: true });
  const rub = RUBRIQUES[a.rubrique] ? a.rubrique : 'neutre';
  const parId = new Map(liste(index.candidats).map((c) => [c.id, c]));
  const dParId = new Map(liste(dossiers.dossiers).map((d) => [d.id, d]));
  const candidats = liste(a.candidats).map((cid) => parId.get(cid)).filter(Boolean);
  const fiches = liste(a.dossiers).filter((did) => dParId.has(did)).map((did) => dParId.get(did));
  const citations = liste(a.citations).filter((c) => c && c.texte);
  const chapo = a.chapo ? h('p', { class: 'chapo' }, a.chapo) : null;
  const texte = md(a.resume, 'md texte-article');
  const comprendre = a.pour_comprendre ? h('aside', { class: 'pour-comprendre' }, h('p', { class: 'etiquette' }, 'Pour comprendre'), md(a.pour_comprendre)) : null;
  await soulignerPage([chapo, texte, comprendre].filter(Boolean));

  return {
    onglet: monde ? 'geopolitique' : 'presidentielle',
    noeud: h('div', { class: 'page' },
      barreRetour(monde ? 'Géopolitique' : 'Présidentielle', monde ? 'geopolitique' : 'presidentielle', monde),
      h('header', { class: `entete-article rub-${rub}` },
        h('p', { class: 'etiquette' }, RUBRIQUES[a.rubrique] || 'Actu'),
        h('h1', { class: 'titre-article' }, a.titre || 'Sans titre'),
        monde ? imageArticle(a) : null,
        chapo,
        quand ? h('p', { class: 'carte-meta' }, h('time', { class: 'carte-date', datetime: a.publie_le }, quand)) : null),
      h('div', { class: 'contenu' },
        h('div', { class: 'actions-page' }, boutonEcouter(() => texteAEcouter(a)), boutonPartager('article', a.id, a.titre)),
        fiches.length ? h('div', { class: 'liens-fiches' }, fiches.map((d) => h('a', { class: 'lien-fiche', href: `#/dossier/${d.id}` },
          h('span', { class: 'etiquette' }, 'Fiche'), h('span', null, d.titre)))) : null,
        texte,
        comprendre,
        citations.length ? h('div', { class: 'citations' }, citations.map((c) => h('figure', { class: 'citation' },
          h('blockquote', null, '« ', c.texte, ' »'),
          h('figcaption', null, c.auteur ? `— ${c.auteur}` : null, c.source ? source(c.source) : null)))) : null,
        candidats.length ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, 'Candidats cités'),
          h('div', { class: 'rang-bulles' }, candidats.map((c) => bulle(c)))) : null,
        liste(a.sources).length ? h('section', { class: 'bloc' }, h('h2', { class: 'bloc-titre' }, 'Sources'), listeSources(a.sources)) : null)),
  };
}
