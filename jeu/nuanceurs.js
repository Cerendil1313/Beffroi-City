/* ==========================================================================
   BEFFROI · nuanceurs (programmes de la carte graphique)
   Trois temps pour chaque image :
   1. la SCÈNE est posée en couches superposées : encre, nuit, feu, géométrie, numéro ;
      (refait seulement quand un bâtiment ou la caméra bouge)
   2. l'ÉTAT : pour chaque pixel, où est-il dans le monde, l'ombre le touche-t-elle,
      depuis quand est-elle partie, quand revient-elle ? On choisit alors entre
      l'encre, la nuit, et le dégradé aube → jour délavé → encre ;
   3. la FEUILLE : halo des lampes, grain du papier (fixe à l'écran), vignette.
   ========================================================================== */
import { SIN, COS } from './geometrie.js';

export const Z_CODE = 64;                     // hauteur maximale codée dans la couche géométrie, en mètres
export const CRANS = 512;                     // finesse de la mémoire du passage : 512 crans pour 24 h
export const MAX_CASES = 8;                   // cases surlignées en même temps

const TETE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float SE=${SIN.toFixed(6)}, CE=${COS.toFixed(6)}, TAU=6.2831853, ZC=${Z_CODE.toFixed(1)};
vec3 lin(vec3 c){return c*c;}                 // couleur écran → lumière (gamma 2, bien assez juste)
vec3 ecr(vec3 c){return sqrt(max(c,vec3(0.)));}
float ecart(float a,float b){return mod(a-b+12.,24.)-12.;}
float heureDe(vec2 p){return mod(atan(-p.x,-p.y)/TAU*24.+24.,24.);}
`;

// Un rectangle plein écran.
export const V_PLEIN = TETE + `layout(location=0) in vec2 q; out vec2 uv; void main(){uv=q;gl_Position=vec4(q*2.-1.,0.,1.);}`;

// -------------------------------------------------------------------------- l'ombre
// Le cœur du jeu : partagé par la scène, les figures et les particules.
const OMBRE = `
uniform sampler2D tSil;    // silhouette du beffroi : distance signée au bord, en mètres (> 0 dedans)
uniform sampler2D tLarg;   // demi-largeur de la silhouette selon la hauteur
uniform sampler2D tMem;    // mémoire du passage, par angle : R = heures écoulées, G = tan(élévation) à ce moment-là
uniform sampler2D tBruit;
uniform vec4 uSil;         // demi-largeur de l'image, bas, hauteur de l'image, H (mètres)
uniform vec2 uD;           // sens de l'ombre
uniform float uTan,uHeure,uE0,uT,uVivant,uTenue,uRTour;

struct Etat{ float ombre; float depuis; float avant; float touche; float bord; };   // touche : force de la traîne, qui s'éteint vers la pointe

float distSil(vec2 p){
  vec2 q=vec2(p.x/(2.*uSil.x)+.5,(p.y-uSil.y)/uSil.z), c=clamp(q,.002,.998);
  return texture(tSil,vec2(c.x,1.-c.y)).r-length((q-c)*vec2(2.*uSil.x,uSil.z));
}
float largeur(float s){return s>uSil.w?0.:texture(tLarg,vec2(s/uSil.w,.5)).r;}
vec4 passage(float h){return texture(tMem,vec2(fract(h/24.),.5));}
// demi-ouverture de l'ombre vue du beffroi, en heures
float ouverture(float w,float r){return asin(min(w/max(r,.5),.985))*24./TAU;}

Etat etatDe(vec3 P){
  Etat e; float r=length(P.xy); bool tour=r<uRTour&&P.z>.6;
  float a=dot(P.xy,uD), u=dot(P.xy,vec2(uD.y,-uD.x));
  // un bord vivant : l'encre boit un peu le papier
  float b=(texture(tBruit,P.xy*.052+vec2(uT*.0035,-uT*.0026)).r-.5)*1.7+(texture(tBruit,P.xy*.12-uT*.005).g-.5)*1.5+(texture(tBruit,P.xy*.21+uT*.004).b-.5)*.8;
  float pen=.1+.006*max(a,0.);
  float d=distSil(vec2(u,P.z+a*uTan))+b*uVivant*(.12+.0035*max(a,0.))*(1.+uTenue*1.6);
  e.bord=d;
  e.ombre=tour?smoothstep(-.8,.8,a+b*.3):smoothstep(-pen*.5,pen*.5,d)*smoothstep(-.6,.6,a);
  // ce qui s'est passé ici : l'ombre est-elle venue, et depuis quand est-elle repartie ?
  float hp=heureDe(P.xy); vec4 m=passage(hp);
  float sp=P.z+r*m.g, al=tour?6.:ouverture(largeur(sp),r), dh=ecart(uHeure,hp+al);
  const float cran=24./${CRANS}.*1.6;
  e.depuis=(dh<cran&&dh>-2.*al-.02)?0.:passage(hp+al).r;
  e.touche=smoothstep(.02,.16,al)*(tour?1.:1.-smoothstep(.70,1.02,sp/uSil.w))*(1.-smoothstep(60.,90.,e.depuis));
  // et ce qui vient : dans combien de temps l'ombre touchera-t-elle ce point ?
  float tf=tan(radians(uE0-6.*cos(TAU*hp/24.))), wf=tour?0.:largeur(P.z+r*tf);
  e.avant=wf>0.?mod(hp-ouverture(wf,r)-uHeure,24.):99.;
  return e;
}
`;

// -------------------------------------------------------------------------- 1. la scène en couches
export const V_SPRITE = TETE + `
layout(location=0) in vec2 q; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iVig; layout(location=3) in vec4 iUV; layout(location=4) in vec4 iPar;
uniform vec3 uCam; uniform vec2 uRes; uniform float uPPM; out vec2 uv; out vec2 vq; flat out vec4 par; flat out float num;
void main(){                                   // q : coin de la vignette, origine en haut à gauche
  vec2 px=q*iVig.xy; vec2 s=vec2(iPos.x+(px.x-iVig.z)/uPPM, SE*iPos.y+CE*iPos.z+(iVig.w-px.y)/uPPM);
  uv=iUV.xy+q*iUV.zw; vq=q; par=iPar; num=iPos.w; gl_Position=vec4((uCam.xy+s*uCam.z)/uRes*2.-1.,0.,1.);
}`;
// couleurs : encre, nuit, feu, mélangées couche par couche (alpha prémultiplié)
export const F_COULEURS = TETE + `
in vec2 uv; in vec2 vq; flat in vec4 par; uniform sampler2D tE,tN,tF,tBruit; uniform vec2 uBordSol; uniform vec3 uDisque; uniform float uOpacite;   // disque : pixels par metre (x, y), rayon connu
layout(location=0) out vec4 oE; layout(location=1) out vec4 oN; layout(location=2) out vec4 oF;
void main(){
  vec4 e=texture(tE,uv,-.4), n=texture(tN,uv,-.4); vec3 f=texture(tF,uv,-.4).rgb;
  vec2 b=min(vq,1.-vq)/max(uBordSol,vec2(1e-5)); float k=uBordSol.x>0.?smoothstep(0.,1.,b.x)*smoothstep(0.,1.,b.y):1.;   // le sol se perd dans la feuille
  if(uDisque.z>0.){vec2 m=(vq-.5)*uDisque.xy; float r=length(m)+(texture(tBruit,m*.031).r-.5)*7.+(texture(tBruit,m*.11).g-.5)*3.; k*=smoothstep(uDisque.z+2.2,uDisque.z-2.2,r);}
  k*=uOpacite;
  oE=e*k; oN=n*k; oF=vec4(f*par.x*k,e.a*k);
}`;
// géométrie : hauteur sur 16 bits, normale, numéro du bâtiment. Sans mélange.
export const F_GEO = TETE + `
in vec2 uv; in vec2 vq; flat in vec4 par; flat in float num; uniform sampler2D tE,tG;
layout(location=0) out vec4 oG; layout(location=1) out vec4 oI;
void main(){
  if(texture(tE,uv).a<.5)discard; vec3 g=texture(tG,uv).rgb;
  float v=clamp((g.r*par.y+par.z)/ZC,0.,.9999)*255., h=floor(v); oG=vec4(h/255.,v-h,g.g,g.b); oI=vec4(num/255.,0.,0.,1.);
}`;

// -------------------------------------------------------------------------- 2. l'état de chaque pixel
export const F_ETAT = TETE + OMBRE + `
uniform sampler2D tE,tN,tF,tG,tI,tPar;
uniform vec3 uCam; uniform float uPx;          // caméra ; un pixel en mètres
uniform vec3 uPapier,uEncre,uLune,uReve;
uniform vec4 uDose;                            // hachures du soleil, durée du lavis (h), force de l'aube, crépuscule devant l'ombre
uniform vec2 uGain;                            // clarté de la nuit, force du feu
uniform vec3 uSoleil; uniform float uPasH;
uniform vec4 uAnneau[5]; uniform float uGuide[5];
uniform int uNbC; uniform vec4 uCaseA[${MAX_CASES}],uCaseB[${MAX_CASES}];
uniform vec2 uFant; uniform float uPortee; uniform vec2 uSel;   // ombre fantôme (heure, force) ; ligne de portée ; numéros choisi et visé
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;

float sdCase(vec2 p,float R,float hc,vec2 demi,float coin){
  vec2 q=abs(vec2(ecart(heureDe(p),hc)*TAU/24.*R,length(p)-R))-demi+coin; return length(max(q,0.))+min(max(q.x,q.y),0.)-coin;
}
float numero(ivec2 p){return floor(texelFetch(tI,p,0).r*255.+.5);}
float ligne(float d,float l){return 1.-smoothstep(l,l+1.2*uPx,abs(d));}

// lumière de l'aube, heure par heure : violet, rose, pêche, or, crème, blanc (da/recette-ombre.md, 5)
vec3 aube(float t){
  const vec3 A=vec3(.541,.451,.812),B=vec3(.922,.576,.706),C=vec3(1.,.745,.620),D=vec3(1.,.875,.659),E=vec3(1.,.953,.855);
  return t<.7?mix(A,B,t/.7):t<1.4?mix(B,C,(t-.7)/.7):t<2.3?mix(C,D,(t-1.4)/.9):t<3.6?mix(D,E,(t-2.3)/1.3):mix(E,vec3(1.),min((t-3.6)/2.6,1.));
}

void main(){                                   // couleurs en valeurs d'affichage, comme dans la recette
  ivec2 ip=ivec2(gl_FragCoord.xy);
  vec4 E4=texelFetch(tE,ip,0); vec3 E=E4.rgb, N=texelFetch(tN,ip,0).rgb, F=texelFetch(tF,ip,0).rgb; float connu=E4.a;
  vec4 g=texelFetch(tG,ip,0); float id=numero(ip);
  float z=(floor(g.r*255.+.5)+g.g)/255.*ZC; vec3 n=vec3(g.ba*2.-1.,0.); n.xy*=step(.02,abs(n.xy)); n.z=sqrt(max(0.,1.-dot(n.xy,n.xy)));
  vec2 s=(gl_FragCoord.xy-uCam.xy)/uCam.z; vec3 P=vec3(s.x,(s.y-CE*z)/SE,z);      // position dans le monde
  vec4 A=texelFetch(tPar,ivec2(int(id),0),0), B=texelFetch(tPar,ivec2(int(id),1),0);   // mode, blancheur, éclat, phase | étage, fantôme, ombre attardée, peint en bleu
  if(B.w>0.){float q=dot(N,vec3(.35,.5,.15)); N=mix(N,q*vec3(.55,.78,1.75),.66*B.w);}
  Etat e=etatDe(P); e.ombre=max(e.ombre,B.z); e.bord=max(e.bord,B.z*2.); float t=e.depuis*(1.-B.z), o=e.ombre, T=uT; e.touche*=connu;
  vec4 br=texture(tBruit,P.xy*.055+z*.03);

  // --- plein soleil : le dessin à l'encre ; les faces dos au soleil prennent des hachures qui tournent avec lui
  vec3 jour=mix(E,uPapier,A.y*.86); float lam=dot(n,uSoleil), dos=smoothstep(.12,-.5,lam)*uDose.x*(1.-A.y);
  float tr=abs(fract((s.x+s.y)/uPasH+(br.g-.5)*.35)-.5)*2.; jour=mix(jour,uEncre,smoothstep(1.-dos*.62,1.-dos*.62+.22,tr)*step(.02,dos)*.55);

  // --- à l'ombre : la nuit peinte, plus le feu de ceux qui travaillent, ou la lueur de ceux qui dorment
  float vac=.94+.12*(texture(tBruit,P.xy*.013+vec2(T*.071,T*.053)).g-.5)*2.; vec3 feu=F*uGain.y*(1.-A.y*.9), nuit=N*uGain.x;
  nuit=mix(nuit,vec3(dot(nuit,vec3(.3,.55,.15)))*vec3(1.1,1.15,1.3)+.05,A.y*.7);
  vec3 dodo=vec3(0.); if(A.x>1.5&&A.x<2.5){float k=exp(-pow((z-B.x)/1.25,2.))*(1.-n.z*.75); dodo=uReve*k*(.42+.16*sin(T*1.15+A.w*6.28))*(1.-A.y);}
  float lis=exp(-max(e.bord,0.)*3.2)*o; vec3 noir=nuit*(1.-.30*lis)+feu*vac+dodo;                   // le pigment s'amasse au bord

  // --- derrière l'ombre : la nuit se lève, rose, or, aquarelle pâle, puis plus rien que l'encre
  float tb=t+(br.r-.5)*1.5*smoothstep(.6,2.6,t)+(br.b-.5)*.5*smoothstep(.6,2.6,t), k=e.touche*(1.-A.y*.75);
  vec3 c0=N/uLune; c0=pow(c0/max(max(c0.r,c0.g),max(c0.b,.06)),vec3(.8)); vec3 teinte=mix(vec3(1.),c0,.92*(1.-smoothstep(.6,uDose.y,tb)));
  vec3 J=jour*teinte*mix(vec3(1.),aube(max(tb,0.)),uDose.z)+feu*(1.-smoothstep(.8,2.4,t))*.75;       // les lampes s'attardent
  vec3 c=mix(nuit+feu*vac+dodo,J,smoothstep(.05,1.5,t)); c=mix(jour,c,k);
  // --- devant l'ombre : rien, elle mord le papier net (un crépuscule est possible : dose.crepuscule)
  if(uDose.w>0.){float cr=smoothstep(1.35,0.,e.avant)*step(e.avant,20.); c*=mix(vec3(1.),vec3(.74,.75,.93),cr*cr*uDose.w);}
  c=mix(c,noir,o); c=mix(c,uEncre,.50*o*(1.-o)*4.*smoothstep(1.5,.2,abs(e.bord)));                   // liseré indigo, comme un bord d'aquarelle
  vec3 em=(feu*.9+dodo*.8)*max(o,k*(1.-smoothstep(.5,1.6,t)));

  // --- bâtiment fantôme (en train d'être posé) : un bleu d'architecte, rouge si c'est interdit
  if(B.y>.5){vec3 tf=B.y>1.5?vec3(.80,.30,.24):vec3(.36,.50,.90); float l=dot(E,vec3(.33)); c=mix(tf*.62,mix(uPapier,tf,.38),smoothstep(.15,.85,l)); em=vec3(0.);}
  c*=1.+A.z*.22;

  // --- repères tracés au sol
  if(z<.45&&id<.5){
    vec3 trait=mix(uEncre,uReve,o); float hp=heureDe(P.xy), r=length(P.xy);
    for(int i=0;i<5;i++){ if(uGuide[i]<=0.)continue; vec4 an=uAnneau[i]; float hc=24./an.y*floor(hp/24.*an.y+.5), d=sdCase(P.xy,an.x,hc,an.zw,1.3);
      float ti=step(.42,fract((ecart(hp,hc)*TAU/24.*an.x+r)*.62)); c=mix(c,trait,ligne(d,.05)*uGuide[i]*(.35+.65*ti)); }
    if(uPortee>0.){float tf=tan(radians(uE0-6.*cos(TAU*hp/24.))), dl=r-uSil.w/tf; c=mix(c,trait,ligne(dl,.09)*step(.45,fract(hp*4.))*uPortee); c*=1.-.05*uPortee*smoothstep(0.,1.5,-dl)*(1.-o);}
    if(uFant.y>0.){vec2 df=vec2(-sin(TAU*uFant.x/24.),-cos(TAU*uFant.x/24.)); float a=dot(P.xy,df), tf=tan(radians(uE0-6.*cos(TAU*uFant.x/24.))), d=distSil(vec2(dot(P.xy,vec2(df.y,-df.x)),a*tf)), w=max(fwidth(d),1e-4);
      if(a>0.){c=mix(c,trait,(1.-smoothstep(.8,2.2,abs(d)/w))*uFant.y*.8); c*=1.-.20*uFant.y*step(0.,d)*(1.-o);}}
    for(int i=0;i<uNbC;i++){vec4 a=uCaseA[i],b=uCaseB[i]; float d=sdCase(P.xy,a.x,a.y,a.zw,1.3); vec3 cc=b.rgb; c=mix(c,cc,clamp(ligne(d,.13)*b.a+smoothstep(0.,-.4,d)*b.a*.30,0.,1.));}
  }
  // --- contour du bâtiment choisi ou visé
  if(uSel.x>0.||uSel.y>0.){ int k=max(1,int(.09/uPx+.5)); float m=0.,v=0.; ivec2 mx2=textureSize(tI,0)-1;
    for(int i=0;i<8;i++){float an=float(i)*TAU/8.; float j=numero(clamp(ip+ivec2(round(vec2(cos(an),sin(an))*float(k))),ivec2(0),mx2)); m=max(m,step(abs(j-uSel.x),.5)); v=max(v,step(abs(j-uSel.y),.5));}
    if(id!=uSel.x&&uSel.x>0.)c=mix(c,vec3(.95,.63,.24),m); else if(id!=uSel.y&&uSel.y>0.)c=mix(c,mix(uEncre,uReve,o),v*.8); }
  o0=vec4(clamp(c,0.,1.),1.); o1=vec4(clamp(em,0.,1.),1.);
}`;

// -------------------------------------------------------------------------- figures (porteurs, Blêmes, habitants)
export const V_FIGURE = TETE + `
layout(location=0) in vec2 q; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iVig; layout(location=3) in vec4 iPar;
uniform vec3 uCam; uniform vec2 uRes; out vec2 uv; out vec2 loc; flat out vec3 pied; flat out vec4 par;
void main(){                                   // iPos : x, y, hauteur (m), largeur (m) ; iVig : colonne, ligne, nombre de colonnes, de lignes
  // iPos.z, iPos.w : hauteur et largeur à l'écran, en mètres ; iPar.zw : place des pieds dans la vignette
  vec2 k=vec2(iPar.y>0.?q.x:1.-q.x,q.y); loc=vec2((q.x-(iPar.y>0.?iPar.z:1.-iPar.z))*iPos.w,(iPar.w-q.y)*iPos.z); vec2 s=vec2(iPos.x,SE*iPos.y)+loc; uv=(iVig.xy+vec2(.01)+k*.98)/iVig.zw; pied=vec3(iPos.xy,0.); par=iPar;
  gl_Position=vec4((uCam.xy+s*uCam.z)/uRes*2.-1.,0.,1.);
}`;
export const F_FIGURE = TETE + OMBRE + `
in vec2 uv; in vec2 loc; flat in vec3 pied; flat in vec4 par; uniform sampler2D tE,tN,tG; uniform vec2 uRes;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  vec4 e=texture(tE,uv), n=texture(tN,uv); vec4 g=texelFetch(tG,ivec2(gl_FragCoord.xy),0); float z=(floor(g.r*255.+.5)+g.g)/255.*ZC;
  float zp=max(loc.y,0.)/CE; if(zp+.5<z)discard;                                  // caché par un mur
  Etat t=etatDe(vec3(pied.xy,zp)); vec4 c=mix(e,n,t.ombre)*par.x; if(c.a<.01)discard;
  o0=c; o1=vec4(0.,0.,0.,c.a);
}`;

// -------------------------------------------------------------------------- particules (Rêves, fumée, halos)
export const V_GRAIN = TETE + `
layout(location=0) in vec2 q; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iCol; layout(location=3) in vec4 iPar;
uniform vec3 uCam; uniform vec2 uRes; out vec2 p; flat out vec4 col; flat out vec4 par; out float z;
void main(){ p=q*2.-1.; vec2 l=p*iPos.w*vec2(1.,iPar.z); vec2 s=vec2(iPos.x,SE*iPos.y+CE*iPos.z)+l; z=iPos.z+l.y/CE; col=iCol; par=iPar; gl_Position=vec4((uCam.xy+s*uCam.z)/uRes*2.-1.,0.,1.); }`;
export const F_GRAIN = TETE + `
in vec2 p; flat in vec4 col; flat in vec4 par; in float z; uniform sampler2D tG,tBruit; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){                                   // par : forme, additif, étirement, graine
  float r=length(p); if(r>1.)discard; vec4 g=texelFetch(tG,ivec2(gl_FragCoord.xy),0); float zs=(floor(g.r*255.+.5)+g.g)/255.*ZC;
  float a; if(par.x<.5)a=pow(1.-r,2.2);        // halo
  else if(par.x<1.5){a=pow(1.-r,2.6)*.62+smoothstep(.24,.08,r)*1.2;}                  // Rêve : un cœur net dans une lueur
  else{float f=texture(tBruit,p*.13+par.w).r*.65+texture(tBruit,p*.31-par.w).g*.35; a=smoothstep(1.,.25,r+(f-.5)*1.3)*(.55+f*.6);}   // fumée
  a*=col.a*smoothstep(-.7,.1,z-zs); if(a<.004)discard; o0=vec4(col.rgb*a,a*(1.-par.y)); o1=vec4(col.rgb*a*par.y*.8,0.);
}`;

// -------------------------------------------------------------------------- 3. la feuille
export const F_FLOU = TETE + `in vec2 uv; uniform sampler2D tS; uniform vec2 uPas; out vec4 o; void main(){vec3 c=texture(tS,uv).rgb*.227;c+=(texture(tS,uv+uPas*1.385).rgb+texture(tS,uv-uPas*1.385).rgb)*.3162;c+=(texture(tS,uv+uPas*3.231).rgb+texture(tS,uv-uPas*3.231).rgb)*.0703;o=vec4(c,1.);}`;
export const F_FEUILLE = TETE + `
in vec2 uv; uniform sampler2D tS,tH1,tH2,tPapier; uniform vec2 uRes; uniform float uDpr; uniform vec3 uGrain; out vec4 o;   // uGrain : jour, nuit, vignette
void main(){
  vec3 c=texture(tS,uv).rgb; vec3 h1=texture(tH1,uv).rgb,h2=texture(tH2,uv).rgb; c=ecr(lin(c)+h1*h1*.55+h2*h2*.75);
  vec3 p=texture(tPapier,uv*uRes/(512.*uDpr)).rgb; float l=dot(c,vec3(.3,.55,.15)), cl=smoothstep(.10,.75,l);
  float gr=(p.r-.5)*1.1+(p.g-.5)*.9; c*=1.+gr*mix(uGrain.y,uGrain.x,cl); c*=1.+(p.b-.5)*.045*cl;
  vec2 v=(uv-.5)*vec2(1.,.9); c*=1.-smoothstep(.10,.55,dot(v,v))*uGrain.z*.5; o=vec4(c,1.);
}`;
