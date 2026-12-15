/* Xera os modelos do segno e da coda para omr.js (táboa MARKS) debuxando os glifos coas tres fontes de VexFlow (Bravura, Gonville, Petaluma).
   LANG=C.UTF-8 node make-marks.js  → imprime a táboa para pegar en omr.js (grade 10×14 coma DIGITS; «proporción:grade:alto en espazos»). Precisa o servidor da app. */
const { chromium } = require('playwright'); const {openApp}=require('./lib');
const GW=10, GH=14;
(async()=>{ const b=await chromium.launch(); const {p}=await openApp(b,{width:900,height:700});
  const out=await p.evaluate(([GW,GH])=>{ const VF=Vex.Flow, R={};
    const draw=(code)=>{ const cv=document.createElement('canvas'); cv.width=400; cv.height=400; const ctx=new VF.Renderer(cv, VF.Renderer.Backends.CANVAS).getContext();
      VF.Glyph.renderGlyph(ctx, 150, 250, 160, code); const im=cv.getContext('2d').getImageData(0,0,400,400), ink=(x,y)=>im.data[(y*400+x)*4+3]>110;
      let x0=400,x1=-1,y0=400,y1=-1; for(let y=0;y<400;y++) for(let x=0;x<400;x++) if(ink(x,y)){ x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
      return {ink,x0,x1,y0,y1}; };
    for(const font of ['Bravura','Gonville','Petaluma']){ VF.setMusicFont(font);
      const nh=draw('noteheadBlack'), sp=nh.y1-nh.y0+1;   /* a cabeza da negra mide un espazo */
      for(const [k,code] of [['segno','segno'],['coda','coda']]){ const G=draw(code); if(G.x1<0) continue; const {ink,x0,x1,y0,y1}=G, bw=x1-x0+1, bh=y1-y0+1, g=[];
        for(let j=0;j<GH;j++) for(let i=0;i<GW;i++){ let n=0,t=0; for(let y=Math.floor(y0+j*bh/GH);y<Math.ceil(y0+(j+1)*bh/GH);y++) for(let x=Math.floor(x0+i*bw/GW);x<Math.ceil(x0+(i+1)*bw/GW);x++){ t++; if(ink(x,y)) n++; } g.push(Math.min(9,Math.round(n/t*9))); }
        (R[k]=R[k]||[]).push((bw/bh).toFixed(2)+':'+g.join('')+':'+(bh/sp).toFixed(2)); } }
    return R; },[GW,GH]);
  console.log('const MARKS='+JSON.stringify(out)+';'); await b.close(); })();
