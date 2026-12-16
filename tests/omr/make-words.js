/* Xera os modelos dos textos de salto (D.C., D.S., Fine, To Coda…) para omr.js (táboa WORDS) e doutros textos que adoitan ir
   por riba do pentagrama (rit., a tempo, = 90…), para poder dicir «isto non é un salto».
   LANG=C.UTF-8 node make-words.js  → imprime a táboa para pegar en omr.js (grade 6×24; «chave|proporción|grade»). Non precisa a app. */
const { chromium } = require('playwright');
const GW=24, GH=6;
const TXT={ dc:['D.C.','Da Capo'], ds:['D.S.','Dal Segno'], dcfine:['D.C. al Fine','Da Capo al Fine'], dsfine:['D.S. al Fine','Dal Segno al Fine'],
  dccoda:['D.C. al Coda'], dscoda:['D.S. al Coda'], fine:['Fine','Fine.'], tocoda:['To Coda','al Coda'],
  dcal:['D.C. al'], dsal:['D.S. al'], to:['To'],   /* seguidos do glifo da coda (así os debuxa VexFlow) */
  '-':['Coda','rit.','a tempo','cresc.','dim.','= 90','= 120','= 60','1.','2.','Allegro','Andante','Moderato','poco rit.','Solo','Tutti','rall.','accel.','mf','mp','dolce','Lento','Adagio','10','12','5','Tempo I'] };
const FONTS=['bold 80px "Liberation Serif"','bold italic 80px "Liberation Serif"','italic 80px "Liberation Serif"','bold 80px "Liberation Sans"'];
(async()=>{ const b=await chromium.launch(); const p=await b.newPage();
  const out=await p.evaluate(([TXT,FONTS,GW,GH])=>{ const R=[];
    for(const [k,L] of Object.entries(TXT)) for(const s of L) for(const f of FONTS){
      const cv=document.createElement('canvas'); cv.width=1400; cv.height=200; const x=cv.getContext('2d'); x.font=f; x.fillStyle='#000'; x.fillText(s,20,140);
      const im=x.getImageData(0,0,1400,200), ink=(a,c)=>im.data[(c*1400+a)*4+3]>110;
      let x0=1400,x1=-1,y0=200,y1=-1; for(let c=0;c<200;c++) for(let a=0;a<1400;a++) if(ink(a,c)){ x0=Math.min(x0,a); x1=Math.max(x1,a); y0=Math.min(y0,c); y1=Math.max(y1,c); }
      const bw=x1-x0+1, bh=y1-y0+1, g=[];
      for(let j=0;j<GH;j++) for(let i=0;i<GW;i++){ let n=0,t=0; for(let c=Math.floor(y0+j*bh/GH);c<Math.ceil(y0+(j+1)*bh/GH);c++) for(let a=Math.floor(x0+i*bw/GW);a<Math.ceil(x0+(i+1)*bw/GW);a++){ t++; if(ink(a,c)) n++; } g.push(Math.min(9,Math.round(n/t*9))); }
      R.push(k+'|'+(bw/bh).toFixed(2)+'|'+g.join('')); }
    return R; },[TXT,FONTS,GW,GH]);
  console.log('const WORDS='+JSON.stringify(out)+';'); await b.close(); })();
