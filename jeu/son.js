/* ==========================================================================
   BEFFROI · la musique du village (WebAudio, tout est fabriqué ici, aucun fichier)
   Chaque bâtiment que l'ombre touche joue sa note. L'anneau donne la hauteur (le centre est
   grave, le bord est aigu), le métier donne le timbre. Les hauteurs viennent des règles
   (gamme de cinq notes : quoi qu'on pose, ça sonne juste).
     travail  : une attaque nette, puis la note vit tant que l'ombre est là, tout bas ;
     sommeil  : une voix tenue, douce, qui respire ;
     ombre retenue : tout le village passe derrière un mur (filtre), et le ton baisse un peu.
   Rien ne joue avant un geste de la personne : appeler reveiller() depuis un clic.
   ========================================================================== */

const HZ = midi => 440 * Math.pow(2, (midi - 69) / 12);

/** Un métier = une matière. Chaque recette rend des partiels : [rapport, force, chute en s]. */
const TIMBRES = {
  bois:     { partiels: [[1, 1, .55], [3.93, .22, .12], [9.2, .06, .05]], coup: ['bande', 900, .10, .030], onde: 'sine' },            // moulin : marimba
  cuivre:   { partiels: [[1, .8, 1.5], [2.01, .5, .9], [2.76, .34, .7], [5.4, .14, .35]], coup: ['haut', 3200, .06, .02], onde: 'sine' },   // fournil : plaque de cuivre
  marteau:  { partiels: [[1, .9, .30], [2.42, .55, .22], [4.7, .34, .12], [7.1, .2, .07]], coup: ['bande', 2400, .30, .022], onde: 'triangle' }, // chantier
  cloche:   { partiels: [[.5, .45, 3.4], [1, .8, 2.8], [1.19, .4, 2.2], [1.5, .3, 1.8], [2, .42, 1.6], [2.74, .22, 1], [4.07, .12, .6]], coup: ['haut', 4000, .05, .015], onde: 'sine' },
  corde:    { partiels: [[1, 1, 1.1], [2, .5, .8], [3, .32, .55], [4, .2, .4], [5, .12, .3]], coup: ['bande', 1800, .05, .012], onde: 'sine' },
  eau:      { partiels: [[1, 1, .5], [1.5, .25, .32], [2.99, .12, .2]], coup: ['bas', 700, .10, .06], onde: 'sine', glisse: .06 },    // teinturerie : goutte
  fifre:    { souffle: 'fifre' }, voix: { souffle: 'voix' }, feuilles: { coup: ['haut', 2600, .16, .30], partiels: [], onde: 'sine' }
};

const NAPPE = .022;                           // sa force : presque rien

export function creerSon() {
  const S = { actif: false, volume: 1.25 };
  let ctx = null, maitre, fond, mur, sec, salle, bruit, nappe = null, tenues = new Set(), retenue = false, dernierCoup = 0;

  /** À appeler depuis un clic ou une touche : les navigateurs l'exigent. */
  S.reveiller = () => {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; try { ctx = new C({ latencyHint: 'interactive' }); } catch { return false; } monter(); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {}); S.actif = true; fond.gain.setTargetAtTime(NAPPE, ctx.currentTime, 1.2); if (!S.muet) maitre.gain.setTargetAtTime(S.volume, ctx.currentTime, .06); return true;
  };
  S.couper = () => { S.actif = false; if (ctx) { maitre.gain.setTargetAtTime(0, ctx.currentTime, .05); fond.gain.setTargetAtTime(0, ctx.currentTime, .1); S.silence(.1); } };
  S.basculer = () => { if (S.actif) S.couper(); else S.reveiller(); return S.actif; };
  /** La page est cachée, ou le jeu est hors de l'écran. */
  S.pause = oui => { if (!ctx) return; if (oui && ctx.state === 'running') ctx.suspend().catch(() => {}); else if (!oui && S.actif && ctx.state === 'suspended') ctx.resume().catch(() => {}); };

  function monter() {
    maitre = ctx.createGain(); maitre.gain.value = 0; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .22; maitre.connect(lim).connect(ctx.destination);
    mur = ctx.createBiquadFilter(); mur.type = 'lowpass'; mur.frequency.value = 16000; mur.Q.value = .3; mur.connect(maitre);
    sec = ctx.createGain(); sec.gain.value = .9; sec.connect(mur); salle = ctx.createGain(); salle.gain.value = .42;
    const rev = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 2.6), b = ctx.createBuffer(2, n, ctx.sampleRate);   // la place du village, la nuit : une réverbération fabriquée
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, x = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); lp += (x - lp) * (.55 - .42 * t); d[i] = lp; } }
    rev.buffer = b; salle.connect(rev).connect(mur);
    // Un fond très grave, presque inaudible, sous tout le reste. Il ne se coupe pas avec la musique.
    fond = ctx.createGain(); fond.gain.value = 0; fond.connect(ctx.destination); for (const [f, a] of [[36.71, .5], [36.99, .4], [73.42, .34], [73.66, .24], [146.83, .055], [220.6, .012]]) { const x = ctx.createOscillator(), g = ctx.createGain(); x.frequency.value = f; g.gain.value = a; x.connect(g).connect(fond); x.start(); }
    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const sortie = (pan = 0) => { const g = ctx.createGain(); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sec); p.connect(salle); } else { g.connect(sec); g.connect(salle); } return g; };
  function choc([type, f, force, duree], vers, t, k) { const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = bruit; q.type = { bande: 'bandpass', haut: 'highpass', bas: 'lowpass' }[type]; q.frequency.value = f; g.gain.setValueAtTime(force * k, t); g.gain.exponentialRampToValueAtTime(.0004, t + duree); s.connect(q).connect(g).connect(vers); s.start(t, Math.random() * .5); s.stop(t + duree + .05); }

  /**
   * Une note du village. midi : hauteur ; timbre : le métier ; mode : 'travail' | 'sommeil' | 'alterne' ;
   * duree : secondes d'ombre ; pan : -1 gauche … 1 droite.
   */
  S.note = ({ midi, timbre = 'bois', mode = 'travail', duree = 2, pan = 0, force = 1 }) => {
    if (!ctx || !S.actif) return; const t = ctx.currentTime + .012, f = HZ(midi), T = TIMBRES[timbre] || TIMBRES.bois, k = force * (midi > 72 ? .62 : midi > 60 ? .8 : 1);
    if (mode === 'sommeil') return voixTenue(f, Math.max(1.2, duree), pan, .17 * k, t);
    if (T.souffle === 'fifre') return fifre(f * 2, Math.min(2.4, Math.max(.35, duree * .5)), pan, .15 * k, t);
    if (T.souffle === 'voix') return voixTenue(f, Math.max(1, duree), pan, .2 * k, t);
    const g = sortie(pan); g.gain.value = .5 * k; if (T.coup) choc(T.coup, g, t, 1.4);
    for (const [r, a, ch] of T.partiels) {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.type = T.onde; o.frequency.setValueAtTime(f * r * (T.glisse ? 1 - T.glisse : 1), t); if (T.glisse) o.frequency.exponentialRampToValueAtTime(f * r, t + .07);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * .34, t + .004); e.gain.exponentialRampToValueAtTime(.0003, t + ch * 1.9); o.connect(e).connect(g); o.start(t); o.stop(t + ch * 2 + .05); suivre(o, g);
    }
    if (duree > 1.4 && T.partiels.length) souffleTenu(f, duree, pan, .030 * k, t + .05);           // l'atelier continue, tout bas
  };
  // g : la sortie de la note ; c'est elle qu'on ferme pour faire silence
  function suivre(o, g) { const x = { o, g }; tenues.add(x); o.onended = () => tenues.delete(x); if (retenue) o.detune.setTargetAtTime(-38, ctx.currentTime, .12); }
  /** Le sommeil : deux voix presque pareilles, qui respirent. */
  function voixTenue(f, duree, pan, force, t) {
    const g = sortie(pan), e = ctx.createGain(), q = ctx.createBiquadFilter(), l = ctx.createOscillator(), lg = ctx.createGain(); q.type = 'lowpass'; q.frequency.value = Math.min(2400, f * 3.2); q.Q.value = .5; e.connect(q).connect(g);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(force, t + Math.min(.9, duree * .35)); e.gain.setValueAtTime(force, t + Math.max(.9, duree - .3)); e.gain.setTargetAtTime(0, t + Math.max(.9, duree - .3), .55); const fin = t + duree + 3;
    l.frequency.value = .24; lg.gain.setValueAtTime(force * .28, t); lg.gain.setTargetAtTime(0, t + Math.max(.9, duree - .5), .3); l.connect(lg).connect(e.gain); l.start(t); l.stop(fin);
    for (const [r, a, d] of [[1, .62, -4], [1, .5, 5], [2, .13, 3], [3, .05, -2], [.5, .20, 0]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = r === 1 ? 'triangle' : 'sine'; o.frequency.value = f * r; o.detune.value = d; v.gain.value = a; o.connect(v).connect(e); o.start(t); o.stop(fin); suivre(o, g); }
  }
  /** Fifre : souffle et petite attaque, pour les champs du bord. */
  function fifre(f, duree, pan, force, t) {
    const g = sortie(pan), e = ctx.createGain(); e.connect(g); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(force * 1.25, t + .035); e.gain.setTargetAtTime(force * .7, t + .06, .12); e.gain.setTargetAtTime(0, t + duree, .11); const fin = t + duree + .9;
    const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + .4); v.connect(vg); v.start(t); v.stop(fin);
    for (const [r, a] of [[1, .8], [2, .22], [3, .06]]) { const o = ctx.createOscillator(), x = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * r * .985, t); o.frequency.exponentialRampToValueAtTime(f * r, t + .05); vg.connect(o.detune); x.gain.value = a; o.connect(x).connect(e); o.start(t); o.stop(fin); suivre(o, g); }
    const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), n = ctx.createGain(); s.buffer = bruit; s.loop = true; q.type = 'bandpass'; q.frequency.value = f * 1.6; q.Q.value = 1.4; n.gain.value = .16; s.connect(q).connect(n).connect(e); s.start(t); s.stop(fin);
  }
  function souffleTenu(f, duree, pan, force, t) { const g = sortie(pan), e = ctx.createGain(); e.connect(g); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(force, t + .3); e.gain.setTargetAtTime(0, t + duree, .25); for (const [r, a] of [[1, 1], [2, .4]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f * r; v.gain.value = a; o.connect(v).connect(e); o.start(t); o.stop(t + duree + 1.4); suivre(o, g); } }

  /** Retenir l'ombre : le village s'étouffe et le ton descend. */
  S.retenir = oui => {
    if (oui === retenue) return; retenue = oui; if (!ctx) return; const t = ctx.currentTime; mur.frequency.cancelScheduledValues(t); mur.frequency.setTargetAtTime(oui ? 420 : 16000, t, oui ? .09 : .35); for (const { o } of tenues) o.detune.setTargetAtTime(oui ? -38 : 0, t, oui ? .16 : .4);
    if (oui && S.actif) { const g = sortie(), e = ctx.createGain(), o = ctx.createOscillator(), o2 = ctx.createOscillator(); e.connect(g); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.13, t + .5); o.frequency.value = 55; o2.frequency.value = 55.7; o.type = o2.type = 'triangle'; o.connect(e); o2.connect(e); o.start(t); o2.start(t); nappe = { e, o, o2 }; }
    else if (nappe) { const b = nappe; nappe = null; b.e.gain.cancelScheduledValues(t); b.e.gain.setTargetAtTime(0, t, .12); b.o.stop(t + 1); b.o2.stop(t + 1); }
  };

  /** Petits sons du jeu. */
  S.effet = nom => {
    if (!ctx || !S.actif) return; const t = ctx.currentTime + .005, g = sortie(); g.gain.value = .6; const ton = (f, d, a, type = 'sine', av = 0, f2 = null) => { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + av); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + av + d); e.gain.setValueAtTime(0, t + av); e.gain.linearRampToValueAtTime(a, t + av + .006); e.gain.exponentialRampToValueAtTime(.0003, t + av + d); o.connect(e).connect(g); o.start(t + av); o.stop(t + av + d + .05); };
    if (nom === 'poser') { choc(['bas', 420, .7, .09], g, t, 1); choc(['bande', 1300, .16, .03], g, t, 1); ton(130, .12, .3, 'sine', 0, 78); }
    else if (nom === 'retirer') { choc(['haut', 1800, .14, .14], g, t, 1); ton(210, .1, .12, 'sine', 0, 300); }
    else if (nom === 'refus') { ton(116, .16, .22, 'triangle'); ton(110, .2, .2, 'triangle', .09); }
    else if (nom === 'reve') { const f = [587, 698, 784, 880, 1047][Math.floor(Math.random() * 5)] * 2; ton(f, .9, .05); ton(f * 2.01, .5, .015); }
    else if (nom === 'sac') { choc(['bas', 700, .22, .06], g, t, 1); }
    else if (nom === 'blanc') { for (const [f, a] of [[2093, .05], [2217, .045], [3136, .02]]) ton(f, 1.6, a); }
    else if (nom === 'couleur') { [293.7, 349.2, 440, 523.3, 698.5].forEach((f, i) => ton(f, 1.4, .10, 'triangle', i * .07)); }
    else if (nom === 'coupe') { ton(98, .35, .25, 'triangle', 0, 73); choc(['bande', 500, .2, .12], g, t, 1); }
    else if (nom === 'heure' && t - dernierCoup > .12) { dernierCoup = t; choc(['bande', 2600, .05, .018], g, t, 1); }
    else if (nom === 'cloche') S.note({ midi: 38, timbre: 'cloche', duree: 3, force: 1.1 });
    else if (nom === 'eteindre') { choc(['bande', 900, .10, .02], g, t, 1); ton(349.2, 1.5, .09, 'sine', .05, 293.7); ton(146.8, 1.9, .10, 'sine', .05, 146.8); }   // une main sur l'interrupteur, un ton qui se pose
  };
  /** Coupe ce qui sonne encore (recommencer, retour en arrière). */
  S.silence = (d = .25) => { if (!ctx) return; const t = ctx.currentTime; for (const g of new Set([...tenues].map(x => x.g))) g.gain.setTargetAtTime(0, t, d / 3); S.retenir(false); };
  /** Tout le monde dort : la musique s'en va, et ne revient qu'au prochain tour. */
  S.chut = oui => { if (!ctx) return; const t = ctx.currentTime; mur.frequency.cancelScheduledValues(t); if (oui) { S.muet = true; mur.frequency.setTargetAtTime(260, t, .9); maitre.gain.setTargetAtTime(0, t + .8, .9); } else if (S.muet) { S.muet = false; mur.frequency.setTargetAtTime(16000, t, .1); maitre.gain.setTargetAtTime(S.actif ? S.volume : 0, t, .1); } };
  S.pret = () => !!ctx;
  return S;
}
