/* ==========================================================================
   BEFFROI · la maquette jouable « Un tour d'ombre »
   Branche les règles (regles.js, écrites par l'agent Gameplay, jamais modifiées ici) sur
   l'image (moteur-image.js), la Portée (portee.js) et le son (son.js).

     import { monter } from './maquette.js';
     const jeu = await monter(document.getElementById('beffroi'));   // l'élément doit avoir une hauteur

   Souris et doigt : prendre un bâtiment dans la palette, le poser sur une case (ou le glisser).
   Clavier : Espace retenir · P lancer, pause · 1 2 3 5 vitesses · flèches et Entrée poser ·
             T A S consigne · Suppr retirer · Z annuler · R recommencer · M son · Échap lâcher.
   ========================================================================== */
import * as R from './regles.js';
import * as G from './geometrie.js';
import { creerMoteur } from './moteur-image.js';
import { creerSon } from './son.js';
import { creerPortee } from './portee.js';
import { svg } from './icones.js';
import { guider } from './guide.js';
import { TEXTES, ANNEAU, SAISON, FAMILLES, DEBAUCHE, BRUNE } from './textes.js';

const ICI = new URL('.', import.meta.url).href;
const { borne } = G;
const BIENS = { ble: ['le blé', ''], farine: ['la farine', 'e'], pain: ['le pain', ''], pastel: ['la cocagne', 'e'], bleu: ['le bleu', ''], pierre: ['la pierre', 'e'], reve: ['le Rêve', ''] };
const LIEUX = { ble: 'le champ de blé', moulin: 'le moulin', four: 'le fournil', maison: 'la maison', pastel: 'le champ de pastel', teinture: 'la teinturerie', pierre: 'le chantier', halle: 'la halle', haie: 'la haie' };
const MODES = { travail: 'La famille travaille tant que l’ombre est là. Elle ne dort pas.', alterne: 'Une fois la fournée finie, tout le monde dort.', sommeil: 'La famille dort tout le passage : des Rêves.' };
const CHEZ = { ble: 'au champ', moulin: 'au moulin', four: 'au fournil', pastel: 'au champ de pastel', teinture: 'à la teinturerie', pierre: 'au chantier' };
const UNITE = { pain: 'nourris', reves: 'récoltés', blemes: 'rendus' };
/** Les règles parlent d'anneaux et d'« Alterne » ; à l'écran, on suit le glossaire de l'histoire. */
const mot = t => t && t.replace(/« Alterne »/g, '« Une fournée, et au lit »').replace('au troisième anneau', 'sur le Rempart').replace('le troisième anneau', 'le Rempart').replace('Le premier anneau', 'Le Parvis');
const joindre = l => l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1];
const maj = s => s.charAt(0).toUpperCase() + s.slice(1), pl = (n, mot, s = 's') => `${n} ${mot}${n > 1 ? s : ''}`;
const hh = h => h === 12 ? 'midi' : h === 0 ? 'minuit' : G.texteHeure(h);                       // « la maison de midi »
const de = s => s.startsWith('les ') ? 'des ' + s.slice(4) : s.startsWith('le ') ? 'du ' + s.slice(3) : 'de ' + s;
const note = m => `<svg class="ic nt ${m}" viewBox="0 0 24 24" aria-hidden="true"><path class="tige" d="M14.600 15.500V3"/><ellipse cx="9" cy="17" rx="6" ry="4.200" transform="rotate(-20 9 17)"/>${m === 'alterne' ? '<path class="demi" d="M4 19.700a6 4.200-20 0 1 8.500-5.800z"/>' : ''}</svg>`;

/** Village de démonstration, derrière l'accueil : rien à voir avec la partie. */
const VITRINE = [['four', 1, 2, 'travail'], ['maison', 1, 3, 'sommeil'], ['halle', 1, 5, 'travail'], ['moulin', 1, 1, 'travail'], ['maison', 1, 6, 'sommeil'], ['teinture', 2, 5, 'travail'], ['maison', 2, 1, 'sommeil'], ['four', 2, 7, 'travail'], ['maison', 2, 8, 'sommeil'], ['moulin', 2, 10, 'travail'], ['maison', 2, 11, 'sommeil'], ['pierre', 2, 4, 'travail'],
  ['ble', 3, 1, 'travail'], ['ble', 3, 2, 'travail'], ['ble', 3, 3, 'alterne'], ['pastel', 3, 7, 'travail'], ['pastel', 3, 8, 'travail'], ['maison', 3, 5, 'sommeil'], ['pierre', 3, 14, 'travail'], ['ble', 3, 15, 'travail'], ['maison', 3, 17, 'sommeil'], ['haie', 3, 18, 'travail'], ['ble', 3, 20, 'travail'], ['moulin', 3, 21, 'travail'], ['maison', 3, 23, 'sommeil']];

/** opt : { discret } dans une page à lire (ne prend ni la molette ni le clavier avant un clic) ; { etat } une partie à reprendre ; { moteur } réglages du moteur ;
    { avance } suit le chargement, de 0 à 1 ; { pleinEcran } ajoute les boutons .fs-btn (le bloc commun de la page les fait marcher). */
export async function monter(racine, opt = {}) {
  racine.classList.add('bf'); racine.innerHTML = `
  <canvas class="bf-monde" tabindex="0" aria-label="Le village vu d’en haut, autour du beffroi. Flèches pour choisir une case, Entrée pour poser."></canvas>
  <div class="bf-calque" aria-hidden="true"></div>
  <div class="bf-grille">
    <header class="bf-titre"><h2>Beffroi</h2><p class="bf-sous"></p><button data-a="aide" aria-label="Les règles" title="Les règles">${svg('aide')}</button></header>
    <div class="bf-res"></div>
    <ol class="bf-buts"></ol>
    <div class="bf-palette" role="toolbar" aria-label="Bâtiments à poser"></div>
    <div class="bf-zone"></div>
    <div class="bf-fiche" hidden></div>
    <p class="bf-conseil"></p>
    <div class="bf-barre">
      <button class="bf-lancer" data-a="lancer"></button>
      <span class="bf-vit" role="group" aria-label="Vitesse">${[1, 2, 3, 5].map(v => `<button data-v="${v}" aria-label="Vitesse ${v}">×${v}</button>`).join('')}</span>
      <span class="bf-sais" role="group" aria-label="Saison">${['basse', 'entre', 'haute'].map(s => `<button data-s="${s}">${SAISON[s].replace(/.Saison/, '')}</button>`).join('')}</span>
      <span class="bf-outils"><button data-a="annuler" aria-label="Annuler" title="Annuler (Z)">${svg('annuler')}</button><button data-a="recommencer" aria-label="Recommencer le tour" title="Recommencer le tour (R)">${svg('refaire')}</button><button data-a="son" aria-label="Son" title="Son (M)">${svg('muet')}</button></span>
    </div>
    <button class="bf-retenir" aria-label="Retenir l’ombre : garder enfoncé (barre Espace)"><svg class="bf-jauge" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="v" cx="50" cy="50" r="45" pathLength="100"/></svg><span class="t">${TEXTES.boutons.retenir}</span><span class="p"></span></button>
    <div class="bf-bande"><canvas class="bf-portee" role="img" aria-label="La Portée : le village déroulé de minuit à minuit, un anneau par ligne."></canvas></div>
  </div>
  <div class="bf-voile"></div>
  <p class="bf-voix" aria-live="polite"></p>`;
  const plein = opt.pleinEcran ? `<button class="fs-btn" aria-label="Plein écran">${svg('plein', 'fs-o')}${svg('reduire', 'fs-x')}</button>` : '';
  const $ = s => racine.querySelector(s), monde = $('.bf-monde'), calque = $('.bf-calque'), voile = $('.bf-voile'), bRet = $('.bf-retenir'), bLan = $('.bf-lancer'); $('.bf-outils').insertAdjacentHTML('beforeend', plein);
  const etroit = () => racine.clientWidth < 900;
  const M = await creerMoteur(monde, { secours: ICI + 'images/secours.jpg', reduction: opt.reduction || (Math.min(screen.width, screen.height) < 600 ? 2 : 1), ...(opt.moteur || {}) });
  const son = creerSon(), P = creerPortee($('.bf-portee'), { papier: '#fffefb', encre: '#1a1c3a', nuit: '#10142f', nuitB: '#1d2450', ambre: '#ffb552', reve: '#8fbcff', rouge: '#c8403c', bleu: '#3f62c9' });

  // ================================================================ état de l'affichage (les règles gardent le leur)
  const J = { sc: null, etat: null, prev: null, phase: 'accueil', vitesse: 2, arme: null, choisi: null, vise: null, histoire: [], journal: [], glisse: null, message: null, appel: null, e0: 26, tenue: 0, tour: 1, cam: 0, but: {}, premier: true, guide: true, essais: 0 };
  const vus = new Map();                        // ce que l'œil voit de chaque bâtiment, avec ses transitions
  const bat = id => J.etat.batiments.find(b => b.id === id), pose = b => G.lieu(b.anneau, b.case), H = () => R.CONST.ages[J.etat.age].H;

  function lancerScenario(sc, etat) {
    son.silence(); J.sc = sc; J.etat = etat || R.nouvellePartie(sc); J.histoire = []; J.journal = []; J.phase = 'plan'; J.arme = J.choisi = J.vise = null; J.message = null; J.but = {}; J.premier = !sc.tours || true; vus.clear();
    J.e0 = R.CONST.saisons[J.etat.saison].e0; voile.innerHTML = ''; voile.className = 'bf-voile'; racine.dataset.sc = sc.id; racine.dataset.phase = 'plan'; $('.bf-sous').textContent = sc === R.SCENARIO ? TEXTES.titre : TEXTES.boutons.libre; J.annonces = new Set(); J.chut = false; son.chut(false); paroles.forEach(p => p.n.remove()); paroles.clear();
    M.regler({ heure: 0, temps: 0, e0: J.e0, age: 'A' + J.etat.age, memoire: 'vide', tenue: 0 }); if (J.etat.soleil > 0) refaireSillage(); M.figures.length = 0; calque.textContent = ''; bulles.clear();
    construirePalette(); change(); cadrer(); boutons();
  }
  /** Après un retour en arrière : l'ombre a déjà peint le début du tour. */
  function refaireSillage() {
    const t = J.etat.ombre / 60, plein = t > 24; M.regler({ heure: plein ? t % 24 : 0, temps: plein ? t : 0, memoire: plein ? 'pleine' : 'vide' }); if (!plein) for (let h = 0; h < t; h += 2) { const u = Math.min(t, h + 2); M.regler({ heure: u % 24, temps: u, memoire: 'garde' }); }
  }
  /** Quelque chose a changé dans le village : on rejoue le tour à blanc et on redessine. */
  function change() { J.prev = R.prevoir(J.etat); J.prevSurvol = null; synchroniser(); compteurs(); fiche(); aider(); }

  /** Le coup de pouce : pendant la première préparation, ce qu'il faut toucher bat. */
  function aider() {
    const actif = J.guide && J.phase === 'plan' && J.sc === R.SCENARIO, a = J.aide = actif ? guider(J.etat, J.prev, J.arme) : null;
    for (const c of racine.querySelectorAll('.bf-carte')) c.classList.toggle('ici', !!a && a.carte === c.dataset.t && !J.arme); bLan.classList.toggle('ici', !!a && a.bouton === 'lancer'); pointer(); conseiller();
  }
  /** Une flèche au-dessus de la case à viser, ou du bâtiment à déplacer. */
  function pointer() {
    let n = calque.querySelector('.bf-pointe'); const a = J.aide, porte = J.glisse && J.glisse.bouge, c = a && !J.vise && (a.deplacer && !porte ? bat(a.deplacer) : J.arme === a.carte || porte || a.deplacer ? a.cases[0] : null); if (!c) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('span'); n.className = 'bf-pointe'; n.innerHTML = '<svg viewBox="0 0 26 30"><path d="M9 2h8v13h7L13 28 2 15h7z"/></svg>'; calque.append(n); } const p = G.lieu(c.anneau, c.case), q = M.versEcran(p.x, p.y, a.deplacer && !porte ? 12 : 2); n.style.left = q.x + 'px'; n.style.top = q.y + 'px';
  }

  // ================================================================ gestes du joueur
  const garder = () => { J.histoire.push(JSON.stringify(J.etat)); if (J.histoire.length > 60) J.histoire.shift(); };
  function poserEn(type, anneau, k) {
    const p = R.peutPoser(J.etat, type, anneau, k); if (!p.ok) { refuser(p.raison); return null; }
    garder(); const id = R.poser(J.etat, type, anneau, k); son.effet('poser'); jouer(bat(id)); if (p.avis) dire(mot(p.avis), 4); if (J.guide && J.sc === R.SCENARIO || J.etat.pierres < R.BATIMENTS[type].cout) armer(null); change(); annonce(`${R.BATIMENTS[type].nom}, ${G.texteHeure(bat(id).heure)}.`); boutons(); return id;
  }
  function deplacer(id, anneau, k) {
    const b = bat(id); if (!b || b.anneau === anneau && b.case === k) return; if (b.fixe) return refuser('Ces trois maisons étaient là avant toi.');
    const essai = JSON.parse(JSON.stringify(J.etat)); R.retirer(essai, id); const p = R.peutPoser(essai, b.type, anneau, k); if (!p.ok) return refuser(p.raison);
    garder(); const mode = b.mode; R.retirer(J.etat, id); const n = R.poser(J.etat, b.type, anneau, k); R.consigne(J.etat, n, mode); son.effet('poser'); jouer(bat(n)); J.choisi = n; if (p.avis) dire(p.avis, 4); change(); boutons();
  }
  function retirer(id) { const b = bat(id); if (!b) return; if (b.fixe) return refuser('Ces trois maisons étaient là avant toi.'); garder(); R.retirer(J.etat, id); J.choisi = null; son.effet('retirer'); change(); boutons(); }
  function consigne(id, mode) { const b = bat(id); if (!b || b.mode === mode) return; garder(); if (!R.consigne(J.etat, id, mode)) { J.histoire.pop(); return refuser(b.type === 'maison' ? 'Pas d’atelier dans une maison : on y dort.' : 'Pas de consigne ici.'); } jouer(bat(id)); change(); }
  function annuler() { if (!J.histoire.length) return; const v = J.etat.vitesse; void v; J.etat = JSON.parse(J.histoire.pop()); son.silence(); J.arme = null; if (J.phase === 'bilan') voile.innerHTML = ''; J.phase = J.etat.soleil > 0 ? 'pause' : 'plan'; if (!bat(J.choisi)) J.choisi = null; J.journal = J.journal.filter(e => e.t <= J.etat.soleil); J.chut = J.etat.etoiles.length >= 3; son.chut(J.chut); vus.clear(); refaireSillage(); change(); boutons(); }
  function recommencer() { const e = R.recommencer(J.etat), h = J.histoire; lancerScenario(J.sc, e); J.histoire = h; boutons(); }
  function choisirSaison(s) { garder(); R.saison(J.etat, s); dire(mot(R.CONST.saisons[s].aide), 5); change(); boutons(); }
  function armer(type) { J.arme = type; if (type) { J.choisi = null; if (!J.guide || J.sc !== R.SCENARIO) dire(mot(R.BATIMENTS[type].aide), 7); else J.message = null; } J.vise = null; survoler(null); fiche(); boutons(); synchroniser(); aider(); }
  function choisir(id) { J.choisi = id; if (id) J.arme = null; fiche(); boutons(); synchroniser(); }
  function refuser(texte) { son.effet('refus'); dire(mot(texte), 3.5, 'non'); }
  function jouer(b) { if (!b) return; const B = R.BATIMENTS[b.type]; if (son.pret()) son.note({ midi: R.hauteur(b.type, b.anneau), timbre: B.note.timbre, mode: b.mode, duree: 1.1, pan: pose(b).x / 45 }); }

  function lancer() {
    son.reveiller(); if (J.phase === 'plan') { J.phase = 'cours'; J.journal = []; son.effet('cloche'); } else if (J.phase === 'cours') J.phase = 'pause'; else if (J.phase === 'pause') J.phase = 'cours'; else return; if (J.phase === 'cours') { J.arme = J.choisi = null; J.message = null; survoler(null); } boutons(); synchroniser(); fiche(); aider();
  }
  function tenir(oui) {
    if (!oui) { if (J.appui) { J.appui = false; if (J.etat.retenue) { R.retenir(J.etat, false); if (R.ombre(J.etat).dette >= 15) crier('file'); } son.retenir(false); bRet.classList.remove('tenue'); } return; } if (J.appui) return; son.reveiller();
    if (J.phase === 'plan') return dire(TEXTES.retenir, 8); if (J.phase !== 'cours') return; J.appui = true; const ok = R.retenir(J.etat, true); if (ok) { crier('retenue'); son.retenir(true); bRet.classList.add('tenue'); J.retenu = true; } else refuser(R.ombre(J.etat).dette >= R.CONST.retenue.detteMax ? 'Trois heures de retard : l’ombre ne tient plus.' : 'Plus assez de Rêves pour retenir l’ombre.');
  }

  // ================================================================ boucle
  function trame(dt) {
    const e = J.etat; if (!e) return;
    if (J.phase === 'accueil') R.avancer(e, dt * 4.5);
    else if (J.phase === 'cours') { const v = e.retenue ? 1 : J.ralenti > 0 ? Math.min(1, J.vitesse) : J.vitesse; if (J.ralenti > 0) J.ralenti -= dt; for (const x of R.avancer(e, dt * v)) traiter(x, v); if (J.phase === 'cours') surveiller(); }
    const O = R.ombre(e), cible = R.CONST.saisons[e.saison].e0; J.e0 += (cible - J.e0) * Math.min(1, dt * 5); J.tenue += ((e.retenue ? 1 : 0) - J.tenue) * Math.min(1, dt * 7);
    if (Math.floor(O.heure) !== J.heure) { J.heure = Math.floor(O.heure); if (J.phase === 'cours') { son.effet('heure'); J.prev = R.prevoir(e); compteurs(); } }
    if (J.phase === 'cours' && (J.quart = (J.quart || 0) + dt) > .25) { J.quart = 0; guetter(O); }
    M.regler({ heure: O.heure, temps: (e.soleil + (e.retenue ? 0 : e.reste)) / 60, e0: J.e0, tenue: J.tenue }); J.O = O;
    animer(dt, O); figures(dt, O); suivreBulles(); suivreParoles(dt); if (J.phase !== 'accueil') { portee(O); jauge(O); }
    if (J.aide && J.aide.cases.length && !J.vise) { const f = .72 + .28 * Math.sin(performance.now() / 210); M.surbrillance(J.aide.cases.map((c, i) => ({ ...c, couleur: '#f2a13c', force: (J.arme || J.aide.deplacer ? 1.5 : 1) * (i ? .6 : 1) * (M.calme ? 1 : f) }))); }
    if (J.message && (J.message.reste -= dt) <= 0) { J.message = null; conseiller(); }
  }
  function portee(O) { P.dessiner({ etat: J.etat, ombre: O, H: H(), e0: J.e0, prevision: J.prevSurvol || J.prev, choisi: J.choisi, survol: J.vise && J.arme ? { ...J.vise, type: J.arme, mode: J.arme === 'maison' ? 'sommeil' : 'travail', ok: J.vise.ok } : null, heureVisee: J.heureVisee ?? (J.vise ? 24 * J.vise.case / G.ANNEAUX[J.vise.anneau - 1].cases : null), premier: J.etat.tour === 1 }); }

  /** Lumières, blancheur, éclat : tout glisse, rien ne saute. */
  function animer(dt, O) {
    let bouge = false; const k = Math.min(1, dt * 6); for (const b of J.etat.batiments) {
      const v = vus.get(b.id); if (!v) continue; const actif = b.ombre ? b.activite : b.mode === 'sommeil' ? 'sommeil' : 'travail', f = b.type === 'haie' || J.chut ? 0 : actif === 'travail' || actif === 'calme' ? 1 : actif === 'attente' ? .28 : 0;
      v.mode = b.type === 'haie' ? 'vide' : actif === 'sommeil' || J.chut ? 'sommeil' : 'travail'; if (Math.abs(v.feu - f) > .01) { v.feu += (f - v.feu) * k; bouge = true; } v.blancheur += ((b.blanc ? 1 : 0) - v.blancheur) * Math.min(1, dt * 1.6); v.eclat = Math.max(0, v.eclat - dt * 1.4); v.bleu = b.bleu; const at = b.bleu && b.ombre ? 1 : 0; v.attarde += (at - v.attarde) * k;
    } if (bouge) M.toucher();
    // le beffroi s'efface quand il cache ce qu'on regarde : au nord, derrière lui
    const cache = J.vise && J.vise.anneau < 3 && Math.abs(G.ecart(24 * J.vise.case / G.ANNEAUX[J.vise.anneau - 1].cases, 12)) < 1, nord = J.phase === 'accueil' ? 1 : cache || J.phase === 'cours' && Math.abs(G.ecart(O.heure, 12)) < 1.7 ? .3 : J.phase === 'cours' ? 1 : .8, t = M.dose.tour + (nord - M.dose.tour) * Math.min(1, dt * 5); if (Math.abs(t - M.dose.tour) > .004) { M.dose.tour = t; M.toucher(); }
    const est = J.etat.blemes.some(g => g.etat !== 'parti' && g.r > 34) && etroit() ? 1 : 0, c = J.cam + (est * 6 - J.cam) * Math.min(1, dt * 1.8); if (Math.abs(c - J.cam) > .01) { J.cam = c; M.cadrer({ centre: [c, J.cadreY || 3.5], zoom: M.zoom() > 1.01 ? undefined : 1 }); }
  }
  /** Rassemble les bâtiments pour le moteur (et le fantôme de celui qu'on pose). */
  function synchroniser() {
    const L = J.etat.batiments.filter(b => !(J.glisse && J.glisse.id === b.id && J.glisse.bouge)).map(b => { let v = vus.get(b.id); if (!v) vus.set(b.id, v = { id: b.id, type: b.type, anneau: b.anneau, case: b.case, feu: 0, blancheur: b.blanc ? 1 : 0, eclat: 0, attarde: 0, mode: b.mode }); v.anneau = b.anneau; v.case = b.case; return v; });
    const type = J.glisse && J.glisse.bouge ? J.glisse.type : J.arme; if (type && J.vise && !J.vise.occupe) L.push({ id: 'fantome', type, anneau: J.vise.anneau, case: J.vise.case, fantome: J.vise.ok ? 'ok' : 'non' });
    M.batiments(L); M.selection(J.choisi, J.vise && J.vise.occupe && !J.arme ? J.vise.occupe : null);
    const plan = J.phase === 'plan' || J.phase === 'pause', B = type && R.BATIMENTS[type]; M.reperes({ guide: J.phase === 'accueil' ? [] : [1, 2, 3].map(n => B ? (B.permis.includes(n) ? (B.anneaux.includes(n) ? 1 : .45) : 0) : plan ? .22 : 0), portee: plan ? .9 : 0, fantome: J.vise || J.heureVisee != null ? { heure: J.heureVisee ?? 24 * J.vise.case / G.ANNEAUX[J.vise.anneau - 1].cases, force: .9 } : null });
    M.surbrillance(J.vise && !J.vise.occupe ? [{ anneau: J.vise.anneau, case: J.vise.case, couleur: type ? (J.vise.ok ? '#3f62c9' : '#b93a2b') : '#f2a13c', force: type ? 1 : .7 }] : []);
  }

  /** Porteurs et Blêmes : les règles disent où ils sont, on les fait marcher. */
  let pasB = 0;
  function figures(dt, O) {
    const F = M.figures, e = J.etat; for (let i = F.length - 1; i >= 0; i--) if (F[i].regle) F.splice(i, 1); if (J.phase === 'cours' || J.phase === 'accueil') pasB += dt * 1.1;
    e.porteurs.forEach((p, i) => { const k = borne((e.ombre - p.depuis) / 90, 0, 1), a = G.ANNEAUX[p.anneauDe - 1].r, b = G.ANNEAUX[p.anneauVers - 1].r, r = a + (b - a) * k * k * (3 - 2 * k) + 5.2, d = G.direction(O.heure + (i - .5) * .16); F.push({ regle: 1, type: 'porteur', x: d[0] * r, y: d[1] * r, pas: pasB * 1.3 + i * .4, lampe: true, gauche: G.direction(O.heure + 1)[0] < d[0] }); });
    { const court = J.phase === 'cours' || J.phase === 'accueil', vise = O.heure + .15 + avance(), d = G.ecart(vise, brune.h); if (court) brune.h = G.heure24(brune.h + d * Math.min(1, dt * 4)); else if (Math.abs(d) > .4) brune.h = G.heure24(vise); const v = G.direction(brune.h), bouge = court && !e.retenue; brune.x = v[0] * 21; brune.y = v[1] * 21; F.push({ regle: 1, type: 'brune', x: brune.x, y: brune.y, taille: 3.4, pas: bouge ? pasB * 2.4 : 0, gauche: G.direction(brune.h + .5)[0] < v[0] ? !e.retenue : !!e.retenue }); }
    for (const g of e.blemes) { if (g.etat === 'parti') continue; const rendu = g.etat === 'rendu', marche = g.etat === 'marche' || g.etat === 'repart', q = rendu ? 1 - g.attente / 120 : 0; for (let i = 0; i < g.nombre; i++) { const d = G.direction(g.heure), lat = (i - (g.nombre - 1) / 2) * 2.5, r = (g.r + (i % 2) * 1.8) * (1 - q * .35); F.push({ regle: 1, type: rendu ? 'habitant' : 'bleme', x: d[0] * r + d[1] * lat, y: d[1] * r - d[0] * lat, pas: marche || rendu ? pasB + i * .33 : 0, alpha: rendu ? Math.min(1, g.attente / 24) : borne((80 - g.r) / 5, 0, 1), lampe: rendu, gauche: g.etat === 'repart' ? d[0] < 0 : d[0] > 0 }); } }
  }

  // ================================================================ ce qui arrive pendant le tour
  function traiter(e, v) {
    J.journal.push(e); const b = e.id != null ? bat(e.id) : null, sec = m => m / 10 / v, px = b ? pose(b).x / 45 : 0;
    switch (e.type) {
      case 'note': son.note({ midi: e.midi, timbre: e.timbre, mode: e.mode === 'sommeil' ? 'sommeil' : 'travail', duree: sec(e.duree), pan: px }); if (vus.get(e.id)) vus.get(e.id).eclat = 1; break;
      case 'ombre-entre': { const f = b && b.fixe && FAMILLES[b.anneau + '/' + b.case]; if (f) parler('f' + b.id, f, () => ({ ...pose(b), z: 9.5 }), 3.4); break; }
      case 'produit': son.effet('sac'); etiquette(e.id, e.bien, e.bien === 'pain' ? `+${e.n}` : '+1'); break;
      case 'livre': { const a = bat(e.de), c = bat(e.vers); if (a && c && e.main) M.marcher({ de: pose(a), vers: pose(c), duree: 1.3, detour: 2 }); son.effet('sac'); break; }
      case 'mange': etiquette(e.id, 'pain', pl(e.n, 'repas', '')); break;
      case 'reve': M.emettre('reve', e.id, 4); son.effet('reve'); break;
      case 'coupe': son.effet('coupe'); etiquette(e.id, 'four', 'coupée', 'non'); crier('coupe'); break;
      case 'blanchit': if (b) etiquette(e.id, e.bien, 'blanchi', 'non'); crier('blanchit'); break;
      case 'manque': etiquette(e.id, e.bien, 'manque', 'non'); break;
      case 'lache': tenir(false); if (e.raison === 'reves') crier('lache'); break;
      case 'bleme-arrive': crier('bleme-arrive', 4); break;
      case 'bleme-haie': dire('La haie les retarde.', 4); break;
      case 'bleme-boit': crier('bleme-boit'); break;
      case 'bleme-bu': son.effet('blanc'); break;
      case 'bleme-rendu': { son.effet('couleur'); const g = J.etat.blemes.find(q => q.id === e.id), d = g && G.direction(g.heure), r0 = g && g.r; if (g) parler('debauche', DEBAUCHE, () => ({ x: d[0] * r0, y: d[1] * r0, z: 4 }), 4.5); break; }
      case 'objectif': son.effet('eteindre'); if (J.etat.etoiles.length >= 3) { J.chut = true; son.chut(true); racine.classList.add('bf-chut'); } break;     // les trois fenêtres sont éteintes : silence
      case 'tour-fini': J.essais++; J.guide = false; J.dernier = { bilan: e.bilan, etoiles: e.etoiles }; if (J.etat.fini) { tenir(false); J.phase = 'fin'; J.arme = null; boutons(); setTimeout(() => { if (J.phase === 'fin') { J.phase = 'bilan'; bilan(); } }, M.calme ? 0 : 1100); son.effet('cloche'); } else { dire(`Tour ${e.tour} : ${pl(e.bilan.nourris, 'repas', '')}, ${pl(e.bilan.reves, 'Rêve')}.`, 6, 'oui'); J.journal = []; J.annonces.clear(); } break;
    }
    if (['produit', 'reve', 'mange', 'bleme-rendu', 'paie', 'objectif'].includes(e.type)) compteurs();
    if (['livre', 'charge', 'blanchit', 'coupe', 'bleme-bu', 'bleme-rendu', 'lache'].includes(e.type)) J.prev = R.prevoir(J.etat);
  }
  /** L'ombre mérite-t-elle d'être retenue maintenant ? Le bouton bat, et le temps ralentit une fois. */
  let guet = 0; function surveiller() {
    if (++guet % 6) return; const a = J.etat.retenue ? null : R.appels(J.etat).filter(x => x.reves <= J.etat.reves).sort((x, y) => x.minutes - y.minutes)[0] || null, cle = a ? a.type + a.id : ''; bRet.classList.toggle('appel', !!a);
    if (a && J.appel !== cle) { J.appel = cle; if (J.vitesse > 1) J.ralenti = a.type === 'blemes' ? 6 : 3.5; dire(a.type === 'fournee' ? `Retiens l’ombre : encore ${a.minutes} min de four.` : `Retiens l’ombre jusqu’à ce qu’ils soient dessous (${pl(a.reves, 'Rêve')}).`, 8, 'appel'); } if (!a) J.appel = cle;
  }

  // ================================================================ petits mots posés sur la carte
  let derniers = [];
  function etiquette(id, icone, texte, genre = '') { const b = bat(id); if (!b || !M.enMarche()) return; const p = pose(b), q = M.versEcran(p.x, p.y, 8), t = performance.now(); derniers = derniers.filter(d => t - d.t < 1100); while (derniers.some(d => Math.abs(d.x - q.x) < 84 && Math.abs(d.y - q.y) < 25)) q.y -= 26; derniers.push({ ...q, t }); const n = document.createElement('span'); n.className = 'bf-mot ' + genre; n.innerHTML = svg(icone); n.append(' ' + texte); n.style.left = q.x + 'px'; n.style.top = q.y + 'px'; n.onanimationend = () => n.remove(); calque.append(n); if (calque.childElementCount > 26) calque.firstElementChild.remove(); }
  const bulles = new Map();
  function suivreBulles() {                     // au-dessus de chaque maison à l'ombre : ce qu'elle fait
    const vivants = new Set(); if (J.phase !== 'accueil' && J.phase !== 'plan' && !J.chut) for (const b of J.etat.batiments) {
      if (!b.ombre || b.blanc || (b.activite !== 'travail' && b.activite !== 'attente')) continue; vivants.add(b.id); let n = bulles.get(b.id); if (!n) { n = document.createElement('span'); n.className = 'bf-bulle'; n.innerHTML = '<i></i>'; calque.append(n); bulles.set(b.id, n); n.etat = ''; }
      const B = R.BATIMENTS[b.type], att = b.activite === 'attente', cle = b.activite; if (n.etat !== cle) { n.etat = cle; n.firstElementChild.innerHTML = svg(att ? B.entree : B.sortie || 'pain'); n.classList.toggle('attend', att); } const p = pose(b), q = M.versEcran(p.x, p.y, b.type === 'moulin' ? 14 : 9.5); n.style.transform = `translate(${q.x}px,${q.y}px)`; n.style.setProperty('--p', att ? 0 : R.progres(J.etat, b.id).toFixed(3));
    } for (const [id, n] of bulles) if (!vivants.has(id)) { n.remove(); bulles.delete(id); }
  }
  /** Une phrase dite par quelqu'un, qui suit sa place sur la carte. */
  const paroles = new Map();
  function parler(qui, [nom, texte], ou, duree) { const av = paroles.get(qui); if (av) av.n.remove(); const n = document.createElement('span'); n.className = 'bf-parole ' + (qui === 'brune' ? 'brune' : ''); const b = document.createElement('b'); b.textContent = nom; n.append(b, texte); calque.append(n); paroles.set(qui, { n, ou, reste: duree }); suivreParoles(0); }
  function suivreParoles(dt) { const w = racine.clientWidth, mis = []; for (const [q, p] of paroles) { p.reste -= dt; if (p.reste <= 0) { p.n.remove(); paroles.delete(q); continue; } const l = p.ou(), e = M.versEcran(l.x, l.y, l.z), m = p.n.offsetWidth / 2 + 8; const ph = p.n.offsetHeight; let X = borne(e.x, m, w - m), Y = Math.max(e.y, ph + 8); for (const o of mis) if (Math.abs(o.X - X) < o.m + m - 8 && Y > o.Y - o.h && Y - ph < o.Y) { Y = o.Y - o.h - 5; if (Y - ph < 4) Y = o.Y + ph + 5; } mis.push({ X, Y, m, h: ph }); p.n.style.left = X + 'px'; p.n.style.top = Y + 'px'; } }
  /** Brune court devant l'ombre, entre le Parvis et la Ronde. */
  const brune = { h: 1, x: 0, y: -21 }, avance = () => J.phase === 'cours' ? Math.min(5, J.vitesse) : 1;      // toujours six secondes devant, quelle que soit la vitesse
  function crier(cle, duree = 2.8) { if (!BRUNE[cle] || J.phase !== 'cours') return; const t = performance.now(); if (brune.cle === cle && t - brune.t < 9000) return; brune.cle = cle; brune.t = t; parler('brune', ['Brune', BRUNE[cle]], () => ({ x: brune.x, y: brune.y, z: 4.4 }), duree); }
  /** Elle voit une heure plus loin : ce qui va manquer dans le quartier suivant. */
  function guetter(O) { if (J.phase !== 'cours') return; for (const e of J.prev.evenements) { if (e.type !== 'manque' && e.type !== 'coupe') continue; const d = e.t - J.etat.soleil, c = e.type + e.id + J.etat.tour; if (d < 0 || d > 62 * avance() || J.annonces.has(c)) continue; J.annonces.add(c); crier(e.type === 'coupe' ? 'coupe' : 'manque-' + e.bien); } void O; }
  function dire(texte, duree = 4, genre = '') { J.message = { texte, reste: duree, genre }; ecrireConseil(texte, genre); }
  function ecrireConseil(t, genre = '') { const c = $('.bf-conseil'); if (c.textContent !== t) { c.textContent = t; c.dataset.g = genre; } }
  function annonce(t) { $('.bf-voix').textContent = t; }
  function conseiller() { if (J.message || J.phase === 'accueil') return; if (J.aide) return ecrireConseil(mot(J.aide.texte), 'guide'); if (J.phase === 'plan') { const c = R.conseils(J.etat).map(mot); ecrireConseil(J.prev.etoiles.length >= 2 && c.length < 2 ? `Tout s’enchaîne. ${c[0] || ''}` : c[0] || (J.sc.tours ? 'Tout s’enchaîne. Lance l’ombre.' : J.sc.textes.accroche)); } else if (J.phase === 'pause') ecrireConseil('En pause. Tu peux tout changer.'); else ecrireConseil(''); }

  // ================================================================ tableaux de bord
  function compteurs() {
    const e = J.etat, res = [['pierre', e.pierres, 'pierres à dépenser'], ['reve', e.reves, 'Rêves']]; if (e.pains || e.bilan.pains) res.push(['pain', e.pains, 'pains']); if (e.disponibles.includes('teinture')) res.push(['bleu', e.bleu, 'bleus']);
    $('.bf-res').innerHTML = res.map(([i, n, t]) => `<span class="${i}" title="${t}">${svg(i)}<b>${n}</b><small>${t.split(' ')[0]}</small></span>`).join('');
    const pr = J.prevSurvol || J.prev, base = J.prev, L = e.etoilesVisees, boite = $('.bf-buts'); if (!L.length) { boite.innerHTML = `<li class="libre">${J.sc.textes.accroche}</li>`; return; }
    if (boite.childElementCount !== L.length || !boite.querySelector('.fen')) boite.innerHTML = L.map(o => `<li title="${TEXTES.objectifs[o.id] || o.texte}"><span class="fen"><i></i></span><span class="n">${o.nom}</span><span class="c"></span></li>`).join('');
    L.forEach((o, i) => { const n = e.bilan[o.champ], p = Math.max(n, pr.total[o.champ]), d = p - Math.max(n, base.total[o.champ]), fait = e.etoiles.includes(o.id), li = boite.children[i]; li.classList.toggle('fait', fait); li.classList.toggle('prevu', p >= o.cible); li.style.setProperty('--n', Math.min(100, n / o.cible * 100) + '%'); li.style.setProperty('--p', Math.min(100, p / o.cible * 100) + '%'); li.querySelector('.c').innerHTML = `<b>${J.phase === 'plan' ? p : n}</b>/${o.cible} <small>${UNITE[o.id] || ''}</small>${d ? `<em>${d > 0 ? '+' : ''}${d}</em>` : ''}`; });
    for (const c of racine.querySelectorAll('.bf-carte')) c.classList.toggle('cher', e.pierres < R.BATIMENTS[c.dataset.t].cout);
  }
  function construirePalette() {
    const V = man && man.vignettes; $('.bf-palette').innerHTML = J.etat.disponibles.map(t => { const B = R.BATIMENTS[t], i = V ? V.ordre.indexOf(t) : 0, n = V ? V.ordre.length : 1; return `<button class="bf-carte" data-t="${t}" title="${B.aide}"><i class="v" style="background-size:${n * 100}% 200%;background-position:${n > 1 ? i / (n - 1) * 100 : 0}% 0"></i><span class="n">${B.nom.replace(/^Champ de /, '').replace(/^Chantier de /, '').replace(/^./, c => c.toUpperCase())}</span><span class="c">${svg('pierre')}${B.cout}</span></button>`; }).join('');
  }
  function fiche() {
    const f = $('.bf-fiche'), b = J.choisi && J.phase !== 'accueil' ? bat(J.choisi) : null; f.hidden = !b; racine.classList.toggle('bf-avec-fiche', !!b); if (!b) return; const B = R.BATIMENTS[b.type], w = R.fenetre(J.etat, b.anneau, b.case, b.bleu), p = (J.prev.batiments || []).find(q => q.id === b.id);
    const fait = []; if (p && w) { if (p.travail) fait.push(`travaille ${R.texteDuree(p.travail)}`); if (p.sommeil) fait.push(`dort ${R.texteDuree(p.sommeil)}`); if (p.attente > 5) fait.push(`<em>attend ${R.texteDuree(p.attente)}</em>`); }
    const modes = b.type === 'maison' || b.type === 'haie' || b.type === 'halle' ? '' : `<div class="modes" role="group" aria-label="Consigne">${Object.entries(MODES).map(([m, t]) => `<button data-m="${m}" aria-pressed="${b.mode === m}" title="${t}">${note(m)}<span>${TEXTES.consignes[m]}</span></button>`).join('')}</div>`;
    f.innerHTML = `<button class="x" data-a="lacher" aria-label="Fermer">${svg('fermer')}</button><h3>${b.fixe && FAMILLES[b.anneau + '/' + b.case] ? 'Maison ' + de(FAMILLES[b.anneau + '/' + b.case][0]) : B.nom}</h3><p class="h">${w ? `À l’ombre de ${R.texteHeure(w.de)} à ${R.texteHeure(w.a)}` : '<em>L’ombre ne vient pas ici</em>'}</p>${modes}<p class="d">${fait.length ? maj(joindre(fait)) + '.' : mot(B.aide)}</p><div class="actes">${b.fixe ? '<small>Cette maison était là avant toi.</small>' : `<button data-a="retirer">${svg('retirer')}Retirer</button>`}${J.etat.bleu >= 1 && !b.bleu ? `<button data-a="peindre">${svg('bleu')}Peindre en bleu</button>` : ''}</div>`;
  }
  function boutons() {
    racine.dataset.phase = J.phase; const L = { plan: ['jouer', TEXTES.boutons.lancer], cours: ['pause', 'Pause'], pause: ['jouer', 'Reprendre'], fin: ['pause', 'Fin du tour'], bilan: ['jouer', 'Fin du tour'], accueil: ['jouer', 'Commencer'] }[J.phase]; bLan.innerHTML = svg(L[0]) + `<span>${L[1]}</span>`; bLan.disabled = J.phase === 'fin' || J.phase === 'bilan';
    for (const b of racine.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', +b.dataset.v === J.vitesse); for (const b of racine.querySelectorAll('.bf-sais [data-s]')) b.setAttribute('aria-pressed', J.etat && b.dataset.s === J.etat.saison); for (const b of racine.querySelectorAll('.bf-carte')) b.setAttribute('aria-pressed', b.dataset.t === J.arme);
    $('[data-a=annuler]').disabled = !J.histoire.length; $('[data-a=son]').innerHTML = svg(son.actif ? 'son' : 'muet'); $('[data-a=son]').setAttribute('aria-pressed', son.actif);
  }
  function jauge(O) { const p = O.dette / R.CONST.retenue.detteMax * 100; bRet.style.setProperty('--d', p.toFixed(1)); const t = O.tenue ? `+${O.dette} min` : O.filante ? 'elle file…' : `${O.prix > 1 ? O.prix + ' Rêves' : '1 Rêve'} le quart d’heure`; if (J.tj !== t) { J.tj = t; bRet.querySelector('.p').textContent = t; } bRet.classList.toggle('vide', J.etat.reves < O.prix && !O.tenue); }

  // ================================================================ accueil et bilan
  function accueil() {
    J.phase = 'accueil'; J.sc = R.LIBRE; const e = R.nouvellePartie(R.LIBRE); e.pierres = 999; e.batiments = []; e.arrivees = []; for (const [t, a, k, m] of VITRINE) { const id = R.poser(e, t, a, k); if (id) R.consigne(e, id, m); } e.soleil = e.ombre = 1440 + 20.4 * 60; J.etat = e; J.prev = R.prevoir(e); J.e0 = 22; racine.dataset.phase = 'accueil';
    M.regler({ heure: 20.4, temps: 44.4, e0: 22, age: 'A3', memoire: 'pleine' }); synchroniser(); voile.className = 'bf-voile accueil'; voile.innerHTML = `<div class="bf-panneau"><h2>Beffroi</h2><p class="a">${TEXTES.accroche}</p><p>${TEXTES.intro}</p><div class="actes"><button class="fort" data-a="commencer">${svg('jouer')}${TEXTES.boutons.commencer}</button><button data-a="libre">${TEXTES.boutons.libre}</button></div></div>${plein}`; boutons();
  }
  /** Les règles, pour qui les cherche. */
  function aide() {
    if (voile.classList.contains('aide')) { voile.innerHTML = ''; voile.className = 'bf-voile'; return; } if (J.phase === 'cours') lancer(); voile.className = 'bf-voile bilan aide';
    voile.innerHTML = `<div class="bf-panneau"><h2>${TEXTES.objectif}</h2><ul class="recit">${[...TEXTES.regles, TEXTES.retenir, TEXTES.blemes].map(t => `<li class="oui">${t}</li>`).join('')}</ul><p class="touches">Clavier : <b>Espace</b> retenir, <b>P</b> pause, <b>1 2 3 5</b> vitesses, <b>T A S</b> consigne, <b>Z</b> annuler, <b>M</b> son.</p><div class="actes"><button class="fort" data-a="aide">D’accord</button></div></div>`; voile.querySelector('.fort').focus({ preventScroll: true });
  }
  function bilan() {
    const e = J.etat, n = e.etoiles.length, tout = n === 3, manque = e.etoilesVisees.filter(o => !e.etoiles.includes(o.id)).map(o => o.id), chaine = R.conseils(e).filter(t => !/^Les Blêmes/.test(t)), C = manque.map((id, i) => mot(i === 0 && id === 'pain' && chaine[0] || TEXTES.manque[id])).slice(0, etroit() && racine.clientHeight < 860 ? 1 : 2); voile.className = 'bf-voile bilan' + (tout ? ' nuit' : '');
    voile.innerHTML = `<div class="bf-panneau"><ol class="bf-buts" aria-label="${n} sur 3">${e.etoilesVisees.map(o => `<li class="${e.etoiles.includes(o.id) ? 'fait' : ''}" style="--n:${Math.min(100, e.bilan[o.champ] / o.cible * 100)}%;--p:0%"><span class="fen"><i></i></span><span class="n">${o.nom}</span><span class="c"><b>${e.bilan[o.champ]}</b>/${o.cible}</span></li>`).join('')}</ol><h2>${tout ? TEXTES.fin[3].replace(' Chut.', '<br>Chut.') : TEXTES.fin[n]}</h2>${tout ? '' : `<ul class="recit">${raconter().map(l => `<li class="${l.g}">${l.t}</li>`).join('')}</ul>`}${C.length ? `<div class="mieux">${C.map(c => `<p>${c}</p>`).join('')}</div>` : ''}<div class="actes"><button class="fort" data-a="recommencer">${svg('refaire')}${TEXTES.boutons.encore}</button>${n ? `<button data-a="libre">${TEXTES.boutons.libre}</button>` : '<button data-a="commencer">Tout effacer</button>'}</div></div>`; annonce(TEXTES.fin[n]); voile.querySelector('.fort').focus({ preventScroll: true });
  }
  /** Le bilan : ce qui s'est passé, dans l'ordre d'importance, une phrase par fait. */
  function raconter() {
    const e = J.etat, E = J.journal, de_ = t => E.filter(x => x.type === t), L = [], B = e.bilan, non = t => L.push({ g: 'non', t }), oui = t => L.push({ g: 'oui', t });
    const enRoute = {}; for (const p of e.porteurs) { const v = bat(p.vers); if (v) (enRoute[p.bien + '/' + v.type] ||= []).push(p); }
    for (const c in enRoute) { const [bien, t] = c.split('/'), [nom, x] = BIENS[bien]; non(`${maj(nom)} est arrivé${x} après ${LIEUX[t]} : ${x ? 'elle' : 'il'} attendra le prochain tour.`); }
    const bl = {}; for (const x of de_('blanchit')) bl[x.bien] = (bl[x.bien] || 0) + x.n; for (const k in bl) non(`${bl[k] > 1 ? bl[k] + ' sacs' : 'Un sac'} de ${k === 'ble' ? 'blé' : BIENS[k][0].split(' ')[1]} sans preneur : le soleil ${bl[k] > 1 ? 'les' : 'l’'}${bl[k] > 1 ? ' ' : ''}a blanchi${bl[k] > 1 ? 's' : ''}.`);
    for (const x of de_('coupe').slice(0, 1)) non(`Une fournée a été coupée : il manquait ${R.texteDuree(x.manque)} d’ombre.`);
    const qui = b => { const f = FAMILLES[b.anneau + '/' + b.case]; return b.fixe && f ? f[0] : b.type === 'maison' ? `la maison de ${hh(b.heure)}` : LIEUX[b.type]; };
    const vides = e.batiments.filter(b => b.type === 'maison' && !E.some(x => x.type === 'mange' && x.id === b.id)); if (vides.length && vides.length < 3) { const u = vides.length === 1 && !vides[0].fixe; non(`${maj(joindre(vides.map(qui)))} ${u ? 'a' : 'ont'} dormi le ventre vide.`); } else if (vides.length) non('Tout le monde a dormi le ventre vide.');
    for (const x of de_('bleme-bu')) { const b = bat(x.cible); non(`Les Blêmes ont bu les couleurs ${b ? de(qui(b)) : 'd’une maison'}.`); } if (!B.rendus && !de_('bleme-bu').length) non('Les Blêmes sont passés à côté de l’ombre.');
    const f = [...new Set(de_('fatigue').filter(x => x.degre > 0).map(x => bat(x.id)).filter(Boolean).map(b => CHEZ[b.type]).filter(Boolean))]; if (f.length) non(`${maj(joindre(f))}, on n’a pas dormi : au prochain tour, ça ira moins vite.`);
    if (B.nourris) oui(`${pl(B.nourris, 'habitant')} ${B.nourris > 1 ? 'ont' : 'a'} mangé.`); if (B.reves) oui(`${pl(B.reves, 'Rêve')} ${B.reves > 1 ? 'récoltés' : 'récolté'}${B.revesDepenses ? `, ${B.revesDepenses} pour retenir l’ombre ${R.texteDuree(B.retenue)}` : ''}.`); if (B.rendus) oui(`${pl(B.rendus, 'Blême')} ${B.rendus > 1 ? 'ont' : 'a'} retrouvé ${B.rendus > 1 ? 'leurs' : 'ses'} couleurs. ${B.rendus > 1 ? 'Ils restent' : 'Il reste'} au village.`);
    return [...L.filter(l => l.g === 'non').slice(0, etroit() ? 3 : 4), ...L.filter(l => l.g === 'oui')];
  }

  // ================================================================ viser une case : souris, doigt, clavier, Portée
  /** La case la plus proche : jamais de zone morte entre deux chemins. */
  function caseProche(x, y) { const r = Math.hypot(x, y); if (r < 9.5 || r > 44) return null; let n = 1; for (let i = 2; i <= 3; i++) if (Math.abs(r - G.ANNEAUX[i - 1].r) < Math.abs(r - G.ANNEAUX[n - 1].r)) n = i; const N = G.ANNEAUX[n - 1].cases; return { anneau: n, case: Math.round(G.heureDe(x, y) / 24 * N) % N }; }
  function survoler(c) {
    if (c) { const o = J.etat.batiments.find(b => b.anneau === c.anneau && b.case === c.case), type = J.glisse && J.glisse.bouge ? J.glisse.type : J.arme; c = { anneau: c.anneau, case: c.case }; const soi = o && J.glisse && J.glisse.bouge && o.id === J.glisse.id; c.occupe = o && !soi ? o.id : null; if (type) { const e = J.glisse && J.glisse.id && J.glisse.bouge ? (() => { const q = JSON.parse(JSON.stringify(J.etat)); R.retirer(q, J.glisse.id); return q; })() : J.etat; Object.assign(c, R.peutPoser(e, type, c.anneau, c.case)); } }
    const a = J.vise, meme = a && c ? a.anneau === c.anneau && a.case === c.case && a.ok === c.ok && a.occupe === c.occupe : a === c; if (meme) return; J.vise = c; J.prevSurvol = null;
    if (c && J.arme && c.ok && J.phase !== 'cours') { const q = JSON.parse(JSON.stringify(J.etat)); if (R.poser(q, J.arme, c.anneau, c.case)) J.prevSurvol = R.prevoir(q); } synchroniser(); if (J.phase !== 'accueil') compteurs(); infobulle();
  }
  function infobulle() {
    let n = calque.querySelector('.bf-info'); const c = J.vise; if (!c || J.phase === 'accueil' || J.phase === 'cours' && !J.arme) { if (n) n.remove(); if (J.arme && J.message) ; return; } if (!n) { n = document.createElement('span'); n.className = 'bf-info'; calque.append(n); }
    const w = R.fenetre(J.etat, c.anneau, c.case), h = G.texteHeure(24 * c.case / G.ANNEAUX[c.anneau - 1].cases), o = c.occupe && !J.arme ? R.BATIMENTS[bat(c.occupe).type].nom + ', ' : '', mauvais = J.arme || J.glisse ? mot(c.raison || c.avis) : ''; n.innerHTML = `<b>${o}${h}, ${ANNEAU[c.anneau]}</b>${w ? `Ombre de ${R.texteHeure(w.de)} à ${R.texteHeure(w.a)}` : 'Jamais à l’ombre'}${mauvais ? `<em>${mauvais}</em>` : ''}`; const p = G.lieu(c.anneau, c.case), q = M.versEcran(p.x, p.y, c.occupe || J.arme ? 11 : 1.5); n.style.left = borne(q.x, 84, racine.clientWidth - 84) + 'px'; n.style.top = Math.max(q.y, 74) + 'px';
  }
  const doigts = new Map(); let pince = 0;
  const sous = (x, y) => { const p = M.versSol(x, y); return caseProche(p.x, p.y); };
  monde.addEventListener('pointerdown', ev => {
    if (J.phase === 'accueil' || J.phase === 'bilan') return; monde.focus({ preventScroll: true }); monde.setPointerCapture(ev.pointerId); doigts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (doigts.size === 2) { J.glisse = null; const [a, b] = [...doigts.values()]; pince = Math.hypot(a[0] - b[0], a[1] - b[1]); return survoler(null); } if (ev.button === 2) return;
    const q = M.sousPointeur(ev.clientX, ev.clientY); J.glisse = { x: ev.clientX, y: ev.clientY, id: !J.arme && q.id !== 'fantome' ? q.id : null, bouge: false, pan: !J.arme && !q.id, touche: ev.pointerType !== 'mouse' }; if (J.glisse.id) J.glisse.type = bat(J.glisse.id).type; if (J.arme) survoler(sous(ev.clientX, ev.clientY));
  });
  monde.addEventListener('pointermove', ev => {
    if (J.phase === 'accueil' || J.phase === 'bilan' || J.carte) return; if (doigts.has(ev.pointerId)) { const av = doigts.get(ev.pointerId); doigts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (doigts.size === 2) { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; if (pince) M.zoomer(d / pince, cx, cy); pince = d; M.glisser((ev.clientX - av[0]) / 2, (ev.clientY - av[1]) / 2); return; }
      const g = J.glisse; if (g) { if (!g.bouge && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > 7) { g.bouge = true; if (g.id && bat(g.id).fixe) { refuser('Ces trois maisons étaient là avant toi.'); J.glisse = null; return; } if (g.id) { J.choisi = null; fiche(); } } if (g.bouge && g.pan && !J.arme) return M.glisser(ev.clientX - av[0], ev.clientY - av[1]); if (g.bouge && g.id) return survoler(sous(ev.clientX, ev.clientY - (g.touche ? 34 : 0))); if (J.arme) return survoler(sous(ev.clientX, ev.clientY)); return; } }
    if (ev.pointerType === 'mouse') { let c = sous(ev.clientX, ev.clientY); if (!J.arme) { const q = M.sousPointeur(ev.clientX, ev.clientY); if (q.id && q.id !== 'fantome') { const b = bat(q.id); c = b && { anneau: b.anneau, case: b.case }; } monde.style.cursor = q.id ? 'pointer' : ''; } else monde.style.cursor = 'copy'; survoler(c); pointer(); }
  });
  const lever = ev => {
    if (J.carte) return;                         // on glisse une carte de la palette : c'est lacher() qui pose
    doigts.delete(ev.pointerId); if (doigts.size) { pince = 0; return; } const g = J.glisse; J.glisse = null; if (!g || ev.type === 'pointercancel') return survoler(null); const c = J.vise; if (J.arme) { const v = sous(ev.clientX, ev.clientY); if (!v) armer(null); else { const o = J.etat.batiments.find(b => b.anneau === v.anneau && b.case === v.case); if (o) choisir(o.id); else poserEn(J.arme, v.anneau, v.case); } if (g.touche) survoler(null); else survoler(J.arme ? v : null); return; }
    if (g.id && g.bouge) { J.vise = null; if (c && !c.occupe) deplacer(g.id, c.anneau, c.case); synchroniser(); infobulle(); return; } if (!g.bouge) { choisir(g.id || null); if (g.id) { son.reveiller(); jouer(bat(g.id)); boutons(); } else if (g.touche) survoler(sous(ev.clientX, ev.clientY)); }
  };
  monde.addEventListener('pointerup', lever); monde.addEventListener('pointercancel', lever); monde.addEventListener('pointerleave', () => { if (!doigts.size) survoler(null); }); monde.addEventListener('contextmenu', ev => { ev.preventDefault(); if (J.arme) armer(null); });
  monde.addEventListener('wheel', ev => { if (J.phase === 'accueil') return; if (!(ev.ctrlKey || M.zoom() > 1.01 || !opt.discret && document.activeElement === monde)) return; ev.preventDefault(); M.zoomer(Math.exp(-ev.deltaY * .0016), ev.clientX, ev.clientY); }, { passive: false });
  // prendre dans la palette : un clic arme, un glissé pose là où on lâche
  const pal = $('.bf-palette'); pal.addEventListener('pointerdown', ev => { const c = ev.target.closest('.bf-carte'); if (!c || J.phase === 'bilan') return; const t = c.dataset.t, deja = J.arme === t; J.carte = { t, x: ev.clientX, y: ev.clientY, deja, bouge: false, touche: ev.pointerType !== 'mouse', id: ev.pointerId }; });
  addEventListener('pointermove', ev => { const c = J.carte; if (!c || ev.pointerId !== c.id) return; if (!c.bouge && Math.hypot(ev.clientX - c.x, ev.clientY - c.y) > 9) { c.bouge = true; son.reveiller(); armer(c.t); racine.classList.add('bf-porte'); } if (c.bouge) { const y = ev.clientY - (c.touche ? 40 : 0), r = $('.bf-zone').getBoundingClientRect(); survoler(ev.clientX > r.left - 30 && ev.clientX < r.right + 30 && y > r.top - 30 && y < r.bottom + 10 ? sous(ev.clientX, y) : null); } });
  const lacher = ev => { const c = J.carte; if (!c || ev.pointerId !== c.id) return; J.carte = null; racine.classList.remove('bf-porte'); if (ev.type === 'pointercancel') { if (c.bouge) armer(null); return; } son.reveiller(); if (c.bouge) { const v = J.vise; if (v && !v.occupe) poserEn(c.t, v.anneau, v.case); armer(null); } else armer(c.deja ? null : c.t); boutons(); }; addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
  pal.addEventListener('click', ev => { if (ev.detail === 0) { const c = ev.target.closest('.bf-carte'); if (c) armer(J.arme === c.dataset.t ? null : c.dataset.t); } });      // au clavier
  // la Portée : survoler montre l'ombre à cette heure-là, cliquer choisit, ou pose
  const bande = $('.bf-portee'); bande.addEventListener('pointermove', ev => { const c = P.sous(ev.clientX, ev.clientY); J.heureVisee = c ? c.heure : null; if (J.arme && c && c.anneau <= 3) { J.heureVisee = null; survoler(c); } else survoler(null); synchroniser(); }); bande.addEventListener('pointerleave', () => { J.heureVisee = null; survoler(null); synchroniser(); });
  bande.addEventListener('click', ev => { const c = P.sous(ev.clientX, ev.clientY); if (!c || J.phase === 'bilan') return; son.reveiller(); if (c.id) { choisir(c.id); jouer(bat(c.id)); boutons(); } else if (J.arme && c.anneau <= 3) poserEn(J.arme, c.anneau, c.case); else choisir(null); });

  // ================================================================ boutons et clavier
  const ACTES = { lancer, annuler, recommencer, aide, son: () => { son.basculer(); boutons(); }, lacher: () => choisir(null), retirer: () => retirer(J.choisi), peindre: () => { garder(); if (R.peindre(J.etat, J.choisi)) son.effet('couleur'); change(); }, commencer: () => { son.reveiller(); lancerScenario(R.SCENARIO); }, libre: () => { son.reveiller(); lancerScenario(R.LIBRE); } };
  racine.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.a) ACTES[b.dataset.a](); else if (b.dataset.v) { J.vitesse = +b.dataset.v; boutons(); } else if (b.dataset.s && b.closest('.bf-sais')) choisirSaison(b.dataset.s); else if (b.dataset.m) consigne(J.choisi, b.dataset.m); });
  bRet.addEventListener('pointerdown', ev => { ev.preventDefault(); try { bRet.setPointerCapture(ev.pointerId); } catch { /* pointeur déjà parti */ } tenir(true); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) bRet.addEventListener(t, () => tenir(false)); bRet.addEventListener('contextmenu', ev => ev.preventDefault());
  let actif = !opt.discret; addEventListener('pointerdown', ev => { actif = racine.contains(ev.target); }, true);
  addEventListener('keydown', ev => {
    if (!actif || J.phase === 'accueil' || ev.target.closest && ev.target.closest('input,textarea,select')) return; const k = ev.key, b = J.choisi, fait = () => ev.preventDefault();
    if (k === ' ') { if (ev.target.closest && ev.target.closest('.bf-voile')) return; fait(); if (!ev.repeat) tenir(true); return; } if (ev.repeat && !k.startsWith('Arrow')) return; const l = k.toLowerCase();
    if (l === 'p') { fait(); lancer(); } else if ('1235'.includes(k)) { J.vitesse = +k; boutons(); } else if (l === 'z') { fait(); annuler(); } else if (l === 'r' && !ev.ctrlKey && !ev.metaKey) recommencer(); else if (l === 'm') ACTES.son(); else if (k === 'Escape') { armer(null); choisir(null); } else if (b && (k === 'Delete' || k === 'Backspace')) { fait(); retirer(b); } else if (b && 'tas'.includes(l) && !ev.ctrlKey && !ev.metaKey) consigne(b, { t: 'travail', a: 'alterne', s: 'sommeil' }[l]);
    else if (k.startsWith('Arrow')) { fait(); const c = J.vise || (b ? { anneau: bat(b).anneau, case: bat(b).case } : { anneau: 3, case: 1 }); let { anneau: n, case: q } = c, h = q / G.ANNEAUX[n - 1].cases; if (k === 'ArrowUp') n = Math.min(3, n + 1); else if (k === 'ArrowDown') n = Math.max(1, n - 1); const N = G.ANNEAUX[n - 1].cases; q = Math.round(h * N); if (k === 'ArrowRight') q++; if (k === 'ArrowLeft') q--; survoler({ anneau: n, case: (q + N) % N }); if (J.vise) { const w = J.vise; annonce(`${G.texteHeure(24 * w.case / N)}, anneau ${n}${w.occupe ? ', ' + R.BATIMENTS[bat(w.occupe).type].nom : ''}`); } }
    else if (k === 'Enter' && J.vise && document.activeElement === monde) { fait(); const v = J.vise; if (v.occupe) choisir(v.occupe); else if (J.arme) poserEn(J.arme, v.anneau, v.case); }
  });
  addEventListener('keyup', ev => { if (ev.key === ' ') tenir(false); }); addEventListener('blur', () => tenir(false)); document.addEventListener('visibilitychange', () => { son.pause(document.hidden); if (document.hidden) tenir(false); });

  // ================================================================ cadre
  function cadrer() {
    const r = racine.getBoundingClientRect(), demo = J.phase === 'accueil', z = $('.bf-zone').getBoundingClientRect(); if (!r.width) return; const m = demo ? { h: 0, d: 0, b: 0, g: 0 } : { h: z.top - r.top, g: z.left - r.left, d: r.right - z.right, b: r.bottom - z.bottom }; J.cadreY = 3.2;
    if (demo) { const large = r.width > r.height * 1.1; M.cadrer({ marges: large ? { g: Math.min(r.width * .40, 560) } : { b: r.height * .50 }, largeur: large ? 92 : 86, hauteur: large ? 78 : 62, centre: [0, 5], zoom: 1 }); } else M.cadrer({ marges: m, largeur: etroit() ? 88 : 92, hauteur: 68, centre: [J.cam, J.cadreY], zoom: 1 }); infobulle(); pointer();
  }
  // hors de l'écran, le moteur s'arrête ; le son aussi
  const vu = new IntersectionObserver(l => { const oui = l[l.length - 1].isIntersecting; son.pause(!oui); if (!oui) tenir(false); }); vu.observe(racine);
  const ro = new ResizeObserver(() => cadrer()); ro.observe(racine); ro.observe($('.bf-zone')); M.surTaille = cadrer;

  let man = null; if (M.ok) { M.chargerFigures(ICI + 'images/gens').catch(() => {}); await M.chargerManifeste(ICI + 'images/manifeste.json', { ages: ['A3'], avance: opt.avance }); } try { man = await (await fetch(ICI + 'images/manifeste.json')).json(); } catch { /* palette sans images */ } racine.style.setProperty('--vignettes', `url("${ICI}images/vignettes.webp")`);
  if (opt.etat) lancerScenario(opt.etat.scenario === R.LIBRE.id ? R.LIBRE : R.SCENARIO, opt.etat); else accueil(); cadrer(); M.demarrer(trame); racine.dataset.pret = '1';
  return { M, J, R, son, P, ACTES, poserEn, consigne, deplacer, retirer, tenir, armer, choisir, lancerScenario, trame, cadrer, instantane: () => J.phase === 'accueil' ? null : JSON.parse(JSON.stringify(J.etat)) };
}
