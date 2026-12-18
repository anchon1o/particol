/* Partituras de proba con correccións a man (0.27): a partir de fixtures/fNN-limpa.png escribe a bolígrafo azul
   a nota correcta na mesma columna ca dúas notas impresas (unha 2.ª ou 3.ª por riba ou por baixo); a solución leva esas
   notas coa altura nova (como se a persoa lese a corrección). Despois, a degradación «foto».
   Uso: LANG=C.UTF-8 node make-corr.js [orixe=fixtures] [saída=fixtures-corr]  → fNN.json (corr:[[compás,nota]]), fNN-corr.png, fNN-corrfoto.jpg
   Medir: INK=read node bench.js fixtures-corr  (lense as anotacións)
   STRIKE=1 (0.31): no canto de escribir outra nota, risca a impresa (unha raia ou un X a bolígrafo); a solución leva un silencio
   da mesma figura → fNN-tach.png e fNN-tachfoto.jpg.  LANG=C.UTF-8 STRIKE=1 node make-corr.js fixtures fixtures-tach */
const fs=require('fs'), path=require('path'); const {chromium}=require('playwright'); const OMR=require('../../omr.js'); const {PNG}=require('pngjs');
const SRC=path.resolve(process.argv[2]||path.join(__dirname,'fixtures')), OUT=path.resolve(process.argv[3]||path.join(__dirname,process.env.STRIKE?'fixtures-tach':'fixtures-corr'));
const STEPS='cdefgab', STRIKE=!!process.env.STRIKE, SUF=STRIKE?['tach','tachfoto']:['corr','corrfoto'];
function gray(f){ const p=PNG.sync.read(fs.readFileSync(f)), g=new Uint8Array(p.width*p.height); for(let i=0;i<g.length;i++) g[i]=(p.data[i*4]*.3+p.data[i*4+1]*.59+p.data[i*4+2]*.11)|0; return {w:p.width,h:p.height,data:g}; }
const tok=n=>n.r? 'r'+n.d : n.s+n.o+':'+n.d;
(async()=>{ fs.mkdirSync(OUT,{recursive:true}); const b=await chromium.launch(), p=await b.newPage();
  const ids=fs.readdirSync(SRC).filter(f=>/^f\d+-limpa\.png$/.test(f)).map(f=>f.slice(1,3)).sort();
  for(const id of ids){ const f=path.join(SRC,`f${id}-limpa.png`), G=gray(f), A=OMR.analyze(G), T=OMR.transcribe([A]), truth=JSON.parse(fs.readFileSync(path.join(SRC,`f${id}.json`)));
    if(T.nStaves!==1) continue; const k=G.w/A.w;
    /* notas impresas con coordenadas: compases lidos sen erro (mesmas notas, sen acordes) */
    const cand=[]; let mi=0;
    A.systems.forEach(sys=>{ const S=A.staves[sys[0]], R=OMR.readStaff(A,S,sys[0]);
      R.meas.forEach(M=>{ const m=mi++, tm=truth.measures[m]; if(!tm) return; const ns=M.ev.filter(e=>e.k==='n'), tn=tm.filter(n=>!n.r);
        if(ns.length!==tn.length || T.parts[0][m].map(n=>n.rest?'r'+n.dur:n.step+n.oct+':'+n.dur).join()!==tm.map(tok).join()) return;
        ns.forEach((e,i)=>{ const ti=tm.indexOf(tn[i]); if(!tn[i].a && !tn[i].tie && m>0) cand.push({m, ti, x:e.x*k, y:e.y*k, sp:S.sp*k, up:e.stem?e.stem.dir>0:true}); }); }); });
    if(cand.length<4){ console.log(id,'sen notas abondo'); continue; }
    const seed=+id, pick=[cand[(seed*7)%cand.length]]; { let j=(seed*13+cand.length/2|0)%cand.length; while(cand[j].m===pick[0].m) j=(j+1)%cand.length; pick.push(cand[j]); }
    const out=truth; out.corr=[];
    const marks=pick.map((c,i)=>{ if(STRIKE){ const n=out.measures[c.m][c.ti]; out.measures[c.m][c.ti]={r:1,d:n.d,dt:n.dt}; out.corr.push([c.m,c.ti]); return {x:c.x, y:c.y, sp:c.sp, up:c.up, x2:(seed+i)%2}; }
      const d=[2,-2,3,-3][(seed+i)%4], n=out.measures[c.m][c.ti], v=n.o*7+STEPS.indexOf(n.s)+d;
      n.s=STEPS[((v%7)+7)%7]; n.o=Math.floor(v/7); out.corr.push([c.m,c.ti]); return {x:c.x, y:c.y-d*c.sp/2, sp:c.sp, up:c.up}; });
    const b64=fs.readFileSync(f).toString('base64');
    const res=await p.evaluate(async([b64,D,seed,STRIKE])=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
      const cv=document.createElement('canvas'); cv.width=im.width; cv.height=im.height; const x=cv.getContext('2d'); x.drawImage(im,0,0);
      x.globalCompositeOperation='multiply'; x.fillStyle=x.strokeStyle='rgb(35,55,165)'; x.lineCap='round';
      if(STRIKE){ x.lineWidth=D[0].sp*.28; D.forEach(c=>{ const a=c.sp; x.beginPath(); x.moveTo(c.x-a*1.0,c.y+a*.85); x.lineTo(c.x+a*1.05,c.y-a*.8); if(c.x2){ x.moveTo(c.x-a*.95,c.y-a*.8); x.lineTo(c.x+a*1.0,c.y+a*.9); } x.stroke(); }); }   /* raia (ou X) por riba da cabeza */
      else D.forEach((c,i)=>{ x.beginPath(); x.ellipse(c.x+c.sp*(i?.08:-.06), c.y, c.sp*.6, c.sp*.44, -.35, 0, Math.PI*2); x.fill(); });   /* cabeza a man, algo torcida e desprazada */
      const clean=cv.toDataURL('image/png').split(',')[1];
      const c={rot:-2.3,blur:.8,noise:20,light:.3,q:.72,scale:.8}, W=Math.round(cv.width*c.scale), H=Math.round(cv.height*c.scale), cf=document.createElement('canvas'); cf.width=W; cf.height=H; const y=cf.getContext('2d');
      y.fillStyle='#f4f1ea'; y.fillRect(0,0,W,H); y.save(); y.translate(W/2,H/2); y.rotate(c.rot*Math.PI/180); y.filter=`blur(${c.blur}px)`; y.drawImage(cv,-W/2*.97,-H/2*.97,W*.97,H*.97); y.restore();
      const g=y.createLinearGradient(0,0,W,H); g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,`rgba(60,50,30,${c.light})`); y.fillStyle=g; y.fillRect(0,0,W,H);
      const d=y.getImageData(0,0,W,H); for(let i=0;i<d.data.length;i+=4){ const n=(Math.random()-.5)*c.noise; d.data[i]+=n; d.data[i+1]+=n; d.data[i+2]+=n; } y.putImageData(d,0,0);
      return [clean, cf.toDataURL('image/jpeg',c.q).split(',')[1]]; }, [b64, marks, seed, STRIKE]);
    fs.writeFileSync(path.join(OUT,`f${id}-${SUF[0]}.png`), Buffer.from(res[0],'base64')); fs.writeFileSync(path.join(OUT,`f${id}-${SUF[1]}.jpg`), Buffer.from(res[1],'base64'));
    out.ink=[...new Set(out.corr.map(q=>q[0]))].sort((a,b)=>a-b);
    fs.writeFileSync(path.join(OUT,`f${id}.json`), JSON.stringify(out)); console.log(id,'correccións', out.corr.map(([m,i])=>`c.${m+1} n.${i+1}`).join(', ')); }
  await b.close(); })();
