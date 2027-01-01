/* ==========================================================================
   BEFFROI · les textes de la maquette
   Écrits par l'agent Histoire (histoire/textes.md § 3, histoire/bible.md § 9). Rien d'inventé ici :
   si un mot change, il change là-bas d'abord.
   Règle de la maison : jamais d'étoile. Un objectif est une fenêtre allumée ; atteint, elle s'éteint.
   ========================================================================== */
export const TEXTES = {
  titre: 'Un tour d’ombre',
  accroche: 'Où tu bâtis décide de l’heure.',
  intro: 'Le soleil ne se couche plus. Il reste une seule ombre, celle du beffroi. Elle fait le tour du village en vingt-quatre heures. Ce qu’elle touche vit. Le reste attend.',
  objectif: 'Un seul tour, quinze pierres. Nourris douze habitants, récolte vingt Rêves, rends leurs couleurs à trois Blêmes.',
  regles: [
    'L’ombre part d’en bas et tourne comme une aiguille. Bâtis dans l’ordre où elle passe : champ, moulin, fournil, maisons.',
    'Une famille travaille ou dort. Le travail donne du pain, le sommeil donne des Rêves.',
    'Près du beffroi, l’ombre reste longtemps. Loin, elle ne fait que passer.'
  ],
  retenir: 'Garde le bouton enfoncé : l’ombre reste. Ça coûte des Rêves. Ensuite, elle file pour rattraper le soleil.',
  blemes: 'Trois Blêmes arrivent par la droite vers 18 h. Ils n’ont pas dormi depuis des années. Retiens l’ombre jusqu’à ce qu’ils soient dessous.',
  objectifs: { pain: 'Le pain : 12 habitants nourris', reves: 'Les Rêves : 20 récoltés', blemes: 'Les Blêmes : 3 rendus' },
  fin: [
    'L’ombre est passée et personne n’a rien remarqué. Elle repart d’en bas. Déplace deux bâtiments.',
    'Quelqu’un a mis des rideaux. C’est un début.',
    'Ça ronfle presque partout.',
    'Tout le monde a mangé. Ça ronfle jusqu’au Rempart. Chut.'     // tranché par le directeur : le moulin et le fournil, eux, n’ont pas dormi
  ],
  manque: {
    pain: 'Il manque des repas. Regarde l’ordre : champ, moulin, fournil, puis les maisons.',
    reves: 'Pas assez de Rêves. Règle un champ sur « Une fournée, et au lit », ou ajoute une maison près du beffroi.',
    blemes: 'Les Blêmes sont arrivés après l’ombre. Vers 18 h, garde le bouton enfoncé.'
  },
  consignes: { travail: 'Au travail', alterne: 'Une fournée, et au lit', sommeil: 'Au lit' },
  boutons: { lancer: 'Lancer l’ombre', retenir: 'Retenir', encore: 'Encore un tour', libre: 'Village libre', commencer: 'Commencer' }
};

/** Les anneaux et les saisons ont un nom. */
export const ANNEAU = ['', 'le Parvis', 'la Ronde', 'le Rempart', 'les Jardins', 'les Champs'];
export const SAISON = { basse: 'Basse Saison', entre: 'Demi-Saison', haute: 'Haute Saison' };

/** Les trois familles déjà là, par case (anneau/case), et ce qu'on entend quand l'ombre arrive. */
export const FAMILLES = {
  '2/3': ['les Rosée', 'Bonjour. C’est déjà nous ?'],
  '1/4': ['les Midinet', 'Vite, à table. À midi, ça ne dure pas.'],
  '2/9': ['les Vesprée', 'On vous a gardé une chaise.']
};
export const DEBAUCHE = ['les Débauche', 'Il est quelle heure ?'];

/** Brune court une heure devant l'ombre et crie ce qu'elle voit. */
export const BRUNE = {
  'manque-ble': 'Plus de blé au moulin !',
  'manque-farine': 'Plus de farine au fournil !',
  coupe: 'La fournée est coupée. Faut refaire.',
  blanchit: 'Un sac est resté au soleil. Il est tout blanc.',
  'bleme-arrive': 'Ils arrivent ! À droite !',
  'bleme-boit': 'Ils boivent la porte !',
  retenue: 'Elle reste !',
  file: 'Accrochez-vous, elle file !',
  lache: 'Y a plus de Rêves ! Elle s’en va !'
};
