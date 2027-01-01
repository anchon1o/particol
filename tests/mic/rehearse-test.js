// 1.16: proba de rehEval (ensaio de coro: afinación nota a nota). node tests/mic/rehearse-test.js
const src=require('fs').readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');
const cut=(a,b)=>src.slice(src.indexOf(a), src.indexOf(b));
global.beats=n=>({w:4,h:2,q:1,'8':.5,'16':.25})[n.dur]*(n.dots?1.5:1);
eval(cut('function median','function rhythmQuant')+cut('const REH_OK','function rehMix')+';Object.assign(global,{rehEval,rehCls,noteAtTime,rehNoteTimes,rehLiveStep,rehGroups,rehLiveTiming,rehTiming,rehTimCls});');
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

// 1.18: entradas. Escala de negras a 60 (do re mi fa sol la): a tempo, re 250 ms antes, mi 200 ms tarde, fa a tempo,
// sol repetido (dúas negras) coa 2.ª atrasada 220 ms tras un corte, e unha nota que non se canta
const M=[{dur:'q'},{dur:'q'},{dur:'q'},{dur:'q'},{dur:'q'},{dur:'q'},{dur:'q'}];
const pit=[60,62,64,65,67,67,69];
const evT=M.map((n,i)=>({t:i,d:.93,midi:pit[i],ns:[n]}));
const on=[0.03,1-.25,2+.2,3.02,4.04,5+.22,null];                        // inicio cantado de cada nota
const sungT=t=>{ let k=-1; for(let i=0;i<on.length;i++) if(on[i]!=null && t>=on[i]) k=i; if(k<0) return null;
  if(k===5 && t<on[5] ) return null; if(t>=4.9 && t<on[5]) return null;   // corte antes do sol repetido
  if(t>6) return null; return pit[k]+(rnd()-.5)*.1; };
const frT=[]; for(let t=-.5;t<7.2;t+=.03) frT.push({t, midi:sungT(t)});
const TT=rehTiming(evT, frT), cls=i=>TT.get(M[i])&&TT.get(M[i]).c, ms=i=>TT.get(M[i])&&TT.get(M[i]).ms;
ok(cls(0)==='', 'do a tempo ('+ms(0)+' ms)');
ok(cls(1)==='rh-early', 're adiantada ('+ms(1)+' ms)');
ok(cls(2)==='rh-late', 'mi atrasada ('+ms(2)+' ms)');
ok(cls(3)==='', 'fa a tempo ('+ms(3)+' ms)');
ok(cls(4)==='', 'sol a tempo ('+ms(4)+' ms)');
ok(cls(5)==='rh-late', 'sol repetido atrasado tras o corte ('+ms(5)+' ms)');
ok(!TT.has(M[6]), 'nota sen cantar: sen avaliar');
// en directo = ao final
const GT=rehGroups(evT), dT=new Set(), liveT=new Map(), fb=[];
frT.forEach(f=>{ fb.push(f); rehLiveTiming(GT, fb, f.t, dT).forEach((x,n)=>liveT.set(n,x)); });
ok(liveT.size===TT.size && [...TT].every(([n,x])=>liveT.get(n).ms===x.ms), 'entradas en directo = ao final ('+liveT.size+')');
// acorde: un só grupo; vale calquera nota do acorde
ok(rehGroups(ev2).length===1 && rehTiming(ev2, fr2).get(A).c==='', 'acorde: unha entrada, a tempo');
// tolerancia máis estreita nas notas curtas (semicorchea a 120: 0,12 s)
ok(rehTimCls(90,.12)==='rh-late' && rehTimCls(90,.9)==='', 'semicorchea: +90 ms xa é tarde; negra non');

// paso de semitón (mi → fa) cantado legato: seguir no mi ata a entrada do fa non é «adiantada»
const S2=[{dur:'q'},{dur:'q'}]; const evS=[{t:0,d:.93,midi:64,ns:[S2[0]]},{t:1,d:.93,midi:65,ns:[S2[1]]}];
const frS=[]; for(let t=0;t<2;t+=.03) frS.push({t, midi: t<1.02? 64.1 : 64.9});
ok(rehTiming(evS, frS).get(S2[1]).c==='', 'mi→fa legato: fa a tempo ('+rehTiming(evS, frS).get(S2[1]).ms+' ms)');
console.log(pass+'/'+all); process.exit(pass===all?0:1);
