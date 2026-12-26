/* Mide o recoñecemento contra as partituras de proba.   node bench.js [cartafol] [filtro]
   Por cada imaxe: compases, armadura, compás, clave e acerto nota a nota (distancia de edición). */
const fs=require('fs'), path=require('path'); const OMR=require('../../omr.js');
if(process.env.OFF) process.env.OFF.split(',').forEach(k=>OMR[k]=true);   /* OFF=_noSlant,… : desactivar regras (comparar antes/despois) */
const {PNG}=require('pngjs'); const jpeg=require('jpeg-js');
const DIR=path.resolve(process.argv[2]||path.join(__dirname,'fixtures')), FILT=process.argv[3]||'';
function load(f){ const buf=fs.readFileSync(f); let w,h,d; if(f.endsWith('.png')){ const p=PNG.sync.read(buf); w=p.width; h=p.height; d=p.data; } else { const j=jpeg.decode(buf,{useTArray:true}); w=j.width; h=j.height; d=j.data; }
  /* anotacións a cor (0.25): INK=omit (por defecto: a tinta de cor non se le) | read (lese como a impresa) | off (sen separar, como antes) */
  const mode=process.env.INK||'omit'; if(mode!=='off'){ const R=OMR.inkGray(d,w,h,mode); R.g.ink=R.ink; return R.g; }
  const g=new Uint8Array(w*h); for(let i=0;i<w*h;i++) g[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)|0; return {w,h,data:g}; }
/* acordes: a nota de abaixo (a principal da solución) e as outras alturas ordenadas */
const DI=p=>'cdefgab'.indexOf(p[0])+7*+p.slice(1), low=L=>L.slice().sort((a,b)=>DI(a)-DI(b));
const tok=n=>n.r||n.rest? 'r'+n.d+(n.dt?'.':'') : low([(n.s||n.step)+(n.o??n.oct), ...(n.ch||[])]).join('+')+(n.a||'')+':'+n.d+(n.dt?'.':'');
const tokP=n=>{ if(n.rest) return 'r'+n.dur+(n.dots?'.':''); const L=low([n.step+n.oct, ...(n.chord||[]).map(c=>c.step+c.oct)]), acc=L[0]===n.step+n.oct? (n.acc||'') : ((n.chord||[]).find(c=>c.step+c.oct===L[0])||{}).acc||''; return L.join('+')+acc+':'+n.dur+(n.dots?'.':''); };
function edit(a,b){ const D=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]); for(let j=1;j<=b.length;j++) D[0][j]=j;
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++) D[i][j]=Math.min(D[i-1][j]+1,D[i][j-1]+1,D[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return D[a.length][b.length]; }
const KEYF={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7};
const files=fs.readdirSync(DIR).filter(f=>/\.(png|jpg)$/.test(f) && f.includes(FILT)).sort();
const ERR={}; const err=k=>ERR[k]=(ERR[k]||0)+1;
function align(a,b){ // alineación por programación dinámica; devolve pares [i,j] (j=-1 falta, i=-1 sobra)
  const n=a.length, m=b.length, D=Array.from({length:n+1},()=>new Array(m+1).fill(0)); for(let i=0;i<=n;i++) D[i][0]=i; for(let j=0;j<=m;j++) D[0][j]=j;
  const cost=(x,y)=>{ if(!!x.r!==!!y.rest) return 1; if(x.r) return x.d===y.dur?0:.5; return (x.s===y.step&&x.o===y.oct?0:.5)+(x.d===y.dur?0:.4); };
  for(let i=1;i<=n;i++) for(let j=1;j<=m;j++) D[i][j]=Math.min(D[i-1][j]+1,D[i][j-1]+1,D[i-1][j-1]+cost(a[i-1],b[j-1]));
  const out=[]; let i=n,j=m; while(i>0||j>0){ if(i>0&&j>0&&Math.abs(D[i][j]-(D[i-1][j-1]+cost(a[i-1],b[j-1])))<1e-9){ out.push([i-1,j-1]); i--; j--; } else if(i>0&&Math.abs(D[i][j]-(D[i-1][j]+1))<1e-9){ out.push([i-1,-1]); i--; } else { out.push([-1,j-1]); j--; } }
  return out.reverse(); }
const tot={}; const add=(k,ok,n)=>{ tot[k]=tot[k]||[0,0]; tot[k][0]+=ok; tot[k][1]+=n; };
for(const f of files){ const truth=JSON.parse(fs.readFileSync(path.join(DIR,f.split('-')[0]+'.json'))); const kind=f.split('-')[1].split('.')[0];
  const t0=Date.now(); let A, T; try{ const G=load(path.join(DIR,f)); A=OMR.analyze(G,{ink:G.ink&&G.ink.mask, hand:G.ink&&G.ink.hand}); T=OMR.transcribe([A]); }catch(e){ console.log(f,'ERRO',e.stack.split('\n').slice(0,3).join(' | ')); continue; }
  const ms=Date.now()-t0, P=T.parts[0]||[];
  let ed=0, len=0, pitchOk=0, pitchN=0, durOk=0;
  const nm=Math.min(P.length, truth.measures.length);
  for(let m=0;m<truth.measures.length;m++){ const a=truth.measures[m].map(tok), b=(P[m]||[]).map(tokP); ed+=edit(a,b); len+=a.length;
    truth.measures[m].forEach((n,i)=>{ const q=(P[m]||[])[i]; if(!q) return; if(!n.r){ pitchN++; if(!q.rest && q.step===n.s && q.oct===n.o) pitchOk++; } if(q.dur===n.d && (q.dots||0)===n.dt && !!q.rest===!!n.r) durOk++; }); }
  for(let m=0;m<truth.measures.length;m++){ const a=truth.measures[m], b=P[m]||[]; align(a,b).forEach(([i,j])=>{ if(j<0){ err(a[i].r?'falta silencio '+a[i].d:'falta nota '+a[i].d); if(process.env.WHERE) console.log('   falta',f,'c.'+(m+1),'nota',i+1,a[i].r?'r':a[i].s+a[i].o,a[i].d); return; } if(i<0){ err(b[j].rest?'sobra silencio '+b[j].dur:'sobra nota '+b[j].dur); if(process.env.WHERE) console.log('   sobra',f,'c.'+(m+1),'pos',j+1,b[j].rest?'r'+b[j].dur:b[j].step+b[j].oct); return; }
    const x=a[i], y=b[j]; if(!!x.r!==!!y.rest){ err(x.r?'silencio lido como nota':'nota lida como silencio'); if(process.env.WHERE) console.log('   nota-silencio',f,'c.'+(m+1),'pos',j+1,x.r?'r'+x.d:x.s+x.o+' '+x.d,'→',y.rest?'r'+y.dur:y.step+y.oct+' '+y.dur); return; }
    if(x.r){ if(x.d!==y.dur){ err('silencio '+x.d+' lido '+y.dur); if(process.env.WHERE) console.log('   silencio',f,'c.'+(m+1),'pos',j+1,x.d,'→',y.dur); } if((x.dt||0)!==(y.dots||0)) err('puntillo de silencio'); return; }
    if(x.s!==y.step||x.o!==y.oct){ const dd=(y.oct*7+'cdefgab'.indexOf(y.step))-(x.o*7+'cdefgab'.indexOf(x.s)); err('altura '+(dd>0?'+':'')+dd); if(process.env.WHERE) console.log('   altura',f,'c.'+(m+1),'nota',j+1,x.s+x.o,'→',y.step+y.oct); }
    const yq=(x.ch&&y.chord)? [y, ...y.chord].find(q=>q.step===x.s&&q.oct===x.o) : null; const yAcc=yq? yq.acc : y.acc;   /* 0.91: no acorde, a alteración da mesma altura (a nota principal lida pode ser outra) */
    if((x.a||'')!==(yAcc||'')){ err('alteración '+(x.a||'·')+'→'+(yAcc||'·')); if(process.env.WHERE) console.log('   alteración',f,'c.'+(m+1),'nota',j+1,x.s+x.o,(x.a||'·')+'→'+(yAcc||'·')); }
    if(x.d!==y.dur){ err('figura '+x.d+'→'+y.dur); if(process.env.WHERE) console.log('   figura',f,'c.'+(m+1),'nota',j+1,y.step+y.oct,x.d+'→'+y.dur); } if((x.dt||0)!==(y.dots||0)){ err('puntillo '+(x.dt||0)+'→'+(y.dots||0)); if(process.env.WHERE) console.log('   puntillo',f,'c.'+(m+1),'nota',j+1,y.step+y.oct,y.dur,(x.dt||0)+'→'+(y.dots||0)); } }); }
  /* acordes (0.37): as notas do acorde (todas as alturas) lidas iguais; e notas soltas lidas como acorde */
  if(truth.measures.some(M=>M.some(n=>n.ch))) for(let m=0;m<truth.measures.length;m++){ const a=truth.measures[m], b=P[m]||[];
    align(a,b).forEach(([i,j])=>{ if(i<0||j<0||a[i].r) return; const x=a[i], y=b[j]; if(y.rest) return;
      const want=[x.s+x.o, ...(x.ch||[])].sort().join(' '), got=[y.step+y.oct, ...(y.chord||[]).map(c=>c.step+c.oct)].sort().join(' ');
      if(x.ch && want===got){ const wa=[x.s+x.o+(x.a||''), ...x.ch].sort().join(' '), ga=[y.step+y.oct+(y.acc||''), ...(y.chord||[]).map(c=>c.step+c.oct+(c.acc||''))].sort().join(' ');   /* 0.91: alteracións das notas do acorde (cada alteración só na súa cabeza) */
        add(kind+' acordes con alteracións ben',wa===ga?1:0,1); if(wa!==ga){ err('alteración no acorde'); if(process.env.WHERE) console.log('   alteración-acorde',f,'c.'+(m+1),'ben:',wa,'lido:',ga); } }
      if(x.ch){ add(kind+' acordes',want===got?1:0,1); if(want!==got){ err('acorde '+(x.ch.length+1)+'→'+(1+(y.chord||[]).length)); if(process.env.WHERE) console.log('   acorde',f,'c.'+(m+1),'ben:',want,'lido:',got); } }
      else add(kind+' notas soltas sen acorde falso',(y.chord||[]).length?0:1,1); }); }
  /* confianza: os compases ben lidos deben ter máis ca os mal lidos; e as marcas, caer nos mal lidos */
  for(let m=0;m<truth.measures.length;m++){ const good=edit(truth.measures[m].map(tok),(P[m]||[]).map(tokP))===0, c=(T.conf||[])[m]??1, fl=(T.flags||[]).includes(m);
    add('conf media '+(good?'ben':'mal'),c,1); add('marcas: mal lidos marcados',(!good&&fl)?1:0,good?0:1); add('marcas: ben lidos sen marca',(good&&!fl)?1:0,good?1:0); }
  const acc=Math.max(0,1-ed/len), keyOk=T.fifths===KEYF[truth.key], timeOk=T.time[0]===truth.time[0]&&T.time[1]===truth.time[1], clefOk=T.clefs[0]===truth.clef, mOk=P.length===truth.measures.length;
  add(kind+' notas',len-ed>0?len-ed:0,len); add(kind+' compases',mOk?1:0,1); add(kind+' armadura',keyOk?1:0,1); add(kind+' compás',timeOk?1:0,1); add(kind+' clave',clefOk?1:0,1); let chOk=true;
  if(truth.times){ const want=JSON.stringify(truth.times.map(([m,n,d])=>[m,n,d])), got=JSON.stringify(Object.entries(T.times||{}).map(([m,t])=>[+m,t[0],t[1]]));
    chOk=want===got; add(kind+' cambios',chOk?1:0,1); }
  if(truth.reps){ const want=truth.reps.map((r,m)=>r?m+r:'').filter(Boolean).join(','), got=Object.entries(T.reps||{}).map(([m,r])=>m+r).join(',');
    add(kind+' repeticións',want===got?1:0,1); chOk=chOk&&want===got; if(process.env.WHERE && want!==got) console.log('   repeticións',f,'ben:',want,'lido:',got); }
  if(!truth.keys || !truth.keys.length){ const n=Object.keys(T.keys||{}).length; add(kind+' sen cambio de armadura falso',n?0:1,1); if(process.env.WHERE && n) console.log('   armadura falsa',f,JSON.stringify(T.keys)); }
  if(truth.keys){ const want=truth.keys.map(([m,k])=>m+':'+KEYF[k]).join(','), got=Object.entries(T.keys||{}).map(([m,k])=>m+':'+k).join(',');
    add(kind+' armaduras',want===got?1:0,1); chOk=chOk&&want===got; if(process.env.WHERE && want!==got) console.log('   armaduras',f,'ben:',want,'lido:',got); }
  if(truth.voltas){ const want=truth.voltas.map((v,m)=>v?m+':'+v:'').filter(Boolean).join(','), got=Object.entries(T.voltas||{}).map(([m,v])=>m+':'+v).join(',');
    add(kind+' casillas',want===got?1:0,1); chOk=chOk&&want===got; }
  if(truth.marks){ const want=truth.marks.map((v,m)=>v?m+':'+v:'').filter(Boolean).join(','), got=Object.entries(T.marks||{}).map(([m,v])=>m+':'+v).join(',');
    add(kind+' sinais',want===got?1:0,1); if(process.env.WHERE && want!==got) console.log('   sinais',f,'ben:',want,'lido:',got); }
  if(truth.jumps){ const want=truth.jumps.map((v,m)=>v?m+':'+v:'').filter(Boolean).join(','), got=Object.entries(T.jumps||{}).map(([m,v])=>m+':'+v).join(',');
    add(kind+' saltos',want===got?1:0,1); if(process.env.WHERE && want!==got) console.log('   saltos',f,'ben:',want,'lido:',got); }
  { const got=Object.keys(OMR.inkMeasures([A],T)).map(Number).sort((a,b)=>a-b), want=truth.ink||[];   /* anotacións a cor: compases atopados e falsos */
    if(want.length) add(kind+' anotacións atopadas',want.filter(m=>got.includes(m)).length,want.length); add(kind+' compases sen anotación falsa',truth.measures.length-want.length-got.filter(m=>!want.includes(m)).length,truth.measures.length-want.length);
    if(process.env.WHERE && JSON.stringify(got)!==JSON.stringify(want)) console.log('   anotacións',f,'ben:',want.join(','),'lido:',got.join(',')); }
  add(kind+' estrutura',(mOk&&keyOk&&timeOk&&clefOk&&chOk)?1:0,1);   /* compases, armadura, compás, clave, cambios e repeticións á vez */   /* compases, armadura, compás e clave á vez */
  console.log(`${f.padEnd(16)} ${String(ms).padStart(5)} ms · pent ${A.staves.length} · comp ${P.length}/${truth.measures.length}${mOk?'':'✗'} · arm ${T.fifths}/${KEYF[truth.key]}${keyOk?'':'✗'} · ${T.time.join('/')}${timeOk?'':'✗('+truth.time.join('/')+')'} · ${T.clefs[0]}${clefOk?'':'✗'} · notas ${(acc*100).toFixed(0)}% · alturas ${pitchN?(pitchOk/pitchN*100).toFixed(0):'-'}% · ritmo ${len?(durOk/len*100).toFixed(0):'-'}% · d=${A.d.toFixed(1)} giro ${A.angle.toFixed(2)}°`);
  if(process.env.DEBUG){ for(let m=0;m<Math.min(+(process.env.DEBUG)>1?+process.env.DEBUG:4,truth.measures.length);m++) console.log('   ', m+1, 'ben:', truth.measures[m].map(tok).join(' '), ' | lido:', (P[m]||[]).map(tokP).join(' ')); }
}
console.log('\nERROS MÁIS FRECUENTES'); Object.entries(ERR).sort((a,b)=>b[1]-a[1]).slice(0,+(process.env.TOP||16)).forEach(([k,v])=>console.log('  ',String(v).padStart(4),k));
console.log('\nRESUMO'); Object.entries(tot).sort().forEach(([k,[a,n]])=>console.log(' ', k.padEnd(18), (a/n*100).toFixed(1)+'%', `(${a}/${n})`));
