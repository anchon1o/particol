/* dúas persoas (A e B) contra un Supabase simulado: edición simultánea, durmir, sen rede, desfacer, inserir compases */
const { chromium } = require('playwright'); const lib=null;
const DB={rows:{},n:0}; let pages=[]; let net={};
const reorder=o=>Array.isArray(o)?o.map(reorder):o&&typeof o==='object'?Object.keys(o).sort((a,b)=>a.length-b.length||(a<b?-1:1)).reduce((r,k)=>(r[k]=reorder(o[k]),r),{}):o; // coma jsonb
const FAKE=()=>{ const mk=()=>{ const q={}; const b={ select(c){q.sel=c;return b}, update(d){q.op='up';q.d=d;return b}, insert(d){q.op='ins';q.d=d;return b}, delete(){q.op='del';return b}, eq(k,v){(q.eq=q.eq||{})[k]=v;return b}, order(){return b}, limit(){return b}, single(){q.one=1;return b}, maybeSingle(){q.one=1;return b},
   then(ok,no){ return window.__db(JSON.stringify(q)).then(r=>JSON.parse(r)).then(ok,no); } }; return b; };
  window.supabase={createClient:()=>({ auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user:{id:window.__me,email:window.__me+'@x.gal'}}}})}, from:t=>{const b=mk(); b.__t=t; const s=b.select; if(t!=='pc_scores') b.then=(ok)=>Promise.resolve({data:t==='pc_members'?{role:'editor'}:t==='pc_comments'?[]:null}).then(ok); return b;}, removeChannel(c){c.off=1},
    channel:()=>{ const h={}; const c={on(t,f,cb){h[f.event]=cb;return c}, subscribe(cb){setTimeout(()=>cb('SUBSCRIBED'),10);window.__recv=p=>{if(!c.off&&h.ed)h.ed({payload:p})};return c}, send(m){window.__cast(JSON.stringify(m.payload))}, track:async()=>{}, presenceState:()=>({}) }; return c; } })}; };
(async()=>{ const b=await chromium.launch(); let bad=0; const ok=(n,c,x)=>{ console.log((c?'ok  ':'MAL ')+n+(c?'':' '+JSON.stringify(x))); if(!c) bad++; };
 const mk=async me=>{ const ctx=await b.newContext({viewport:{width:1000,height:760}}); const p=await ctx.newPage(); p.errs=[]; p.me=me; net[me]=true;
  p.on('pageerror',e=>p.errs.push(e.message)); 
  await p.exposeFunction('__db',async qs=>{ const q=JSON.parse(qs); await new Promise(r=>setTimeout(r,30)); if(!net[me]) return JSON.stringify({error:{message:'Failed to fetch'},data:null});
    if(q.op==='ins'){ const id='s1'; if(q.d.id&&q.d.id!=='s1') DB.alias=q.d.id; DB.rows[id]={id,owner:me,title:q.d.title,data:reorder(q.d.data),updated_at:'t'+(++DB.n)}; return JSON.stringify({data:{id}}); }
    const r=DB.rows[q.eq.id===DB.alias?'s1':q.eq.id]; if(q.op==='up'){ if(!r||(q.eq.updated_at&&q.eq.updated_at!==r.updated_at)) return JSON.stringify({data:[]}); r.data=reorder(q.d.data); r.updated_at='t'+(++DB.n); return JSON.stringify({data:[{updated_at:r.updated_at}]}); }
    return JSON.stringify({data:r||null}); });
  await p.exposeFunction('__cast',async m=>{ if(!net[me]) return; for(const o of pages) if(o!==p&&net[o.me]) await o.evaluate(m=>window.__recv&&window.__recv(JSON.parse(m)),m); });
  const NM=require('path').join(__dirname,'../omr/node_modules'); await p.addInitScript(`window.__me='${me}'`);
  await p.route('**/*',r=>{ const u=r.request().url(); if(/supabase-js/.test(u)) return r.fulfill({contentType:'application/javascript',body:'('+FAKE+')()'}); if(u.startsWith('http://localhost')) return r.continue(); if(/vexflow/.test(u)) return r.fulfill({path:NM+'/vexflow/build/cjs/vexflow.js',contentType:'application/javascript'}); return r.abort(); });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(1500); pages.push(p); return p; };
 const A=await mk('ana'), B=await mk('brais'); const w=(ms=700)=>A.waitForTimeout(ms);
 await A.evaluate(()=>{ const parts=['sop','bajo'].map(id=>mkParts(id,null,8)[0]); P=normalize({title:'X',composer:'',style:'estandar',tempo:90,timeSig:{num:4,den:4},keySig:'C',meas:Array.from({length:8},()=>({})),parts}); document.querySelectorAll('.modal-bg').forEach(x=>x.hidden=true); render(); });
 await A.evaluate(()=>uploadCurrent()); await w(); await B.evaluate(()=>{document.querySelectorAll('.modal-bg').forEach(x=>x.hidden=true); return openCloud('s1')}); await w();
 const put=(p,part,m,st)=>p.evaluate(([part,m,st])=>{ snapshot(); P.parts[part].measures[m]=[{step:st,oct:4,acc:null,dur:'w',dots:0,rest:false,tup:false,tie:false,arts:[]}]; render(); },[part,m,st]);
 const get=(p)=>p.evaluate(()=>P.parts.map(q=>q.measures.map(m=>m.map(n=>n.step).join('')||'-').join('')).join('|')+'|'+P.title+'|'+P.tempo);
 const db=()=>{ const d=DB.rows.s1.data; return d.parts.map(q=>q.measures.map(m=>m.map(n=>n.step).join('')||'-').join('')).join('|')+'|'+d.title+'|'+d.tempo; };
 const same=async(n,exp)=>{ await w(3200); const a=await get(A),c=await get(B),d=db(); ok(n,a===exp&&c===exp&&d===exp,{a,c,d,exp}); };
 await Promise.all([put(A,0,0,'c'),put(B,1,3,'g')]); await same('á vez en compases distintos','c-------|---g----|X|90');
 net.brais=false; await put(B,1,5,'a'); await put(A,0,1,'d'); await w(2600); net.brais=true; await B.evaluate(()=>window.dispatchEvent(new Event('online'))); await same('B sen rede e volve','cd------|---g-a--|X|90');
 await put(B,1,6,'b'); await w(300); await put(A,0,2,'e'); await w(300); await B.evaluate(()=>undo()); await same('desfacer de B non toca o de A','cde-----|---g-a--|X|90');
 await B.evaluate(()=>redo()); await same('refacer de B','cde-----|---g-ab-|X|90');
 await A.evaluate(()=>{snapshot();P.tempo=120;render()}); await same('cambio de tempo viaxa sen recargar','cde-----|---g-ab-|X|120');
 ok('B conserva o desfacer', await B.evaluate(()=>history.length>0));
 net.brais=false; await put(B,1,7,'c'); await w(300); await A.evaluate(()=>{ snapshot(); P.parts.forEach(p=>VK.forEach(k=>p[k]&&p[k].splice(3,0,[]))); P.meas.splice(3,0,{}); render(); }); await w(2600); net.brais=true; await B.evaluate(()=>window.dispatchEvent(new Event('online')));
 await same('A insire compás mentres B escribía sen rede','cde------|----g-abc|X|120');
 net.brais=false; await put(B,0,8,'f'); await w(500); await B.reload(); await w(1500); net.brais=true; await B.evaluate(()=>{document.querySelectorAll('.modal-bg').forEach(x=>x.hidden=true); return openCloud('s1')}); await same('B pechou a páxina sen rede: recupérase','cde-----f|----g-abc|X|120');
 await Promise.all([put(A,0,4,'a'),put(B,0,4,'b')]); await w(3500); { const a=await get(A),c=await get(B),d=db(); ok('o mesmo compás á vez: todos acaban igual',a===c&&c===d,{a,c,d}); }
 for(let i=0;i<12;i++) await Promise.all([put(A,0,i%9,'cdefgab'[i%7]),put(B,1,(i*2)%9,'gabcdef'[i%7])]); await w(5000); { const a=await get(A),c=await get(B),d=db(); ok('rafaga de 24 cambios',a===c&&c===d,{a,c,d}); }
 console.log('erros',A.errs,B.errs,'fallos',bad); await b.close(); })();
