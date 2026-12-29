// Dashboard: KM rodado por carro entre duas datas (rastreador por dia; sem ele, leituras do odômetro).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const dia=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
const tabelas={
 carros:[{id:'c1',placa:'TSB7F05',modelo:'POLO TRACK'},{id:'c2',placa:'QZS5D67',modelo:'GOL'}],
 frota_km:[{carro_id:'c1',leitura_em:dia(78)+'T16:00:00Z',km:81554},{carro_id:'c1',leitura_em:dia(0)+'T12:00:00Z',km:98036}],
 frota_km_diario:[...Array.from({length:41},(_,i)=>({carro_id:'c2',dia:dia(40-i),km_rastreador:5000+i*100}))]};
const html=fs.readFileSync(root+'/dashboard.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('dashboard-km.mjs')?s:'');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  const page=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage(),erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname;
   if(f==='/dashboard')return route.fulfill({contentType:'text/html',body:html});
   if(f==='/auth-guard.js')return route.fulfill({contentType:'text/javascript',body:"export async function requireAuth(){window.alquilerContext={company:{id:'empresa-1'}};}"});
   const arq=f.slice(1);if(arq&&fs.existsSync(root+'/'+arq)&&!arq.includes('..'))return route.fulfill({contentType:arq.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(root+'/'+arq)});
   return route.fulfill({status:404,body:''});});
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:`const T=${JSON.stringify(tabelas)};export const createClient=()=>({from:t=>{let f={};const q={select:()=>q,eq:(k,v)=>{f[k]=v;return q;},then:(ok)=>ok({data:(T[t]||[]).filter(r=>!f.carro_id||r.carro_id===f.carro_id||r.id===f.carro_id&&false),error:null})};return q;}});`}));
  await page.goto('https://qa.test/dashboard');
  await page.waitForSelector('#dk-carro option:nth-child(3)',{state:'attached'});
  assert.equal(await page.locator('#dk-carro option').count(),3,'vazio + 2 carros');
  // Carro só com leituras do odômetro: período de 35 dias vira estimativa pela média
  await page.selectOption('#dk-carro','c1');await page.waitForSelector('.dk-grande');
  const t1=await page.locator('#dash-km').innerText();
  assert.match(t1,/≈\s*[\d.]+ km/,'estimativa');assert.match(t1,/Média: 211 km por dia/);assert.match(t1,/leituras de KM do odômetro/);assert.match(t1,/estimativa pela média diária/);
  // Carro com rastreador diário: valor exato e gráfico por dia
  await page.selectOption('#dk-carro','c2');await page.waitForFunction(()=>document.querySelector('.dk-grande strong')?.textContent.includes('3.500'));
  const t2=await page.locator('#dash-km').innerText();
  assert.match(t2,/3\.500 km/);assert.match(t2,/35 dias/);assert.match(t2,/Fonte: rastreador/);assert.equal(await page.locator('.dk-grafico svg').count(),1,'gráfico de KM por dia');
  // período maior que o registrado: mostra só o trecho e avisa
  await page.fill('#dk-de',dia(100));await page.dispatchEvent('#dk-de','change');await page.waitForFunction(()=>document.querySelector('.dk-aviso'));
  assert.match(await page.locator('.dk-aviso').innerText(),/só tem registro diário a partir de/);
  // datas invertidas
  await page.fill('#dk-de',dia(0));await page.fill('#dk-ate',dia(5));await page.dispatchEvent('#dk-ate','change');
  assert.match(await page.locator('#dash-km').innerText(),/datas/);
  assert.deepEqual(erros,[]);
  console.log('browser ok: KM rodado por carro (odômetro com estimativa, rastreador diário, aviso de período e datas)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
