// 1.16: proba de rehEval (ensaio de coro: afinación nota a nota). node tests/mic/rehearse-test.js
const src=require('fs').readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');
const cut=(a,b)=>src.slice(src.indexOf(a), src.indexOf(b));
global.beats=n=>({w:4,h:2,q:1,'8':.5,'16':.25})[n.dur]*(n.dots?1.5:1);
eval(cut('function median','function rhythmQuant')+cut('const REH_OK','function rehMix')+';Object.assign(global,{rehEval,rehCls,noteAtTime,rehNoteTimes,rehLiveStep});');
let seed=3; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
let all=0, pass=0; const ok=(c,name)=>{ all++; if(c) pass++; console.log(c?'OK  ':'FAIL', name); };
// partitura: 4 negras a 60 (1 s cada unha) + unha branca ligada a outra negra (mesmo evento)
const N=[{dur:'q'},{dur:'q'},{dur:'q'},{dur:'q'},{dur:'h'},{dur:'q'}];
const ev=[{t:0,d:.93,midi:60,ns:[N[0]]},{t:1,d:.93,midi:62,ns:[N[1]]},{t:2,d:.93,midi:64,ns:[N[2]]},{t:3,d:.93,midi:65,ns:[N[3]]},{t:4,d:2.93,midi:67,ns:[N[4],N[5]]}];
// cantado: do ben, re +35 c, mi −70 c, fa unha oitava abaixo (ben), sol ben e logo baixa 1 semitón na negra ligada
const sung=t=>{ if(t<0||t>7) return null; const k=Math.floor(t), into=t-k; if(into<.06) return rnd()<.5? null : 55+rnd()*10;
  const base=[60,62.35,63.3,53,67,67,66][k]; return base+(rnd()-.5)*.16; };
const fr=[]; for(let t=-.5;t<7.5;t+=.03) fr.push({t, midi:sung(t)});
const R=rehEval(ev, fr), c=n=>R.get(n);
ok(rehCls(c(N[0]))==='rh-ok', 'do afinado → verde ('+c(N[0])+')');
ok(rehCls(c(N[1]))==='rh-meh', 're +35 → laranxa ('+c(N[1])+')');
ok(rehCls(c(N[2]))==='rh-bad', 'mi −70 → vermello ('+c(N[2])+')');
ok(rehCls(c(N[3]))==='rh-ok', 'fa unha oitava abaixo → verde ('+c(N[3])+')');
ok(rehCls(c(N[4]))==='rh-ok', 'branca ligada → verde ('+c(N[4])+')');
ok(rehCls(c(N[5]))==='rh-bad', 'negra ligada (−1 semitón) → vermello ('+c(N[5])+')');
// sen cantar nada → sen resultado
ok(rehEval(ev, fr.map(f=>({t:f.t, midi:null}))).size===0, 'silencio → sen notas avaliadas');
// acorde: dous eventos coa mesma nota; canta a de abaixo
const A={dur:'h'}; const ev2=[{t:0,d:1.9,midi:60,ns:[A]},{t:0,d:1.9,midi:64,ns:[A]}];
const fr2=[]; for(let t=0;t<2;t+=.03) fr2.push({t, midi:60.05});
ok(Math.abs(rehEval(ev2,fr2).get(A))<=10, 'acorde: conta a nota máis próxima');
// 1.17: tempos de cada nota e avaliación en directo (debe dar o mesmo que rehEval ao final)
const NT=rehNoteTimes(ev);
ok(NT.length===6 && Math.abs(NT[5].t-(4+2.93*2/3))<1e-9, 'tempos das notas (ligada partida 2:1)');
ok(rehNoteTimes(ev2).length===1, 'acorde: unha soa entrada');
const done=new Set(), live=new Map(); const fr3=[];
fr.forEach(f=>{ fr3.push(f); rehLiveStep(ev, NT, fr3, f.t, done).forEach((c,n)=>live.set(n,c)); });
ok(live.size===R.size && [...R].every(([n,c])=>live.get(n)===c), 'en directo = ao final ('+live.size+' notas)');
const d2=new Set(); ok(rehLiveStep(ev, NT, fr, 1.5, d2).size===1 && d2.size===1, 'a 1,5 s só a primeira nota avaliada');
console.log(pass+'/'+all); process.exit(pass===all?0:1);
