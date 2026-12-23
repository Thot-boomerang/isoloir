// Outils communs des images à partager dessinées dans le navigateur (canvas) : « Partager mes résultats » du test
// (partage-test.js) et la story d'un article (story.js). Polices, chargement d'images, coupure des lignes, portraits
// ronds, fichier, feuille de partage du téléphone, téléchargement. Rien n'est envoyé à Isoloir.
import { texteSur } from './outils.js';

export const TITRE = '"Bricolage Grotesque", Inter, system-ui, sans-serif';
export const CORPS = 'Inter, system-ui, sans-serif';

/** Attend `promesse`, `ms` au plus : ensuite, ou en cas d'erreur, `repli`. */
function auPlus(promesse, ms, repli = null) {
  return new Promise((ok) => {
    const fini = setTimeout(() => ok(repli), ms);
    promesse.then((r) => { clearTimeout(fini); ok(r); }, () => { clearTimeout(fini); ok(repli); });
  });
}

/** Charge les polices du dessin (`['800 60px …']`). Sans réponse, le dessin se fait avec les polices du système. */
export async function chargerPolices(polices) {
  if (!document.fonts || !document.fonts.load) return;
  await auPlus(Promise.all(polices.map((p) => document.fonts.load(p))), 4000);
}

/**
 * L'image prête à dessiner, ou null (adresse absente, hors ligne, refusée, vide, trop lente). `croise` : image d'un autre
 * site, demandée en CORS ; sans l'accord du serveur elle échoue ici, et ne « salit » donc jamais le canvas.
 */
export function chargerImage(src, croise, delai = 6000) {
  if (!src) return Promise.resolve(null);
  return auPlus(new Promise((ok) => {
    const img = new Image();
    if (croise) img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => ok(img.naturalWidth && img.naturalHeight ? img : null);
    img.onerror = () => ok(null);
    img.src = src;
  }), delai);
}

/** Les morceaux d'un texte entre lesquels on peut aller à la ligne : `{ t, colle }` (`colle` : suite d'un mot à trait d'union ; `traits` : false pour ne pas couper ces mots). */
export function morceaux(texte, traits = true) {
  // Seulement les espaces ordinaires : une espace insécable (« 49 % », « Liban : ») ne coupe jamais.
  const mots = String(texte).split(/[ \t\r\n]+/).filter(Boolean);
  if (!traits) return mots.map((t) => ({ t, colle: false }));
  return mots.flatMap((mot) => mot.replace(/([\p{L}\p{N}]-)(?=\p{L})/gu, '$1\u200B').split('\u200B').map((t, i) => ({ t, colle: i > 0 })));
}

/**
 * Coupe un texte en lignes de largeur `largeur` au plus (`max` lignes, la dernière terminée par « … » si besoin).
 * Un mot plus large que la ligne est coupé entre deux lettres. `ctx` : un canvas, ou tout objet qui sait `measureText`.
 * `traits` : comme `morceaux`.
 */
export function couperLignes(ctx, texte, largeur, max = 2, traits = true) {
  const tient = (t) => ctx.measureText(t).width <= largeur;
  const lignes = [];
  let cur = '';
  for (const { t, colle } of morceaux(texte, traits)) {
    const essai = cur ? `${cur}${colle ? '' : ' '}${t}` : t;
    if (tient(essai)) { cur = essai; continue; }
    if (cur) lignes.push(cur);
    cur = '';
    for (const c of t) {
      if (cur && !tient(t) && !tient(cur + c)) { lignes.push(cur); cur = c; } else cur += c;
    }
  }
  if (cur) lignes.push(cur);
  if (lignes.length > max) {
    const gardees = lignes.slice(0, max);
    let der = `${gardees[max - 1]} ${lignes.slice(max).join(' ')}`;
    while (der.length > 1 && !tient(`${der}…`)) der = der.slice(0, -1).trimEnd();
    gardees[max - 1] = `${der}…`;
    return gardees;
  }
  return lignes;
}

export function rondRect(ctx, x, y, l, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + l, y, x + l, y + h, r);
  ctx.arcTo(x + l, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + l, y, r);
  ctx.closePath();
}

/** Une taille de police qui fait tenir `texte` dans `largeur` (de `grand` à `petit`). */
export function ajuster(ctx, texte, largeur, grand, petit, graisse, famille) {
  let t = grand;
  ctx.font = `${graisse} ${t}px ${famille}`;
  while (t > petit && ctx.measureText(texte).width > largeur) {
    t -= 2;
    ctx.font = `${graisse} ${t}px ${famille}`;
  }
  return t;
}

/** Portrait rond centré en (`cx`, `cy`) : la photo, sinon les initiales sur la couleur du candidat. Sans contour. */
export function dessinerPortrait(ctx, { img, couleur, initiales }, cx, cy, rayon) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = couleur; ctx.fill();
  ctx.clip();
  if (img && img.naturalWidth) {
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - s) / 2, 0, s, s, cx - rayon, cy - rayon, rayon * 2, rayon * 2);
  } else {
    ctx.fillStyle = texteSur(couleur);
    ctx.font = `800 ${Math.round(rayon * 0.72)}px ${TITRE}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(initiales, cx, cy + rayon * 0.036);
  }
  ctx.restore();
}

/** Le canvas en fichier image. Rejette si le navigateur refuse (canvas « sali » par une image d'un autre site). */
export function enBlob(cv, type = 'image/png', qualite) {
  return new Promise((ok, ko) => {
    try { cv.toBlob((b) => (b ? ok(b) : ko(new Error('image'))), type, qualite); } catch (e) { ko(e); }
  });
}

/** Le fichier à donner à la feuille de partage, ou null si ce navigateur ne partage pas ce genre de fichier. */
export function fichierPartageable(blob, nom, nav = navigator) {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return null;
  try {
    const fichier = new File([blob], nom, { type: blob.type || 'image/png' });
    return nav.canShare({ files: [fichier] }) ? fichier : null;
  } catch { return null; } // très vieux navigateur
}

/**
 * Ouvre la feuille de partage avec le fichier (et `texte` s'il y en a un). À appeler dès le toucher (iOS l'exige).
 * Renvoie 'partage', 'annule' (fermée, ou déjà ouverte), ou null si le partage n'est pas possible ou a été refusé.
 */
export async function partagerFichier(blob, nom, { texte = '', nav = navigator } = {}) {
  const fichier = fichierPartageable(blob, nom, nav);
  if (!fichier) return null;
  try {
    await nav.share(texte ? { files: [fichier], text: texte } : { files: [fichier] });
    return 'partage';
  } catch (e) {
    return e && (e.name === 'AbortError' || e.name === 'InvalidStateError') ? 'annule' : null;
  }
}

/** Télécharge l'image. Vrai si le navigateur a bien reçu la demande. */
export function telechargerBlob(blob, nom) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nom; a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch { return false; }
}
