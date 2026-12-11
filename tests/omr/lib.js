/* Abre Particol en Chromium (Playwright) servindo as bibliotecas desde npm, por se os CDN están bloqueados.
   Uso: const {openApp}=require('./lib'); const {p,errs}=await openApp(browser,{width,height}); */
const path=require('path');
const NM=process.env.OMR_NODE_MODULES || path.join(__dirname,'node_modules');
const MAP=[[/vexflow/,'vexflow/build/cjs/vexflow.js'],[/jszip/,'jszip/dist/jszip.min.js'],[/soundfont-player/,'soundfont-player/dist/soundfont-player.min.js'],
 [/pdf\.worker/,'pdfjs-dist/build/pdf.worker.min.js'],[/pdf\.min/,'pdfjs-dist/build/pdf.min.js'],[/supabase-js/,'@supabase/supabase-js/dist/umd/supabase.js']];
const BASE=process.env.PARTICOL_URL || 'http://localhost:8765/';
async function openApp(b, vp, ctx={}){
  const p=await b.newPage({viewport:vp, ...ctx}); const errs=[];
  p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
  await p.route('**/*', r=>{ const u=r.request().url(); if(u.startsWith(BASE)||u.startsWith('file:')) return r.continue();
    const hit=MAP.find(([re])=>re.test(u)); if(hit) return r.fulfill({path:path.join(NM,hit[1]),contentType:'application/javascript'}); return r.abort(); });
  await p.goto(BASE+'index.html'); await p.waitForTimeout(1500); return {p,errs};
}
module.exports={openApp, BASE};
