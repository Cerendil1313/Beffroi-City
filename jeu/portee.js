/* ==========================================================================
   BEFFROI · la Portée
   Le village déroulé : de minuit à minuit de gauche à droite, un anneau par ligne.
   C'est à la fois une partition, un emploi du temps et une prévision du tour :
     note noire = travail · note blanche = sommeil · demi-note = alterne · pause = case vide
     trait sous la note = le temps d'ombre et ce qu'on en fait · liaison = un bien qui passe
     au-dessus de la courbe = l'ombre n'y arrive pas à cette heure-là (la portée de l'ombre)
   La tête de lecture est l'ombre elle-même : déroulée, elle a la forme du beffroi.
   ========================================================================== */
import { ANNEAUX, elevation, portee, heure24, ecart, borne, TAU } from './geometrie.js';
import { trace } from './icones.js';

const BIEN = { ble: 'ble', farine: 'farine', pain: 'pain', reve: 'reve', pastel: 'pastel', bleu: 'bleu', pierre: 'pierre' };
/** Pictogramme d'un métier. */
export const ICONE = { ble: 'ble', moulin: 'moulin', four: 'pain', maison: 'maison', pastel: 'pastel', teinture: 'teinture', pierre: 'marteau', halle: 'halle', haie: 'haie' };

export function creerPortee(toile, couleurs = {}) {
  const g = toile.getContext('2d'), P = { toile };
  const C = { papier: '#fbf7ea', encre: '#1f2450', nuit: '#171c42', nuitB: '#26306e', ambre: '#f2a13c', reve: '#9db8f5', rouge: '#b93a2b', rose: '#e8a69f', or: '#f7d99c', bleu: '#3f62c9', ...couleurs };
  let W = 0, H = 0, k = 1, petit = false, X0 = 40, X1 = 600, Yb = 100, pas = 16, donnees = null;

  function tailler() {
    const r = toile.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1); W = r.width; H = r.height; k = d; const w = Math.round(W * d), h = Math.round(H * d); if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; }
    petit = W < 620; X0 = petit ? 30 : 58; X1 = W - (petit ? 8 : 16); const haut = petit ? 13 : 18, bas = petit ? 23 : 32; pas = (H - haut - bas) / 4.35; Yb = H - bas;
  }
  // ---------------------------------------------------------------- repères
  const x = h => X0 + h / 24 * (X1 - X0);
  const ligne = n => Yb - (n - 1) * pas;
  /** Rayon (mètres) → hauteur sur la Portée ; les lignes sont les anneaux. */
  function y(r) {
    const A = ANNEAUX; if (r <= A[0].r) return Yb + (A[0].r - r) / 10 * pas; for (let i = 1; i < 5; i++) if (r <= A[i].r) return ligne(i) - (r - A[i - 1].r) / (A[i].r - A[i - 1].r) * pas; return ligne(5) - (r - 65) / 15 * pas;
  }
  /** Case la plus proche d'un point de la fenêtre, et bâtiment touché s'il y en a un. */
  P.sous = (cx, cy) => {
    const r = toile.getBoundingClientRect(), px = cx - r.left, py = cy - r.top; if (!W || px < X0 - 14 || px > X1 + 14 || py < 0 || py > H) return null; const h = borne((px - X0) / (X1 - X0) * 24, 0, 24);
    let note = null, dm = petit ? 17 : 19; for (const n of P.notes || []) for (const q of n.xs) { const d = Math.hypot(q - px, (n.y - py) * .9); if (d < dm) { dm = d; note = n; } }
    const an = borne(Math.round((Yb - py) / pas) + 1, 1, 5), N = ANNEAUX[an - 1].cases; return { heure: heure24(h), anneau: an, case: Math.round(h / 24 * N) % N, id: note ? note.id : null };
  };

  // ---------------------------------------------------------------- dessin
  const trait = (c, l, f, tirets) => { g.strokeStyle = c; g.lineWidth = l; g.setLineDash(tirets || []); g.beginPath(); f(); g.stroke(); g.setLineDash([]); };
  function note(px, py, t, mode, c, plein) {     // tête de note penchée
    const a = t * .56, b = t * .40; g.save(); g.translate(px, py); g.rotate(-.35); g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, TAU); g.fillStyle = mode === 'travail' ? c : plein; g.fill(); if (mode === 'alterne') { g.beginPath(); g.ellipse(0, 0, a, b, 0, Math.PI / 2, Math.PI * 1.5); g.fillStyle = c; g.fill(); } g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, TAU); g.lineWidth = Math.max(1.4, t * .13); g.strokeStyle = c; g.stroke(); g.restore();
  }
  /** Contour de l'ombre déroulée : large en bas, fine en haut, coupée à la portée. */
  function ombreDeroulee(h, L, fin) {
    const pts = [], r0 = 11.5; for (let i = 0; i <= 14; i++) { const r = r0 + (Math.max(L, r0 + 1) - r0) * i / 14, w = 1872 / r / 60 * (i === 14 ? .35 : 1) * (fin || 1); pts.push([r, w]); } g.beginPath(); pts.forEach(([r, w], i) => g[i ? 'lineTo' : 'moveTo'](x(h - w), y(r))); for (let i = pts.length - 1; i >= 0; i--) g.lineTo(x(h + pts[i][1]), y(pts[i][0])); g.closePath();
  }

  /**
   * d : { etat, ombre (résultat des règles), H, e0, prevision, survol: { anneau, case, type, mode, ok }, choisi,
   *       heureVisee, icones: { type: nom }, premier (premier tour : pas de sillage avant minuit), sansAnimation }
   */
  P.dessiner = d => {
    donnees = d || donnees; if (!donnees) return; tailler(); if (W < 10) return; const { etat, ombre: O, H: Hb, e0, prevision: pr, survol, choisi, heureVisee } = donnees; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    const L = h => portee(Hb, elevation(h, e0)), h0 = O.heure, police = p => `500 ${p}px 'Barlow Condensed', 'Arial Narrow', sans-serif`, f = petit ? 11 : 13;
    // la portée de l'ombre, heure par heure : dessous, la nuit peut venir
    const courbe = () => { for (let i = 0; i <= 96; i++) { const h = i / 4; g[i ? 'lineTo' : 'moveTo'](x(h), Math.max(4, y(L(h)))); } };
    g.save(); g.beginPath(); courbe(); g.lineTo(x(24), Yb + pas * .62); g.lineTo(x(0), Yb + pas * .62); g.closePath(); g.fillStyle = 'rgba(44,58,130,.075)'; g.fill(); g.clip();
    // le sillage : aube, puis la couleur qui s'efface
    for (const tour of [0, 24]) { const a = x(h0 + tour), b = x(h0 + tour - 7.5); if (tour && donnees.premier) continue; const G = g.createLinearGradient(a, 0, b, 0); G.addColorStop(0, 'rgba(190,120,150,.62)'); G.addColorStop(.13, 'rgba(236,164,140,.55)'); G.addColorStop(.30, 'rgba(247,214,150,.50)'); G.addColorStop(.58, 'rgba(190,212,150,.28)'); G.addColorStop(1, 'rgba(190,212,150,0)'); g.fillStyle = G; g.fillRect(Math.max(X0, b), 0, Math.min(X1, a) - Math.max(X0, b), H); }
    g.restore(); trait('rgba(31,36,80,.42)', 1, courbe, [3, 4]);
    // mesures et heures
    g.font = police(f); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (let h = 0; h <= 24; h += petit ? 6 : 3) { const gros = h % 6 === 0; trait(`rgba(31,36,80,${gros ? .40 : .16})`, 1, () => { g.moveTo(x(h), ligne(5)); g.lineTo(x(h), Yb); }); g.fillStyle = `rgba(31,36,80,${gros ? .82 : .5})`; g.textAlign = h === 24 ? 'right' : h === 0 ? 'left' : 'center'; g.fillText(h === 0 || h === 24 ? 'minuit' : h === 12 ? 'midi' : h + ' h', x(h) + (h === 0 ? -4 : h === 24 ? 4 : 0), H - (petit ? 4 : 7)); }
    // cinq lignes ; les deux du haut attendent que le beffroi grandisse
    for (let n = 1; n <= 5; n++) trait(`rgba(31,36,80,${n > 3 ? .20 : .62})`, 1, () => { g.moveTo(petit ? 8 : 14, ligne(n)); g.lineTo(X1, ligne(n)); });
    // la clef : le beffroi
    { const cx = petit ? 16 : 32, b = Yb + pas * .45, t = ligne(5) - pas * .25, w = petit ? 5 : 8.5, z = b - t; g.fillStyle = C.encre; g.beginPath(); g.moveTo(cx - w, b); g.lineTo(cx - w * .86, t + z * .36); g.lineTo(cx - w * 1.15, t + z * .36); g.lineTo(cx, t); g.lineTo(cx + w * 1.15, t + z * .36); g.lineTo(cx + w * .86, t + z * .36); g.lineTo(cx + w, b); g.closePath(); g.fill(); g.fillStyle = C.ambre; g.beginPath(); g.arc(cx, t + z * .5, w * .34, 0, TAU); g.fill(); }
    // pauses : les cases vides
    const pris = new Set(etat.batiments.map(b => b.anneau + '/' + b.case)); g.fillStyle = 'rgba(31,36,80,.20)'; for (let n = 1; n <= 3; n++) for (let c = 0; c < ANNEAUX[n - 1].cases; c++) if (!pris.has(n + '/' + c)) { const w = petit ? 4 : 7; g.fillRect(x(24 * c / ANNEAUX[n - 1].cases) - w / 2, ligne(n), w, petit ? 2 : 3); }
    // l'ombre, et le retard qu'elle doit rattraper
    if (O.dette > 0) { const a = x(h0), b = x(h0 + O.dette / 60), t = y(Math.min(70, L(h0))) - 6; g.fillStyle = 'rgba(242,161,60,.20)'; g.fillRect(a, ligne(5) - 4, b - a, Yb - ligne(5) + 8); trait(C.ambre, 1.5, () => { g.moveTo(b, ligne(5) - 4); g.lineTo(b, Yb + 4); }); trace(g, 'soleil', b, Math.max(8, ligne(5) - 8), petit ? 13 : 17, { trait: C.ambre, ep: 2.2 }); void t; }
    for (const tour of [-24, 0, 24]) { const h = h0 + tour; if (h < -2 || h > 26) continue; g.save(); g.beginPath(); g.rect(X0 - 2, 0, X1 - X0 + 4, H); g.clip(); ombreDeroulee(h, L(h0)); const G = g.createLinearGradient(0, y(L(h0)), 0, Yb); G.addColorStop(0, C.nuitB); G.addColorStop(1, C.nuit); g.globalAlpha = .93; g.fillStyle = G; g.fill(); if (O.tenue) { g.globalAlpha = 1; trait(C.reve, 2, () => { ombreDeroulee(h, L(h0)); }); } g.restore(); }
    // l'ombre fantôme : l'heure qu'on regarde
    if (heureVisee != null) { g.save(); g.beginPath(); g.rect(X0, 0, X1 - X0, H); g.clip(); trait('rgba(31,36,80,.55)', 1.2, () => ombreDeroulee(heureVisee, L(heureVisee)), [3, 3]); g.restore(); }

    // ce que la prévision annonce
    const parId = {}; for (const b of (pr ? pr.batiments : [])) parId[b.id] = b; const ou = id => { const b = parId[id] || etat.batiments.find(q => q.id === id); return b ? { x: x(b.heure), y: ligne(b.anneau), b } : null; }, T = petit ? 11 : 15; P.notes = [];
    const sombre = (h, n) => Math.abs(ecart(h, h0)) < 1872 / ANNEAUX[n - 1].r / 60 * .62 && L(h0) >= ANNEAUX[n - 1].r;
    if (pr) {
      // liaisons : un bien passe d'une maison à l'autre
      const vus = new Map(); for (const l of pr.liaisons) { const c = l.de + '>' + l.vers, v = vus.get(c); if (v) v.n++; else vus.set(c, { ...l, n: 1 }); }
      for (const l of vus.values()) { const a = ou(l.de), b = ou(l.vers); if (!a || !b) continue; const long = Math.abs(b.x - a.x), mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - 7 - Math.min(pas * 1.15, 6 + long * .22); trait(l.main ? C.encre : 'rgba(31,36,80,.72)', l.main ? 1.6 + .5 * (l.n - 1) : 1.2 + .4 * (l.n - 1), () => { g.moveTo(a.x + 2, a.y - T * .55); g.quadraticCurveTo(mx, my - 4, b.x - 2, b.y - T * .60); }, l.main ? null : [5, 3]); }
      // un porteur parti et jamais arrivé : la liaison sort de la page
      const livres = new Set(pr.evenements.filter(e => e.type === 'livre' && e.porteur).map(e => e.porteur)); for (const e of pr.evenements) if (e.type === 'charge' && !livres.has(e.porteur)) { const a = ou(e.id); if (a) trait(C.rouge, 1.5, () => { g.moveTo(a.x + 3, a.y - T * .5); g.quadraticCurveTo((a.x + X1) / 2, a.y - pas * 1.4, X1 + 6, a.y - pas * .5); }, [4, 4]); }
      // le temps d'ombre de chaque maison, et ce qu'elle en fait
      const E = petit ? 2.6 : 3.6; for (const b of pr.batiments) { const yy = ligne(b.anneau) + T * .62 + 2; for (const s of b.bandes) { const parts = s.a >= s.de ? [[s.de, s.a]] : [[s.de, 1440], [0, s.a]]; for (const [u, v] of parts) { const st = { travail: C.encre, sommeil: C.reve, attente: C.rouge }[s.activite] || 'rgba(31,36,80,.35)', n = sombre(b.heure, b.anneau); trait(s.activite === 'travail' && n ? C.ambre : st, E, () => { g.moveTo(x(u / 60) + E / 2, yy); g.lineTo(Math.max(x(u / 60) + E / 2 + .1, x(v / 60) - E / 2), yy); }, s.activite === 'attente' ? [1, 5] : null); } } }
    }
    // les notes
    for (const b of etat.batiments) {
      const n = sombre(b.heure, b.anneau), px = x(b.heure), py = ligne(b.anneau), c = n ? (b.mode === 'sommeil' ? '#dfe8ff' : C.ambre) : b.blanc ? 'rgba(31,36,80,.30)' : C.encre, xs = b.heure === 0 ? [px, x(24)] : [px]; P.notes.push({ id: b.id, xs, y: py });
      for (const q of xs) { if (b.id === choisi) { g.beginPath(); g.arc(q, py, T * .98, 0, TAU); g.fillStyle = 'rgba(242,161,60,.30)'; g.fill(); trait(C.ambre, 1.6, () => g.arc(q, py, T * .98, 0, TAU)); }
        if (b.type === 'haie') { trait(c, petit ? 2 : 2.6, () => { for (const i of [-1, 0, 1]) { g.moveTo(q + i * T * .3, py - T * .42); g.lineTo(q + i * T * .3, py + T * .42); } }); continue; }
        trait(c, petit ? 1.1 : 1.5, () => { g.moveTo(q + T * .50, py - 2); g.lineTo(q + T * .50, py - T * 1.55); }); note(q, py, T, b.type === 'halle' ? 'alterne' : b.mode, c, n ? C.nuit : C.papier); if (!petit || b.anneau < 3 || W > 420) trace(g, ICONE[b.type] || 'maison', q + T * .50, py - T * 2.05, petit ? 11 : 15, { trait: n ? '#fff' : c, ep: petit ? 2.1 : 2 }); }
    }
    if (survol) { const A = ANNEAUX[survol.anneau - 1], px = x(24 * survol.case / A.cases), py = ligne(survol.anneau), c = survol.ok === false ? C.rouge : C.bleu; g.globalAlpha = .9; note(px, py, T, survol.mode || 'travail', c, C.papier); trait(c, 1.5, () => { g.moveTo(px + T * .5, py - 2); g.lineTo(px + T * .5, py - T * 1.55); }); if (survol.type) trace(g, ICONE[survol.type], px + T * .5, py - T * 2.05, petit ? 12 : 16, { trait: c, ep: 2.1 }); g.globalAlpha = 1; }
    // les Blêmes descendent vers le centre
    for (const a of (etat.arrivees || [])) if (!etat.fini && (a.tour === 0 || a.tour === etat.tour) && !etat.blemes.length && heure24(etat.soleil / 60) < a.minute / 60) { const px = x(a.heure), py = ligne(5) + 1; trace(g, 'bleme', px, py, petit ? 15 : 20, { trait: C.encre, fond: '#fff', ep: 1.4 }); if (!petit) { g.font = police(12); g.fillStyle = C.encre; g.textAlign = 'left'; g.fillText(`${a.nombre} Blêmes à ${Math.round(a.minute / 60)} h`, px + 13, py + 1); } }
    for (const b of etat.blemes) { if (b.etat === 'parti') continue; const px = x(b.heure), py = Math.max(9, y(b.r)); for (let i = 0; i < Math.min(3, b.nombre); i++) trace(g, 'bleme', px + (i - (Math.min(3, b.nombre) - 1) / 2) * (petit ? 7 : 10), py + (i % 2) * 2, petit ? 14 : 19, b.etat === 'rendu' ? { trait: C.ambre, fond: C.nuitB, ep: 1.6 } : { trait: C.encre, fond: '#fff', ep: 1.4 }); }
  };
  P.heure = h => x(h);
  return P;
}
