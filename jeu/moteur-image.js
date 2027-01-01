/* ==========================================================================
   BEFFROI · moteur d'image (WebGL2, sans dépendance)

   const M = await creerMoteur(toile, { secours: 'images/secours.jpg' });
   await M.chargerManifeste('images/manifeste.json');      // un village de sprites
   await M.chargerScene({ base: 'images/scene', … });      // ou une grande scène en quatre couches
   M.regler({ heure: 21, saison: 'entre', age: 'A4' });    // l'ombre
   M.batiments([{ id: 1, type: 'four', anneau: 2, case: 5, mode: 'travail' }]);
   M.cadrer({ largeur: 96, hauteur: 80 });
   M.demarrer(dt => { … });                                // boucle ; ou M.rendre() pour une seule image

   Le repère et le format des images : brief/01-contrat-image.md. Les programmes : nuanceurs.js.
   ========================================================================== */
import * as G from './geometrie.js';
import * as N from './nuanceurs.js';

const { TAU, SIN, COS, borne, ecart, heure24 } = G;

/** Couleurs de la feuille. La charte de l'agent Direction artistique peut les remplacer (M.palette). */
export const PALETTE = {
  papier: '#fcfbf7', encre: '#1a1c3a', lune: '#99b3ff', vide: '#1a2150', reve: '#8fbcff'      // lune : teinte de la couche nuit ; vide : la nuit sur la feuille blanche (unie, c'est voulu)
};
const rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export async function creerMoteur(toile, opt = {}) {
  const M = { ok: false, toile, calme: matchMedia('(prefers-reduced-motion: reduce)').matches };
  const gl = opt.sansGL ? null : toile.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return secours(M, opt);

  // ------------------------------------------------------------------ outils
  const progs = {};
  function programme(nom, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(nom + ' : ' + gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(nom + ' : ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    progs[nom] = { p, u };
  }
  function tex(w, h, interne, format, type, donnees, { filtre = gl.LINEAR, bord = gl.CLAMP_TO_EDGE, mip = 0 } = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, interne, w, h, 0, format, type, donnees); else gl.texImage2D(gl.TEXTURE_2D, 0, interne, format, type, donnees);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filtre);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bord); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, bord);
    if (mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, mip); gl.generateMipmap(gl.TEXTURE_2D); }
    return t;
  }
  function cadre(ts) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((t, i) => gl.COLOR_ATTACHMENT0 + i)); return f;
  }
  let u;                                       // uniformes du programme en cours
  const prend = nom => { gl.useProgram(progs[nom].p); u = progs[nom].u; };
  const lie = (nom, unite, t) => { if (!u[nom]) return; gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[nom], unite); };
  const f1 = (n, v) => u[n] && gl.uniform1f(u[n], v), f2 = (n, a, b) => u[n] && gl.uniform2f(u[n], a, b), f3 = (n, a) => u[n] && gl.uniform3f(u[n], a[0], a[1], a[2]), f4 = (n, a, b, c, d) => u[n] && gl.uniform4f(u[n], a, b, c, d);
  const ombre = opt.ombre || {};

  // ------------------------------------------------------------------ état
  let W = 0, H = 0, dpr = 1, echelle = opt.echelle || 1, C = null;                    // taille de rendu et cibles
  let heure = 21, temps = 0, e0 = 26, elev = G.elevation(21, 26), age = null, tenue = 0, horloge = 0, sale = true;
  let sol = null, scene = null, manifeste = null, bats = [], tris = [], guide = [0, 0, 0, 0, 0], cases = [], fant = [0, 0], ligneP = 0, choisi = null, vise = null;
  const types = {}, tours = {}, sil = {}, figures = [], grains = [], marches = [];
  const vue = { x: 0, y: 0, s: 8, zoom: 1, s0: 8, x0: 0, y0: 0, marges: { h: 0, d: 0, b: 0, g: 0 }, larg: 96, haut: 80 };
  M.palette = { ...PALETTE, ...(opt.palette || {}) };
  /** Dosages : tout ce que le directeur ou l'agent artistique peut vouloir régler sans toucher aux programmes. */
  M.dose = { hachures: 0, lavis: 6.2, aube: 1, crepuscule: 0, nuit: 1, feu: 1, vivant: 1, grainJour: .07, grainNuit: .16, vignette: .1, tour: 1, reves: true, fumee: true, ...(opt.dose || {}) };
  M.figures = figures;

  // ------------------------------------------------------------------ matières fabriquées ici : bruit, papier, figures
  let tBruit, tPapier, tFigE, tFigN, tMem, tPar, tBlanc, quad, vaoVide, vaoFig, vaoGrain, bufFig, bufGrain;
  function monte() {
    programme('couleurs', N.V_SPRITE, N.F_COULEURS); programme('geo', N.V_SPRITE, N.F_GEO); programme('etat', N.V_PLEIN, N.F_ETAT);
    programme('figure', N.V_FIGURE, N.F_FIGURE); programme('grain', N.V_GRAIN, N.F_GRAIN); programme('flou', N.V_PLEIN, N.F_FLOU); programme('feuille', N.V_PLEIN, N.F_FEUILLE);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    vaoVide = gl.createVertexArray(); gl.bindVertexArray(vaoVide); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const lot = () => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1); } return [v, b]; };
    [vaoFig, bufFig] = lot(); [vaoGrain, bufGrain] = lot(); gl.bindVertexArray(null);
    tBruit = tex(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, matiereBruit(256), { bord: gl.REPEAT, mip: 5 });
    tPapier = tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, matierePapier(512), { bord: gl.REPEAT });
    const [fe, fn] = atlasFigures(); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tFigE = tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fe, { mip: 2 }); tFigN = tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fn, { mip: 2 }); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    tMem = tex(N.CRANS, 1, gl.RGBA16F, gl.RGBA, gl.FLOAT, null, { bord: gl.REPEAT }); tPar = tex(256, 2, gl.RGBA16F, gl.RGBA, gl.FLOAT, null, { filtre: gl.NEAREST });
    tBlanc = tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  }

  // ------------------------------------------------------------------ mémoire du passage de l'ombre
  const nC = N.CRANS, mem = { passe: new Float64Array(nC).fill(-1e6), tan: new Float32Array(nC).fill(.5), buf: new Float32Array(nC * 4) };
  const hCran = i => (i + .5) / nC * 24, tanE = (h, base = e0) => Math.tan(G.elevation(h, base) * Math.PI / 180);
  /** Comme si l'ombre tournait depuis toujours, au rythme du soleil. */
  function remplir(h, T) { for (let i = 0; i < nC; i++) { mem.passe[i] = T - heure24(h - hCran(i)); mem.tan[i] = tanE(hCran(i)); } }
  function vider() { mem.passe.fill(-1e6); for (let i = 0; i < nC; i++) mem.tan[i] = tanE(hCran(i)); }
  function noter(h0, h1, T0, T1) {              // l'ombre a glissé de h0 à h1 pendant que le temps passait de T0 à T1
    const dh = heure24(h1 - h0); if (dh <= 0) return; let i = Math.ceil(h0 / 24 * nC - .5);
    for (; ; i++) { const k = ((i % nC) + nC) % nC, av = (i + .5) / nC * 24 - h0; if (av > dh) break; if (av < 0) continue; mem.passe[k] = T0 + (T1 - T0) * av / dh; mem.tan[k] = tanE(hCran(k)); }
  }
  function envoieMemoire() {
    const b = mem.buf; for (let i = 0, k = 0; i < nC; i++) { b[k++] = Math.min(99, temps - mem.passe[i]); b[k++] = mem.tan[i]; b[k++] = 0; b[k++] = 0; }
    gl.bindTexture(gl.TEXTURE_2D, tMem); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nC, 1, gl.RGBA, gl.FLOAT, b);
  }

  /**
   * L'ombre. heure : où elle pointe ; temps : heures écoulées en tout (utile quand on la retient :
   * l'heure ne bouge plus, le temps si). saison ou e0 ; elevation si on veut l'imposer ;
   * age du beffroi ; tenue : 0..1 quand on la retient ; memoire : 'pleine' ou 'vide'.
   */
  M.regler = o => {
    if (o.saison) e0 = G.SAISONS[o.saison]; if (o.e0 != null) e0 = o.e0;
    if (o.tenue != null) tenue = o.tenue; if (o.age && o.age !== age && sil[o.age]) { age = o.age; if (manifeste && !scene) placeTour(); sale = true; }
    if (o.heure != null) {
      const h1 = heure24(o.heure), dh = ecart(h1, heure), T1 = o.temps != null ? o.temps : temps + Math.max(0, dh);
      if (o.memoire === 'pleine' || (!o.memoire && (dh < -1e-6 || dh > 4 || T1 < temps))) remplir(h1, T1); else if (o.memoire === 'vide') vider(); else if (dh > 0) noter(heure, h1, temps, T1);
      heure = h1; temps = T1;
    } else if (o.memoire === 'vide') vider(); else if (o.memoire === 'pleine') remplir(heure, temps);
    elev = o.elevation != null ? o.elevation : G.elevation(heure, e0);
    return M;
  };
  M.etatOmbre = () => ({ heure, elevation: elev, e0, age, H: age ? sil[age].H : 0, portee: age ? G.portee(sil[age].H, elev) : 0 });

  // ------------------------------------------------------------------ silhouette : distance au bord et demi-largeur
  async function silhouette(nom, url, H_) {
    const im = await bitmap(url); if (arrive) arrive(); const k = 8 / 16, mg = 48, bas = 64, w = Math.round(im.width * k), h = Math.round(im.height * k), w2 = w + 2 * mg, h2 = h + mg + bas;   // 8 px par mètre, 6 m de marge
    const c = document.createElement('canvas'); c.width = w2; c.height = h2; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, w2, h2); g.imageSmoothingQuality = 'high'; g.drawImage(im, mg, mg, w, h); g.imageSmoothingEnabled = false; g.drawImage(c, 0, mg + h - 2, w2, 1, 0, mg + h, w2, bas);   // le pied se prolonge sous terre
    const D = g.getImageData(0, 0, w2, h2).data, n = w2 * h2, dans = new Uint8Array(n); for (let i = 0; i < n; i++) dans[i] = D[i * 4] > 127 ? 1 : 0;
    const a = distance(dans, w2, h2, 1), b = distance(dans, w2, h2, 0), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = (dans[i] ? b[i] - .5 : .5 - a[i]) / 8;
    // demi-largeur extérieure, rangée par rangée, depuis le sol
    const L = 256, larg = new Float32Array(L); for (let i = 0; i < L; i++) { const y = Math.round(mg + h - 1 - (i / (L - 1)) * H_ * 8); let m = 0; if (y >= 0 && y < h2) for (let x = 0; x < w2; x++) if (dans[y * w2 + x]) m = Math.max(m, Math.abs(x + .5 - w2 / 2) / 8); larg[i] = m; }
    const lisse = larg.map((v, i) => (larg[Math.max(0, i - 1)] + v * 2 + larg[Math.min(L - 1, i + 1)]) / 4);
    sil[nom] = { H: H_, demi: w2 / 16, bas: -bas / 8, haut: h2 / 8, larg: lisse, tD: tex(w2, h2, gl.R16F, gl.RED, gl.FLOAT, f), tL: tex(L, 1, gl.R16F, gl.RED, gl.FLOAT, lisse), rayon: lisse[2] + .5 };
  }
  /** Ombre au point (x, y, z), entre 0 et 1, sans le bord vivant : pour les règles d'affichage. */
  M.ombreEn = (x, y, z = 0) => {
    const S = sil[age]; if (!S) return 0; const d = G.direction(heure), a = x * d[0] + y * d[1]; if (a <= 0) return 0; const s = z + a * Math.tan(elev * Math.PI / 180); if (s > S.H) return 0;
    const w = S.larg[Math.round(s / S.H * 255)], q = Math.abs(x * d[1] - y * d[0]), p = .1 + .006 * a; return borne((w - q) / p + .5, 0, 1);
  };

  // ------------------------------------------------------------------ chargement
  /** Un fichier du jeu, lu comme 'blob' ou 'json'. Une coupure de réseau n'arrête rien : trois essais avant d'abandonner. */
  async function lire(url, comme) {
    for (let essai = 1; ; essai++) {
      try { const r = await fetch(url, essai > 1 ? { cache: 'reload' } : {}); if (!r.ok) throw new Error(`fichier absent (${r.status}) : ${url}`); return await r[comme](); }
      catch (e) { if (essai === 3) throw e; await new Promise(f => setTimeout(f, 500 * essai)); }
    }
  }
  const bitmap = async (url, o) => createImageBitmap(await lire(url, 'blob'), { colorSpaceConversion: 'none', ...o });
  let arrive = null;                            // prévenu à chaque image du village arrivée, pendant chargerManifeste
  const reduction = opt.reduction || 1;
  async function couche(url, genre) {
    let im = await bitmap(url, { premultiplyAlpha: genre === 'couleur' ? 'premultiply' : 'none' }); if (arrive) arrive();
    if (reduction > 1) { const w = im.width / reduction | 0, h = im.height / reduction | 0; im = await createImageBitmap(im, { premultiplyAlpha: genre === 'couleur' ? 'premultiply' : 'none', resizeWidth: w, resizeHeight: h, resizeQuality: genre === 'geo' ? 'pixelated' : 'high' }); }
    const t = tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im, genre === 'geo' ? {} : { mip: 2 }); im.close(); return t;
  }
  async function quatre(base, ext = {}) {
    const [e, n, f, g] = await Promise.all(['encre', 'nuit', 'feu', 'geo'].map(k => couche(ext[k] || `${base}_${k}.webp`, k === 'geo' ? 'geo' : k === 'feu' ? 'feu' : 'couleur'))); return { e, n, f, g };
  }
  /** Le village de sprites. ages et liste limitent ce qu'on charge ; avance(p) suit le chargement, de 0 à 1. */
  M.chargerManifeste = async (url, { ages, liste, avance } = {}) => {
    const src = { url, ages, liste }; M.source = src; const base = url.replace(/[^/]*$/, ''); manifeste = await lire(url, 'json'); scene = null; const m = manifeste, L = []; if (m.provisoire) Object.assign(M.dose, { nuit: 1.35, feu: 1.1 });
    const suivre = p => L.push(p);
    for (const [k, d] of Object.entries(m.bati)) if (!liste || liste.includes(k)) suivre(quatre(base + k).then(t => { types[k] = { ...d, t }; }));
    for (const [k, d] of Object.entries(m.beffroi)) if (!ages || ages.includes(k)) { suivre(quatre(`${base}beffroi_${k}`).then(t => { tours[k] = { ...d, vues: 1, cols: 1, t }; })); suivre(silhouette(k, `${base}beffroi_${k}_ombre.png`, G.HAUTEURS[k])); }
    suivre(quatre(base + 'sol').then(t => { sol = { zMax: 1, ...m.sol, vues: 1, cols: 1, t, bord: 2, rayon: m.sol.rayon || 47 }; }));
    const tous = Object.keys(m.bati).filter(k => !liste || liste.includes(k)).length * 4 + Object.keys(m.beffroi).filter(k => !ages || ages.includes(k)).length * 5 + 4; let fait = 0;      // quatre couches par dessin, et la silhouette des beffrois
    arrive = avance ? () => avance(Math.min(1, ++fait / tous)) : null; try { await Promise.all(L); } finally { arrive = null; }
    age = age && sil[age] ? age : Object.keys(tours).sort()[0]; placeTour(); sale = true; return M;
  };
  /** Une grande scène : quatre couches d'une même image, le beffroi dessiné dedans. */
  M.chargerScene = async o => {
    M.source = { scene: o }; const [t] = await Promise.all([quatre(o.base, o), silhouette(o.age || 'A4', o.silhouette, o.H || G.HAUTEURS[o.age || 'A4'])]);
    scene = { vues: 1, cols: 1, pxParM: 16, bord: 0, ...o, t }; age = o.age || 'A4'; bats = []; tris = []; sale = true; return M;
  };
  const ppm = () => (scene || manifeste || {}).pxParM || 16;

  // ------------------------------------------------------------------ bâtiments
  function placeTour() { trier(); }
  function trier() {
    tris = bats.map((b, i) => {
      const p = b.anneau ? G.lieu(b.anneau, b.case) : { x: b.x, y: b.y, heure: b.heure ?? G.heureDe(b.x, b.y) };
      return Object.assign(b, { px: p.x, py: p.y, ph: p.heure, num: i + 2 });
    }).filter(b => types[b.type]).sort((a, b) => b.py - a.py); sale = true;
  }
  /**
   * La liste des bâtiments : { id, type, anneau, case (ou x, y), mode: 'travail'|'sommeil'|'vide',
   * blancheur 0..1, eclat 0..1, feu 0..1 (allumage), fantome: 'ok'|'non', bleu, attarde 0..1 }.
   */
  M.batiments = liste => { bats = liste; trier(); return M; };
  M.batiment = id => bats.find(b => b.id === id);
  M.toucher = () => { sale = true; };           // à appeler si on change type, case, mode ou feu sur place
  function parametres() {
    const p = new Float32Array(256 * 8);
    for (const b of bats) { const t = types[b.type], i = b.num * 4; p[i] = b.mode === 'travail' ? 1 : b.mode === 'sommeil' ? 2 : 0; p[i + 1] = b.blancheur || 0; p[i + 2] = b.eclat || 0; p[i + 3] = (b.num * .618) % 1; p[1024 + i] = (t && t.etage) || (t ? Math.min(3.4, t.zMax * .4) : 3); p[1024 + i + 1] = b.fantome ? (b.fantome === 'non' ? 2 : 1) : 0; p[1024 + i + 2] = b.attarde || 0; p[1024 + i + 3] = b.bleu ? 1 : 0; }
    if (scene && M.modeScene === 'sommeil') { p[0] = 2; p[1024] = M.etageScene || 4.6; }      // une grande scène peut dormir tout entière
    gl.bindTexture(gl.TEXTURE_2D, tPar); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RGBA, gl.FLOAT, p);
  }

  /** Cases surlignées : [{ anneau, case, couleur: '#…', force }] */
  M.surbrillance = l => { cases = (l || []).slice(0, N.MAX_CASES); return M; };
  /** Repères au sol. guide : force du quadrillage par anneau ; portee : ligne de portée ; fantome : { heure, force } */
  M.reperes = o => { if (o.guide) guide = [0, 1, 2, 3, 4].map(i => o.guide[i] || 0); if (o.portee != null) ligneP = o.portee; if (o.fantome !== undefined) fant = o.fantome ? [o.fantome.heure, o.fantome.force ?? 1] : [0, 0]; return M; };
  M.selection = (id, idVise) => { choisi = id ?? null; vise = idVise ?? null; return M; };

  // ------------------------------------------------------------------ caméra et conversions
  function cible() { const m = vue.marges, w = W / dprR(), h = H / dprR(); return { cx: m.g + (w - m.g - m.d) / 2, cy: m.h + (h - m.h - m.b) / 2, w: w - m.g - m.d, h: h - m.h - m.b }; }
  const dprR = () => dpr * echelle;            // pixels rendus par pixel CSS
  /** Cadre un rectangle du monde (en mètres d'écran) dans la zone libre ; marges en pixels CSS. */
  M.cadrer = o => {
    if (o.marges) vue.marges = { h: 0, d: 0, b: 0, g: 0, ...o.marges }; if (o.largeur) vue.larg = o.largeur; if (o.hauteur) vue.haut = o.hauteur; if (o.centre) [vue.x0, vue.y0] = o.centre; if (o.couvrir != null) vue.couvrir = o.couvrir;
    const c = cible(), k = [c.w / vue.larg, c.h / vue.haut]; vue.s0 = Math.max(.5, vue.couvrir ? Math.max(...k) : Math.min(...k)); if (o.zoom || !vue.fixe) { vue.zoom = o.zoom || 1; vue.x = vue.x0; vue.y = vue.y0; vue.fixe = !!o.zoom; } vue.s = vue.s0 * vue.zoom; sale = true; return M;
  };
  const limite = () => { const mx = vue.larg / 2 * (1 - 1 / vue.zoom) + 4 * (vue.zoom > 1), my = vue.haut / 2 * (1 - 1 / vue.zoom) + 4 * (vue.zoom > 1); vue.x = borne(vue.x, vue.x0 - mx, vue.x0 + mx); vue.y = borne(vue.y, vue.y0 - my, vue.y0 + my); };
  M.zoomer = (k, cx, cy) => { const r = toile.getBoundingClientRect(), c = cible(), dx = cx == null ? 0 : cx - r.left - c.cx, dy = cy == null ? 0 : cy - r.top - c.cy, s = vue.s; vue.zoom = borne(vue.zoom * k, 1, opt.zoomMax || 3.2); vue.fixe = vue.zoom > 1.001; vue.s = vue.s0 * vue.zoom; vue.x += dx / s - dx / vue.s; vue.y -= dy / s - dy / vue.s; limite(); sale = true; return M; };
  M.glisser = (dx, dy) => { if (vue.zoom <= 1.001) return M; vue.x -= dx / vue.s; vue.y += dy / vue.s; limite(); sale = true; return M; };
  M.zoom = () => vue.zoom;
  /** Pixels CSS (dans la toile) d'un point du monde. */
  M.versEcran = (x, y, z = 0) => { const c = cible(); return { x: c.cx + (x - vue.x) * vue.s, y: c.cy - (SIN * y + COS * z - vue.y) * vue.s, s: vue.s }; };
  /** Point du sol sous un pixel de la fenêtre. */
  M.versSol = (cx, cy) => { const r = toile.getBoundingClientRect(), c = cible(); return { x: (cx - r.left - c.cx) / vue.s + vue.x, y: ((c.cy - (cy - r.top)) / vue.s + vue.y) / SIN }; };
  M.versCase = (cx, cy, nb = 5) => { const p = M.versSol(cx, cy); return G.caseA(p.x, p.y, nb); };
  /** Ce qu'il y a sous le pointeur : numéro exact du bâtiment (au pixel près), et point du sol. */
  M.sousPointeur = (cx, cy) => {
    const p = M.versSol(cx, cy), r = toile.getBoundingClientRect(), k = dprR(), X = Math.round((cx - r.left) * k), Y = Math.round(H - (cy - r.top) * k), o = { sol: p, case: G.caseA(p.x, p.y), id: null, tour: false };
    if (!C || X < 0 || Y < 0 || X >= W || Y >= H) return o; if (sale) M.rendre();        // la scène vient de changer : on lit la bonne
    const b = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, C.fGeo); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(X, Y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
    if (b[0] === 1) o.tour = true; else if (b[0] > 1) { const q = bats[b[0] - 2]; if (q) o.id = q.id; } return o;
  };

  // ------------------------------------------------------------------ cibles et taille
  function tailler() {
    const r = toile.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, opt.dprMax || 2); let w = Math.max(2, Math.round(r.width * dprR())), h = Math.max(2, Math.round(r.height * dprR()));
    const mx = opt.pixelsMax || 2.6e6; if (w * h > mx) { const k = Math.sqrt(mx / (w * h)); echelle *= k; w = Math.round(w * k); h = Math.round(h * k); }
    if (w === W && h === H && C) return; taillerA(w, h); M.cadrer({}); if (M.surTaille) M.surTaille();
  }
  function taillerA(w, h) {
    W = w; H = h; toile.width = w; toile.height = h; if (C) { C.t.forEach(t => gl.deleteTexture(t)); C.f.forEach(f => gl.deleteFramebuffer(f)); }
    const T = (a, b, filtre) => tex(a, b, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, { filtre }), n = gl.NEAREST, a = Math.max(1, w >> 2), b = Math.max(1, h >> 2), a2 = Math.max(1, w >> 4), b2 = Math.max(1, h >> 4);
    C = { a, b, a2, b2, E: T(w, h, n), N: T(w, h, n), F: T(w, h, n), G: T(w, h, n), I: T(w, h, n), S: T(w, h, gl.LINEAR), M: T(w, h, gl.LINEAR), h1: T(a, b), h1b: T(a, b), h2: T(a2, b2), h2b: T(a2, b2) };
    const t = [C.E, C.N, C.F, C.G, C.I, C.S, C.M, C.h1, C.h1b, C.h2, C.h2b];
    C.fCoul = cadre([C.E, C.N, C.F]); C.fGeo = cadre([C.G, C.I]); C.fEtat = cadre([C.S, C.M]); C.f1 = cadre([C.h1]); C.f1b = cadre([C.h1b]); C.f2 = cadre([C.h2]); C.f2b = cadre([C.h2b]); C.t = t; C.f = [C.fCoul, C.fGeo, C.fEtat, C.f1, C.f1b, C.f2, C.f2b]; sale = true;
  }

  // ------------------------------------------------------------------ une image
  const plein = () => { gl.bindVertexArray(vaoVide); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  function camera() { const c = cible(), k = dprR(); return [(c.cx - vue.x * vue.s) * k, H - (c.cy + vue.y * vue.s) * k, vue.s * k]; }
  function pose(e, x, y, num, vueN, feu) {
    const v = e.vignettes ? e.vignettes[vueN] : null, L = e.cols || 1, R = Math.ceil((e.vues || 1) / L); let w = e.w, h = e.h, ax = e.ancreX, ay = e.ancreY, u0 = (vueN % L) / L, v0 = Math.floor(vueN / L) / R, du = 1 / L, dv = 1 / R;
    if (v) { [u0, v0, du, dv, w, h, ax, ay] = [v[0] / e.largeur, v[1] / e.hauteur, v[2] / e.largeur, v[3] / e.hauteur, v[2], v[3], v[4], v[5]]; }
    gl.vertexAttrib4f(1, x, y, 0, num); gl.vertexAttrib4f(2, w, h, ax, ay); gl.vertexAttrib4f(3, u0, v0, du, dv); gl.vertexAttrib4f(4, feu, e.zMax || 1, 0, 0);
    if (u.uBordSol) { const b = e.bord ? e.bord * ppm() : 0; f2('uBordSol', b / w, b / h); f3('uDisque', [w / ppm(), h / ppm() / SIN, e.rayon || 0]); f1('uOpacite', e === tours[age] ? M.dose.tour : 1); lie('tBruit', 4, tBruit); } else if (e === tours[age] && M.dose.tour < .5) return;
    lie('tE', 0, e.t.e); lie('tN', 1, e.t.n); lie('tF', 2, e.t.f); lie('tG', 3, e.t.g); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function posees(cam) {                        // du fond vers l'avant ; le beffroi à sa place dans la file
    f3('uCam', cam); f2('uRes', W, H); f1('uPPM', ppm()); gl.bindVertexArray(vaoVide);
    if (scene) return pose(scene, 0, 0, 0, 0, 1); if (sol) pose(sol, 0, 0, 0, 0, 1);
    let tour = tours[age]; for (const b of tris) { if (tour && b.py < 0) { pose(tour, 0, 0, 1, 0, 1); tour = null; } const t = types[b.type], n = t.vues || 24; pose(t, b.px, b.py, b.num, Math.round(b.ph / 24 * n) % n, b.fantome ? 0 : b.feu != null ? b.feu : b.mode === 'travail' ? 1 : 0); } if (tour) pose(tour, 0, 0, 1, 0, 1);
  }
  const P = {};                                 // palette convertie
  function uniformesOmbre() {
    const S = sil[age], d = G.direction(heure); lie('tSil', 8, S.tD); lie('tLarg', 9, S.tL); lie('tMem', 10, tMem); lie('tBruit', 11, tBruit);
    f4('uSil', S.demi, S.bas, S.haut, S.H); f2('uD', d[0], d[1]); f1('uTan', Math.tan(elev * Math.PI / 180)); f1('uHeure', heure); f1('uE0', e0); f1('uT', horloge); f1('uVivant', M.dose.vivant); f1('uTenue', tenue); f1('uRTour', S.rayon + 1.2);
  }
  /** Dessine une image. */
  M.rendre = () => {
    if (!C) tailler(); if (!sil[age] || gl.isContextLost()) return M; const cam = camera(), D = M.dose; for (const k in M.palette) P[k] = rvb(M.palette[k]);
    gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, W, H);
    // 1. la scène, seulement si elle a bougé
    if (sale) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindFramebuffer(gl.FRAMEBUFFER, C.fCoul); gl.clearBufferfv(gl.COLOR, 0, [...P.papier, 0]); gl.clearBufferfv(gl.COLOR, 1, [...P.vide, 1]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 1]); prend('couleurs'); posees(cam);
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, C.fGeo); gl.clearBufferfv(gl.COLOR, 0, [0, 0, .5, .5]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]); prend('geo'); posees(cam); sale = false;
    }
    // 2. l'état de chaque pixel
    envoieMemoire(); parametres(); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, C.fEtat); prend('etat'); lie('tE', 0, C.E); lie('tN', 1, C.N); lie('tF', 2, C.F); lie('tG', 3, C.G); lie('tI', 4, C.I); lie('tPar', 5, tPar); uniformesOmbre();
    f3('uCam', cam); f1('uPx', 1 / cam[2]); f3('uPapier', P.papier); f3('uEncre', P.encre); f3('uLune', P.lune); f3('uReve', P.reve); f4('uDose', D.hachures, D.lavis, D.aube, D.crepuscule); f2('uGain', D.nuit, D.feu);
    const d = G.direction(heure), er = elev * Math.PI / 180; f3('uSoleil', [-d[0] * Math.cos(er), -d[1] * Math.cos(er), Math.sin(er)]); f1('uPasH', .34 * Math.pow(2, Math.max(0, Math.ceil(Math.log2(5 / (.34 * cam[2]))))));
    gl.uniform4fv(u['uAnneau[0]'], G.ANNEAUX.flatMap(a => [a.r, a.cases, a.larg / 2, a.prof / 2])); gl.uniform1fv(u['uGuide[0]'], guide); gl.uniform1i(u.uNbC, cases.length);
    if (cases.length) { const A = [], B = []; for (const c of cases) { const p = G.lieu(c.anneau, c.case); A.push(p.r, p.heure, p.larg / 2, p.prof / 2); B.push(...rvb(c.couleur || '#ffb347'), c.force ?? 1); } gl.uniform4fv(u['uCaseA[0]'], A); gl.uniform4fv(u['uCaseB[0]'], B); }
    f2('uFant', fant[0], fant[1]); f1('uPortee', ligneP); const nu = id => { const b = id == null ? null : bats.find(q => q.id === id); return b ? b.num : -9; }; f2('uSel', nu(choisi), nu(vise)); plein();
    // figures et particules, cachées par les murs grâce à la hauteur
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); dessineHalos(cam); dessineFigures(cam); dessineGrains(cam); gl.disable(gl.BLEND);
    // 3. halo des lampes, puis la feuille
    prend('flou'); const flou = (src, f, w, h, px, py) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); lie('tS', 0, src); f2('uPas', px, py); plein(); };
    flou(C.M, C.f1, C.a, C.b, 1.5 / W, 1.5 / H); flou(C.h1, C.f1b, C.a, C.b, 1 / C.a, 0); flou(C.h1b, C.f1, C.a, C.b, 0, 1 / C.b); flou(C.h1, C.f2, C.a2, C.b2, 1.2 / C.a, 1.2 / C.b); flou(C.h2, C.f2b, C.a2, C.b2, 1.4 / C.a2, 0); flou(C.h2b, C.f2, C.a2, C.b2, 0, 1.4 / C.b2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); prend('feuille'); lie('tS', 0, C.S); lie('tH1', 1, C.h1); lie('tH2', 2, C.h2); lie('tPapier', 3, tPapier); f2('uRes', W, H); f1('uDpr', dprR()); f3('uGrain', [D.grainJour, D.grainNuit, D.vignette]); plein(); gl.bindVertexArray(null); return M;
  };

  // ------------------------------------------------------------------ figures : porteurs, Blêmes, habitants
  let bF = new Float32Array(12 * 64), bG = new Float32Array(12 * 512);
  function dessineFigures(cam) {
    const L = figures.filter(f => types && (f.alpha ?? 1) > .01).sort((a, b) => b.y - a.y); if (!L.length) return; if (L.length * 12 > bF.length) bF = new Float32Array(L.length * 24);
    L.forEach((f, i) => { const t = f.taille || (f.type === 'bleme' ? 3.5 : 2.7), k = i * 12; bF.set([f.x, f.y, t * atlas.h, t * atlas.w, Math.floor(((f.pas || 0) % 1 + 1) % 1 * atlas.cols), Math.max(0, atlas.lignes.indexOf(f.type)), atlas.cols, atlas.lignes.length, f.alpha ?? 1, f.gauche ? -1 : 1, atlas.ax, atlas.ay], k); });
    prend('figure'); uniformesOmbre(); f3('uCam', cam); f2('uRes', W, H); lie('tE', 0, tFigE); lie('tN', 1, tFigN); lie('tG', 3, C.G); envoie(vaoFig, bufFig, bF, L.length);
  }
  function envoie(vao, buf, a, n) { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, a.subarray(0, n * 12), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  /**
   * Un porteur suit l'arc du cadran d'un lieu à un autre, une lampe au bout du bâton.
   * o : { de: {x, y}, vers: {x, y}, duree (s), type, lampe, fin }
   */
  M.marcher = o => { const f = { type: 'porteur', x: o.de.x, y: o.de.y, pas: 0, alpha: 0, lampe: true, ...o }; const p = (q) => ({ r: Math.hypot(q.x, q.y), h: G.heureDe(q.x, q.y) }), a = p(o.de), b = p(o.vers); Object.assign(f, { a, dr: b.r - a.r, dh: ecart(b.h, a.h), t: 0 }); figures.push(f); marches.push(f); return f; };
  /** Remplace les figures dessinées ici par celles de la DA (gens.json : w, h, cols, ancreX, ancreY, lignes ; 16 pixels par mètre). */
  let atlas = { w: .8, h: .9, cols: 4, lignes: FIGURES, ax: .5, ay: .925 };
  M.chargerFigures = async base => {
    const d = await lire(base + '.json', 'json'), [e, n] = await Promise.all(['encre', 'nuit'].map(k => bitmap(`${base}_${k}.webp`, { premultiplyAlpha: 'premultiply' })));
    const pose = im => tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im, { mip: 1 }); tFigE = pose(e); tFigN = pose(n); atlas = { w: d.w / 16 / 2.4, h: d.h / 16 / 2.4, cols: d.cols, lignes: d.lignes, ax: d.ancreX / d.w, ay: d.ancreY / d.h }; M.figuresDe = base; return M;
  };
  function avanceMarches(dt) {
    for (let i = marches.length - 1; i >= 0; i--) { const f = marches[i]; f.t += dt / (f.duree || 3); const k = borne(f.t, 0, 1), h = f.a.h + f.dh * k, r = f.a.r + f.dr * k + Math.sin(k * Math.PI) * (f.detour || 0), d = G.direction(h), x0 = f.x; f.x = d[0] * r; f.y = d[1] * r; f.gauche = f.x < x0; f.pas += dt * 1.6; f.alpha = Math.min(1, k * 8, (1 - k) * 8);
      if (f.t >= 1) { marches.splice(i, 1); const j = figures.indexOf(f); if (j >= 0) figures.splice(j, 1); if (f.fin) f.fin(); } }
  }

  // ------------------------------------------------------------------ particules : Rêves, fumée, halos
  const hasard = () => Math.random();
  /** Fait naître des particules au-dessus d'un bâtiment : genre 'reve' ou 'fumee'. */
  M.emettre = (genre, id, n = 1) => {
    const b = bats.find(q => q.id === id); if (!b || M.calme) return; const t = types[b.type], z = t ? t.zMax : 8;
    for (let i = 0; i < n && grains.length < 480; i++) {
      if (genre === 'reve') grains.push({ g: 1, x: b.px + (hasard() - .5) * 4, y: b.py + (hasard() - .5) * 3, z: z * .62 + hasard(), v: 0, d: 5.5 + hasard() * 3, t: 0, s: 1.05 + hasard() * .5, ph: hasard() * 6.28 });
      else { const f = t.fumee || [0, 0, z * .92], d = G.direction(b.ph), nx = -d[0], ny = -d[1]; grains.push({ g: 2, x: b.px + f[0] * ny + f[1] * nx + (hasard() - .5) * .3, y: b.py - f[0] * nx + f[1] * ny, z: f[2] + .1, d: 3.2 + hasard() * 1.6, t: 0, s: .34, ph: hasard() * 6.28 }); }
    }
  };
  let semis = 0;
  function avanceGrains(dt) {
    if (M.calme) return; semis += dt; const S = sil[age]; const pas = semis > .16; if (pas) semis = 0;
    if (pas) for (const b of bats) { if (b.fantome) continue; const o = M.ombreEn(b.px, b.py, 2); if (o < .5) continue; if (b.mode === 'sommeil' && M.dose.reves && hasard() < .24) M.emettre('reve', b.id); if (b.mode === 'travail' && M.dose.fumee && types[b.type] && types[b.type].fumee && hasard() < .34) M.emettre('fumee', b.id); }
    for (let i = grains.length - 1; i >= 0; i--) { const p = grains[i]; p.t += dt / p.d; if (p.t >= 1) { grains[i] = grains[grains.length - 1]; grains.pop(); } }
    M.sommet = S ? [0, 0, S.H * .74] : null;
  }
  /** Autour d'un Blême, le dessin s'efface : une tache de feuille blanche. À l'ombre, elle disparaît. */
  function dessineHalos(cam) {
    const L = figures.filter(f => f.type === 'bleme'); if (!L.length) return; if (L.length * 12 > bG.length) bG = new Float32Array(L.length * 24); const p = P.papier;
    L.forEach((f, i) => { const a = (f.alpha ?? 1) * (1 - M.ombreEn(f.x, f.y, .5)) * .85; bG.set([f.x, f.y, .5, 3.6, Math.min(1, p[0] * 1.03), Math.min(1, p[1] * 1.03), Math.min(1, p[2] * 1.05), a, 0, 0, .8, 0], i * 12); }); prend('grain'); f3('uCam', cam); f2('uRes', W, H); lie('tG', 3, C.G); lie('tBruit', 11, tBruit); envoie(vaoGrain, bufGrain, bG, L.length);
  }
  function dessineGrains(cam) {
    const lampes = figures.filter(f => f.lampe); const n0 = grains.length + lampes.length * 2; if (!n0) return; if (n0 * 12 > bG.length) bG = new Float32Array(n0 * 24); let k = 0; const Zt = (sil[age].H || 20) * .74, rv = P.reve;
    const met = (x, y, z, s, r, g, b, a, forme, add, et, ph) => { bG[k++] = x; bG[k++] = y; bG[k++] = z; bG[k++] = s; bG[k++] = r; bG[k++] = g; bG[k++] = b; bG[k++] = a; bG[k++] = forme; bG[k++] = add; bG[k++] = et; bG[k++] = ph; };
    for (const p of grains) {
      if (p.g === 1) { let q = borne((p.t - .30) / .70, 0, 1); q = q * q * (3 - 2 * q); const ond = Math.sin(p.t * 9 + p.ph) * .7 * (1 - q), z = p.z + p.t * 9; met((p.x + ond) * (1 - q), p.y * (1 - q), z * (1 - q) + Zt * q, p.s * (1 - q * .45), rv[0], rv[1], rv[2], Math.min(1, p.t * 7) * Math.min(1, (1 - p.t) * 5) * .95, 1, 1, 1.25, p.ph); }
      else met(p.x + p.t * p.d * .55, p.y + p.t * .4, p.z + p.t * p.d * 1.35, p.s + p.t * 1.5, .34, .36, .52, .34 * Math.min(1, p.t * 6) * (1 - p.t), 2, 0, 1, p.ph);
    }
    for (const f of lampes) { const a = (f.alpha ?? 1), v = .9 + .1 * Math.sin(horloge * 9 + f.x), g = f.gauche ? -1 : 1; met(f.x + .8 * g, f.y, 1.7, 2.3, 1, .56, .18, .34 * a * v, 0, 1, .8, 0); met(f.x + .8 * g, f.y, 1.7, .34, 1, .80, .45, .95 * a, 0, 1, 1, 0); }
    prend('grain'); f3('uCam', cam); f2('uRes', W, H); lie('tG', 3, C.G); lie('tBruit', 11, tBruit); envoie(vaoGrain, bufGrain, bG, k / 12);
  }

  // ------------------------------------------------------------------ boucle : s'arrête hors de l'écran
  let tourne = false, visible = true, dernier = 0, rappel = null, lent = 0, vite = 0; M.cadence = 60;
  function boucle(t) {
    if (!tourne) return; requestAnimationFrame(boucle); if (!visible || document.hidden) { dernier = 0; return; }
    const dt = dernier ? Math.min(.1, (t - dernier) / 1000) : 1 / 60; if (dernier && t - dernier < 1000 / M.cadence - 4) return; if (dernier) surveille(t - dernier); dernier = t;
    if (!M.calme) horloge += dt; if (rappel) rappel(dt); avanceMarches(dt); avanceGrains(dt); M.rendre();
  }
  function surveille(ms) {                      // machine lente : on baisse la finesse, jamais la fluidité
    if (M.cadence < 50 || opt.finesseFixe) return; if (ms > 30) lent++; else lent = Math.max(0, lent - .5);
    if (lent > 45 && echelle > .5) { echelle = Math.max(.5, echelle * .82); lent = 0; tailler(); }
  }
  M.demarrer = f => { if (f) rappel = f; if (!tourne) { tourne = true; dernier = 0; requestAnimationFrame(boucle); } return M; };
  M.arreter = () => { tourne = false; return M; };
  M.avancerAmbiance = dt => { horloge += dt; avanceMarches(dt); avanceGrains(dt); return M; };      // pour les captures
  M.enMarche = () => tourne && visible && !document.hidden;
  const oeil = new IntersectionObserver(l => { visible = l[l.length - 1].isIntersecting; }, { rootMargin: '80px' }); oeil.observe(toile);
  const regle = new ResizeObserver(() => { tailler(); if (!tourne) M.rendre(); }); regle.observe(toile);
  toile.addEventListener('webglcontextlost', e => { e.preventDefault(); M.perdu = true; });
  toile.addEventListener('webglcontextrestored', async () => { C = null; const s = M.source; monte(); if (s && s.scene) await M.chargerScene(s.scene); else if (s) await M.chargerManifeste(s.url, s); if (M.figuresDe) await M.chargerFigures(M.figuresDe); tailler(); trier(); M.perdu = false; });
  M.detruire = () => { M.arreter(); oeil.disconnect(); regle.disconnect(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); };

  /** Rend une image à une heure donnée, sans toucher à la partie : pour les captures. Rend une adresse data:. */
  M.capturer = ({ heure: h, largeur, hauteur, format = 'image/jpeg', qualite = .92, ...reste } = {}) => {
    const av = { W, H, heure, temps, e0, elev, echelle, dpr }; if (largeur) { dpr = 1; echelle = 1; taillerA(largeur, hauteur); M.cadrer({}); }
    if (h != null) M.regler({ heure: h, memoire: 'pleine', ...reste }); M.rendre(); const d = toile.toDataURL(format, qualite);
    if (largeur) { dpr = av.dpr; echelle = av.echelle; taillerA(av.W, av.H); M.cadrer({}); } return d;
  };
  M.infos = () => ({ W, H, echelle, dpr, grains: grains.length, figures: figures.length, carte: gl.getParameter(gl.RENDERER) });

  monte(); M.ok = true; tailler(); return M;
}

/* -------------------------------------------------------------------------- sans WebGL2 : une image fixe, et la même interface */
function secours(M, opt) {
  const im = new Image(); im.alt = opt.texteSecours || 'Le village vu d’en haut : l’ombre du beffroi en traverse une part, pleine de couleurs ; le reste est un dessin à l’encre.'; im.src = opt.secours || ''; im.className = M.toile.className + ' secours'; M.toile.hidden = true; M.toile.after(im);
  const rien = () => M; for (const k of ['chargerFigures', 'regler', 'batiments', 'toucher', 'surbrillance', 'reperes', 'selection', 'cadrer', 'zoomer', 'glisser', 'rendre', 'emettre', 'marcher', 'arreter', 'avancerAmbiance', 'detruire']) M[k] = rien;
  M.dose = {}; M.palette = {}; M.figures = []; M.chargerManifeste = M.chargerScene = async () => M; M.batiment = () => null; M.zoom = () => 1; M.ombreEn = () => 0; M.etatOmbre = () => ({ heure: 0 }); M.infos = () => ({}); M.capturer = () => '';
  M.versEcran = () => ({ x: 0, y: 0, s: 1 }); M.versSol = () => ({ x: 0, y: 0 }); M.versCase = () => null; M.sousPointeur = () => ({ sol: { x: 0, y: 0 }, case: null, id: null }); M.enMarche = () => true;
  let d = 0, f = null; const b = t => { requestAnimationFrame(b); const dt = d ? Math.min(.1, (t - d) / 1000) : 0; d = t; if (f) f(dt); }; M.demarrer = g => { const neuf = !f; f = g || f; if (neuf) requestAnimationFrame(b); return M; }; return M;
}

/* -------------------------------------------------------------------------- matières */
/** Distance euclidienne au plus proche pixel valant `cible` (Felzenszwalb), en pixels. */
function distance(dans, w, h, cible) {
  const INF = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), l = new Float64Array(n), d = new Float64Array(n);
  for (let i = 0; i < f.length; i++) f[i] = dans[i] === cible ? 0 : INF;
  const passe = m => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < m; q++) { let s; do { const p = v[k]; s = (l[q] + q * q - l[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + l[p]; } };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) l[y] = f[y * w + x]; passe(h); for (let y = 0; y < h; y++) f[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) l[x] = f[y * w + x]; passe(w); for (let x = 0; x < w; x++) f[y * w + x] = Math.sqrt(d[x]); }
  return f;
}
function alea(g) { let s = g >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Bruit doux qui se raccorde sur ses bords. */
function nappe(n, cellules, graine) {
  const r = alea(graine), g = Float32Array.from({ length: cellules * cellules }, r), o = new Float32Array(n * n), k = cellules / n, S = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) { const v = y * k, j = Math.floor(v), fy = S(v - j), j1 = (j + 1) % cellules; for (let x = 0; x < n; x++) { const q = x * k, i = Math.floor(q), fx = S(q - i), i1 = (i + 1) % cellules; const a = g[j * cellules + i], b = g[j * cellules + i1], c = g[j1 * cellules + i], d = g[j1 * cellules + i1]; o[y * n + x] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy; } }
  return o;
}
function mele(n, l) { const o = new Float32Array(n * n); let s = 0; for (const [c, p, g] of l) { const a = nappe(n, c, g); s += p; for (let i = 0; i < o.length; i++) o[i] += a[i] * p; } let m = 0; for (const v of o) m += v; m /= o.length; for (let i = 0; i < o.length; i++) o[i] = borne((o[i] - m) / s * 1.35 + .5, 0, 1); return o; }
function matiereBruit(n) {
  const a = mele(n, [[8, 1, 11], [16, .5, 12], [32, .25, 13]]), b = mele(n, [[24, 1, 21], [48, .5, 22], [96, .25, 23]]), c = mele(n, [[64, 1, 31], [128, .6, 32]]), r = alea(41), o = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { o[i * 4] = a[i] * 255; o[i * 4 + 1] = b[i] * 255; o[i * 4 + 2] = c[i] * 255; o[i * 4 + 3] = r() * 255; } return o;
}
/** Papier : dents (R), fibres (G), nuages de pâte (B). Se raccorde sur ses bords. */
function matierePapier(n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); const r = alea(77); g.lineCap = 'round';
  for (let i = 0; i < 620; i++) { const x = r() * n, y = r() * n, a = r() * TAU, l = 5 + r() * 22, k = (r() - .5) * .9, cl = r() < .55; g.strokeStyle = cl ? `rgba(255,255,255,${.05 + r() * .13})` : `rgba(0,0,0,${.05 + r() * .12})`; g.lineWidth = .5 + r() * .7; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (Math.abs(x + ox - n / 2) > n / 2 + 40 || Math.abs(y + oy - n / 2) > n / 2 + 40) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l / 2 - Math.sin(a) * l * k * .4, y + oy + Math.sin(a) * l / 2 + Math.cos(a) * l * k * .4, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  const im = g.getImageData(0, 0, n, n), D = im.data, a = mele(n, [[512, 1, 50], [256, 1, 51], [128, .45, 52]]), b = mele(n, [[6, 1, 61], [14, .6, 62]]); for (let i = 0; i < n * n; i++) { D[i * 4 + 1] = D[i * 4]; D[i * 4] = a[i] * 255; D[i * 4 + 2] = b[i] * 255; D[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c;
}
/* -------------------------------------------------------------------------- figures provisoires, dessinées à la plume */
const FIGURES = ['porteur', 'bleme', 'habitant', 'brune'];
function atlasFigures() {
  const w = 64, h = 80, C = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = w * 4; c.height = h * FIGURES.length; return c; });
  C.forEach((c, nuit) => { const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; FIGURES.forEach((t, j) => { for (let i = 0; i < 4; i++) { g.save(); g.translate(i * w + w / 2, j * h + h - 6); personnage(g, t, i, !!nuit); g.restore(); } }); }); return C;
}
function personnage(g, type, i, nuit) {
  const s = [1, .3, -1, -.3][i], encre = nuit ? '#0c0f24' : '#1d1f33'; g.fillStyle = `rgba(10,12,30,${type === 'bleme' && !nuit ? .10 : .30})`; g.beginPath(); g.ellipse(0, 1, 12, 4, 0, 0, TAU); g.fill();
  const trait = (f, p) => { g.beginPath(); p(); if (f) { g.fillStyle = f; g.fill(); } g.stroke(); };
  if (type === 'bleme') {                      // grand, mince, la tête basse ; l'ourlet se perd dans la lumière
    g.lineWidth = 1.7; g.strokeStyle = nuit ? encre : '#aca596'; const robe = nuit ? '#6d6a9c' : '#fffefa', peau = nuit ? '#d0a184' : '#fffefa';
    trait(robe, () => { g.moveTo(-5, -50); g.quadraticCurveTo(-8, -26, -9 - s, -3); g.quadraticCurveTo(-5, 1, -2, -3); g.quadraticCurveTo(2, 1, 5, -3); g.quadraticCurveTo(8, 0, 9 - s, -4); g.quadraticCurveTo(7, -28, 6, -49); g.quadraticCurveTo(0, -56, -5, -50); });
    g.lineWidth = 3.4; g.strokeStyle = nuit ? encre : '#c4bdad'; const bras = () => { g.beginPath(); g.moveTo(-4, -47); g.quadraticCurveTo(-9, -36, -7 + s * 2, -24); g.moveTo(6, -47); g.quadraticCurveTo(13, -38, 12 - s * 2, -25); g.stroke(); }; bras(); g.lineWidth = 1.8; g.strokeStyle = peau; bras();
    g.lineWidth = 1.7; g.strokeStyle = nuit ? encre : '#aca596'; trait(peau, () => g.ellipse(4, -58, 4.6, 6.6, .35, 0, TAU)); g.fillStyle = nuit ? encre : '#6f6a62'; g.beginPath(); g.ellipse(6.6, -56.5, 1, 1.9, .3, 0, TAU); g.fill(); return;
  }
  if (type === 'brune') {                      // pieds nus, une boule de cheveux, la couverture nouée au cou comme une cape : la seule couleur qui coure au soleil
    g.lineWidth = 2.5; g.strokeStyle = encre; for (const k of [-1, 1]) trait(null, () => { g.moveTo(1 + k * 2, -11); g.lineTo(1 + k * 3 + s * k * 8, k * s > 0 ? -1 : -3); });
    trait(nuit ? '#e7dcc6' : '#fffdf6', () => { g.moveTo(-3, -9); g.lineTo(-1, -26); g.lineTo(6, -26); g.lineTo(8, -9); g.closePath(); });
    trait(nuit ? '#5f8fe0' : '#8fb4ee', () => { g.moveTo(3, -27); g.quadraticCurveTo(-9, -26 - s * 2, -21, -12 + s * 3); g.quadraticCurveTo(-23, -5, -19, -3); g.quadraticCurveTo(-10, -7 + s * 2, -2, -8); g.closePath(); });
    trait(nuit ? '#d9a57c' : '#fbeede', () => g.arc(5, -31, 5, 0, TAU)); g.fillStyle = encre; g.beginPath(); for (const [x, y, q] of [[1, -37, 7.5], [-4, -33, 5.5], [6, -39, 5.5], [-1, -40, 5], [3, -43, 4]]) { g.moveTo(x + q, y); g.arc(x, y, q, 0, TAU); } g.fill(); return;
  }
  const P = type === 'porteur', K = nuit ? (P ? ['#5b4438', '#dca878', '#8a6a3c'] : ['#3c5790', '#dca878', '#a24a3c']) : ['#eee3ca', '#f6eeda', '#ddd0b2'];
  g.lineWidth = 2.8; g.strokeStyle = encre; for (const k of [-1, 1]) trait(null, () => { g.moveTo(k * 3, -14); g.lineTo(k * 3 + s * k * 6, 0); });
  if (P) trait(K[2], () => g.ellipse(-10, -36, 9, 12, -.3, 0, TAU));
  trait(K[0], () => { g.moveTo(-8, -9); g.quadraticCurveTo(-9, -30, -3, -40); g.lineTo(5, -40); g.quadraticCurveTo(11, -28, 9, -9); g.closePath(); });
  trait(K[1], () => g.arc(3, -45, 6, 0, TAU)); trait(P ? K[0] : K[2], () => { g.moveTo(-5, -45); g.quadraticCurveTo(1, -60, 10, -48); g.closePath(); });
  if (P) { trait(null, () => { g.moveTo(6, -33); g.lineTo(18, -41); g.lineTo(18, -36); }); trait(nuit ? '#ffcd72' : '#fbf3df', () => g.rect(14.5, -36, 7, 9)); }
}
