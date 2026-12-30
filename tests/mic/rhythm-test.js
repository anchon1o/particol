const src=require('fs').readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');
const fn=src.slice(src.indexOf('function rhythmSegs'), src.indexOf('function rhythmWrite'));
eval(fn+';global.rhythmSegs=rhythmSegs;global.rhythmQuant=rhythmQuant;');
let seed=1; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
// melody: [midi|null, quarters]; sung with 'da': 40ms dip at start, release 85% of length (legato) or as given
function synth(mel, bpm, opt={}){ const spq=60/bpm, fr=[]; let q=0; const notes=[];
  mel.forEach(([m,d,stac])=>{ if(m!=null) notes.push({s:q*spq+(rnd()-.5)*(opt.jit||.04), e:(q+d*(stac||(opt.leg?1:.88)))*spq, m}); q+=d; });
  for(let t=-0.5; t<q*spq+.5; t+=.02){ const n=notes.find(n=>t>=n.s&&t<n.e);
    if(!n){ fr.push({t, midi:rnd()<.3?50+rnd()*20:null, rms:.002+rnd()*.002}); continue; }
    const into=t-n.s; let rms=into<.04? (opt.leg? .04 : .015) : .1+rnd()*.03; const midi = into<.04? (opt.leg? n.m+(rnd()-.5)*.4 : rnd()<.5?null:n.m-1+rnd()) : n.m+(rnd()-.5)*.3+(opt.vib?Math.sin(t*35)*.4:0);
    fr.push({t, midi: rnd()<(opt.drop||0)? null : midi, rms: rnd()<(opt.drop||0)? rms : rms}); }
  return fr; }
function test(name, mel, bpm, g, opt){ const fr=synth(mel,bpm,opt); const segs=rhythmSegs(fr,{thr:.01}); const ev=rhythmQuant(segs,{spq:60/bpm,g,lat:0});
  let q=0; const want=[]; mel.forEach(([m,d])=>{ if(m!=null) want.push({s:q,e:q+d,midi:m}); q+=d; });
  // legato truth: note extends to next onset unless rest follows
  const ok= ev.length===want.length && ev.every((x,i)=>Math.abs(x.s-want[i].s)<1e-6 && Math.abs(x.e-want[i].e)<1e-6 && x.midi===want[i].midi);
  console.log(ok?'OK  ':'FAIL', name, ok?'':JSON.stringify(ev)+'\n     want '+JSON.stringify(want)); return ok; }
let all=0, pass=0; const T=(...a)=>{ all++; if(test(...a)) pass++; };
for(const bpm of [60,90,120]) for(let s=0;s<5;s++){ seed=s*77+bpm;
  T(`negras ${bpm}`, [[60,1],[62,1],[64,1],[65,1],[67,2],[67,2]], bpm, .5);
  T(`repetidas ${bpm}`, [[67,1],[67,1],[67,.5],[67,.5],[67,1]], bpm, .5);
  T(`corcheas+silencio ${bpm}`, [[60,.5],[62,.5],[64,1],[null,1],[65,1.5],[64,.5],[62,2]], bpm, .5);
  T(`puntillo ${bpm}`, [[60,1.5],[62,.5],[64,1],[null,1],[67,3],[null,1]], bpm, .5);
  if(bpm<=90) T(`semicorcheas ${bpm}`, [[60,.25],[62,.25],[64,.5],[65,1],[67,.75],[65,.25],[64,1]], bpm, .25);
  T(`vibrato+caidas ${bpm}`, [[60,1],[64,1],[67,2],[null,1],[65,1],[64,2]], bpm, .5, {vib:1, drop:.05});
}
for(const bpm of [60,100]) for(let s=0;s<5;s++){ seed=s*31+bpm;
  T(`legato sen silencio ${bpm}`, [[60,1],[62,1],[64,.5],[62,.5],[60,1]], bpm, .5, {leg:1});
  T(`legato mesma nota ${bpm}`, [[60,1],[60,1],[62,2]], bpm, .5, {leg:1}); }
console.log(pass+'/'+all);
