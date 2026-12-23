/* Escanear PDF de editor (MuseScore/LilyPond) na app enteira (pdf.js → OMR → confirmar → Crear) e comparar coa solución.
   Uso: LANG=C.UTF-8 node bench-pdf.js fixtures-ms [f01]   (precisa `npm i` neste cartafol; `make-mscore.py` xera as partituras)
   Mide: compases, notas (altura+figura), letra (sílaba no seu sitio) e erros de consola. VERB=1 lista as diferenzas. */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.resolve(__dirname,'../..'), NM=path.join(__dirname,'node_modules'), DIR=path.resolve(process.argv[2]||'fixtures-ms'), ONLY=process.argv[3];
const srv=http.createServer((q,r)=>{ let f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0])); if(f.endsWith('/')) f+='index.html';
  fs.readFile(f,(e,d)=>{ if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html; charset=utf-8':'application/javascript'}); r.end(d); }); });
(async()=>{ await new Promise(ok=>srv.listen(0,ok)); const port=srv.address().port;
  const b=await chromium.launch(), pg=await b.newPage({viewport:{width:+(process.env.VIEWW||1280),height:+(process.env.VIEWH||900)}}), errs=[];
  pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>{ if(m.type()==='error' && !/ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  const lib={vexflow:'vexflow/build/cjs/vexflow.js', jszip:'jszip/dist/jszip.min.js', 'pdf.worker':'pdfjs-dist/build/pdf.worker.min.js', 'pdf.min':'pdfjs-dist/build/pdf.min.js'};
  await pg.route(/^https:\/\/(cdn|cdnjs)/, r=>{ const u=r.request().url(); const k=Object.keys(lib).find(k=>u.includes(k)); if(k) return r.fulfill({path:path.join(NM,lib[k]),contentType:'application/javascript'}); return r.fulfill({body:'',contentType:'application/javascript'}); });
  await pg.route(/fonts\.googleapis|config\.js/, r=>r.fulfill({body:'',contentType:'text/css'}));
  await pg.goto(`http://localhost:${port}/`); await pg.waitForTimeout(800); await pg.evaluate(()=>{ const m=document.getElementById('newModal'); if(m) m.classList.remove('show'), m.hidden=true; });
  const files=fs.readdirSync(DIR).filter(f=>/\.pdf$/.test(f) && (!ONLY || f.startsWith(ONLY))).sort(); const tot={m:0,mok:0,n:0,nok:0,l:0,lok:0,lfalse:0};
  for(const f of files){ const sol=JSON.parse(fs.readFileSync(path.join(DIR,f.replace(/\.pdf$/,'.json').replace(/-[a-z]+\.json$/,'.json'))));
    const b64=fs.readFileSync(path.join(DIR,f)).toString('base64');
    const R=await pg.evaluate(async b64=>{ const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)), file=new File([bin],'x.pdf',{type:'application/pdf'});
      const OMR=await loadOMR(), cvs=await fileCanvases(file,()=>{}); SCAN.cvs=cvs; SCAN.inkMode='omit'; SCAN.inkRead=[];
      const pages=await scanAnalyze(OMR,cvs,'omit',()=>{}), g=OMR.transcribe(pages); scanConfirm(OMR,pages,g); document.querySelector('[data-dlg=ok]').click();
      return {sd:g.sysDiff||[], png:cvs.map(c=>c.toDataURL('image/png')), meas:P.parts[0].measures.map(L=>L.map(n=>({rest:n.rest,step:n.step,oct:n.oct,dur:n.dur,dots:n.dots,lyric:n.lyric||'', lyric2:(n.lyrv||{})[2]||''}))), keys:P.meas.map((x,i)=>x&&x.key?i+1+':'+x.key:null).filter(Boolean), title:P.title, nParts:P.parts.length, keySig:P.keySig, time:P.timeSig}; }, b64);
    if(process.env.SHOT){ await pg.waitForTimeout(600); await pg.screenshot({path:path.join(process.env.SHOT,f.replace(/\.pdf$/,'')+'.png')}); }
    if(process.env.DUMP) R.png.forEach((u,i)=>fs.writeFileSync(path.join(process.env.DUMP,f.replace(/\.pdf$/,'')+'-p'+(i+1)+'.png'),Buffer.from(u.split(',')[1],'base64')));
    const S=sol.measures, nm=Math.max(S.length,R.meas.length); let mok=0,n=0,nok=0,l=0,lok=0,lf=0; const diffs=[];
    for(let m=0;m<nm;m++){ const a=S[m]||[], c=R.meas[m]||[]; let same=a.length===c.length;
      a.forEach((x,i)=>{ const y=c[i]; n++; const ok=y && !!x.rest===!!y.rest && x.dur===y.dur && !y.dots && (x.rest || (x.step===(y.step||'').toUpperCase() && x.oct===y.oct)); if(ok) nok++; else same=false;
        if(x.lyric){ l++; if(y && y.lyric===x.lyric) lok++; else diffs.push(`c${m+1}.${i+1} letra «${x.lyric}» → «${y?y.lyric:'-'}»`); }
        else if(y && y.lyric) lf++;
        if(x.lyric2){ l++; if(y && y.lyric2===x.lyric2) lok++; else diffs.push(`c${m+1}.${i+1} letra2 «${x.lyric2}» → «${y?y.lyric2:'-'}»`); }
        if(!ok) diffs.push(`c${m+1}.${i+1} ${x.rest?'sil':x.step+x.oct}/${x.dur} → ${y?(y.rest?'sil':y.step+y.oct)+'/'+y.dur+(y.dots?'.':''):'-'}`); });
      c.slice(a.length).forEach((y,i)=>diffs.push(`c${m+1}.${a.length+i+1} de máis: ${y.rest?'sil':y.step+y.oct}/${y.dur}`));
      if(!same && process.env.VERB>1) diffs.push(`c${m+1}: ${JSON.stringify(a.map(x=>x.rest?'r'+x.dur:x.step+x.oct+x.dur))} ≠ ${JSON.stringify(c.map(x=>x.rest?'r'+x.dur:x.step+x.oct+x.dur+(x.dots?'.':'')))}`);
      if(same) mok++; }
    tot.m+=S.length; tot.mok+=mok; tot.n+=n; tot.nok+=nok; tot.l+=l; tot.lok+=lok; tot.lfalse+=lf;
    console.log(`${f}: compases ${R.meas.length}/${S.length} (ben ${mok}) · notas ${(100*nok/n).toFixed(1)} % · letra ${l?(100*lok/l).toFixed(1):'-'} % (falsa ${lf}) · ${R.nParts} parte(s) · ${R.time.num}/${R.time.den} · «${R.title}»${R.keys.length?' · ARMADURA FALSA '+R.keys.join(','):''}${R.sd.length?' · SISTEMAS DESIGUAIS '+R.sd.map(d=>`p${d.page+1}s${d.sys+1}:${d.counts.join('/')}`).join(','):''}`);
    if(process.env.VERB) diffs.filter(d=>process.env.VERB>2||!d.includes("letra")).forEach(d=>console.log('   '+d)); }
  console.log(`TOTAL compases ben ${tot.mok}/${tot.m} · notas ${(100*tot.nok/tot.n).toFixed(1)} % · letra ${tot.l?(100*tot.lok/tot.l).toFixed(1):'-'} % (falsa ${tot.lfalse})`);
  if(errs.length) console.log('ERROS', [...new Set(errs)].slice(0,10));
  await b.close(); srv.close(); })();
