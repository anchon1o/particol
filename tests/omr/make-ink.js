/* Partituras de proba con anotacións a cor (0.25): a partir de fixtures/fNN-limpa.png debuxa
   un círculo vermello arredor dun compás, unha nota e unha cifra a bolígrafo azul, un número de dedo vermello,
   marcador amarelo sobre outro compás e unha respiración laranxa; despois, a mesma degradación «foto» de make-fixtures.
   Uso: LANG=C.UTF-8 node make-ink.js [orixe=fixtures] [saída=fixtures-ink]   → fNN.json (con ink:[compases]), fNN-tinta.png, fNN-tintafoto.jpg */
const fs=require('fs'), path=require('path'); const {chromium}=require('playwright'); const OMR=require('../../omr.js'); const {PNG}=require('pngjs');
const SRC=path.resolve(process.argv[2]||path.join(__dirname,'fixtures')), OUT=path.resolve(process.argv[3]||path.join(__dirname,'fixtures-ink'));
function gray(f){ const p=PNG.sync.read(fs.readFileSync(f)), g=new Uint8Array(p.width*p.height); for(let i=0;i<g.length;i++) g[i]=(p.data[i*4]*.3+p.data[i*4+1]*.59+p.data[i*4+2]*.11)|0; return {w:p.width,h:p.height,data:g}; }
(async()=>{ fs.mkdirSync(OUT,{recursive:true}); const b=await chromium.launch(), p=await b.newPage();
  const ids=fs.readdirSync(SRC).filter(f=>/^f\d+-limpa\.png$/.test(f)).map(f=>f.slice(1,3)).sort();
  for(const id of ids){ const f=path.join(SRC,`f${id}-limpa.png`), G=gray(f), A=OMR.analyze(G), T=OMR.transcribe([A]);
    /* análise reescalada: volver ás coordenadas da imaxe orixinal */
    const k=G.w/A.w, nm=T.parts[0].length, seed=+id, pick=n=>((seed*7919+n*104729)%nm);
    const bx=m=>{ const B=T.boxes.filter(x=>x.m===m)[0]; return B&&{x0:B.x0*k,x1:B.x1*k,y0:B.y0*k,y1:B.y1*k,sp:B.sp*k}; };
    let ms=[pick(1),pick(2),pick(3),pick(4)]; ms=[...new Set(ms)].filter(m=>bx(m)); while(ms.length<4){ const m=(ms[ms.length-1]+3)%nm; if(!ms.includes(m)&&bx(m)) ms.push(m); else ms.push((m+1)%nm); ms=[...new Set(ms)]; }
    const draw=ms.map(bx), truth=JSON.parse(fs.readFileSync(path.join(SRC,`f${id}.json`)));
    truth.ink=ms.slice().sort((a,b)=>a-b);
    const b64=fs.readFileSync(f).toString('base64');
    const out=await p.evaluate(async([b64,D,seed])=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
      const cv=document.createElement('canvas'); cv.width=im.width; cv.height=im.height; const x=cv.getContext('2d'); x.drawImage(im,0,0);
      x.lineCap='round'; x.lineJoin='round'; x.globalCompositeOperation='multiply';   /* tinta de bolígrafo e marcador: a impresión segue vendo debaixo */
      const wob=(a)=>a+(Math.sin(a*12.9898+seed)*.5);
      /* 1) círculo vermello arredor do compás */
      let B=D[0]; x.strokeStyle='rgb(205,35,45)'; x.lineWidth=B.sp*.28; x.beginPath(); x.ellipse((B.x0+B.x1)/2,(B.y0+B.y1)/2,(B.x1-B.x0)/2+B.sp, (B.y1-B.y0)/2+B.sp*2.2, -.03, 0.2, Math.PI*2+.5); x.stroke();
      /* 2) nota e plica a bolígrafo azul por riba do pentagrama + cifra «3» */
      B=D[1]; x.strokeStyle=x.fillStyle='rgb(35,55,165)'; x.lineWidth=B.sp*.18; const nx=B.x0+(B.x1-B.x0)*.45, ny=B.y0-B.sp*2.2;
      x.beginPath(); x.ellipse(nx,ny,B.sp*.62,B.sp*.45,-.4,0,Math.PI*2); x.fill(); x.beginPath(); x.moveTo(nx+B.sp*.55,ny); x.lineTo(nx+B.sp*.6,ny-B.sp*3); x.stroke();
      x.font=`${B.sp*2.2}px cursive`; x.fillText('3', B.x0+(B.x1-B.x0)*.75, B.y0-B.sp*1.8);
      /* 3) marcador amarelo enriba do compás (multiplica: a tinta impresa segue negra) */
      B=D[2]; x.globalCompositeOperation='multiply'; x.fillStyle='rgba(255,236,40,.75)'; x.fillRect(B.x0+B.sp*.3,B.y0-B.sp*.6,B.x1-B.x0-B.sp*.6,B.y1-B.y0+B.sp*1.2);
      /* 4) respiración e «p» laranxa debaixo do compás + número de dedo vermello */
      B=D[3]; x.strokeStyle=x.fillStyle='rgb(230,110,20)'; x.lineWidth=B.sp*.22; x.beginPath(); x.moveTo(B.x1-B.sp*.8,B.y0-B.sp*2.4); x.quadraticCurveTo(B.x1-B.sp*.2,B.y0-B.sp*1.8,B.x1-B.sp*.7,B.y0-B.sp*1.1); x.stroke();
      x.font=`italic bold ${B.sp*2.4}px serif`; x.fillText('p', B.x0+B.sp, B.y1+B.sp*3.2);
      x.fillStyle='rgb(200,30,40)'; x.font=`${B.sp*1.6}px sans-serif`; x.fillText('2', B.x0+(B.x1-B.x0)*.5, B.y0-B.sp*1.2);
      const clean=cv.toDataURL('image/png').split(',')[1];
      /* foto (igual ca make-fixtures: foto) */
      const c={rot:-2.3,blur:.8,noise:20,light:.3,q:.72,scale:.8}, W=Math.round(cv.width*c.scale), H=Math.round(cv.height*c.scale), cf=document.createElement('canvas'); cf.width=W; cf.height=H; const y=cf.getContext('2d');
      y.fillStyle='#f4f1ea'; y.fillRect(0,0,W,H); y.save(); y.translate(W/2,H/2); y.rotate(c.rot*Math.PI/180); y.filter=`blur(${c.blur}px)`; y.drawImage(cv,-W/2*.97,-H/2*.97,W*.97,H*.97); y.restore();
      const g=y.createLinearGradient(0,0,W,H); g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,`rgba(60,50,30,${c.light})`); y.fillStyle=g; y.fillRect(0,0,W,H);
      const d=y.getImageData(0,0,W,H); for(let i=0;i<d.data.length;i+=4){ const n=(Math.random()-.5)*c.noise; d.data[i]+=n; d.data[i+1]+=n; d.data[i+2]+=n; } y.putImageData(d,0,0);
      return [clean, cf.toDataURL('image/jpeg',c.q).split(',')[1]]; }, [b64, draw, seed]);
    fs.writeFileSync(path.join(OUT,`f${id}-tinta.png`), Buffer.from(out[0],'base64')); fs.writeFileSync(path.join(OUT,`f${id}-tintafoto.jpg`), Buffer.from(out[1],'base64'));
    fs.writeFileSync(path.join(OUT,`f${id}.json`), JSON.stringify(truth)); console.log(id, 'anotacións nos compases', truth.ink.map(m=>m+1).join(', ')); }
  await b.close(); })();
