/* ==========================================================================
   BEFFROI · le coup de pouce du premier tour
   Pas de paragraphe : la bonne carte s'allume, les bonnes cases s'allument, et une phrase courte.
   Rien n'est écrit d'avance pour le moulin et le four : on essaie toutes les cases libres avec
   prevoir() (moins d'une milliseconde par essai) et on montre les meilleures. Le conseil reste donc juste
   quoi que le joueur ait déjà posé.
   ========================================================================== */
import * as R from './regles.js';

const copie = e => JSON.parse(JSON.stringify(e));

/** Essaie une case : ce que donnerait le tour. id : bâtiment à déplacer, ou null pour en poser un neuf. */
function essai(etat, type, anneau, k, id) {
  const e = copie(etat); if (id) R.retirer(e, id); e.pierres = Math.max(e.pierres, R.BATIMENTS[type].cout); const n = R.poser(e, type, anneau, k); if (!n) return null;
  // une première fournée tôt, beaucoup d'ombre pour les suivantes, et surtout des gens nourris
  const p = R.prevoir(e), f = p.evenements.find(x => x.type === 'produit' && x.id === n); return f ? p.total.nourris * 1000 + R.minutesOmbre(e, anneau, k) - (f.t - etat.soleil) * .2 : null;
}
/** Les trois meilleures cases pour ce bâtiment. */
export function meilleures(etat, type, id = null) {
  const L = []; for (const a of R.BATIMENTS[type].permis) for (let k = 0; k < R.CONST.anneaux[a].cases; k++) { const note = essai(etat, type, a, k, id); if (note !== null) L.push({ anneau: a, case: k, note }); }
  L.sort((x, y) => y.note - x.note); return L.slice(0, 3).filter(c => c.note > L[0].note - 130);
}
/** → { carte, cases, bouton, texte } ou null : où regarder maintenant. */
export function guider(etat, prevision, arme) {
  const de = t => etat.batiments.filter(b => b.type === t), fait = t => prevision.batiments.some(b => b.type === t && b.produit), libre = c => !etat.batiments.some(b => b.anneau === c.anneau && b.case === c.case);
  if (!de('ble').length) return { carte: 'ble', cases: [1, 2, 3].map(k => ({ anneau: 3, case: k })).filter(libre), texte: arme === 'ble' ? 'Pose-le là où ça brille.' : 'Douze ventres vides : prends un champ de blé.' };
  for (const [t, avant, prendre, ordre] of [['moulin', 'ble', 'Prends un moulin.', 'Il doit passer à l’ombre après le champ.'], ['four', 'moulin', 'Prends un fournil.', 'Il doit passer à l’ombre après le moulin.']]) {
    const L = de(t); if (!L.length) return { carte: t, cases: meilleures(etat, t), texte: arme === t ? ordre : prendre };
    if (!fait(t) && fait(avant)) return { deplacer: L[0].id, cases: meilleures(etat, t, L[0].id), texte: R.conseils(etat)[0] || 'Il est trop tôt dans le tour : fais-le glisser ici.' };
  }
  return { bouton: 'lancer', cases: [], texte: prevision.total.nourris >= 12 ? 'Tout s’enchaîne. Lance l’ombre !' : 'Ça s’enchaîne. Lance l’ombre !' };
}
