/* Xera partituras ao chou coa propia app, debúxaas como no PDF e garda tres versións de cada páxina
   (limpa, escaneada e foto de móbil) xunto coa solución en JSON.   node make-fixtures.js [cantas] [saída] */
const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path'); const {openApp}=require('./lib');
const N=+(process.argv[2]||8), OUT=process.argv[3]||path.join(__dirname,'fixtures');
const CASES=[ // [modelo, clave, armadura, compás]
  ['solo','treble','C',[4,4]], ['solo','treble','G',[3,4]], ['solo','bass','F',[4,4]], ['solo','treble','D',[2,4]],
  ['solo','treble','Bb',[6,8]], ['solo','treble','A',[4,4]], ['solo','bass','Eb',[3,4]], ['solo','treble','E',[4,4]],
  ['solo','alto','C',[4,4]], ['solo','treble','Ab',[2,2]] ];
const GEN = function(seed, tpl, clef, key, num, den, struct, keych, chord){
  let s=seed*9301+49297; const R=()=>{ s=(s*9301+49297)%233280; return s/233280; }; const pick=a=>a[Math.floor(R()*a.length)];
  newProject({title:'Proba '+seed, template:tpl, num, den, key, measures:12, tempo:90});
  P.parts.forEach(pt=>{ pt.clef=clef; pt.short=''; });
  /* STRUCT=1: estrutura máis rica — C e ¢ en vez de 4/4 e 2/2, repetición nos compases 5–8 con casillas 1.ª (8) e 2.ª (9), cambio de compás no 9, Fine no 4 e D.C. al Fine no 12 (pares: To Coda no 4 e D.S. al Coda no 12); segno no 2 e coda no 11 */
  if(struct){ P.meas[4].rep='s'; P.meas[7].rep='e'; P.meas[7].volta=1; P.meas[8].volta=2; P.meas[3].jump= seed%2? 'fine' : 'tocoda'; P.meas[11].jump= seed%2? 'dcfine' : 'dscoda'; P.meas[1].mark='segno'; P.meas[10].mark='coda'; P.meas[8].time = (num===3&&den===4)? {num:4,den:4} : {num:3,den:4};
    const VF=Vex.Flow, A=VF.Stave.prototype.addTimeSignature; if(!A.__p){ VF.Stave.prototype.addTimeSignature=function(t,...r){ return A.call(this, t==='4/4'?'C':t==='2/2'?'C|':t, ...r); }; VF.Stave.prototype.addTimeSignature.__p=1; } }
  /* KEYCH=1 (0.28): cambio de armadura no compás 7 (a metade dun sistema) e volta á orixinal no 10 */
  if(keych){ const K2=['D','Eb','C','A','Bb','F','G','Ab','E','C'].filter(k=>k!==key); P.meas[6].key=K2[seed%K2.length]; P.meas[9].key=key; }
  const RANGE={treble:[30,40], bass:[18,28], alto:[24,34]}[clef];                 // índices diatónicos (oitava*7+grao)
  const STEPS='cdefgab'; const D={w:4,h:2,q:1,'8':.5,'16':.25};
  P.parts.forEach(pt=>{ const V=VOICES(pt)[0]; let dia=Math.round((RANGE[0]+RANGE[1])/2);
    for(let m=0;m<P.meas.length;m++){ const cap=capAt(m), L=[]; let pos=0;
      while(cap-pos>1e-9){ const rem=cap-pos;
        let opts=[['w',0],['h',1],['h',0],['q',1],['q',0],['q',0],['8',0],['8',0],['8',1],['16',0]].filter(([d,dt])=>D[d]*(dt?1.5:1)<=rem+1e-9 && Math.abs((pos/(D[d]*(dt?1.5:1)))%1)<1e-9 || (D[d]*(dt?1.5:1)<=rem+1e-9 && D[d]<=.5));
        if(den===8) opts=opts.filter(([d])=>d!=='w');
        let [d,dt]=opts.length? pick(opts) : ['16',0]; if(D[d]*(dt?1.5:1)>rem+1e-9){ d='16'; dt=0; }
        const rest = R()<.1;
        dia=Math.max(RANGE[0],Math.min(RANGE[1], dia+pick([-2,-1,-1,0,1,1,2,3,-3])));
        const n={acc:null,dur:d,dots:dt,rest,tup:false,tie:false,arts:[],step:STEPS[((dia%7)+7)%7],oct:Math.floor(dia/7)};
        if(!rest && R()<.09) n.acc=pick(['#','b','n']);
        /* CHORD=1 (0.37): acordes (terceira, quinta, terceira+quinta, sexta ou segunda por riba) nun terzo das notas */
        if(chord && !rest && R()<.35){ const iv=pick([[2],[4],[2,4],[5],[1],[2,5]]); n.chord=iv.map(k=>{ const d2=dia+k; return {step:STEPS[((d2%7)+7)%7], oct:Math.floor(d2/7), acc:null}; }); }
        L.push(n); pos+=D[d]*(dt?1.5:1); }
      V[m]=L; }
    /* debaixo do segno e da coda, as primeiras notas dentro do pentagrama (nas edicións impresas o sinal vai por riba das notas) */
    if(struct) [1,10].forEach(m=>V[m].slice(0,2).forEach(n=>{ if(!n.rest){ const d=Math.round((RANGE[0]+RANGE[1])/2)-2; n.step=STEPS[((d%7)+7)%7]; n.oct=Math.floor(d/7); n.acc=null; } })); });
  render();
  const truth={key, time:[num,den], clef, keys:P.meas.map((x,i)=>x.key?[i,x.key]:null).filter(Boolean), times:P.meas.map((x,i)=>x.time?[i,x.time.num,x.time.den]:null).filter(Boolean), reps:P.meas.map(x=>x.rep||''), voltas:P.meas.map(x=>x.volta||0), jumps:P.meas.map(x=>x.jump||''), marks:P.meas.map(x=>x.mark||''), measures:VOICES(P.parts[0])[0].map(L=>L.map(n=>({r:n.rest?1:0, s:n.step, o:n.oct, a:n.acc||'', d:n.dur, dt:n.dots||0, ...(n.chord&&n.chord.length?{ch:n.chord.map(c=>c.step+c.oct)}:{})})))};
  // debuxar como no PDF
  const host=document.createElement('div'); host.id='fxHost'; host.style.cssText='position:fixed;left:0;top:0;z-index:9999;background:#fff'; document.body.appendChild(host);
  applyStyle(true); const out=layout({host, parts:P.parts.map((_,i)=>i), PW:1040, mob:false, print:true, header:{title:P.title, composer:''}});
  out.forEach(o=>{ o.svg.style.background='#fff'; o.svg.style.display='block'; host.appendChild(o.svg); });
  if(seed%2) host.querySelectorAll('[stroke="#999999"],[stroke="#999"]').forEach(e=>e.setAttribute('stroke','#1a1a1a'));   // edición impresa: liñas negras (pares: grises, como os PDF de Particol)
  /* CHORD=2: plica cortada (tinta perdida) entre a cabeza onde nace a plica e a seguinte, en 2 de cada 3 acordes */
  if(chord>1){ let k=0; host.querySelectorAll('.vf-stavenote').forEach(g=>{ const H=[...g.querySelectorAll('.vf-notehead')].map(e=>e.getBBox()).filter(b=>b.height>0); const st=g.querySelector('.vf-stem'); if(H.length<2||!st) return; if((k++)%3===2) return;
      const sb=st.getBBox(), sp=H[0].height, cy=H.map(b=>b.y+b.height/2).sort((a,b)=>a-b), up=sb.y < cy[0]-sp;   /* plica arriba: nace na cabeza de abaixo */
      const a= up? cy[cy.length-1] : cy[0], b= up? cy[cy.length-2] : cy[1], y0=Math.min(a,b)+sp*.2, y1=Math.max(a,b)-sp*.2; if(y1-y0<1.5) return;
      const svg=g.ownerSVGElement, r=document.createElementNS('http://www.w3.org/2000/svg','rect'); r.setAttribute('x',sb.x-1); r.setAttribute('width',sb.width+2); r.setAttribute('y',y0); r.setAttribute('height',y1-y0); r.setAttribute('fill','#fff'); svg.appendChild(r); }); }
  return {truth, pages:out.length};
};
(async () => {
  fs.mkdirSync(OUT,{recursive:true}); const b=await chromium.launch();
  for(let i=0;i<N;i++){ const [tpl,clef,key,[num,den]]=CASES[i%CASES.length];
    const {p,errs}=await openApp(b,{width:1100,height:1600},{deviceScaleFactor:2});
    await p.evaluate(()=>{ const m=document.querySelector('.modal-bg:not([hidden]) [data-dlg=cancel]'); if(m) m.click(); });
    const r=await p.evaluate(`(${GEN})(${i+1},'${tpl}','${clef}','${key}',${num},${den},${process.env.STRUCT?1:0},${process.env.KEYCH?1:0},${+process.env.CHORD||0})`);
    const svgs=await p.$$('#fxHost svg'); const svg=svgs[0];
    const clean=await svg.screenshot({type:'png'}); const id=String(i+1).padStart(2,'0');
    fs.writeFileSync(path.join(OUT,`f${id}-limpa.png`), clean);
    // degradacións no propio navegador: escáner (xiro pequeno, ruído) e foto (xiro, desenfoque, luz desigual, JPEG)
    for(const [nome,cfg] of [['escaner',{rot:.8,blur:.4,noise:18,light:.12,q:.85,scale:.85}],['foto',{rot:-2.3,blur:.8,noise:20,light:.3,q:.72,scale:.8}],['fotodura',{rot:-2.3,blur:1.1,noise:26,light:.35,q:.6,scale:.62}],['curva',{rot:-1.2,blur:.7,noise:20,light:.3,q:.75,scale:.8,curve:.035,persp:.9}]]){
      const b64=clean.toString('base64');
      const out=await p.evaluate(async([b64,c])=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
        let src=im; if(c.curve){ /* páxina de libro curvada cara ao lombo (esquerda) e en perspectiva (a dereita máis lonxe): cada columna desprázase e encolle só en vertical */
          const cw=document.createElement('canvas'); cw.width=im.width; cw.height=im.height; const y=cw.getContext('2d'); y.fillStyle='#fff'; y.fillRect(0,0,cw.width,cw.height);
          const IW=im.width, IH=im.height, cy=IH/2; for(let x=0;x<IW;x+=2){ const u=x/IW, dy=c.curve*IH*Math.pow(1-u,2.5)-c.curve*IH*.25*u, sc=1-(1-c.persp)*u; y.drawImage(im,x,0,2,IH,x,cy-cy*sc+dy,2,IH*sc); }
          src=cw; }
        const W=Math.round(im.width*c.scale), H=Math.round(im.height*c.scale), cv=document.createElement('canvas'); cv.width=W; cv.height=H; const x=cv.getContext('2d');
        x.fillStyle='#f4f1ea'; x.fillRect(0,0,W,H); x.save(); x.translate(W/2,H/2); x.rotate(c.rot*Math.PI/180); x.filter=`blur(${c.blur}px)`; x.drawImage(src,-W/2*0.97,-H/2*0.97,W*0.97,H*0.97); x.restore();
        const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,`rgba(0,0,0,0)`); g.addColorStop(1,`rgba(60,50,30,${c.light})`); x.fillStyle=g; x.fillRect(0,0,W,H);
        const d=x.getImageData(0,0,W,H); for(let i=0;i<d.data.length;i+=4){ const n=(Math.random()-.5)*c.noise; d.data[i]+=n; d.data[i+1]+=n; d.data[i+2]+=n; } x.putImageData(d,0,0);
        return cv.toDataURL('image/jpeg',c.q).split(',')[1]; }, [b64,cfg]);
      fs.writeFileSync(path.join(OUT,`f${id}-${nome}.jpg`), Buffer.from(out,'base64')); }
    fs.writeFileSync(path.join(OUT,`f${id}.json`), JSON.stringify(r.truth));
    console.log(id, tpl, clef, key, num+'/'+den, 'páxinas:', r.pages, errs.length?errs:'');
    await p.close(); }
  await b.close(); })();
