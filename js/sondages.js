// Sondages : moyenne, liste détaillée avec les avertissements de lecture, et page « Comment lire les sondages ».
import { h, icone, md, liste, pourcent, dateCourte, dateHeure, couleurSure, source, listeSources, lienExterne } from './outils.js';
import * as D from './donnees.js';
import { barreRetour, bulle, vide, majLe, deduireNomCourt } from './composants.js';

// Libellés fixés par l'app pour les codes `alertes` du contrat.
const ALERTES = {
  candidat_unique: 'Hypothèse : un seul candidat dans son camp',
  hypothese_partielle: 'Tous les candidats ne sont pas testés',
  petit_echantillon: 'Petit échantillon (moins de 1 000)',
  commanditaire_partisan: 'Payé par un parti ou un soutien',
  loin_du_scrutin: 'À plus de 3 mois du scrutin',
  sans_notice: 'Notice introuvable',
};
const MESURES = { potentiel: 'Potentiel de vote', popularite: 'Popularité', autre: 'Autre mesure' };
const estIntention = (s) => !s.mesure || s.mesure === 'intentions_de_vote';
const nombre = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Grande carte d'avertissement qui ouvre le guide ; rien si le guide n'est pas publié. */
export async function carteAvertissement() {
  const g = await D.siPossible(D.guideSondages());
  if (!g || typeof g !== 'object') return null;
  return h('a', { class: 'carte-alerte', href: '#/guide-sondages' },
    h('span', { class: 'carte-alerte-icone', 'aria-hidden': 'true' }, icone('attention', 26)),
    h('span', { class: 'carte-alerte-texte' },
      h('strong', null, 'Attention : comment lire les sondages'),
      typeof g.intro === 'string' && g.intro.trim() ? md(g.intro, 'md carte-alerte-intro') : null,
      h('span', { class: 'carte-alerte-lien' }, 'Lire avant les chiffres', icone('suite', 16))));
}

/** Moyenne du 1er tour : barres aux couleurs des candidats, fourchette des sondages, date, fenêtre et méthode. */
export function carteMoyenne(sond, parId, avecLien) {
  const moy = sond.moyenne_premier_tour;
  const valeurs = moy && moy.valeurs && typeof moy.valeurs === 'object' ? Object.entries(moy.valeurs).filter(([, v]) => typeof v === 'number') : [];
  if (!valeurs.length) return vide('Pas encore de moyenne des sondages.');
  valeurs.sort((a, b) => b[1] - a[1]);
  const max = Math.max(...valeurs.map(([, v]) => v), 1);
  const ecarts = moy.ecarts && typeof moy.ecarts === 'object' ? moy.ecarts : {};
  return h('div', { class: 'carte carte-sondage' },
    h('p', { class: 'etiquette' }, 'Moyenne des sondages · 1er tour'),
    h('p', { class: 'sondage-date' }, 'Calculée le ', dateHeure(moy.calculee_le, true),
      moy.fenetre_jours ? ` · sondages des ${moy.fenetre_jours} derniers jours` : ''),
    h('ul', { class: 'barres' }, valeurs.map(([id, v]) => {
      const c = parId.get(id) || { id, nom: id };
      const e = ecarts[id];
      const fourchette = e && typeof e.min === 'number' && typeof e.max === 'number'
        ? `de ${nombre(e.min)} à ${nombre(e.max)} % selon ${typeof e.nb === 'number' ? `${e.nb} sondage${e.nb > 1 ? 's' : ''}` : 'les sondages'}` : null;
      return h('li', { class: 'barre' },
        parId.has(id) ? h('a', { href: `#/candidat/${id}`, class: 'barre-nom' }, c.nom_court || deduireNomCourt(c.nom)) : h('span', { class: 'barre-nom' }, id),
        h('span', { class: 'barre-piste' }, h('span', { class: 'barre-val', style: { '--c': couleurSure(c.couleur), width: `${Math.max(2, (v / max) * 100)}%` } })),
        h('span', { class: 'barre-pct' }, pourcent(v)),
        fourchette ? h('span', { class: 'barre-fourchette' }, fourchette) : null);
    })),
    moy.methode ? h('p', { class: 'sondage-methode' }, h('strong', null, 'Méthode : '), moy.methode) : null,
    avecLien ? h('a', { class: 'lien-suite', href: '#/sondages' }, 'Voir chaque sondage (institut, dates, échantillon)', icone('suite', 18)) : null);
}

// ---------- Écran Sondages ----------

const filtreSondages = { tour: 1, nb: 20 };

export async function vueSondages() {
  const [sond, index, alerte] = await Promise.all([D.sondages(), D.siPossible(D.indexCandidats(), { candidats: [] }), carteAvertissement()]);
  const parId = new Map(liste(index.candidats).map((c) => [c.id, c]));
  const valides = liste(sond.sondages).filter((s) => s && typeof s === 'object');
  const tous = valides.filter(estIntention);
  const autres = valides.filter((s) => !estIntention(s));
  const zone = h('div', { class: 'liste-cartes' });
  const puces = {};
  const plus = h('button', { class: 'btn btn-plein', type: 'button' }, 'Afficher plus');

  const maj = () => {
    const l = tous.filter((s) => (s.tour === 2 ? 2 : 1) === filtreSondages.tour);
    zone.replaceChildren(...l.slice(0, filtreSondages.nb).map((s) => carteSondage(s, parId)));
    if (!l.length) zone.appendChild(vide(filtreSondages.tour === 2 ? 'Aucun sondage de second tour pour le moment.' : 'Aucun sondage de premier tour pour le moment.'));
    plus.hidden = l.length <= filtreSondages.nb;
    plus.textContent = `Afficher plus (${Math.max(0, l.length - filtreSondages.nb)} autres)`;
    for (const t of [1, 2]) puces[t].setAttribute('aria-pressed', String(filtreSondages.tour === t));
  };
  plus.addEventListener('click', () => { filtreSondages.nb += 20; maj(); });
  const filtres = h('div', { class: 'filtres', role: 'group', 'aria-label': 'Tour' }, [1, 2].map((t) => {
    puces[t] = h('button', { class: 'puce filtre', type: 'button', onclick: () => { filtreSondages.tour = t; filtreSondages.nb = 20; maj(); } },
      t === 1 ? '1er tour' : '2nd tour', h('span', { class: 'puce-nb' }, String(tous.filter((s) => (s.tour === 2 ? 2 : 1) === t).length)));
    return puces[t];
  }));
  maj();
  return h('div', { class: 'page' },
    barreRetour('Sondages', 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, 'Sondages'),
      alerte,
      carteMoyenne(sond, parId, false),
      h('section', { class: 'bloc' },
        h('h2', { class: 'bloc-titre' }, 'Tous les sondages'),
        h('p', { class: 'aide' }, 'Intentions de vote, du plus récent au plus ancien. Une hypothèse testée = une carte.'),
        filtres, zone, plus),
      autres.length ? h('section', { class: 'bloc' },
        h('h2', { class: 'bloc-titre' }, 'Autres mesures'),
        h('p', { class: 'aide' }, 'Potentiel, popularité… Ce ne sont pas des intentions de vote : elles n’entrent pas dans la moyenne.'),
        h('div', { class: 'liste-cartes' }, autres.map((s) => carteSondage(s, parId)))) : null));
}

function carteSondage(s, parId) {
  const res = s.resultats && typeof s.resultats === 'object' ? Object.entries(s.resultats).filter(([, v]) => typeof v === 'number') : [];
  res.sort((a, b) => b[1] - a[1]);
  const terrain = s.terrain_debut && s.terrain_fin && s.terrain_debut !== s.terrain_fin
    ? `Terrain du ${dateCourte(s.terrain_debut)} au ${dateCourte(s.terrain_fin)}`
    : s.terrain_fin ? `Terrain le ${dateCourte(s.terrain_fin)}` : null;
  const alertes = [...new Set(liste(s.alertes))].filter((a) => ALERTES[a]);
  const intention = estIntention(s);
  return h('article', { class: 'carte carte-un-sondage' + (intention ? '' : ' autre-mesure') },
    intention ? null : h('p', { class: 'pastille pastille-mesure' }, 'Pas une intention de vote', MESURES[s.mesure] ? ` · ${MESURES[s.mesure]}` : ''),
    h('h3', { class: 'carte-titre petit' }, s.institut || 'Institut non précisé', s.commanditaire ? h('span', { class: 'gris' }, ' pour ', s.commanditaire) : null),
    h('p', { class: 'carte-meta' }, [terrain, typeof s.echantillon === 'number' ? `${s.echantillon.toLocaleString('fr-FR')} personnes` : null, s.methode].filter(Boolean).join(' · ')),
    alertes.length ? h('ul', { class: 'alertes', 'aria-label': 'Avertissements' }, alertes.map((a) => h('li', { class: 'alerte' },
      icone('attention', 14), ALERTES[a]))) : null,
    s.hypothese ? h('p', { class: 'hypothese' }, h('strong', null, 'Hypothèse : '), s.hypothese) : null,
    res.length ? h('ul', { class: 'resultats' }, res.map(([id, v]) => {
      const c = parId.get(id);
      return h('li', null, h('span', { class: 'point', style: { '--c': couleurSure(c && c.couleur) }, 'aria-hidden': 'true' }),
        h('span', { class: 'res-nom' }, c ? (c.nom_court || deduireNomCourt(c.nom)) : id), h('span', { class: 'res-pct' }, pourcent(v)));
    })) : null,
    typeof s.marge_erreur === 'number' && s.marge_erreur > 0
      ? h('p', { class: 'marge' }, 'Marge d’erreur : ± ', nombre(s.marge_erreur), ' point', s.marge_erreur >= 2 ? 's' : '') : null,
    s.note ? h('p', { class: 'note' }, s.note) : null,
    source(s.source, 'Source : '),
    typeof s.notice_url === 'string' && /^https:\/\//.test(s.notice_url)
      ? h('p', { class: 'source' }, lienExterne(s.notice_url, 'Notice'), ' du sondage') : null);
}

// ---------- Page « Comment lire les sondages » ----------

export async function vueGuideSondages() {
  const [g, index] = await Promise.all([D.guideSondages(), D.siPossible(D.indexCandidats(), { candidats: [] })]);
  const parId = new Map(liste(index.candidats).filter((c) => c && c.id).map((c) => [c.id, c]));
  const sections = liste(g.sections).filter((x) => x && (x.titre || x.texte));
  const cas = liste(g.cas_concrets).filter((x) => x && (x.titre || x.texte));
  const titre = g.titre || 'Comment lire les sondages';
  return h('div', { class: 'page' },
    barreRetour(titre, 'presidentielle'),
    h('div', { class: 'contenu' },
      h('h1', { class: 'titre-page' }, titre),
      typeof g.intro === 'string' && g.intro.trim() ? h('div', { class: 'guide-intro' }, icone('attention', 26), md(g.intro)) : null,
      sections.length ? h('section', { class: 'bloc' },
        h('h2', { class: 'bloc-titre' }, 'À savoir'),
        h('div', { class: 'guide-sections' }, sections.map((x) => h('details', { class: 'guide-section' },
          h('summary', null, h('span', { class: 'guide-section-titre' }, x.titre || 'Section'),
            h('span', { class: 'axe-chevron', 'aria-hidden': 'true' }, icone('suite', 20))),
          h('div', { class: 'guide-section-corps' }, md(x.texte), listeSources(x.sources)))))) : null,
      cas.length ? h('section', { class: 'bloc' },
        h('h2', { class: 'bloc-titre' }, 'Cas concrets'),
        h('div', { class: 'liste-cartes' }, cas.map((x) => {
          const candidats = liste(x.candidats).map((id) => parId.get(id)).filter(Boolean);
          return h('article', { class: 'carte cas-concret' },
            x.date ? h('p', { class: 'carte-meta cas-date' }, dateCourte(x.date)) : null,
            h('h3', { class: 'carte-titre petit' }, x.titre || ''),
            md(x.texte),
            candidats.length ? h('div', { class: 'rang-bulles' }, candidats.map((c) => bulle(c))) : null,
            listeSources(x.sources));
        }))) : null,
      !sections.length && !cas.length ? vide('Le guide est encore vide.') : null,
      majLe(g.mis_a_jour)));
}
