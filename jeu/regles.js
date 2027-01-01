/* ==========================================================================
   BEFFROI · les règles de la maquette « Un tour d'ombre »
   Module ES sans dépendance ni affichage. Déterministe à la minute de jeu près :
   mêmes gestes aux mêmes minutes, même résultat. L'état est un objet simple, copiable en JSON.

   La règle d'or : l'emplacement, c'est l'heure. Rien ne vit hors de l'ombre.
     1. L'ombre du beffroi fait le tour du village en 24 h. Un bâtiment ne vit que sous elle.
     2. Sous l'ombre, une famille travaille ou dort. Travailler donne des biens, dormir des Rêves.
     3. Les biens ne voyagent que dans l'ombre : de la main à la main entre deux bâtiments
        à l'ombre ensemble (accord), ou sur le dos d'un porteur qui marche avec elle (mélodie).
        Jamais à rebours : livrer à celui d'avant demande presque un tour entier.
     4. Un Rêve retient l'ombre 15 minutes. Ensuite elle file pour rattraper le soleil.
     5. Un Blême pris dans l'ombre retrouve ses couleurs. Hors de l'ombre, il boit celles des maisons.

   Toutes les durées internes sont en MINUTES DE JEU entières (1 h = 60 min = 6 s en ×1).
   ========================================================================== */

export const CONST = {
  secondesParHeure: 6,
  minutesParSeconde: 10,
  minutesParTour: 1440,
  place: 9,                                  // rayon de la place centrale, en mètres
  // ombre = minutes d'ombre par passage, quand l'ombre est assez longue
  anneaux: {
    1: { r: 16, cases: 8, ombre: 225, nom: 'le Parvis' },
    2: { r: 26, cases: 12, ombre: 145, nom: 'la Ronde' },
    3: { r: 37, cases: 24, ombre: 105, nom: 'le Rempart' },
    4: { r: 50, cases: 24, ombre: 75, nom: 'les Jardins' },
    5: { r: 65, cases: 24, ombre: 60, nom: 'les Champs' }
  },
  anneauxMaquette: [1, 2, 3],
  saisons: {
    basse: { e0: 18, nom: 'Basse Saison', aide: 'Soleil bas : l’ombre va loin.' },
    entre: { e0: 26, nom: 'Demi-Saison', aide: 'À midi, l’ombre n’atteint plus le Rempart.' },
    haute: { e0: 34, nom: 'Haute Saison', aide: 'Soleil haut : l’ombre ne quitte plus le Parvis et la Ronde. Ici, c’est l’été qu’on prépare.' }
  },
  ages: { 1: { H: 9 }, 2: { H: 15 }, 3: { H: 23 }, 4: { H: 33 }, 5: { H: 45 }, 6: { H: 60 } },
  retenue: {
    minutesParReve: 15,                      // un Rêve tient l'ombre un quart d'heure…
    paliers: [60, 120, 180],                 // … puis il en faut 2, puis 3, à mesure que le retard grandit
    detteMax: 180,                           // trois heures de retard au plus
    rattrapage: 2                            // après, l'ombre file à cette vitesse jusqu'au soleil
  },
  sommeil: {
    besoin: 30,                              // minutes de sommeil par passage pour rester en forme (30 depuis le banc d'essai)
    parReve: 60,                             // une heure de sommeil = 1 Rêve
    nourri: 2                                // une maison qui a mangé rêve deux fois plus
  },
  fatigue: { max: 3, lenteur: 0.25 },        // +25 % de temps par degré ; au 3e, la famille s'en va
  stockMax: 3,                               // sacs gardés devant un atelier
  porteurs: 2,
  bleu: 45,                                  // une maison bleue garde l'ombre 45 min de plus
  bleme: { vitesse: 12, boit: 60, haie: 120, largeur: 5 }  // m/h, min, min, m
};

/** Les bâtiments. ombreNecessaire en heures ; cout en pierres ; note = timbre et façon de jouer. */
export const BATIMENTS = {
  ble: {
    nom: 'Champ de blé', cout: 2, ombreNecessaire: 1, entree: null, sortie: 'ble', quantite: 1,
    anneaux: [3], permis: [3], note: { timbre: 'fifre', degre: 0 },
    aide: 'Une heure d’ombre donne un sac de blé. Dans ce village, le blé pousse sur le Rempart.'
  },
  moulin: {
    nom: 'Moulin', cout: 3, ombreNecessaire: 1, entree: 'ble', sortie: 'farine', quantite: 1,
    anneaux: [1, 2], permis: [1, 2, 3], note: { timbre: 'bois', degre: 1 },
    aide: 'Un sac de blé, une heure d’ombre : un sac de farine. Pose-le après le champ.'
  },
  four: {
    nom: 'Fournil', cout: 4, ombreNecessaire: 1.25, entree: 'farine', sortie: 'pain', quantite: 4, traite: true,
    anneaux: [1, 2], permis: [1, 2, 3], note: { timbre: 'cuivre', degre: 2 },
    aide: 'Un sac de farine, 1 h 15 d’ombre d’une seule traite : quatre pains. Une fournée coupée est à refaire.'
  },
  maison: {
    nom: 'Maison', cout: 3, ombreNecessaire: 0, entree: 'pain', sortie: 'reve', quantite: 0, habitants: 4,
    anneaux: [1, 2], permis: [1, 2, 3], note: { timbre: 'voix', degre: 3 },
    aide: 'Quatre habitants. Ils mangent, puis ils dorment. Le ventre plein, on rêve deux fois plus.'
  },
  haie: {
    nom: 'Haie', cout: 1, ombreNecessaire: 0, entree: null, sortie: null, quantite: 0,
    anneaux: [3], permis: [1, 2, 3], note: { timbre: 'feuilles', degre: 0 },
    aide: 'Elle retarde les Blêmes de deux heures. Utile quand ils arrivent avant l’ombre.'
  },
  pastel: {
    nom: 'Champ de pastel', cout: 2, ombreNecessaire: 1, entree: null, sortie: 'pastel', quantite: 1,
    anneaux: [3], permis: [3], note: { timbre: 'fifre', degre: 1 },
    aide: 'Une heure d’ombre donne une cocagne, une boule de pastel.'
  },
  teinture: {
    nom: 'Teinturerie', cout: 4, ombreNecessaire: 1.5, entree: 'pastel', sortie: 'bleu', quantite: 1,
    anneaux: [1, 2], permis: [1, 2, 3], note: { timbre: 'eau', degre: 2 },
    aide: 'Une cocagne, 1 h 30 d’ombre : un bleu. Un bâtiment bleu garde l’ombre 45 min de plus.'
  },
  pierre: {
    nom: 'Chantier de pierre', cout: 3, ombreNecessaire: 1.25, entree: null, sortie: 'pierre', quantite: 1,
    anneaux: [2, 3], permis: [1, 2, 3], note: { timbre: 'marteau', degre: 0 },
    aide: '1 h 15 d’ombre taille une pierre. C’est avec elle qu’on bâtit.'
  },
  halle: {
    nom: 'Halle', cout: 4, ombreNecessaire: 0, entree: null, sortie: null, quantite: 0,
    anneaux: [1], permis: [1, 2], note: { timbre: 'cloche', degre: 4 },
    aide: 'Elle garde six sacs au frais, et les donne aux bâtiments qui sont à l’ombre avec elle.'
  }
};

/** Le village joue. L'anneau donne le registre (le centre est grave, le bord est aigu),
    le bâtiment donne le degré et le timbre. Une gamme de cinq notes : quoi qu'on pose, ça sonne juste.
    Échelle de ré mineur sans demi-ton : ré fa sol la do, en numéros MIDI. */
export const ECHELLE = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84];
export const hauteur = (type, anneau) => ECHELLE[(anneau - 1) * 2 + BATIMENTS[type].note.degre];

export const SCENARIO = {
  id: 'un-tour',
  titre: 'Un tour d’ombre',
  age: 3, saison: 'entre', heureDepart: 0, tours: 1,
  budget: 15, reves: 3, porteurs: 2,
  disponibles: ['ble', 'moulin', 'four', 'maison'],
  // Trois maisons sont déjà là : à 6 h, à midi et à 18 h.
  depart: [
    { type: 'maison', anneau: 2, case: 3, mode: 'sommeil', fixe: true },
    { type: 'maison', anneau: 1, case: 4, mode: 'sommeil', fixe: true },
    { type: 'maison', anneau: 2, case: 9, mode: 'sommeil', fixe: true }
  ],
  // Trois Blêmes entrent à 17 h par la droite. Sans toi, ils manquent l'ombre d'une quarantaine de minutes.
  blemes: [{ tour: 1, minute: 1020, heure: 18, nombre: 3, distance: 75 }],
  etoiles: [
    { id: 'pain', nom: 'Le pain', cible: 12, champ: 'nourris', texte: 'Donne à manger aux douze habitants.' },
    { id: 'reves', nom: 'Les Rêves', cible: 20, champ: 'reves', texte: 'Récolte 20 Rêves.' },
    { id: 'blemes', nom: 'Les Blêmes', cible: 3, champ: 'rendus', texte: 'Rends leurs couleurs aux trois Blêmes.' }
  ],
  // Textes de l’agent Histoire (histoire/textes.md, § 3). Jamais le mot « étoile » à l’écran : un objectif est une fenêtre qu’on éteint.
  textes: {
    accroche: 'Où tu bâtis décide de l’heure.',
    intro: 'Le soleil ne se couche plus. Il reste une seule ombre, celle du beffroi. Elle fait le tour du village en vingt-quatre heures. Ce qu’elle touche vit. Le reste attend.',
    objectif: 'Un seul tour, quinze pierres. Nourris douze habitants, récolte vingt Rêves, rends leurs couleurs à trois Blêmes.',
    regles: [
      'L’ombre part d’en bas et tourne comme une aiguille. Bâtis dans l’ordre où elle passe : champ, moulin, fournil, maisons.',
      'Une famille travaille ou dort. Le travail donne du pain, le sommeil donne des Rêves.',
      'Près du beffroi, l’ombre reste longtemps. Loin, elle ne fait que passer.'
    ],
    retenir: 'Garde le bouton enfoncé : l’ombre reste. Ça coûte des Rêves. Ensuite, elle file pour rattraper le soleil.',
    blemes: 'Trois Blêmes arrivent par la droite vers 18 h. Ils n’ont pas dormi depuis des années. Retiens l’ombre jusqu’à ce qu’ils soient dessous.',
    objectifs: {
      pain: 'Le pain : 12 habitants nourris',
      reves: 'Les Rêves : 20 récoltés',
      blemes: 'Les Blêmes : 3 rendus'
    },
    fin: [
      'L’ombre est passée et personne n’a rien remarqué. Elle repart d’en bas. Déplace deux bâtiments.',
      'Quelqu’un a mis des rideaux. C’est un début.',
      'Ça ronfle presque partout.',
      'Tout le monde a mangé. Ça ronfle jusqu’au Rempart. Chut.'
    ],
    manque: {
      pain: 'Il manque des repas. Regarde l’ordre : champ, moulin, fournil, puis les maisons.',
      reves: 'Pas assez de Rêves. Règle un champ sur « Une fournée, et au lit », ou ajoute une maison près du beffroi.',
      blemes: 'Les Blêmes sont arrivés après l’ombre. Vers 18 h, garde le bouton enfoncé.'
    },
    consignes: {
      travail: 'Au travail',
      sommeil: 'Au lit',
      alterne: 'Une fournée, et au lit'
    },
    boutons: {
      lancer: 'Lancer l’ombre',
      retenir: 'Retenir',
      encore: 'Encore un tour',
      libre: 'Village libre'
    },
    encore: 'Encore un tour'
  }
};

/** Le bac à sable : tout est ouvert, les saisons aussi, et les tours s'enchaînent. */
export const LIBRE = {
  id: 'libre',
  titre: 'Village libre',
  age: 3, saison: 'entre', heureDepart: 0, tours: 0,
  budget: 40, reves: 6, porteurs: 3,
  disponibles: ['ble', 'moulin', 'four', 'maison', 'halle', 'pastel', 'teinture', 'pierre', 'haie'],
  depart: SCENARIO.depart,
  blemes: [
    { tour: 0, minute: 1020, heure: 18, nombre: 3, distance: 75 },   // en retard sur l'ombre : attends-les
    { tour: 0, minute: 180, heure: 10, nombre: 2, distance: 75 }     // en avance sur l'ombre : une haie les retarde
  ],
  etoiles: [],
  textes: {
    accroche: 'Passe en Haute Saison, et regarde le village rétrécir.',
    intro: 'Plus d’objectif. Pose, retire, change la saison, écoute.',
    regles: ['Soleil bas, l’ombre va loin. Soleil haut, elle ne quitte plus le centre.'],
    retenir: SCENARIO.textes.retenir, blemes: SCENARIO.textes.blemes, fin: [], encore: 'Encore un tour'
  }
};

/* ---------- petits outils ---------- */
const M = 1440;
const mod = v => ((v % M) + M) % M;
const ecartMin = (a, b) => mod(a - b + M / 2) - M / 2;      // écart signé, en minutes, de −720 à 719
const arrondi = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;

const tables = new Map();
/** Portée de l'ombre, minute par minute, pour un âge et une saison. */
function tablePortee(age, saison) {
  const cle = age + saison;
  let t = tables.get(cle);
  if (!t) {
    const H = CONST.ages[age].H, e0 = CONST.saisons[saison].e0;
    t = Array.from({ length: M }, (_, m) => H / Math.tan((e0 - 6 * Math.cos(2 * Math.PI * m / M)) * Math.PI / 180));
    tables.set(cle, t);
  }
  return t;
}
const centre = (anneau, k) => k * M / CONST.anneaux[anneau].cases;
/** Demi-largeur de l'ombre, en minutes, à une distance quelconque du beffroi. */
const demiLargeur = r => Math.min(180, 1872 / r);

/** L'ombre (position m, en minutes) touche-t-elle cette case ? */
function touche(etat, anneau, k, m, bleu = false) {
  const A = CONST.anneaux[anneau], d = ecartMin(m, centre(anneau, k)), demi = A.ombre / 2;
  if (d < -demi || d >= demi) {
    if (!bleu || d < demi || d >= demi + CONST.bleu) return false;
    // la maison bleue garde l'ombre, si elle l'avait à la dernière minute
    return tablePortee(etat.age, etat.saison)[mod(centre(anneau, k) + Math.ceil(demi) - 1)] >= A.r;
  }
  return tablePortee(etat.age, etat.saison)[mod(m)] >= A.r;
}

/** Minutes d'ombre par tour pour une case, dans la saison en cours. À montrer au survol. */
export function minutesOmbre(etat, anneau, case_, bleu = false) {
  const A = CONST.anneaux[anneau], c = centre(anneau, case_);
  let n = 0;
  for (let d = -Math.ceil(A.ombre / 2) - 1; d <= A.ombre / 2 + CONST.bleu + 1; d++) if (touche(etat, anneau, case_, mod(c + d), bleu)) n++;
  return n;
}

/** Première et dernière minute d'ombre d'une case (0 à 1439, null si l'ombre ne vient jamais). */
export function fenetre(etat, anneau, case_, bleu = false) {
  const A = CONST.anneaux[anneau], c = centre(anneau, case_);
  let de = null, a = null;
  for (let d = -Math.ceil(A.ombre / 2) - 1; d <= A.ombre / 2 + CONST.bleu + 1; d++) {
    if (touche(etat, anneau, case_, mod(c + d), bleu)) { if (de === null) de = mod(c + d); a = mod(c + d); }
  }
  return de === null ? null : { de, a };
}

/** « 13 h 30 » à partir de minutes. */
export function texteHeure(minutes) {
  const m = mod(Math.round(minutes)), h = Math.floor(m / 60), q = m % 60;
  return q ? `${h} h ${String(q).padStart(2, '0')}` : `${h} h`;
}
/** « 1 h 30 », « 45 min » : une durée. */
export function texteDuree(minutes) {
  const m = Math.round(minutes), h = Math.floor(m / 60), q = m % 60;
  return h ? (q ? `${h} h ${String(q).padStart(2, '0')}` : `${h} h`) : `${q} min`;
}

/* ---------- partie ---------- */
const bilanVide = () => ({ nourris: 0, reves: 0, rendus: 0, pains: 0, bus: 0, perdus: 0, revesDepenses: 0, retenue: 0 });
const compteVide = () => ({ ombre: 0, travail: 0, sommeil: 0, attente: 0, produit: 0, recu: 0, coupe: 0 });

export function nouvellePartie(scenario = SCENARIO) {
  const etat = {
    scenario: scenario.id, age: scenario.age, saison: scenario.saison,
    disponibles: [...scenario.disponibles], etoilesVisees: scenario.etoiles.map(e => ({ ...e })),
    arrivees: scenario.blemes.map(b => ({ ...b })), tours: scenario.tours,
    soleil: scenario.heureDepart * 60, ombre: scenario.heureDepart * 60, reste: 0,
    retenue: false, credit: 0, tour: 1, fini: false,
    pierres: scenario.budget, pains: 0, reves: scenario.reves, bleu: 0, songe: 0,
    nbPorteurs: scenario.porteurs, porteurs: [],
    habitants: 0, batiments: [], blemes: [],
    bilan: bilanVide(), etoiles: [], suivant: 1
  };
  for (const d of scenario.depart) ajouter(etat, d.type, d.anneau, d.case, d.mode, !!d.fixe);
  return etat;
}

/** Même village, mêmes consignes, l'ombre revenue au départ : pour retenter le tour. */
export function recommencer(etat, scenario = etat.scenario === LIBRE.id ? LIBRE : SCENARIO) {
  const n = nouvellePartie(scenario);
  for (const b of etat.batiments) {
    if (b.fixe) continue;
    n.pierres -= BATIMENTS[b.type].cout;
    ajouter(n, b.type, b.anneau, b.case, b.mode, false);
  }
  return n;
}

function ajouter(etat, type, anneau, k, mode, fixe) {
  const b = {
    id: etat.suivant++, type, anneau, case: k, heure: arrondi(centre(anneau, k) / 60, 3), mode, fixe,
    ombre: false, activite: 'soleil', quitte: null,          // quitte : minute (soleil) où l'ombre est partie
    entree: 0, sortie: 0, avance: 0, fournees: 0,            // sacs reçus, sacs prêts, minutes de la fournée en cours
    fatigue: 0, nourri: 0, blanc: false, bleu: false, usee: false,
    dormi: 0, veille: 0, cave: type === 'halle' ? {} : null,
    compte: compteVide()
  };
  const cle = x => centre(x.anneau, x.case) * 10 + x.anneau;
  let i = etat.batiments.findIndex(x => cle(x) > cle(b));
  if (i < 0) i = etat.batiments.length;
  etat.batiments.splice(i, 0, b);                            // rangés par heure : l'ordre de pose ne change rien
  if (type === 'maison') etat.habitants += BATIMENTS.maison.habitants;
  return b.id;
}

/** → { ok, raison, avis } : avis = remarque utile même quand on peut poser. */
export function peutPoser(etat, type, anneau, case_) {
  const B = BATIMENTS[type], A = CONST.anneaux[anneau];
  if (!B || !A || !Number.isInteger(case_) || case_ < 0 || case_ >= A.cases) return { ok: false, raison: 'Hors du cadran.' };
  if (!etat.disponibles.includes(type)) return { ok: false, raison: 'Pas encore disponible.' };
  if (!B.permis.includes(anneau)) return { ok: false, raison: B.permis.length === 1 ? 'Dans ce village, le blé pousse sur le Rempart.' : 'Pas de place ici.' };
  if (etat.batiments.some(b => b.anneau === anneau && b.case === case_)) return { ok: false, raison: 'La place est prise.' };
  if (etat.pierres < B.cout) return { ok: false, raison: 'Pas assez de pierres.' };
  const m = minutesOmbre(etat, anneau, case_);
  let avis = '';
  if (type !== 'haie') {
    if (m === 0) avis = 'L’ombre n’arrive pas jusqu’ici en cette saison.';
    else if (B.traite && m < B.ombreNecessaire * 60) avis = `Trop peu d’ombre : ${texteDuree(m)} sur ${texteDuree(B.ombreNecessaire * 60)}.`;
  }
  return { ok: true, raison: '', avis };
}

/** Pose un bâtiment et rend son identifiant (null si c'est impossible). Une maison dort, un atelier travaille. */
export function poser(etat, type, anneau, case_) {
  if (!peutPoser(etat, type, anneau, case_).ok) return null;
  etat.pierres -= BATIMENTS[type].cout;
  return ajouter(etat, type, anneau, case_, type === 'maison' ? 'sommeil' : 'travail', false);
}

/** Retire un bâtiment et rend ses pierres. Les maisons du début restent. */
export function retirer(etat, id) {
  const i = etat.batiments.findIndex(b => b.id === id);
  if (i < 0 || etat.batiments[i].fixe) return false;
  const b = etat.batiments[i];
  etat.pierres += BATIMENTS[b.type].cout;
  if (b.type === 'maison') etat.habitants -= BATIMENTS.maison.habitants;
  etat.batiments.splice(i, 1);
  return true;
}

/** 'travail' : travaille tant que l'ombre est là, ne dort pas.
    'sommeil' : dort tout le passage.
    'alterne' : une fournée, puis au lit ; dort aussi quand il n'y a rien à faire. */
export function consigne(etat, id, mode) {
  const b = etat.batiments.find(x => x.id === id);
  if (!b || !['travail', 'sommeil', 'alterne'].includes(mode) || b.type === 'haie' || b.type === 'halle') return false;
  if (b.type === 'maison' && mode !== 'sommeil') return false;
  b.mode = mode;
  return true;
}

/** Peint un bâtiment en bleu (bac à sable) : l'ombre s'y attarde 45 min. */
export function peindre(etat, id) {
  const b = etat.batiments.find(x => x.id === id);
  if (!b || b.bleu || etat.bleu < 1) return false;
  etat.bleu--; b.bleu = true;
  return true;
}

/** Tenir ou lâcher l'ombre. Rend true si l'ombre est tenue après l'appel. */
export function retenir(etat, actif) {
  etat.retenue = !!actif && !etat.fini && peutTenir(etat);
  return etat.retenue;
}
const dette = etat => etat.soleil - etat.ombre;
const prixReve = etat => { const d = dette(etat), P = CONST.retenue.paliers; return d < P[0] ? 1 : d < P[1] ? 2 : 3; };
const peutTenir = etat => dette(etat) < CONST.retenue.detteMax && (etat.credit > 0 || etat.reves >= prixReve(etat));

export function saison(etat, nom) {
  if (!CONST.saisons[nom]) return false;
  etat.saison = nom;
  return true;
}

/** Où est l'ombre : heure (0 à 24), élévation du soleil en degrés, portée et hauteur du beffroi en mètres. */
export function ombre(etat) {
  const m = mod(etat.ombre), d = dette(etat);
  return {
    heure: arrondi((m + (etat.retenue ? 0 : etat.reste * (d > 0 ? CONST.retenue.rattrapage : 1))) / 60 % 24, 4),
    elevation: arrondi(CONST.saisons[etat.saison].e0 - 6 * Math.cos(2 * Math.PI * m / M), 3),
    portee: arrondi(tablePortee(etat.age, etat.saison)[m], 2),
    H: CONST.ages[etat.age].H,
    tenue: etat.retenue,
    soleil: arrondi(mod(etat.soleil) / 60, 4),               // l'heure du soleil, en avance quand on tient l'ombre
    dette: d,                                                // minutes de retard à rattraper
    filante: !etat.retenue && d > 0,
    prix: prixReve(etat)                                     // Rêves pour le prochain quart d'heure
  };
}

/** Couleur d'un bâtiment, de 1 (à l'ombre) à 0 (encre) : elle s'efface en huit heures de soleil. */
export function couleur(etat, id) {
  const b = etat.batiments.find(x => x.id === id);
  if (!b || b.blanc) return 0;
  if (b.ombre) return 1;
  return b.quitte === null ? 0 : Math.max(0, 1 - (etat.soleil - b.quitte) / 480);
}

/** Avancement de la fournée en cours, de 0 à 1. */
export function progres(etat, id) {
  const b = etat.batiments.find(x => x.id === id);
  return b && BATIMENTS[b.type].ombreNecessaire ? Math.min(1, b.avance / besoin(b)) : 0;
}

/** Fait avancer le jeu de dt secondes (×1). Rend la liste des événements, dans l'ordre. */
export function avancer(etat, dt) {
  const ev = [];
  if (etat.fini || !(dt > 0)) return ev;
  etat.reste += dt * CONST.minutesParSeconde;
  while (etat.reste >= 1 - 1e-9 && !etat.fini) { etat.reste = Math.max(0, etat.reste - 1); minute(etat, ev); }
  return ev;
}

/* ---------- le cœur : une minute de jeu ---------- */
function minute(etat, ev) {
  const dire = (type, d) => ev.push({ type, t: etat.soleil, heure: arrondi(mod(etat.ombre) / 60, 3), ...d });

  // 1. le soleil avance ; l'ombre le suit, attend ou file
  etat.soleil++;
  let pas = 1;
  if (etat.retenue) {
    if (etat.credit <= 0) {
      const prix = prixReve(etat);
      if (dette(etat) > CONST.retenue.detteMax || etat.reves < prix) {
        etat.retenue = false;
        dire('lache', { raison: etat.reves < prix ? 'reves' : 'retard' });
      } else {
        etat.reves -= prix; etat.bilan.revesDepenses += prix; etat.credit = CONST.retenue.minutesParReve;
        dire('paie', { reves: prix, reste: etat.reves });
      }
    }
    if (etat.retenue) { etat.credit--; etat.bilan.retenue++; pas = 0; }
  }
  if (pas) pas = Math.min(CONST.retenue.rattrapage, dette(etat));     // au moins 1 : le soleil vient d'avancer
  const avant = Math.floor(etat.ombre / M);
  etat.ombre += pas;
  const m = mod(etat.ombre);

  // 2. l'ombre entre, l'ombre sort
  for (const b of etat.batiments) {
    const a = touche(etat, b.anneau, b.case, m, b.bleu);
    if (a && !b.ombre) {
      b.ombre = true; b.fournees = 0; b.nourri = 0; b.dormi = 0; b.veille = 0; b.manque = false;
      dire('ombre-entre', { id: b.id });
      if (!b.blanc) dire('note', { id: b.id, anneau: b.anneau, batiment: b.type, mode: b.mode, timbre: BATIMENTS[b.type].note.timbre, midi: hauteur(b.type, b.anneau), duree: minutesOmbre(etat, b.anneau, b.case, b.bleu) });
    } else if (!a && b.ombre) sortir(etat, b, dire);
  }

  // 3. les Blêmes marchent
  for (const a of etat.arrivees) {
    if ((a.tour === 0 || a.tour === etat.tour) && mod(etat.soleil) === a.minute) {
      const g = { id: etat.suivant++, nombre: a.nombre, heure: a.heure, r: a.distance, etat: 'marche', attente: 0, cible: null };
      etat.blemes.push(g);
      dire('bleme-arrive', { id: g.id, nombre: g.nombre, cote: g.heure });
    }
  }
  for (const g of etat.blemes) marcher(etat, g, m, dire);
  etat.blemes = etat.blemes.filter(g => g.etat !== 'parti' && !(g.etat === 'rendu' && g.attente <= 0));

  // 4. les sacs passent de main en main, ou sur le dos des porteurs
  livrer(etat, dire);

  // 5. chacun travaille, mange ou dort
  for (const b of etat.batiments) if (b.ombre) vivre(etat, b, dire);

  // 6. minuit : le tour est fini
  for (const e of etat.etoilesVisees) {
    if (!etat.etoiles.includes(e.id) && etat.bilan[e.champ] >= e.cible) { etat.etoiles.push(e.id); dire('objectif', { etoile: e.id, texte: e.nom }); }
  }
  if (Math.floor(etat.ombre / M) > avant) {
    dire('tour-fini', { tour: etat.tour, bilan: { ...etat.bilan }, etoiles: [...etat.etoiles] });
    if (etat.tours && etat.tour >= etat.tours) { etat.fini = true; etat.retenue = false; }
    else { etat.tour++; etat.bilan = bilanVide(); for (const b of etat.batiments) b.compte = compteVide(); }
  }
}

function sortir(etat, b, dire) {
  const B = BATIMENTS[b.type];
  b.ombre = false; b.quitte = etat.soleil; b.activite = 'soleil';
  if (B.traite && b.avance > 0) {                            // fournée coupée : la farine reste, le temps est perdu
    dire('coupe', { id: b.id, manque: Math.ceil(besoin(b) - b.avance) });
    b.avance = 0; b.entree++; b.compte.coupe++;
  }
  if (b.sortie > 0) {                                        // sacs restés dehors : le soleil les blanchit
    dire('blanchit', { id: b.id, bien: B.sortie, n: b.sortie });
    etat.bilan.perdus += b.sortie; b.sortie = 0;
  }
  if (b.blanc) { b.blanc = false; dire('couleur', { id: b.id }); }
  else if (b.dormi + b.veille > 0 && b.type !== 'haie' && b.type !== 'halle') {
    const f = b.fatigue;
    b.fatigue = b.dormi >= CONST.sommeil.besoin ? Math.max(0, f - 1) : Math.min(CONST.fatigue.max, f + 1);
    if (b.fatigue !== f) dire('fatigue', { id: b.id, degre: b.fatigue });
  }
  dire('ombre-sort', { id: b.id });
}

const besoin = b => BATIMENTS[b.type].ombreNecessaire * 60 * (1 + CONST.fatigue.lenteur * Math.min(2, b.fatigue));
/** Minutes d'ombre qui restent à ce bâtiment pendant ce passage, si on ne retient pas l'ombre. */
function resteOmbre(etat, b) {
  let n = 0, m = etat.ombre, d = dette(etat);
  while (n < 400 && touche(etat, b.anneau, b.case, mod(m), b.bleu)) { const p = d > 0 ? Math.min(2, d + 1) : 1; m += p; d -= p - 1; n++; }
  return n;
}

function vivre(etat, b, dire) {
  const B = BATIMENTS[b.type], c = b.compte;
  c.ombre++;
  if (b.blanc) { b.activite = 'blanc'; return; }
  if (b.type === 'haie' || b.type === 'halle') { b.activite = 'calme'; return; }

  if (b.type === 'maison') {
    const manquants = B.habitants - b.nourri;
    if (manquants > 0 && etat.pains > 0) {
      const n = Math.min(manquants, etat.pains);
      etat.pains -= n; b.nourri += n; etat.bilan.nourris += n;
      dire('mange', { id: b.id, n });
    }
    dormir(etat, b, dire, b.nourri >= B.habitants ? CONST.sommeil.nourri : 1);
    return;
  }

  const epuise = b.fatigue >= CONST.fatigue.max;
  const veut = !epuise && (b.mode === 'travail' || (b.mode === 'alterne' && b.fournees < 1 && b.fatigue < 2));
  if (veut) {
    let pret = b.avance > 0;
    if (!pret && (!B.entree || b.entree > 0)) {
      // en « une fournée, et au lit », on ne commence pas ce que l'ombre ne laissera pas finir
      if (b.mode === 'travail' || !B.traite || resteOmbre(etat, b) >= besoin(b)) { if (B.entree) b.entree--; pret = true; }
    }
    if (pret) {
      b.activite = 'travail'; b.avance++; b.veille++; c.travail++;
      if (b.avance >= besoin(b)) {
        b.avance = 0; b.fournees++; c.produit += B.quantite;
        if (B.sortie === 'pain') { etat.pains += B.quantite; etat.bilan.pains += B.quantite; }
        else if (B.sortie === 'bleu') etat.bleu += B.quantite;
        else if (B.sortie === 'pierre') etat.pierres += B.quantite;
        else b.sortie += B.quantite;
        dire('produit', { id: b.id, bien: B.sortie, n: B.quantite });
      }
      return;
    }
    if (b.mode === 'travail') {
      b.activite = 'attente'; b.veille++; c.attente++;
      if (!b.manque) { b.manque = true; dire('manque', { id: b.id, bien: B.entree }); }
      return;
    }
  }
  dormir(etat, b, dire, 1);
}

function dormir(etat, b, dire, poids) {
  b.activite = 'sommeil'; b.dormi++; b.compte.sommeil++;
  if (etat.retenue) return;                                  // les dormeurs tiennent l'ombre : pas de Rêves pendant ce temps
  etat.songe += poids;
  if (etat.songe >= CONST.sommeil.parReve) {
    etat.songe -= CONST.sommeil.parReve;
    etat.reves++; etat.bilan.reves++;
    dire('reve', { id: b.id, n: 1 });
  }
}

/** Bâtiments à l'ombre qui veulent ce bien, le moins servi d'abord. */
function preneurs(etat, bien, sauf) {
  return etat.batiments
    .filter(b => b.ombre && !b.blanc && b.id !== sauf && BATIMENTS[b.type].entree === bien && b.type !== 'maison' && b.entree < CONST.stockMax && b.mode !== 'sommeil')
    .sort((a, b) => a.entree - b.entree);
}
const cave = h => Object.values(h.cave).reduce((s, n) => s + n, 0);

function livrer(etat, dire) {
  // les porteurs arrivés
  for (const p of etat.porteurs) {
    const c = preneurs(etat, p.bien, p.de)[0];
    if (c) { recevoir(c, p.bien); p.fini = true; dire('livre', { de: p.de, vers: c.id, bien: p.bien, main: false, duree: etat.ombre - p.depuis, porteur: p.id }); continue; }
    const h = etat.batiments.find(b => b.type === 'halle' && b.ombre && !b.blanc && cave(b) < 6);
    if (h && p.de !== h.id) { h.cave[p.bien] = (h.cave[p.bien] || 0) + 1; p.fini = true; dire('livre', { de: p.de, vers: h.id, bien: p.bien, main: false, duree: etat.ombre - p.depuis, porteur: p.id }); continue; }
    if (etat.ombre - p.depuis >= M) { p.fini = true; etat.bilan.perdus++; dire('blanchit', { id: p.de, bien: p.bien, n: 1, porteur: p.id }); }
  }
  etat.porteurs = etat.porteurs.filter(p => !p.fini);
  // les sacs prêts
  for (const b of etat.batiments) {
    if (!b.ombre || b.blanc) continue;
    const bien = BATIMENTS[b.type].sortie;
    while (b.sortie > 0) {
      const c = preneurs(etat, bien, b.id)[0];
      if (c) { b.sortie--; recevoir(c, bien); dire('livre', { de: b.id, vers: c.id, bien, main: true, duree: 0 }); continue; }
      const h = etat.batiments.find(x => x.type === 'halle' && x.ombre && !x.blanc && cave(x) < 6);
      if (h) { b.sortie--; h.cave[bien] = (h.cave[bien] || 0) + 1; dire('livre', { de: b.id, vers: h.id, bien, main: true, duree: 0 }); continue; }
      if (!charger(etat, b, bien, dire)) break;
      b.sortie--;
    }
    if (b.type === 'halle') {
      for (const x of Object.keys(b.cave)) while (b.cave[x] > 0) {
        const c = preneurs(etat, x, b.id)[0];
        if (!c) break;
        b.cave[x]--; recevoir(c, x); dire('livre', { de: b.id, vers: c.id, bien: x, main: true, duree: 0 });
      }
    }
  }
}
function recevoir(b, bien) { b.entree++; b.compte.recu++; b.manque = false; }

/** Un porteur libre prend le sac s'il existe, quelque part, un bâtiment à qui le porter. */
function charger(etat, b, bien, dire) {
  if (etat.porteurs.length >= etat.nbPorteurs) return false;
  const vers = prochain(etat, bien, b);
  if (!vers) return false;
  const p = { id: etat.suivant++, bien, de: b.id, vers: vers.id, anneauDe: b.anneau, anneauVers: vers.anneau, depuis: etat.ombre };
  etat.porteurs.push(p);
  dire('charge', { id: b.id, vers: vers.id, bien, porteur: p.id });
  return true;
}
/** Le prochain bâtiment que l'ombre touchera et qui voudra ce bien. */
function prochain(etat, bien, depuis) {
  let mieux = null, dist = Infinity;
  for (const b of etat.batiments) {
    if (b.id === depuis.id || BATIMENTS[b.type].entree !== bien || b.type === 'maison' || b.mode === 'sommeil') continue;
    const f = fenetre(etat, b.anneau, b.case, b.bleu);
    if (!f) continue;
    const d = b.ombre ? M : mod(f.de - etat.ombre);
    if (d < dist) { dist = d; mieux = b; }
  }
  return mieux;
}

function marcher(etat, g, m, dire) {
  const C = CONST.bleme;
  if (g.etat === 'rendu') { g.attente--; return; }
  if (g.etat === 'repart') { g.r += C.vitesse / 60; if (g.r > 80) g.etat = 'parti'; return; }
  // pris dans l'ombre : ils retrouvent leurs couleurs, et dorment enfin
  if (Math.abs(ecartMin(m, g.heure * 60)) <= demiLargeur(g.r) && tablePortee(etat.age, etat.saison)[m] >= g.r) {
    g.etat = 'rendu'; g.attente = 120;
    etat.bilan.rendus += g.nombre; etat.habitants += g.nombre;
    etat.reves += g.nombre; etat.bilan.reves += g.nombre;
    dire('bleme-rendu', { id: g.id, nombre: g.nombre });
    return;
  }
  if (g.etat === 'haie' || g.etat === 'boit') {
    if (--g.attente > 0) return;
    const b = etat.batiments.find(x => x.id === g.cible);
    if (g.etat === 'boit') {
      if (b) { b.blanc = true; b.avance = 0; b.sortie = 0; etat.bilan.bus++; }
      dire('bleme-bu', { id: g.id, cible: g.cible });
      g.etat = 'repart'; return;
    }
    if (b) { b.usee = true; }
    g.etat = 'marche';
  }
  if (g.r > CONST.place) g.r -= C.vitesse / 60;
  for (const n of CONST.anneauxMaquette) {
    const A = CONST.anneaux[n];
    if (Math.abs(g.r - (A.r + C.largeur)) > C.vitesse / 120) continue;
    const k = Math.round(g.heure * 60 / (M / A.cases)) % A.cases;
    const b = etat.batiments.find(x => x.anneau === n && x.case === k && !x.blanc && !x.usee);
    if (!b) continue;
    g.cible = b.id;
    if (b.type === 'haie') { g.etat = 'haie'; g.attente = C.haie; dire('bleme-haie', { id: g.id, cible: b.id }); }
    else { g.etat = 'boit'; g.attente = C.boit; dire('bleme-boit', { id: g.id, cible: b.id }); }
  }
}

/* ---------- répéter le tour ---------- */
/** Joue la fin du tour sur une copie, sans toucher à rien d'autre (l'ombre n'est pas retenue).
    → { total, etoiles, batiments: [...], liaisons: [...], evenements: [...] } */
export function prevoir(etat, gestes = null) {
  const c = JSON.parse(JSON.stringify(etat));
  if (!gestes) c.retenue = false;
  const tour = c.tour, ev = [], bandes = new Map();
  let limite = 3 * M, bilan = null;
  while (!bilan && limite-- > 0 && !c.fini) {
    const n = ev.length;
    if (gestes) gestes(c);
    minute(c, ev);
    for (let i = n; i < ev.length; i++) if (ev[i].type === 'tour-fini') bilan = ev[i];
    if (bilan) break;
    for (const b of c.batiments) {                           // ce que joue chaque bâtiment, minute par minute
      if (!b.ombre) continue;
      let l = bandes.get(b.id); if (!l) bandes.set(b.id, l = []);
      const d = l[l.length - 1], h = c.ombre;
      if (d && d.activite === b.activite && h - d.a <= 2) d.a = h; else l.push({ activite: b.activite, de: h, a: h });
    }
  }
  return {
    total: bilan ? bilan.bilan : { ...c.bilan }, etoiles: [...c.etoiles],
    batiments: c.batiments.map(b => ({
      id: b.id, type: b.type, anneau: b.anneau, case: b.case, heure: b.heure, mode: b.mode,
      ...b.compte, fatigue: b.fatigue, blanc: b.blanc, stock: b.entree,
      bandes: (bandes.get(b.id) || []).map(s => ({ activite: s.activite, de: mod(s.de), a: mod(s.a) }))
    })),
    liaisons: ev.filter(x => x.type === 'livre').map(x => ({ de: x.de, vers: x.vers, bien: x.bien, main: x.main, duree: x.duree, arrivee: Math.round(x.heure * 60) })),
    evenements: ev.filter(x => x.type !== 'ombre-entre' && x.type !== 'ombre-sort' && x.type !== 'note')
  };
}

/* ---------- aider le joueur ---------- */
/** Ce qui réclame, à cet instant, que l'on retienne l'ombre.
    → [{ type: 'fournee' | 'blemes', id, minutes, reves }] : minutes à tenir, Rêves que ça coûte. */
export function appels(etat) {
  const l = [];
  const cout = min => { let d = dette(etat), c = etat.credit, r = 0; for (let i = 0; i < min; i++) { if (c <= 0) { r += d < 60 ? 1 : d < 120 ? 2 : 3; c = CONST.retenue.minutesParReve; } c--; d++; } return r; };
  for (const b of etat.batiments) {
    if (!b.ombre || b.blanc || !BATIMENTS[b.type].traite || b.avance <= 0) continue;
    const manque = Math.ceil(besoin(b) - b.avance) - resteOmbre(etat, b);
    if (manque > 0 && manque <= 90) l.push({ type: 'fournee', id: b.id, minutes: manque, reves: cout(manque) });
  }
  for (const g of etat.blemes) {
    if (g.etat !== 'marche' || attrape(etat, g, 0)) continue;
    for (let min = 5; min <= CONST.retenue.detteMax - dette(etat); min += 5) {
      if (attrape(etat, g, min)) { l.push({ type: 'blemes', id: g.id, minutes: min, reves: cout(min) }); break; }
    }
  }
  return l;
}
/** Si on tient l'ombre `min` minutes à partir de maintenant, ce groupe la rencontre-t-il ? */
function attrape(etat, g, min) {
  let r = g.r, o = etat.ombre, d = dette(etat);
  const table = tablePortee(etat.age, etat.saison);
  let bute = CONST.place;                                    // là où un bâtiment les arrêtera
  for (const n of CONST.anneauxMaquette) {
    const A = CONST.anneaux[n], k = Math.round(g.heure * 60 / (M / A.cases)) % A.cases;
    if (A.r + CONST.bleme.largeur < r && etat.batiments.some(b => b.anneau === n && b.case === k && !b.blanc && !b.usee)) bute = A.r + CONST.bleme.largeur;
  }
  for (let i = 0; i < 360; i++) {
    if (i < min) d++; else { const p = d > 0 ? Math.min(2, d + 1) : 1; o += p; d -= p - 1; }
    const m = mod(o), e = ecartMin(m, g.heure * 60);
    if (Math.abs(e) <= demiLargeur(r) && table[m] >= r) return true;
    if ((e > 180 && e < 360) || (r <= bute && bute > CONST.place)) return false;   // l'ombre est passée, ou ils ont trouvé à boire
    r = Math.max(CONST.place, r - CONST.bleme.vitesse / 60);
  }
  return false;
}

/** Des phrases courtes pour s'améliorer, la plus utile d'abord. Rejoue le tour à blanc, sans retenir l'ombre. */
export function conseils(etat) {
  const sc = etat.scenario === LIBRE.id ? LIBRE : SCENARIO, neuf = recommencer(etat, sc), p = prevoir(neuf), l = [];
  const de = t => p.batiments.filter(b => b.type === t), somme = (t, c) => de(t).reduce((s, b) => s + b[c], 0);
  const h = b => fenetre(neuf, b.anneau, b.case);
  const dit = b => { const f = h(b); return f ? `de ${texteHeure(f.de)} à ${texteHeure(f.a)}` : 'jamais'; };
  const nom = { moulin: 'moulin', four: 'fournil', ble: 'champ' }, sac = { ble: 'le blé', farine: 'la farine' };
  for (const [t, phrase] of [['ble', 'Commence par un champ de blé, au Rempart.'], ['moulin', 'Il te faut un moulin, après le champ.'], ['four', 'Pas de fournil, pas de pain.']]) if (!de(t).length) l.push(phrase);
  for (const [t, avant, bien] of [['moulin', 'ble', 'ble'], ['four', 'moulin', 'farine']]) {
    for (const b of de(t)) {
      if (b.produit || !somme(avant, 'produit')) continue;
      const pret = p.evenements.find(e => e.type === 'produit' && e.bien === bien);
      l.push(`Ton ${nom[t]} est à l’ombre ${dit(b)}, mais ${sac[bien]} n’est prêt${bien === 'farine' ? 'e' : ''} qu’à ${texteHeure(pret.heure * 60)}. Pose-le plus loin dans le tour.`);
    }
  }
  const sacs = somme('ble', 'produit'), farine = somme('moulin', 'produit'), pains = p.total.pains;
  if (!l.length && pains < 12 && sc === SCENARIO) {
    if (sacs < 3) l.push(`Un sac de blé donne quatre pains. Il en faut trois pour douze habitants, tu en as ${sacs}.`);
    else if (farine < 3) l.push('Ton moulin n’a pas le temps de moudre trois sacs. Le Parvis reste 3 h 45 à l’ombre.');
    else l.push('Ton fournil n’a pas le temps de cuire trois fournées. Le Parvis reste 3 h 45 à l’ombre. Ou bien retiens l’ombre.');
  }
  if (!l.length && p.total.nourris < 12 && sc === SCENARIO) {
    const m = p.batiments.find(b => b.type === 'maison' && !p.evenements.some(e => e.type === 'mange' && e.id === b.id)), four = p.evenements.find(e => e.type === 'produit' && e.bien === 'pain');
    if (m && four) l.push(`La maison de ${texteHeure(m.heure * 60)} dort le ventre vide : ton premier pain sort à ${texteHeure(four.heure * 60)}. Avance toute la chaîne.`);
  }
  const veille = p.batiments.filter(b => b.type === 'ble' && b.mode === 'travail' && b.travail > 60 && b.produit <= 1);
  if (veille.length) l.push('Un champ travaille pour rien après sa moisson. Règle-le sur « Une fournée, et au lit » : la famille ira dormir, et rêver.');
  if (sc === SCENARIO && !p.etoiles.includes('blemes')) l.push('Les Blêmes entrent par la droite à 17 h. Quand l’ombre arrive sur eux, retiens-la : attends-les.');
  return l;
}
