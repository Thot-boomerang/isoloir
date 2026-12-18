// Écouter (contrat, « Écouter ») : la voix française du téléphone lit le titre puis le texte, sans les sources ni les liens.
// Rien n'est téléchargé ni envoyé : c'est la synthèse vocale du navigateur (speechSynthesis).
// Le bouton reste caché tant que le navigateur n'a pas de voix française. Une seule lecture à la fois ;
// elle s'arrête quand on quitte la page. Sur iPhone, la lecture part du toucher sur « Écouter » (geste exigé par Safari).
// Réglages (voix parmi les voix françaises, vitesse) gardés dans le navigateur : clé `actu.ecoute`.
import { h, icone } from './outils.js';

const CLE = 'actu.ecoute';
export const VITESSES = [{ v: 0.8, libelle: 'Lente' }, { v: 1, libelle: 'Normale' }, { v: 1.25, libelle: 'Rapide' }];

// ---------- Fonctions pures (testées dans tests/nouveautes.html) ----------

/** Markdown simple → texte à lire : sans gras, sans adresses, liens réduits à leur texte, puces en phrases. */
export function texteLisible(md) {
  if (typeof md !== 'string') return '';
  return md
    .replace(/\[([^\]]+)\]\((?:[^)\s]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\*+|__/g, '') // pas de « lookbehind » : les Safari d'avant iOS 16.4 ne le lisent pas
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/gm, (_, l) => (/[.!?…:;]$/.test(l.trim()) ? l : `${l}.`))
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Coupe un texte en morceaux de `max` caractères au plus, aux fins de phrase si possible (Chrome coupe les longues lectures). */
export function decouper(texte, max = 220) {
  // Fin de phrase = ponctuation suivie d'une espace (« 49.3 » ou « 2,5 » ne coupent pas).
  const t = String(texte || '').replace(/\s+/g, ' ').trim();
  const phrases = [];
  const re = /[.!?…]+[»"”)]*\s+/g;
  let debut = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) { phrases.push(t.slice(debut, re.lastIndex)); debut = re.lastIndex; }
  if (debut < t.length) phrases.push(t.slice(debut));
  const morceaux = [];
  let courant = '';
  const pousser = (s) => { if (s.trim()) morceaux.push(s.trim()); };
  for (const brut of phrases) {
    const p = brut.trim();
    if (!p) continue;
    const ensemble = courant ? `${courant} ${p}` : p;
    if (ensemble.length <= max) { courant = ensemble; continue; }
    pousser(courant);
    courant = '';
    if (p.length <= max) { courant = p; continue; }
    // Phrase trop longue : coupée aux virgules, puis aux espaces.
    let reste = p;
    while (reste.length > max) {
      // Coupure après une virgule, sinon à une espace, sinon net : chaque morceau fait `max` caractères au plus.
      let fin = reste.lastIndexOf(', ', max - 1) + 1;
      if (fin < max / 3) fin = reste.lastIndexOf(' ', max);
      if (fin <= 0) fin = max;
      pousser(reste.slice(0, fin));
      reste = reste.slice(fin).trim();
    }
    courant = reste;
  }
  pousser(courant);
  return morceaux;
}

/** Les voix françaises (fr, fr-FR, fr-CA…), celles de France d'abord. */
export function voixFrancaises(voix) {
  return (Array.isArray(voix) ? voix : []).filter((v) => v && typeof v.lang === 'string' && /^fr\b/i.test(v.lang.replace('_', '-')))
    .sort((a, b) => Number(/^fr-FR$/i.test(b.lang.replace('_', '-'))) - Number(/^fr-FR$/i.test(a.lang.replace('_', '-'))) || Number(!!b.localService) - Number(!!a.localService));
}

// ---------- Navigateur ----------

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null);

function lireReglages() {
  try {
    const r = JSON.parse(localStorage.getItem(CLE) || 'null') || {};
    return { voix: typeof r.voix === 'string' ? r.voix : null, vitesse: VITESSES.some((x) => x.v === r.vitesse) ? r.vitesse : 1 };
  } catch { return { voix: null, vitesse: 1 }; }
}
function ecrireReglages(r) {
  try { localStorage.setItem(CLE, JSON.stringify(r)); } catch { /* rien */ }
}

/** Les voix françaises, attendues un court instant (le navigateur les charge parfois après la page). */
function attendreVoix(s) {
  return new Promise((ok) => {
    let n = 0;
    const essai = () => {
      const fr = voixFrancaises(s.getVoices());
      if (fr.length || n++ >= 12) { s.removeEventListener?.('voiceschanged', essai); ok(fr); return true; }
      return false;
    };
    if (essai()) return;
    s.addEventListener?.('voiceschanged', essai);
    const t = setInterval(() => { if (essai()) clearInterval(t); }, 250);
  });
}

// Lecture en cours (une seule à la fois).
let enCours = null;
export function arreterLecture() {
  const s = synth();
  if (enCours) { const f = enCours.fin; enCours = null; f(); }
  if (s && (s.speaking || s.pending)) s.cancel();
}
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', arreterLecture);
  window.addEventListener('pagehide', arreterLecture);
}

/**
 * Bouton « Écouter » (avec Pause / Reprendre, Arrêter, et le réglage de la voix et de la vitesse).
 * `texte` : fonction qui renvoie le texte à lire (titre d'abord). Caché sans voix française.
 */
export function boutonEcouter(texte, { sombre = false } = {}) {
  const s = synth();
  if (!s) return null;
  const zone = h('div', { class: 'ecouter' + (sombre ? ' sombre' : ''), hidden: true });
  const principal = h('button', { type: 'button', class: 'btn-action btn-ecouter' });
  const arret = h('button', { type: 'button', class: 'btn-action btn-arreter', hidden: true, 'aria-label': 'Arrêter la lecture' }, icone('stop', 18));
  const btnReglages = h('button', { type: 'button', class: 'btn-action btn-reglages-voix', 'aria-label': 'Voix et vitesse', 'aria-expanded': 'false' }, icone('reglages', 18));
  const panneau = h('div', { class: 'ecouter-reglages', hidden: true });
  let voix = [];
  let etatLecture = 'arret'; // arret | lecture | pause

  const dessiner = () => {
    const libelle = etatLecture === 'lecture' ? 'Pause' : etatLecture === 'pause' ? 'Reprendre' : 'Écouter';
    principal.replaceChildren(icone(etatLecture === 'lecture' ? 'pause' : 'hautparleur', 18), h('span', null, libelle));
    principal.setAttribute('aria-pressed', String(etatLecture !== 'arret'));
    arret.hidden = etatLecture === 'arret';
  };

  const lancer = () => {
    arreterLecture();
    const r = lireReglages();
    const v = voix.find((x) => x.voiceURI === r.voix) || voix[0];
    const morceaux = decouper(texte());
    if (!morceaux.length) return;
    const moi = { fin: () => { etatLecture = 'arret'; dessiner(); } };
    enCours = moi;
    morceaux.forEach((m, i) => {
      const u = new SpeechSynthesisUtterance(m);
      u.lang = v ? v.lang : 'fr-FR';
      if (v) u.voice = v;
      u.rate = r.vitesse;
      if (i === morceaux.length - 1) u.onend = () => { if (enCours === moi) { enCours = null; moi.fin(); } };
      u.onerror = (e) => { if (enCours === moi && e.error !== 'interrupted' && e.error !== 'canceled') { enCours = null; moi.fin(); } };
      s.speak(u); // dans le geste du toucher : exigé par Safari iOS
    });
    if (s.paused) s.resume();
    etatLecture = 'lecture';
    dessiner();
  };

  principal.addEventListener('click', () => {
    if (etatLecture === 'arret' || !enCours) lancer();
    else if (etatLecture === 'lecture') { s.pause(); etatLecture = 'pause'; dessiner(); }
    else { s.resume(); etatLecture = 'lecture'; dessiner(); }
  });
  arret.addEventListener('click', arreterLecture);

  btnReglages.addEventListener('click', () => {
    panneau.hidden = !panneau.hidden;
    btnReglages.setAttribute('aria-expanded', String(!panneau.hidden));
    if (!panneau.hidden) remplirReglages();
  });
  const remplirReglages = () => {
    const r = lireReglages();
    const choixVoix = h('select', { class: 'ecouter-voix', 'aria-label': 'Voix' }, voix.map((v) => h('option', { value: v.voiceURI }, `${v.name} (${v.lang})`)));
    choixVoix.value = (voix.find((x) => x.voiceURI === r.voix) || voix[0] || {}).voiceURI || '';
    choixVoix.addEventListener('change', () => ecrireReglages({ ...lireReglages(), voix: choixVoix.value }));
    const puces = VITESSES.map((x) => {
      const b = h('button', { type: 'button', class: 'puce', 'aria-pressed': String(r.vitesse === x.v) }, x.libelle);
      b.addEventListener('click', () => {
        ecrireReglages({ ...lireReglages(), vitesse: x.v });
        puces.forEach((p, i) => p.setAttribute('aria-pressed', String(VITESSES[i].v === x.v)));
      });
      return b;
    });
    panneau.replaceChildren(
      h('label', { class: 'ecouter-ligne' }, h('span', null, 'Voix'), choixVoix),
      h('div', { class: 'ecouter-ligne' }, h('span', null, 'Vitesse'), h('div', { class: 'ecouter-vitesses', role: 'group', 'aria-label': 'Vitesse de lecture' }, puces)),
      h('p', { class: 'ecouter-note' }, 'La lecture se fait sur cet appareil : rien n’est envoyé. Les réglages valent pour la prochaine lecture.'));
  };

  dessiner();
  zone.append(h('div', { class: 'ecouter-boutons' }, principal, arret, btnReglages), panneau);
  attendreVoix(s).then((fr) => { voix = fr; zone.hidden = !fr.length; });
  return zone;
}
