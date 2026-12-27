// Bibliotecas embutidas: no site de verdade (alquilerentcar.com) o import do esm.sh usa /vendor; fora dele (testes) continua o esm.sh.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const pagina=fs.readFileSync(root+'/login.html','utf8').replace(/<script\b(?![^>]*importmap)[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('importmap')||s.includes('createElement(\'script\')')?s:'')+`<script type="module">
 const m=await import('https://esm.sh/@supabase/supabase-js@2');const p=await import('https://esm.sh/pdf-lib@1.17.1');
 const db=m.createClient('https://x.supabase.co','chave-de-teste');const doc=await p.PDFDocument.create();doc.addPage();
 window.resultado={createClient:typeof m.createClient,from:typeof db.from,auth:typeof db.auth.getSession,pdf:(await doc.save()).length>100};</script>`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  for(const [host,esperaVendor] of [['www.alquilerentcar.com',true],['qa.test',false]]){
   const page=await (await browser.newContext()).newPage(),pedidos=[];page.on('request',r=>pedidos.push(r.url()));
   await page.route('https://'+host+'/**',route=>{const f=new URL(route.request().url()).pathname;
    if(f==='/')return route.fulfill({contentType:'text/html',body:pagina});
    if(f.startsWith('/vendor/'))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+f)});
    return route.fulfill({status:404,body:''});});
   await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:'export const createClient=()=>({from(){},auth:{getSession(){}}});export const PDFDocument={create:async()=>({addPage(){},save:async()=>new Uint8Array(200)})};'}));
   await page.goto('https://'+host+'/');await page.waitForFunction(()=>window.resultado);
   assert.deepEqual(await page.evaluate(()=>window.resultado),{createClient:'function',from:'function',auth:'function',pdf:true});
   assert.equal(pedidos.some(u=>u.includes('/vendor/supabase-js-')),esperaVendor,host+': biblioteca do banco '+(esperaVendor?'embutida':'do esm.sh'));
   assert.equal(pedidos.some(u=>u.startsWith('https://esm.sh/')),!esperaVendor,host+': pedidos ao esm.sh');
  }
  console.log('browser ok: bibliotecas do banco e de PDF embutidas no site, sem tocar nos testes');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
