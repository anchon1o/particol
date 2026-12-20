/* 0k (Don Pasquale): partituras de voz e piano SEN a raia inicial que une os pentagramas do sistema (edicións antigas).
   node make-sys.js [cantas] [saída]
   Modos (seed % 3): 0 = chave no piano e barras unidas no piano; 1 = sen chave, barras unidas no piano; 2 = chave, barras separadas.
   Imaxes: limpa (PNG), escaner (xiro, ruído) e bit (escáner a 1 bit, como IMSLP). Solución: claves e compases de cada parte. */
const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path'); const {openApp}=require('./lib');
const FADE=process.env.FADE||'', PHOTO=!!process.env.PHOTO;
const N=+(process.argv[2]||6), OUT=process.argv[3]||path.join(__dirname,'fixtures-sys');
const KEYS=['C','F','Bb','G','D','Eb'], TIMES=[[4,4],[3,4],[2,4],[6,8],[3,4],[4,4]];
const GEN=function(seed, key, num, den, mode, fade){
  let s=seed*7919+104729; const R=()=>{ s=(s*9301+49297)%233280; return s/233280; }; const pick=a=>a[Math.floor(R()*a.length)];
  newProject({title:'Aria '+seed, template:'vozpiano', num, den, key, measures:10, tempo:80});
  const vclef= seed%2? 'bass' : 'treble'; P.parts[0].clef=vclef; P.parts.forEach(pt=>{ pt.short=''; });
  if(mode===2) P.layout=Object.assign(P.layout||{}, {bars:'staff'});
  const RANGE={treble:[30,40], bass:[18,28]}, STEPS='cdefgab', D={w:4,h:2,q:1,'8':.5,'16':.25};
  P.parts.forEach(pt=>{ const V=VOICES(pt)[0], rg=RANGE[pt.clef]; let dia=Math.round((rg[0]+rg[1])/2);
    for(let m=0;m<P.meas.length;m++){ const cap=capAt(m), L=[]; let pos=0;
      while(cap-pos>1e-9){ const rem=cap-pos;
        let opts=[['h',0],['q',1],['q',0],['q',0],['8',0],['8',0],['h',1]].filter(([d,dt])=>D[d]*(dt?1.5:1)<=rem+1e-9 && Math.abs((pos/(D[d]*(dt?1.5:1)))%1)<1e-9 || (D[d]*(dt?1.5:1)<=rem+1e-9 && D[d]<=.5));
        let [d,dt]=opts.length? pick(opts) : ['8',0]; if(D[d]*(dt?1.5:1)>rem+1e-9){ d='8'; dt=0; }
        dia=Math.max(rg[0],Math.min(rg[1], dia+pick([-2,-1,-1,0,1,1,2]))); const rest=R()<.08;
        L.push({acc:null,dur:d,dots:dt,rest,tup:false,tie:false,arts:[],step:STEPS[((dia%7)+7)%7],oct:Math.floor(dia/7)}); pos+=D[d]*(dt?1.5:1); }
      V[m]=L; } });
  /* sen raia inicial (e, no modo 1, sen chave) */
  const VF=Vex.Flow, T=VF.StaveConnector.type, dr=VF.StaveConnector.prototype.draw;
  VF.StaveConnector.prototype.draw=function(){
    if(fade && this.type===T.SINGLE_LEFT){ /* FADE: a raia está pero esvaída (foto con pouca tinta, Menotti) */ const c=this.checkContext(); c.save(); c.setFillStyle(fade); c.setStrokeStyle(fade); dr.call(this); c.restore(); return this; }
    if(this.type===T.SINGLE_LEFT || (mode===1 && this.type===T.BRACE)) return this; return dr.call(this); };
  render();
  const truth={key, time:[num,den], clefs:[vclef,'treble','bass'], mode, parts:P.parts.map(pt=>VOICES(pt)[0].map(L=>L.map(n=>({r:n.rest?1:0, s:n.step, o:n.oct, a:n.acc||'', d:n.dur, dt:n.dots||0}))))};
  const host=document.createElement('div'); host.id='fxHost'; host.style.cssText='position:fixed;left:0;top:0;z-index:9999;background:#fff'; document.body.appendChild(host);
  applyStyle(true); const out=layout({host, parts:P.parts.map((_,i)=>i), PW:1040, mob:false, print:true, header:{title:P.title, composer:''}});
  out.forEach(o=>{ o.svg.style.background='#fff'; o.svg.style.display='block'; host.appendChild(o.svg); });
  host.querySelectorAll('[stroke="#999999"],[stroke="#999"]').forEach(e=>e.setAttribute('stroke','#1a1a1a'));
  return {truth, pages:out.length};
};
(async () => {
  fs.mkdirSync(OUT,{recursive:true}); const b=await chromium.launch();
  for(let i=0;i<N;i++){ const key=KEYS[i%KEYS.length], [num,den]=TIMES[i%TIMES.length], mode=(i+1)%3;
    const {p,errs}=await openApp(b,{width:1100,height:1600},{deviceScaleFactor:2});
    await p.evaluate(()=>{ const m=document.querySelector('.modal-bg:not([hidden]) [data-dlg=cancel]'); if(m) m.click(); });
    const r=await p.evaluate(`(${GEN})(${i+1},'${key}',${num},${den},${mode},${FADE?"'"+FADE+"'":0})`);
    const svg=(await p.$$('#fxHost svg'))[0]; const clean=await svg.screenshot({type:'png'}); const id=String(i+1).padStart(2,'0');
    fs.writeFileSync(path.join(OUT,`s${id}-limpa.png`), clean);
    const DEG=[['escaner',{rot:.6,blur:.4,noise:18,q:.85,scale:.85}],['bit',{rot:-.4,blur:.3,noise:30,q:0,scale:.8,bit:1}]];
    if(PHOTO) DEG.push(['foto',{rot:-2.3,blur:.8,noise:20,light:.3,q:.72,scale:.8}],['curva',{rot:-1.2,blur:.7,noise:20,light:.3,q:.75,scale:.8,curve:.035,persp:.9}]);
    for(const [nome,c] of DEG){
      const out=await p.evaluate(async([b64,c])=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
        let src=im; if(c.curve){ /* como «curva» en make-fixtures.js */
          const cw=document.createElement('canvas'); cw.width=im.width; cw.height=im.height; const y=cw.getContext('2d'); y.fillStyle='#fff'; y.fillRect(0,0,cw.width,cw.height);
          const IW=im.width, IH=im.height, cy=IH/2; for(let x=0;x<IW;x+=2){ const u=x/IW, dy=c.curve*IH*Math.pow(1-u,2.5)-c.curve*IH*.25*u, sc=1-(1-c.persp)*u; y.drawImage(im,x,0,2,IH,x,cy-cy*sc+dy,2,IH*sc); }
          src=cw; }
        const W=Math.round(im.width*c.scale), H=Math.round(im.height*c.scale), cv=document.createElement('canvas'); cv.width=W; cv.height=H; const x=cv.getContext('2d');
        x.fillStyle='#f6f4ee'; x.fillRect(0,0,W,H); x.save(); x.translate(W/2,H/2); x.rotate(c.rot*Math.PI/180); x.filter=`blur(${c.blur}px)`; x.drawImage(src,-W/2*.97,-H/2*.97,W*.97,H*.97); x.restore();
        if(c.light){ const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,`rgba(60,50,30,${c.light})`); x.fillStyle=g; x.fillRect(0,0,W,H); }
        const d=x.getImageData(0,0,W,H); for(let i=0;i<d.data.length;i+=4){ const n=(Math.random()-.5)*c.noise; let v=d.data[i]+n;
          if(c.bit){ v= v<150 ? 0 : 255; if(Math.random()<.0004) v=0; d.data[i]=d.data[i+1]=d.data[i+2]=v; } else { d.data[i]+=n; d.data[i+1]+=n; d.data[i+2]+=n; } }
        x.putImageData(d,0,0); return c.bit? cv.toDataURL('image/png').split(',')[1] : cv.toDataURL('image/jpeg',c.q).split(',')[1]; }, [clean.toString('base64'),c]);
      fs.writeFileSync(path.join(OUT,`s${id}-${nome}.${c.bit?'png':'jpg'}`), Buffer.from(out,'base64')); }
    fs.writeFileSync(path.join(OUT,`s${id}.json`), JSON.stringify(r.truth));
    console.log(id, key, num+'/'+den, 'modo', mode, 'páxinas:', r.pages, errs.length?errs:''); await p.close(); }
  await b.close(); })();
