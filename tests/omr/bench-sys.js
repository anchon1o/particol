/* 0k: mide se os sistemas de voz e piano sen raia inicial se agrupan ben.   node bench-sys.js [cartafol] [filtro]
   Por imaxe: pentagramas por sistema, partes, compases por parte, claves e notas (distancia de edición) de cada parte. */
const fs=require('fs'), path=require('path'); const OMR=require('../../omr.js'); if(process.env.OFF) process.env.OFF.split(',').forEach(k=>OMR[k]=true);
const {PNG}=require('pngjs'); const jpeg=require('jpeg-js');
const DIR=path.resolve(process.argv[2]||path.join(__dirname,'fixtures-sys')), FILT=process.argv[3]||'';
function load(f){ const buf=fs.readFileSync(f); let w,h,d; if(f.endsWith('.png')){ const p=PNG.sync.read(buf); w=p.width; h=p.height; d=p.data; } else { const j=jpeg.decode(buf,{useTArray:true}); w=j.width; h=j.height; d=j.data; }
  const R=OMR.inkGray(d,w,h,'omit'); R.g.ink=R.ink; return R.g; }
const tok=n=>n.r? 'r'+n.d+(n.dt?'.':'') : n.s+n.o+':'+n.d+(n.dt?'.':''), tokP=n=>n.rest? 'r'+n.dur+(n.dots?'.':'') : n.step+n.oct+':'+n.dur+(n.dots?'.':'');
function edit(a,b){ const D=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]); for(let j=1;j<=b.length;j++) D[0][j]=j;
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++) D[i][j]=Math.min(D[i-1][j]+1,D[i][j-1]+1,D[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return D[a.length][b.length]; }
const files=fs.readdirSync(DIR).filter(f=>/\.(png|jpg)$/.test(f) && f.includes(FILT)).sort(), tot={}, add=(k,ok,n)=>{ tot[k]=tot[k]||[0,0]; tot[k][0]+=ok; tot[k][1]+=n; };
for(const f of files){ const truth=JSON.parse(fs.readFileSync(path.join(DIR,f.split('-')[0]+'.json'))), kind=f.split('-')[1].split('.')[0];
  let A,T; try{ const G=load(path.join(DIR,f)); A=OMR.analyze(G,{ink:G.ink&&G.ink.mask}); T=OMR.transcribe([A]); }catch(e){ console.log(f,'ERRO',e.stack.split('\n').slice(0,3).join(' | ')); continue; }
  const sz=A.systems.map(s=>s.length), sysOk=sz.every(n=>n===3), np=T.parts.length;
  add(kind+' sistemas ben agrupados',sysOk?1:0,1); add(kind+' 3 partes',np===3?1:0,1);
  const clefs=(T.clefs||[]).join(','), clOk=clefs===truth.clefs.join(','); add(kind+' claves',clOk?1:0,1);
  let ed=0, len=0, mOk=0; truth.parts.forEach((tp,k)=>{ const P=T.parts[k]||[]; if(P.length===tp.length) mOk++;
    tp.forEach((L,m)=>{ const a=L.map(tok); ed+=edit(a,(P[m]||[]).map(tokP)); len+=a.length; }); });
  add(kind+' compases (partes)',mOk,3); add(kind+' notas',Math.max(0,len-ed),len);
  console.log(f.padEnd(18),'modo',truth.mode,'sistemas',sz.join('+').padEnd(16),'partes',np,'claves',clOk?'ok':clefs,'notas',(100*Math.max(0,len-ed)/len).toFixed(1)+' %'); }
console.log('\nRESUMO'); Object.entries(tot).sort().forEach(([k,[a,n]])=>console.log('  ',k.padEnd(34),(100*a/n).toFixed(1).padStart(6)+' %',`(${a}/${n})`));
