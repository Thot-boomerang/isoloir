// Fiche candidat. Même mise en forme et même ordre de sections pour chaque candidat (neutralité).
import { h, icone, md, liste, source, listeSources, section, dateCourte, couleurSure, texteSur, INSTITUTIONS, LIBELLE_STATUT } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, carteArticle, majLe, puceAncre, vide, deduireNomCourt } from './composants.js';

const VOTE = { pour: 'Pour', contre: 'Contre', abstention: 'Abstention', absent: 'Absent', partage: 'Partagé' };
const SENS = {
  meme_sens: { cle: 'meme', icone: 'egal', candidat: 'A voté dans le même sens', groupe: (g) => `Son groupe (${g}) a voté dans le même sens` },
  sens_contraire: { cle: 'contraire', icone: 'different', candidat: 'A voté en sens contraire', groupe: (g) => `Son groupe (${g}) a voté en sens contraire` },
  nuance: { cle: 'nuance', icone: 'tilde', candidat: 'Vote à nuancer', groupe: (g) => `Son groupe (${g}) : vote à nuancer` },
};

export async function vueCandidat({ id }) {
  const [c, ed, dossiers] = await Promise.all([
    D.candidat(id),
    D.siPossible(D.derniereEdition()),
    D.siPossible(D.indexDossiers(), { dossiers: [] }),
  ]);
  const coul = couleurSure(c.couleur);
  const nomCourt = c.nom_court || deduireNomCourt(c.nom);
  const dossiersParId = new Map(liste(dossiers.dossiers).map((d) => [d.id, d]));
  const articles = ed ? [...liste(ed.presidentielle), ...liste(ed.monde)].filter((a) => liste(a.candidats).includes(c.id)) : [];

  const sections = [
    section('En bref', md(c.en_bref), { id: 's-bref' }),
    section('Parcours', [md(c.bio), frise(c.parcours)], { id: 's-parcours' }),
    sectionProgramme(c),
    section('Votes marquants', listeVotes(c.votes), { id: 's-votes' }),
    section('Positions', listePositions(c.positions), { id: 's-positions' }),
    section('Controverses', listeControverses(c.controverses), { id: 's-controverses' }),
    section('Soutiens', listeSoutiens(c.soutiens), { id: 's-soutiens' }),
    section('Sources de la fiche', sourcesRepliables(c.sources), { id: 's-sources' }),
    section('Dans l’actu', articles.length ? h('div', { class: 'liste-cartes' }, articles.map((a) => carteArticle(a, { dossiersParId }))) : null, { id: 's-actu' }),
  ].filter(Boolean);

  const ancres = [['s-programme', 'Programme'], ['s-votes', 'Votes'], ['s-positions', 'Positions'], ['s-controverses', 'Controverses'], ['s-soutiens', 'Soutiens'], ['s-sources', 'Sources']]
    .filter(([idS]) => sections.some((s) => s.id === idS));

  return h('div', { class: 'page fiche-candidat' },
    barreRetour(nomCourt, 'presidentielle'),
    h('header', { class: 'entete-candidat', style: { '--c': coul, '--t': texteSur(coul) } },
      bulle(c, { taille: 'grande', lien: false }),
      h('div', { class: 'entete-candidat-texte' },
        h('h1', { class: 'titre-page' }, c.nom || nomCourt),
        c.parti ? h('p', { class: 'parti' }, c.parti) : null,
        h('p', { class: 'statut' }, h('span', { class: 'pastille pastille-statut' }, LIBELLE_STATUT[c.statut] || 'Statut inconnu')),
        c.declare_le ? h('p', { class: 'declare-le' }, 'Déclaration : ', dateCourte(c.declare_le, true)) : null)),
    h('div', { class: 'contenu' },
      parrainages(c.parrainages),
      ancres.length > 1 ? h('nav', { class: 'puces-ancres', 'aria-label': 'Sections de la fiche' }, ancres.map(([idS, l]) => puceAncre(l, idS))) : null,
      sections.length ? sections : vide('Cette fiche est encore vide.'),
      majLe(c.mis_a_jour)));
}

function parrainages(p) {
  if (!p || typeof p !== 'object' || typeof p.nombre !== 'number') return null;
  return h('div', { class: 'carte carte-info' },
    h('p', null, h('strong', null, `${p.nombre.toLocaleString('fr-FR')} parrainages`), p.date ? ` au ${dateCourte(p.date)}` : ''),
    source(p.source, 'Source : '));
}

function frise(parcours) {
  const l = liste(parcours).filter((e) => e && e.fonction);
  if (!l.length) return null;
  return h('ol', { class: 'frise' }, l.map((e) => h('li', null,
    h('span', { class: 'frise-dates' }, e.debut ? dateCourte(e.debut) : '?', ' – ', e.fin ? dateCourte(e.fin) : 'en cours'),
    h('span', { class: 'frise-texte' }, e.fonction))));
}

// ---------- Programme : propositions et votes liés ----------

function sectionProgramme(c) {
  const themes = liste(c.programme).filter((t) => t && liste(t.propositions).length);
  const repr = blocRepresentation(c.representation);
  return h('section', { class: 'bloc', id: 's-programme' },
    h('h2', { class: 'bloc-titre' }, 'Programme'),
    h('p', { class: 'aide' }, 'Sous chaque proposition : ce qui a été voté au Parlement sur le même sujet.'),
    repr,
    themes.length ? themes.map((t) => {
      const props = liste(t.propositions);
      const det = h('details', { class: 'theme', open: true },
        h('summary', null, h('span', { class: 'theme-titre' }, t.theme || 'Autres'),
          h('span', { class: 'theme-nb' }, `${props.length} proposition${props.length > 1 ? 's' : ''}`),
          h('span', { class: 'theme-chevron', 'aria-hidden': 'true' }, icone('suite', 20))),
        h('div', { class: 'theme-corps' }, props.map(proposition)));
      return det;
    }) : vide('Aucune proposition connue pour le moment.'));
}

function blocRepresentation(r) {
  if (!r || typeof r !== 'object') return null;
  const titres = {
    elu: 'Ses propres votes au Parlement',
    groupe: 'Les votes du groupe de son parti',
    non_represente: 'Pas de groupe au Parlement',
  };
  const expl = {
    elu: 'A siégé au Parlement : ses propres votes sont cités en premier.',
    groupe: 'N’a pas siégé au Parlement : on cite les votes du groupe de son parti.',
    non_represente: 'Ni la personne ni son parti n’ont de groupe dans le périmètre : aucune proposition n’a de vote lié.',
  };
  const groupes = liste(r.groupes).filter((g) => g && g.nom);
  return h('div', { class: 'carte representation' },
    h('p', { class: 'etiquette' }, 'Au Parlement'),
    h('p', { class: 'repr-titre' }, titres[r.statut] || 'Représentation au Parlement'),
    r.detail ? h('p', null, r.detail) : null,
    expl[r.statut] ? h('p', { class: 'gris petit-texte' }, expl[r.statut]) : null,
    groupes.length ? h('ul', { class: 'repr-groupes' }, groupes.map((g) => h('li', null,
      h('span', { class: 'pastille pastille-inst' }, INSTITUTIONS[g.institution] || g.institution || ''),
      ' ', g.nom,
      h('span', { class: 'gris' }, ' · ', g.depuis ? `depuis le ${dateCourte(g.depuis)}` : '', g.jusqu_a ? ` jusqu’au ${dateCourte(g.jusqu_a)}` : (g.depuis ? ' (en cours)' : ''))))) : null,
    h('p', { class: 'gris petit-texte' }, 'Périmètre : Assemblée nationale et Sénat depuis 2017, Parlement européen depuis 2019.'),
    source(r.source, 'Source : '));
}

function proposition(p) {
  if (!p || typeof p !== 'object') return null;
  const votes = liste(p.votes_lies).filter((v) => v && typeof v === 'object');
  let blocVotes;
  if (votes.length) blocVotes = h('ul', { class: 'votes-lies' }, votes.map(voteLie));
  else if (p.votes_verifies === true) blocVotes = h('p', { class: 'votes-statut verifie' }, 'Aucun vote connu sur ce sujet');
  else blocVotes = h('p', { class: 'votes-statut' }, 'Votes pas encore vérifiés');
  return h('article', { class: 'proposition' },
    h('h3', { class: 'prop-titre' }, p.titre || 'Proposition'),
    p.detail ? md(p.detail, 'md prop-detail') : null,
    source(p.source, 'Source : '),
    h('div', { class: 'prop-votes' },
      h('p', { class: 'prop-votes-titre' }, 'Votes liés'),
      blocVotes));
}

function voteLie(v) {
  const s = SENS[v.sens] || { cle: 'inconnu', icone: 'tilde', candidat: 'Vote lié', groupe: (g) => `Son groupe (${g}) a voté` };
  const groupe = v.qui === 'groupe';
  const libelle = groupe ? s.groupe(v.groupe || 'nom non précisé') : s.candidat;
  const meta = [v.date ? dateCourte(v.date) : null, INSTITUTIONS[v.institution] || v.institution, v.scrutin].filter(Boolean).join(' · ');
  return h('li', { class: `vote-lie sens-${s.cle}` },
    h('p', { class: 'vote-sens' }, h('span', { class: 'vote-sens-icone', 'aria-hidden': 'true' }, icone(s.icone, 16)), libelle),
    h('p', { class: 'vote-texte' },
      VOTE[v.vote] ? h('span', { class: `pastille vote-${v.vote}` }, groupe ? `Groupe : ${VOTE[v.vote].toLowerCase()}` : `Vote : ${VOTE[v.vote].toLowerCase()}`) : null,
      ' ', v.texte || ''),
    meta ? h('p', { class: 'vote-meta' }, meta) : null,
    v.explication ? h('p', { class: 'vote-expl' }, v.explication) : null,
    source(v.source, 'Source : '));
}

// ---------- Autres sections ----------

function listeVotes(votes) {
  const l = liste(votes).filter((v) => v && v.texte);
  if (!l.length) return null;
  return h('ul', { class: 'liste-simple' }, l.map((v) => h('li', { class: 'vote' },
    h('p', { class: 'vote-meta' }, [v.date ? dateCourte(v.date) : null, INSTITUTIONS[v.institution] || v.institution].filter(Boolean).join(' · ')),
    h('p', { class: 'vote-texte' }, VOTE[v.vote] ? h('span', { class: `pastille vote-${v.vote}` }, VOTE[v.vote]) : null, ' ', v.texte),
    v.explication ? h('p', { class: 'vote-expl' }, v.explication) : null,
    source(v.source, 'Source : '))));
}

function listePositions(pos) {
  const l = liste(pos).filter((p) => p && (p.sujet || p.position));
  if (!l.length) return null;
  return h('ul', { class: 'liste-simple' }, l.map((p) => h('li', null,
    h('h3', { class: 'sous-titre' }, p.sujet || ''),
    p.position ? md(p.position) : null,
    p.evolution ? h('p', { class: 'evolution' }, h('strong', null, 'Évolution : '), p.evolution) : null,
    source(p.source, 'Source : '))));
}

function listeControverses(cs) {
  const l = liste(cs).filter((x) => x && (x.titre || x.resume));
  if (!l.length) return null;
  return h('ul', { class: 'liste-simple' }, l.map((x) => h('li', null,
    h('h3', { class: 'sous-titre' }, x.titre || ''),
    md(x.resume),
    listeSources(x.sources))));
}

function listeSoutiens(ss) {
  const l = liste(ss).filter((s) => s && s.nom);
  if (!l.length) return null;
  return h('ul', { class: 'liste-simple' }, l.map((s) => h('li', null,
    h('p', null, h('strong', null, s.nom), s.qualite ? h('span', null, ' — ', s.qualite) : null),
    s.date ? h('p', { class: 'vote-meta' }, dateCourte(s.date)) : null,
    source(s.source, 'Source : '))));
}

function sourcesRepliables(sources) {
  const l = liste(sources).filter((s) => s && typeof s === 'object');
  if (!l.length) return null;
  if (l.length <= 5) return listeSources(l);
  const reste = h('div', { hidden: true }, listeSources(l.slice(5)));
  const btn = h('button', { class: 'btn', type: 'button', onclick: () => { reste.hidden = false; btn.remove(); } }, `Voir les ${l.length - 5} autres`);
  return [listeSources(l.slice(0, 5)), reste, btn];
}

