// 1.27 audio → partitura: melodías sintetizadas (harmónicos, vibrato, ruído, deriva de tempo) → audDecim/audFrames/rhythmSegs/audTempo/audWarp/rhythmQuant. Uso: node tests/mic/audio-test.js (os «duros» con tempo da partitura moi lonxe poden saír ao dobre/metade: ÷2 ×2 na interface)
const fs=require('fs'); const src=fs.readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');
const grab=(a,b)=>src.slice(src.indexOf(a), src.indexOf(b));
eval(grab('function yinPitch','const detectPitch')+grab('function rhythmSegs','function rhythmWrite')+grab('function audMono','let AUD=null')
 +';Object.assign(global,{yinPitch,rhythmSegs,rhythmQuant,audDecim,audFrames,audThr,audTempo,audWarp});');
let seed=1; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
function synth(mel,bpm,o={}){ const sr=o.sr||44100, spq0=60/bpm; let q=0, t=.6+rnd()*.5; const notes=[];
  mel.forEach(([m,d])=>{ const spq=spq0*(1+(o.drift||0)*q/16); if(m!=null) notes.push({s:t+(rnd()-.5)*(o.jit||.03), e:t+d*spq*(o.leg?1:.85), m}); t+=d*spq; q+=d; });
  const L=Math.ceil((t+.8)*sr), x=new Float32Array(L), amp=o.amp||.3;
  notes.forEach(n=>{ const f=440*2**((n.m-69)/12); let ph=0; for(let i=Math.floor(n.s*sr);i<Math.min(L,n.e*sr);i++){ const tt=i/sr-n.s, env=Math.min(1,tt/.03)*Math.min(1,(n.e-i/sr)/.03);
      const vib=1+.004*Math.sin(2*Math.PI*5.5*tt); ph+=2*Math.PI*f*vib/sr; x[i]+=amp*env*(Math.sin(ph)+.5*Math.sin(2*ph)+.3*Math.sin(3*ph)+.15*Math.sin(4*ph))/2; } });
  for(let i=0;i<L;i++) x[i]+=(rnd()-.5)*(o.noise||.004);
  return {x,sr}; }
function run(name, mel, bpm, g, o={}){ const {x,sr}=synth(mel,bpm,o); const T0=Date.now();
  const d=audDecim(x,sr), fr=audFrames(d.x,d.sr,0,d.x.length,[]); const thr=audThr(fr); const segs=rhythmSegs(fr,{thr});
  const est=audTempo(segs.map(s=>s.s), o.prior||100, g); const bp=o.useTrue? bpm : est;
  const ev=rhythmQuant(audWarp(segs,60/bp,g),{spq:1,g,lat:0});
  let q=0; const want=[]; mel.forEach(([m,d])=>{ if(m!=null) want.push({s:q,e:q+d,midi:m}); q+=d; });
  const ok= ev.length===want.length && ev.every((x,i)=>Math.abs(x.s-want[i].s)<1e-6 && Math.abs(x.e-want[i].e)<1e-6 && x.midi===want[i].midi);
  console.log(ok?'OK  ':'FAIL', name, 'bpm', bpm, 'est', est, (Date.now()-T0)+'ms', ok?'':'\n got '+JSON.stringify(ev.map(e=>[e.s,e.e,e.midi]))+'\n want '+JSON.stringify(want.map(e=>[e.s,e.e,e.midi]))); return ok; }
let all=0,pass=0; const T=(...a)=>{ all++; if(run(...a)) pass++; };
const M1=[[60,1],[62,1],[64,1],[65,1],[67,2],[67,2],[69,1],[67,1],[65,.5],[64,.5],[62,1],[60,2]];
const M2=[[67,1.5],[69,.5],[67,1],[65,1],[64,1],[null,1],[62,1],[60,.5],[62,.5],[64,2],[null,2],[72,1],[71,1],[69,1],[67,1],[65,2],[64,2]];
const M3=[[57,.5],[60,.5],[64,.5],[60,.5],[62,1],[59,1],[57,.5],[59,.5],[60,.5],[62,.5],[64,2]];
for(const bpm of [72,96,120]) for(let s=0;s<3;s++){ seed=bpm*13+s;
  T('M1',M1,bpm,.5,{prior:bpm}); T('M2',M2,bpm,.5,{prior:bpm}); T('M3',M3,bpm,.5,{prior:bpm});
  T('M1 prior100',M1,bpm,.5,{prior:100}); T('M2 drift',M2,bpm,.5,{prior:bpm, drift:.08}); T('M1 48k',M1,bpm,.5,{prior:bpm,sr:48000}); T('M3 quiet',M3,bpm,.5,{prior:bpm,amp:.05,noise:.002}); }
console.log(pass+'/'+all);
all=0;pass=0; console.log('--- duros');
for(const bpm of [80,110]) for(let s=0;s<3;s++){ seed=bpm*7+s;
  T('M2 prior60',M2,bpm,.5,{prior:60}); T('M3 prior160',M3,bpm,.5,{prior:160}); T('M2 drift15',M2,bpm,.5,{prior:bpm,drift:.15}); T('M1 jit50',M1,bpm,.5,{prior:bpm,jit:.06}); T('M3 legato',M3,bpm,.5,{prior:bpm,leg:1}); }
console.log(pass+'/'+all);
