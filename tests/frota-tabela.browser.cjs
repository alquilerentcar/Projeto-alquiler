// Frotas e ocupações na tabela padrão (igual à de Locatários): uma informação por célula, ações na última coluna, filtro continua funcionando.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const stubAuth=`export async function requireAuth(){window.alquilerContext={company:{id:'e',nome:'ALQUILER'}};}export function bindLogout(){}`;
const stubSupabase=`export function createClient(){const t={
 locacoes:[],clientes:[{id:'cli1',nome_completo:'ANA MARIA',contato_1_numero:'92999990000',situacao:'Ativo'}],
 frota_km:[{carro_id:'c1',km:10350,leitura_em:'2026-12-01T12:00:00Z'}],frota_levantamento:[]};
 const q=rows=>{const o={select(){return o},eq(){return o},in(){return o},order(){return o},range(){return Promise.resolve({data:rows,error:null})},then(r){r({data:rows,error:null})}};return o;};
 return {from:n=>q(t[n]||[]),rpc:async n=>n==='frota_painel'?{data:{carros:[
  {id:'c1',empresa_id:'e',placa:'AAA1A11',modelo:'ONIX',situacao:'Locado',proprietario_nome:'ALQUILER',valor_diaria:145},
  {id:'c2',empresa_id:'e',placa:'BBB2B22',modelo:'HB20',situacao:'Disponível',proprietario_nome:'ALQUILER',valor_diaria:150},
  {id:'c3',empresa_id:'e',placa:'CCC3C33',modelo:'ARGO',situacao:'Manutenção',observacoes:'Troca de embreagem',proprietario_nome:'PF'}],
  periodos:[{id:'p1',carro_id:'c1',cliente_id:'cli1',tipo:'locacao',inicio:'2026-11-01T12:00:00Z',fim:null,diaria:145}],clientes:[]},error:null}:{data:[],error:null}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:1400,height:900}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1)||'frota.html';
   if(f==='frota.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/frota.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('frota.js')?s:'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/frota.html');
  await page.waitForSelector('#fleet-grid table.tp-tabela tbody tr td[data-tp-col]');
  const cab=await page.locator('#fleet-grid thead th').allInnerTexts();
  assert.deepEqual(cab.slice(0,6).map(x=>x.trim()),['PLACA','VEÍCULO','SITUAÇÃO','LOCATÁRIO ATUAL','CONTATO','KM ATUAL'],cab.join('|'));
  const linha=async placa=>page.locator('#fleet-grid tbody tr',{hasText:placa}).locator('td[data-tp-col]').allInnerTexts();
  const a=await linha('AAA1A11');assert.equal(a[0],'AAA1A11');assert.equal(a[1],'ONIX');assert.equal(a[3],'ANA MARIA');assert.equal(a[4],'92999990000');assert.equal(a[5],'10.350 km');
  const c=await linha('CCC3C33');assert.ok(c.includes('Troca de embreagem'),'descrição da manutenção em célula própria');
  // Cada célula é uma informação só (sem texto empilhado).
  assert.equal(await page.locator('#fleet-grid td[data-tp-col] small, #fleet-grid td[data-tp-col] strong').count(),0);
  // Ações e situação ficam na última coluna.
  const acoesA=page.locator('#fleet-grid tbody tr',{hasText:'AAA1A11'}).locator('td.table-actions');
  const menuF=page.locator('#fleet-grid .tp-acoes');await page.locator('#fleet-grid tbody tr',{hasText:'AAA1A11'}).locator('td[data-tp-col]').first().click();
  assert.equal(await menuF.getByRole('button',{name:'Histórico / KM'}).isEnabled(),true,'ações no menu da direita, liberadas com a linha escolhida');
  assert.equal(await acoesA.locator('select').isDisabled(),true,'carro ocupado não troca situação');
  await page.locator('#fleet-grid tbody tr',{hasText:'BBB2B22'}).locator('td[data-tp-col]').first().click();assert.equal(await menuF.getByRole('button',{name:'Registrar ocupação'}).isEnabled(),true);
  // Clicar na célula mostra o conteúdo na barra (igual Locatários).
  await page.locator('#fleet-grid td[data-tp-col="locatario"]',{hasText:'ANA MARIA'}).click();
  assert.match(await page.locator('#fleet-grid .tp-celula').innerText(),/Locatário atual\s*ANA MARIA/);
  // Busca continua filtrando.
  await page.evaluate(()=>{const i=document.querySelector('#fleet-search');i.value='argo';i.dispatchEvent(new Event('input'));});
  assert.equal(await page.locator('#fleet-grid tbody tr').count(),1);assert.match(await page.locator('#fleet-result-count').innerText(),/1 de 3/);
  assert.deepEqual(erros,[]);console.log('browser ok: Frotas e ocupações na tabela padrão');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
