// QR code sans dépendance : mode octets (UTF-8), correction M, versions 1 à 10 (jusqu'à 213 octets).
// Suit la norme ISO/IEC 18004 (même découpage que la bibliothèque de référence de Project Nayuki).
// Sert à la page « Installer Isoloir » : le code pointe vers la page elle-même.

// Correction M : nombre de blocs et octets de correction par bloc, versions 1 à 10.
const BLOCS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const CORRECTION_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const VERSION_MAX = 10;

/** Matrice du QR code : tableau de lignes de booléens (true = module foncé), sans marge. */
export function qrMatrice(texte) {
  const octets = Array.from(new TextEncoder().encode(String(texte)));
  let version = 1;
  while (version <= VERSION_MAX && 4 + (version < 10 ? 8 : 16) + octets.length * 8 > capaciteDonnees(version) * 8) version += 1;
  if (version > VERSION_MAX) throw new Error('Texte trop long pour le QR code');

  // Flux de bits : mode octets (0100), longueur, données, fin, bourrage.
  const bits = [];
  const ajouter = (val, n) => { for (let i = n - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1); };
  ajouter(4, 4);
  ajouter(octets.length, version < 10 ? 8 : 16);
  octets.forEach((o) => ajouter(o, 8));
  const capaBits = capaciteDonnees(version) * 8;
  ajouter(0, Math.min(4, capaBits - bits.length));
  ajouter(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xEC; bits.length < capaBits; p ^= 0xEC ^ 0x11) ajouter(p, 8);
  const donnees = [];
  for (let i = 0; i < bits.length; i += 8) donnees.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  const mots = correctionEtEntrelacement(donnees, version);
  const taille = version * 4 + 17;
  const base = new Grille(taille);
  base.motifsFixes(version);
  base.placerDonnees(mots);

  // Masque : celui qui donne la plus petite pénalité.
  let meilleure = null;
  for (let masque = 0; masque < 8; masque += 1) {
    const g = base.copie();
    g.appliquerMasque(masque);
    g.infosFormat(masque);
    const p = g.penalite();
    if (!meilleure || p < meilleure.p) meilleure = { g, p };
  }
  return meilleure.g.m;
}

/** QR code en SVG (marge de 4 modules, fond blanc). `titre` : texte lu par les lecteurs d'écran. */
export function qrSvg(texte, { titre = '' } = {}) {
  const m = qrMatrice(texte);
  const n = m.length + 8;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  if (titre) svg.setAttribute('aria-label', titre);
  const fond = document.createElementNS(ns, 'rect');
  fond.setAttribute('width', n); fond.setAttribute('height', n); fond.setAttribute('fill', '#fff');
  svg.appendChild(fond);
  let d = '';
  m.forEach((ligne, y) => ligne.forEach((fonce, x) => { if (fonce) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  const chemin = document.createElementNS(ns, 'path');
  chemin.setAttribute('d', d); chemin.setAttribute('fill', '#111');
  svg.appendChild(chemin);
  return svg;
}

function modulesBruts(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const na = Math.floor(v / 7) + 2;
    r -= (25 * na - 10) * na - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}
const capaciteDonnees = (v) => Math.floor(modulesBruts(v) / 8) - CORRECTION_M[v] * BLOCS_M[v];

function positionsAlignement(v) {
  if (v === 1) return [];
  const na = Math.floor(v / 7) + 2;
  const pas = Math.floor((v * 8 + na * 3 + 5) / (na * 4 - 4)) * 2;
  const r = [6];
  for (let pos = v * 4 + 10; r.length < na; pos -= pas) r.splice(1, 0, pos);
  return r;
}

// Reed-Solomon sur GF(256), polynôme 0x11D.
function mulGF(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11D);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
function diviseurRS(degre) {
  const r = new Array(degre).fill(0);
  r[degre - 1] = 1;
  let racine = 1;
  for (let i = 0; i < degre; i += 1) {
    for (let j = 0; j < r.length; j += 1) {
      r[j] = mulGF(r[j], racine);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    racine = mulGF(racine, 0x02);
  }
  return r;
}
function resteRS(donnees, diviseur) {
  const r = new Array(diviseur.length).fill(0);
  for (const b of donnees) {
    const f = b ^ r.shift();
    r.push(0);
    diviseur.forEach((c, i) => { r[i] ^= mulGF(c, f); });
  }
  return r;
}

function correctionEtEntrelacement(donnees, v) {
  const nb = BLOCS_M[v]; const ecc = CORRECTION_M[v];
  const bruts = Math.floor(modulesBruts(v) / 8);
  const nbCourts = nb - (bruts % nb);
  const longCourt = Math.floor(bruts / nb);
  const div = diviseurRS(ecc);
  const blocs = [];
  for (let i = 0, k = 0; i < nb; i += 1) {
    const dat = donnees.slice(k, k + longCourt - ecc + (i < nbCourts ? 0 : 1));
    k += dat.length;
    const corr = resteRS(dat, div);
    if (i < nbCourts) dat.push(0);
    blocs.push(dat.concat(corr));
  }
  const r = [];
  for (let i = 0; i < blocs[0].length; i += 1) {
    blocs.forEach((b, j) => { if (i !== longCourt - ecc || j >= nbCourts) r.push(b[i]); });
  }
  return r;
}

class Grille {
  constructor(taille) {
    this.n = taille;
    this.m = Array.from({ length: taille }, () => new Array(taille).fill(false));
    this.fixe = Array.from({ length: taille }, () => new Array(taille).fill(false));
  }
  copie() {
    const g = new Grille(this.n);
    g.m = this.m.map((l) => l.slice());
    g.fixe = this.fixe;
    return g;
  }
  poser(x, y, fonce) { this.m[y][x] = fonce; this.fixe[y][x] = true; }

  motifsFixes(v) {
    const n = this.n;
    for (let i = 0; i < n; i += 1) { this.poser(6, i, i % 2 === 0); this.poser(i, 6, i % 2 === 0); }
    // Repères de position (avec leur séparateur blanc).
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
      for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
        const x = cx + dx; const y = cy + dy;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && y >= 0 && y < n) this.poser(x, y, dist !== 2 && dist !== 4);
      }
    }
    // Motifs d'alignement.
    const pos = positionsAlignement(v);
    const der = pos.length - 1;
    pos.forEach((a, i) => pos.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === der) || (i === der && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) this.poser(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    // Zones du format (réservées, remplies après le masque) et information de version.
    this.infosFormat(0);
    if (v >= 7) {
      let rem = v;
      for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bits = (v << 12) | rem;
      for (let i = 0; i < 18; i += 1) {
        const bit = ((bits >>> i) & 1) === 1;
        const a = n - 11 + (i % 3); const b = Math.floor(i / 3);
        this.poser(a, b, bit); this.poser(b, a, bit);
      }
    }
  }

  infosFormat(masque) {
    const n = this.n;
    const donnees = (0 << 3) | masque; // correction M = 00
    let rem = donnees;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((donnees << 10) | rem) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i += 1) this.poser(8, i, bit(i));
    this.poser(8, 7, bit(6)); this.poser(8, 8, bit(7)); this.poser(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) this.poser(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) this.poser(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) this.poser(8, n - 15 + i, bit(i));
    this.poser(8, n - 8, true); // module toujours foncé
  }

  placerDonnees(mots) {
    const n = this.n;
    let i = 0;
    for (let droite = n - 1; droite >= 1; droite -= 2) {
      if (droite === 6) droite = 5;
      for (let vert = 0; vert < n; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = droite - j;
          const monte = ((droite + 1) & 2) === 0;
          const y = monte ? n - 1 - vert : vert;
          if (!this.fixe[y][x] && i < mots.length * 8) {
            this.m[y][x] = ((mots[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
            i += 1;
          }
        }
      }
    }
  }

  appliquerMasque(k) {
    const f = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ][k];
    for (let y = 0; y < this.n; y += 1) for (let x = 0; x < this.n; x += 1) {
      if (!this.fixe[y][x] && f(x, y)) this.m[y][x] = !this.m[y][x];
    }
  }

  /** Pénalité de la norme (suites, blocs 2×2, faux repères, équilibre clair/foncé). */
  penalite() {
    const n = this.n; const m = this.m;
    let p = 0; let fonces = 0;
    const lignes = [];
    for (let y = 0; y < n; y += 1) lignes.push(m[y].map((c) => (c ? '1' : '0')).join(''));
    for (let x = 0; x < n; x += 1) lignes.push(m.map((l) => (l[x] ? '1' : '0')).join(''));
    for (const l of lignes) {
      for (const suite of l.match(/0{5,}|1{5,}/g) || []) p += suite.length - 2;
      const bord = `0000${l}0000`;
      for (let i = 0; i + 11 <= bord.length; i += 1) {
        const s = bord.slice(i, i + 11);
        if (s === '10111010000' || s === '00001011101') p += 40;
      }
    }
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
      if (m[y][x]) fonces += 1;
      if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
    const total = n * n;
    p += (Math.ceil(Math.abs(fonces * 20 - total * 10) / total) - 1) * 10;
    return p;
  }
}
