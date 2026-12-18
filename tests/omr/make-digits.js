/* Xera os modelos das cifras do compás (0–9) para omr.js debuxándoas coas tres fontes de VexFlow (Bravura, Gonville, Petaluma).
   node make-digits.js  → imprime a táboa DIGITS (0–9; e C/c = compasillo/partido, con alto en espazos) para pegar en omr.js (grade 10×14, cada cela 0–9 = tinta). */
const { chromium } = require('playwright'); const {openApp}=require('./lib');
const GW=10, GH=14;
/* 0.28: tamén as cifras das edicións antigas (New Century Schoolbook e Bookman negras: TeX Gyre Schola e Bonum), se están no sistema */
const fs=require('fs'), TEXF=['/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyreschola-bold.otf','/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyrebonum-bold.otf'].filter(f=>fs.existsSync(f)).map(f=>fs.readFileSync(f).toString('base64'));
(async()=>{ const b=await chromium.launch(); const {p}=await openApp(b,{width:900,height:700});
  const extra=await p.evaluate(async([GW,GH,F])=>{ const R={};
    for(let fi=0;fi<F.length;fi++){ const ff=new FontFace('dig'+fi, Uint8Array.from(atob(F[fi]),c=>c.charCodeAt(0))); await ff.load(); document.fonts.add(ff);
      for(let d=0; d<=9; d++){ const cv=document.createElement('canvas'); cv.width=300; cv.height=300; const x=cv.getContext('2d'); x.fillStyle='#000'; x.font=`200px dig${fi}`; x.fillText(String(d),40,240);
        const im=x.getImageData(0,0,cv.width,cv.height), W=cv.width, H=cv.height, ink=(x,y)=>im.data[(y*W+x)*4+3]>110;
        let x0=W,x1=-1,y0=H,y1=-1; for(let y=0;y<H;y++) for(let xx=0;xx<W;xx++) if(ink(xx,y)){ x0=Math.min(x0,xx); x1=Math.max(x1,xx); y0=Math.min(y0,y); y1=Math.max(y1,y); }
        const bw=x1-x0+1, bh=y1-y0+1, g=[];
        for(let j=0;j<GH;j++) for(let i=0;i<GW;i++){ let n=0,t=0; for(let y=Math.floor(y0+j*bh/GH);y<Math.ceil(y0+(j+1)*bh/GH);y++) for(let xx=Math.floor(x0+i*bw/GW);xx<Math.ceil(x0+(i+1)*bw/GW);xx++){ t++; if(ink(xx,y)) n++; } g.push(Math.min(9,Math.round(n/t*9))); }
        (R[d]=R[d]||[]).push((bw/bh).toFixed(2)+':'+g.join('')); } }
    return R; },[GW,GH,TEXF]);
  const out=await p.evaluate(([GW,GH])=>{ const VF=Vex.Flow, R={};
    for(const font of ['Bravura','Gonville','Petaluma']){ VF.setMusicFont(font);
      for(let d=0; d<=9; d++){ const cv=document.createElement('canvas'); cv.width=300; cv.height=200;
        const r=new VF.Renderer(cv, VF.Renderer.Backends.CANVAS); const ctx=r.getContext(); ctx.scale(2,2);
        const st=new VF.Stave(10,10,120); st.setNumLines(5); /* sen liñas: só a cifra */ st.options.line_config=Array(5).fill({visible:false});
        st.setBegBarType(VF.Barline.type.NONE); st.setEndBarType(VF.Barline.type.NONE); st.addTimeSignature(d+'/'+d); st.setContext(ctx).draw();
        const c2=cv.getContext('2d'), im=c2.getImageData(0,0,cv.width,cv.height), W=cv.width, H=cv.height;
        const ink=(x,y)=>im.data[(y*W+x)*4+3]>110;
        const yMid=Math.round((st.getYForLine(2))*2);
        let x0=W,x1=-1,y0=H,y1=-1; for(let y=0;y<yMid;y++) for(let x=0;x<W;x++) if(ink(x,y)){ x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
        const bw=x1-x0+1, bh=y1-y0+1, g=[];
        for(let j=0;j<GH;j++) for(let i=0;i<GW;i++){ let n=0,t=0; for(let y=Math.floor(y0+j*bh/GH);y<Math.ceil(y0+(j+1)*bh/GH);y++) for(let x=Math.floor(x0+i*bw/GW);x<Math.ceil(x0+(i+1)*bw/GW);x++){ t++; if(ink(x,y)) n++; } g.push(Math.min(9,Math.round(n/t*9))); }
        (R[d]=R[d]||[]).push((bw/bh).toFixed(2)+':'+g.join('')); }
      /* C (compasillo) e ¢ (partido): o símbolo enteiro; clave 'C' e 'c' */
      for(const [k,t] of [['C','C'],['c','C|']]){ const cv=document.createElement('canvas'); cv.width=300; cv.height=200;
        const r=new VF.Renderer(cv, VF.Renderer.Backends.CANVAS); const ctx=r.getContext(); ctx.scale(2,2);
        const st=new VF.Stave(10,10,120); st.options.line_config=Array(5).fill({visible:false}); st.setBegBarType(VF.Barline.type.NONE); st.setEndBarType(VF.Barline.type.NONE);
        st.addTimeSignature(t); st.setContext(ctx).draw();
        const im=cv.getContext('2d').getImageData(0,0,cv.width,cv.height), W=cv.width, H=cv.height, ink=(x,y)=>im.data[(y*W+x)*4+3]>110;
        let x0=W,x1=-1,y0=H,y1=-1; for(let y=0;y<H;y++) for(let x=0;x<W;x++) if(ink(x,y)){ x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
        const bw=x1-x0+1, bh=y1-y0+1, sp=(st.getYForLine(1)-st.getYForLine(0))*2, g=[];
        for(let j=0;j<GH;j++) for(let i=0;i<GW;i++){ let n=0,t=0; for(let y=Math.floor(y0+j*bh/GH);y<Math.ceil(y0+(j+1)*bh/GH);y++) for(let x=Math.floor(x0+i*bw/GW);x<Math.ceil(x0+(i+1)*bw/GW);x++){ t++; if(ink(x,y)) n++; } g.push(Math.min(9,Math.round(n/t*9))); }
        (R[k]=R[k]||[]).push((bw/bh).toFixed(2)+':'+g.join('')+':'+(bh/sp).toFixed(2)); } }
    return R; },[GW,GH]);
  Object.entries(extra).forEach(([k,L])=>out[k].push(...L));
  console.log('const DIGITS='+JSON.stringify(out)+';'); await b.close(); })();
