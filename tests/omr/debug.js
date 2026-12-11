/* Imaxe de diagnóstico: o que ve o recoñecedor.   node debug.js imaxe.png saída.png [pentagrama] */
const fs=require('fs'); const OMR=require('../../omr.js'); const {PNG}=require('pngjs'); const jpeg=require('jpeg-js');
const f=process.argv[2], out=process.argv[3]||'debug.png', only=process.argv[4]!=null? +process.argv[4] : null;
const buf=fs.readFileSync(f); let w,h,d; if(f.endsWith('.png')){ const p=PNG.sync.read(buf); w=p.width; h=p.height; d=p.data; } else { const j=jpeg.decode(buf,{useTArray:true}); w=j.width; h=j.height; d=j.data; }
const g=new Uint8Array(w*h); for(let i=0;i<w*h;i++) g[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)|0;
const A=OMR.analyze({w,h,data:g});
const img=new PNG({width:A.w,height:A.h}); for(let i=0;i<A.w*A.h;i++){ const v=A.s[i]?40: (A.b[i]?190:255); img.data[i*4]=v; img.data[i*4+1]=v; img.data[i*4+2]=v; img.data[i*4+3]=255; }
const px=(x,y,c)=>{ x=Math.round(x); y=Math.round(y); if(x<0||y<0||x>=A.w||y>=A.h) return; const i=(y*A.w+x)*4; img.data[i]=c[0]; img.data[i+1]=c[1]; img.data[i+2]=c[2]; };
const rect=(x0,y0,x1,y1,c)=>{ for(let x=x0;x<=x1;x++){ px(x,y0,c); px(x,y1,c); } for(let y=y0;y<=y1;y++){ px(x0,y,c); px(x1,y,c); } };
const line=(x0,y0,x1,y1,c)=>{ const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))+1; for(let i=0;i<=n;i++) px(x0+(x1-x0)*i/n, y0+(y1-y0)*i/n, c); };
A.staves.forEach((S,si)=>{ if(only!=null && si!==only) return; S.lines.forEach(y=>line(S.x0,y,S.x1,y,[120,200,255]));
  const R=OMR.readStaff(A,S,si);
  rect(R.hdr.clefBox?R.hdr.clefBox.x0:S.x0, S.top-S.sp*3, R.hdr.timeEnd, S.bot+S.sp*3, [255,160,0]);
  R.bars.forEach(bl=>rect(bl.x0-1,S.top-6,bl.x1+1,S.bot+6,[0,180,0]));
  R.meas.forEach(M=>M.ev.forEach(e=>{ const c=e.k==='r'?[200,0,200]:(e.hollow?[0,120,255]:[255,0,0]); rect(e.l,e.y-S.sp*.5,e.r,e.y+S.sp*.5,c);
    if(e.stem) line(e.stem.x,e.y,e.stem.x,e.stem.tip,[255,120,0]); }));
  console.log('pentagrama',si,'clave',R.hdr.clef,'quintas',R.hdr.fifths,'compás',!!R.hdr.time,'barras',R.bars.length,'compases',R.meas.length, R.meas.map(M=>M.ev.map(e=>e.k==='r'?'r'+e.dur:e.step+e.oct+':'+e.dur+(e.dots?'.':'')).join(' ')).slice(0,3).join(' | '));
});
console.log('d',A.d,'lt',A.lt,'sp',A.staves.map(S=>S.sp.toFixed(1)).join(','));
fs.writeFileSync(out, PNG.sync.write(img));
