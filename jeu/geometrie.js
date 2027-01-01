/* ==========================================================================
   BEFFROI · géométrie du cadran
   Tout ce qui relie une heure, un lieu et l'ombre. Aucun affichage ici : le moteur
   d'image, la Portée et les règles de secours s'en servent tous.
   Repère (brief/01-contrat-image.md) : mètres, x vers l'est, y vers le nord, z en hauteur,
   beffroi en (0, 0). Midi en haut, 18 h à droite, minuit en bas, 6 h à gauche.
   ========================================================================== */

export const TAU = Math.PI * 2;

/** Caméra : regard vers le nord, plongée fixe. Écran en mètres : sx = x ; sy = SIN·y + COS·z. */
export const SIN = 0.75;
export const COS = Math.sqrt(1 - SIN * SIN);

/** Les cinq anneaux. larg = emprise le long du cercle, prof = emprise vers l'extérieur. */
export const ANNEAUX = [
  { n: 1, r: 16, cases: 8, larg: 9, prof: 8 },
  { n: 2, r: 26, cases: 12, larg: 9, prof: 8 },
  { n: 3, r: 37, cases: 24, larg: 8, prof: 8 },
  { n: 4, r: 50, cases: 24, larg: 11, prof: 10 },
  { n: 5, r: 65, cases: 24, larg: 14, prof: 12 }
];
export const PLACE = 9;                       // rayon de la place centrale

export const SAISONS = { basse: 18, entre: 26, haute: 34 };          // élévation moyenne du soleil, en degrés
export const HAUTEURS = { A1: 9, A2: 15, A3: 23, A4: 33, A5: 45, A6: 60 };

/** Ramène une heure entre 0 et 24. */
export const heure24 = h => ((h % 24) + 24) % 24;

/** Écart signé a − b en heures, entre −12 et 12. */
export const ecart = (a, b) => heure24(a - b + 12) - 12;

/** Sens de l'ombre à l'heure h (vecteur unitaire au sol). Le soleil est à l'opposé. */
export const direction = h => [-Math.sin(TAU * h / 24), -Math.cos(TAU * h / 24)];

/** Heure à laquelle l'ombre pointe vers le lieu (x, y). */
export const heureDe = (x, y) => heure24(Math.atan2(-x, -y) / TAU * 24);

/** Élévation du soleil, en degrés : haut à midi, bas à minuit, jamais couché. */
export const elevation = (h, e0) => e0 - 6 * Math.cos(TAU * h / 24);

/** Longueur de l'ombre au sol, en mètres. */
export const portee = (H, elev) => H / Math.tan(elev * Math.PI / 180);

/** Centre d'une case : anneau de 1 à 5, case k. */
export function lieu(anneau, k) {
  const a = ANNEAUX[anneau - 1], h = 24 * k / a.cases, d = direction(h);
  return { x: d[0] * a.r, y: d[1] * a.r, heure: h, r: a.r, larg: a.larg, prof: a.prof };
}

/** Case sous un point du sol, ou null (place centrale, chemins, hors du village). */
export function caseA(x, y, nbAnneaux = 5) {
  const r = Math.hypot(x, y), h = heureDe(x, y);
  for (let i = 0; i < nbAnneaux; i++) {
    const a = ANNEAUX[i];
    if (Math.abs(r - a.r) > a.prof / 2 + 1) continue;
    const k = Math.round(h / 24 * a.cases) % a.cases;
    return { anneau: i + 1, case: k };
  }
  return null;
}

/** Vrai si l'ombre atteint le centre de l'anneau à cette heure. */
export const atteint = (anneau, h, H, e0) => portee(H, elevation(h, e0)) >= ANNEAUX[anneau - 1].r;

/** Un nombre borné. */
export const borne = (v, a, b) => v < a ? a : v > b ? b : v;

/** « 13 h 30 » */
export function texteHeure(h) {
  let m = Math.round(heure24(h) * 60) % 1440;
  const q = Math.floor(m / 60); m -= q * 60;
  return m ? `${q} h ${String(m).padStart(2, '0')}` : `${q} h`;
}
