/* =====================================================================
   Particol · OMR (recoñecemento óptico de partituras) no propio navegador.
   Sen servidores: a imaxe nunca sae do dispositivo.
   Entrada: imaxe en grises {w,h,data:Uint8Array (0 negro … 255 branco)}.
   Saída: estrutura (pentagramas, sistemas, compases) e eventos (notas, silencios)
   con marcas de dúbida para revisar.
   Funciona tamén en Node (probas): module.exports = OMR.
   ===================================================================== */
(function(root){
'use strict';
const OMR = {};

/* ---------- utilidades de imaxe ---------- */
function integral(src, w, h){ // src: Uint8 0/1 ou grises
  const I=new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){ let row=0; for(let x=0;x<w;x++){ row+=src[y*w+x]; I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+row; } }
  return I; }
function boxSum(I, w, x0,y0,x1,y1){ // [x0,x1) × [y0,y1)
  const W=w+1; return I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0]; }

/* escala bilineal dunha imaxe en grises */
function resample(g, f){
  const w=Math.round(g.w*f), h=Math.round(g.h*f), out=new Uint8Array(w*h), s=g.data, W=g.w;
  for(let y=0;y<h;y++){ const sy=Math.min(g.h-1.001,(y+.5)/f-.5), y0=Math.max(0,Math.floor(sy)), fy=Math.max(0,sy-y0);
    for(let x=0;x<w;x++){ const sx=Math.min(g.w-1.001,(x+.5)/f-.5), x0=Math.max(0,Math.floor(sx)), fx=Math.max(0,sx-x0), i=y0*W+x0;
      const a=s[i], b=s[i+1]??a, c=s[i+W]??a, d=s[i+W+1]??a;   /* ?? e non ||: o negro puro (0) é un valor válido */
      out[y*w+x]=(a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy; } }
  return {w,h,data:out}; }

/* xiro (graos) cun fondo branco */
function rotate(g, deg){
  if(Math.abs(deg)<0.03) return g;
  const a=deg*Math.PI/180, c=Math.cos(a), s=Math.sin(a), w=g.w, h=g.h, cx=w/2, cy=h/2, out=new Uint8Array(w*h).fill(255);
  const d=g.data;   /* bilineal: o veciño máis próximo deixaba as liñas en escaleira (dentes que non se borraban) */
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const dx=x-cx, dy=y-cy, fx=cx+dx*c-dy*s, fy=cy+dx*s+dy*c, x0=Math.floor(fx), y0=Math.floor(fy);
    if(x0<0||y0<0||x0>=w-1||y0>=h-1) continue; const ax=fx-x0, ay=fy-y0, i=y0*w+x0;
    out[y*w+x]=(d[i]*(1-ax)+d[i+1]*ax)*(1-ay)+(d[i+w]*(1-ax)+d[i+w+1]*ax)*ay; }
  return {w,h,data:out}; }

/* binarización adaptativa (Bradley): resiste luz desigual das fotos */
function binarize(g){
  const {w,h,data}=g, I=integral(data,w,h), r=Math.max(8,Math.round(Math.min(w,h)/40)), out=new Uint8Array(w*h);
  let hist=new Array(256).fill(0); for(let i=0;i<data.length;i+=7) hist[data[i]]++;
  // Otsu como teito: nada máis claro ca o fondo global conta como tinta
  let tot=0,sum=0; hist.forEach((c,i)=>{ tot+=c; sum+=i*c; }); let sB=0,wB=0,best=0,thr=128;
  for(let i=0;i<256;i++){ wB+=hist[i]; if(!wB) continue; const wF=tot-wB; if(!wF) break; sB+=i*hist[i]; const mB=sB/wB, mF=(sum-sB)/wF, v=wB*wF*(mB-mF)*(mB-mF); if(v>best){ best=v; thr=i; } }
  const cap=Math.min(235, thr+40);
  const HR=3;
  for(let y=0;y<h;y++){ const y0=Math.max(0,y-r), y1=Math.min(h,y+r+1);
    for(let x=0;x<w;x++){ const x0=Math.max(0,x-r), x1=Math.min(w,x+r+1), n=(x1-x0)*(y1-y0), m=boxSum(I,w,x0,y0,x1,y1)/n, v=data[y*w+x];
      out[y*w+x] = (v < m*0.88 && v < cap) ? 1 : 0; } }
  /* liñas de pentagrama grises ou desenfocadas (fotos): media horizontal (o ruído desaparece, a liña non), val máis
     escuro ca o papel de enriba e de embaixo, e só tramos horizontais longos, para non engordar o resto dos símbolos */
  const hs=new Uint8Array(w*h);
  for(let y=0;y<h;y++){ const o=y*w; let acc=0; for(let x=0;x<Math.min(w,HR);x++) acc+=data[o+x];
    for(let x=0;x<w;x++){ if(x+HR<w) acc+=data[o+x+HR]; if(x-HR-1>=0) acc-=data[o+x-HR-1]; hs[o+x]=0.5+acc/(Math.min(w-1,x+HR)-Math.max(0,x-HR)+1); } }
  const T=8, TF=.07, minRun=Math.max(16,Math.round(Math.min(w,h)/70)), row=new Uint8Array(w), mk=new Uint8Array(w*h);
  for(let y=5;y<h-5;y++){ const o=y*w;
    for(let x=0;x<w;x++){ const v=hs[o+x];
      const up=Math.max(hs[o-2*w+x],hs[o-3*w+x],hs[o-4*w+x],hs[o-5*w+x]), dn=Math.max(hs[o+2*w+x],hs[o+3*w+x],hs[o+4*w+x],hs[o+5*w+x]);
      const t=Math.max(T,Math.min(up,dn)*TF); row[x]=(v<up-t && v<dn-t)?1:0; }   /* contraste proporcional á luz */
    for(let x=0;x<w;){ if(!row[x]){ x++; continue; } let e=x; while(e<w&&row[e]) e++; if(e-x>=minRun) for(let k=x;k<e;k++) mk[o+k]=1; x=e; } }
  let nm=0,n2=0; for(let i=w*3;i<w*(h-3);i++) if(mk[i]){ nm++; if(!(out[i-w]||out[i]||out[i+w]||out[i-2*w]||out[i+2*w])){ mk[i]=2; n2++; } }   /* 2: alí a liña non se vía */
  if(n2>nm*.15) for(let i=0;i<w*h;i++) if(mk[i]===2) out[i]=1;   /* só se faltan moitas liñas (papel ben impreso: sen cambios) */
  out.lines=mk;   /* indicios de liña, para medir onde empeza e acaba cada pentagrama */
  return out; }

/* ángulo de inclinación: o que fai máis nítida a proxección horizontal (liñas do pentagrama) */
function skewAngle(b, w, h){
  const pts=[]; const st=Math.max(1,Math.round(Math.sqrt(w*h/250000)));
  for(let y=0;y<h;y++){ const o=y*w; for(let x=3+(y*7)%st;x<w-3;x+=st) if(b[o+x]&&b[o+x-1]&&b[o+x+1]&&b[o+x-2]&&b[o+x+2]&&b[o+x-3]&&b[o+x+3]) pts.push(x,y); }   /* só trazos horizontais (liñas do pentagrama), non ruído */   /* todas as filas: mostrar só unhas filas favorecía sempre o 0° */
  const score=deg=>{ const t=Math.tan(deg*Math.PI/180), H=new Float64Array(h+w); for(let i=0;i<pts.length;i+=2){ const yy=Math.round(pts[i+1]-(pts[i]-w/2)*t); if(yy>=0&&yy<h) H[yy]++; }
    let s=0; for(let i=0;i<h;i++) s+=H[i]*H[i]; return s; };
  let best=0, bs=-1; for(let a=-8;a<=8;a+=.4){ const s=score(a); if(s>bs){ bs=s; best=a; } }
  let b2=best; for(let a=best-.4;a<=best+.4;a+=.05){ const s=score(a); if(s>bs){ bs=s; b2=a; } }
  return b2; }

/* grosor de liña e espazo entre liñas, polas secuencias verticais máis frecuentes */
function staffMetrics(b, w, h){
  const blk=new Array(64).fill(0), pair=new Array(160).fill(0); const st=Math.max(1,Math.round(w/400));
  for(let x=0;x<w;x+=st){ let y=0; let prevB=-1;
    while(y<h){ const v=b[y*w+x]; let n=0; while(y<h && b[y*w+x]===v){ n++; y++; }
      if(v){ if(n<64) blk[n]++; prevB=n; } else if(prevB>0){ const t=prevB+n; if(t<160) pair[t]++; prevB=-1; } } }
  let lt=1; for(let i=1;i<64;i++) if(blk[i]>blk[lt]) lt=i;
  let d=lt+3; for(let i=lt+3;i<160;i++) if(pair[i]>pair[d]) d=i;
  // afinar d coa media ponderada arredor do pico
  let s=0,c=0; for(let i=d-2;i<=d+2;i++){ s+=i*pair[i]; c+=pair[i]; } return {lt, d: c? s/c : d}; }


/* ---------- páxina curvada e perspectiva ----------
   Segue cada pentagrama en franxas verticais estreitas (cada liña é unha curva y(x)) e estira a imaxe só en vertical,
   columna a columna, para que as cinco liñas queden rectas e co mesmo espazo. Se xa están rectas, non fai nada. */
function traceStaves(b, w, h, lt, d){
  const SW=Math.max(24,Math.round(d*3)), half=SW>>1, TS=[-.16,-.12,-.08,-.04,0,.04,.08,.12,.16];
  const at=(x,y)=>{ const yi=Math.round(y); return yi>0&&yi<h-1 && (b[yi*w+x]||b[(yi-1)*w+x]||b[(yi+1)*w+x]) ? 1 : 0; };
  /* fracción de tinta de cada liña do pentagrama na franxa de centro xc (top, espazo s, pendente t) */
  const fit=(xc,top,s,t)=>{ const x0=Math.max(0,xc-half), x1=Math.min(w,xc+half); let mn=1, sum=0, gap=0;
    for(let i=0;i<5;i++){ let n=0, g=0; for(let x=x0;x<x1;x++){ const y=top+i*s+(x-xc)*t; n+=at(x,y); if(i<4){ const yg=Math.round(y+s/2); if(yg>0&&yg<h&&b[yg*w+x]) g++; } }
      n/=(x1-x0); g/=(x1-x0); mn=Math.min(mn,n); sum+=n; gap+=g; }
    return {mn, sc:sum/5-gap/4*.5}; };
  const seed=xc=>{ const x0=Math.max(0,xc-half), x1=Math.min(w,xc+half), C=[];
    TS.forEach(t=>{ const p=new Float32Array(h); for(let y=0;y<h;y++){ let n=0; for(let x=x0;x<x1;x+=2){ const yy=Math.round(y+(x-xc)*t); if(yy>=0&&yy<h&&b[yy*w+x]) n++; } p[y]=n/((x1-x0)/2); }
      const pm=y=>{ const a=Math.round(y); return a<1||a>=h-1?0:Math.max(p[a-1],p[a],p[a+1]); };
      for(let y=1;y<h-d*5;y++){ if(p[y]<.5 && pm(y)<.5) continue;
        for(let s=d*.82;s<=d*1.22;s+=d*.04){ let mn=1, sum=0, gap=0; for(let i=0;i<5;i++){ const v=pm(y+i*s); mn=Math.min(mn,v); sum+=v; if(i<4) gap+=p[Math.round(y+(i+.5)*s)]; }
          if(mn<.5) continue; const sc=sum/5-gap/4*.5; if(sc>.35) C.push({top:y,s,t,sc}); } } });
    C.sort((a,b)=>b.sc-a.sc); const out=[]; C.forEach(c=>{ if(!out.some(o=>Math.abs(o.top-c.top)<o.s*5)) out.push(c); }); return out; };
  const step=SW, cols=[]; for(let x=half;x<w-half;x+=step) cols.push(x);
  const staves=[];
  const track=(k0,c)=>{ const P=new Map(); P.set(k0,{top:c.top,s:c.s,t:c.t});
    for(const dir of [1,-1]){ let prev={top:c.top,s:c.s,t:c.t}, miss=0;
      for(let k=k0+dir;k>=0&&k<cols.length;k+=dir){ const dx=cols[k]-cols[k-dir], pred=prev.top+dx*prev.t; let best=null;
        for(let dy=-d*.6;dy<=d*.6;dy+=1) for(const fs of [.97,1,1.03]) for(const dt of [-.03,0,.03]){ const s=prev.s*fs, t=prev.t+dt; if(Math.abs(t)>.25) continue;
          const f=fit(cols[k],pred+dy,s,t); if(f.mn>=.45 && (!best||f.sc>best.sc)) best={top:pred+dy,s,t,sc:f.sc}; }
        if(!best){ if(++miss>1) break; prev={...prev, top:pred}; continue; }
        miss=0; best.t=(best.top-prev.top)/dx*.5+best.t*.5; P.set(k,best); prev=best; } }
    return P; };
  for(const u of [.5,.3,.7,.15,.85]){ const k0=Math.min(cols.length-1,Math.round(u*(cols.length-1)));
    seed(cols[k0]).forEach(c=>{ if(staves.some(S=>{ const q=S.get(k0); return q ? Math.abs(q.top-c.top)<q.s*4 : false; })) return;
      const P=track(k0,c); if(P.size>=Math.max(3,cols.length*.15)) staves.push(P); }); }
  return {cols, staves: staves.map(P=>[...P.entries()].sort((a,b)=>a[0]-b[0]).map(([k,q])=>({x:cols[k],top:q.top,s:q.s})))
    .filter(L=>L.length).sort((a,b)=>a[Math.floor(a.length/2)].top-b[Math.floor(b.length/2)].top)}; }


/* inclinación dos trazos verticais (plicas, barras) despois de endereitar en vertical unha páxina curvada:
   o xiro medido coas liñas curvas pode non ser o da foto; corríxese cun cizallamento horizontal */
function verticalShear(b, w, h){
  const pts=[]; const st=Math.max(1,Math.round(Math.sqrt(w*h/250000)));
  for(let x=0;x<w;x++){ for(let y=4+(x*7)%st;y<h-4;y+=st){ const o=y*w+x; if(b[o]&&b[o-w]&&b[o+w]&&b[o-2*w]&&b[o+2*w]&&b[o-3*w]&&b[o+3*w]&&b[o-4*w]&&b[o+4*w]) pts.push(x,y); } }
  const score=deg=>{ const t=Math.tan(deg*Math.PI/180), H=new Float64Array(w*2); for(let i=0;i<pts.length;i+=2){ const xx=Math.round(pts[i]-(pts[i+1]-h/2)*t)+(w>>1); if(xx>=0&&xx<2*w) H[xx]++; }
    let s=0; for(let i=0;i<H.length;i++) s+=H[i]*H[i]; return s; };
  let best=0, bs=score(0); for(let a=-5;a<=5;a+=.25){ const s=score(a); if(s>bs*1.0001){ bs=s; best=a; } }
  let b2=best; for(let a=best-.25;a<=best+.25;a+=.05){ const s=score(a); if(s>bs*1.0001){ bs=s; b2=a; } }
  return b2; }
function shearX(g, deg){
  const t=Math.tan(deg*Math.PI/180), {w,h}=g, out=new Uint8Array(w*h).fill(255), d=g.data;
  for(let y=0;y<h;y++){ const off=(y-h/2)*t, o=y*w; for(let x=0;x<w;x++){ const sx=x+off, x0=Math.floor(sx); if(x0<0||x0>=w-1) continue; const f=sx-x0; out[o+x]=d[o+x0]*(1-f)+d[o+x0+1]*f; } }
  return {w,h,data:out}; }

function dewarp(g, b, lt, d, k){
  const {w,h}=g, T=traceStaves(b,w,h,lt,d); if(!T.staves.length) return null;
  /* curva suave de cada pentagrama (polinomio de grao ≤3 por mínimos cadrados, descartando os puntos que se afastan:
     unha barra de unión ou unha liña adicional poden enganar unha franxa); constante fóra dos extremos */
  const polyfit=(X,Y,deg)=>{ const n=deg+1, M=Array.from({length:n},()=>new Float64Array(n+1));
    X.forEach((x,i)=>{ const p=[1]; for(let k=1;k<n;k++) p.push(p[k-1]*x); for(let r=0;r<n;r++){ for(let c=0;c<n;c++) M[r][c]+=p[r]*p[c]; M[r][n]+=p[r]*Y[i]; } });
    for(let c=0;c<n;c++){ let pv=c; for(let r=c+1;r<n;r++) if(Math.abs(M[r][c])>Math.abs(M[pv][c])) pv=r; [M[c],M[pv]]=[M[pv],M[c]]; if(Math.abs(M[c][c])<1e-12) return null;
      for(let r=0;r<n;r++) if(r!==c){ const f=M[r][c]/M[c][c]; for(let k=c;k<=n;k++) M[r][k]-=f*M[c][k]; } }
    const co=M.map((r,i)=>r[n]/r[i]); return x=>{ let v=0, p=1; for(const c of co){ v+=c*p; p*=x; } return v; }; };
  let dev=0;
  /* 0.50: o mesmo pentagrama seguido en dous anacos (oco nas liñas dunha foto): xuntalos; se non, o segundo colocábase debaixo do primeiro e o pentagrama saía duplicado */
  let TS=T.staves;
  if(!OMR._noWarpMerge){ const med=L=>{ const a=L.map(q=>q.top).sort((x,y)=>x-y); return a[a.length>>1]; };
    TS=TS.map(L=>L.slice().sort((a,b)=>a.x-b.x)).sort((a,b)=>med(a)-med(b)); const out=[];
    TS.forEach(L=>{ const P=out[out.length-1]; if(P && Math.abs(med(P)-med(L))<d*.6){ P.push(...L); P.sort((a,b)=>a.x-b.x); } else out.push(L); }); TS=out; }
  const C=TS.map(L=>{ let pts=L.slice(); const u=x=>(x-w/2)/w;
    let fT=null, fS=null;
    for(let it=0;it<3;it++){ const deg=Math.min(3,pts.length-1); fT=polyfit(pts.map(q=>u(q.x)),pts.map(q=>q.top),deg); fS=polyfit(pts.map(q=>u(q.x)),pts.map(q=>q.s),Math.min(1,deg));
      if(!fT||!fS) return null; const keep=pts.filter(q=>Math.abs(fT(u(q.x))-q.top)<=Math.max(2,d*.25) && Math.abs(fS(u(q.x))-q.s)<=d*.08);
      if(keep.length===pts.length || keep.length<4) break; pts=keep; }
    const xa=pts[0].x, xz=pts[pts.length-1].x, top=new Float32Array(w), sp=new Float32Array(w);
    for(let x=0;x<w;x++){ const xx=u(Math.max(xa,Math.min(xz,x))); top[x]=fT(xx); sp[x]=fS(xx); }
    let mn=1e9, mx=-1e9; for(let x=xa;x<=xz;x++){ mn=Math.min(mn,top[x]); mx=Math.max(mx,top[x]); }
    const xm=Math.round((xa+xz)/2), S=sp[xm];
    dev=Math.max(dev, mx-mn, Math.abs(sp[xa]-sp[xz])*4);
    return {top, sp, T:top[xm], S, xa, xz, n:pts.length, n0:L.length}; }).filter(Boolean);
  if(OMR._dbgWarp) OMR._dbgWarp(C,T,w);
  if(!C.length) return null;
  if(dev<Math.max(4,d*.4)) return null;   /* liñas xa rectas (escaneados, PDF) ou case: non tocar */
  /* destinos sen solaparse: cada pentagrama mantén a súa altura media e o seu espazo típico */
  for(let i=1;i<C.length;i++){ const P=C[i-1]; if(C[i].T<P.T+P.S*4+d) C[i].T=P.T+P.S*4+d; }
  const out=new Uint8Array(w*h), src=g.data, ys=[], Ys=[], kout=k? new Uint8Array(w*h) : null, ks=k? k.data : null;
  for(let x=0;x<w;x++){ ys.length=0; Ys.length=0;
    C.forEach(c=>{ ys.push(c.top[x], c.top[x]+4*c.sp[x]); Ys.push(c.T, c.T+4*c.S); });
    let k=0;
    for(let Y=0;Y<h;Y++){ while(k<Ys.length-1 && Ys[k+1]<=Y) k++;
      let y; if(Y<=Ys[0]) y=Y+ys[0]-Ys[0]; else if(Y>=Ys[Ys.length-1]) y=Y+ys[ys.length-1]-Ys[Ys.length-1];
      else { const f=(Y-Ys[k])/(Ys[k+1]-Ys[k]||1); y=ys[k]+(ys[k+1]-ys[k])*f; }
      const y0=Math.floor(y), fy=y-y0; let v=255;
      if(y0>=0 && y0<h-1) v=src[y0*w+x]*(1-fy)+src[(y0+1)*w+x]*fy; else if(y0===h-1) v=src[y0*w+x];
      out[Y*w+x]=v;
      if(kout){ let kv=255; if(y0>=0 && y0<h-1) kv=ks[y0*w+x]*(1-fy)+ks[(y0+1)*w+x]*fy; else if(y0===h-1) kv=ks[y0*w+x]; kout[Y*w+x]=kv; } } }
  return {g:{w,h,data:out}, k:kout?{w,h,data:kout}:null, dev, staves:C.length}; }

/* ---------- pentagramas ---------- */
/* 0.50: unha liña desprazada (unha barra de unión pegada á liña move o seu centro): se as outras catro están ben aliñadas e esta se separa, vai á súa posición */
function fitLines(Y){ Y=Y.slice(); if(OMR._noLineFit) return Y;
  for(let q=0;q<5;q++){ const K=[0,1,2,3,4].filter(k=>k!==q), mk=K.reduce((a,k)=>a+k,0)/4, my=K.reduce((a,k)=>a+Y[k],0)/4;
    const bb=K.reduce((a,k)=>a+(k-mk)*(Y[k]-my),0)/K.reduce((a,k)=>a+(k-mk)**2,0), f=k=>my+bb*(k-mk);
    if(K.every(k=>Math.abs(Y[k]-f(k))<1) && Math.abs(Y[q]-f(q))>Math.max(1.5,bb*.12)){ Y[q]=f(q); break; } }
  return Y; }
function findStaves(b, w, h, lt, d){
  const proj=new Float64Array(h); for(let y=0;y<h;y++){ let s=0; const o=y*w; for(let x=0;x<w;x++) s+=b[o+x]; proj[y]=s; }
  // liñas: picos de proxección con comprimento > 25 % do ancho
  const lines=[]; const thr=w*0.22;
  for(let y=0;y<h;y++){ if(proj[y]<thr) continue; let y1=y; while(y1+1<h && proj[y1+1]>=thr) y1++;
    /* 0.50: unha franxa moi grosa é unha liña con barras de unión pegadas (fotos): só a fila máis chea e as veciñas igual de cheas */
    let ya=y, yb=y1; if(!OMR._noLineFit && y1-y+1>Math.max(5,lt*3)){ let km=y; for(let k=y;k<=y1;k++) if(proj[k]>proj[km]) km=k; ya=yb=km; while(ya>y && proj[ya-1]>=proj[km]*.7) ya--; while(yb<y1 && proj[yb+1]>=proj[km]*.7) yb++; }
    let s=0,c=0; for(let k=ya;k<=yb;k++){ s+=k*proj[k]; c+=proj[k]; } lines.push({y:s/c, th:yb-ya+1, m:c/(yb-ya+1), c}); y=y1; }
  const staves=[]; if(OMR._dbgLines) OMR._dbgLines(lines);
  /* 1.º as cinco seguidas e regulares (o caso normal) */
  const used=new Set();
  for(let i=0;i+4<lines.length;){
    const L=lines.slice(i,i+5), gaps=L.slice(1).map((l,k)=>l.y-L[k].y), gm=gaps.reduce((a,b)=>a+b)/4;
    if(gaps.every(g=>Math.abs(g-gm)<Math.max(2,gm*.25)) && Math.abs(gm-d)<d*.35){
      /* seis liñas regulares: se a primeira é moito máis débil ca a sexta, é unha fila de liñas adicionais (moitas notas agudas co seu guión) e o pentagrama empeza na seguinte */
      const n6=lines[i+5]; if(n6 && Math.abs(n6.y-L[4].y-gm)<Math.max(2,gm*.25) && (L[0].c<n6.c*.5 || (!OMR._noLineFit && L[0].m<n6.m*.4 && L[1].m>=n6.m*.6))){ i++; continue; }   /* 0.50: ou unha fila de barras de unión (ancha pero pouco escura por fila) */
      { const Y=fitLines(L.map(l=>l.y)); staves.push({lines:Y, sp: Y.some((v,k)=>v!==L[k].y)? (Y[4]-Y[0])/4 : gm}); } i+=5; continue; }
    /* cadea saltando liñas falsas no medio (unha barra de unión ou moita tinta nunha fila) */
    const chain=i0=>{ const C=[i0]; for(let k=0;k<4;k++){ const y=lines[C[C.length-1]].y; let bj=-1, be=1e9;
        for(let j=C[C.length-1]+1;j<lines.length && lines[j].y<y+d*1.5;j++){ const e=Math.abs(lines[j].y-y-d); if(e<be){ be=e; bj=j; } }
        if(bj<0 || be>Math.max(2,d*.2)) return null; C.push(bj); } return C; };
    const minM=C=>Math.min(...C.map(j=>lines[j].m));
    let C=chain(i); if(C){ const C2=chain(C[1]); if(C2 && minM(C2)>minM(C)) C=C2; }   /* unha liña falsa xusto por riba: quedar coas cinco máis fortes */
    if(C){ const Y=fitLines(C.map(j=>lines[j].y));
      staves.push({lines:Y, sp:(Y[4]-Y[0])/4}); i=C[4]+1; } else i++; }
  /* 0.53: catro liñas regulares cun oco de dous espazos (fotos de lonxe: unha liña interior esvaída non chega ao limiar) → a que falta,
     se na súa altura hai polo menos un 30 % do ancho de tinta (con liñas grises ou entrecortadas) */
  if(!OMR._noLine4){ const inS=y=>staves.some(S=>y>S.lines[0]-d*1.5 && y<S.lines[4]+d*1.5), tol=Math.max(2,d*.2);
    for(let i=0;i+3<lines.length;i++){ const L=lines.slice(i,i+4); if(L.some(l=>inS(l.y))) continue;
      const g=L.slice(1).map((l,k)=>l.y-L[k].y), gm=(L[3].y-L[0].y)/4; if(Math.abs(gm-d)>d*.35) continue;
      const k2=g.findIndex(v=>Math.abs(v-2*gm)<tol); if(k2<0 || g.some((v,k)=>k!==k2 && Math.abs(v-gm)>tol)) continue;
      const ym=(L[k2].y+L[k2+1].y)/2, mm=Math.min(...L.map(l=>l.m)); let best=0;
      for(let y=Math.round(ym-tol);y<=Math.round(ym+tol);y++) if(y>=0&&y<h) best=Math.max(best,proj[y]);
      if(best<w*.1 || mm<w*.35) continue;   /* as catro, enteiras (non filas de liñas adicionais) */
      const Y=L.map(l=>l.y); Y.splice(k2+1,0,ym); const Yf=fitLines(Y); staves.push({lines:Yf, sp:(Yf[4]-Yf[0])/4}); i+=3; }
    staves.sort((a,c)=>a.lines[0]-c.lines[0]); }
  /* 2.º pentagramas curtos (último sistema dun só compás, coda): liñas máis curtas (≥ 10 % do ancho) fóra dos xa atopados,
     cinco seguidas e regulares co mesmo espazo ca os outros, e finas (o texto non) */
  if(staves.length){ const spm=staves.map(S=>S.sp).sort((a,c)=>a-c)[staves.length>>1], free=y=>!staves.some(S=>y>S.lines[0]-spm*1.5 && y<S.lines[4]+spm*1.5), L2=[], t2=w*.1;
    for(let y=0;y<h;y++){ if(proj[y]<t2 || !free(y)) continue; let y1=y; while(y1+1<h && proj[y1+1]>=t2 && free(y1+1)) y1++;
      let ya=y, yb=y1; if(!OMR._noLine4 && y1-y+1>Math.max(3,lt*2.5)){ let km=y; for(let k=y;k<=y1;k++) if(proj[k]>proj[km]) km=k; ya=yb=km; while(ya>y && proj[ya-1]>=proj[km]*.7) ya--; while(yb<y1 && proj[yb+1]>=proj[km]*.7) yb++; }   /* 0.53: liña con barra de unión pegada, como en 1.º */
      let s=0,c=0; for(let k=ya;k<=yb;k++){ s+=k*proj[k]; c+=proj[k]; } if(yb-ya+1<=Math.max(3,lt*2.5)) L2.push(s/c); y=y1; }
    for(let i=0;i+4<L2.length;){ const L=L2.slice(i,i+5), gaps=L.slice(1).map((l,k)=>l-L[k]);
      if(gaps.every(g=>Math.abs(g-spm)<Math.max(1.5,spm*.15))){ { const Y=fitLines(L); staves.push({lines:Y, sp:(Y[4]-Y[0])/4, short:1}); } i+=5; } else i++; }
    staves.sort((a,c)=>a.lines[0]-c.lines[0]); }
  // extensión horizontal de cada pentagrama
  staves.forEach(S=>{ const ys=S.lines.map(Math.round), on=new Uint8Array(w);
    const L=b.lines||b, onB=new Uint8Array(w);   /* cos indicios de liña (grises ou entrecortadas) para os ocos; os extremos, só coa tinta */
    /* 0.50: as cinco liñas xuntas poden ir algo máis arriba ou abaixo nun extremo (foto con xiro residual): próbase un desprazamento común de ±2 px */
    const OFF=OMR._noLineOff? [0] : [0,-2,2];
    const onB0=new Uint8Array(w);
    for(let x=0;x<w;x++){ for(const o of OFF){ let k=0,kb=0; ys.forEach(y0=>{ const y=y0+o, i=y*w+x, ib=b[i]||b[i-w]||b[i+w]; if(ib) kb++; if(ib||L[i]||L[i-w]||L[i+w]) k++; }); if(k>=4) on[x]=1; if(kb>=4){ onB[x]=1; if(!o) onB0[x]=1; } if(on[x]&&onB[x]) break; } }
    if(OMR._dbgExt) OMR._dbgExt(S,on,onB,d);
    let best=[0,0], cur=null, gap=0;
    for(let x=0;x<w;x++){ if(on[x]){ if(!cur) cur=[x,x]; cur[1]=x; gap=0; } else if(cur){ if(++gap>d*(OMR._noLineOff||OMR._gap2?2:4)){ if(cur[1]-cur[0]>best[1]-best[0]) best=cur; cur=null; gap=0; }   /* 0.51: nas fotos as liñas esvaídas deixan ocos de ata 4 espazos */ } }
    if(cur && cur[1]-cur[0]>best[1]-best[0]) best=cur;
    while(best[0]<best[1] && !onB[best[0]]) best[0]++; while(best[1]>best[0] && !onB[best[1]]) best[1]--;
    for(let k=0;k<2 && !onB0[best[0]] && onB0[best[0]+1+k];k++) best[0]++;   /* o extremo, coa posición sen desprazar se está a 1–2 px */
    for(let k=0;k<2 && !onB0[best[1]] && onB0[best[1]-1-k];k++) best[1]--;
    S.x0=best[0]; S.x1=best[1]; S.top=S.lines[0]; S.bot=S.lines[4]; });
  const long=staves.filter(S=>S.x1-S.x0>w*.25), spL=long.length? long.map(S=>S.sp).sort((a,c)=>a-c)[long.length>>1] : 0;
  return staves.filter(S=>S.x1-S.x0>w*.25 || (spL && S.x1-S.x0>w*.12 && Math.abs(S.sp-spL)<spL*.15)).map(S=>{ delete S.short; return S; }); }

/* borrar as liñas do pentagrama (e liñas adicionais) onde non hai símbolo que as cruce */
function removeLines(b, w, h, staves, lt){
  const s=b.slice(), half=Math.max(1,Math.ceil(lt/2)+1);
  staves.forEach(S=>{ const sp=S.sp; const ys=[]; for(let k=-5;k<=9;k++) ys.push(S.top+k*sp);
    ys.forEach((yc,k)=>{ const ledger = yc<S.top-1 || yc>S.bot+1;
      for(let x=Math.max(0,S.x0-2);x<=Math.min(w-1,S.x1+2);x++){
        const y0=Math.round(yc)-half, y1=Math.round(yc)+half; if(y0<1||y1>=h-1) continue;
        // percorrer o tramo negro que contén a liña nesta columna
        let a=-1, z=-1; for(let y=y0;y<=y1;y++) if(b[y*w+x]){ if(a<0) a=y; z=y; }
        if(a<0) continue;
        let top=a; while(top>0 && b[(top-1)*w+x]) top--; let bot=z; while(bot<h-1 && b[(bot+1)*w+x]) bot++;
        if(bot-top+1 <= lt+2 + (ledger?1:0)) for(let y=top;y<=bot;y++) s[y*w+x]=0; } }); });
  return s; }

/* compoñentes conexas (8-viciñanza) dentro dun rectángulo */
function components(s, w, h, rx0, ry0, rx1, ry1, minArea, wantLab){
  rx0=Math.max(0,rx0|0); ry0=Math.max(0,ry0|0); rx1=Math.max(rx0,Math.min(w,rx1|0)); ry1=Math.max(ry0,Math.min(h,ry1|0));
  const W=rx1-rx0, H=ry1-ry0, lab=new Int32Array(W*H), out=[]; const st=[];
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ if(!s[(y+ry0)*w+x+rx0] || lab[y*W+x]) continue;
    const id=out.length+1; let n=0, x0=x,x1=x,y0=y,y1=y; st.push(x,y); lab[y*W+x]=id;
    while(st.length){ const cy=st.pop(), cx=st.pop(); n++; if(cx<x0)x0=cx; if(cx>x1)x1=cx; if(cy<y0)y0=cy; if(cy>y1)y1=cy;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const nx=cx+dx, ny=cy+dy; if(nx<0||ny<0||nx>=W||ny>=H) continue;
        const k=ny*W+nx; if(!lab[k] && s[(ny+ry0)*w+nx+rx0]){ lab[k]=id; st.push(nx,ny); } } }
    out.push({id, n, x0:x0+rx0, x1:x1+rx0, y0:y0+ry0, y1:y1+ry0}); }
  const res=out.filter(c=>c.n>=(minArea||1)); if(wantLab){ res.lab=lab; res.W=W; } return res; }

/* ligaduras (de unión e de expresión) e reguladores: trazos finos e longos. Bórranse antes de ler as notas
   (o extremo dunha ligadura pegado á cabeza pecha un oco e parece unha branca) e gárdanse para marcar as ligaduras de unión */
function removeArcs(s, w, h, staves){
  if(!staves.length) return {s, arcs:[]};
  const sp=staves.reduce((a,S)=>a+S.sp,0)/staves.length, T=Math.max(2, Math.round(sp*.34));
  const thin=new Uint8Array(w*h);
  for(let x=0;x<w;x++){ let y=0; while(y<h){ if(!s[y*w+x]){ y++; continue; } let y1=y; while(y1+1<h && s[(y1+1)*w+x]) y1++; if(y1-y+1<=T) for(let k=y;k<=y1;k++) thin[k*w+x]=1; y=y1+1; } }
  const cs=components(thin,w,h,0,0,w,h,Math.round(sp*1.5),true), lab=cs.lab, kill=new Set(), arcs=[];
  const xh=staves.map(S=>S.x0+sp*4);
  cs.forEach(c=>{ const cw=c.x1-c.x0+1, ch=c.y1-c.y0+1; if(cw<sp*1.8 || ch>cw*.7 || ch>sp*3.5) return;
    const S=staves.find(S=>c.y1>=S.top-sp*6 && c.y0<=S.bot+sp*6 && c.x0>=S.x0-2); if(S && c.x0<S.x0+sp*3.5 && cw<sp*3) return;   /* nada na cabeceira (anacos da clave) */
    if(c.n>cw*T*1.3) return;   /* ten que ser fino de verdade: unha barra de unión non */
    kill.add(c.id); arcs.push(c); });
  if(!kill.size && !s) return {s, arcs, mask:null};
  const out=s.slice(), mask=new Uint8Array(w*h); for(let i=0;i<w*h;i++) if(lab[i] && kill.has(lab[i])){ out[i]=0; mask[i]=1; }
  /* restos da parte central (máis grosa) da ligadura: anacos baixos e enteiros dentro do seu percorrido */
  const ey=Math.round(sp*.5);
  arcs.forEach(a=>{ const X0=Math.max(0,a.x0-2), Y0=Math.max(0,a.y0-ey), X1=Math.min(w-1,a.x1+2), Y1=Math.min(h-1,a.y1+ey); const rs=components(out,w,h,X0,Y0,X1,Y1,1,true);
    rs.forEach(r=>{ if(r.x0<=X0 || r.x1>=X1 || r.y0<=Y0 || r.y1>=Y1) return;   /* toca o bordo: segue fóra (cabeza, plica) */
      if(r.y1-r.y0+1>sp*.6 || r.x1-r.x0+1>sp*2.5 || r.x1-r.x0+1<sp*.6 || (r.x1-r.x0+1)<(r.y1-r.y0+1)*1.6) return;   /* non os puntillos (redondos) */
      for(let y=r.y0;y<=r.y1;y++) for(let x=r.x0;x<=r.x1;x++) if(rs.lab[(y-Y0)*rs.W+(x-X0)]===r.id){ out[y*w+x]=0; mask[y*w+x]=1; } }); });
  /* anacos finos e planos soltos (ligadura que ía pola liña do pentagrama e quedou feita anacos): ningún símbolo que se lea é así */
  { const rs=components(out,w,h,0,0,w,h,2,true);
    rs.forEach(r=>{ const rw=r.x1-r.x0+1, rh=r.y1-r.y0+1; if(rh>sp*.32 || rw<sp*.5 || rw<rh*2.5) return;
      const S=staves.find(S=>r.y1>=S.top-sp*4 && r.y0<=S.bot+sp*4); if(!S || r.x0<S.x0+sp*3.5) return;
      for(let y=r.y0;y<=r.y1;y++) for(let x=r.x0;x<=r.x1;x++) if(rs.lab[y*rs.W+x]===r.id){ out[y*w+x]=0; mask[y*w+x]=1; } }); }
  /* restos planos nos extremos da ligadura (onde tocaba unha liña) */
  arcs.forEach(a=>{ [[a.x0-sp, a.x0+sp*1.5],[a.x1-sp*1.5, a.x1+sp]].forEach(([xa,xb])=>{
    const X0=Math.max(0,Math.round(xa)), X1=Math.min(w-1,Math.round(xb)), Y0=Math.max(0,a.y0-ey), Y1=Math.min(h-1,a.y1+ey); const rs=components(out,w,h,X0,Y0,X1,Y1,1,true);
    rs.forEach(r=>{ const rw=r.x1-r.x0+1, rh=r.y1-r.y0+1; if(r.x0<=X0 || r.x1>=X1 || r.y0<=Y0 || r.y1>=Y1 || rh>sp*.6 || rw<sp*.4 || rw<rh*1.6) return;
      for(let y=r.y0;y<=r.y1;y++) for(let x=r.x0;x<=r.x1;x++) if(rs.lab[(y-Y0)*rs.W+(x-X0)]===r.id){ out[y*w+x]=0; mask[y*w+x]=1; } }); }); });
  /* anaco entre dous tramos da mesma ligadura (onde cruzaba unha liña do pentagrama) */
  const as=arcs.slice().sort((a,b)=>a.x0-b.x0);
  for(let i=0;i<as.length;i++) for(let j=0;j<as.length;j++){ const a=as[i], c=as[j]; const gap=c.x0-a.x1; if(i===j || gap<2 || gap>sp*2.5 || Math.abs((a.y0+a.y1)/2-(c.y0+c.y1)/2)>sp) continue;
    const X0=a.x1-1, X1=c.x0+1, Y0=Math.max(0,Math.min(a.y0,c.y0)-ey), Y1=Math.min(h-1,Math.max(a.y1,c.y1)+ey); const rs=components(out,w,h,X0,Y0,X1,Y1,1,true);
    rs.forEach(r=>{ if(r.y0<=Y0 || r.y1>=Y1 || r.y1-r.y0+1>sp*.6) return; for(let y=r.y0;y<=r.y1;y++) for(let x=r.x0;x<=r.x1;x++) if(rs.lab[(y-Y0)*rs.W+(x-X0)]===r.id){ out[y*w+x]=0; mask[y*w+x]=1; } }); }
  return {s:out, arcs, mask}; }

/* ---------- análise da páxina ---------- */
OMR.analyze = function(gray, opt){
  opt=opt||{}; const log=opt.log||(()=>{});
  let g=gray;
  /* anotacións a cor: a súa máscara (0 = tinta) segue os mesmos cambios ca a imaxe para saber despois en que compás están */
  /* opt.hand (0.27): a parte da tinta de cor que se le (valor 0; o resto da tinta 100) → A.hand, para ler esas cabezas á parte */
  let K=opt.ink? {w:gray.w,h:gray.h,data:Uint8Array.from(opt.ink,(v,i)=>v? (opt.hand&&opt.hand[i]?0:100) : 255)} : null;
  // 1) binarizar unha vez para medir e endereitar
  let b=binarize(g); let {lt,d}=staffMetrics(b,g.w,g.h);
  // 2) se a resolución é baixa, aumentala: os detalles (puntillos, corchetes) precisan ~14 px entre liñas
  const want=16; if(d<want-2){ const f=Math.min(3, want/d); g=resample(g,f); if(K) K=resample(K,f); b=binarize(g); ({lt,d}=staffMetrics(b,g.w,g.h)); log('escala ×'+f.toFixed(2)); }
  else if(d>want*1.8){ const f=want*1.3/d; g=resample(g,f); if(K) K=resample(K,f); b=binarize(g); ({lt,d}=staffMetrics(b,g.w,g.h)); }
  const ang=skewAngle(b,g.w,g.h); if(Math.abs(ang)>.05){ g=rotate(g,ang); if(K) K=rotate(K,ang); b=binarize(g); ({lt,d}=staffMetrics(b,g.w,g.h)); }
  let warp=null; if(opt.dewarp!==false){ const D=dewarp(g,b,lt,d,K); if(D){ warp={dev:D.dev, staves:D.staves}; g=D.g; if(K) K=D.k; b=binarize(g);
      const sh=verticalShear(b,g.w,g.h); if(Math.abs(sh)>.2){ g=shearX(g,sh); if(K) K=shearX(K,sh); b=binarize(g); warp.shear=sh; }
      ({lt,d}=staffMetrics(b,g.w,g.h)); log('páxina curvada: '+D.dev.toFixed(1)+' px'); } }
  const w=g.w, h=g.h;
  const staves=findStaves(b,w,h,lt,d);
  const s0=removeLines(b,w,h,staves,lt), RA=removeArcs(s0,w,h,staves), s=RA.s;
  let bn=b; if(RA.mask){ bn=b.slice(); for(let i=0;i<w*h;i++) if(RA.mask[i]) bn[i]=0; }   /* coas liñas pero sen ligaduras */
  // sistemas: pentagramas unidos por unha liña vertical ao comezo
  const systems=[]; let cur=null;
  staves.forEach((S,i)=>{ const P=staves[i-1]; let joined=false;
    /* a raia pode vir cortada nun escaneado (1 bit, papel sucio): abonda con que estea case enteira (≥ 80 %, sen ocos de máis de 1,2 espazos) */
    if(P && cur){ for(let x=Math.max(0,Math.min(S.x0,P.x0)-Math.max(2,Math.round(d*.3)));x<=Math.max(S.x0,P.x0)+Math.max(3,d*.6) && !joined;x++){ let n=0, gap=0, mg=0; const y0=Math.round(P.bot)+1, y1=Math.round(S.top);
        for(let y=y0;y<y1;y++){ const o=y*w+x; if(b[o]||b[o+1]||b[o-1]||b[o+2]){ n++; gap=0; } else if(++gap>mg) mg=gap; }   /* franxa de 4 px: a raia pode vir algo torta */
        if(y1>y0 && n>=(y1-y0)*.8 && mg<=d*1.2) joined=true; } }
    /* sen raia inicial (edicións antigas, 0k: Don Pasquale de Ricordi): (1) unha barra que cruza o oco enteiro entre os dous pentagramas (piano);
       (2) as barras de compás interiores dos dous pentagramas nas mesmas x (voz e piano). Entre sistemas distintos as barras case nunca coinciden todas */
    if(P && cur && !joined && S.top-P.bot>S.sp*1.5){ const sp=(S.sp+P.sp)/2, y0=Math.round(P.bot)+1, y1=Math.round(S.top);
      for(let x=Math.round(Math.max(S.x0,P.x0)+sp*2);x<=Math.min(S.x1,P.x1) && !joined;x++){ let n=0; for(let y=y0;y<y1;y++){ const o=y*w+x; if(b[o]||b[o-1]||b[o+1]) n++; } if(n>=(y1-y0)*.9) joined=true; }
      if(!joined && Math.abs(S.sp-P.sp)<sp*.2){
        /* barras que non saen do pentagrama cara ao outro (as do piano poden saír cara ao outro pentagrama do piano: barras unidas) nin cara a fóra máis ca unha plica */
        const inner=(Q,dir)=>{ const H=headCandidates({s,b,bn,w,h,d,lt},Q);   /* plicas: teñen unha cabeza ao lado (como en readStaff) */
          return barlines({b,w,h},Q).filter(g=>{ if(!(g.x0>Q.x0+sp*3 && g.x1<Q.x1-sp*1.5)) return false; if(H.some(c=>Math.abs((c.l+c.r)/2-(g.x0+g.x1)/2)<sp*1.1 && c.r>=g.x0-sp*.3 && c.l<=g.x1+sp*.3)) return false; const x=Math.round((g.x0+g.x1)/2), yi=Math.round(dir>0? Q.bot+sp*.7 : Q.top-sp*.7);
            return !(b[yi*w+x]||b[yi*w+x-1]||b[yi*w+x+1]); }).map(g=>(g.x0+g.x1)/2); },
          a=inner(P,1), c=inner(S,-1), m=a.filter(x=>c.some(y=>Math.abs(x-y)<=Math.max(2,sp*.3))).length;
        if(m>=1 && m>=Math.max(a.length,c.length)*.75) joined=true; } }
    if(joined) cur.push(i); else { cur=[i]; systems.push(cur); } });
  /* sistemas partidos que non teñen barras que comparar (un só compás no sistema): se a maioría dos sistemas teñen N pentagramas,
     dous seguidos que suman N e están tan preto coma os pentagramas dentro deses sistemas, xúntanse */
  { const cnt={}; systems.forEach(z=>cnt[z.length]=(cnt[z.length]||0)+1); const N=+Object.keys(cnt).sort((a,c)=>cnt[c]-cnt[a] || c-a)[0];
    if(N>1 && cnt[N]>=2){ const gap=i=>staves[i].top-staves[i-1].bot, inG=systems.filter(z=>z.length===N).flatMap(z=>z.slice(1).map(gap)), mx=Math.max(...inG);
      for(let k=0;k+1<systems.length;k++){ const a=systems[k], c=systems[k+1]; if(a.length<N && a.length+c.length===N && gap(c[0])<=mx*1.15){ a.push(...c); systems.splice(k+1,1); } } } }
  let ink=null, hand=null; if(K){ ink=new Uint8Array(w*h); for(let i=0;i<w*h;i++) if(K.data[i]<160) ink[i]=1;
    if(opt.hand){ hand=new Uint8Array(w*h); let n=0; for(let i=0;i<w*h;i++) if(K.data[i]<50){ hand[i]=1; n++; } if(!n) hand=null; } }
  return {g, b, bn, s, s0, arcs:RA.arcs, w, h, lt, d, angle:ang, warp, staves, systems, ink, hand}; };

/* ---------- símbolos dun pentagrama ---------- */
const DIA0 = {treble:30, treble8:30, bass:18, alto:24, tenor:22, 'french':32, soprano:28, mezzo:26, baritone:20, percussion:30}; // índice diatónico da liña inferior
const STEPS='cdefgab';

/* 0.45: ¿cabeza oca na imaxe en grises? (centro − aro)/(papel − aro) > 0,15. Nas probas: negras ≤ 0,04; brancas cheas ao binarizar 0,1–0,7 */
function grayHollow(A, c, sp){
  const G=A.g&&A.g.data, W=A.w, H=A.h; if(!G || sp<6) return false;
  const cx=Math.round((c.l+c.r)/2), cy=Math.round(c.t!=null&&c.b!=null&&c.b-c.t<sp*1.4? (c.t+c.b)/2 : c.y), R=Math.ceil(sp*2.2);
  if(cx-R<0 || cy-R<0 || cx+R>=W || cy+R>=H) return false;
  const gv=(x,y)=>G[y*W+x];
  let mnL=255, mnR=255; for(let dx=1;dx<=sp*.7;dx++){ mnL=Math.min(mnL,gv(cx-dx,cy)); mnR=Math.min(mnR,gv(cx+dx,cy)); }
  const ring=Math.max(mnL,mnR), a=[]; for(let dy=-2*sp;dy<=2*sp;dy+=2) for(let dx=-2*sp;dx<=2*sp;dx+=2) a.push(gv(cx+Math.round(dx),cy+Math.round(dy)));
  a.sort((p,q)=>p-q); const paper=a[Math.floor(a.length*.9)];
  if(paper-ring<40) return false;
  /* a liña do pentagrama pode pasar polo centro: probar ±¼ espazo, pero só puntos pechados por tinta escura enriba e embaixo (non o bordo da cabeza) */
  const dark=ring+(paper-ring)*.3, enc=(y,dir)=>{ for(let k=1;k<=sp*.6;k++) if(gv(cx,y+dir*k)<=dark) return true; return false; };
  let cen=0; for(let dy=-Math.round(sp*.25);dy<=Math.round(sp*.25);dy++){ const y=cy+dy, v=(gv(cx-1,y)+gv(cx,y)+gv(cx+1,y))/3; if(v>cen && enc(y,-1) && enc(y,1)) cen=v; }
  return (cen-ring)/(paper-ring+1) > .15; }

function headCandidates(A, S){
  const {s,w,h,d}=A, sp=S.sp, hw=Math.round(sp*1.0), hh=Math.round(sp*0.62);
  const y0=Math.max(0,Math.round(S.top-sp*5)), y1=Math.min(h,Math.round(S.bot+sp*5)), x0=S.x0, x1=S.x1;
  // imaxe con ocos pechados (cabezas brancas → cheas) só nesta banda
  const W=x1-x0+1, H=y1-y0, F=new Uint8Array(W*H); for(let y=0;y<H;y++) for(let x=0;x<W;x++) F[y*W+x]=s[(y+y0)*w+x+x0];
  const inv=F.map(v=>v?0:1), hc=components(inv,W,H,0,0,W,H,1,true), lab=hc.lab;
  const holeIds=new Set(hc.filter(c=>c.x0>0&&c.y0>0&&c.x1<W-1&&c.y1<H-1 && c.n<=sp*sp*0.75 && (c.x1-c.x0)<sp*1.1 && (c.y1-c.y0)<sp*0.85).map(c=>c.id));
  const holeMask=new Uint8Array(W*H); if(holeIds.size) for(let i=0;i<W*H;i++) if(lab[i] && holeIds.has(lab[i])) holeMask[i]=1;
  /* tamén os ocos coas liñas aínda postas: ao borrar a liña ábrese o aro das brancas que tocan unha liña */
  { const Bb=new Uint8Array(W*H); for(let y=0;y<H;y++) for(let x=0;x<W;x++) Bb[y*W+x]=(A.bn||A.b)[(y+y0)*w+x+x0]?0:1;
    /* o oco da redonda nun espazo toca as dúas liñas e é máis alto: vale se é ovalado (estreito arriba e abaixo; o oco entre un sostido e a cabeza seguinte, pechado polas liñas, non) */
    const oval=c=>{ const rw=y=>{ let n=0; for(let x=c.x0;x<=c.x1;x++) if(lb[y*W+x]===c.id) n++; return n; }; let mx=0; for(let y=c.y0;y<=c.y1;y++) mx=Math.max(mx,rw(y));
      if(!(rw(c.y0)<mx*.6 && rw(c.y1)<mx*.6)) return false;
      /* e cos lados grosos (o aro da redonda), non entre dous trazos finos (plica e barra de compás) */
      const ym=(c.y0+c.y1)>>1; let a=-1, z=-1; for(let x=c.x0;x<=c.x1;x++) if(lb[ym*W+x]===c.id){ if(a<0) a=x; z=x; } if(a<0) return false;
      let nl=0, nr=0; while(a-1-nl>=0 && F[ym*W+a-1-nl]) nl++; while(z+1+nr<W && F[ym*W+z+1+nr]) nr++; return nl>=sp*.3 && nr>=sp*.3; };
    /* 0.65: oco inclinado e fino (brancas de MuseScore/Leland, Bravura…): ao borrar as liñas ábrese por arriba e por abaixo e, coas liñas, o recadro sae > 1 espazo de ancho e pouco cheo.
       Vale se a metade esquerda está máis baixa ca a dereita (sube cara á dereita) e ningunha fila ocupa máis do 85 % do ancho (non un rectángulo entre dous trazos) */
    const slant=c=>{ const cw=c.x1-c.x0+1, ch=c.y1-c.y0+1; if(cw<sp*.6 || cw>sp*1.3 || ch>sp*.95 || c.n<sp*sp*.15 || c.n>sp*sp*.6) return false;
      let sl=0, nl=0, sr=0, nr=0, mx=0; const xm=(c.x0+c.x1)/2;
      for(let y=c.y0;y<=c.y1;y++){ let a=-1, z=-1; for(let x=c.x0;x<=c.x1;x++) if(lb[y*W+x]===c.id){ if(a<0) a=x; z=x; if(x<xm){ sl+=y; nl++; } else { sr+=y; nr++; } } if(a>=0) mx=Math.max(mx,z-a+1); }
      /* o oco da barriga dun bemol tamén é inclinado: ten a plica á esquerda, que sobe ≥ 1 espazo por riba do oco (unha branca coa plica abaixo baixa, non sobe) */
      for(let x=Math.max(0,Math.round(c.x0-sp*.4));x<=Math.min(W-1,Math.round(c.x0+sp*.1));x++){ let y=c.y0, n=0; while(y>0 && !Bb[y*W+x] ) { y--; n++; } if(n<2){ y=c.y0-1; while(y>0 && Bb[y*W+x] && c.y0-y<sp*.3) y--; n=0; while(y>0 && !Bb[y*W+x]){ y--; n++; } } if(n>=sp*1.0 && c.y0-y>=sp*1.0) return false; }
      if(OMR._dbgSlant) OMR._dbgSlant({x:c.x0+x0,y:c.y0+y0,cw,ch,n:c.n,d:nl&&nr?sl/nl-sr/nr:null,mx}); return nl>0 && nr>0 && sl/nl-sr/nr>=sp*.15 && mx<=cw*.85; };
    const hb=components(Bb,W,H,0,0,W,H,1,true), lb=hb.lab, ids=new Set(hb.filter(c=>c.x0>0&&c.y0>0&&c.x1<W-1&&c.y1<H-1 && c.n<=sp*sp*.6 && (c.x1-c.x0+1)>=sp*.3 && (((c.x1-c.x0)<sp*1.0 && ((c.y1-c.y0)<sp*.75 || ((c.y1-c.y0)<sp*.9 && (c.x1-c.x0+1)>=sp*.6 && c.n>=sp*sp*.45 && c.n>=(c.x1-c.x0+1)*(c.y1-c.y0+1)*.65 && oval(c)))) || (!OMR._noSlant && slant(c))) && (c.y1-c.y0+1)>=sp*.15).map(c=>c.id));
    /* pero non se, sen liñas, o oco forma parte dun oco pechado grande (o corchete dunha corchea coa plica abaixo, partido por unha liña) */
    const byId={}; hc.forEach(c=>byId[c.id]=c); const bigEnc=new Set(hc.filter(c=>c.x0>0&&c.y0>0&&c.x1<W-1&&c.y1<H-1 && (c.y1-c.y0)>sp*.95).map(c=>c.id));
    const bad=new Set(); if(bigEnc.size) for(let i=0;i<W*H;i++) if(lb[i] && ids.has(lb[i]) && lab[i] && bigEnc.has(lab[i])) bad.add(lb[i]);
    if(ids.size) for(let i=0;i<W*H;i++) if(lb[i] && ids.has(lb[i]) && !bad.has(lb[i])) holeMask[i]=1; }
  const Ff=F.map((v,i)=>v||holeMask[i]?1:0);
  const IF=integral(Ff,W,H), IS=integral(F,W,H), IH=integral(holeMask,W,H);
  const cands=[]; const step=Math.max(1,Math.round(sp/8));
  for(let y=Math.round(hh/2);y<H-hh;y+=step) for(let x=Math.round(hw/2);x<W-hw;x+=step){
    const dens=boxSum(IF,W,x-(hw>>1),y-(hh>>1),x+(hw>>1),y+(hh>>1))/(((hw>>1)*2)*((hh>>1)*2));
    if(dens<0.80) continue;
    const hx=hw>>1, hy=hh>>1, side=(xa)=>{ const a=Math.max(0,xa), z=Math.min(W,xa+hx); return z>a? boxSum(IF,W,a,y-hy,z,y+hy)/((z-a)*hy*2) : 0; };
    if(side(x-hx-hw)>.62 && side(x+hx+(hw>>1))>.62) continue;          // continúa polos dous lados: barra de unión
    const ink=boxSum(IS,W,x-(hw>>1),y-(hh>>1),x+(hw>>1),y+(hh>>1))/(((hw>>1)*2)*((hh>>1)*2));
    const hole=boxSum(IH,W,x-(hw>>2),y-(hh>>2),x+(hw>>2),y+(hh>>2));
    cands.push({x:x+x0, y:y+y0, dens, hollow: hole>0 && ink<0.82, ink}); }
  cands.sort((a,b)=>b.dens-a.dens);
  const keep=[]; cands.forEach(c=>{ if(keep.some(k=>Math.abs(k.x-c.x)<sp*0.9 && Math.abs(k.y-c.y)<sp*0.55)) return; keep.push(c); });
  // centrar no rectángulo de tinta da cabeza
  const B=A.b; const ledger=(c,yl)=>{ const y=Math.round(yl); let a=0,z=0; for(let dy=-2;dy<=2;dy++) for(const f of [.62,.72,.8]){ if(B[(y+dy)*w+Math.round(c.x-hw*f)]) a=1; if(B[(y+dy)*w+Math.round(c.x+hw*f)]) z=1; } return a||z; };
  const keep2=keep.filter(c=>{ const pos=(S.bot-c.y)/(sp/2); if(pos>16.6||pos<-8.6) return false; if(A.handPass) return true;   /* a man non se escriben liñas adicionais */
    for(let k=10;k<=Math.round(pos);k+=2) if(!ledger(c,S.bot-k*sp/2)) return false;          // por riba: precisa liñas adicionais
    for(let k=-2;k>=Math.round(pos);k-=2) if(!ledger(c,S.bot-k*sp/2)) return false;          // por baixo
    return true; });
  return keep2.map(c=>{ let l=c.x, r=c.x, t=c.y, bt=c.y; const yy=Math.round(c.y), xx=Math.round(c.x);
    const ink=(x,y)=>Ff[(y-y0)*W+(x-x0)]; while(l>x0 && ink(l-1,yy)) l--; while(r<x1 && ink(r+1,yy)) r++; const lim=c.hollow && c.ink<.7? sp*.6 : 1e9; while(t>y0 && ink(xx,t-1) && c.y-t<lim) t--; while(bt<y1-1 && ink(xx,bt+1) && bt-c.y<lim) bt++;   /* tope: cabezas apiladas que se tocan (acordes de terceira) */
    return Object.assign(c,{l,r,t,b:bt}); }).flatMap(c=>{
    /* 0.37: acordes con cabezas que se tocan. Cheas apiladas (terceiras): a columna de tinta mide (n−1) espazos + unha cabeza →
       n cabezas separadas un espazo. Segunda (cabeza desprazada ao outro lado da plica): a fila de tinta colle as dúas → recórtase
       ao ancho dunha cabeza polo lado do centro */
    const ext=(c.b-c.t+1)/sp;
    /* 0.80: tamén brancas apiladas cuxos ocos se enchen na foto (candidata «oca» pero con moita tinta): o oco de cada cabeza mídese á parte */
    const hst=c.hollow && c.ink>=.7 && !OMR._noHollowStack;
    if((!c.hollow || hst) && ext>1.35 && ext<=4.6){ const n=Math.round(ext-1)+1, hH=(c.b-c.t+1)-(n-1)*sp; if(n<2 || hH<sp*.72 || hH>sp*1.3) return [c];
      if(!keep2.some(k=>k!==c && Math.abs(k.x-c.x)<sp*.5 && k.y>c.t+sp*.2 && k.y<c.b-sp*.2 && Math.abs(k.y-c.y)>=sp*.6)) return [c];   /* outra cabeza candidata na mesma columna */
      const out=[]; for(let i=0;i<n;i++){ const yc=c.t+hH/2+i*sp, yy=Math.round(yc), xx=Math.round(c.x); let l=xx, r=xx; const ink=(x,y)=>Ff[(y-y0)*W+(x-x0)];
        while(l>x0 && ink(l-1,yy)) l--; while(r<x1 && ink(r+1,yy)) r++; if((r-l+1)<sp*1.0) return [c];
        const o=Object.assign({},c,{y:yc, t:Math.round(yc-hH/2), b:Math.round(yc+hH/2), l, r, stack:1});
        if(hst){ const qx=Math.round(c.x)-x0, qy=yy-y0, hole=boxSum(IH,W,qx-(hw>>2),qy-(hh>>2),qx+(hw>>2),qy+(hh>>2)), ik=boxSum(IS,W,qx-(hw>>1),qy-(hh>>1),qx+(hw>>1),qy+(hh>>1))/(((hw>>1)*2)*((hh>>1)*2)); o.hollow=hole>0 && ik<.82; o.ink=ik; }
        out.push(o); }
      /* sostido ou becuadro (trazos verticais por dentro que saen por riba ou por baixo), non cabezas */
      const L0=Math.min(...out.map(o=>o.l)), R0=Math.max(...out.map(o=>o.r)), m=(R0-L0)*.22, iv=(x,y)=>y>=y0&&y<y1&&F[(Math.round(y)-y0)*W+(x-x0)];
      /* 0.80: a plica do acorde (nun lado, longa: segue ≥ 1,6 espazos alén das cabezas) non é un trazo de sostido */
      const stem1=(x,dir)=>dir<0? iv(x,c.t-sp*1.6)&&iv(x,c.t-sp)&&iv(x,c.t-sp*.7) : iv(x,c.b+sp*1.6)&&iv(x,c.b+sp)&&iv(x,c.b+sp*.7);
      /* 0.81: na foto a plica engorda onde toca as cabezas: a columna ao lado da plica (±2 px) tamén é plica */
      /* 1.14: a plica que vai ata outra cabeza do acorde separada (cuarta ou máis: do4+mi4 e la4 por riba) non segue 1,6 espazos alén das cabezas apiladas: vale se a tinta é seguida desde a pila ata o centro dunha candidata da mesma columna a ≤ 2,6 espazos (`OMR._noStemTo` desactívao) */
      const stemTo=(x,dir)=>!OMR._noStemTo && keep2.some(k=>{ if(k===c || Math.abs(k.x-c.x)>=sp || !(dir<0? k.y<c.t && c.t-k.y<=sp*2.6 : k.y>c.b && k.y-c.b<=sp*2.6)) return false;
        for(let y=dir<0?c.t-1:c.b+1; dir<0? y>=k.y : y<=k.y; y+=dir) if(!iv(x,y)) return false; return true; });
      const stemAt=(x,dir)=>!OMR._noStackStem && (x<L0+(R0-L0)*.35 || x>R0-(R0-L0)*.35) && (stem1(x,dir) || stemTo(x,dir) || (!OMR._noStemNear && [-2,-1,1,2].some(k=>stem1(x+k,dir) || stemTo(x+k,dir))));
      /* 0.81: outra cabeza do acorde a media cabeza por riba ou por baixo (cuarta sobre a terceira apilada: a3+do4+fa4) non é un trazo de sostido: alí a fila de tinta é ancha coma unha cabeza (≥ 0,8 espazos) */
      const runW=(x,y)=>{ y=Math.round(y); if(y<y0||y>=y1) return 0; const R=(y-y0)*W; let a=x, z=x; while(a>x0 && F[R+a-1-x0]) a--; while(z<x1-1 && F[R+z+1-x0]) z++; return z-a+1; };
      const headAt=(x,y)=>!OMR._noStackGap && runW(x,y)>=sp*.8;
      for(let x=Math.round(L0+m);x<=Math.round(R0-m);x++) if((iv(x,c.t-sp*.25)&&iv(x,c.t-sp*.45)&&!stemAt(x,-1)&&!headAt(x,c.t-sp*.45)) || (iv(x,c.b+sp*.25)&&iv(x,c.b+sp*.45)&&!stemAt(x,1)&&!headAt(x,c.b+sp*.45))) return [c];
      return out; }
    return [c]; }).map(c=>{ const hw2=(c.r-c.l+1)/sp, tall=(c.b-c.t+1)/sp>1.35; if(hw2>(OMR._noSec2W?1.9:1.75) && hw2<=2.8 && (!tall || (!OMR._noSec2H && !OMR._noSecond && !c.hollow && (c.b-c.t+1)/sp<=3.6))){   /* 1.09: desde 1,75 espazos (antes 1,9): a segunda coa plica abaixo xunta ás veces as dúas cabezas en 1,8–1,9 espazos e ningunha atopaba a plica (corchea lida negra); `OMR._noSec2W` desactívao */   /* 0.90: segunda coa plica abaixo na foto: as dúas cabezas e a plica no medio forman unha mancha en diagonal e a columna do centro (a plica) sae alta; o alto mídese despois polas filas da metade que queda */ const hW=Math.round(sp*1.3), left=c.x-c.l > c.r-c.x;
      /* só se a outra metade é outra cabeza candidata, a media liña por riba ou por baixo (non unha barra de unión) */
      const ycq=q=>{ const hm=(q.b-q.t+1)/sp; return (OMR._noSec2Y || hm<.8 || hm>1.4)? q.y : hm<=1.2? (q.y+(q.t+q.b)/2)/2 : (q.t+q.b)/2; };   /* 0.90: centro corrixido coma na nota (a xanela da outra cabeza pegada sae baixa na foto) */
      const kq=keep2.find(k=>k!==c && (Math.abs(Math.abs(k.y-c.y)-sp*.5)<=sp*.25 || Math.abs(Math.abs(ycq(k)-c.y)-sp*.5)<=sp*.25) && (left? k.x<c.x-sp*.7 && k.x>c.l : k.x>c.x+sp*.7 && k.x<c.r)); if(!kq) return c;
      const nl= left? c.r-hW+1 : c.l, nr= left? c.r : c.l+hW-1, fr=yy=>{ const y=Math.round(yy); if(y<y0||y>=y1) return 0; let n=0; for(let x=nl;x<=nr;x++) if(F[(y-y0)*W+(x-x0)]) n++; return n/(nr-nl+1); };
      if(OMR._noSecond){ if(tall || fr(c.y-sp*.8)>.4 || fr(c.y+sp*.8)>.4) return c; }   /* enriba ou embaixo hai máis tinta: barras de unión, non unha cabeza */
      else { /* 0.82: o centro da xanela pode quedar descentrado na cabeza (escáner): mídese o alto da tinta seguida (filas > 40 %) desde o centro; máis de 1,3 espazos → barras de unión; menos de 0,75 → non é unha cabeza enteira */
        let ta=Math.round(c.y), tb=ta; while(c.y-ta<sp*1.5 && fr(ta-1)>.4) ta--; while(tb-c.y<sp*1.5 && fr(tb+1)>.4) tb++; if(tb-ta+1>sp*1.3 || tb-ta+1<sp*.75) return c;
        /* a tinta de máis só pode estar no lado contrario á outra cabeza (a propia cabeza, cara a onde quedou descentrada a xanela); do lado da outra cabeza, barras de unión */
        if(kq.y<c.y? fr(c.y-sp*.8)>.4 : fr(c.y+sp*.8)>.4) return c;
        if(tall){ c.t=ta; c.b=tb; } }
      c.l=nl; c.r=nr; c.x=(c.l+c.r)/2; c.second=1; } return c; })
    .map(c=>{ /* 0.76: cabeza oca pegada a outra cousa á esquerda (o bemol da propia nota na foto): a fila colle as dúas e sae ancha de máis.
                 Co oco máis ancho da fila, a esquerda recórtase ao groso do aro dereito (+2 px) */
      if(OMR._noRingTrim || !c.hollow || (c.r-c.l+1)/sp<=1.9) return c;
      const yy=Math.round(c.y); if(yy<y0||yy>=y1) return c; const hm=x=>holeMask[(yy-y0)*W+(x-x0)];
      let hl=-1, hr=-2; for(let x=c.l+1;x<c.r;x++) if(hm(x)){ let z=x; while(z+1<c.r && hm(z+1)) z++; if(z-x>hr-hl){ hl=x; hr=z; } x=z; } if(hl<0) return c;   /* o oco máis ancho da fila (o da cabeza, non a barriga do bemol) */
      const rl=hl-c.l, rr=c.r-hr, rg=rr+2; if(rl<=rr || rg<sp*.15 || (hr-hl+1)<sp*.45) return c;   /* só se corta a esquerda (onde van as alteracións); o oco dun sostido é máis estreito */
      const l=hl-Math.min(rl,rg), r=c.r; if((r-l+1)/sp<.85 || (r-l+1)/sp>2.1) return c;
      return Object.assign(c,{l, r, x:(l+r)/2, trim:1}); })
    .map(c=>{ /* 0.76: redonda/branca oca nun espazo: ao borrar as liñas o aro de arriba e de abaixo vaise coa liña e na columna do centro só queda o oco (< 0,72 espazos).
                 Mídese o alto nas columnas do aro (a ¼ do ancho a cada lado do centro), co mesmo tope de 0,6 espazos */
      if(OMR._noRingH || !c.hollow || (c.b-c.t+1)/sp>=.72 || (c.b-c.t+1)/sp<.45 || (c.r-c.l+1)/sp<.85 || (c.r-c.l+1)/sp>2.0 || c.ink>.68) return c;   /* non: sostido + cabeza xuntos (ancho, moita tinta) */
      const yy=Math.round(c.y), q=Math.max(2,Math.round((c.r-c.l)/4)), ink=(x,y)=>y>=y0&&y<y1&&Ff[(y-y0)*W+(x-x0)];
      let t=c.t, b=c.b; for(const xx of [Math.round(c.x)-q, Math.round(c.x)+q]){ if(xx<=x0||xx>=x1 || !ink(xx,yy)) continue; let a=yy, z=yy; while(ink(xx,a-1) && c.y-a<sp*.6) a--; while(ink(xx,z+1) && z-c.y<sp*.6) z++; t=Math.min(t,a); b=Math.max(b,z); }
      if((b-t+1)/sp>=.72 && (b-t+1)/sp<=1.2){ c.t=t; c.b=b; c.ring=1; } return c; })
    .map(c=>{ /* 0.97: branca/redonda oca cuxo aro quedou cortado ao borrar unha liña (do pentagrama ou a dunha liña adicional que non existe, p. ex. sol5 baixo a posición do la5):
                 o oco escapa polo corte e na columna do centro a cabeza sae baixa (< 0,72 espazos). Mídese o alto na imaxe coas liñas (`bn`) + ocos, no centro e a ¼ do ancho, co tope de 0,6 espazos */
      if(OMR._noRingBn || !c.hollow || c.ring || (c.b-c.t+1)/sp>=.72 || (c.r-c.l+1)/sp<.85 || (c.r-c.l+1)/sp>1.6 || c.ink>.8) return c;
      const BN=A.bn||A.b, yy=Math.round(c.y), q=Math.max(2,Math.round((c.r-c.l)/4)), ink=(x,y)=>y>=y0&&y<y1&&x>=x0&&x<=x1&&(BN[y*w+x]||holeMask[(y-y0)*W+(x-x0)]);
      /* cada columna á parte (a de ¼ pode ser a plica); vale a do centro ou, se non, a primeira que dea o alto dunha cabeza */
      for(const xx of [Math.round(c.x), Math.round(c.x)-q, Math.round(c.x)+q]){ if(!ink(xx,yy)) continue; let a=yy, z=yy; while(ink(xx,a-1) && c.y-a<sp*.6) a--; while(ink(xx,z+1) && z-c.y<sp*.6) z++;
        if((z-a+1)/sp>=.72 && (z-a+1)/sp<=1.2){ c.t=Math.min(c.t,a); c.b=Math.max(c.b,z); c.ringB=1; break; } }
      return c; })
    .map(c=>{ /* 0.84: cabeza chea ancha de máis porque o oco entre o sostido e a plica (pechado polas liñas) se tomou por oco de branca e xunta sostido, plica e cabeza nunha fila:
                 se no centro hai tinta de verdade (F, sen ocos) e a súa fila mide o ancho dunha cabeza, usar esa fila; o oco só conta se queda dentro (`OMR._noHoleTrim`) */
      if(OMR._noHoleTrim || (c.r-c.l+1)/sp<=(c.hollow?2.15:1.9)) return c;
      const yy=Math.round(c.y), xx=Math.round(c.x), raw=(x,y)=>y>=y0&&y<y1&&x>=x0&&x<=x1&&F[(y-y0)*W+(x-x0)]; if(!raw(xx,yy)) return c;
      let l=xx, r=xx; while(raw(l-1,yy) && xx-l<sp*2) l--; while(raw(r+1,yy) && r-xx<sp*2) r++; if((r-l+1)/sp<.85 || (r-l+1)/sp>1.6 || r<c.r-1 || l<=c.l) return c;   /* só se recorta a esquerda (onde van as alteracións): unha barra de unión con ocos non */
      let t=yy, b=yy; while(raw(xx,t-1) && yy-t<sp) t--; while(raw(xx,b+1) && b-yy<sp) b++; if((b-t+1)/sp<.72 || (b-t+1)/sp>1.35) return c;
      const hole=boxSum(IH,W,l-x0,t-y0,r-x0+1,b-y0+1), ik=boxSum(IS,W,l-x0,t-y0,r-x0+1,b-y0+1)/((r-l+1)*(b-t+1));
      return Object.assign(c,{l, r, t, b, x:(l+r)/2, hollow: hole>0 && ik<.82, ink:ik, htrim:1}); })
    .filter(c=>{ const hw2=(c.r-c.l+1)/sp, hh2=(c.b-c.t+1)/sp; return hh2>=.72 && hh2<=1.35 && hw2>=.85 && (hw2<=1.9 || (c.hollow && hw2<=2.15 && !OMR._noWideW)); })   /* 0.65: redondas anchas (Leland) */
    .filter((c,i,L)=>!L.slice(0,i).some(k=>Math.abs(k.x-c.x)<sp*.5 && Math.abs(k.y-c.y)<sp*.35)); }

/* cabezas escritas a man (tinta de cor que se le) buscadas á parte das impresas: así non se mesturan cando se tocan
   nin precisan liñas adicionais. Impresas: sen os píxeles de cor; a man: a tinta preto da cor (inclúe o que tapa a impresión) */
function handHeads(A, S){
  if(!A._split){ const {s,w,h,hand}=A, r=Math.max(1,Math.round(A.d*.2)), I=integral(hand,w,h), sP=s.slice(), sH=new Uint8Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(!s[i]) continue; if(hand[i]) sP[i]=0;
      if(hand[i]){ sH[i]=1; continue; } if(boxSum(I,w,Math.max(0,x-r),Math.max(0,y-r),Math.min(w,x+r+1),Math.min(h,y+r+1))===0) continue;
      /* píxel negro dentro da cabeza a man (a cor sobre a impresión queda negra): con cor aos dous lados ou enriba e embaixo */
      const has=(dx,dy)=>{ for(let k=1;k<=r;k++){ const X=x+dx*k, Y=y+dy*k; if(X<0||Y<0||X>=w||Y>=h) return false; if(hand[Y*w+X]) return true; } return false; };
      if((has(-1,0)&&has(1,0)) || (has(0,-1)&&has(0,1))) sH[i]=1; }
    A._split={sP,sH}; }
  const P=headCandidates(Object.assign({},A,{s:A._split.sP}),S), H=headCandidates(Object.assign({},A,{s:A._split.sH, bn:A._split.sH, handPass:1}),S);
  H.forEach(c=>c.hand=1); return P.concat(H.filter(c=>!P.some(p=>Math.abs(p.x-c.x)<S.sp*.5 && Math.abs(p.y-c.y)<S.sp*.3))); }

/* percorrido vertical máximo de tinta nunha franxa de columnas, desde y cara arriba (dir=-1) ou abaixo (1) */
function vRun(s,w,h,xa,xb,y,dir){ let best=0, by=y;
  for(let x=Math.max(0,Math.round(xa));x<=Math.min(w-1,Math.round(xb));x++){ let yy=Math.round(y), n=0, miss=0, last=yy;
    while(yy>0&&yy<h-1){ if(s[yy*w+x]){ n++; miss=0; last=yy; } else if(++miss>1) break; yy+=dir; }
    const len=Math.abs(last-y); if(len>best){ best=len; by=last; } }
  return {len:best, tip:by}; }

/* conta bandas negras (barras ou corchetes) cruzando unha columna nun intervalo vertical */
/* 0.47: barras de unión nas fotos: dúas barras pegadas ao binarizar (unha banda grosa) cóntanse como dúas se, na imaxe en grises,
   hai unha franxa máis clara no medio (o oco entre as barras) */
function bandsG(A,s,w,x,ya,yb,minTh,sp){ const G=A.g&&A.g.data; let n=bands(s,w,x,ya,yb,minTh); if(!G || OMR._noGrayBeams || sp<8) return n;
  const a=Math.round(Math.min(ya,yb)), z=Math.round(Math.max(ya,yb)), X=Math.round(x); if(X<1||X>=w-1) return n;
  const gv=y=>(G[y*w+X-1]+G[y*w+X]+G[y*w+X+1])/3; const all=[]; for(let y=Math.max(0,a-Math.round(sp));y<=z+sp && (y+1)*w<G.length;y++) all.push(gv(y)); all.sort((p,q)=>p-q); const paper=all[Math.floor(all.length*.9)];
  let run=0, y0=a, extra=0;
  const chk=(r0,r1)=>{ const L=r1-r0+1; if(L<sp*1.05 || L>sp*1.7 || Math.min(Math.abs(r0-ya),Math.abs(r1-ya))>sp*.5) return;   /* as barras de unión empezan na punta da plica (un corchete non) */ let mx=0, my=-1; for(let y=r0+Math.round(L*.3);y<=r1-Math.round(L*.3);y++){ const v=gv(y); if(v>mx){ mx=v; my=y; } } if(my<0) return;
    let m1=255, m2=255; for(let y=r0;y<my;y++) m1=Math.min(m1,gv(y)); for(let y=my+1;y<=r1;y++) m2=Math.min(m2,gv(y)); const mn=Math.max(m1,m2), lo=Math.min(m1,m2);
    if(paper-mn>=40 && (mx-mn)/(paper-mn)>.18 && mn-lo<(paper-lo)*.3) extra++; };   /* as dúas barras escuras por igual (unha barra inclinada deixa un bordo gris) */
  for(let y=a;y<=z;y++){ if(s[y*w+X]){ if(!run) y0=y; run++; } else { if(run>=minTh) chk(y0,y-1); run=0; } } 
  if(run>=minTh){ const dir=yb>ya?1:-1; let e=z, b0=y0; if(dir>0){ while(e+1<z+sp*2 && (e+2)*w<s.length && s[(e+1)*w+X]) e++; } else { while(b0-1>a-sp*2 && b0>1 && s[(b0-1)*w+X]) b0--; }
    if(e-b0+1<=sp*1.7) chk(b0,e); }
  return n+extra; }   /* unha banda que chega ao final da xanela: mírase enteira (se segue moito máis é un trazo vertical: plica, barra de compás) */
function bands(s,w,x,ya,yb,minTh){ let n=0, run=0; const a=Math.round(Math.min(ya,yb)), z=Math.round(Math.max(ya,yb));
  for(let y=a;y<=z;y++){ if(s[y*w+Math.round(x)]) run++; else { if(run>=minTh) n++; run=0; } } if(run>=minTh) n++; return n; }

function classifyHeader(A, S, xEnd){
  const {s,w,h}=A, sp=S.sp; const comps=components(s,w,h,S.x0+1,S.top-sp*4,xEnd,S.bot+sp*4,Math.round(sp*sp*.15))
    .filter(c=>c.y1>=S.top-sp*.5 && c.y0<=S.bot+sp*.5)
    .filter(c=>!(c.x0<S.x0+sp*2.5 && (c.x1-c.x0)<sp*2.2 && (c.y0<S.top-sp*2.6 || c.y1>S.bot+sp*2.6)))   /* chave/corchete do sistema e raia inicial que une pentagramas (coro, piano): non é clave */
    .filter(c=>!(c.x0<S.x0+sp*.8 && (c.x1-c.x0)<sp*.9 && (c.y1-c.y0)<sp*2.5))   /* anaco da chave do piano partido no escaneado (unha clave é máis alta) */
    .sort((a,b)=>a.x0-b.x0);
  /* barra inicial do pentagrama (raia fina da altura do pentagrama ao comezo): o que vai antes é a chave ou o corchete do sistema (0k: sen raia que una o sistema, os seus anacos quedaban como «clave») */
  { const k=comps.findIndex(c=>c.x0<S.x0+sp*1.5 && (c.x1-c.x0)<=sp*.45 && c.y0<=S.top+sp*.3 && c.y1>=S.bot-sp*.3 && c.y1-c.y0<=sp*4.6); if(k>0) comps.splice(0,k); }
  // fusionar pezas da mesma columna (puntos da clave de fa, díxitos do compás)
  const small=c=>(c.x1-c.x0)<sp*.6 && (c.y1-c.y0)<sp*.6;
  const ov=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)+1, nar=(a,b)=>Math.min(a.x1-a.x0,b.x1-b.x0)+1;
  const frag=(c,z)=>(c.y1-c.y0)<sp*1.5 && (c.x1-c.x0)<sp*.9 && c.x0-z.x1<=sp*.35 && c.x0>z.x0 && c.y0<=z.y1 && c.y1>=z.y0;   /* anaco dun símbolo partido ao borrar unha liña */
  /* 0.94 (páxina curvada): bemol da armadura partido ao borrar a liña curvada, coa barriga separada da plica ata ½ espazo (a liña desviada leva tamén a tinta do medio): xuntar plica (estreita e alta) e barriga (baixa, na metade de abaixo, á dereita) (`OMR._noHdrFlat` desactívao) */
  const flatJ=(c,z)=>!OMR._noHdrFlat && (z.x1-z.x0)<=sp*.4 && (z.y1-z.y0)>=sp*1.6 && (z.y1-z.y0)<=sp*3.2 && c.x0>z.x1 && c.x0-z.x1<=sp*.5 && (c.y1-c.y0)>=sp*.6 && (c.y1-c.y0)<=sp*1.3 && (c.x1-c.x0)>=sp*.25 && c.x1-z.x0<=sp*1.1 && c.y0>=z.y0+sp*.8 && c.y1<=z.y1+sp*.3;
  const G=[]; comps.forEach(c=>{ const g=G.find(z=>ov(c,z)>=nar(c,z)*.5 || (z===G[G.length-1] && z.parts.length===1 && flatJ(c,z)) || (z===G.find(q=>(q.x1-q.x0)>sp*.45) /* clave partida ao borrar liñas */ && ov(c,z)>=1 && c.y0<=z.y1 && c.y1>=z.y0 && (z.y1-z.y0)>=sp*2.5) || (small(c) && c.x0-z.x1<sp*.5 && c.x0>z.x0) || frag(c,z)); if(g){ g.x0=Math.min(g.x0,c.x0); g.x1=Math.max(g.x1,c.x1); g.y0=Math.min(g.y0,c.y0); g.y1=Math.max(g.y1,c.y1); g.n+=c.n; g.parts.push(c); } else G.push(Object.assign({parts:[c]},c)); });
  /* raia de comezo do sistema (ou un anaco dela, se a imaxe está torta); 0k: punta da chave do piano cortada no bordo do pentagrama (estreita, sae por riba ou por baixo e non cobre o pentagrama: a barra grosa da clave de do si) */
  const brTip=g=>(g.x1-g.x0)<=sp*.55 && g.x0<S.x0+sp*1.2 && (g.y1>S.bot+sp*.6 || g.y0<S.top-sp*.6) && ((g.y0>S.top+sp*.5 || g.y1<S.bot-sp*.5) || (g.y1-g.y0)>=sp*4.8 /* raia esvaída + chave, máis alta ca unha clave de do */);
  while(G.length && (((G[0].x1-G[0].x0)<=sp*.45 && (G[0].y1-G[0].y0)>=sp*3.5) || ((G[0].x1-G[0].x0)<=sp*.2 && (G[0].y1-G[0].y0)>=sp*1.2) || brTip(G[0]))) G.shift();
  /* 0.95 (páxina curvada): raia inicial do sistema recortada pola curvatura (2,6–3,5 espazos, fina, ao comezo, dentro do pentagrama) seguida dunha clave de sol: tomábase pola barra da clave de do (`OMR._noShortBar` desactívao) */
  if(!OMR._noShortBar && G.length>1){ const a=G[0], c=G[1], hh=(a.y1-a.y0)/sp; if((a.x1-a.x0)<=sp*.5 && hh>=2.6 && hh<3.5 && a.x0<S.x0+sp*.8 && a.y0>=S.top-sp*.5 && a.y1<=S.bot+sp*.5 && c.x0>a.x1 && (c.y1-c.y0)>=sp*4.6) G.shift(); }   /* só diante dunha clave de sol (≥ 4,6 espazos): a clave de do non a leva diante */
  /* clave partida en anacos que se solapan en horizontal (a de fa, ao borrar as liñas): xuntalos */
  /* (0k) nas fotos borrosas a clave engorda: se o primeiro anaco é estreito (o brazo de arriba da de fa), admítese algo máis de ancho */
  while(G.length>1 && Math.min(G[0].x1,G[1].x1)-Math.max(G[0].x0,G[1].x0)>=0 && Math.max(G[0].x1,G[1].x1)-Math.min(G[0].x0,G[1].x0)<=sp*((G[0].x1-G[0].x0)<sp*1.2 && (G[0].y1-G[0].y0)<sp*2.2 ? 3.1 : 2.7)){ const a=G[0], c=G.splice(1,1)[0];
    a.x0=Math.min(a.x0,c.x0); a.x1=Math.max(a.x1,c.x1); a.y0=Math.min(a.y0,c.y0); a.y1=Math.max(a.y1,c.y1); a.n+=c.n; a.parts.push(...c.parts); }
  /* clave de do: a barra grosa e o resto (barra fina e curvas) saen separados → xuntalos, se non, o resto parece o compás */
  if(G.length>1){ const a=G[0], c=G[1], tall=z=>(z.y1-z.y0)>=sp*3.4;
    if((a.x1-a.x0)<=sp*.8 && tall(a) && tall(c) && c.x0-a.x1<=sp*.6 && c.x1-a.x0<=sp*3.2){ G.splice(1,1); a.x1=c.x1; a.y0=Math.min(a.y0,c.y0); a.y1=Math.max(a.y1,c.y1); a.n+=c.n; a.parts.push(...c.parts); }
    /* 1.13 (fotos de lonxe): as dúas barras da clave de do saen xuntas (o primeiro anaco xa é ancho) e as curvas da dereita, separadas por 1–2 px, quedaban como outro bloque alto que se tomaba polo compás; despois as cifras de verdade líanse como barra dobre (compás baleiro de máis). As cifras do compás van ≥ 1 espazo despois da clave (`OMR._noCClefJoin` desactívao) */
    else if(!OMR._noCClefJoin && tall(a) && (a.y1-a.y0)<sp*4.6 && a.y0<=S.top+sp*.3 && a.y1>=S.bot-sp*.3 && (a.x1-a.x0)<=sp*2.2 && tall(c) && (c.y1-c.y0)<sp*4.6 && (c.x1-c.x0)<=sp*1.3 && c.x0>a.x1 && c.x0-a.x1<=sp*.25 && c.x1-a.x0<=sp*3.2){ G.splice(1,1); a.x1=c.x1; a.y0=Math.min(a.y0,c.y0); a.y1=Math.max(a.y1,c.y1); a.n+=c.n; a.parts.push(...c.parts); } }
  if(!G.length) return {clef:'treble', fifths:0, timeEnd:S.x0};
  const c0=G[0], H=(c0.y1-c0.y0)/sp;
  let clef='treble'; if(H<4.6){ clef = (c0.y1 < S.bot - sp*.6 || c0.parts.length>=2) ? 'bass' : 'alto'; if(H>3.6 && c0.y0<=S.top+sp*.3 && c0.y1>=S.bot-sp*.3) clef='alto'; }
  /* clave de sol con 8 debaixo (tenor): baixa máis ca unha clave de sol normal (~1,6 espazos) */
  if(clef==='treble' && c0.y1 > S.bot + sp*2.15 && c0.y1 < S.bot + sp*3.6) clef='treble8';
  else if(clef==='treble'){ const cx=(c0.x0+c0.x1)/2;   /* ou un "8" solto debaixo da clave */
    const e8=components(s,w,h,Math.max(0,c0.x0-2),Math.round(c0.y1-sp*.2),Math.min(w-1,c0.x1+2),Math.min(h-1,Math.round(S.bot+sp*3.8)),4)
      .find(c=>c.y0>S.bot+sp*.9 && c.y1<S.bot+sp*3.8-2 /* non a clave do pentagrama de abaixo (piano) */ && c.y0>c0.y1 /* nin a bóla da propia clave partida (1 bit) */ && (c.y1-c.y0)>=sp*.45 && (c.y1-c.y0)<=sp*1.4 && (c.x1-c.x0)>=sp*.3 && (c.x1-c.x0)<=sp*1.1 && Math.abs((c.x0+c.x1)/2-cx)<sp*.8);
    if(e8) clef='treble8'; }
  // armadura: compoñentes despois da clave, altos e estreitos
  let fifths=0, i=1, sharp=0, flat=0, endX=c0.x1, pos0=0, exp0=0, cPair=null; const accX=[];
  for(;i<G.length;i++){ let c=G[i], hh=(c.y1-c.y0)/sp, ww=(c.x1-c.x0)/sp;
    /* dúas alteracións que se tocan (escaneado con tinta corrida): partir pola columna con menos tinta */
    if(hh>=1.8 && hh<=5.2 && ww>1.3 && ww<2.8){ let bx=-1, bn=1e9; for(let x=Math.round(c.x0+(c.x1-c.x0)*.3);x<=Math.round(c.x0+(c.x1-c.x0)*.7);x++){ let n=0; for(let y=c.y0;y<=c.y1;y++) if(s[y*w+x]) n++; if(n<bn){ bn=n; bx=x; } }
      const box=(xa,xb)=>{ let y0=1e9,y1=-1; for(let y=c.y0;y<=c.y1;y++) for(let x=xa;x<=xb;x++) if(s[y*w+x]){ if(y<y0) y0=y; if(y>y1) y1=y; } return y1<0? null : {x0:xa,x1:xb,y0,y1,n:0,parts:c.parts}; };
      const a=box(c.x0,bx-1), z=box(bx+1,c.x1), acc=q=>q && (q.y1-q.y0)>=sp*1.8 && (q.y1-q.y0)<=sp*3.6 && (q.x1-q.x0)<=sp*1.3;
      const out=c.y0<S.top-sp*.6 || c.y1>S.bot+sp*.6;   /* as cifras do compás quedan dentro do pentagrama; dúas alteracións pegadas saen fóra */
      if(out && acc(a) && acc(z) && bn<=sp*.6){ G.splice(i,1,a,z); c=a; hh=(c.y1-c.y0)/sp; ww=(c.x1-c.x0)/sp; } }
    if(hh<1.8 || hh>3.6 || ww>1.3) break;
    // trazos verticais longos
    let strokes=0, inS=false; for(let x=c.x0;x<=c.x1;x++){ let run=0, mx=0; for(let y=c.y0;y<=c.y1;y++){ if(s[y*w+x]){ run++; if(run>mx) mx=run; } else run=0; } const isS=mx>=sp*1.5; if(isS&&!inS) strokes++; inS=isS; }
    const isSharp=strokes>=2; if((isSharp && flat) || (!isSharp && sharp)) break;   /* unha armadura non mestura */
    if(!isSharp){ const u=G[i+1];   /* a metade esquerda dun C partido (foto) parece un bemol */
      if(u && u.x0-c.x1<=sp*.45 && Math.abs(u.y0-c.y0)<sp*.5 && Math.abs(u.y1-c.y1)<sp*.5 && readSym(A,S,{x0:c.x0,x1:u.x1,y0:Math.min(c.y0,u.y0),y1:Math.max(c.y1,u.y1)})) break;
      /* 0.51: aínda que o C borroso non se recoñeza: dúas metades pegadas, da mesma altura e no centro do pentagrama (dous bemois da armadura van a alturas distintas) */
      if(!OMR._noCPair && u && u.x0-c.x1<=sp*.45 && Math.abs(u.y0-c.y0)<sp*.3 && Math.abs(u.y1-c.y1)<sp*.3 && Math.abs((c.y0+c.y1)/2-(S.top+S.bot)/2)<sp*.6 && u.x1-c.x0<=sp*2.4){ cPair={x1:u.x1}; break; } }
    /* posición esperada de cada alteración (meos-espazos desde a liña inferior, clave de sol): si mi la re sol do fa / fa do sol re la mi si */
    const k=sharp+flat, off={treble:0,bass:-2,alto:-1,tenor:1}[clef]||0;
    const exp=(isSharp?[8,5,9,6,3,7,4]:[4,7,3,6,2,5,1])[k]; const yc=isSharp?(c.y0+c.y1)/2:c.y1-sp*.55, pos=(S.bot-yc)/(sp/2);
    /* a primeira pode ir algo desprazada (o centro do glifo depende da fonte): as seguintes compáranse tamén co salto desde ela */
    if(exp==null || (k>0 && Math.abs(pos-(exp+off))>1.6 && Math.abs((pos-pos0)-(exp-exp0))>1.2)) break;
    if(k===0){ pos0=pos; exp0=exp; }
    if(isSharp) sharp++; else flat++; endX=c.x1; accX.push(c.x1); }
  fifths = sharp>=flat ? sharp : -flat;
  // compás: dúas pezas apiladas no centro do pentagrama
  let time=null, timeEnd=endX;
  const t=G[i]; if(t){ const hh=(t.y1-t.y0)/sp; const wAt=y=>{ let n=0; for(let x=t.x0;x<=t.x1;x++) if(s[Math.round(y)*w+x]) n++; return n; };   /* cifras: tinta ancha nas dúas metades (unha nota só ten a plica) */
    if(hh>2.8 && hh<4.6 && t.y0>=S.top-sp*.6 && t.y1<=S.bot+sp*.6 && (t.x1-t.x0)<=sp*2.6 && Math.max(wAt(S.top+sp*.8),wAt(S.top+sp*1.2))>=sp*.45 && Math.max(wAt(S.bot-sp*.8),wAt(S.bot-sp*1.2))>=sp*.45){ time={x0:t.x0,x1:t.x1,parts:t.parts}; timeEnd=t.x1;
      const holesIn=(ya,yb)=>{ const x0=t.x0-1, x1=t.x1+2, y0=Math.round(ya), y1=Math.round(yb), W=x1-x0, H=y1-y0; const inv=new Uint8Array(W*H);
        for(let y=0;y<H;y++) for(let x=0;x<W;x++) inv[y*W+x]=s[(y+y0)*w+x+x0]?0:1;
        return components(inv,W,H,0,0,W,H,Math.max(2,Math.round(sp*sp*.03))).filter(c=>c.x0>0&&c.y0>0&&c.x1<W-1&&c.y1<H-1).length; };
      const mid=(S.top+S.bot)/2; time.hTop=holesIn(Math.max(t.y0-1,S.top-sp*.6), mid); time.hBot=holesIn(mid, Math.min(t.y1+2,S.bot+sp*.6)); }
    /* cifras finas que ao borrar as liñas quedan en anacos (escaneados antigos): valen se se len coas liñas */
    if(!time && hh>2.8 && hh<4.6 && t.y0>=S.top-sp*.6 && t.y1<=S.bot+sp*.6 && (t.x1-t.x0)<=sp*2.6 && (t.x1-t.x0)>=sp*.9){ const tt={x0:t.x0,x1:t.x1,parts:t.parts}; if(OMR.readTime(A,S,tt)){ time=tt; timeEnd=t.x1; } }
    /* cifras ilexibles que en realidade son unha barra (inicio de repetición ao comezo do sistema): unha columna chea de alto a baixo */
    if(time && !OMR.readTime(A,S,time)){ let runs=0, inR=false, inkR=0, ink=0;
      for(let x=t.x0;x<=t.x1;x++){ let n=0, ms=0, mr=0, rr=0; for(let y=Math.round(S.top);y<=Math.round(S.bot);y++){ if(A.b[y*w+x]){ n++; rr=0; } else if(y>Math.round(S.top) && y<Math.round(S.bot)){ ms++; rr++; mr=Math.max(mr,rr); } } const full=n>=(S.bot-S.top)*.97 || (!OMR._noBarGap && ms<=3 && mr<=2);   /* 0.51: raia fina con 1–2 filas cortadas */ if(full&&!inR) runs++; inR=full; ink+=n; if(full) inkR+=n; }
      if(runs>=2 || (runs===1 && inkR>=ink*.8)){ time=null; timeEnd=endX; }   /* dúas raias enteiras (grosa e fina) ou unha raia e pouco máis */
      /* 0.56 (fotos de lonxe): a barra de inicio de repetición xuntada nunha raia grosa cos puntos pegados: raia enteira de ≥ 0,4 espazos ao comezo e, á dereita, só os dous puntos (pouca tinta nas filas das liñas 1, 3 e 5) */
      else if(time && !OMR._noRepHdr && runs===1){ let a=-1, z=-1; for(let x=t.x0;x<=t.x1;x++){ let n=0, ms=0, mr=0, rr=0; for(let y=Math.round(S.top);y<=Math.round(S.bot);y++){ if(A.b[y*w+x]){ n++; rr=0; } else if(y>Math.round(S.top) && y<Math.round(S.bot)){ ms++; rr++; mr=Math.max(mr,rr); } } if(n>=(S.bot-S.top)*.97 || (ms<=3 && mr<=2)){ if(a<0) a=x; z=x; } }
        /* á dereita da raia grosa: columnas case enteiras (a raia fina, con ocos) ou tinta só á altura dos puntos (2.º e 3.º espazo) */
        let out=0; for(let x=z+1;x<=t.x1;x++){ let n=0; for(let y=Math.round(S.top);y<=Math.round(S.bot);y++) if(A.b[y*w+x]) n++; if(n>=(S.bot-S.top)*.8) continue;
          for(let y=Math.round(S.top-sp*.5);y<=Math.round(S.bot+sp*.5);y++) if(s[y*w+x] && (y<S.top+sp*.9 || y>S.top+sp*3.1)) out++; }
        if(a>=0 && a-t.x0<=sp*.3 && z-a+1>=sp*.4 && t.x1-z<=sp*1.1 && out<=sp*.8){ time=null; timeEnd=endX; } }
      /* 0.73: unha soa peza estreita (≤ 1,3 espazos) que non se le como cifras é o silencio de negra do comezo do compás nun sistema sen compás, non o compás */
      if(time && !OMR._noRestHdr && t.parts.length===1 && (t.x1-t.x0+1)<=sp*1.3){ time=null; timeEnd=endX; } }
    /* C ou ¢: só se o símbolo se recoñece (se non, podería ser a primeira nota) */
    if(!time || !OMR.readTime(A,S,time)){ let c=t; const u=G[i+1];   /* C partido en dous anacos (foto): xuntalos */
      if(u && u.x0-t.x1<=sp*.45 && Math.abs(u.y0-t.y0)<sp*.5 && Math.abs(u.y1-t.y1)<sp*.5 && u.x1-t.x0<=sp*2.6) c={x0:t.x0, x1:u.x1, y0:Math.min(t.y0,u.y0), y1:Math.max(t.y1,u.y1), parts:[...t.parts,...u.parts]};
      let sy=readSym(A,S,c); if(!sy && c!==t){ c=t; sy=readSym(A,S,t); }
      if(sy){ time={x0:c.x0,x1:c.x1,parts:c.parts,sym:sy}; timeEnd=c.x1; } } }
  if(!time && cPair) timeEnd=cPair.x1;   /* C sen ler: que as súas metades non se lean como notas */
  if(OMR._dbgHdr) OMR._dbgHdr(G);
  return {clef, fifths, time, timeEnd, clefBox:c0, accX}; }

function barlines(A, S){
  const {s,b,w,h}=A, sp=S.sp, out=[]; const ya=Math.round(S.top+1), yb=Math.round(S.bot-1);
  /* 0.50: nas fotos a raia fina pode quedar cortada 1–2 filas ao binarizar: admítense ata 3 filas sen tinta, non máis de 2 seguidas */
  const tol=OMR._noBarGap? 0 : 3;
  const full=new Uint8Array(S.x1+3);   /* 0 non, 1 chea, 2 con ocos */
  /* 0.53 (fotos de lonxe): ademais, un só oco máis longo (ata 0,35 espazos), no interior (non nos extremos: a punta dunha plica), se o resto da raia está enteiro */
  const lg=OMR._noBarGap2||OMR._noBarGap? 0 : Math.max(3,Math.round(sp*.35));
  /* 0.78 (fotos): raia esvaída cun oco que a binarización deixou en branco pero que nos grises segue escuro (máis preto da tinta da propia raia ca do papel de ±5 px): o oco énchese (`OMR._noBarGray`) */
  const GG=A.g&&A.g.data, useG=GG && !OMR._noBarGray && sp>=8;
  const colOk=(x,inkAt)=>{ let ok=true, miss=0, run=0, big=0; for(let y=ya;y<=yb+1;y++) if(y<=yb && !inkAt(y)){ miss++; run++; } else { if(run>2){ if(!big && run<=lg && y-run>=ya+sp*.5 && y<=yb-sp*.5){ big=1; miss-=run; } else { ok=false; break; } } run=0; if(miss>tol){ ok=false; break; } }
    return ok? (miss||big? 2 : 1) : 0; };
  const grayFill=x=>{ if(x<6||x>=w-6) return null; const mg=y=>Math.min(GG[y*w+x-1],GG[y*w+x],GG[y*w+x+1]); const inkV=[]; for(let y=ya;y<=yb;y++) if(b[y*w+x]) inkV.push(mg(y)); if(inkV.length<(yb-ya+1)*.6) return null;
    inkV.sort((p,q)=>p-q); const ref=inkV[inkV.length>>1];
    return y=>{ if(b[y*w+x]) return true; const paper=Math.min(GG[y*w+x-5],GG[y*w+x+5]); return paper-ref>=40 && mg(y)<=(paper+ref)/2; }; };
  for(let x=S.x0;x<=S.x1;x++){ let ok=colOk(x,y=>b[y*w+x]);
    if(!ok && useG){ const f=grayFill(x); if(f && colOk(x,f)) ok=2; }
    if(ok) full[x]=ok;
    /* 0.60 (fotos de lonxe): raia esvaída a anacos (discontinua) → varios ocos interiores de ata 0,35 espazos, mirando a columna e a seguinte, se en total falta ≤ 0,6 espazos */
    else if(lg && !OMR._noBarDash){ let tot=0, r=0, bad=false; const ink=y=>b[y*w+x]||b[y*w+x+1], m=Math.round(sp*.6);
      /* nos ocos non pode haber tinta ao lado (± 0,6 espazos): a plica dun acorde, cortada entre cabezas, si a ten */
      const SS=A.s||b, side=y=>{ for(let k=x-m;k<=x+1+m;k++) if(SS[y*w+k]) return true; return false; };
      for(let y=ya;y<=yb+1 && !bad;y++){ if(y<=yb && !ink(y)){ tot++; r++; if(side(y)) bad=true; continue; } if(r>2 && (r>lg || y-r<ya+sp*.5 || y>yb-sp*.5)) bad=true; r=0; }
      if(!bad && tot<=sp*.6 && tot>0) full[x]=2; } }
  for(let x=S.x0;x<=S.x1;x++){ if(!full[x]) continue;
    if(full[x]===2 && [-2,-1,1,2].some(k=>full[x+k]===1)) continue;   /* os ocos só valen nunha raia que non ten ningunha columna chea ao lado (non xuntar a raia fina e a grosa dunha repetición) */
    // non debe saír do pentagrama (as plicas adoitan saír)
    const up=b[Math.round(S.top-sp*.7)*w+x], dn=b[Math.round(S.bot+sp*.7)*w+x];
    out.push({x, out:up||dn}); }
  const G=[]; out.forEach(o=>{ const g=G[G.length-1]; if(g && o.x-g.x1<=1){ g.x1=o.x; g.out=g.out||o.out; } else G.push({x0:o.x,x1:o.x,out:o.out}); });
  /* 0.56 (fotos de lonxe): a barra final ou de fin de repetición (fina + grosa xuntadas) pode medir ata 1 espazo; só ao final do pentagrama */
  /* 0.83 (fotos de lonxe): a barra de repetición a metade do pentagrama (raia fina gris xuntada coa grosa) tamén pode medir ata 1 espazo se ten os dous puntos ao lado (`OMR._noWideRep`) */
  const SS=A.s||b, dotAt=(x,y,dir)=>{ const r=Math.max(1,Math.round(sp*.15)); let n=0,t=0; for(let yy=Math.round(y)-r;yy<=Math.round(y)+r;yy++) for(let xx=x-r;xx<=x+r;xx++){ t++; if(SS[yy*w+xx]) n++; } if(n<t*.7) return false;
    /* o punto pode tocar a barra (foto borrosa): o ancho mídese só cara a fóra da barra */
    let a=x, c=x; const yy=Math.round(y); if(dir<0){ while(SS[yy*w+a-1] && x-a<sp) a--; if(x-a>sp*.6) return false; } else { while(SS[yy*w+c+1] && c-x<sp) c++; if(c-x>sp*.6) return false; }
    for(const dy of [-.5,.5]) for(let dx=-r;dx<=r;dx++) if(SS[Math.round(y+dy*sp)*w+x+dx]) return false; return true; };
  const repDots=g=>{ for(const [a,c,dir] of [[g.x0-sp*1.1,g.x0-sp*.15,-1],[g.x1+sp*.15,g.x1+sp*1.1,1]]) for(let x=Math.round(a);x<=Math.round(c);x++) if(x>2 && x<w-3 && dotAt(x,S.top+sp*1.5,dir) && dotAt(x,S.top+sp*2.5,dir)) return true; return false; };
  return G.filter(g=>(g.x1-g.x0+1)<=sp*.7 || (!OMR._noWideEnd && (g.x1-g.x0+1)<=sp*1.05 && g.x1>=S.x1-sp*.6) || (!OMR._noWideRep && !g.out && (g.x1-g.x0+1)<=sp*1.05 && repDots(g))); }

OMR.readStaff = function(A, S, si, hdr){
  const {s,w,h}=A, sp=S.sp;
  hdr = hdr || classifyHeader(A,S, S.x0+sp*14);
  /* puntillo: punto redondo, enteiro dentro da zona á dereita (non un anaco doutro símbolo) */
  /* 1.01: os puntos dunha barra de fin de repetición xusto despois da nota non son o seu puntillo */
  const repG=xr=>OMR._noRepDotX? null : BL.find(g=>g.repL && g.x0>xr && g.x0-xr<sp*2.8);
  const repRow=k=>{ const cy=(k.y0+k.y1)/2; return Math.abs(cy-S.top-sp*1.5)<sp*.4 || Math.abs(cy-S.top-sp*2.5)<sp*.4; };
  const repK=(xr,k)=>{ const g=repG(xr); return !!g && k.x0>g.repL-sp*.35 && k.x1<g.repL+sp*.35 && repRow(k); };
  /* puntillo pegado ao punto de repetición (unha mancha de dous puntos): quedar coa parte esquerda */
  const repTrim=(xr,k)=>{ const g=repG(xr); if(!g || !repRow(k) || k.x0>g.repL-sp*.35 || k.x1<g.repL-sp*.1) return k; const x1=Math.floor(g.repL-sp*.27); return x1>k.x0? {x0:k.x0, x1, y0:k.y0, y1:k.y1, n:k.n*(x1-k.x0+1)/(k.x1-k.x0+1)} : k; };
  const isDot=(xr, yc, rest)=>{ const X0=xr+sp*.15, X1=xr+sp*(rest?1.2:1.4), Y0=yc-sp*(rest?1.4:.85), Y1=yc+sp*(rest?.6:.6);
    const ok=k=>{ if(repK(xr,k)) return false; k=repTrim(xr,k); const kw=k.x1-k.x0+1, kh=k.y1-k.y0+1; /* 1.07 (fotos de lonxe): o puntillo engorda co desenfoque (alto ata 0,7 espazos, redondo e cheo) e pode subir 1 px por riba da xanela (`OMR._noBigDot`) */
      const big=!OMR._noBigDot && kw<=sp*.62 && kh<=sp*.7 && kw/kh>.6 && kw/kh<1.6 && k.n>=kw*kh*.6, yt=big? Math.max(1,sp*.07) : 0;
      if(!(k.x0>=X0 && k.x1<=X1 && k.y0>=Y0-yt && k.y1<=Y1+yt && kw>=sp*.28 && kh>=sp*.28 && (kh<=sp*.62 || big))) return false;
      if(big || (kw<=sp*.62 && kw/kh>.6 && kw/kh<1.6 && k.n>=kw*kh*.55)) return true;
      return kw<=sp*.8 && kh>=sp*.36 && kw/kh<1.9 && k.n>=kw*kh*.45 && k.n>=sp*sp*.12; };   /* puntillo co arranque fino dunha ligadura pegado */
    if(OMR._dbgDot) OMR._dbgDot(xr,yc,rest,components(s,w,h,X0-sp*.6,Y0-sp*.6,X1+sp*.6,Y1+sp*.6,2),{X0,X1,Y0,Y1,sp});
    if(components(s,w,h,X0-sp*.6,Y0-sp*.6,X1+sp*.6,Y1+sp*.6,2).some(ok)) return true;
    if(rest || OMR._noDotFix) return false;
    /* 0.47 (fotos): o puntillo pegado á cabeza por un resto fino de liña (1–2 filas) → quitar os trazos horizontais finos
       (carreira vertical curta) e volver mirar; e un pouco máis arriba (nota nunha liña: o puntillo vai no espazo de enriba) */
    const ax=Math.max(0,Math.round(X0-sp*.6)), ay=Math.max(0,Math.round(yc-sp*1.6)), bx=Math.min(w,Math.round(X1+sp*.6)), by=Math.min(h,Math.round(Y1+sp*.6)), LW=bx-ax, LH=by-ay; if(LW<2||LH<2) return false;
    const L=new Uint8Array(LW*LH), mr=Math.max(3,Math.round(sp*.2));
    for(let x=0;x<LW;x++){ let y=0; while(y<LH){ if(!s[(y+ay)*w+x+ax]){ y++; continue; } let z=y; while(z<LH && s[(z+ay)*w+x+ax]) z++; if(z-y>=mr) for(let k=y;k<z;k++) L[k*LW+x]=1; y=z; } }
    const Y0b=yc-sp*1.0;
    /* 1.07: e tamén sen os trazos verticais finos (carreira horizontal < mr: o rabo de 1–2 px que deixa a liña borrada baixo o puntillo; `OMR._noDotTail`) */
    const L2=OMR._noDotTail? null : new Uint8Array(LW*LH); if(L2) for(let y=0;y<LH;y++){ let x=0; while(x<LW){ if(!L[y*LW+x]){ x++; continue; } let z=x; while(z<LW && L[y*LW+z]) z++; if(z-x>=mr) for(let k=x;k<z;k++) L2[y*LW+k]=1; x=z; } }
    return [L,L2].some(M=>M && components(M,LW,LH,0,0,LW,LH,2).some(k=>{ const g={x0:k.x0+ax,x1:k.x1+ax,y0:k.y0+ay,y1:k.y1+ay,n:k.n}, kw=g.x1-g.x0+1, kh=g.y1-g.y0+1;
      return !repK(xr,g) && g.x0>=X0 && g.x1<=X1 && g.y0>=Y0b && g.y1<=Y1 && kw>=sp*.3 && kh>=sp*.3 && kw<=sp*.62 && kh<=sp*.62 && kw/kh>.6 && kw/kh<1.6 && g.n>=kw*kh*.6; })); };
  const clef=hdr.clef; let startX=hdr.timeEnd+sp*.4;
  // cabezas
  let heads=(A.hand ? handHeads(A,S) : headCandidates(A,S)).filter(c=>c.x>startX);
  // barras de compás: liñas que cobren o pentagrama e non teñen cabeza ao lado
  /* 0.51: unha plica de acorde que cruza o pentagrama pegada a un bloque de cabezas que non se separaron (fotos): na imaxe sen liñas, a tinta arredor da raia é ancha (≥ 0,9 espazos) en ≥ 0,8 espazos de filas seguidas → non é barra */
  const blobBar=g=>{ if(OMR._noBlobBar) return false; let run=0, best=0; const xm=Math.round((g.x0+g.x1)/2);
    for(let y=Math.round(S.top-sp*.6);y<=Math.round(S.bot+sp*.6);y++){ if(!s[y*w+xm]){ run=0; continue; } let a=xm, b=xm; while(a>0 && s[y*w+a-1] && xm-a<sp*2) a--; while(b<w-1 && s[y*w+b+1] && b-xm<sp*2) b++;
      if(b-a+1>=sp*.9){ run++; if(run>best) best=run; } else run=0; }
    if(best>=sp*.8) return true;
    /* 0.60 (fotos de lonxe): acorde de brancas apiladas cuxas cabezas se xuntan nun bloque con ocos (o branco de dentro de cada cabeza) → a tinta conta ata 0,45 espazos de oco; só para raias que saen do pentagrama (plicas) */
    if(OMR._noHollowBlob || !g.out) return false; const gap=Math.max(2,Math.round(sp*.45)); run=0; best=0;
    /* 0.67: a plica toca as cabezas: o primeiro oco despois da raia só pode ser de max(2; 0,15 espazos) (unha barra con becuadros e un acorde de redondas xusto despois non é plica: PDF de MuseScore) */
    const g1=Math.max(2,Math.round(sp*.15));
    for(let y=Math.round(S.top-sp*.6);y<=Math.round(S.bot+sp*.6);y++){ if(!s[y*w+xm]){ run=0; continue; } const ext=dir=>{ let x=xm, e=xm, miss=0, touch=!!OMR._noBlobTouch; while(Math.abs(x-xm)<sp*2){ x+=dir; if(x<0||x>=w) break; const inL=x>=g.x0 && x<=g.x1; if(s[y*w+x]){ e=x; miss=0; if(!inL) touch=true; } else if(++miss>(touch||inL?gap:g1)) break; } return e; };
      const a=ext(-1), b=ext(1); if(b-a+1>=sp*.9){ run++; if(run>best) best=run; } else run=0; }
    return best>=sp*1.6; };
  /* 0.51: unha «cabeza» fóra do pentagrama (o segno, un texto) só anula a barra se a raia chega ata ela (plica dunha nota con liñas adicionais) */
  const reach=(g,c)=>{ if(OMR._noHeadReach || (c.y>=S.top-sp*.5 && c.y<=S.bot+sp*.5)) return true; const up=c.y<S.top, y0=Math.round(up? c.y+sp*.4 : S.bot), y1=Math.round(up? S.top : c.y-sp*.4); let miss=0;
    for(let y=y0;y<=y1;y++){ let k=0; for(let x=g.x0-1;x<=g.x1+1;x++) if(A.b[y*w+x]) k=1; if(!k && ++miss>2) return false; } return true; };
  /* 0.52: dúas raias finas pegadas que non saen do pentagrama son unha barra dobre (non plicas): unha «cabeza» ao lado (o becuadro cheo dunha armadura borrosa) non a anula */
  /* 0.57 (fotos de lonxe): o ancho total cóntase coas dúas raias enteiras (+1 px) e basta con 0,3 espazos (barra dobre apertada na foto) */
  /* 0.74 (fotos): entre as dúas raias ten que haber papel: se todas as columnas do medio teñen tinta en ≥ 50 % do pentagrama (imaxe sen liñas) é unha soa raia partida (a plica dunha nota), non unha barra dobre (`OMR._noDblGap`) */
  const gapInk=(a,b)=>{ if(OMR._noDblGap) return false; const y0=Math.round(S.top), y1=Math.round(S.bot); for(let x=a;x<=b;x++){ let n=0; for(let y=y0;y<=y1;y++) if(s[y*w+x]) n++; if(n<(y1-y0+1)*.5) return false; } return a<=b; };
  const RB=barlines(A,S), dblPair=g=>!OMR._noDblPair && !g.out && RB.some(o=>o!==g && !o.out && Math.max(o.x0-g.x1,g.x0-o.x1)>=2 && Math.max(o.x1,g.x1)-Math.min(o.x0,g.x0)+(OMR._noDblW?0:1)>=sp*(OMR._noDblW?.35:.3) && Math.max(o.x0-g.x1,g.x0-o.x1)<=sp*.8 && (!gapInk(Math.min(g.x1,o.x1)+1, Math.max(g.x0,o.x0)-1) || wideJoin(g,o)));
  /* 0.55 (fotos de lonxe): unha raia de ≥ 0,35 espazos de ancho que cobre o pentagrama enteiro e non sae del é unha barra dobre xuntada (ou grosa), non unha plica: o bemol pegado dun cambio de armadura non a anula */
  /* 0.74 (fotos de lonxe): a raia ten que chegar ás dúas liñas de fóra (±0,2 espazos, imaxe sen liñas): a plica engordada dunha nota coa plica abaixo desde o espazo de arriba remata antes da 1.ª liña e non é barra (`OMR._noWideReach`) */
  const fullH=g=>{ if(OMR._noWideReach) return true; let a=1e9, b=-1; for(let x=g.x0;x<=g.x1;x++) for(let y=Math.round(S.top-sp*.5);y<=Math.round(S.bot+sp*.5);y++) if(s[y*w+x]){ if(y<a) a=y; if(y>b) b=y; } return a<=S.top+sp*.2 && b>=S.bot-sp*.2; };
  const wideBar=g=>!OMR._noWideBar && !g.out && (wideW(g)>=Math.max(4,sp*.35)) && fullH(g);
  /* 0.74: as dúas raias xuntadas pola foto (barra dobre apertada e borrosa) valen se o conxunto é unha barra ancha que chega ás dúas liñas de fóra (a plica partida non) */
  /* 0.78 (fotos de lonxe): o ancho mídese coa tinta real ao lado das dúas raias (columnas con tinta en ≥ 50 % do pentagrama, ata 2 px por lado): a barra dobre borrosa mide máis ca as columnas enteiras que atopa `barlines` (`OMR._noJoinExt`) */
  const colFrac=x=>{ const y0=Math.round(S.top), y1=Math.round(S.bot); let n=0; for(let y=y0;y<=y1;y++) if(s[y*w+x]) n++; return n/(y1-y0+1); };
  const colFull=x=>{ const y0=Math.round(S.top), y1=Math.round(S.bot); let n=0; for(let y=y0;y<=y1;y++) if(s[y*w+x]) n++; return n>=(y1-y0+1)*.5; };
  /* 0.93 (fotos de lonxe): a barra dobre xuntada nunha banda gris mídese tamén coa tinta real a cada lado (ata 2 px por lado, coma `wideJoin`; só se a raia xa mide ≥ max(3 px; ¼ de espazo) e a banda queda illada, con < 15 % de tinta nas dúas columnas de cada lado: a plica cunha cabeza e unha barra de unión ao lado non): `barlines` só colle as columnas enteiras do medio (`OMR._noWideExt`) */
  const wideW=g=>{ let a=g.x0, b=g.x1; if(!OMR._noWideExt && b-a+1>=Math.max(3,sp*.25)){ for(let k=0;k<2 && colFull(a-1);k++) a--; for(let k=0;k<2 && colFull(b+1);k++) b++; if(Math.max(colFrac(a-1),colFrac(a-2),colFrac(b+1),colFrac(b+2))>=.15){ a=g.x0; b=g.x1; } } if(OMR._dbgW) OMR._dbgW(g,a,b); return b-a+1; };
  const wideJoin=(g,o)=>{ const j={x0:Math.min(g.x0,o.x0), x1:Math.max(g.x1,o.x1)};
    if(!OMR._noJoinExt){ for(let k=0;k<2 && colFull(j.x0-1);k++) j.x0--; for(let k=0;k<2 && colFull(j.x1+1);k++) j.x1++; }
    return (j.x1-j.x0+1)>=Math.max(4,sp*.35) && fullH(j); };
  /* 0.99 (fotos de lonxe): unha raia cuxo extremo (á altura da 1.ª ou da 5.ª liña) leva pegada unha barra de unión (tinta seguida cara a un lado ≥ 2 espazos, de ≥ max(3 px; 0,3 espazos) de groso, que empeza ≤ 1 px da raia) é a plica dunha nota con barras cuxa cabeza se perdeu (pegada á súa alteración), non unha barra de compás: compás de máis e todo desprazado (`OMR._noBeamBar`) */
  const beamBar=g=>{ if(OMR._noBeamBar) return false; const th=Math.max(3,Math.round(sp*.3)), L=Math.round(sp*2);
    const side=(yE,dir)=>{ const ya=Math.round(yE-sp*.9), yb=Math.round(yE+sp*.9); let miss=0;
      for(let k=1;k<=L;k++){ const x=dir>0? g.x1+k : g.x0-k; if(x<0||x>=w) return false; let best=0, run=0; for(let y=ya;y<=yb;y++){ if(s[y*w+x]){ run++; if(run>best) best=run; } else run=0; }
        if(best>=th && best<=sp*1.1) miss=0; else if(k<=1 || ++miss>2) return false; } return true; };
    return [S.top,S.bot].some(yE=>side(yE,1)||side(yE,-1)); };
  /* 1.02 (fotos de lonxe): a plica engordada dunha nota con barras (cabeza fóra do pentagrama, barra de unión pegada ao extremo) mide coma unha barra dobre xuntada (`wideBar`), pero a barra de unión pegada xa di que é plica: `beamBar` vale tamén para as raias anchas (`OMR._noBeamWide`) */
  let bars=RB.filter(g=>g.x0>startX-sp*.2 && (dblPair(g) || wideBar(g) || !heads.some(c=>Math.abs((c.l+c.r)/2-(g.x0+g.x1)/2)<sp*1.1 && (c.r>=g.x0-sp*.3 && c.l<=g.x1+sp*.3) && reach(g,c))) && (dblPair(g) || wideBar(g) || !blobBar(g)) && (dblPair(g) || (wideBar(g) && OMR._noBeamWide) || !beamBar(g)));
  if(OMR._dbgBars) OMR._dbgBars(RB, bars, heads, startX);
  // agrupar barras dobres
  /* 0.56: unha barra xa completa (fina + grosa: final ou fin de repetición) non colle a raia seguinte se está separada (as cifras dun cambio de compás xusto despois) */
  const isThick=l=>(l.x1-l.x0+1)>=Math.max(3,sp*.3), done=(p,g)=>!OMR._noBarDone && p.lines.length>=2 && isThick(p.lines[p.lines.length-1]) && !isThick(p.lines[p.lines.length-2]) && g.x0-p.x1>sp*.6;
  const BL=[]; bars.forEach(g=>{ const p=BL[BL.length-1]; if(p && g.x0-p.x1<sp*1.2 && !done(p,g)){ p.x1=g.x1; p.double=true; p.lines.push(g); } else BL.push(Object.assign({lines:[g]},g)); });
  /* tipo de barra: simple, dobre, final (fina+grosa), e puntos de repetición á esquerda (fin) ou á dereita (inicio) */
  /* puntos de repetición: unha mancha redonda en cada un dos dous espazos centrais, á mesma x, e baleiro enriba e debaixo de cada unha */
  const blob=(xc,yc)=>{ const r=Math.max(1,Math.round(sp*.15)); let n=0,t=0; for(let y=Math.round(yc)-r;y<=Math.round(yc)+r;y++) for(let x=Math.round(xc)-r;x<=Math.round(xc)+r;x++){ t++; if(s[y*w+x]) n++; }
    if(n<t*.7) return false; const o=Math.round(sp*.5); let e=0; for(let dx=-r;dx<=r;dx++){ if(s[Math.round(yc-o)*w+Math.round(xc)+dx]) e++; if(s[Math.round(yc+o)*w+Math.round(xc)+dx]) e++; } if(e<=r) return true;
    /* 0.51 (fotos): o puntillo borroso pégase ao resto da liña de enriba ou de abaixo: mirar tamén a 0,7 espazos */
    if(OMR._noRepDot) return false; const cnt=yy=>{ let k=0; for(let dx=-r;dx<=r;dx++) if(s[Math.round(yy)*w+Math.round(xc)+dx]) k++; return k; };
    return Math.min(cnt(yc-o),cnt(yc-sp*.7))+Math.min(cnt(yc+o),cnt(yc+sp*.7))<=r; };
  /* 0.56 (fotos de lonxe): os puntos poden quedar uns píxeles desprazados (o borde do pentagrama medido na foto): probar tamén ±0,1 e ±0,2 espazos */
  const DY=OMR._noRepShift? [0] : [0,1,-1,2,-2].map(k=>Math.round(k*sp*.1)).filter((v,i,a)=>a.indexOf(v)===i);
  const narrow=(xc,yc)=>{ const y=Math.round(yc), x=Math.round(xc); let a=x, b=x; while(s[y*w+a-1] && x-a<sp) a--; while(s[y*w+b+1] && b-x<sp) b++; return b-a+1<=sp*.75; };   /* un punto, non unha cabeza */
  const pair=(xa,xb)=>{ for(const dy of DY) for(let x=Math.round(xa);x<=Math.round(xb);x++) if(blob(x,S.top+sp*1.5+dy) && blob(x,S.top+sp*2.5+dy) && (!dy || (narrow(x,S.top+sp*1.5+dy) && narrow(x,S.top+sp*2.5+dy)))) return x; return false; };
  BL.forEach(g=>{ const W=g.lines.map(l=>l.x1-l.x0+1), thick=W.map(v=>v>=Math.max(3,sp*.3));
    g.kind = g.lines.length<2 ? (thick[0]?'thick':'single') : (thick[0]&&!thick[thick.length-1]) ? 'start' : (!thick[0]&&thick[thick.length-1]) ? 'final' : 'double';
    const L=[g.x0-sp*1.1, g.x0-sp*.2], R=[g.x1+sp*.2, g.x1+sp*1.1];
    const pl = g.kind==='single'||g.kind==='double' ? false : pair(L[0],L[1]); if(pl){ const y=Math.round(S.top+sp*1.5); let a=pl, b=pl; while(a>0 && s[y*w+a-1] && pl-a<sp) a--; while(b<w-1 && s[y*w+b+1] && b-pl<sp) b++; g.repL=(a+b)/2; }   /* 1.01: centro dos puntos de repetición (pair devolve o primeiro x co punto) */
    g.rep = g.kind==='single'||g.kind==='double' ? '' : (pl?'e':'')+(pair(R[0],R[1])?'s':''); });   /* a barra de repetición sempre leva unha raia grosa (os puntillos das notas non contan) */
  const ev=[];
  /* cambio de armadura despois dunha barra (0.28): becuadros que anulan e/ou sostidos ou bemois nas posicións da armadura,
     seguidos, antes da primeira nota. Unha soa alteración diante dunha cabeza á súa altura é dunha nota, non armadura */
  { const off={treble:0,treble8:0,bass:-2,alto:-1,tenor:1}[clef]||0;
    const strokesOf=c=>{ const st=[]; let inS=false; for(let x=c.x0;x<=c.x1;x++){ let run=0, mx=0, top=0, end=0; for(let y=c.y0;y<=c.y1;y++){ if(s[y*w+x]){ run++; if(run>mx){ mx=run; end=y; top=y-run+1; } } else run=0; }
      const isS=mx>=sp*1.3; if(isS&&!inS) st.push({top,end,x}); inS=isS; } return st; };
    const accType=(c,st)=>{ st=st||strokesOf(c); let t=null;
      if(st.length>=2){ const L=st[0], Rr=st[st.length-1]; t=(Rr.top-L.top>sp*.3 && (Rr.end-L.end>sp*.3 || Rr.top-L.top>sp*.5))? 'n' : '#';   /* o pé do becuadro pode quedar cortado ao borrar unha liña */
        /* 0.54: becuadro cheo e cortado polas liñas (a carreira máis longa de cada raia non chega ao extremo): extremos da tinta en cada raia */
        if(t==='#' && !OMR._noNatExt){ const ext=x0=>{ let t0=1e9,b0=-1; for(let x=Math.max(c.x0,x0);x<=Math.min(c.x1,x0+2);x++) for(let y=c.y0;y<=c.y1;y++) if(s[y*w+x]){ if(y<t0) t0=y; if(y>b0) b0=y; } return [t0,b0]; }, a=ext(L.x), b=ext(Rr.x);
          if(b[0]-a[0]>sp*.5 && b[1]-a[1]>sp*.3) t='n'; }
        /* 0.61: becuadro borroso cun oco no medio da raia dereita (a primeira columna da raia dereita aínda é curta): comparar a carreira máis longa da primeira e da última columna de raia */
        if(t==='#' && !OMR._noNatEdge){ const runAt=x=>{ let run=0,mx=0,end=0; for(let y=c.y0;y<=c.y1;y++){ if(s[y*w+x]){ run++; if(run>mx){ mx=run; end=y; } } else run=0; } return mx>=sp*1.3? [end-mx+1,end] : null; };
          let a=null,b=null; for(let x=c.x0;x<=c.x1&&!a;x++) a=runAt(x); for(let x=c.x1;x>=c.x0&&!b;x--) b=runAt(x);
          if(a && b && b[0]-a[0]>sp*.4 && b[1]-a[1]>sp*.4) t='n'; } }
      else if(st.length===1 && !OMR._noBlobNat && (()=>{ const tb=(xa,xb)=>{ let t0=1e9,b0=-1; for(let x=xa;x<=xb;x++) for(let y=c.y0;y<=c.y1;y++) if(s[y*w+x]){ if(y<t0) t0=y; if(y>b0) b0=y; } return [t0,b0]; }, W3=Math.max(1,Math.round((c.x1-c.x0)/3)), L=tb(c.x0,c.x0+W3-1), R=tb(c.x1-W3+1,c.x1);
          if(R[1]-L[1]>sp*.3 && R[0]-L[0]>sp*.3) return true; if(OMR._noBlobNat2) return false;
          /* 0.54: os mesmos extremos pero só das filas onde a terza parte está chea (≥ 60 %): as manchiñas soltas do borrón non contan */
          const tbB=(xa,xb)=>{ const need=Math.max(1,Math.ceil((xb-xa+1)*.6)); let t0=1e9,b0=-1; for(let y=c.y0;y<=c.y1;y++){ let k=0; for(let x=xa;x<=xb;x++) if(s[y*w+x]) k++; if(k>=need){ if(y<t0) t0=y; b0=y; } } return [t0,b0]; }, LB=tbB(c.x0,c.x0+W3-1), RB=tbB(c.x1-W3+1,c.x1);
          if(LB[1]>=0 && RB[1]>=0 && RB[1]-LB[1]>sp*.3 && RB[0]-LB[0]>sp*.3) return true; if(OMR._noBlobNat3) return false;
          /* 0.88: becuadro cheo partido dun veciño pegado: a raia dereita (filas cheas) mide ≥ 1,6 espazos, empeza > 0,3 máis abaixo e remata á altura da esquerda ou máis abaixo (a barriga do bemol só mide ~1 espazo; no sostido a dereita empeza máis arriba) */
          return LB[1]>=0 && RB[1]>=0 && RB[1]-RB[0]>=sp*1.6 && RB[0]-LB[0]>sp*.3 && RB[1]-LB[1]>=-sp*.1; })()) t='n';   /* 0.52: becuadro cheo (borroso): a raia da esquerda sobe máis e a da dereita baixa máis (no bemol non baixa) */
      else if(st.length===1){ const yb0=Math.round(st[0].end-sp*.9); let far=0; for(let y=Math.max(c.y0,yb0);y<=st[0].end;y++) for(let x=st[0].x+1;x<=c.x1;x++) if(s[y*w+x]) far=Math.max(far,x-st[0].x); if(far>=sp*.4) t='b';
        /* 0.65: un silencio de negra tras a barra (MuseScore, Leland) tamén ten unha carreira vertical longa e tinta á dereita abaixo: no bemol a plica está no bordo esquerdo
           (a proba «parte de arriba estreita» rompía os bemoles borrosos das fotos) */
        if(t==='b' && !OMR._noFlatShape && st[0].x-c.x0>sp*.25) t=null; }
      return t; };
    BL.forEach(g=>{ const xa=g.x1+1, xb=Math.min(OMR._noKeyPast? S.x1-1 : Math.min(w-1,Math.round(S.x1+sp*1.2)), g.x1+sp*9); if(xb-xa<sp*1.5) return;   /* 0.54: a armadura de cortesía pode pasar do final medido do pentagrama (liñas esvaídas no extremo) */
      /* as alteracións sobre unha liña quedan partidas ao borrar as liñas: xuntar os anacos co mesmo ancho */
      const raw=components(s,w,h,xa,S.top-sp*2,xb,S.bot+sp*2,Math.round(sp*sp*.03)).sort((a,b)=>a.x0-b.x0), cs=[];
      raw.forEach(k=>{ const q=cs.find(z=>{ const ov=Math.min(z.x1,k.x1)-Math.max(z.x0,k.x0), W=Math.max(z.x1,k.x1)-Math.min(z.x0,k.x0);
          /* 0.59: bemol partido ao borrar a liña: a plica (estreita e alta) e a barriga (baixa, na metade de abaixo da plica, á dereita) separadas ata ¼ de espazo */
          const flatJ=!OMR._noFlatJoin && ov>=-sp*.25 && W<=sp*1.1 && z.x1-z.x0<=sp*.4 && z.y1-z.y0>=sp*1.6 && k.x0>z.x1 && k.y1-k.y0<=sp*1.3 && k.y1-k.y0>=sp*.6 && k.x1-k.x0>=sp*.3 && k.y0>=z.y0+sp*.8 && k.y1<=z.y1+sp*.3;
          return ( (ov>=Math.min(z.x1-z.x0,k.x1-k.x0)*.5 && W<=sp*1.3) || (ov>=-sp*.15 && W<=sp*1.1 && Math.min(z.y1,k.y1)>Math.max(z.y0,k.y0)) || flatJ ) &&Math.max(z.y1,k.y1)-Math.min(z.y0,k.y0)<=sp*3.7 && Math.max(z.y0,k.y0)-Math.min(z.y1,k.y1)<=sp*.4; });
        if(q){ q.x0=Math.min(q.x0,k.x0); q.x1=Math.max(q.x1,k.x1); q.y0=Math.min(q.y0,k.y0); q.y1=Math.max(q.y1,k.y1); q.n+=k.n; } else cs.push({x0:k.x0,x1:k.x1,y0:k.y0,y1:k.y1,n:k.n}); });
      const okAcc=k=>{ const hh=(k.y1-k.y0)/sp, ww=(k.x1-k.x0)/sp; return hh>=1.6 && hh<=3.7 && ww>=.35 && ww<=1.3 && k.n>=sp*sp*.12; };
      /* 0.89: alén do final medido do pentagrama as liñas non se borran: o anaco de liña pegado á dereita da última alteración da cortesía (columnas con só o groso dunha liña) non conta */
      /* 0.92: tamén ata 0,8 espazos antes do final medido (páxina curvada: a liña desvíase uns px no extremo e non se borra enteira); entón córtase como moito 0,9 espazos */
      if(!OMR._noLineTail){ const lmax=Math.max(2,(A.lt||2)+1); cs.forEach(k=>{ const near=!OMR._noLineTail2 && k.x1<=S.x1 && k.x1>=S.x1-sp*.8; if(k.x1<=S.x1 && !near) return;
        /* 1.08: só a tinta unida ao compoñente (un anaco de liña solto dentro do recadro, p. ex. por riba da barriga do bemol, non conta; `OMR._noTailMask`) */
        const xlo=near? Math.max(k.x0+sp*.35, k.x1-sp*.9) : Math.max(k.x0+sp*.35, S.x1-2);
        let M=null; if(!OMR._noTailMask){ const W=k.x1-k.x0+1, H=k.y1-k.y0+1; M=new Uint8Array(W*H); const q=[]; for(let y=k.y0;y<=k.y1;y++) for(let x=k.x0;x<=Math.min(k.x1,Math.floor(xlo));x++) if(s[y*w+x]){ M[(y-k.y0)*W+x-k.x0]=1; q.push(x,y); }
          while(q.length){ const y=q.pop(), x=q.pop(); for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const xx=x+dx, yy=y+dy; if(xx<k.x0||xx>k.x1||yy<k.y0||yy>k.y1) continue; const i=(yy-k.y0)*W+xx-k.x0; if(M[i]||!s[yy*w+xx]) continue; M[i]=1; q.push(xx,yy); } } }
        const vr=(x,y)=>{ let a=y, b=y; while(a>k.y0 && s[(a-1)*w+x]) a--; while(b<k.y1 && s[(b+1)*w+x]) b++; return b-a+1; };   /* tinta solta alta (outro anaco da alteración) segue contando */
        const ink=(x,y)=> !s[y*w+x]? 0 : M? (M[(y-k.y0)*(k.x1-k.x0+1)+x-k.x0] || vr(x,y)>lmax) : 1;
        const col=x=>{ let n=0; for(let y=k.y0;y<=k.y1;y++) if(ink(x,y)) n++; return n; };
        let x1=k.x1; while(x1>xlo && col(x1)<=lmax) x1--; if(x1===k.x1) return;
        let y0=1e9,y1=-1,n=0; for(let y=k.y0;y<=k.y1;y++) for(let x=k.x0;x<=x1;x++) if(ink(x,y)){ n++; if(y<y0) y0=y; if(y>y1) y1=y; } if(y1<0) return; Object.assign(k,{x1,y0,y1,n}); }); }
      /* 0.52: dúas alteracións pegadas (becuadros ou sostidos borrosos nas fotos) → partir pola columna onde as dúas metades son alteracións */
      if(!OMR._noKeySplit) for(let i=cs.length-1;i>=0;i--){ const k=cs[i], hh=(k.y1-k.y0)/sp, ww=(k.x1-k.x0)/sp; if(!(hh>=1.6 && hh<=4.6 && ww>1.3 && ww<=2.7)) continue;
        const box=(x0,x1)=>{ let y0=1e9,y1=-1,n=0; for(let y=k.y0;y<=k.y1;y++) for(let x=x0;x<=x1;x++) if(s[y*w+x]){ n++; if(y<y0) y0=y; if(y>y1) y1=y; } return {x0,x1,y0,y1,n}; };
        let best=null; const mg=Math.max(1,Math.round(sp*.12)); for(let xs=Math.round(k.x0+sp*.5); xs<=k.x1-sp*.5; xs++){ const a=box(k.x0,xs-1-mg), b=box(xs+mg,k.x1);   /* sen as columnas do corte: os trazos das dúas poden solaparse */ if(!okAcc(a)||!okAcc(b)) continue;
          const ta=accType(a), tb=accType(b); if(!ta||!tb) continue; let ink=0; for(let y=k.y0;y<=k.y1;y++) if(s[y*w+xs]) ink++; ink=Math.abs((xs-k.x0)-(k.x1-xs))+ink*.1; if(Math.min(xs-k.x0,k.x1-xs)<sp*.6) ink+=1e4;   /* as dúas da mesma largura */   /* as dúas metades enteiras antes ca un corte que deixa unha raia fóra */
          if(!best||ink<best.ink) best={a,b,ink}; }
        if(best && best.ink>=1e4) best=null;
        if(OMR._dbgSplit) OMR._dbgSplit(k,best);
        if(best) cs.splice(i,1,best.a,best.b); }
      if(OMR._dbgCs) OMR._dbgCs(g,raw,cs);
      for(let i=cs.length-1;i>=0;i--) if(!okAcc(cs[i])) cs.splice(i,1);
      cs.sort((a,b)=>a.x0-b.x0);
      const run=[]; let last=xa, nat=0, sh=0, fl=0;
      for(let ci=0;ci<cs.length;ci++){ const c=cs[ci]; if(c.x0-last>sp*(run.length?1.0:1.4)) break; if(run.length && c.x0<run[run.length-1].x0+sp*.3) break;   /* encima doutra: acorde de alteracións, non armadura */
        /* 0.58: C ou ¢ dun cambio de compás (enteiro ou partido en dúas metades ao borrar as liñas) non é un bemol */
        if(!OMR._noKeySym){ const u=cs[ci+1]; if(readSym(A,S,c) || (u && u.x0-c.x1<=sp*.45 && Math.abs(u.y0-c.y0)<sp*.5 && Math.abs(u.y1-c.y1)<sp*.5 && readSym(A,S,{x0:c.x0,x1:u.x1,y0:Math.min(c.y0,u.y0),y1:Math.max(c.y1,u.y1)}))) break; }
        const st=strokesOf(c); let t=accType(c,st);
        /* 0.93 (fotos de lonxe, cortesía): despois dun bemol non pode vir un becuadro: un «becuadro» de dúas raias coa dereita curta (< 1,5 espazos) que remata á altura da esquerda (±0,2) é un bemol de barriga grosa (`OMR._noFlatAfter`; sen bemol antes non se toca: rompía escáner e curva) */
        if(t==='n' && fl && !OMR._noFlatAfter && st.length===2){ const L=st[0], Rr=st[1]; if(Rr.end-Rr.top<sp*1.5 && Math.abs(Rr.end-L.end)<=sp*.2 && Rr.x-L.x<=sp*.8) t='b'; }
        if(OMR._dbgKey) OMR._dbgKey(g,c,st,t);
        if(!t && !run.length && !OMR._noKeyBar2 && st.length===1 && c.x1-c.x0<=sp*.55 && c.x0-g.x1<=sp*.8){ last=c.x1; continue; }   /* 0.52: a outra raia da barra dobre (borrosa, separada da barra lida) */
        if(!t) break;
        if(t==='n'){ if(sh||fl) break; nat++; }
        else { if((t==='#'&&fl)||(t==='b'&&sh)) break; const k=sh+fl, exp=(t==='#'?[8,5,9,6,3,7,4]:[4,7,3,6,2,5,1])[k], yc=t==='#'?(c.y0+c.y1)/2:c.y1-sp*.55, pos=(S.bot-yc)/(sp/2);
          if(exp==null || Math.abs(pos-(exp+off))>1.6) break; if(t==='#') sh++; else fl++; }
        run.push(c); last=c.x1; }
      if(!run.length) return;
      if(run.length===1){ const c=run[0], yc=(c.y0+c.y1)/2; if(heads.some(hd=>hd.l>=c.x1-sp*.2 && hd.l<=c.x1+sp*(g.kind==='double'||(g.kind==='thick'&&!OMR._noThickDbl)?.7:1.8) && Math.abs(hd.y-yc)<sp*1.3)) return; }   /* alteración dunha nota (pegada á cabeza; despois dunha barra dobre a armadura deixa máis aire) */
      /* 0.50: unha soa alteración sen becuadros que deixaría menos alteracións do mesmo signo ca a cabeceira non é un cambio de armadura (faltarían os becuadros que anulan): é dunha nota */
      /* 0.56: tamén con dúas ou máis (sen becuadros, menos ca na cabeceira: o bemol dunha nota tras os puntos dunha repetición) */
      if(!OMR._noKeyDrop && (run.length===1 || !OMR._noKeyDrop2) && !nat){ const k1= sh? sh : -fl; if(Math.sign(k1)===Math.sign(hdr.fifths) && Math.abs(k1)<Math.abs(hdr.fifths)) return; }
      g.key = sh? sh : fl? -fl : 0; g.keyBox={x0:run[0].x0, x1:run[run.length-1].x1}; });
    /* 0.98 (fotos de lonxe, cambio de armadura): unha «barra» dentro da armadura lida tras a barra anterior (a raia dereita dun becuadro pegada á esquerda do seguinte cruza o pentagrama) non é barra: compás baleiro de máis (`OMR._noKeyInBar`) */
    if(!OMR._noKeyInBar) for(let i=BL.length-1;i>0;i--){ const g=BL[i]; if(BL.slice(0,i).some(p=>p.keyBox && g.x0>p.keyBox.x0+1 && g.x1<p.keyBox.x1-1)) BL.splice(i,1); }
    if(BL.some(g=>g.keyBox)) heads=heads.filter(c=>!BL.some(g=>g.keyBox && c.x>=(OMR._noKeyHead? g.keyBox.x0-sp*.3 : Math.min(g.keyBox.x0-sp*.3, g.x0)) && c.x<=g.keyBox.x1+sp*.3)); }
  /* 0.79: tamén a «cabeza» entre a barra e a armadura (o primeiro becuadro pegado á barra dobre xuntada da foto parecía unha redonda: compás de máis e a cortesía perdida) */
  const inKey=c=>BL.some(g=>g.keyBox && c.x1>=g.keyBox.x0-1 && c.x0<=g.keyBox.x1+1);
  const sPr=A._split? A._split.sP : s;
  heads.forEach(c=>{
    const s=c.hand? A.s : sPr;   /* plica e barras das impresas sen a tinta a man (unha cabeza escrita á beira da plica parecería outra barra) */
    const hwid=c.r-c.l, cx=(c.l+c.r)/2;
    /* a plica pode unirse á cabeza un pouco por riba (ou por baixo) do centro: probar tamén desde aí */
    const best=(a,b,off)=>b.len+off>a.len? {len:b.len+off, tip:b.tip} : a;
    const o3=Math.round(sp*.35);
    const up=best(vRun(s,w,h,c.r-Math.max(2,sp*.25),c.r+Math.max(1,sp*.12),c.y,-1), vRun(s,w,h,c.r-Math.max(2,sp*.25),c.r+Math.max(1,sp*.12),c.y-o3,-1), o3),
          dn=best(vRun(s,w,h,c.l-Math.max(1,sp*.12),c.l+Math.max(2,sp*.25),c.y,1), vRun(s,w,h,c.l-Math.max(1,sp*.12),c.l+Math.max(2,sp*.25),c.y+o3,1), o3);
    let stem=null; if(up.len>=sp*2.4 && up.len>=dn.len) stem={dir:1, x:c.r, tip:up.tip, len:up.len}; else if(dn.len>=sp*2.4) stem={dir:-1, x:c.l, tip:dn.tip, len:dn.len};
    // flats na armadura ou alteracións: liña vertical á esquerda que sube → non é cabeza
    if(!stem && !c.hand){ const lu=vRun(s,w,h,c.l-1,c.l+Math.max(2,sp*.2),c.y,-1);
      /* 0.82: segunda nun acorde coa plica arriba: a cabeza de riba vai á dereita da plica, que lle queda á esquerda e sobe (coma un bemol). Se á esquerda hai outra cabeza chea
         medio espazo máis abaixo e a ~1 cabeza (o bordo dereito na plica ou dentro da fila da desprazada), é a cabeza desprazada: queda sen plica e únese ao acorde máis abaixo (0.37) */
      /* 0.90: na foto a cabeza de abaixo pega coa desprazada e o centro da xanela sae ata ¼ de espazo fóra: vale tamén se as alturas (centro corrixido coma na nota, máis abaixo) quedan a unha nota */
      const posC=q=>{ const hm=(q.b-q.t+1)/sp, yc=(hm>=.8&&hm<=1.2)? (q.y+(q.t+q.b)/2)/2 : (hm>1.2&&hm<=1.4)? (q.t+q.b)/2 : q.y; return Math.round((S.bot-yc)/(sp/2)); };
      const sec2=()=>!OMR._noSecond && heads.some(k=>k!==c && !k.hollow && k.x<c.x-sp*.6 && c.x-k.x<=sp*1.5 && k.r>=c.l-Math.max(3,sp*.3) && ((k.y-c.y>=sp*.3 && k.y-c.y<=sp*.75) || (!OMR._noSec2Dy && k.y-c.y>=sp*.15 && k.y-c.y<=sp*.95 && posC(k)===posC(c)-1)) && (()=>{ const r=vRun(s,w,h,k.r-Math.max(2,sp*.25),k.r+Math.max(1,sp*.12),k.y,-1); return r.len>=sp*2.4 && Math.abs(r.tip-lu.tip)<=sp*.5; })());   /* a mesma plica: sobe desde a outra cabeza ata a mesma punta (o trazo dun becuadro non) */
      if(lu.len>=sp*1.6 && !c.hollow && !sec2()) return;
      if(c.hollow && hwid<sp*1.28){ if(hwid<sp*1.08) return;   /* blanca con plica curta (dúas voces, notas agudas): aceptala */
        { let k=0, inS=false; for(let x=Math.round(c.l-sp*.4);x<=Math.round(c.r+sp*.4);x++){ let a=0; for(let y=Math.round(c.y-sp*1.2);y<=Math.round(c.y+sp*1.2);y++) if(s[y*w+x]) a++; const isS=a>=sp*2.2; if(isS&&!inS) k++; inS=isS; } if(k>=2) return; }   /* dous trazos verticais longos: sostido ou becuadro */
        const sh=sp*1.1, rd=vRun(s,w,h,c.r-Math.max(2,sp*.25),c.r+1,c.y,1).len, lu2=vRun(s,w,h,c.l-1,c.l+Math.max(2,sp*.25),c.y,-1).len;   /* sostido/becuadro: trazos nos dous lados */
        if(up.len>=sp*1.9 && rd<sh && lu2<sh && (dn.len<sh || up.len>=sp*2.2)) stem={dir:1, x:c.r, tip:up.tip, len:up.len};
        else if(dn.len>=sp*1.9 && lu2<sh && rd<sh && (up.len<sh || dn.len>=sp*2.2)) stem={dir:-1, x:c.l, tip:dn.tip, len:dn.len}; else return; } }   /* redonda: cabeza máis ancha; un oco estreito sen plica é dunha alteración */
    const beamsOf=st=>{ // bandas preto da punta, aos dous lados da plica
      const tip=st.tip, toward=st.dir>0? 1:-1, ya=tip, yb=tip+toward*Math.min(st.len-sp*.8, sp*2.6), th=Math.max(2,Math.round(sp*.28));
      /* 0.65: só as bandas seguidas desde a punta (oco ≤ ¾ de espazo): o becuadro ou sostido da nota seguinte, pegado á plica, non é unha segunda barra */
      const seqEnd=x=>{ if(OMR._noBeamSeq) return yb; const X=Math.round(x); let y=Math.round(ya), last=null, inR=false; const lim=Math.round(yb);
        for(;toward>0? y<=lim : y>=lim; y+=toward){ const on=s[y*w+X]; if(on){ if(!inR){ if(last==null? Math.abs(y-ya)>sp*1.2 : Math.abs(y-last)>sp*.75) return y-toward; inR=true; } } else if(inR){ inR=false; last=y; } }
        return yb; };
      /* 0.72: unha columna con tinta seguida desde preto da punta ata máis alá da xanela é un trazo vertical (barra de compás ou plica veciña), non un corchete */
      const vert=x=>{ if(OMR._noBarFlag) return false; const X=Math.round(x), y1=Math.round(yb+toward*sp*.5); if(y1<1||y1>=h-1||X<1||X>=w-1) return false; let miss=0;
        for(let y=Math.round(ya+toward*sp*.3); toward>0? y<=y1 : y>=y1; y+=toward){ if(s[y*w+X]||s[y*w+X-1]||s[y*w+X+1]) miss=0; else if(++miss>1) return false; } return true; };
      /* 0.96: unha banda que non empeza na punta e mide (enteira, tamén alén da xanela) máis de 1,7 espazos é un trazo vertical (a plica do bemol da nota seguinte, xusto debaixo da barra parcial): a xanela remata antes dela */
      const longCut=(x,end)=>{ if(OMR._noLongBand) return end; const X=Math.round(x); if(X<1||X>=w-1) return end; const lim=Math.round(end); let y=Math.round(ya);
        for(;toward>0? y<=lim : y>=lim; y+=toward){ if(!s[y*w+X] || (y!==Math.round(ya) && s[(y-toward)*w+X])) continue; if(Math.abs(y-ya)<sp*.3) continue;
          let e=y; const on=q=>s[q*w+X]||s[q*w+X-1]||s[q*w+X+1]; while(e+toward>=0 && e+toward<h && on(e+toward)) e+=toward; if(Math.abs(e-y)+1>sp*1.7) return y-toward; }
        return end; };
      const cnt=[], near={}; for(const off of [-.45,-.7,.45,.7,1.0]){ const x=st.x+off*sp; if(x<0||x>=w||vert(x)) continue; let k=bandsG(A,s,w,x,ya,longCut(x,seqEnd(x)),th,sp);
        /* 1.03: máis lonxe da plica non pode haber máis barras ca xunto a ela (±0,45 espazos): a barra parcial da semicorchea veciña (16 8 16) remata antes da plica da corchea do medio */
        const sd=off<0?-1:1; if(Math.abs(off)<.5) near[sd]=k; else if(!OMR._noStubCap && near[sd]!=null && k>near[sd]) k=near[sd];
        cnt.push(k); }
      return Math.min(3, Math.max(0,...cnt)); };
    let beams=stem? beamsOf(stem) : 0;
    /* branca que a binarización enche (fotos borrosas): o centro da cabeza, na imaxe en grises, segue sendo moito máis claro ca o aro */
    if(stem && !beams && !c.hollow && !c.hand && grayHollow(A,c,sp)) c.hollow=true;
    let dur = c.hollow ? (stem?'h':'w') : (['q','8','16','32'][beams]||'32');
    /* cabeza compartida por dúas voces: plica cara arriba e outra cara abaixo */
    let stem2=null, dur2=null;
    if(stem){ if(stem.dir>0 && dn.len>=sp*2.4) stem2={dir:-1, x:c.l, tip:dn.tip, len:dn.len}; else if(stem.dir<0 && up.len>=sp*2.4) stem2={dir:1, x:c.r, tip:up.tip, len:up.len}; }
    /* 0.80: a «segunda plica» que só percorre o bordo das cabezas apiladas do mesmo acorde (non sae ≥ 1 espazo alén da última) non é doutra voz */
    if(stem2 && !OMR._noStem2Stack){ const col=heads.filter(k=>k!==c && Math.abs((k.l+k.r)/2-cx)<sp*.5 && (stem2.dir>0? k.y<c.y && k.t>=stem2.tip-sp*.5 : k.y>c.y && k.b<=stem2.tip+sp*.5));
      if(col.length){ const ext=stem2.dir>0? Math.min(...col.map(k=>k.t))-stem2.tip : stem2.tip-Math.max(...col.map(k=>k.b)); if(ext<sp) stem2=null; } }
    if(stem2){ const b2=beamsOf(stem2); dur2 = c.hollow ? 'h' : (['q','8','16','32'][b2]||'32'); }
    // puntillo: punto pequeno á dereita
    let dot=isDot(c.r, c.y)?1:0;
    /* 0.50: nota co corchete cara arriba: o puntillo vai despois do corchete (máis lonxe da cabeza) */
    if(!dot && !OMR._noFlagDot && stem && stem.dir>0 && beams>=1 && isDot(c.r+sp*.8, c.y)) dot=1;
    const hm=(c.b-c.t+1)/sp, yc=(hm>=.8&&hm<=1.2)? (c.y+(c.t+c.b)/2)/2 : (hm>1.2&&hm<=1.4)? (c.t+c.b)/2 : c.y;   /* centro da cabeza: a media co rectángulo de tinta corrixe o desenfoque; se o rectángulo sae algo alto (foto borrosa con liñas negras grosas: a cabeza nun espazo pega cun resto da liña), só o rectángulo (a xanela de densidade baixa ½ espazo) */
    const pos=Math.round((S.bot-yc)/(sp/2)), dia=(DIA0[clef]||30)+pos;
    ev.push({k:'n', x:cx, l:c.l, r:c.r, y:c.y, pos, dia, step:STEPS[((dia%7)+7)%7], oct:Math.floor(dia/7), dur, dots:dot, stem, beams, stem2, dur2, hollow:c.hollow, conf: c.dens, ink:c.hand?1:undefined });
  });
  /* corrección a man (0.27): unha cabeza escrita con tinta de cor (só existe se a persoa decidiu lela) na mesma columna
     ca unha impresa substitúea: cóllese a altura da escrita e o ritmo, a plica e as alteracións da impresa; queda dubidosa */
  if(ev.some(e=>e.ink)){ const gone=new Set();
    ev.filter(e=>e.ink).forEach(e=>{ const P=ev.filter(p=>p.k==='n' && !p.ink && !gone.has(p) && Math.abs(p.x-e.x)<sp*1.2).sort((a,b)=>Math.abs(a.y-e.y)-Math.abs(b.y-e.y)); if(!P.length) return;
      const p=P[0]; ['dur','dots','stem','beams','stem2','dur2','hollow'].forEach(q=>e[q]=p[q]); e.fix=1; e.conf=Math.min(e.conf,.5);
      gone.add(p); });   /* só a cabeza impresa máis próxima: nun acorde, as outras quedan */
    if(gone.size) for(let i=ev.length-1;i>=0;i--) if(gone.has(ev[i])) ev.splice(i,1); }
  /* nota riscada a man (0.31): a tinta de cor que se le atravesa a cabeza impresa (raia ou X: cor pegada aos dous lados da
     cabeza e en liña co seu centro; non un círculo arredor nin marcador). Nun acorde quítase esa cabeza; soa, queda un
     silencio da mesma figura. Queda dubidosa e marcada (fix 'x') */
  if(A.hand){ const H=A.hand, gone=new Set();
    ev.forEach(e=>{ if(e.k!=='n' || e.ink || e.fix) return; const cx=(e.l+e.r)/2, X0=Math.round(e.l-sp*.6), X1=Math.round(e.r+sp*.6), Y0=Math.round(e.y-sp*1.1), Y1=Math.round(e.y+sp*1.1);
      let n=0, t=0; const L={n:0,x:0,y:0}, R={n:0,x:0,y:0};
      for(let y=Math.max(0,Y0);y<=Math.min(h-1,Y1);y++) for(let x=Math.max(0,X0);x<=Math.min(w-1,X1);x++){ t++; if(!H[y*w+x]) continue; n++;
        const Q= x<e.l && x>=e.l-sp*.5 ? L : x>e.r && x<=e.r+sp*.5 ? R : null; if(Q && Math.abs(y-e.y)<=sp*.95){ Q.n++; Q.x+=x; Q.y+=y; } }
      const minN=Math.max(3,sp*sp*.06); if(L.n<minN || R.n<minN || n>t*.3) return;
      const xl=L.x/L.n, yl=L.y/L.n, xr=R.x/R.n, yr=R.y/R.n, ya=yl+(yr-yl)*(cx-xl)/Math.max(1,xr-xl);
      if(Math.abs(ya-e.y)>sp*.45) return;
      /* o trazo de cada lado é curto (raia ou X): un círculo ou unha liña longa que pasa pola cabeza continúa moito máis */
      const big=(x0,y0)=>{ const lim=sp*3.6, seen=new Set([y0*w+x0]), st=[y0*w+x0]; let a=x0,b=x0,c=y0,d=y0;
        while(st.length){ const i=st.pop(), x=i%w, y=i/w|0; if(x<a)a=x; if(x>b)b=x; if(y<c)c=y; if(y>d)d=y; if(b-a>lim || d-c>lim || seen.size>sp*sp*12) return true;
          for(const j of [i-1,i+1,i-w,i+w,i-w-1,i-w+1,i+w-1,i+w+1]) if(j>=0 && j<w*h && H[j] && !seen.has(j)){ seen.add(j); st.push(j); } }
        return false; };
      const px=(Q,side)=>{ const yc=Math.round(Q.y/Q.n); for(let k=0;k<sp*.5;k++){ const x=Math.round(side<0? e.l-1-k : e.r+1+k); for(let dy=0;dy<=sp;dy++) for(const y of [yc-dy,yc+dy]) if(y>=0 && y<h && H[y*w+x]) return [x,y]; } return null; };
      const pl=px(L,-1), pr=px(R,1); if(!pl || !pr || big(...pl) || big(...pr)) return;
      /* outra cabeza impresa na mesma columna (acorde): só se quita esta */
      if(ev.some(o=>o!==e && o.k==='n' && !gone.has(o) && Math.abs(o.x-e.x)<(e.r-e.l)*.8)){ gone.add(e); ev.filter(o=>o!==e && o.k==='n' && Math.abs(o.x-e.x)<(e.r-e.l)*.8).forEach(o=>{ o.fix='x'; o.conf=Math.min(o.conf,.5); }); return; }
      if(OMR._dbgStrike) OMR._dbgStrike(e,L,R,n,t); e.k='r'; e.fix='x'; e.conf=.5; e.strike=1; e.stemX=e.stem; e.yN=e.y; e.y=(S.top+S.bot)/2; e.stem=e.stem2=null; });   /* a plica e a cabeza impresas seguen na imaxe: stemX/yN para que non se lean como silencio */
    if(gone.size) for(let i=ev.length-1;i>=0;i--) if(gone.has(ev[i])) ev.splice(i,1); }
  /* 0.47 (fotos): (1) o corchete dunha nota coa plica abaixo pecha un oco ao final da plica e parece unha cabeza (branca) coa
     mesma plica cara arriba: dúas cabezas unidas pola mesma plica en sentidos opostos (cada punta chega á outra cabeza) → a que
     non é cabeza é a da punta sen barras nin corchete propio (a de menos tinta); (2) dúas cabezas na mesma altura e columna → unha */
  /* 0.85: «cabeza» que é o cruce da punta da plica coa barra de unión (e a barra parcial da semicorchea): a tinta segue en horizontal
     (a barra) polo menos 2 espazos a un lado, á altura do centro (±0,6 espazos); unha cabeza de verdade non */
  /* 1.11: `t` = pendente da xanela (px por columna): a barra de unión inclinada sae da xanela horizontal antes dos 2 espazos */
  const beamy=(e,t=0)=>{ const y0=Math.round(e.y-sp*.6), y1=Math.round(e.y+sp*.6), L=Math.round(sp*2);
    const side=(x0,dx)=>{ let n=0; for(let k=0;k<L;k++){ const x=Math.round(x0+dx*k); if(x<0||x>=w){ return false; } const dy=Math.round(t*k); let on=false; for(let y=Math.max(0,y0+dy);y<=Math.min(h-1,y1+dy);y++) if(s[y*w+x]){ on=true; break; } if(on) n++; } return n>=L*.9; };
    return side(e.r+2,1) || side(e.l-2,-1); };
  const beamyS=e=>[.15,-.15,.3,-.3].some(t=>beamy(e,t));
  if(!OMR._noFlagHead){ const gone=new Set(), N=ev.filter(e=>e.k==='n' && e.stem && !e.hand);
    N.forEach(e=>{ if(gone.has(e)) return; N.forEach(o=>{ if(o===e || gone.has(o) || gone.has(e) || o.stem.dir===e.stem.dir || o.stem.x<e.l-sp*.3 || o.stem.x>e.r+sp*.3 || e.stem.x<o.l-sp*.3 || e.stem.x>o.r+sp*.3) return;
      if(Math.min(Math.abs(o.stem.tip-e.y),Math.abs(e.stem.tip-o.y))>sp*1.2 || Math.max(Math.abs(o.stem.tip-e.y),Math.abs(e.stem.tip-o.y))>sp*1.7) return;   /* o corchete alonga a plica */
      let be=beamy(e), bo=beamy(o);
      /* 1.11: se a proba horizontal non decide, próbase coa xanela inclinada (barra de unión en diagonal: a barra parcial da semicorchea pegada á barra inclinada parecía unha cabeza; `OMR._noBeamSlope`) */
      if(!OMR._noBeamSlope && be===bo && !be){ be=beamyS(e); bo=beamyS(o); }
      /* 0.87: a plica de verdade pasa pola outra «cabeza» (o cruce coa barra de unión) e segue alén do seu bordo ≥ 0,4 espazos (a grosor das barras); a da falsa remata dentro da cabeza de verdade */
      const past=(a,b)=>a.stem.dir>0? (b.y-sp*.5)-a.stem.tip : a.stem.tip-(b.y+sp*.5), pe=past(e,o)>=sp*.4, po=past(o,e)>=sp*.4;
      const bad= (!OMR._noBeamKeep && be!==bo)? (be? e : o) : e.hollow!==o.hollow ? (e.hollow? e : o) : (!OMR._noStemPast && pe!==po)? (pe? o : e) : ((e.conf||0)<=(o.conf||0)? e : o); gone.add(bad); }); });
    /* cabeza sen plica na punta da plica doutra nota con corchete ou barras (o corchete pechado parece unha cabeza); 0.75: tamén ata 1,45 espazos por dentro da punta (o anaco da 2.ª barra pegado á 1.ª na foto; `OMR._noStubHead`) */
    ev.forEach(e=>{ if(e.k!=='n' || e.stem || e.hand || gone.has(e)) return; if(N.some(o=>!gone.has(o) && o.beams>=1 && (Math.abs(o.stem.tip-e.y)<sp*.8 || (!OMR._noStubHead && (e.y-o.stem.tip)*(o.stem.dir>0?1:-1)>=0 && (e.y-o.stem.tip)*(o.stem.dir>0?1:-1)<sp*1.45)) && e.x>=o.stem.x-sp*1.4 && e.x<=o.stem.x+sp*1.4 && Math.abs(o.y-e.y)>sp*2)) gone.add(e); });
    /* 0.95 (fotos): o corchete dunha corchea coa plica arriba pecha un oco coa liña xunto á plica e parece unha cabeza oca coa mesma plica (branca de máis a metade da plica): unha cabeza oca pegada pola esquerda á plica dunha nota chea con corchete/barras, entre a cabeza e a punta (≤ 2,2 espazos da punta, ≥ 1,2 da cabeza), é parte do corchete (`OMR._noFlagHole` desactívao) */
    if(!OMR._noFlagHole) ev.forEach(e=>{ if(e.k!=='n' || !e.hollow || e.hand || gone.has(e)) return; if(N.some(o=>{ if(o===e || gone.has(o) || o.hollow || !(o.beams>=1)) return false; const g=o.stem.dir>0?1:-1, d1=(e.y-o.stem.tip)*g, d2=(o.y-e.y)*g;
      return e.l>=o.stem.x-sp*.3 && e.l<=o.stem.x+sp*.3 && d1>=-sp*.3 && d1<=sp*2.2 && d2>=sp*1.2; })) gone.add(e); });
    /* 1.10: o oco entre o trazo dereito dun sostido (ou becuadro) pegado á nota e a cabeza, pechado polo resto dunha liña (adicional), parece unha cabeza oca sen plica (redonda de máis): unha cabeza oca sen plica que se mete ≥ 30 % do seu ancho nunha cabeza chea con plica a ≤ 1,2 espazos en vertical non é unha nota (unha redonda nunha segunda queda ao lado, sen solaparse; `OMR._noHoleAcc` desactívao) */
    if(!OMR._noHoleAcc) ev.forEach(e=>{ if(e.k!=='n' || !e.hollow || e.stem || e.hand || e.fix || gone.has(e)) return; const hw=e.r-e.l;
      if(N.some(o=>o!==e && !gone.has(o) && !o.hollow && Math.abs(o.y-e.y)<=sp*1.2 && Math.min(e.r,o.r)-Math.max(e.l,o.l)>=hw*.3)) gone.add(e); });
    ev.forEach((e,i)=>{ if(e.k!=='n' || gone.has(e)) return; ev.slice(i+1).forEach(o=>{ if(o.k==='n' && !gone.has(o) && o.pos===e.pos && Math.abs(o.x-e.x)<sp*.6 && !o.hand && !e.hand) gone.add((o.conf||0)>(e.conf||0)? e : o); }); });
    if(gone.size) for(let i=ev.length-1;i>=0;i--) if(gone.has(ev[i])) ev.splice(i,1); }
  /* 1.12: unha cabeza oca con barras de unión ou corchete non existe (brancas e redondas non levan barras): o «oco» é o espazo entre o sostido pegado e a cabeza, ou o desenfoque da foto; despois de quitar as cabezas falsas (regras de 0.48), manda o ritmo das barras */
  if(!OMR._noBeamHollow) ev.forEach(e=>{ if(e.k==='n' && e.hollow && e.stem && e.beams>=1 && !e.hand){ e.hollow=false; e.dur=['q','8','16','32'][e.beams]||'32'; } });
  // alteracións: compoñente á esquerda dunha cabeza
  const accGone=new Set();
  ev.forEach(e=>{ const comps=components(s,w,h,e.l-sp*2.6,e.y-sp*2.6,e.l+sp*.2,e.y+sp*2.6,Math.round(sp*sp*.12));
    if(OMR._dbgAccC) OMR._dbgAccC(e,comps,hdr);
    /* 0.71: alteración pegada polo resto dunha liña adicional ao puntillo ou á cabeza da nota anterior (compoñente demasiado ancho): cortar pola primeira columna case baleira a 0,4–1,3 espazos do bordo dereito */
    if(!OMR._noAccCut) comps.slice().forEach(k=>{ if((k.x1-k.x0)<=sp*1.3 || k.x1>=e.l+sp*.15 || k.x1<e.l-sp*1.2 || (k.y1-k.y0)<sp*1.4) return;
      const thr=Math.max(2,sp/6); let xs=-1; for(let x=Math.max(k.x0+1,Math.round(k.x1-sp*1.3)); x<=k.x1-sp*.4; x++){ let n=0; for(let y=k.y0;y<=k.y1;y++) if(s[y*w+x]) n++; if(n<=thr){ xs=x; break; } }
      if(xs<0) return; const u={x0:1e9,x1:-1,y0:1e9,y1:-1,n:0}; for(let y=k.y0;y<=k.y1;y++) for(let x=xs+1;x<=k.x1;x++) if(s[y*w+x]){ u.n++; if(x<u.x0) u.x0=x; if(x>u.x1) u.x1=x; if(y<u.y0) u.y0=y; if(y>u.y1) u.y1=y; }
      if(u.n>=sp*sp*.12 && (u.y1-u.y0)>=sp*1.4) comps.push(u); });
    /* 0.48: alteración partida ao borrar unha liña (a barriga do bemol solta da súa raia; os dous trazos dun sostido ou becuadro): xuntar anacos veciños se o conxunto ten tamaño de alteración */
    /* 0.56: a alteración vai despois da barra anterior e, se é de inicio de repetición, despois dos seus puntos (non xuntar o puntiño co bemol) */
    const bx=OMR._noAccBar? -1 : Math.max(-1, ...BL.filter(g=>g.x1<e.l).map(g=>g.x1+(g.rep.includes('s')? sp*.9 : 0)));
    if(!OMR._noAccMerge){ const P=comps.filter(k=>k.x1<e.l+sp*.15 && k.x0>e.l-sp*2.4 && k.x0>bx && (k.y1-k.y0)<sp*3.6 && (k.x1-k.x0)<sp*1.3 && (OMR._accHdr || k.x0>hdr.timeEnd));
      for(let i=0;i<P.length;i++) for(let j=0;j<P.length;j++){ const a=P[i], b=P[j]; if(i===j || !a || !b) continue;
        const tallA=(a.y1-a.y0)>=sp*1.4, gap=Math.max(a.x0,b.x0)-Math.min(a.x1,b.x1), yo=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
        if(!tallA || gap>sp*.35 || yo<Math.min(a.y1-a.y0,b.y1-b.y0)*.6) continue;
        const u={x0:Math.min(a.x0,b.x0), x1:Math.max(a.x1,b.x1), y0:Math.min(a.y0,b.y0), y1:Math.max(a.y1,b.y1), n:a.n+b.n};
        if((u.x1-u.x0)>sp*1.3 || (u.y1-u.y0)>sp*3.6) continue;
        if(ev.some(o=>o!==e && o.r>=u.x0 && o.l<=u.x1 && Math.abs(o.y-e.y)<sp*2)) continue;
        P[i]=u; P[j]=null; comps.push(u); j=-1; }
    }
    /* 0.70: a plica abaixo da propia nota (co anaco da alteración que se lle pega) non é a alteración: se non, tapaba o bemol partido xusto á súa esquerda */
    const ownStem=k=>!OMR._noOwnStem && e.stem && e.stem.dir<0 && k.x1>=e.stem.x-1 && k.y1>e.y+sp*.8;
    /* 1.01: a propia barra anterior (a raia grosa dun inicio de repetición a < 2,4 espazos da nota) non é a alteración */
    const bx0=OMR._noAccBar2? -1 : Math.max(-1, ...BL.filter(g=>g.x1<e.l).map(g=>g.x1));
    const c=comps.filter(k=>k.x0>bx0 && k.x1<e.l+sp*.15 && k.x0<e.l-sp*.3 && k.x0>e.l-sp*2.4 && (k.y1-k.y0)>=sp*1.4 && (k.y1-k.y0)<=sp*3.6 && (k.x1-k.x0)>=sp*.4 && (k.x1-k.x0)<=sp*1.3 && k.y0<=e.y && k.y1>=e.y && !inKey(k) && (OMR._accHdr || k.x0>hdr.timeEnd) && !ownStem(k)).sort((a,b)=>b.x1-a.x1)[0]; if(!c) return;
    /* 0.77: unha «cabeza» chea sen plica metida dentro dunha alteración alta (o cruce dos trazos dun sostido borroso) non tapa a alteración: quítase despois */
    const fakeH=o=>!OMR._noAccHead && o.k==='n' && !o.stem && !o.hollow && !o.hand && !o.fix && !o.strike && o.l>=c.x0-2 && o.r<=c.x1+2 && (c.y1-c.y0)>=sp*2.2;
    if(ev.some(o=>o!==e && !fakeH(o) && o.r>=c.x0 && o.l<=c.x1 && Math.abs(o.y-e.y)<sp*2)) return;
    const fk=ev.filter(o=>o!==e && fakeH(o) && o.r>=c.x0 && o.l<=c.x1);
    const strokes=[]; let inS=false; for(let x=c.x0;x<=c.x1;x++){ let run=0, mx=0, top=0, end=0; for(let y=c.y0;y<=c.y1;y++){ if(s[y*w+x]){ run++; if(run>mx){ mx=run; end=y; top=y-run+1; } } else run=0; }
      const isS=mx>=sp*1.3; if(isS&&!inS) strokes.push({top,end,x}); inS=isS; }
    if(OMR._dbgAcc) OMR._dbgAcc(e,c,strokes);
    if(strokes.length>=2){ const L=strokes[0], Rr=strokes[strokes.length-1], dTop=Rr.top-L.top, dEnd=Rr.end-L.end;
      /* 1.04: dous «trazos» moi xuntos (< 0,4 espazos; no sostido ~½) co dereito ≥ 0,7 espazos máis arriba, nun compoñente de < 3 espazos de alto: é a diagonal dun silencio de semicorchea borroso, non unha alteración (`OMR._noRest16Acc`) */
      if(!OMR._noRest16Acc && dTop<-sp*.7 && dEnd<-sp*.7 && Rr.x-L.x<sp*.4 && (c.y1-c.y0)<sp*3) return;
      const nat = OMR._natOld ? (dTop>sp*.5 && dEnd>sp*.5) : ((dTop>sp*.3 && dEnd>sp*.3) || ((c.x1-c.x0)<sp*(OMR._noAccQ? .85 : .9) && dTop+dEnd>sp*.35) || (Math.max(dTop,dEnd)>sp*.9 && Math.min(dTop,dEnd)>sp*.05));   /* 0.48: nas fotos un dos trazos alóngase; o becuadro é máis estreito ca o sostido */
      let natX=false;
      /* 1.05: becuadro borroso co pé da raia dereita cortado (a carreira máis longa remata á altura da esquerda, pero a tinta da raia baixa máis): extremos da tinta nas 3 columnas de cada raia (`OMR._noNatExtN`) */
      if(!nat && !OMR._noNatExtN){ const ext=x0=>{ let t0=1e9,b0=-1; for(let x=Math.max(c.x0,x0);x<=Math.min(c.x1,x0+2);x++) for(let y=c.y0;y<=c.y1;y++) if(s[y*w+x]){ if(y<t0) t0=y; if(y>b0) b0=y; } return [t0,b0]; }, a=ext(L.x), b=ext(Rr.x);
        if(OMR._dbgNatX) OMR._dbgNatX(e,c,a,b,sp);
        if(b[0]-a[0]>sp*.4 && b[1]-a[1]>sp*.4) natX=true; }
      e.acc = nat||natX ? 'n' : '#';
      if(natX) e.accQ=1;
      /* 0.68: sostido/becuadro dubidoso (alteración marcada en laranxa): sostido cun trazo desprazado; becuadro cun dos extremos case igualados */
      if(!OMR._noAccQ && (nat ? Math.min(dTop,dEnd)<sp*.15 : Math.max(dTop,dEnd)>sp*.2)) e.accQ=1; }   /* becuadro: o trazo dereito empeza e remata máis abaixo */
    else if(strokes.length===1){   /* bemol: trazo á esquerda e barriga embaixo á dereita (unha plica solta ou un resto de liña non o é) */
      const S1=strokes[0], yb0=Math.round(S1.end-sp*.9), yb1=S1.end; let far=0;
      for(let y=Math.max(c.y0,yb0);y<=yb1;y++) for(let x=S1.x+1;x<=c.x1;x++) if(s[y*w+x]) far=Math.max(far,x-S1.x);
      if(far>=sp*.4) e.acc='b'; else return;
      /* 0.68: o bemol ten a barriga á altura da cabeza e a raia sobe por riba (cabeza no terzo de abaixo); fóra dos acordes (a alteración pode ser doutra cabeza), un trazo centrado na cabeza
         (≥ 1 espazo por baixo e case o mesmo por riba) é un becuadro ou sostido borroso que perdeu un trazo: estreito → becuadro; dubidoso */
      if(!OMR._noAccQ && !ev.some(o=>o!==e && o.k==='n' && Math.abs(o.x-e.x)<sp*1.5 && Math.abs(o.y-e.y)<sp*3)){ const up=e.y-c.y0, dn=c.y1-e.y; if(dn>=sp && up-dn<sp*.5){ e.acc=(c.x1-c.x0)<sp*.95? 'n' : '#'; e.accQ=1; } } }
    /* 1.04: sen ningún trazo vertical (nin ♯ ♮ nin ♭) non hai alteración: o recadro non se garda, porque tapaba o silencio de corchea pegado á nota seguinte (b2 branca, 𝄾, e3 corchea; `OMR._noAccBoxFix` desactívao) */
    if(OMR._noAccBoxFix || e.acc || strokes.length) e.accBox=c; if(e.acc) fk.forEach(o=>accGone.add(o)); });
  if(accGone.size) for(let i=ev.length-1;i>=0;i--) if(accGone.has(ev[i])) ev.splice(i,1);
  /* 0.91: nun acorde, a mesma alteración (sostido ou becuadro de ~3 espazos de alto) cubría tamén a cabeza a unha terceira e poñíase en varias notas
     (sol♯ + si + re → si♯ e sol♯): a alteración vai só á cabeza que mellor cadra co seu centro (♯ ♮: o medio; ♭: a barriga, abaixo) */
  if(!OMR._noAccOne){ const A2=ev.filter(e=>e.acc && e.accBox);
    A2.forEach(e=>{ if(!e.acc) return; const c=e.accBox;
      const G=A2.filter(o=>o.acc && Math.abs(o.accBox.x0-c.x0)<=2 && Math.abs(o.accBox.x1-c.x1)<=2 && Math.abs(o.accBox.y0-c.y0)<=2 && Math.abs(o.accBox.y1-c.y1)<=2);
      if(G.length<2) return; const yc=e.acc==='b'? c.y1-sp*.6 : (c.y0+c.y1)/2;
      const best=G.slice().sort((a,b)=>Math.abs(a.y-yc)-Math.abs(b.y-yc))[0];
      G.forEach(o=>{ if(o!==best){ o.acc=undefined; o.accQ=undefined; o.accBox=undefined; } }); }); }
  /* 0.44: unha cabeza chea sen plica nin acorde ao que unirse (ver 0.37 máis abaixo) non é unha negra: nas fotos borrosas o
     punto do silencio de corchea parece unha cabeza (o trazo inclinado non dá plica); se ten outra cabeza na súa columna
     é un acorde coa plica perdida e queda. Quítase antes de buscar os silencios,
     para que o compoñente se poida ler como silencio */
  if(!OMR._keepNoStem){ const withS=ev.filter(e=>e.k==='n' && e.stem);
    for(let i=ev.length-1;i>=0;i--){ const e=ev[i]; if(e.k!=='n' || e.stem || e.hollow || e.hand || e.fix || e.strike) continue; const hw=e.r-e.l;
      const partner=withS.some(t=>{ if(t.hollow) return false; const dx=Math.abs(e.x-t.x), dy=e.y-t.y, second=Math.abs(e.pos-t.pos)===1;
        if(dx>hw*1.35 || Math.abs(dy)>sp*3.6) return false; if(dx>hw*.45 && !second) return false; return second || (t.stem.dir>0? dy>0 : dy<0); });
      const pair=ev.some(t=>t!==e && t.k==='n' && !t.hollow && Math.abs(e.x-t.x)<=hw*1.35 && Math.abs(e.y-t.y)<=sp*3.6 && Math.abs(e.y-t.y)>=sp*.35);   /* acorde coa plica perdida enteira: as cabezas van xuntas */
      if(!partner && !pair) ev.splice(i,1); } }
  // silencios: compoñentes restantes dentro do pentagrama
  const used=(x0,x1,y0,y1)=>ev.some(e=>x1>=e.l-sp*.3 && x0<=e.r+sp*.3) ;
  const rc=components(s,w,h,startX,S.top-sp*.6,S.x1,S.bot+sp*.6,Math.round(sp*sp*.2)).filter(c=>!BL.some(g=>c.x1>=g.x0-1&&c.x0<=g.x1+1) && !inKey(c));
  rc.forEach(c=>{ let cw=(c.x1-c.x0+1)/sp, ch=(c.y1-c.y0+1)/sp, cx=(c.x0+c.x1)/2; if(OMR._dbgRest) OMR._dbgRest(c,cw,ch,ev);
    /* 1.04: un compoñente coa forma do silencio de corchea (1,3–2,2 espazos de alto, ≥ 0,6 de ancho) enteiro á esquerda da cabeza non é un anaco dela: nas fotos o silencio pegado á nota seguinte toca a súa plica (`OMR._noLeftRest`) */
    const left8=e=>!OMR._noLeftRest && c.x1<e.l && (c.y1-c.y0+1)>=sp*1.3 && (c.y1-c.y0+1)<sp*2.2 && (c.x1-c.x0+1)>=sp*.6 && (c.x1-c.x0+1)<=sp*1.6;
    if(ev.some(e=>(e.accBox && c.x0<=e.accBox.x1 && c.x1>=e.accBox.x0 && c.y0<=e.accBox.y1 && c.y1>=e.accBox.y0) || (c.x1>=e.l-sp*.2 && c.x0<=e.r+sp*.2 && c.y1>=(e.yN??e.y)-sp*.6 && c.y0<=(e.yN??e.y)+sp*.6 && !left8(e)))) return;
    /* 0.65: silencio de branca ou redonda (bloque cheo pegado á 3.ª liña por riba ou á 4.ª por baixo) xusto despois dunha plica (MuseScore, notas apertadas): non é un corchete */
    const blk=!OMR._noRestBlk && cw>=.8 && cw<=1.6 && ch<=.75 && c.n/((c.x1-c.x0+1)*(c.y1-c.y0+1))>.85 && (Math.abs(c.y1-(S.top+sp*2))<=sp*.25 || Math.abs(c.y0-(S.top+sp))<=sp*.25);
    if(!blk && ev.some(e=>{ const st=e.stem||e.stemX, ey=e.yN??e.y; return st && c.x0<=st.x+sp*1.1 && c.x1>=st.x-sp*1.1 && (OMR._noLeftFlag || c.x1>=st.x-sp*.15 /* 0.86: o corchete vai sempre á dereita da plica: o que remata antes dela (silencio pegado á nota seguinte) non o é */) && c.y0<=Math.max(st.tip,ey)+sp*.4 && c.y1>=Math.min(st.tip,ey)-sp*.4; })) return;
    if(ev.some(e=>e.k==='n' && Math.abs(cx-e.r-sp*.6)<sp*.8 && cw<.7 && ch<.7)) return;   // puntillos
    if(ev.some(e=>e.k==='n' && c.x0<=e.r && c.x1>=e.l && e.y<c.y0) && ev.some(e=>e.k==='n' && c.x0<=e.r && c.x1>=e.l && e.y>c.y1)) return;   /* entre dúas cabezas do mesmo acorde: non é silencio */
    let dur=null, dense=c.n/((c.x1-c.x0+1)*(c.y1-c.y0+1)), dotM=0;
    /* 0.44: nas fotos borrosas o puntillo do silencio pégase ao silencio (compoñente ancho; ás veces por un resto de liña):
       córtase pola columna con menos tinta; se a parte da dereita é baixa (≤ 0,8 espazos) e de 0,3–0,95 espazos de ancho,
       é o puntillo e o resto lese como silencio */
    if(!OMR._noRestDot && ch>=1.3 && ch<=3.6 && cw>1.3 && cw<=2.5){ let x=-1, mn=1e9, xl=-1;
      const cnt=xx=>{ let n=0; for(let y=c.y0;y<=c.y1;y++) if(s[y*w+xx]) n++; return n; };
      for(let xx=Math.round(c.x0+sp*.6);xx<=Math.round(c.x1-sp*.25);xx++){ const n=cnt(xx); if(n<mn){ mn=n; x=xx; } if(n===mn) xl=xx; }
      /* 0.86: se co primeiro corte (a columna máis baleira) o puntillo sae ancho de máis, próbase a última columna igual de baleira (o oco entre o gancho e o puntillo) */
      for(const xc of (OMR._noWide8 || xl===x? [x] : [x,xl])){ let x=xc;
      let rt=1e9, rb=-1; if(x>0) for(let y=c.y0;y<=c.y1;y++) for(let xx=x+1;xx<=c.x1;xx++) if(s[y*w+xx]){ if(y<rt) rt=y; if(y>rb) rb=y; }
      const dw=(c.x1-x)/sp, mw=(x-c.x0)/sp;
      if(x>0 && mn<=Math.max(OMR._noWide8?2:3,sp*.2) && rb-rt+1<=sp*.8 && dw>=.3 && dw<=.95 && (mw<=1.3 || (!OMR._noWide8 && mw<=1.6 && ch<2.2)) && mw>=.5){ x--; let n=0, t=1e9, b=-1; for(let y=c.y0;y<=c.y1;y++) for(let xx=c.x0;xx<=x;xx++) if(s[y*w+xx]){ n++; if(y<t) t=y; if(y>b) b=y; }
        c={x0:c.x0, x1:x, y0:t, y1:b, n}; cw=mw; ch=(b-t+1)/sp; dense=n/((x-c.x0+1)*(b-t+1)); dotM=1; cx=(c.x0+c.x1)/2; break; } } }
    /* 0.86: un fío fino por riba (resto dunha plica ou liña: ≤ max(2 px; 0,15 espazos) por fila) alonga o silencio de corchea e lese como semicorchea: quítase se así queda de corchea */
    if(!OMR._noRestSpike && ch>=2.2 && ch<2.8 && cw<=1.6){ let t=c.y0; const thin=Math.max(2,sp*.15); for(;t<c.y1;t++){ let k=0; for(let x=c.x0;x<=c.x1;x++) if(s[t*w+x]) k++; if(k>thin) break; }
      const ch2=(c.y1-t+1)/sp; if(t-c.y0>=2 && ch2>=1.3 && ch2<2.2){ c=Object.assign({},c,{y0:t}); ch=ch2; } }
    if(cw>=.8 && cw<=1.6 && ((ch<=.75 && dense>.6) || (!OMR._noRestH && ch<=.92 && dense>.88))){   /* 0.47: nas fotos o bloque engorda co desenfoque e a liña (rectángulo case cheo; unha cabeza é ovalada) */ const mid=(c.y0+c.y1)/2; dur = mid < S.top+sp*1.5 ? 'w' : 'h'; }
    else if(ch>=2.2 && ch<=3.6 && (cw<=1.4 || (!OMR._noWideRest && cw<=1.6 && ch>=2.5))){ // negra ou semicorchea (0.50: na páxina curvada o cizallamento ensancha o silencio)
      /* semicorchea: diagonal recta (o bordo esquerdo avanza sempre cara á esquerda na metade inferior); negra: zigzag */
      const F=[]; for(let y=Math.round(c.y0+(c.y1-c.y0)*.4);y<=c.y1;y+=Math.max(1,Math.round(sp/6))){ let f=-1; for(let x=c.x1;x>=c.x0;x--) if(s[y*w+x]){ f=x; break; } if(f>=0) F.push(f); }   /* bordo dereito */
      let mono=0; for(let i=1;i<F.length;i++) if(F[i]<=F[i-1]+Math.max(1,sp*.05)) mono++;
      /* 0.73: o bordo dereito da negra volve á dereita no gancho de abaixo (sobe ≥ 0,2 espazos); o da semicorchea só retrocede */
      let rise=0, mn=1e9; for(const f of F){ mn=Math.min(mn,f); rise=Math.max(rise,f-mn); }
      dur = F.length>2 && mono/(F.length-1)>=.85 && (OMR._noRestRise || rise<Math.max(2,sp*.2)) ? '16' : 'q'; }
    else if(ch>=1.3 && ch<2.2 && (cw<=1.3 || (!OMR._noWide8 && cw<=1.6))) dur='8';   /* 0.86: na páxina curvada e nas fotos de lonxe o silencio de corchea sae ata 1,6 espazos de ancho (cizallamento, gancho engordado) */
    if(!dur) return;
    // puntillo do silencio
    let dot=dotM||isDot(c.x1, (c.y0+c.y1)/2, true)?1:0;
    ev.push({k:'r', x:cx, l:c.x0, r:c.x1, y:(c.y0+c.y1)/2, dur, dots:dot, conf:.8}); });
  /* 0.37: acordes con plica incompleta (tinta perdida entre cabezas) e segundas (a cabeza desprazada ten a plica no outro
     lado). Unha cabeza sen plica, na columna dunha cabeza con plica (ou desprazada medio ancho e a unha segunda dela), no lado
     contrario á punta da plica e a ≤ 3,6 espazos: é do mesmo acorde → colle a plica e a figura e queda dubidosa */
  { const N=ev.filter(e=>e.k==='n' && !e.fix && !e.strike && !e.hand), withS=N.filter(e=>e.stem);
    N.filter(e=>!e.stem).forEach(e=>{ const hw=e.r-e.l; let best=null, bd=1e9;
      withS.forEach(t=>{ if(!!t.hollow!==!!e.hollow) return; const dx=Math.abs(e.x-t.x), dy=e.y-t.y, second=Math.abs(e.pos-t.pos)===1;
        if(dx>hw*1.35 || Math.abs(dy)>sp*3.6) return; if(dx>hw*.45 && !second) return;
        if(!second && !(t.stem.dir>0? dy>0 : dy<0)) return;   /* a cabeza vai no extremo onde nace a plica */
        if(Math.abs(dy)<bd){ bd=Math.abs(dy); best=t; } });
      if(!best) return; e.stem=Object.assign({},best.stem); e.beams=best.beams; e.dur=best.dur; if(Math.abs(e.pos-best.pos)!==1 || Math.abs(e.x-best.x)<hw*.45){ e.conf=Math.min(e.conf??1,.8); e.chordFix=1; } e.x=best.x;
      /* 0.82: a cabeza desprazada dunha segunda pode saír ancha (colle a plica e parte da outra cabeza): co ancho da compañeira, para que no `build` non se xunte coa nota anterior */
      if(!OMR._noSecond && Math.abs(e.pos-best.pos)===1 && (e.r-e.l)>(best.r-best.l)){ e.l=best.l; e.r=best.r; } }); }
  ev.sort((a,b)=>a.x-b.x);
  /* barras de unión: a recta entre as puntas das plicas de dúas notas seguidas está chea de tinta */
  const ns=ev.filter(e=>e.k==='n');
  for(let i=0;i+1<ns.length;i++){ const a=ns[i], c=ns[i+1]; if(!a.stem||!c.stem||!a.beams||!c.beams||a.stem.dir!==c.stem.dir) continue; if(c.x-a.x>sp*6) continue;
    let hit=0, n=0; for(let k=1;k<10;k++){ const x=Math.round(a.stem.x+(c.stem.x-a.stem.x)*k/10), y=a.stem.tip+(c.stem.tip-a.stem.tip)*k/10; let any=0;
      for(let dy=-Math.round(sp*.35);dy<=Math.round(sp*.35);dy++) if(s[(Math.round(y)+dy)*w+x]){ any=1; break; } hit+=any; n++; }
    if(hit>=n*.9) a.beamNext=true; }
  /* ligaduras de unión: un arco que vai dunha cabeza a outra á mesma altura (ou ao final do sistema) */
  (A.arcs||[]).forEach(a=>{ if(a.y1<S.top-sp*3 || a.y0>S.bot+sp*3) return;
    const nearY=e=>Math.min(Math.abs(e.y-a.y0),Math.abs(e.y-a.y1))<sp*1.3;
    const L=ns.filter(e=>a.x0>=e.l-sp*.3 && a.x0<=e.r+sp*1.6 && nearY(e)), R=ns.filter(e=>a.x1>=e.l-sp*1.6 && a.x1<=e.r+sp*.3 && nearY(e));
    L.forEach(e1=>{ const e2=R.find(e=>e!==e1 && e.x>e1.x && e.pos===e1.pos); if(e2 || (!R.length && a.x1>=S.x1-sp*2)) e1.tie=true; }); });
  /* cambio de compás despois dunha barra: cifras apiladas (ou C/¢) xusto á dereita; as súas pezas non son notas */
  BL.forEach(g=>{ const x1g=g.keyBox? g.keyBox.x1 : g.x1, xa=x1g+2, xb=Math.min(S.x1-1,x1g+sp*(g.rep.includes('s')?4.5:3.5)), mid=(S.top+S.bot)/2; if(xb-xa<sp*.8) return;
    const cs=components(s,w,h,xa,S.top-sp*.7,xb,S.bot+sp*.7,Math.round(sp*sp*.15)).filter(k=>(k.y1-k.y0)>=sp*1.2 && (k.x1-k.x0)<=sp*2.6 && k.y0>=S.top-sp*.8 && k.y1<=S.bot+sp*.8);
    const up=cs.filter(k=>k.y1<=mid+sp*.35), dn=cs.filter(k=>k.y0>=mid-sp*.35); let box=null;
    for(const a of up){ const b=dn.find(z=>Math.min(a.x1,z.x1)-Math.max(a.x0,z.x0)>=Math.min(a.x1-a.x0,z.x1-z.x0)*.4); if(b){ box={x0:Math.min(a.x0,b.x0),x1:Math.max(a.x1,b.x1)}; break; } }
    if(!box){ const c=cs.find(k=>k.y0<=S.top+sp*.6 && k.y1>=S.bot-sp*.6 && (k.y1-k.y0)<=sp*4.8 && (k.x1-k.x0)>=sp*.8); if(c) box={x0:c.x0,x1:c.x1}; }   /* as dúas cifras tócanse */
    let t=box && OMR.readTime(A,S,box);
    if(!t){ const all=components(s,w,h,xa,mid-sp*2.4,xb+sp*2,mid+sp*2.4,Math.max(2,Math.round(sp*sp*.04)));
      for(const c of cs.filter(k=>k.y0<mid && k.y1>mid).sort((p,q)=>p.x0-q.x0).slice(0,2)){
        /* o C pode quedar en anacos ao borrar as liñas: xuntar o que cabe no seu recadro */
        const P=all.filter(k=>k.x0>=c.x0-2 && k.x1<=c.x0+sp*2.4 && k.y0>=mid-sp*1.5 && k.y1<=mid+sp*1.5), U={x0:Math.min(...P.map(k=>k.x0)),x1:Math.max(...P.map(k=>k.x1)),y0:Math.min(...P.map(k=>k.y0)),y1:Math.max(...P.map(k=>k.y1))};
        const sy=readSym(A,S,c)||(P.length>1&&readSym(A,S,U)); if(sy){ t=sy; box={x0:Math.min(c.x0,U.x0),x1:Math.max(c.x1,P.length>1?U.x1:c.x1)}; break; } } }
    if(t){ g.time=t; g.timeBox=box; for(let i=ev.length-1;i>=0;i--) if(ev[i].x>=box.x0-sp*.3 && ev[i].x<=box.x1+sp*.3) ev.splice(i,1); } });
  /* as cifras dun cambio de compás borrosas (3 sobre 4) poden parecer unha barra: se cae dentro das cifras lidas, non é barra */
  for(let i=BL.length-1;i>0;i--){ const p=BL[i-1], g=BL[i]; if(p.timeBox && g.x0>=p.timeBox.x0-sp*.3 && g.x1<=p.timeBox.x1+sp*.3) BL.splice(i,1); }
  /* armadura de cortesía (0.38): o cambio de armadura despois da última barra, que chega ao final do pentagrama sen notas despois, non abre compás:
     anuncia a armadura do sistema seguinte */
  let cour=null; { const g=BL[BL.length-1]; if(g && g.keyBox && g.key!=null && g.keyBox.x1>=S.x1-sp*1.6 && !ev.some(e=>e.x>g.keyBox.x0-sp*.3)){ cour=g.key; g.cour=g.key; delete g.key; } }
  const edges=[startX, ...BL.map(g=>(g.x0+g.x1)/2)], eb=[null, ...BL]; if(cour==null && edges[edges.length-1] < S.x1-sp*2){ edges.push(S.x1); eb.push(null); }
  const meas=[]; for(let i=0;i+1<edges.length;i++){ const L=ev.filter(e=>e.x>edges[i] && e.x<edges[i+1]); meas.push({x0:edges[i], x1:edges[i+1], ev:L, bl:eb[i], br:eb[i+1]}); }
  return {clef, hdr, bars:BL, cour, meas: meas.filter(m=>m.x1-m.x0>sp*1.5) }; };

/* ---------- cifras do compás ---------- */
/* modelos das cifras 0–9 (Bravura, Gonville, Petaluma) xerados con tests/omr/make-digits.js: «ancho/alto:grade 10×14 de tinta 0–9» */
const DIGITS={"0":["0.85:00288882000289449820179711797159950059958993003997999200299999920029999992002999999200299989930049975995006995179811897102896698200028997200","0.86:00257752000276116720179400597159920039937992002996899200299799920029999992002999899200299779920029965992003993179400597102761177200025665100","0.69:00588884000598107930199300398059800008937950000695992000059799200003979920000299992000029769500004963980000694079500199102993069400038977300","0.72:00268862000288228820079500598039940049946993003996899300399899930039999993003999899300399869930039973994004994079600598102882288200026886200","0.86:00278973000399889930189811898149940059947992003997899200299899910019999991001999899200299879930039975994005994189811898103998899300037886200"],"1":["0.57:00059999500028999960016999996004999999602887999960584599996085059999602005999960000599996000059999600005999960000599996000269999720489999998","0.59:00069999300039999950018899995006859999502815999950820599995030059999500005999950000599995000059999500005999950000599995000289999820389999998","0.35:00014788734568999998444545999900000399990000039999000003999900000499970000069996000006999600000699960000069996000006999600002899940000288772","0.57:00002691006678999100556999910000079991000007999100000799910000079991000007999100000799910000079991000007999100000799910011289993118999999999","0.64:44457891009999999100235999910000199991000019999100001999910000199991000019999100001999910000199991000019999100002999920067999999769999999999"],"2":["0.78:02568764102762258962796200699699971059999998206999799601899825520699850000398630001473100002684210041799997537599999999688568999839300599840","0.75:01568863001698579850399822898228981069950452006995000002898200000599500002798400015863200005843200003878986436799999999797778999725100258720","0.82:00379830000399998100386324820086000061007100027000100007400000005810000005930000003950000001860000010696520028399999779759546899724400024310","0.71:00378875100583249981395000599659960049985999105998289600899501200499810000299710000289500200287200290186111158179999999769999999978888888886","0.84:01589863001798899940696004999199600099948970019994484003999200000799700000499810000399820000399710450499400188699877899589999999937999999991"],"3":["0.75:02699974002882259950898600799389990069964997018993022127985000368993000001379971034101899659960069999999006999999600899759952599720599998510","0.67:01568865105897579972999601799889950069993651017996000227985100059983000000069961011002899637610049998995004999999501799847834799720156886510","0.66:67777777789999999997222222278200000059300000059400000059820000059999400029978993001520148400000001845100000492984223596059999996100368974000","0.70:01578875101793139971499500699559970059961784006994000102896100398985000003249971011000699669820049999994004999898100699639721499820268998510","0.84:00479974000799799960499202899259920079944991018993022247997000059998200001359993010000599859600039998980004998798101799529997899600268987400"],"4":["0.85:00079993000018997100002998320000499527000069827700018837970004952997002871299700583029970088777999772222499822000029970000015999410006999993","0.82:00059998200005999500000799611000189825500039823850005833895000650799500471099950162009995057555999746666699985000009995000003999710002899997","0.61:00001500000000550000000381000000184022000056003300038100330018400034148999888998876667874110000053000000005300000000530000000053000000005100","0.74:00000049200000029920000018991000007999100005789910003827991001840799101750079910670007991099888999884444489954000007991000011899210006999997","0.92:00001997000000599700000199970000068897000039589700008808970004940897001970089700696558985579999999973555589852000008970000027999710002999991"],"5":["0.72:39986679605999999950699999972067235321006512222000675789862067102799712100039995267401799889982079999999217998999613999558833799610489998510","0.69:39766666873999999995388999983046233332006325643100677668961022000289830000006997022000399948830039999996006998899503899515866998300036886300","0.70:00000023580001789998000599985200188220000049600000004998510000489996000000149910000000692000000048002200018500997568710099999820003688510000","0.70:04766667840699999981069999972007523310000730110000086899861029522599813700007996021000599859930059999995005998897200899449622699600368987300","0.78:12222226804999999970499999996049655555304920221000496899972049976899824950018996020000699836300059998991006997999102999449976999500368986300"],"6":["0.78:00268688400279416982179713999559950289837995003530999514531099978999619999318995999710599889950039996995003999289700599703883279820038889730","0.78:00036765200158522872059810599638960049956995001551899522200099987685109999303983899710299859970028992897002999059820299601585259610003787510","0.76:00003798200016999940006985342004972000001871000000493000000077000145519300399996800398546970178200288429300276597624589328999999500279986300","0.72:00037887300069714993059810699529960069945994001430799324530099979999719998117995999500499889940039996994004998299500599504981189600037887400","0.85:00268986100299878981089810399449930018926990011110898489972099998899819995005996999100199889900019995991002998299500699504998899700037897400"],"7":["0.80:21799510167699996139999999977885379999966001588793300002278100000059500000059920000028971000027995000006999300002899920000599982000059997000","0.74:55799620039999998458954899998771036664751000001681000000596000000699300000399610000399820000069970000039995000005999500001799930000299992000","0.82:84000001553862025996014677798000000079300000059500000009810000005940000001881000000495000000079100000029700000005950000000792000000187000000","0.69:49877777895999999996699999999277112226708400002920720000880000000594000000299100000089800000039970000008996000001999600000199950000005971000","0.88:59999999986999999999796555579686000018813200007930000005970000002993000000698000000299500000069920000019980000003997000000699500000079950000"],"8":["0.78:02589973002773225851795000049399600002959986300593799996586127999999510499999995385358999786000279989300003997950000299568410169711697679620","0.81:00368852000387336830189500288139972007933999820793279998587205999999503856999983881136999897000179998810003998595000289516853368510146886300","0.56:00368730000599999400696101670095000018109100003700963224870049999999710399866996188400049958100000788810000285996223597069999996100589752000","0.72:00368885100596115981299000089459910008955996202981399997872006999999500179999994289436899879600017999950000498796000059539941149710268997400","0.85:00479974000599889960299400399149920009934998202991399997894006999999301698999994597125999889300029999930000798697100399428997899700268987400"],"9":["0.80:03897862003897159720799502897199930079949994017996899503999759982699981699968997013541799703641079953899317982599933995028961696100378685100","0.78:00377751001585159610599202895089920079839992007996899200799838940289990157677999000122499915510059975994006983699501895027822585100256863000","0.56:00479985000598889961495100259565000000696600000389397433697805999995470025552064000000028220000006507100005820940137940069889830001699610000","0.72:00478862000698239930599500698189930059959993004997899400599969970189991799887998014552499702410049953996006992699701895039941696000479974000","0.85:00479973000799889940499400699289900029959980001997999000299979940069992999899999038998499801122019972980003994499302898029997998200268985100"],"C":["0.85:00158665100168400461059600379338930189966992028995797000598299700013209982000000799200000369930000063995000016169810006402796225610016999510:2.00","0.87:00046655100156201772169300499639810059976970004995897000034199700000009970000000897000000169700000054981000016179200004402661015510015666300:1.90","0.94:00026881000028999500018965950005830075001836758400574999810075599940049306950039930020008596000016829942248940799999970049999961000499850000:2.40"],"c":["0.59:00007000000000700000002595331003878016713993718994798072999499707035409970700002798170000639947000350498800351003696540000007000000000700000:2.90","0.52:00001600000000270000000037200000455836511693274996697027388599702700109970150000597005000416920500440035374430000027000000001600000000050000:3.20","0.49:00002830000001883000000015200000013742000048889950166228684066018984009200272014972006357338988974100123260000000006000000000600000000050000:5.50"]};
const DIGALL=Object.entries(DIGITS).flatMap(([k,L])=>L.map(t=>{ const [a,g,hh]=t.split(':'); return {k:/\d/.test(k)?+k:k, a:+a, g:Array.from(g,c=>+c/9), hh:+hh||0}; }));
const DIG=DIGALL.filter(T=>typeof T.k==='number'), SYM=DIGALL.filter(T=>typeof T.k!=='number');
function digitGrid(s,w,x0,y0,x1,y1){ const bw=x1-x0+1, bh=y1-y0+1, g=[];
  for(let j=0;j<14;j++) for(let i=0;i<10;i++){ let n=0,t=0; const ya=Math.floor(y0+j*bh/14), yb=Math.max(ya+1,Math.ceil(y0+(j+1)*bh/14)), xa=Math.floor(x0+i*bw/10), xb=Math.max(xa+1,Math.ceil(x0+(i+1)*bw/10));
    for(let y=ya;y<yb;y++) for(let x=xa;x<xb;x++){ t++; if(s[y*w+x]) n++; } g.push(n/t); }
  return g; }
/* recoñecer unha cifra: o modelo máis próximo (forma e proporción); conf = distancia ao segundo díxito distinto */
function readDigit(s,w,x0,y0,x1,y1){ const g=digitGrid(s,w,x0,y0,x1,y1), a=(x1-x0+1)/(y1-y0+1), best={};
  DIG.forEach(T=>{ let e=0; for(let i=0;i<140;i++){ const v=g[i]-T.g[i]; e+=v*v; } e=e/140+.5*(a-T.a)*(a-T.a); if(best[T.k]==null || e<best[T.k]) best[T.k]=e; });
  const L=Object.entries(best).sort((p,q)=>p[1]-q[1]); return {d:+L[0][0], e:L[0][1], m:L[1][1]-L[0][1]}; }
/* C (compasillo, 4/4) ou ¢ (partido, 2/2): o símbolo enteiro comparado cos modelos de C/¢ e das cifras (non debe parecer máis unha cifra) */
function readSym(A, S, c){ const {s,w}=A, sp=S.sp, hh=(c.y1-c.y0+1)/sp, ww=(c.x1-c.x0+1)/sp, mid=(S.top+S.bot)/2;
  if(hh<1.4 || hh>4.4 || ww<.9 || ww>2.6 || Math.abs((c.y0+c.y1)/2-mid)>sp*.7) return null;
  const g=digitGrid(s,w,c.x0,c.y0,c.x1,c.y1), a=(c.x1-c.x0+1)/(c.y1-c.y0+1), best={};
  DIGALL.forEach(T=>{ let e=0; for(let i=0;i<140;i++){ const v=g[i]-T.g[i]; e+=v*v; } e=e/140+.5*(a-T.a)*(a-T.a); if(T.hh) e+=.02*(hh-T.hh)*(hh-T.hh); if(best[T.k]==null || e<best[T.k]) best[T.k]=e; });
  const L=Object.entries(best).sort((p,q)=>p[1]-q[1]); if(OMR._dbgSym) OMR._dbgSym(L.slice(0,3),hh);
  const k=L[0][0]; if(k!=='C' && k!=='c') return null; if(L[0][1]>.14 || L[1][1]-L[0][1]<(OMR._noSymSep? .01 : L[0][1]<.13? .006 : .01)) return null;   /* 1.00: C borroso (foto de lonxe) moi parecido ao modelo pero cun 6 ou 0 preto: marxe menor (unha cifra soa no centro non é un compás) */
  /* ¢: a raia vertical sae do C por riba e por baixo */
  const cut = hh>2.6 ? true : hh<2.3 ? false : k==='c';
  return cut? {num:2, den:2, sym:'C|', conf:L[1][1]-L[0][1]} : {num:4, den:4, sym:'C', conf:L[1][1]-L[0][1]}; }
/* número dunha metade do compás (unha ou dúas cifras, p. ex. 12) */
function readNumber(A, S, box, ya, yb){ const {s,w}=A, sp=S.sp;
  const cs=components(s,w,A.h,box.x0-2,ya,box.x1+3,yb,Math.max(3,Math.round(sp*sp*.08))).filter(c=>(c.y1-c.y0)>=sp*.6);
  if(!cs.length) return null;
  let x0=Math.min(...cs.map(c=>c.x0)), x1=Math.max(...cs.map(c=>c.x1)), y0=Math.min(...cs.map(c=>c.y0)), y1=Math.max(...cs.map(c=>c.y1));
  const hh=y1-y0+1; if(hh<sp*1.2 || hh>sp*2.8) return null;
  /* dúas cifras: máis ancho ca alto → partir pola columna con menos tinta no medio */
  const parts=[]; if((x1-x0+1)>hh*1.12){ let bx=-1, bn=1e9; for(let x=Math.round(x0+(x1-x0)*.3);x<=Math.round(x0+(x1-x0)*.7);x++){ let n=0; for(let y=y0;y<=y1;y++) if(s[y*w+x]) n++; if(n<bn){ bn=n; bx=x; } }
    parts.push([x0,bx-1],[bx+1,x1]); } else parts.push([x0,x1]);
  const tight=(xa,xb)=>{ let a=y1, b=y0, l=xb, r=xa; for(let y=y0;y<=y1;y++) for(let x=xa;x<=xb;x++) if(s[y*w+x]){ if(y<a) a=y; if(y>b) b=y; if(x<l) l=x; if(x>r) r=x; } return r>=l? [l,a,r,b] : null; };
  let v=0, conf=1e9; for(const [xa,xb] of parts){ const t=tight(xa,xb); if(!t) return null; const D=readDigit(s,w,...t); if(OMR._dbgDig) OMR._dbgDig(D,t); if(D.e>.15 || (D.e>.1 && D.m<.015)) return null;   /* borrosa ou dubidosa: mellor non ler */ v=v*10+D.d; conf=Math.min(conf,D.m); }
  return {v, conf}; }
/* cifras finas con liñas grosas (escaneados de edicións antigas): ao borrar as liñas a cifra queda en anacos. Lese entón coa imaxe
   COAS liñas e compárase con cada modelo ao que se lle debuxan as mesmas liñas (a cifra ocupa de liña a liña: 0–2 ou 2–4) */
function readNumberLines(A, S, box, half, allow){ const {b,w,lt}=A, L=S.lines; if(!L || L.length<5) return null; const sp=S.sp;
  const ya=Math.round(L[half*2]-lt/2), yb=Math.round(L[half*2+2]+lt/2), H=yb-ya+1, bands=[0,1,2].map(i=>L[half*2+i]-ya);
  const onLine=y=>bands.some(c=>Math.abs(y-ya-c)<=lt/2+1);
  let x0=1e9, x1=-1; for(let x=Math.round(box.x0)-2;x<=Math.round(box.x1)+3;x++){ let n=0; for(let y=ya;y<=yb;y++) if(!onLine(y) && b[y*w+x]) n++; if(n>=2){ x0=Math.min(x0,x); x1=Math.max(x1,x); } }
  if(x1<0 || x1-x0<sp*.5) return null;
  const parts=[]; if((x1-x0+1)>H*1.05){ let bx=-1, bn=1e9; for(let x=Math.round(x0+(x1-x0)*.3);x<=Math.round(x0+(x1-x0)*.7);x++){ let n=0; for(let y=ya;y<=yb;y++) if(!onLine(y) && b[y*w+x]) n++; if(n<bn){ bn=n; bx=x; } } parts.push([x0,bx-1],[bx+1,x1]); } else parts.push([x0,x1]);
  /* fracción de cada fila da grade (14) cuberta polas liñas */
  const lineF=[]; for(let j=0;j<14;j++){ const y0=j*H/14, y1=(j+1)*H/14; let c=0; bands.forEach(m=>{ c+=Math.max(0, Math.min(y1,m+lt/2)-Math.max(y0,m-lt/2)); }); lineF.push(Math.min(1,c/(y1-y0))); }
  const d0=bands[0], d1=bands[2];   /* a cifra vai do centro da liña de arriba ao da de abaixo */
  let v=0, conf=1e9;
  for(const [xa,xb] of parts){ const g=digitGrid(b,w,xa,ya,xb,yb), a=(xb-xa+1)/H, best={};
    /* só as filas fóra das liñas contan (nas liñas todo é tinta); a cifra pode ir de centro a centro das liñas ou dun bordo ao outro */
    DIG.forEach(T=>{ if(allow && parts.length===1 && !allow.includes(T.k)) return;
      for(const st of [-.5,0,.5]){ const D0=d0-st*lt, D1=d1+st*lt; let e=0, nr=0;
        for(let j=0;j<14;j++){ if(lineF[j]>.5) continue; nr++; const yc=(j+.5)*H/14, u=(yc-D0)/(D1-D0), tj=Math.floor(u*14);
          for(let i=0;i<10;i++){ const dv=(tj>=0&&tj<14)? T.g[tj*10+i] : 0, q=g[j*10+i]-Math.max(dv,lineF[j]); e+=q*q; } }
        e=e/(nr*10)+.5*(a-T.a*(D1-D0)/H)*(a-T.a*(D1-D0)/H); if(best[T.k]==null || e<best[T.k]) best[T.k]=e; } });
    const Lb=Object.entries(best).sort((p,q)=>p[1]-q[1]); if(OMR._dbgDigL) OMR._dbgDigL(Lb.slice(0,3),[xa,xb]);
    if(Lb[0][1]>.17 || Lb[1][1]-Lb[0][1]<.015) return null; v=v*10+(+Lb[0][0]); conf=Math.min(conf,Lb[1][1]-Lb[0][1]); }
  return {v, conf}; }
OMR.readTime = function(A, S, box){ if(!box) return null; if(box.sym) return box.sym; const sp=S.sp, mid=(S.top+S.bot)/2;
  let n=readNumber(A,S,box,Math.round(S.top-sp*.7),Math.round(mid)), d=readNumber(A,S,box,Math.round(mid)+1,Math.round(S.bot+sp*.7));
  const okN=n && n.v>=1 && n.v<=32, okD=d && [1,2,4,8,16,32].includes(d.v);
  if(!okN || !okD){ const n2=readNumberLines(A,S,box,0,[1,2,3,4,5,6,7,8,9]), d2=readNumberLines(A,S,box,1,[1,2,4,8]);
    if(n2 && d2 && n2.v>=1 && n2.v<=32 && [1,2,4,8,16,32].includes(d2.v)){ n=n2; d=d2; } }
  if(!n || !d || n.v<1 || n.v>32 || ![1,2,4,8,16,32].includes(d.v)) return null;
  return {num:n.v, den:d.v, conf:Math.min(n.conf,d.conf)}; };

/* ---------- casillas (1.ª / 2.ª vez) ---------- */
/* raia fina e longa por riba do pentagrama, cun gancho curto cara abaixo á esquerda (e ás veces á dereita) e o número debaixo */
function findVoltas(A, S){ const {b,w,h}=A, sp=S.sp, out=[];
  const ya=Math.max(1,Math.round(S.top-sp*6.5)), yb=Math.round(S.top-sp*1.6), minL=sp*2.5;
  const segs=[];
  for(let y=ya;y<=yb;y++){ let x=S.x0; while(x<=S.x1){ if(!b[y*w+x]){ x++; continue; } let x2=x; while(x2+1<=S.x1 && (b[y*w+x2+1]||b[y*w+x2+2])) x2++;
      if(x2-x>=minL) segs.push({y, x0:x, x1:x2}); x=x2+1; } }
  /* xuntar filas seguidas do mesmo trazo */
  const L=[]; segs.forEach(g=>{ const p=L.find(q=>g.y-q.y1<=1 && Math.min(q.x1,g.x1)-Math.max(q.x0,g.x0)>minL*.8); if(p){ p.y1=g.y; p.x0=Math.min(p.x0,g.x0); p.x1=Math.max(p.x1,g.x1); } else L.push({y0:g.y,y1:g.y,x0:g.x0,x1:g.x1}); });
  L.forEach(l=>{ if(l.y1-l.y0+1>Math.max(2,sp*(OMR._noVoltaTh? .28 : .34))) return;   /* fina: unha barra de unión é grosa (~½ espazo); 1.00: nas fotos de lonxe a raia da casilla engorda ata ~0,32 espazos */
    /* baleiro xusto enriba e debaixo (non é o bordo dunha mancha) */
    let fillA=0, fillB=0, n=0; for(let x=l.x0;x<=l.x1;x+=2){ n++; if(b[(l.y0-Math.round(sp*.4))*w+x]) fillA++; if(b[(l.y1+Math.round(sp*.4))*w+x]) fillB++; } if(fillA>n*.25 || fillB>n*.35) return;
    const hook=x=>{ let best=0; for(let dx=-1;dx<=2;dx++){ let k=0; for(let y=l.y1+1;y<l.y1+sp*3;y++){ if(b[y*w+x+dx]) k++; else break; } best=Math.max(best,k); } return best; };
    const hl=hook(l.x0), hr=hook(l.x1-2);
    if(hl<sp*.7 || hl>sp*2.6 || l.y1+hl>S.top-sp*.4) return;   /* o gancho non chega ao pentagrama (unha plica si) */
    /* número: primeira cifra debaixo da raia, á dereita do gancho */
    const cs=components(b,w,h,l.x0+2,l.y1+2,l.x0+sp*3,l.y1+sp*2.2,2).filter(k=>(k.y1-k.y0)>=sp*.4 && k.x0>l.x0+1).sort((p,q)=>p.x0-q.x0);
    let num=0; if(cs[0]){ const k=cs[0], a=(k.x1-k.x0+1)/(k.y1-k.y0+1); if(a<.45) num=1; else { const D=readDigit(b,w,k.x0,k.y0,k.x1,k.y1); if(D.e<.2 && D.d>=1 && D.d<=4) num=D.d; } }
    out.push({x0:l.x0, x1:l.x1, y:l.y0, n:num, closed:hr>=sp*.7}); });
  return out; }

const MARKS={"segno":["0.69:02552000722879910370731993182094034056008951018373499857539504999982200227999940593476999337282015980056044049028139912707401996621800025510:3.12","0.70:02795000141627940062350273045038100027101871006234049724507800599920121103999500870543894043260017800172000182054037206326004972614200069830:2.64","0.91:00000000050000120043000289624000061465000027005200003923472000189727200362896000047435940000250076000161004500052753710034079820005000100000:2.69"],"coda":["0.91:00002300000000230000000477500000462355000084232910029323294036954549733595454963029423294000852339100037236400000377400000002300000000230000:4.17","0.81:00004300000001661000001789710000775587000394554920059255294047957759744795775974059155295003945549200077557700002888820000016610000000440000:2.11","1.12:00000300000000030000000003000000037960000018568300004303150035865768664474454643004003150000420343000028677000000267100000000200000000020000:3.78"]};
const MK=Object.entries(MARKS).flatMap(([k,L])=>L.map(t=>{ const [a,g,hh]=t.split(':'); return {k, a:+a, g:Array.from(g,c=>+c/9), hh:+hh}; }));
/* ---------- segno e coda na imaxe (fotos e escaneados: sen texto que ler) ---------- */
/* por riba do pentagrama superior do sistema: un símbolo de 1,6–4,6 espazos que se parece aos modelos (tabla MARKS, tests/omr/make-marks.js)
   máis que a calquera cifra ou ao C do compás. O segno leva dous puntos que poden ir soltos: xúntanse ao recadro. */
function findMarks(A, S){ const s=A.b, w=A.w, sp=S.sp, out=[];
  const ya=Math.max(0,Math.round(S.top-sp*6.5)), yb=Math.round(S.top-sp*.25);
  const cs=components(s,w,A.h,S.x0-sp,ya,S.x1+sp,yb,Math.max(3,Math.round(sp*sp*.02)));
  cs.forEach(c=>{ const hh=(c.y1-c.y0+1)/sp, ww=(c.x1-c.x0+1)/sp;
    if(hh<1.6 || hh>4.6 || ww<.9 || ww>4) return; if(c.y1>=yb-1 || c.y0<=ya+1) return;   /* cortado polo bordo: unha plica ou outra cousa máis grande */
    let x0=c.x0, x1=c.x1, y0=c.y0, y1=c.y1;
    cs.forEach(d=>{ if(d===c) return; const dh=(d.y1-d.y0+1)/sp, dw=(d.x1-d.x0+1)/sp; if(dh>.75 || dw>.75 || dh<.15) return;
      if(d.y0>=c.y0 && d.y1<=c.y1 && d.x0>=c.x0-sp*.8 && d.x1<=c.x1+sp*.8){ x0=Math.min(x0,d.x0); x1=Math.max(x1,d.x1); } });
    const g=digitGrid(s,w,x0,y0,x1,y1), a=(x1-x0+1)/(y1-y0+1), err=T=>{ let e=0; for(let i=0;i<140;i++){ const v=g[i]-T.g[i]; e+=v*v; } return e/140+.5*(a-T.a)*(a-T.a); };
    const best={}; MK.forEach(T=>{ const e=err(T); if(best[T.k]==null || e<best[T.k]) best[T.k]=e; });
    let neg=1e9; DIGALL.forEach(T=>{ neg=Math.min(neg,err(T)); });   /* non debe parecer máis unha cifra (número de casilla, de compás…) */
    const L=Object.entries(best).sort((p,q)=>p[1]-q[1]), k=L[0][0], e=L[0][1];
    if(OMR._dbgMark) OMR._dbgMark({x:(c.x0-S.x0)/(S.x1-S.x0), hh, ww, k, e, m:L[1][1]-e, neg});
    if(e>MARK_MAX || neg-e<MARK_NEG || L[1][1]-e<MARK_SEP) return;
    out.push({k, x0, x1, y0, y1, e}); });
  return out; }
const MARK_MAX=.16, MARK_NEG=.01, MARK_SEP=.01;

/* ---------- textos de salto na imaxe (D.C., D.S., Fine, To Coda…) en fotos e escaneados ---------- */
/* Por riba do pentagrama superior do sistema xúntanse as letras en liñas de texto (compoñentes pequenos á mesma altura e pegados)
   e cada liña compárase enteira cos modelos (táboa WORDS, tests/omr/make-words.js: varias fontes, grade 6×24). Hai modelos doutros
   textos habituais (rit., a tempo, = 90, números…) para rexeitalos. «D.C. al», «D.S. al» e «To» só valen seguidos do glifo da coda. */
const WORDS=["dc|2.80|489657510000015764462000089101881000069300022000089100693000198000000000089100693000198000000000089101881031069300023032378546510294004754462188","dc|2.70|027975751000000376546600006920188100017930001400018800059400049500000000039600079200069400000000059400494032049500005032378546520187004764454188","dc|2.69|027744562000000254434600007400029200003710000200019200008400018300000000038000019300039100000000056000065000018300003100376444520056001644445038","dc|2.63|888876200000026888750000981127940000188301383000980001880000594000000000980001870000494000000000981127940341188301484033888886300682016889850078","dc|4.23|675500000045340000000000450823420180012342542243450732640280001383626628450827440181025383626628443204430014322443742243000000000000000003700000","dc|4.14|185620000016452000000000081362450064011442543244180367170082004362826717360637360072036282634717343204430014322444640341000000000000000005500000","dc|4.14|173520000004342000000000050061340042000342433133150065050060003241505505330435150051025151414505333203330013322442530231000000000000000004300000","dc|4.34|866100000277600000000000803646500530316616571664802635800620015737164607815472800451645637263717664045420046315447450462000000000000000007100000","ds|2.56|489656740000003754670000069300597000007710030000069300299200004997520000069300299200000135893000069300496014105000294032378645640049506644650297","ds|2.54|026985674000000275457000005950049500000781014000007930029800000499620000029810039600000015895000039600178113105100296032368645640049405644651297","ds|2.44|015954455200000055447200005800004920000292002100007600002940000068520000019300003920000001476000038100018500002200037000367434552005703644462067","ds|2.54|888886300000026888861000981126950000069300352000980000791000038865420000980000791000001245794000981126950242166200396034888886300385036888861068","ds|4.59|555100081033300000000000533523171062123145234033532714471038475557347446533574471020571163347447443034341033124277334143000000000000000245100000","ds|4.70|164200043024300000000000170713352053114134234033250752661028355446356446342563460022562436436526444144340043143256314242000000000000000343000000","ds|4.58|153300014013300000000000050512313033003123133022240441432005343343244324320540441010551234234405333123331033233145213232000000000000000233000000","ds|5.11|763000520464000000000000707263520612253354454264705356520266556616526617717546520407533616516617652254410363153256314163000000000000000464000000","dcfine|7.12|553003420000160454510000527006020000060342100000526125000025360341656556526125000015460363644667526126022054460341644660654335436046460450654644","dcfine|7.16|264001540000060355230000155106120000060242110000243316000036450342546636334325000054440453534665425225021065430510632660654426435066430620542553","dcfine|7.00|254001340000040154220000132304110000030040110000221404000014430041235435311404000031330153223344403204010041340220323340534223334035240320332442","dcfine|7.25|661016500000330563400000745044520023330621223022606051000056330510666366605051000047430673652577625243431065430500652552882518723066530500552365","dcfine|7.53|540002420000000142533000533305013231302342423423524505005646402542635567535605036646405542425563432511335542304432314334000000000410000000000000","dcfine|7.51|351001430000000232533000424314113332203322323313416515025554415522625556526515055444425513225462432502335523215413123333000000000500000000000000","dcfine|7.38|331000320000000030432000303213102231202230312313304323013434303230523354305313033433303321203351331401324422203321203232000000000300000000000000","dcfine|7.91|740004500000000132640000453305234444305333123524443504035444404533755456554505355444405533245352634403434533305422123234000000000400000000000000","dsfine|6.88|553003400000430554500000527005200000330522100000525208300046330521746556525202810027330562643667526122331066330521643660655345534066440630644655","dsfine|7.00|264002410000250354320000155205110000240422110000243406300046430522646636333402800055420652643665435221520156510600643560654345542176511710642553","dsfine|6.77|254002420000040255210000132304010000030231000000220404200035230321425435310400610033220442323344402201310044310400331340534135431055310510431452","dsfine|7.19|661017400000420664400000745043500023420721223032606036200056420611576366606004700058420874553577625231621156420601553551882528632076520501452375","dsfine|8.04|540051410000000040533000442242322334220340412423432440755555440550534567444441161535542650404563432331423753321430303334000000001420000000000000","dsfine|8.23|440040410000000041443000433341413333120340412323425440644565442540534456434441262554443540404463433331322633322430403333000000001500000000000000","dsfine|7.99|331030320000000021332000303320312223120231302222305320433244321340332344324221151343222330302252332321322442221420302133000000001410000000000000","dsfine|8.79|730223500000000031552000444424233545240541403625444522656464540551555466445522443464540651415463624413432542240441203234000000000610000000000000","dccoda|7.68|552005400000501540001500616033200000504220001500606052000154506104625535606051000045506005453526616243110355505215453555653515542265502543626566","dccoda|7.47|253003420000520342000600246116020000511502000500344234000046504302635646335243000145505204363555425233130245504216363545653516451165601643526466","dccoda|7.46|243002320000310232000400224104010000300401000300312222000034303201434435413232000133303103052333404022010133303114052333533314431154301443425454","dccoda|7.92|650027200003203610002300653063400133206433214331515050000464214016655455515050000374214024552456634261420554206254553546871548250566205816547476","dscoda|7.46|552014200004302430002500626031200003306020002500616037100363306005536546616006500274306006553536616220520554306016553556653544350565303434536566","dscoda|7.32|253003400000600451000600255105200000503412000500344207200155506103625546334203600434506105363555425220520544506125463545653544360464502544536466","dscoda|7.21|253003300000400341000400223203100000302301000300322305100143304002424435412302500313304004152333403110300422304014251343533334340452302433425355","dscoda|7.83|650047100004104600002400653063200234116433214432515064000564124016655455515016400484124023552456634242520564116254553545871558240665105817537476","fine|2.64|377555713940000000000000089100411310110110000110089103005951794696048475089557004950691198198478089101004950691198188000378420005862782287137743","fine|2.75|026755561186000000000000008800040121110011000110029612300692397478116677049546300770493067068473069101001850691086087100377310002850760285048542","fine|2.69|028744571072000000000000018300020220121131000231029211300470085356026228047335300550280055084353075000000720460073292000375100001830540183056441","fine|2.66|666666247200000000000000972222123103224310024420971111059208745950594385997777159208600870896678970000059208600870781022860000048207500760278773","fine|2.96|377556329300000000000000087002312111001000110000087022059339648604757100088563039319507819758300087011039319507808600023387300048428617713854168","fine|3.02|037655621850000000000000029500411211101100011000049314005924955930566600069446006805812934957300077001007606704926810012486200018517505813854168","fine|2.94|028644640620000000000000029200112201202200023100038114102701842811623700056335004503601806535200073000006305403707300000384100007306204614644138","fine|2.98|666664372000000000000000972222131131441002441000961110392396488058358100987774392293059088668300960000392293059077013123850000382283048027875048","tocoda|5.02|556520000054410000063000336121000550210100163000036055500720006543673455036082700820018276363256036082700640228266363836057156400164515633664756","tocoda|4.68|556500000045520000055000354300000550130000054000063166301910006543573548082544502800035267173627191625401810245358183636482366000464426516572765","tocoda|4.60|445500000033420000025000233200000420020000024000052245200600005341453336061502402500033055142505060504201500242155052505261444000443415415461645","tocoda|5.32|666400000266100000061000274133000743504301471240062365401700045637482654062532601700062358062575062443500722563448174645052177200388228715772857","tocoda|4.56|000280002544000000291000000280008203001000191000447280028000065617491565248280038000092947191367928280018102192947193747758381003645055517483757","tocoda|4.44|000046000354400000173000000045003710300000172010257454008300045716491658717373019200181757183537918281008301380856375445758281003645165427663765","tocoda|4.39|000025000243400000034000000033002500200000033000245242006100034523461336505151007000060245051505605050006100260445052405646050002534144416461645","tocoda|4.88|000080003761000000270000142080028246034004370330548080045000465646572663368180045000631853271575918180028136542754375455676470005882188328663857","dcal|4.12|464520000354400000000065380481003810410000000055380094006600000000437255380084007500000000138455380292215700212100837455584640640554517300666456","dcal|4.11|056540000154430000000039056075001740030000000037064047004700000000457446073057006600000001807364192073215700312002709273484530731654537001858283","dcal|4.09|045440000033330000000017052035000520020000000006061007002500000000244425060007004300000000504334160044003400210000605242463440430543406000647152","dcal|4.03|666400001576200000000029943750007624700000034129920280019100000000455629920280019100000000367729931661307513713100734729888611812788318100585848","dsal|3.89|465530000445200000000075391293002701200000000055391076001874000000538155391066000258500000249255391084122202612002819255584550372645247002848366","dsal|3.95|056541000144400000000039047056000630300000000037065029100583000000547456074038000059400002708264192065222105521004629183485550563546164002858283","dsal|3.84|045442000143400000000017043017100430200000000006062005300372000000445316070006200027300001505234170026001102500003406043463441162545243002636152","dsal|3.97|666400002676100000000029943760007515400000144129920291005842000000556629920291000358500000367729931660316304713001925729888611824887227000675838","to|1.52|975557999755567000000000620005999400025012332100000005999400003897227983000005999400007995005999000005999400006995005998000236888632001577558751","to|1.35|585557999755586000000000620018998100052012332200000049994000036884227984000189981000599810005999000599940000799500028994234788853200157864676410","to|1.30|485444798444468100000000320002994000023012332100000006971000037842113883000039940000796100000599000069710000995000003883123488532000257544465300","to|1.57|888889998888600000000000000029970000013566665410000029970000289842237984000029970000799500002999000029970000499710015995000028860000025887788630","-|3.11|035445200000000069100000493002300010000159100000970000007666038469135493970000029339377059113495691001429339377059176195156445306665038568268486","-|2.95|014544510000000029600000187100410010000119400100781000005648117469227378970000049109466058084076880001358039295086293194266445227463068485177484","-|2.91|003433510000000005500000163000310010000015300000650000005436204438215348830000036004535017063036740001255007263036081054154435226354037465056373","-|3.36|046762000000000057000000583258103431014457014420850000057367077387055491840000084029294057046693682048175049185067292393158983028883048776178567","-|1.77|000000000498200000000000111100110132000285110000389846771799303897420000079700010599400795000000079700000599400795000232378731001688510588431797","-|1.55|000000000017971000000000111100120112310026841000279966880289810399842000189810120399500499400000599500000699201898101332788200002887201798435997","-|1.57|000000000004830000100000122101320122100126722000059644450039500279421000178100000069200187000000494000000296000593000000671000000485200596320398","-|1.56|000000004772000330000000333134202331135983310000798654205992137983310000799200005992005970000000799200005992005981001333688200005882003898732888","-|4.31|231002611212231312220131337004717547484828372737558003628537273628264918838003718117273628272728333100422413232328430141000000000000000018300000","-|4.13|023100540312131312120031446300826464666746572737817200828525363737265619839002728117272818172636233100423303030338410330000000000000000047100000","-|4.05|023100530221121202120131334200614252645525361515605100506323342515054306616001516115150505152425232000312312020226300330000000000000000044000000","-|4.38|021003501201111101210120557005736637585818572756458003557647171717085508828003545227171718283627343201514413040417430451000000000000000017000000","-|4.74|276627455377316650476400760408754754746021830400940008601977829733920000940008601951104873920000770008600760041181940048277527620387436640486358","-|4.64|057735756057605671166710380325955382929131660500750006600776507821920000940007500862002773910000850108400850141282920148486318200486346640685248","-|4.54|045534556055505560154600350233722531817020520300720005401726307601700000810006203731001552600000820106103700120072700113474206000664144530664138","-|5.07|289507651785048840498200752818616618173251935600930008307768368512800000930108207622114783901100752818205625162292935727289407201795058840488228","-|2.58|000289128400000000000000001189103100000100100000485389149517955963793000880089139506930860494000880089139506930860494022386478348617832771585187","-|2.40|000039813840000000000000000139501310000000010000156379318812974795497000681078119603960692197000970296039405921870394032685585058406702840584288","-|2.30|000015700530000000000000000015500210000000010000045349304810573484366000560038105600650192056000840056007301820470074000574375018303710550183057","-|2.64|000059117400000000000000034359103202314412430000594489119505855975694000980059119505910870195000880079119505910860195023378668218505810760185068","-|2.56|000000000002766720166672222222100007921981593198333333100007930892792089444444200001464892692089111111000003102970593197000000000004647610156661","-|2.57|000000000001565730036584222222100005910681493069333333100006910591770079444444200001554872950196111111000013004822950482000000000027555100575620","-|2.67|000000000000453540035364222222000002900082270029333333100002910083640028444444100000354491820056111111000001000640920082000000000005445300463520","-|2.67|000000000003788610278861455555100018711960781286444444100018712980960079222222100003786880960078666666200003402950781296000000000003888510278861","-|3.30|000000000268004567106673222220000268002019539258333330000068000039249159444440000068000172049159111110000068002621139258000000000378406888505672","-|3.31|000000000158202658203675222220000258102107529139333330000066000038157049444440000075000372065057111110000193015400075084000000002585148887037640","-|3.41|000000000036200545303445222220000017100102616008333320000017000005244008444430000036000043053027111110000044002410062053000000000365127666026440","-|3.44|000000000486004887116883455540003567006318448157444430000057000049266039222220000057000583066039666660000057006721148157000000002788738888516883","-|2.56|000000000000475550166672222222100004940030593198333333100007965520792089444444200007931892692089111111000004940792593197000000000000575840156661","-|2.57|000000000000155472036584222222100002840031493069333333100006845510770079444444200019601862950196111111000018601962950482000000000003756510575620","-|2.67|000000000000044463035364222222000000730010270029333333100003834520640028444444100006500390820056111111000005500380920082000000000001644610463520","-|2.67|000000000001688720278861455555100006811420781286444444100019767620960079222222100019712880960078666666200007811880781296000000000001788720278861","-|0.93|123467899930000000000000322169999930000000000000000069999930000000000000000069999930000000000000000069999930000000134432344478888854431000489997","-|0.96|000012456789710000000000000232169999300000000000000000499997000000000000000000899982000000000000000005999930000000234431344458888744420000799985","-|0.93|000012345678200000000000000111004997000000000000000000039982000000000000000000289940000000000000000001799500000000000000223335887433210000038996","-|1.02|234678999960000000000000765321999960000000000000000000999960000000000000000000999960000000000000000000999960000000023333777778999987777500069999","-|0.98|288654456887641000000000253000000599995000000000000000002799962000000000000013588642000000000000135775421111111000024432888888888888888300289997","-|1.02|000048644456887631000000000153000000699982000000000000000037998510000000000000246985420000000000013566532000000000134431688888888888886100489985","-|0.98|000037544434457641000000000021000000007993000000000000000000268520000000000000002456420000000000001244442100000000000000588766666666664000038996","-|1.04|025788888888752000000000466662100159999300000000000000002489995100000000000245799754200000000000247998531000000000013333999998888888888500059999","-|3.35|016301928200000000000000035700927223214442332342053930927274846462834728331570927283127412702728410352524224328772410442000000000000035350000000","-|3.37|002700463700000000000000004720544503402341432242043740736455736181834618242561818274145363605427420352515134225643301441000000000000043610000000","-|3.27|001600433400000000000000004520513303301331322232034540505152525060614306141261505062033151505116310152404033214442202331000000000000033510000000","-|3.61|037105354000000000000000066405354255136542552663283805354756572363607218565735354742272463506328510233232255126562301562000000000000046630000000","-|5.09|025000000046000000000000048100000036000000014000036408571756347376557267156608183636138273645468412918183636628273645450511747272756557373637274","-|4.95|004300000018100000000000007500000018000000005000033705672557257385727267054806363626627281735566231817173645817262644630511737072764657343546463","-|4.72|002300000016000000000000004600000015000000002000022606460444246174545245054705053333505050541534220525054242505242450610510544152561545233352442","-|5.34|044000000053000000021000067012411463241224173141166237655573645467473646476435267153466434461868655635267264726434461712700734254873857533355475","-|5.86|540361000071000000000000470570000171000000004000362572662682656634737366346374475374675313825437317273475374405325725437513372652672735426727365","-|5.58|161162000045000000000000083380000044000000004000164470661673574745648356247463455463664434536527317354365374505343735617513552653672635226726453","-|5.51|150051000033000000000000070260000032000000002000161351451461454534526344244354154143344132414404316244055044104041423405413443433552414025525343","-|5.97|612500000250000000011000934703203451412314154141755636727656457544564647755652455357667036652707755653546357027072652717643517717644736056746485","-|3.89|000000000000000000160100434024214314400143342710635381754145630182382700635381754045630180282703655034215314400151251525740000000000000000000000","-|3.71|000000000000000000025010043303302321330023332550082753547027170036353720272672646017170054072813364134315314420041051535650000000000000000000000","-|3.84|000000000000000000013010043313312322330014422440050551345015051024032510241450435015050042041501343023204203320030031314520000000000000000000000","-|4.07|000000000000000000041300655056305613650015442830807460845127053027061700817360845227153026061702854046305512650014041435800000000000000000000000","-|2.46|144454000000004950000000760016000010003950001100698531017748503950386583025798149406923950792198600039349406923950792198754465016748404861276673","-|2.51|014545400000000495000000068102400001000493000100059841003746820781166484003698229503951860781089510039449305923941960296664465116657305840474640","-|2.44|014334200000000381000000064002200010000370000100048420015534600540264264001476155001820720730039400018273003702801920056644353036445104610553440","-|2.85|047775100000000860000000593137300344200860024420397531007844940860584485013569529400870860950069561018719501860860870078268887203778610760278872","-|2.93|655765540000000000000293402960151011005510651121002960178069328733972594002960068059308601960394002960068059308601960394014862049558306730773485","-|2.65|555665610000000000000077504940400000000530260022006910179207816953972594008700078019607803940592039500196049419605920870268620187468318734953861","-|2.57|644874550000000000010038201930231001103621462121003810064007317521842064005600072018119202800082007400280046038004600270148410185465138414731461","-|2.73|666666610000000300141057225952232003215942594123003930086008616942694169003930086008605910591069003930087029605910591069003830048856503872388258","-|2.35|000000000000028922892000000001000000008920893000498576064388108920893000298101023479308920893000298000495069308920893033487200387368427831784188","-|2.23|000000000000002892189200000000000100002980188000499684166369505950496000497112771069308920693000694003960188029701891032881001785586148613871398","-|2.19|000000000000001670049100000010000100000650047000286462145338401920064000392000650038103800182000560002930066006500370000730000674485007410561057","-|2.24|000000000000029802980000331420134420029802980000896421773496029802980000892001566698029802980000892006940398029802980133781003886568518701870188","-|3.19|000000000000000000059100000000010000100000039100445812846248351757339100235926701185013947539100952926700085003920039113774832764137530674248258","-|3.18|000000000000000000004920000000001000000001004800164770564516453275806600750754810166011866508400931936700084002940029213675833853057431674238258","-|3.16|000000000000000000002800000000001000000001002600153540433515342253704400630533500163001724406300810715300081001810007100664812643046320643217127","-|3.64|000000000000000000006500034200342003420034106500464815748257482663816500356927400084000876826500842927504274052840206513685662776127860387606428","-|1.64|000000000000000000158747000000010000110000499400378734798434897302699642079700299500599500599400079700299500599500599400389820499721699611699520","-|1.27|000000000000000000268546134313453134541013897320179720798414993004992000599203995007970018960000564004661026641069920000000000000000000299500000","-|1.18|000000000000000000265225134223442133430012794310078410496200871004940000494000781003940017600000550002630004520059200000000000000000000296000000","-|1.60|000000000000000000058977333034431024442001389833798645898654799501489844799200599500299700079700799200599400299700079700799200599400299700079700","-|1.93|488546974469730488545873299402994029950299400698299402994029950299400698399503995139961299523883222201222112221299523200000000000000000499520000","-|1.78|278644885448840168745885399501896107950189600599598104992039920399300696895007960069710698336841221002210012212995332000000000000000026994200000","-|1.67|168434773347720168434685077100782006920188000079394001950029600394000286781005930059300683124630210001200012212952321000000000000000015941000000","-|1.87|885689736798400587678962796006981049920598100698795005960039920597000699795005960039920598544994232002320013300597134310000000000000000597000000","-|3.04|000691000001860000000000001591001000860001000000484691384830860573726665860591770670862940139669860591770670862940039300485682374721761575415753","-|2.98|000395000000592000000000001293001000580001000010274691374730760473713758750671940670943920129566940853921852925800039300674841665503822864217642","-|2.96|000173000000370000000000000171001000360001000010153470353530540352612537630451700360622700117245810633600541703600037100663720644502711643116432","-|3.44|000560000002920000000000143560134202920243002430674760764842924837428366940562920562927500058678850661930652926603348012487660488712821777216874","-|3.63|596200000000000000000000293000002102113016400320293000184835838529417566293000395745707519329349293004292005707519319348485456057525717617625664","-|3.50|039620000000000000100000029300002201202203810220049100055653956917616557057000395724805807438049076004481006606619357057386454176416407618627561","-|3.35|039410000000000000000000027000002201112005410220045000062542735418216226054000463513405326054008072012640005306235063027373452264306106136226451","-|3.75|940000000000000024000000940000465125363178315651940004716539459166166266940005867539029155084048941115702239029156075057888851787228028148428872","-|3.24|006400005500000000260000034800246513411444230342062940825512655546372818331480825555552641372719410252244425443877240443000000000000004435000000","-|3.25|001710004800000000071000004730146603321433230342034650726462546355364628152471808391738173546437420251536154524492432441000000000000024450000000","-|3.19|001610003400000000030000004530135213310332220232034451505151525133333306141263406250606051426116310152534153404360412331000000000000023340000000","-|3.55|037100018000000000320000066502658055405553432663283806418054827064547319565736428272828074546318510241645154524573321562000000000000006571000000","-|1.31|124689920000015785478620321799920000189950039994000799920000499950029999000799920000499950029999000799920000179950039994344788854410014775577510","-|1.43|001246798100000367658872002239994000016982003998000049981000059930004997000079940000299700017993000499710000299600059940444788644100037865674100","-|1.41|001234782000000355434773001103960000017830000299000017820000179400000398000049500000398100001794000189100000497000016950233587332000047643455100","-|1.42|135788840000015788888620764279950000079930017994000079950000299900003998000079950000299900003998000079950000069930027994777788887760014789887520","-|1.34|124689920000067545688630332799920000043000059994000799920000000000179961000799920000000025874100000799920000025764211111344899954410499999999999","-|1.43|001245798100002764458874002327995000002400005999000039981000000000148973000069940000000024875200000399710000135653100000444799744101999888888840","-|1.42|001234782000000554444674001213980000001300000299000007940000000000002773000039710000000001355200000179400000012343100000233598432001698666666630","-|1.45|135788840000026789898741764279950000166620027996000079950000000000259972000079950000000268975200000079950000048984200000777799987760499998888888","-|0.63|006999999999999999999300006960000000000000000000006974444445555544332000001110000000012799999975665200000000000599999998688855554455667887765310","-|0.69|000003899999999999999996000027983000000000000000000389975445555544331000000111000000013799999830366300000000002799999830688765544455577766431000","-|0.69|000002887777777777777774000027940000000000000000000289633334334443220000000000000000000137999720243100000000000027999720588543444444344666431000","-|0.70|049999997777777777777720069999980000010000000000289999977888898888765420133333321000001158999998555566531100001258999997024577888888888887765310","-|4.00|668430000000000000000176137044244536153404410065037075664737281846450065037071064737281836450065034124233424284304410144000000000000182000000000","-|3.81|577600000000000000000185164145154443345134300082082466283645545571800180190640364453626453600370351243233232843044100341000000000002810000000000","-|3.64|456510000000000000000055043134143442334123300051061435161523513450510060060510243342505240600060141232222131632033100240000000000002500000000000","-|4.08|788600000000000000000008053066346858266724772008053386744444462358135008053261243443463447244008032046222222265512650004000000000000062000000000"];
const zNorm=g=>{ const n=g.length, m=g.reduce((a,b)=>a+b,0)/n, sd=Math.sqrt(g.reduce((a,b)=>a+(b-m)*(b-m),0)/n)||1; return g.map(v=>(v-m)/sd); };
const WD=WORDS.map(t=>{ const [k,a,g]=t.split('|'); return {k, a:+a, z:zNorm(Array.from(g,c=>+c/9))}; });
function wordGrid(s,w,x0,y0,x1,y1){ const bw=x1-x0+1, bh=y1-y0+1, g=[];
  for(let j=0;j<6;j++) for(let i=0;i<24;i++){ let n=0,t=0; const ya=Math.floor(y0+j*bh/6), yb=Math.max(ya+1,Math.ceil(y0+(j+1)*bh/6)), xa=Math.floor(x0+i*bw/24), xb=Math.max(xa+1,Math.ceil(x0+(i+1)*bw/24));
    for(let y=ya;y<yb;y++) for(let x=xa;x<xb;x++){ t++; if(s[y*w+x]) n++; } g.push(n/t); }
  return g; }
function findWords(A, S, skip){ const s=A.b, w=A.w, sp=S.sp, out=[];
  const ya=Math.max(0,Math.round(S.top-sp*6.5)), yb=Math.round(S.top-sp*.25);
  const cs=components(s,w,A.h,S.x0-sp*2,ya,S.x1+sp*2,yb,Math.max(2,Math.round(sp*sp*.008)))
    .filter(c=>{ const hh=(c.y1-c.y0+1)/sp, ww=(c.x1-c.x0+1)/sp; if(hh>2.4 || ww>3.5 || c.y1>=yb-1 || c.y0<=ya+1) return false;
      return !(skip||[]).some(q=>c.x1>=q.x0 && c.x0<=q.x1 && c.y1>=q.y0 && c.y0<=q.y1); })
    .sort((a,b)=>a.x0-b.x0);
  /* liñas: cada compoñente vai co grupo que remata xusto antes del e se solapa en altura */
  const G=[]; cs.forEach(c=>{ const g=G.find(g=>c.x0-g.x1<sp*1.1 && c.x0>g.x0 && c.y0<g.y1+sp*.1 && c.y1>g.y0-sp*.1 && (c.y1-c.y0<sp*.45 || Math.min(c.y1,g.y1)-Math.max(c.y0,g.y0)>Math.min(c.y1-c.y0,g.y1-g.y0)*.4));
    if(g){ g.x1=Math.max(g.x1,c.x1); g.y0=Math.min(g.y0,c.y0); g.y1=Math.max(g.y1,c.y1); g.n++; } else G.push({x0:c.x0,x1:c.x1,y0:c.y0,y1:c.y1,n:1}); });
  G.forEach(g=>{ const hh=(g.y1-g.y0+1)/sp, ww=(g.x1-g.x0+1)/sp; if(hh<.7 || hh>2.6 || ww<1.2) return;
    const gr=wordGrid(s,w,g.x0,g.y0,g.x1,g.y1), a=(g.x1-g.x0+1)/(g.y1-g.y0+1);
    const zg=zNorm(gr), best={}; WD.forEach(T=>{ let c=0; for(let i=0;i<144;i++) c+=zg[i]*T.z[i]; const e=1-c/144+.15*Math.pow(Math.log(a/T.a),2); if(best[T.k]==null || e<best[T.k]) best[T.k]=e; });   /* correlación: o groso da letra (negriña, foto borrosa) importa menos */
    const L=Object.entries(best).sort((p,q)=>p[1]-q[1]), k=L[0][0], e=L[0][1], sep=L[1][1]-e;
    if(OMR._dbgWord) OMR._dbgWord({x:(g.x0-S.x0)/(S.x1-S.x0), hh, ww, n:g.n, k, e, sep, k2:L[1][0]});
    if(k==='-' || e>WORD_MAX || sep<WORD_SEP) return;
    out.push({k, x0:g.x0, x1:g.x1, y0:g.y0, y1:g.y1, e}); });
  return out; }
const WORD_MAX=.45, WORD_SEP=.06;

/* ---------- saltos e sinais desde o texto do PDF (D.C., D.S., Fine, To Coda, Coda, Segno) ---------- */
const JUMP_RE=[[/d\.?\s*c\.?\s*al\s*fine/i,'dcfine'],[/d\.?\s*c\.?\s*al\s*coda/i,'dccoda'],[/d\.?\s*s\.?\s*al\s*fine/i,'dsfine'],[/d\.?\s*s\.?\s*al\s*coda/i,'dscoda'],
  [/^d\.?\s*c\.?$|^da\s*capo$/i,'dc'],[/^d\.?\s*s\.?$|^dal\s*segno$/i,'ds'],[/^fine\.?$/i,'fine'],[/^(to|al|a)\s*coda/i,'tocoda']];
OMR.readJumps = function(pages, T){ const out={};
  pages.forEach((A,pi)=>{ const TX=(A.text||[]).filter(t=>/\p{L}|[\uE047\uE048\u{1D10B}\u{1D10C}]/u.test(t.s)); if(!TX.length) return;
    const B=(T.boxes||[]).filter(b=>b.page===pi); if(!B.length) return;
    /* xuntar anacos da mesma liña («D.C.» «al» «Fine») */
    const L=[]; TX.slice().sort((a,b)=>a.y-b.y||a.x-b.x).forEach(t=>{ const l=L.find(q=>Math.abs(q.y-t.y)<t.h*.4 && t.x-(q.x+q.w)<t.h*1.2 && t.x>=q.x); if(l){ l.s+=' '+t.s; l.w=t.x+t.w-l.x; } else L.push({...t}); });
    L.forEach(l=>{ const s=l.s.replace(/[\s ]+/g,' ').trim(); let jump=null, mark=null;
      for(const [re,k] of JUMP_RE) if(re.test(s)){ jump=k; break; }
      if(!jump){ if(/^coda$|^[\uE048\u{1D10C}]$/iu.test(s)) mark='coda'; else if(/^segno$|^[\uE047\u{1D10B}]$/iu.test(s)) mark='segno'; }   /* tamén os glifos SMuFL/Unicode do segno e da coda no texto do PDF */
      if(!jump && !mark) return;
      /* compás: o recadro con esa x, o máis próximo en vertical (texto enriba ou debaixo do pentagrama) */
      const cx = jump ? l.x+l.w*.8 : l.x+l.w*.2, cy=l.y;   /* os saltos van ao final do compás; os sinais, ao comezo */
      let best=null, bd=1e9; B.forEach(b=>{ if(cx<b.x0-b.sp*.5 || cx>b.x1+b.sp*.5) return; const d=cy<b.y0? b.y0-cy : cy>b.y1? cy-b.y1 : 0; if(d>b.sp*7) return; if(d<bd){ bd=d; best=b; } });
      if(!best) return; const o=out[best.m]=out[best.m]||{}; if(jump) o.jump=jump; if(mark) o.mark=mark; }); });
  return out; };

/* 0.65: letra desde o texto do PDF (só PDF con texto: MuseScore, Sibelius, Finale, Dorico, LilyPond…). Cada sílaba vai á nota
   da voz 1 do pentagrama de enriba co centro máis próximo en x; as liñas de texto debaixo do pentagrama son as estrofas (1–4).
   Os guións entre sílabas non adoitan ser texto (débuxanse como liñas): míranse na imaxe, entre as dúas sílabas, á altura do medio da letra.
   Devolve {parte: {compás: {nota: {estrofa: 'sí-'}}}} */
OMR.readLyrics = function(pages, T){ const out={}; if(!T || !T.nx) return out;
  pages.forEach((A,pi)=>{ const TX=(A.text||[]).map(t=>({...t, s:(t.s||'').normalize('NFKC').trim()})).filter(t=>/\p{L}/u.test(t.s) && t.h>0); if(!TX.length) return;
    const byS={}; T.nx.forEach((row,k)=>row.forEach((q,m)=>{ if(!q || q.page!==pi) return; const o=byS[q.si]=byS[q.si]||{k,notes:[]}; q.xs.forEach((x,i)=>{ if(x!=null) o.notes.push({x,m,i}); }); }));
    const ST=A.staves, used=new Set();
    Object.entries(byS).forEach(([si,o])=>{ const S=ST[+si]; if(!S || !o.notes.length) return; const sp=S.sp;
      const nxt=ST.filter(q=>q!==S && q.top>S.bot && q.x1>S.x0 && q.x0<S.x1).reduce((a,q)=>Math.min(a,q.top),1e9), yLim=Math.min(nxt-sp*.8, S.bot+sp*11);
      /* texto debaixo do pentagrama, dentro do seu ancho e de tamaño de letra (non títulos) */
      const C=TX.filter(t=>!used.has(t) && t.y>S.bot+sp*.5 && t.y<yLim && t.x+t.w>S.x0 && t.x<S.x1+sp && t.h<sp*2.6 && t.h>sp*.5);
      if(!C.length) return;
      const lines=[]; C.slice().sort((a,b)=>a.y-b.y).forEach(t=>{ const l=lines.find(q=>Math.abs(q.y-t.y)<t.h*.45); if(l) l.it.push(t); else lines.push({y:t.y, it:[t]}); });
      lines.slice(0,4).forEach((l,vi)=>{ const verse=vi+1;
        /* anacos: palabras separadas por espazos dentro dun mesmo elemento de texto → repártese o ancho polas letras */
        const W=[]; l.it.forEach(t=>{ used.add(t); const ws=t.s.split(/\s+/).filter(Boolean), tot=ws.join(' ').length||1; let c=0;
          ws.forEach(wd=>{ const x0=t.x+t.w*c/tot, x1=t.x+t.w*(c+wd.length)/tot; c+=wd.length+1; W.push({s:wd, x0, x1, y:t.y, h:t.h}); }); });
        W.sort((a,b)=>a.x0-b.x0);
        /* sílaba → nota máis próxima (centro, ou o comezo da sílaba aliñado coa nota) */
        const pairs=[]; W.forEach((wd,wi)=>{ const cx=(wd.x0+wd.x1)/2; o.notes.forEach((n,ni)=>{ const d=Math.min(Math.abs(cx-n.x), Math.abs(wd.x0-(n.x-sp*.6))+sp*.15); if(d<=Math.max(sp*1.4,(wd.x1-wd.x0)/2+sp*.4)) pairs.push({wi,ni,d}); }); });
        pairs.sort((a,b)=>a.d-b.d); const wN={}, nW={}; pairs.forEach(p=>{ if(wN[p.wi]!=null || nW[p.ni]!=null) return; wN[p.wi]=p.ni; nW[p.ni]=p.wi; });
        W.forEach((wd,wi)=>{ const ni=wN[wi]; if(ni==null) return; let s=wd.s.replace(/^[-‐–]+|[-‐–_]+$/g,''); if(!s) return;
          const nx=W[wi+1]; let hy=/[-‐–]$/.test(wd.s);
          if(!hy && A.b){ const xa=Math.round(wd.x1+1), xb=Math.round(nx? nx.x0-1 : Math.min(S.x1+sp, wd.x1+wd.h*2.5)),   /* a última sílaba da liña: guión antes do final do sistema */ yc=wd.y, r=Math.max(1,Math.round(wd.h*.18));
            if(xb-xa>=2){ for(let y=Math.round(yc-r);y<=Math.round(yc+r)&&!hy;y++){ let run=0; for(let x=xa;x<=xb;x++){ if(A.b[y*A.w+x]){ if(++run>=Math.max(2,wd.h*.2)) break; } else run=0; }
                if(run>=Math.max(2,wd.h*.2)){ /* fino: non unha letra (a tinta non sobe nin baixa máis de ¼ da altura) */ let tall=false; for(let x=xa;x<=xb&&!tall;x++) if(A.b[Math.round(yc-wd.h*.35)*A.w+x] || A.b[Math.round(yc+wd.h*.35)*A.w+x]) tall=true; if(!tall) hy=true; } } } }
          const n=o.notes[ni], P=(out[o.k]=out[o.k]||{}), M=(P[n.m]=P[n.m]||{}), N=(M[n.i]=M[n.i]||{}); N[verse]=s+(hy?'-':''); }); }); }); });
  return out; };

/* ---------- anotacións a cor (lapis de cor, bolígrafo vermello/azul, marcador) ----------
   A tinta impresa é negra ou gris (sen cor); a das anotacións ten cor. Primeiro igualamos a cor do papel
   (luz cálida ou desigual das fotos: grade de bloques coa cor do papel de cada un) e despois marcamos os píxeles
   con croma alto. O lapis de grafito non se pode separar pola cor. */
OMR.colorInk = function(rgba, w, h){
  const N=w*h, B=Math.max(24,Math.round(Math.max(w,h)/24)), gw=Math.ceil(w/B), gh=Math.ceil(h/B), PR=new Float32Array(gw*gh*3);
  const lum=i=>rgba[i*4]*.3+rgba[i*4+1]*.59+rgba[i*4+2]*.11;
  /* papel de cada bloque: media dos píxeles máis claros (≥ máximo − 30) */
  for(let by=0;by<gh;by++) for(let bx=0;bx<gw;bx++){ const x0=bx*B, y0=by*B, x1=Math.min(w,x0+B), y1=Math.min(h,y0+B), st=Math.max(1,B>>4); let mx=0;
    for(let y=y0;y<y1;y+=st) for(let x=x0;x<x1;x+=st){ const l=lum(y*w+x); if(l>mx) mx=l; }
    let r=0,g=0,b=0,n=0; for(let y=y0;y<y1;y+=st) for(let x=x0;x<x1;x+=st){ const i=y*w+x; if(lum(i)>=mx-30){ r+=rgba[i*4]; g+=rgba[i*4+1]; b+=rgba[i*4+2]; n++; } }
    const o=(by*gw+bx)*3; PR[o]=r/n; PR[o+1]=g/n; PR[o+2]=b/n; }
  const paper=[0,1,2].map(c=>{ const v=[]; for(let i=0;i<gw*gh;i++) v.push(PR[i*3+c]); v.sort((a,b)=>a-b); return v[v.length>>1]; });
  /* un bloque cuberto de marcador ou de tinta non é papel: usar a mediana */
  /* comparado co papel dos bloques veciños (5×5), non co de toda a páxina: nas fotos a luz cambia de cor dun lado a outro (lámpada cálida, luz azulada da xanela, sombra) e iso non é marcador */
  const P0=PR.slice(), med=a=>{ a.sort((x,y)=>x-y); return a[a.length>>1]; };
  for(let by=0;by<gh;by++) for(let bx=0;bx<gw;bx++){ const o=(by*gw+bx)*3, loc=[0,1,2].map(c=>{ const v=[]; for(let y=Math.max(0,by-2);y<=Math.min(gh-1,by+2);y++) for(let x=Math.max(0,bx-2);x<=Math.min(gw-1,bx+2);x++) v.push(P0[(y*gw+x)*3+c]); return med(v); });
    const l=P0[o]*.3+P0[o+1]*.59+P0[o+2]*.11, pl=loc[0]*.3+loc[1]*.59+loc[2]*.11, c=Math.max(P0[o],P0[o+1],P0[o+2])-Math.min(P0[o],P0[o+1],P0[o+2]), pc=Math.max(...loc)-Math.min(...loc);
    if(l<pl*.7 || c>pc+40){ PR[o]=loc[0]; PR[o+1]=loc[1]; PR[o+2]=loc[2]; } }
  /* cor da impresión en cada bloque (fotos: a cámara tinxe o negro de marrón ou de azul segundo a luz): mediana dos píxeles escuros, suavizada cos veciños 5×5; sen ela, negro neutro */
  const DR=new Float32Array(gw*gh*3).fill(-1);
  { const st=Math.max(1,B>>4), D0=new Float32Array(gw*gh*3).fill(-1), med=a=>{ a.sort((x,y)=>x-y); return a[a.length>>1]; };
    for(let by=0;by<gh;by++) for(let bx=0;bx<gw;bx++){ const o=(by*gw+bx)*3, lp=PR[o]*.3+PR[o+1]*.59+PR[o+2]*.11, x0=bx*B, y0=by*B, x1=Math.min(w,x0+B), y1=Math.min(h,y0+B), C=[[],[],[]];
      for(let y=y0;y<y1;y+=st) for(let x=x0;x<x1;x+=st){ const i=y*w+x; if(lum(i)<lp*.4) for(let c=0;c<3;c++) C[c].push(rgba[i*4+c]); }
      if(C[0].length>=8){ const m=C.map(med); if(Math.max(...m)-Math.min(...m)<=140) for(let c=0;c<3;c++) D0[o+c]=m[c]; } }
    for(let by=0;by<gh;by++) for(let bx=0;bx<gw;bx++){ const o=(by*gw+bx)*3, C=[[],[],[]];
      for(let y=Math.max(0,by-2);y<=Math.min(gh-1,by+2);y++) for(let x=Math.max(0,bx-2);x<=Math.min(gw-1,bx+2);x++){ const q=(y*gw+x)*3; if(D0[q]>=0) for(let c=0;c<3;c++) C[c].push(D0[q+c]); }
      if(C[0].length>=3) for(let c=0;c<3;c++) DR[o+c]=med(C[c]); } }
  const mask=new Uint8Array(N), chroma=new Uint8Array(N), vmax=new Uint8Array(N), pl=new Uint8Array(N);   /* pl: gris do papel nese punto */
  for(let y=0;y<h;y++){ const fy=Math.max(0,Math.min(gh-1.001,(y+.5)/B-.5)), y0=Math.floor(fy), ay=fy-y0, y1=Math.min(gh-1,y0+1);
    for(let x=0;x<w;x++){ const fx=Math.max(0,Math.min(gw-1.001,(x+.5)/B-.5)), x0=Math.floor(fx), ax=fx-x0, x1=Math.min(gw-1,x0+1), i=y*w+x; let mx=0, mn=255;
      let L=0; const V=[0,0,0], Dn=[0,0,0]; let cast=true; for(let c=0;c<3;c++){ const p=(PR[(y0*gw+x0)*3+c]*(1-ax)+PR[(y0*gw+x1)*3+c]*ax)*(1-ay)+(PR[(y1*gw+x0)*3+c]*(1-ax)+PR[(y1*gw+x1)*3+c]*ax)*ay; L+=p*(c===0?.3:c===1?.59:.11);
        const v=Math.min(255, rgba[i*4+c]*255/Math.max(60,p)); V[c]=v; if(v>mx) mx=v; if(v<mn) mn=v;
        const q=[DR[(y0*gw+x0)*3+c],DR[(y0*gw+x1)*3+c],DR[(y1*gw+x0)*3+c],DR[(y1*gw+x1)*3+c]]; if(q.some(z=>z<0)) cast=false; else Dn[c]=Math.min(255,((q[0]*(1-ax)+q[1]*ax)*(1-ay)+(q[2]*(1-ax)+q[3]*ax)*ay)*255/Math.max(60,p)); }
      let ch=mx-mn;
      if(cast && ch>=30){ /* desvío da recta papel (255) → cor da impresión: só iso é cor de verdade */
        const dm=(Dn[0]+Dn[1]+Dn[2])/3, t=Math.max(0,Math.min(1,(255-(V[0]+V[1]+V[2])/3)/Math.max(30,255-dm)));
        const r=[0,1,2].map(c=>V[c]-(255+(Dn[c]-255)*t)), u=[0,1,2].map(c=>Dn[c]-dm), un=Math.hypot(...u), rg=q=>Math.max(...q)-Math.min(...q);
        if(un>=15){ /* a curva de tons da cámara non é recta: o desvío na mesma dirección ca a cor da impresión conta a metade */
          const k=(r[0]*u[0]+r[1]*u[1]+r[2]*u[2])/(un*un), par=u.map(x=>x*k), per=r.map((x,c)=>x-par[c]); ch=Math.min(ch, rg(per)+rg(par)*.5); }
        else ch=Math.min(ch, rg(r)); } chroma[i]=ch; vmax[i]=mx; pl[i]=Math.min(255,L); if(ch>=55 && ch>=mx*.3 && mx>=45) mask[i]=1; } }
  const pen=pencilInk(rgba, w, h, pl, chroma, mask); if(pen){ for(let i=0;i<N;i++) if(pen[i]) mask[i]=1; }
  /* zonas: celas de 8 px con tinta, xuntadas (cada anotación, un recadro); fóra o ruído */
  const C=8, cw=Math.ceil(w/C), chh=Math.ceil(h/C), cell=new Uint16Array(cw*chh);
  for(let i=0;i<N;i++) if(mask[i]) cell[((i/w|0)/C|0)*cw+((i%w)/C|0)]++;
  const lab=new Int32Array(cw*chh).fill(-1), zones=[];
  for(let s=0;s<cw*chh;s++){ if(cell[s]<3 || lab[s]>=0) continue; const z={x0:1e9,y0:1e9,x1:-1,y1:-1,px:0,cells:[]}, st=[s]; lab[s]=zones.length;
    while(st.length){ const q=st.pop(), qx=q%cw, qy=q/cw|0; z.cells.push(q); z.px+=cell[q]; z.x0=Math.min(z.x0,qx*C); z.y0=Math.min(z.y0,qy*C); z.x1=Math.max(z.x1,qx*C+C); z.y1=Math.max(z.y1,qy*C+C);
      for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){ const nx=qx+dx, ny=qy+dy; if(nx<0||ny<0||nx>=cw||ny>=chh) continue; const o=ny*cw+nx; if(cell[o]>=3 && lab[o]<0){ lab[o]=zones.length; st.push(o); } } }
    zones.push(z); }
  const minPx=Math.max(40, N/40000), keep=[];
  /* 0.31: un trazo que risca unha nota queda partido pola cabeza negra (alí non hai cor): os anacos pequenos e próximos
     (≤ ~1/50 da páxina) xúntanse; o grupo de ≥2 anacos vale con metade do tamaño mínimo */
  { const sm=zones.filter(z=>z.px<minPx && z.px>=24), D=Math.max(24, Math.max(w,h)/70), near=(a,b)=>a.x0-D<=b.x1 && b.x0-D<=a.x1 && a.y0-D<=b.y1 && b.y0-D<=a.y1, seen=new Set();
    sm.forEach(z=>{ if(seen.has(z)) return; const g=[z], st=[z]; seen.add(z);
      while(st.length){ const a=st.pop(); sm.forEach(b=>{ if(!seen.has(b) && near(a,b)){ seen.add(b); g.push(b); st.push(b); } }); }
      if(g.length<2 || g.length>6) return; const px=g.reduce((s,b)=>s+b.px,0); if(px<Math.max(80,minPx*.5)) return;
      const M=g[0]; g.slice(1).forEach(b=>{ M.px+=b.px; M.cells.push(...b.cells); M.x0=Math.min(M.x0,b.x0); M.y0=Math.min(M.y0,b.y0); M.x1=Math.max(M.x1,b.x1); M.y1=Math.max(M.y1,b.y1); b.px=-1; });
      M.joined=1; }); }
  zones.forEach(z=>{ if(z.px<0) return; if(z.px>=minPx || z.joined){ keep.push(z); return; } z.cells.forEach(q=>{ const qx=q%cw, qy=q/cw|0; for(let y=qy*C;y<Math.min(h,qy*C+C);y++) for(let x=qx*C;x<Math.min(w,qx*C+C);x++) mask[y*w+x]=0; }); });
  /* cor media de cada zona (para amosala) */
  /* cor media de cada zona e o seu brillo típico (canle máis clara, coa cor do papel igualada) */
  keep.forEach(z=>{ let r=0,g=0,b=0,n=0; const H=new Uint32Array(256); for(let y=z.y0;y<Math.min(h,z.y1);y++) for(let x=z.x0;x<Math.min(w,z.x1);x++){ const i=y*w+x; if(mask[i]){ r+=rgba[i*4]; g+=rgba[i*4+1]; b+=rgba[i*4+2]; n++; H[vmax[i]]++; } }
    let acc=0, med=255; for(let v=255;v>=0;v--){ acc+=H[v]; if(acc>=n*.5){ med=v; break; } }
    z.rgb=n?[r/n|0,g/n|0,b/n|0]:[200,0,0]; z.med=med; z.x1=Math.min(w,z.x1); z.y1=Math.min(h,z.y1); delete z.cells;
    z.hl = n>=(z.x1-z.x0)*(z.y1-z.y0)*.4 && med>=200 && n>=Math.max(3000,N/3000); });   /* marcador: zona chea e clara */
  /* borde (antialias, JPEG): 1 px arredor con algo de cor tamén é anotación */
  if(keep.length){ const m2=mask.slice(); for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; if(mask[i]||chroma[i]<22) continue; if(mask[i-1]||mask[i+1]||mask[i-w]||mask[i+w]) m2[i]=1; } mask.set(m2); }
  let n=0; for(let i=0;i<N;i++) n+=mask[i];
  /* valor para «omitir»: o gris do papel; pero onde a tinta de cor é moito máis escura ca no resto da súa zona, debaixo hai
     impresión (unha barra ou liña que cruza o bolígrafo, as liñas baixo o marcador): queda a súa canle máis clara */
  /* o marcador é transparente: en toda a zona vale a canle máis clara */
  let clean=null; if(keep.length){ clean=pl.slice(); keep.forEach(z=>{ const lim=z.hl? 256 : z.med*.75; for(let y=Math.max(0,z.y0-2);y<Math.min(h,z.y1+2);y++) for(let x=Math.max(0,z.x0-2);x<Math.min(w,z.x1+2);x++){ const i=y*w+x; if(mask[i] && vmax[i]<lim) clean[i]=vmax[i]*pl[i]/255; } }); }
  return {mask: keep.length?mask:null, clean, zones:keep, n, paper}; };
/* 0.32: lapis de grafito. Non ten cor, pero é moito máis claro ca a tinta impresa: trazos grises (entre a tinta e o papel)
   que non son o bordo dunha figura impresa (lonxe de píxeles escuros) nin liñas longas (liñas grises do pentagrama nos PDF de
   Particol, seguidas co ángulo da páxina). Nas imaxes de 1 bit (escaneados en branco e negro) non se pode separar. */
function pencilInk(rgba, w, h, pl, chroma, mask){
  const N=w*h, v=new Uint8Array(N), H=new Uint32Array(256);
  for(let i=0;i<N;i++){ const l=rgba[i*4]*.3+rgba[i*4+1]*.59+rgba[i*4+2]*.11, x=Math.min(255, l*255/Math.max(60,pl[i])|0); v[i]=x; H[x]++; }
  let nd=0; for(let x=0;x<200;x++) nd+=H[x]; if(nd<N*.002) return null;
  let acc=0, P=0; for(let x=0;x<200;x++){ acc+=H[x]; if(acc>=nd*.2){ P=x; break; } }
  let mid=0; for(let x=Math.round(P+(200-P)*.3);x<200;x++) mid+=H[x]; if(mid<nd*.01) return null;   /* 1 bit: sen grises */
  const Tp=P+(200-P)*.42, Tg=212, R=3;
  /* lonxe da tinta escura (o bordo esvaído das figuras impresas non é lapis) */
  const dk=new Uint8Array(N); for(let i=0;i<N;i++) if(v[i]<Tp) dk[i]=1; const I=integral(dk,w,h);
  const c=new Uint8Array(N); let nc=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(v[i]<Tp || v[i]>=Tg || chroma[i]>=45 || mask[i]) continue;
    if(boxSum(I,w,Math.max(0,x-R),Math.max(0,y-R),Math.min(w,x+R+1),Math.min(h,y+R+1))) continue; c[i]=1; nc++; }
  /* foto borrosa: os trazos finos impresos (plicas, números de compás) tamén quedan grises e non se distinguen do lapis.
     Medida: píxeles grises pegados á tinta escura por cada píxel escuro (nítido ≲ 0,45; foto ≳ 0,75) */
  let ne=0, ndk=0; for(let i=0;i<N;i++){ if(dk[i]) ndk++; else if(v[i]<Tg && !c[i]) ne++; }
  if(!nc) return null; const blur=ne>ndk*.55;
  /* 0.33: foto borrosa. Os trazos finos impresos quedan grises coma o lapis: os que son liñas (barras, plicas, liñas do
     pentagrama partidas) quítanse pola forma (máis abaixo); o espazo entre liñas (sp) mídese coas carreiras verticais */
  let sp=0, spq=0; { const HW=new Uint32Array(80), HB=new Uint32Array(12);
    for(let x=0;x<w;x+=3){ let run=0, on0=false; for(let y=0;y<h;y++){ const o=v[y*w+x]<Tg; if(o===on0) run++; else { if(on0){ if(run<12) HB[run]++; } else if(run<80) HW[run]++; run=1; on0=o; } } }
    let bw=0, bb=1; for(let r=5;r<80;r++) if(HW[r]>HW[bw]) bw=r; for(let r=1;r<12;r++) if(HB[r]>HB[bb]) bb=r;
    if(HW[bw]>=20) spq=bw+bb;   /* espazo entre liñas do pentagrama (tamén nas imaxes nítidas: para seguir as liñas ata o lombo, 0.42) */
    if(blur){ sp=bw+bb; if(sp<11 || HW[bw]<20) return null; } }   /* moi pouca resolución (≲ 95 ppp): non se distingue */
  const low=blur && sp<14;   /* 0.35: pouca resolución (~110 ppp) */
  /* liñas longas (as do pentagrama impresas en gris): seguidas co ángulo da páxina, axustándose ±1 px en cada paso
     (páxina curvada) e pasando por debaixo das figuras impresas; fóra */
  const tr=new Uint8Array(low?N:0);   /* tr: liñas e verticais impresas seguidas (± 1 px) */
  const ang=skewAngle(blur?Uint8Array.from(v,x=>x<Tg?1:0):c,w,h), t=Math.tan(ang*Math.PI/180), L=Math.max(60,w/10), gap=blur?6:3, ys=new Int32Array(w), on=(x,y)=>y>=0&&y<h&&(c[y*w+x]||v[y*w+x]<Tg);
  const T0=Math.ceil(Math.abs(t)*w/2)+1;
  /* 0.42 (0k): dúas pasadas (esquerda→dereita e dereita→esquerda); unha liña xa seguida máis de L px (recta: non é un círculo) segue a súa inclinación local
     tamén por debaixo das figuras escuras, busca ±2 px e non se corta por ocos curtos, para chegar ata o lombo da páxina curvada
     (as liñas grises xunto ao lombo saían como lapis e borrábanse ao omitir). Probado: deixala curvarse máis rápido empeora o lapis nas fotos */
  for(const dir of [1,-1]) for(let y0=-T0;y0<h+T0;y0++){ let st=-1, last=-1, yc=y0-(w/2)*t*dir, drift=0, lastAdj=-1e9, chain=-1e9;   /* chain: onde rematou a última liña longa (un oco curto non a corta) */
    /* foto borrosa: só se hai outra liña paralela a un espazo (pentagrama); a parte plana dun círculo a lapis non a ten */
    const lo=()=>Math.min(st,last), hi=()=>Math.max(st,last);
    const par=()=>{ if(!blur) return true; let a=0, b=0; for(let x=lo();x<=hi();x++){ const y=ys[x]; let ha=0, hb=0; for(let e=-1;e<=1;e++){ if(on(x,y-sp+e)) ha=1; if(on(x,y+sp+e)) hb=1; } a+=ha; b+=hb; } return Math.max(a,b)>=(hi()-lo()+1)*.5; };
    const longL=()=>hi()-lo()>=L || Math.abs(st-chain)<=gap*4;
    const flush=()=>{ const ok=st>=0 && longL() && par(); if(ok){ for(let x=lo();x<=hi();x++){ const y=ys[x]; for(let dy=-2;dy<=2;dy++){ const yy=y+dy; if(yy>=0&&yy<h){ c[yy*w+x]=0; if(low && dy>=-1 && dy<=1) tr[yy*w+x]=1; } } } chain=last; }
      st=-1; if(!ok) drift=0; };
    for(let k=0;k<w;k++){ const x= dir>0? k : w-1-k; yc+=t*dir;
      /* liña longa: seguir a súa inclinación local (os últimos 16 px), tamén por debaixo dunha figura escura (clave, alteración) */
      /* (só se hai outra liña do pentagrama a un espazo: un círculo a lapis que toca a liña non a ten e non se segue) */
      const ext=spq>0 && st>=0 && longL(), d0=drift; let pm=false;
      if(ext && Math.abs(last-st)>=16 && Math.abs(x-last)<=gap){ const q=last-dir*16, sl=(ys[last]-ys[q])/16; drift=ys[last]+sl*Math.abs(x-last)-yc; }
      let y=Math.round(yc+drift), hit=on(x,y);
      /* axuste lento (≤ 1 px cada 10): segue a curva da páxina pero non un círculo a lapis */
      if(!hit && st>=0 && Math.abs(x-lastAdj)>=10){ if(on(x,y-1)){ y--; drift--; hit=true; lastAdj=x; } else if(on(x,y+1)){ y++; drift++; hit=true; lastAdj=x; } }
      if(!hit && ext) for(const e of [-2,2]) if(!hit && on(x,y+e)){ y+=e; drift+=e; hit=true; pm=true; }   /* liña longa: ata 2 px */
      if(hit && ext && (pm || drift!==d0 || Math.abs(x-last)>gap || hi()-lo()<L)){ let p=false; for(let e=-1;e<=1 && !p;e++) if(on(x,y-spq+e)||on(x,y+spq+e)) p=true;
        if(!p){ hit=false; drift=d0; y=Math.round(yc+drift); } }
      const G2= ext ? gap*3 : gap;   /* unha liña longa non se corta por un oco curto (bordo claro dunha figura) */
      ys[x]=y; if(hit){ if(st<0||Math.abs(x-last)>G2){ flush(); st=x; } last=x; } else if(st>=0 && Math.abs(x-last)>G2){ flush(); } }
    flush(); }
  /* foto borrosa: verticais rectas de ≥ 2,5 espazos (barras, plicas; tamén cruzan as liñas e as cabezas escuras), seguidas
     co ángulo da páxina ±1 px; fóra (unha plica a lapis tamén se vai, pero a súa cabeza queda) */
  const rv=new Uint8Array(blur?N:0);   /* rv: onde se quitou unha vertical (± 3 px) */
  if(blur){ const Lv=sp*2.5, xs=new Int32Array(h), T1=Math.ceil(Math.abs(t)*h/2)+1;
    for(let x0=-T1;x0<w+T1;x0++){ let st=-1, last=-1, xc=x0+(h/2)*t, drift=0, lastAdj=-1e9; const onv=(x,y)=>x>=0&&x<w&&(c[y*w+x]||v[y*w+x]<Tg);
      const flush=()=>{ if(st>=0 && last-st>=Lv) for(let y=st;y<=last;y++){ const x=xs[y]; for(let dx=-3;dx<=3;dx++){ const xx=x+dx; if(xx>=0&&xx<w){ if(dx>=-2&&dx<=2) c[y*w+xx]=0; if(low && dx>=-1&&dx<=1) tr[y*w+xx]=1; rv[y*w+xx]=1; } } } st=-1; drift=0; };
      for(let y=0;y<h;y++){ xc-=t; let x=Math.round(xc+drift), hit=onv(x,y);
        if(!hit && st>=0 && y-lastAdj>=10){ if(onv(x-1,y)){ x--; drift--; hit=true; lastAdj=y; } else if(onv(x+1,y)){ x++; drift++; hit=true; lastAdj=y; } }
        xs[y]=x; if(hit){ if(st<0||y-last>2){ flush(); st=y; } last=y; } else if(st>=0 && y-last>2) flush(); }
      flush(); } }
  /* restos de liñas (anacos longos e rectos en horizontal: a recta axustada pasa a < 1,5 px de todo) e puntos soltos: fóra */
  const CC=components(c,w,h,0,0,w,h,1,true), cand=[];
  CC.forEach(q=>{ const bw=q.x1-q.x0+1, bh=q.y1-q.y0+1;
    /* foto borrosa: anacos de liña do pentagrama (baixos), de barra ou plica (estreitos) e cousas pequenas (números de compás): fóra */
    const bad = blur && (q.n<sp*sp*.55 || (bh<=sp*.45 && bw<=sp*3) || (bw<=sp*.45 && bh<=sp*2.5));
    const own=(x,y)=>CC.lab[y*CC.W+x]===q.id;
    /* foto borrosa: casillas 1.ª/2.ª e os seus anacos (raia co ángulo da páxina e ganchos verticais nos extremos):
       ≥ 75 % dos píxeles na franxa máis chea (± ¼ de espazo) ou nos extremos */
    let rect=false; if(blur && !bad && bw>=sp*1.5){ const Hr=new Map(); let best=0, r0=0;
      for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y)){ const r=Math.round(y-t*x); const k=(Hr.get(r)||0)+1; Hr.set(r,k); }
      const tol=Math.max(2.5,sp*.25); Hr.forEach((_,r)=>{ let a=0; for(let e=-Math.floor(tol);e<=Math.floor(tol);e++) a+=Hr.get(r+e)||0; if(a>best){ best=a; r0=r; } });
      let near=0; for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y) && (Math.abs(y-t*x-r0)<=tol || x<=q.x0+sp*.3 || x>=q.x1-sp*.3)) near++;
      rect = near>=q.n*.75; }
    if(!bad && !rect && q.n>=10 && bw<bh*5) return;
    if(!bad && !rect && q.n>=10){ let n=0,sx=0,sy=0,sxx=0,sxy=0; for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y)){ n++; sx+=x; sy+=y; sxx+=x*x; sxy+=x*y; }
      const m=(n*sxy-sx*sy)/Math.max(1e-9,n*sxx-sx*sx), b0=(sy-m*sx)/n; let r=0; for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y)) r+=(y-m*x-b0)**2;
      if(Math.sqrt(r/n)>1.5 && !rect) return; }
    const px=[]; for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y)){ c[y*w+x]=0; px.push(y*w+x); }
    if(bad && bh>=bw*.7 && !(bw<=sp*.25 && px.some(i=>rv[i]))) cand.push(px); });
  /* 0.34: foto borrosa. Onde o lapis cruza o pentagrama, as liñas e barras (grises coma el) pártenno en anacos pequenos que
     caen como «cousas pequenas»; volven se están a ≤ 1 espazo dun trazo de lapis xa aceptado (en cadea). Non os anacos
     deitados (restos das liñas do pentagrama) nin os estreitos pegados a unha barra ou plica quitada */
  if(blur && cand.length){ const D=Math.max(3,Math.round(sp));
    for(let it=0;it<8 && cand.length;it++){ const Ic=integral(c,w,h), add=[];
      for(let k=cand.length-1;k>=0;k--){ const px=cand[k]; if(px.some(i=>{ const x=i%w, y=i/w|0; return boxSum(Ic,w,Math.max(0,x-D),Math.max(0,y-D),Math.min(w,x+D+1),Math.min(h,y+D+1))>0; })){ add.push(px); cand.splice(k,1); } }
      if(!add.length) break; add.forEach(px=>px.forEach(i=>c[i]=1)); } }
  /* o lapis pegado á impresión (dentro dos R px que se deixaron fóra): crece uns pasos polos grises veciños, para que non
     queden restos que parezan corchetes ou alteracións */
  for(let it=0;it<=R;it++){ const add=[]; for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; if(c[i] || v[i]<Tp || v[i]>=Tg || chroma[i]>=45 || mask[i]) continue;
      if(c[i-1]||c[i+1]||c[i-w]||c[i+w]) add.push(i); } if(!add.length) break; add.forEach(i=>c[i]=1); }
  /* 0.35: pouca resolución (foto de ~110 ppp). Onde o lapis cruza unha liña do pentagrama, unha barra ou unha plica (grises
     coma el), ese anaco devólvese á impresión: (1) as liñas e verticais seguidas (tr); (2) nas filas, un anaco de lapis
     curto (≤ 0,9 espazos) con liña fina a ambos lados (máis escura ca 3 px por riba e por baixo; nun lado vale unha barra).
     Sen isto, os cortes nas liñas grises rompían o pentagrama (compases perdidos) */
  if(low){ for(let i=0;i<N;i++) if(tr[i]) c[i]=0;
    const Lr=Math.max(6,Math.round(sp*.9)), back=[],
      lin=(x,y)=>{ if(x<0||x>=w||y<3||y>=h-3) return false; const i=y*w+x; return !c[i] && v[i]<Tg+20 && v[i]<Math.min(v[i-3*w],v[i+3*w])-10; },
      ink=(x,y)=>x>=0&&x<w&&!c[y*w+x]&&v[y*w+x]<Tg,
      side=(x,y,dx,any)=>{ let n=0; for(let k=1;k<=3;k++){ const xx=x+dx*k; if(lin(xx,y)||lin(xx,y-1)||lin(xx,y+1) || (any && (ink(xx,y)||ink(xx,y-1)||ink(xx,y+1)))) n++; } return n>=2; };
    for(let y=3;y<h-3;y++){ let x=0; while(x<w){ if(!c[y*w+x]){ x++; continue; } let b=x; while(b+1<w && c[y*w+b+1]) b++;
        if(b-x+1<=Lr && ((side(x,y,-1) && side(b,y,1,1)) || (side(x,y,-1,1) && side(b,y,1)))) for(let k=x;k<=b;k++) back.push(y*w+k); x=b+1; } }
    back.forEach(i=>c[i]=0); }
  /* 0.36: foto borrosa. Texto impreso en gris (o «0» de «♩ = 90», cifras dun número): un trazo pequeno (≤ 2,2 espazos) con
     outro trazo da mesma altura (±30 %), aliñado, non fino (≥ 0,35 da altura: unha plica non) e pegado (oco ≤ 0,6 da altura) á esquerda ou á dereita é unha letra dunha
     palabra impresa, non lapis. Un número de dedo ou un «p» a lapis van soltos */
  if(blur){ const ink=new Uint8Array(N); for(let i=0;i<N;i++) if(c[i] || v[i]<Tg) ink[i]=1;
    const CQ=components(c,w,h,0,0,w,h,1,true);
    CQ.forEach(q=>{ const bw=q.x1-q.x0+1, bh=q.y1-q.y0+1; if(bh>sp*2.2 || bw>sp*2.2 || bh<sp*.6) return;
      const own=(x,y)=>CQ.lab[y*CQ.W+x]===q.id, gap=Math.max(3,Math.round(bh*.6));
      const nb=dir=>{ const xs=dir>0? q.x1+1 : q.x0-1;
        for(let k=0;k<=gap;k++){ const x=xs+dir*k; if(x<0||x>=w) return false;
          for(let y=q.y0;y<=q.y1;y++){ const i=y*w+x; if(!ink[i] || own(x,y)) continue;
            /* recadro do veciño (enchido limitado a unha xanela de 3 alturas) */
            const seen=new Set([i]), st=[i]; let x0=x,x1=x,y0=y,y1=y, out=false;
            while(st.length){ const j=st.pop(), jx=j%w, jy=j/w|0; if(jx<x0)x0=jx; if(jx>x1)x1=jx; if(jy<y0)y0=jy; if(jy>y1)y1=jy;
              if(Math.abs(jx-x)>bh*3 || jy<q.y0-bh || jy>q.y1+bh){ out=true; break; }
              for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const nx=jx+dx, ny=jy+dy; if(nx<0||ny<0||nx>=w||ny>=h) continue; const o=ny*w+nx; if(ink[o] && !seen.has(o) && !own(nx,ny)){ seen.add(o); st.push(o); } } }
            if(out) continue; const nh=y1-y0+1, nw=x1-x0+1;
            if(nh>=bh*.7 && nh<=bh*1.3 && Math.abs((y0+y1)-(q.y0+q.y1))<=bh*.6 && nw>=bh*.35 && nw<=bh*1.5 && seen.size>=bh) return true; }
        } return false; };
      if(nb(-1) || nb(1)) for(let y=q.y0;y<=q.y1;y++) for(let x=q.x0;x<=q.x1;x++) if(own(x,y)) c[y*w+x]=0; }); }
  return c; }
/* gris para ler: 'omit' → a tinta de cor pásase a papel; 'read' → lese como a impresa;
   {read:[zonas]} → só esas zonas (índices de K.zones, recadro ± 3 px) se len; o resto omítese */
OMR.inkGray = function(rgba, w, h, mode){
  const g=new Uint8Array(w*h); for(let i=0;i<w*h;i++) g[i]=(rgba[i*4]*.3+rgba[i*4+1]*.59+rgba[i*4+2]*.11)|0;
  const K=OMR.colorInk(rgba,w,h);
  if(K.mask && mode!=='read'){ const R=mode && mode.read ? new Set(mode.read) : null; let keep=null;
    if(R && R.size){ keep=new Uint8Array(w*h); K.zones.forEach((z,j)=>{ if(!R.has(j)) return;
      for(let y=Math.max(0,z.y0-3);y<Math.min(h,z.y1+3);y++) keep.fill(1, y*w+Math.max(0,z.x0-3), y*w+Math.min(w,z.x1+3)); }); }
    for(let i=0;i<w*h;i++) if(K.mask[i] && !(keep && keep[i])) g[i]=K.clean[i];
    if(keep){ K.hand=new Uint8Array(w*h); for(let i=0;i<w*h;i++) if(K.mask[i] && keep[i]) K.hand[i]=1; } }
  else if(K.mask) K.hand=K.mask;   /* hand: a tinta de cor que se le (para OMR.analyze(g,{ink:K.mask, hand:K.hand})) */
  return {g:{w,h,data:g}, ink:K}; };
/* píxeles de anotación en cada compás (recadro do compás ± 3 espazos por riba e por baixo) → {compás: px} */
OMR.inkMeasures = function(pages, T){ const res={};
  pages.forEach((A,pi)=>{ if(!A.ink) return; const B=(T.boxes||[]).filter(b=>b.page===pi); if(!B.length) return; const w=A.w, h=A.h, sp=B[0].sp||16;
    /* zonas: celas de ~½ espazo con tinta, xuntadas; cada zona vai aos compases que teñen polo menos un 20 % dela */
    const C=Math.max(4,Math.round(sp/2)), cw=Math.ceil(w/C), ch=Math.ceil(h/C), cell=new Uint32Array(cw*ch);
    for(let y=0;y<h;y++){ const o=y*w, r=(y/C|0)*cw; for(let x=0;x<w;x++) if(A.ink[o+x]) cell[r+(x/C|0)]++; }
    const lab=new Int32Array(cw*ch).fill(-1);
    for(let s0=0;s0<cw*ch;s0++){ if(!cell[s0] || lab[s0]>=0) continue; const st=[s0], cs=[]; let tot=0; lab[s0]=s0;
      while(st.length){ const q=st.pop(), qx=q%cw, qy=q/cw|0; cs.push(q); tot+=cell[q];
        for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){ const nx=qx+dx, ny=qy+dy; if(nx<0||ny<0||nx>=cw||ny>=ch) continue; const o=ny*cw+nx; if(cell[o] && lab[o]<0){ lab[o]=s0; st.push(o); } } }
      if(tot<Math.max(25,sp*sp*.5)) continue;
      const per={}; cs.forEach(q=>{ const cx=(q%cw+.5)*C, cy=((q/cw|0)+.5)*C;
        let best=null, bd=1e9; B.forEach(b=>{ if(cx<b.x0-b.sp*.3 || cx>b.x1+b.sp*.3) return; const d=cy<b.y0? b.y0-cy : cy>b.y1? cy-b.y1 : 0; if(d>b.sp*4.5) return; if(d<bd){ bd=d; best=b; } });
        if(best) per[best.m]=(per[best.m]||0)+cell[q]; });
      Object.entries(per).forEach(([m,n])=>{ if(n>=tot*.2 && n>=Math.max(20,sp*sp*.3)) res[m]=(res[m]||0)+n; }); } });
  /* compases cunha nota corrixida ou riscada a man (a raia que risca é fina e queda partida pola cabeza: pode non chegar ao mínimo) */
  [...(T.parts||[]), ...(T.parts2||[])].forEach(P=>(P||[]).forEach((M,m)=>{ if((M||[]).some(n=>n.fix) && !res[m]) res[m]=1; }));
  return res; };

/* ---------- partitura enteira ---------- */
const BEATS={w:4,h:2,q:1,'8':.5,'16':.25,'32':.125};
const CONF_LOW=.6;   /* por debaixo, o compás márcase para revisar aínda que cadre */
const evBeats=e=>BEATS[e.dur]*(e.dots?1.5:1);

/* transcribe: varias páxinas → partitura. conf: {key (quintas), time:[num,den], clefs:[...]} (opcional: o confirmado pola persoa) */
OMR.transcribe = function(pages, conf){
  conf=conf||{};
  /* a persoa confirmou N pentagramas por sistema: os sistemas que quedaron partidos (edición sen raia inicial) xúntanse cos seguintes mentres sumen ≤ N */
  if(conf.staves>1) pages.forEach(A=>{ if(!A.systems.some(z=>z.length<conf.staves)) return; const out=[];
    A.systems.forEach(z=>{ const L=out[out.length-1]; if(L && L.length<conf.staves && L.length+z.length<=conf.staves) L.push(...z); else out.push(z.slice()); }); A.systems=out; });
  const staffReads=[]; // por páxina e sistema
  pages.forEach((A,pi)=>A.systems.forEach((sys,syi)=>{ const R=sys.map(si=>{ const S=A.staves[si]; const hdr=classifyHeader(A,S,S.x0+S.sp*16); return OMR.readStaff(A,S,si,hdr); });
    staffReads.push({pi, syi, sys, R}); }));
  const nStaves = conf.staves || (staffReads.length ? Math.round(staffReads.map(z=>z.R.length).sort()[Math.floor(staffReads.length/2)]) : 1);
  // armadura e clave: votación entre sistemas
  const vote=a=>{ const c={}; a.forEach(v=>c[v]=(c[v]||0)+1); return Object.entries(c).sort((x,y)=>y[1]-x[1] || Math.abs(+y[0]||0)-Math.abs(+x[0]||0))[0]?.[0]; };   /* empate: mellor a lectura con alteracións */
  /* cambios de armadura (0.28): en cada sistema, a da cabeceira (votada entre os seus pentagramas) e as que veñen despois dunha barra.
     Un sistema cunha armadura distinta só conta como cambio se o seguinte tamén a ten (ou é o último e todos os pentagramas coinciden);
     ou se volve á armadura inicial ou o sistema anterior remata en barra dobre; se non, é unha mala lectura. A armadura inicial: a do primeiro sistema se o segundo a confirma */
  const SK=staffReads.map(z=>{ const R0=z.R.slice(0,nStaves), hs=R0.map(r=>r.hdr.fifths), h=+vote(hs), nm=Math.max(...z.R.map(r=>r.meas.length)), mids={};
    for(let m=1;m<nm;m++){ const ks=R0.map(r=>r.meas[m] && r.meas[m].bl && r.meas[m].bl.key!=null ? r.meas[m].bl.key : null); if(ks.filter(v=>v!=null).length*2>R0.length) mids[m]=+vote(ks.filter(v=>v!=null)); }
    const ends=Object.keys(mids).length? mids[Math.max(...Object.keys(mids).map(Number))] : h;
    const cs=R0.map(r=>r.cour).filter(v=>v!=null), cour= cs.length*2>R0.length ? +vote(cs) : null;   /* armadura de cortesía ao final do sistema */
    return {h, unan:hs.every(v=>v===h), mids, ends, cour}; });
  const gvote=+vote(staffReads.flatMap(z=>z.R.map(r=>r.hdr.fifths)));
  const fifths = conf.key!=null ? conf.key : (SK.length && (SK.length===1 || SK[1].h===SK[0].ends) ? SK[0].h : gvote);
  { let cur=fifths; SK.forEach((k,zi)=>{ k.start=null;
      const pb=zi>0 && (staffReads[zi-1].R[0].bars||[]).slice(-1)[0], dbl=!!pb && (pb.kind==='double' || (pb.kind==='thick' && !OMR._noThickDbl));   /* 0.52: nas fotos a barra dobre sae como unha raia grosa */   /* o sistema anterior remata en barra dobre */
      if(zi>0 && k.h!==cur && k.unan && (dbl || k.h===fifths || SK[zi-1].cour===k.h || (zi===SK.length-1 ? R0len(zi)>1 : SK[zi+1].h===k.ends))){ k.start=k.h; cur=k.h; }
      /* 0.48: un pentagrama sen compás na cabeceira que leu máis alteracións ca a armadura vixente tomou a alteración da primeira
         nota pola armadura: volve lerse coa cabeceira ata a última alteración da armadura (a da nota queda para a nota) */
      if(!OMR._noHdrFix){ const z=staffReads[zi]; z.R.forEach((r,ri)=>{ const hd=r.hdr; if(!hd || hd.time || !hd.accX || hd.fifths===cur) return;
        if(Math.abs(hd.fifths)<=Math.abs(cur) || (cur && Math.sign(cur)!==Math.sign(hd.fifths))) return;
        const n=Math.abs(cur), A=pages[z.pi], S=A.staves[z.sys[ri]], h2=Object.assign({}, hd, {fifths:cur, timeEnd: n? hd.accX[n-1] : hd.clefBox.x1, accX:hd.accX.slice(0,n)});
        z.R[ri]=OMR.readStaff(A,S,z.sys[ri],h2); }); }
      Object.keys(k.mids).map(Number).sort((a,b)=>a-b).forEach(m=>{ if(k.mids[m]===cur) delete k.mids[m]; else cur=k.mids[m]; }); });
    function R0len(zi){ return staffReads[zi].R.slice(0,nStaves).length; } }
  /* sistemas con menos pentagramas (introdución só de piano nunha canción con voz e piano): a que pentagramas corresponden?
     O que mellor cadre coas claves dos sistemas completos; en empate, os de abaixo (a voz é a que cala) */
  { const full=staffReads.filter(z=>z.R.length>=nStaves), ref=Array.from({length:nStaves},(_,k)=>vote(full.map(z=>z.R[k]&&z.R[k].clef).filter(Boolean)));
    staffReads.forEach(z=>{ z.off=0; const n=z.R.length; if(n>=nStaves || !full.length) return; let best=-1;
      for(let off=0;off<=nStaves-n;off++){ let sc=0; z.R.forEach((r,i)=>{ if(r.clef===ref[i+off]) sc++; }); if(sc>=best){ best=sc; z.off=off; } } }); }
  const clefs = conf.clefs || Array.from({length:nStaves},(_,k)=>vote(staffReads.map(z=>z.R[k-z.off]&&z.R[k-z.off].clef).filter(Boolean))||'treble');
  // compás: o confirmado, o lido das cifras (votado entre pentagramas) ou a suma máis frecuente dos compases
  let time=conf.time, timeSrc=time?'conf':null, timeSym=null;
  if(!time){ const rd=staffReads.flatMap(z=>z.R.map((r,k)=>r.hdr.time? OMR.readTime(pages[z.pi], pages[z.pi].staves[z.sys[k]], r.hdr.time) : null)).filter(Boolean);
    const v=vote(rd.map(t=>t.num+'/'+t.den+(t.sym?'/'+t.sym:''))); if(v){ const q=v.split('/'); time=[+q[0],+q[1]]; if(q[2]) timeSym=q.slice(2).join('/'); timeSrc='cifras'; } }
  /* 1.06: as cabezas dun acorde (mesma x e figura, coma en build) contan unha vez; antes un acorde de tres notas sumaba tres veces e en coro ou piano saía 9/4 no canto de 3/4 */
  const mainEv=M=>{ if(OMR._noChordSum) return M.ev; const out=[]; M.ev.forEach(e=>{ const p=out[out.length-1]; if(e.k==='n' && p && p.k==='n' && p.x!=null && Math.abs(p.x-e.x)<(e.r-e.l) && p.dur===e.dur){ p.beamNext=e.beamNext; return; } out.push(Object.assign({},e)); }); return out; };   /* a barra cara á nota seguinte é a da última cabeza do acorde (entre cabezas da mesma plica sempre «hai barra») */
  if(!time){ timeSrc='figuras'; const sums=staffReads.flatMap(z=>z.R.flatMap(r=>r.meas).map(m=>mainEv(m).reduce((a,e)=>a+evBeats(e),0))).map(v=>Math.round(v*4)/4);
    const best=+vote(sums.filter(v=>v>0)) || 4; time = {4:[4,4],3:[3,4],2:[2,4],1.5:[3,8],6:[6,4],2.5:[5,8],3.5:[7,8],4.5:[9,8],5:[5,4]}[best] || (Number.isInteger(best)? [best,4] : [4,4]);
    /* 3/4 ou 6/8: en 6/8 as corcheas van unidas de tres en tres; en 3/4, de dúas, catro ou seis */
    if(best===3){ let three=0, other=0;
      staffReads.forEach(z=>z.R.forEach(r=>r.meas.forEach(M=>{ let run=0, t=0; mainEv(M).forEach(e=>{
        /* onde empezan as figuras longas: en 6/8 en 0 e 1,5 (negra con puntillo); en 3/4 en 1 e 2 (negra) */
        const L=evBeats(e); if(Math.abs(t-1.5)<.01 && L>=1.5) three+=1; if((Math.abs(t-1)<.01||Math.abs(t-2)<.01) && L>=1 && !e.dots) other+=1;
        if(e.dur==='q' && e.dots && (Math.abs(t)<.01||Math.abs(t-1.5)<.01)) three+=.5;
        t+=L; if(e.k!=='n') return; if(e.dur==='8'||e.dur==='16') run++; if(!e.beamNext){ if(run===3) three++; else if(run===2||run===4||run===6) other++; run=0; } }); })));
      time = three>other ? [6,8] : [3,4]; } }
  let cap = time[0]*4/time[1], cur=time.slice();   /* cap: pulsos de negra do compás actual (cambia cos cambios de compás) */
  // reconstruír pentagramas → partes
  const parts=Array.from({length:nStaves},()=>[]), parts2=Array.from({length:nStaves},()=>[]), flags=[], boxes=[], nx=Array.from({length:nStaves},()=>[]);   /* nx: x de cada nota (voz 1) para a letra */
  const sumOf=L=>L.reduce((a,n)=>a+BEATS[n.dur]*(n.dots?1.5:1),0);
  const build=(evs,k)=>{ const L=[];
    /* un silencio de redonda é o compás enteiro: se hai notas nesa voz, era outra cousa (anaco de ligadura sobre unha liña) */
    if(evs.some(e=>e.k==='n')) evs=evs.filter(e=>!(e.k==='r' && e.dur==='w' && !e.strike));
    evs.forEach(e=>{ if(e.k==='r') L.push({rest:true, dur:e.dur, dots:e.dots, omr:e.conf<.75?'?':undefined, fix:e.fix||undefined});
      else { if(e.pos!=null){ const dia=(DIA0[clefs[k]]||30)+e.pos; e.step=STEPS[((dia%7)+7)%7]; e.oct=Math.floor(dia/7); }   /* clave votada entre todos os sistemas */
        // acordes: cabezas coa mesma plica (o puntillo pode verse só nunha delas)
        const prev=L[L.length-1]; if(prev && !prev.rest && prev._x!=null && Math.abs(prev._x-e.x)<e.r-e.l && prev.dur===e.dur){ (prev.chord=prev.chord||[]).push({step:e.step,oct:e.oct,acc:e.acc||null}); prev.dots=Math.max(prev.dots||0,e.dots||0); if(e.chordFix){ prev.chordFix=1; prev.omr='?'; } if(e.accQ){ prev.accQ=1; prev.omr='?'; } return; }
        L.push({rest:false, step:e.step, oct:e.oct, acc:e.acc||null, dur:e.dur, dots:e.dots, tie:!!e.tie, _x:e.x, omr: (e.conf<.86||e.accQ)?'?':undefined, fix: e.fix||undefined, chordFix: e.chordFix||undefined, accQ: e.accQ||undefined}); } });
    /* silencio de redonda só no compás: compás enteiro de silencio (en calquera compás) */
    if(L.length===1 && L[0].rest && L[0].dur==='w' && !L[0].dots && !L[0].fix && Math.abs(cap-4)>1e-6) return [];
    L._xs=L.map(n=>n._x??null); L.forEach(n=>delete n._x); return L; };
  const keys={}, times={}, reps={}, why={}, mconf=[], voltas={}, marks={}, jumps={}, sysDiff=[];
  const voteT=L=>{ const v=vote(L.filter(Boolean).map(t=>t.num+'/'+t.den+(t.sym?'/'+t.sym:''))); if(!v) return null; const q=v.split('/'); return q[2]? [+q[0],+q[1],q.slice(2).join('/')] : [+q[0],+q[1]]; };
  staffReads.forEach((z,zi)=>{ const nm=Math.max(...z.R.map(r=>r.meas.length));
    /* pentagramas do sistema con distinto número de compases: as barras non están claras */
    const nmDiff = z.R.slice(0,nStaves).some(r=>r.meas.length!==nm);
    /* 0.66: lista para o aviso global da revisión (páxina, sistema na páxina, compases de cada pentagrama, primeiro compás) */
    if(nmDiff && nStaves>1) sysDiff.push({page:z.pi, sys:staffReads.slice(0,zi).filter(q=>q.pi===z.pi).length, counts:z.R.slice(0,nStaves).map(r=>r.meas.length), m0:parts[0].length, m1:parts[0].length+nm-1});
    const VO=findVoltas(pages[z.pi], pages[z.pi].staves[z.sys[0]]), MKS=findMarks(pages[z.pi], pages[z.pi].staves[z.sys[0]]);
    /* textos de salto: «D.C. al», «D.S. al» e «To» seguidos do glifo da coda → al Coda (e ese glifo non é o sinal da coda) */
    const WDS=findWords(pages[z.pi], pages[z.pi].staves[z.sys[0]], MKS).filter(q=>{ const sp0=pages[z.pi].staves[z.sys[0]].sp, to={dcal:'dccoda', dsal:'dscoda', to:'tocoda'}[q.k]; if(!to) return true;
      const i=MKS.findIndex(c=>c.k==='coda' && c.x0>=q.x1-sp0 && c.x0-q.x1<sp0*2.5 && c.y1>q.y0 && c.y0<q.y1); if(i<0) return false; q.k=to; q.x1=MKS[i].x1; MKS.splice(i,1); return true; });
    for(let m=0;m<nm;m++){ const mi=parts[0].length; let bad=false;
      /* cambio de compás: ao comezo do sistema (cabeceira) ou despois dunha barra; votado entre os pentagramas do sistema */
      const tR = m===0 ? (zi>0 ? voteT(z.R.slice(0,nStaves).map((r,k)=>r.hdr.time? OMR.readTime(pages[z.pi], pages[z.pi].staves[z.sys[k]], r.hdr.time) : null)) : null)
                       : voteT(z.R.slice(0,nStaves).map(r=>r.meas[m] && r.meas[m].bl && r.meas[m].bl.time));
      if(tR && mi>0 && (tR[0]!==cur[0] || tR[1]!==cur[1])){ cur=tR; times[mi]=tR.slice(); cap=cur[0]*4/cur[1]; }
      { const kq=SK[zi]; const kv = m===0 ? kq.start : kq.mids[m]; if(kv!=null && mi>0) keys[mi]=kv; }
      /* repeticións: puntos á dereita da barra de inicio, á esquerda da de fin (vale con que os vexa a maioría dos pentagramas) */
      const rs=z.R.slice(0,nStaves).filter(r=>r.meas[m]);
      const has=(f)=>rs.filter(f).length*2>=rs.length && rs.length>0;
      let rp=(has(r=>((r.meas[m].bl||{}).rep||'').includes('s'))?'s':'')+(has(r=>((r.meas[m].br||{}).rep||'').includes('e'))?'e':'');
      if(rp) reps[mi]=rp;
      { const M0=z.R[0].meas[m]; if(M0){ const c=(M0.x0+M0.x1)/2, v=VO.find(q=>c>q.x0 && c<q.x1); if(v) voltas[mi]=v;
          /* segno e coda van ao comezo do compás (pode saír un pouco á esquerda da barra) */
          const sp0=pages[z.pi].staves[z.sys[0]].sp; MKS.forEach(q=>{ const cx=(q.x0+q.x1)/2; if(cx>=M0.x0-sp0*.8 && cx<M0.x1-sp0*.8 && !Object.values(marks).includes(q.k)) marks[mi]=q.k; });
          /* os saltos van ao final do compás: a parte dereita do texto (o último compás do sistema colle o que sobresaia) */
          WDS.forEach(q=>{ if(q.used) return; const cx=q.x0+(q.x1-q.x0)*.8; if(cx>=M0.x0-sp0*.5 && (cx<M0.x1+sp0*.5 || m===nm-1)){ jumps[mi]=q.k; q.used=1; } }); } }
      const W=[]; if(nmDiff && nStaves>1) W.push('bars'); let cf=1, chordM=false, accM=false;
      z.R.forEach((r,k0)=>{ const k=k0+(z.off||0); if(k>=nStaves) return; const M=r.meas[m], S=pages[z.pi].staves[z.sys[k0]], ev=M?M.ev:[];
        let L=build(ev,k), L2=null; const ok=L=>!L.length || Math.abs(sumOf(L)-cap)<1e-6;
        /* dúas voces no mesmo pentagrama: plicas cara arriba (voz 1) e cara abaixo (voz 2) */
        const dual=ev.some(e=>e.stem2);
        if((!ok(L) || dual) && ((ev.some(e=>e.stem&&e.stem.dir>0) && ev.some(e=>e.stem&&e.stem.dir<0)) || dual)){
          const mid=(S.top+S.bot)/2, isV2=e=> e.k==='n' ? !!(e.stem && e.stem.dir<0) : e.y>mid+S.sp*.6;
          /* as cabezas con dúas plicas van ás dúas voces, cada unha coa súa figura */
          const up=e=>e.stem2? Object.assign({},e,e.stem.dir>0?{}:{stem:e.stem2, dur:e.dur2, stem2:null}) : e, down=e=>e.stem2? Object.assign({},e,e.stem.dir<0?{}:{stem:e.stem2, dur:e.dur2, stem2:null}) : e;
          const ev1=ev.filter(e=>e.stem2 || !isV2(e)).map(up), ev2=ev.filter(e=>e.stem2 || isV2(e)).map(down);
          ev2.forEach(e=>{ if(e.k!=='n') return; const o=ev1.find(q=>q.k==='n' && Math.abs(q.x-e.x)<S.sp*1.2 && q.dur===e.dur); if(o) e.dots=Math.max(e.dots||0,o.dots||0); });   /* o puntillo vese nunha voz e non na outra */
          const A1=build(ev1,k), A2=build(ev2,k);
          if(ok(A1) && ok(A2) && A1.length && A2.length){ L=A1; L2=A2; } }
        /* puntillo perdido: se ao compás lle falta xusto o valor do puntillo dunha única figura, póñselle (en laranxa, dubidoso) */
        const fixDot=X=>{ if(!X || ok(X)) return; const miss=cap-sumOf(X); if(miss<=0) return; const c=X.filter(n=>!n.dots && Math.abs(BEATS[n.dur]/2-miss)<1e-6); if(c.length===1){ c[0].dots=1; c[0].omr='?'; } };
        fixDot(L); fixDot(L2);
        if(!ok(L) || (L2 && !ok(L2))) bad=true;
        if(L.concat(L2||[]).some(n=>n.chordFix)) chordM=true;   /* 0.37: nota unida a un acorde sen ver a plica enteira */
        if(L.concat(L2||[]).some(n=>n.accQ)) accM=true;   /* 0.68: alteración dubidosa */
        /* confianza do compás neste pentagrama: cadra?, notas dubidosas, nada lido (nin sequera o silencio) */
        { const all=L.concat(L2||[]), nd=all.filter(n=>n.omr).length; let c=(!ok(L)||(L2&&!ok(L2)))? .35 : 1;
          if(all.length) c*=1-.6*nd/all.length; if(!ev.length) c*=.55; cf=Math.min(cf,c); }
        nx[k][parts[k].length]={page:z.pi, si:z.sys[k0], xs:L._xs||[]}; delete L._xs; if(L2) delete L2._xs;
        parts[k].push(L); parts2[k][parts[k].length-1]=L2||undefined;
        if(M) boxes.push({m:mi, k, page:z.pi, x0:M.x0, x1:M.x1, y0:S.top, y1:S.bot, sp:S.sp}); });
      for(let k=0;k<nStaves;k++) if(parts[k].length<=mi) parts[k].push([]);   /* pentagrama que non está neste sistema: compás baleiro */
      if(bad) W.unshift('sum');
      if(nmDiff && nStaves>1) cf*=.6;
      mconf[mi]=Math.round(cf*100)/100;
      if(!W.length && cf<CONF_LOW) W.push('doubt');   /* cadra, pero con moitas dúbidas */
      if(!W.length && chordM) W.push('chord');
      if(!W.length && accM) W.push('acc');
      if(W.length){ flags.push(mi); why[mi]=W[0]; } } });
  /* 0.68: acorde nunha parte que case non ten acordes (< 4 % das notas): adoita ser unha mancha ou unha nota duplicada (segunda) → dubidoso */
  if(!OMR._noRareChord) parts.forEach((P,k)=>{ const N=[...P, ...parts2[k].filter(Boolean)].flat().filter(n=>!n.rest), nc=N.filter(n=>n.chord).length;
    if(!nc || nc>=N.length*.04) return;
    [P, parts2[k]].forEach(Q=>Q.forEach((M,m)=>(M||[]).forEach(n=>{ if(n.rest || !n.chord) return; n.omr='?';
      if(!flags.includes(m)){ flags.push(m); why[m]='chord1'; mconf[m]=Math.min(mconf[m]??1,.7); } }))); });
  flags.sort((a,b)=>a-b);
  /* número das casillas: o lido, ou pola orde (a primeira tras un inicio de repetición é a 1.ª, a seguinte a 2.ª…) */
  const vk=Object.keys(voltas).map(Number).sort((a,b)=>a-b), vnum={}; let prev=null, k=0;
  vk.forEach(m=>{ const v=voltas[m]; if(prev && v===prev.v){ vnum[m]=prev.n; prev={v,n:prev.n,m}; return; }
    const adj=prev && (m===prev.m+1 || (m===prev.m+2 && (reps[m-1]||'').includes('e'))); k = adj? k+1 : 1;   /* despois do fin de repetición vén a seguinte casilla */ const n = v.n && (!adj || v.n===k) ? v.n : k; vnum[m]=n; k=n; prev={v,n,m}; });
  return {fifths, keys, time, timeSrc, timeSym, times, reps, voltas:vnum, marks, jumps, why, conf:mconf, clefs, parts, parts2, flags, boxes, nStaves, nx, sysDiff}; };

OMR.helpers={findWords, findMarks, dewarp, traceStaves, binarize, staffMetrics, findStaves, removeLines, components, resample, rotate, skewAngle, classifyHeader, barlines, headCandidates, BEATS};
if(typeof module!=='undefined' && module.exports) module.exports=OMR; else root.OMR=OMR;
})(typeof window!=='undefined'?window:globalThis);
