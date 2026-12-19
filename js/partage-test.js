// « Partager mes résultats » du test « Quel candidat est le plus proche de vous ? » (contrat, « Boussole des programmes »,
// 19/12/2026) : une image carrée 1080 × 1080 dessinée dans le navigateur (canvas), puis la feuille de partage du téléphone
// avec le fichier et le texte ; sans partage de fichier, l'image se télécharge et le texte est copié.
// Ni les réponses ni les questions ne sont dans l'image ou le texte ; rien n'est envoyé au serveur.
import { ADRESSE_INSTALLER } from './config.js';
import { couleurSure, texteSur, initiales, vignette } from './outils.js';

export const TAILLE_IMAGE = 1080;
export const MENTION_IMAGE = 'Ce résultat compare des positions, pas des personnes ni des bilans. Il ne dit pas pour qui voter.';
export const NOM_FICHIER = 'isoloir-mon-top-4.png';

/**
 * Le texte partagé, comme le contrat : les noms des candidats montrés, puis le lien de la page d'installation.
 * Avec un profil (19/12/2026), comme l'app 1.15 : « Mon profil : X. Mon top 4 : A, B, C, D. Et toi… ».
 */
export function texteTop(noms, lien = ADRESSE_INSTALLER, profil = null) {
  const net = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  const l = (Array.isArray(noms) ? noms : []).map(net).filter(Boolean);
  const fin = `Et toi, c’est qui ton top 4 ? Fais le test : ${lien}`;
  return net(profil)
    ? `Mon profil : ${net(profil)}. Mon top 4 : ${l.join(', ')}. ${fin}`
    : `Mon top 4 sur Isoloir : ${l.join(', ')}. ${fin}`;
}

/** Ce que l'image montre d'un candidat : { nom, pourcent, couleur, photo (adresse sûre ou null), initiales }. */
export function ligneImage(x) {
  const c = x.candidat || {};
  return {
    nom: String(c.nom || c.nom_court || c.id || ''),
    pourcent: Math.max(0, Math.min(100, Math.round(Number(x.pourcent) || 0))),
    couleur: couleurSure(c.couleur),
    photo: vignette(c.photo_url, 250),
    initiales: initiales(c.nom),
  };
}

// ---------- Dessin ----------

const BLEU = '#1B2A4A';
const OR = '#E0B44C';
const CREME = '#F5F1E6';
const TITRE = '"Bricolage Grotesque", Inter, system-ui, sans-serif';
const CORPS = 'Inter, system-ui, sans-serif';

function chargerImage(src, croise) {
  return new Promise((ok) => {
    if (!src) { ok(null); return; }
    const img = new Image();
    if (croise) img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    const fini = setTimeout(() => ok(null), 6000);
    img.onload = () => { clearTimeout(fini); ok(img); };
    img.onerror = () => { clearTimeout(fini); ok(null); };
    img.src = src;
  });
}

/** Coupe un texte en lignes de largeur `largeur` au plus (`max` lignes, la dernière terminée par « … » si besoin). */
export function couperLignes(ctx, texte, largeur, max = 2) {
  const mots = String(texte).split(/\s+/).filter(Boolean);
  const lignes = [];
  let cur = '';
  for (const m of mots) {
    const essai = cur ? `${cur} ${m}` : m;
    if (ctx.measureText(essai).width <= largeur || !cur) cur = essai;
    else { lignes.push(cur); cur = m; }
  }
  if (cur) lignes.push(cur);
  if (lignes.length > max) {
    const gardees = lignes.slice(0, max);
    let der = `${gardees[max - 1]} ${lignes.slice(max).join(' ')}`;
    while (der.length > 1 && ctx.measureText(`${der}…`).width > largeur) der = der.slice(0, -1).trimEnd();
    gardees[max - 1] = `${der}…`;
    return gardees;
  }
  return lignes;
}

function rondRect(ctx, x, y, l, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + l, y, x + l, y + h, r);
  ctx.arcTo(x + l, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + l, y, r);
  ctx.closePath();
}

/** Une taille de police qui fait tenir `texte` dans `largeur` (de `grand` à `petit`). */
function ajuster(ctx, texte, largeur, grand, petit, graisse, famille) {
  let t = grand;
  ctx.font = `${graisse} ${t}px ${famille}`;
  while (t > petit && ctx.measureText(texte).width > largeur) {
    t -= 2;
    ctx.font = `${graisse} ${t}px ${famille}`;
  }
  return t;
}

/**
 * Dessine l'image sur un canvas 1080 × 1080 : logo, titre, les candidats montrés (photo ou initiales, nom, proximité),
 * « Test rapide » ou « Test approfondi », la mention en petit, et l'invitation. `photos` : false pour ne pas les charger.
 */
export async function dessinerImage({ lignes, niveau, profil = null, logo = '', photos = true, canvas = null }) {
  const cv = canvas || document.createElement('canvas');
  cv.width = TAILLE_IMAGE; cv.height = TAILLE_IMAGE;
  const ctx = cv.getContext('2d');
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all([document.fonts.load(`800 60px ${TITRE}`), document.fonts.load(`700 40px ${CORPS}`), document.fonts.load(`600 28px ${CORPS}`)]);
    }
  } catch { /* polices du système */ }
  const [imgLogo, ...imgs] = await Promise.all([chargerImage(logo, false), ...lignes.map((l) => (photos ? chargerImage(l.photo, true) : null))]);
  const L = TAILLE_IMAGE;
  const M = 64; // marge

  // Fond bleu nuit, une touche d'or en haut à droite.
  ctx.fillStyle = BLEU;
  ctx.fillRect(0, 0, L, L);
  ctx.fillStyle = 'rgba(224, 180, 76, .16)';
  ctx.beginPath(); ctx.arc(L - 40, 40, 260, 0, Math.PI * 2); ctx.fill();

  // Logo et nom.
  let y = 56;
  if (imgLogo) {
    ctx.save(); rondRect(ctx, M, y, 84, 84, 20); ctx.clip(); ctx.drawImage(imgLogo, M, y, 84, 84); ctx.restore();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 52px ${TITRE}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('Isoloir', M + (imgLogo ? 104 : 0), y + 44);
  // Niveau du test, en pastille or à droite.
  const niv = niveau === 'approfondi' ? 'Test approfondi' : 'Test rapide';
  ctx.font = `700 30px ${CORPS}`;
  const lp = ctx.measureText(niv).width + 48;
  ctx.fillStyle = OR;
  rondRect(ctx, L - M - lp, y + 18, lp, 54, 27); ctx.fill();
  ctx.fillStyle = BLEU;
  ctx.fillText(niv, L - M - lp + 24, y + 46);

  // Titre.
  y = 186;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 62px ${TITRE}`;
  ctx.textBaseline = 'alphabetic';
  for (const l of couperLignes(ctx, 'Les candidats les plus proches de mes idées', L - 2 * M, 2)) {
    y += 64;
    ctx.fillText(l, M, y);
  }
  // Nom du profil, sous le titre (s'il y en a un).
  const nomProfil = String(profil || '').replace(/\s+/g, ' ').trim();
  if (nomProfil) {
    const debut = 'Mon profil\u202f: ';
    ctx.font = `600 30px ${CORPS}`;
    const ld = ctx.measureText(debut).width;
    const taille = ajuster(ctx, nomProfil, L - 2 * M - ld, 34, 22, 800, CORPS);
    y += 54;
    ctx.font = `600 30px ${CORPS}`;
    ctx.fillStyle = 'rgba(255, 255, 255, .82)';
    ctx.fillText(debut, M, y);
    ctx.font = `800 ${taille}px ${CORPS}`;
    ctx.fillStyle = OR;
    ctx.fillText(nomProfil, M + ld, y);
  }

  // Carte blanche avec les candidats.
  const n = Math.max(1, lignes.length);
  const haut = y + 36;
  const bas = 860;
  ctx.fillStyle = CREME;
  rondRect(ctx, M - 16, haut, L - 2 * M + 32, bas - haut, 36); ctx.fill();
  const pas = (bas - haut - 24) / n;
  const rayon = Math.min(56, pas * 0.36);
  lignes.forEach((l, i) => {
    const cy = haut + 12 + pas * i + pas / 2;
    const x0 = M + 8;
    // Rang.
    ctx.fillStyle = BLEU;
    ctx.font = `800 ${Math.round(rayon * 0.8)}px ${TITRE}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x0 + 18, cy + 2);
    // Photo ronde (repli : initiales sur la couleur du parti).
    const cx = x0 + 52 + rayon;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = l.couleur; ctx.fill();
    ctx.clip();
    const img = imgs[i];
    if (img && img.naturalWidth) {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, (img.naturalWidth - s) / 2, 0, s, s, cx - rayon, cy - rayon, rayon * 2, rayon * 2);
    } else {
      ctx.fillStyle = texteSur(l.couleur);
      ctx.font = `800 ${Math.round(rayon * 0.72)}px ${TITRE}`;
      ctx.fillText(l.initiales, cx, cy + 2);
    }
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.stroke();
    // Nom, proximité et jauge.
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const xt = cx + rayon + 28;
    const pct = `${l.pourcent} %`;
    ctx.font = `800 ${Math.round(rayon * 0.78)}px ${TITRE}`;
    const lpct = ctx.measureText(pct).width;
    ctx.font = `500 22px ${CORPS}`;
    const lprox = ctx.measureText('de proximité').width;
    // Colonne de droite (comme l'app 1.15) : le pourcentage, et « de proximité » en petit dessous.
    const xpct = L - M - Math.max(lpct, lprox);
    const tNom = ajuster(ctx, l.nom, xpct - xt - 20, Math.round(rayon * 0.74), 26, 700, CORPS);
    ctx.fillStyle = '#111111';
    ctx.font = `700 ${tNom}px ${CORPS}`;
    let nom = l.nom;
    while (nom.length > 1 && ctx.measureText(nom).width > xpct - xt - 20) nom = nom.slice(0, -2).trimEnd() + '…';
    ctx.fillText(nom, xt, cy - 4);
    ctx.fillStyle = BLEU;
    ctx.font = `800 ${Math.round(rayon * 0.78)}px ${TITRE}`;
    ctx.textAlign = 'right';
    ctx.fillText(pct, L - M, cy + 4);
    ctx.font = `500 22px ${CORPS}`;
    ctx.fillStyle = '#444444';
    ctx.fillText('de proximité', L - M, cy + 38);
    ctx.textAlign = 'left';
    const lj = xpct - xt - 20;
    const yj = cy + 14;
    ctx.fillStyle = '#DDD8CA';
    rondRect(ctx, xt, yj, lj, 14, 7); ctx.fill();
    ctx.fillStyle = BLEU;
    if (l.pourcent > 0) { rondRect(ctx, xt, yj, Math.max(14, (lj * l.pourcent) / 100), 14, 7); ctx.fill(); }
  });

  // Mention fixe et invitation.
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, .82)';
  ctx.font = `500 25px ${CORPS}`;
  let ym = 908;
  for (const l of couperLignes(ctx, MENTION_IMAGE, L - 2 * M, 2)) { ctx.fillText(l, M, ym); ym += 33; }
  ctx.fillStyle = OR;
  ctx.font = `800 ${ajuster(ctx, 'Et toi\u202f? Fais le test sur Isoloir', L - 2 * M, 48, 30, 800, TITRE)}px ${TITRE}`;
  ctx.fillText('Et toi\u202f? Fais le test sur Isoloir', M, 1030);
  return cv;
}

/** Le canvas en PNG. Une photo d'un autre site qui « salit » le canvas : on redessine sans les photos. */
export async function fabriquerImage({ lignes, niveau, profil = null, logo }) {
  const enBlob = (cv) => new Promise((ok, ko) => {
    try { cv.toBlob((b) => (b ? ok(b) : ko(new Error('image'))), 'image/png'); } catch (e) { ko(e); }
  });
  try {
    return await enBlob(await dessinerImage({ lignes, niveau, profil, logo }));
  } catch {
    return enBlob(await dessinerImage({ lignes, niveau, profil, logo, photos: false }));
  }
}

/**
 * Partage : la feuille du téléphone avec le fichier et le texte si elle sait partager un fichier ; sinon téléchargement
 * de l'image et copie du texte. Renvoie 'partage', 'annule', 'telecharge' (image téléchargée, texte copié),
 * 'telecharge-sans-texte' (texte non copié) ou 'echec'.
 */
export async function partagerImage(blob, texte, { nav = navigator, telecharger = telechargerBlob, copier = copierTexte } = {}) {
  let fichier = null;
  try { fichier = new File([blob], NOM_FICHIER, { type: 'image/png' }); } catch { /* très vieux navigateur */ }
  if (fichier && nav && typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    let ok = false;
    try { ok = nav.canShare({ files: [fichier] }); } catch { ok = false; }
    if (ok) {
      try {
        await nav.share({ files: [fichier], text: texte });
        return 'partage';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'annule';
        // Autre refus (geste expiré, type refusé) : téléchargement et copie.
      }
    }
  }
  const telecharge = telecharger(blob, NOM_FICHIER);
  const copie = await copier(texte, nav);
  if (!telecharge) return copie ? 'copie' : 'echec';
  return copie ? 'telecharge' : 'telecharge-sans-texte';
}

function telechargerBlob(blob, nom) {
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

async function copierTexte(texte, nav) {
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') { await nav.clipboard.writeText(texte); return true; }
  } catch { /* ancienne méthode */ }
  try {
    const zone = document.createElement('textarea');
    zone.value = texte; zone.readOnly = true; zone.className = 'copie-cachee';
    document.body.appendChild(zone);
    zone.select();
    const ok = document.execCommand('copy');
    zone.remove();
    return ok;
  } catch { return false; }
}

/** Le message qui dit ce qui s'est passé (null : rien à dire). */
export function messagePartage(issue) {
  switch (issue) {
    case 'telecharge': return 'L’image est téléchargée et le texte avec le lien est copié : colle-le dans ton message avec l’image.';
    case 'telecharge-sans-texte': return 'L’image est téléchargée. Le texte n’a pas pu être copié.';
    case 'copie': return 'Le texte avec le lien est copié. L’image n’a pas pu être téléchargée.';
    case 'echec': return 'Le partage n’a pas marché sur ce navigateur.';
    default: return null;
  }
}
