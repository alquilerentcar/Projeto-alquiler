// KM do rastreador (Strategia): junta pela placa, mostra KM do rastreador x último KM do sistema e a diferença; avisa quando a Strategia não está ligada.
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
  let resposta={ativo:false};
  await page.route('https://qa.test/api/strategia-teste',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(resposta)}));
  await page.goto('https://qa.test/frota.html');
  await page.waitForSelector('#fleet-grid table.tp-tabela tbody tr td[data-tp-col]');
  // Sem a chave: explica o que falta.
  await page.locator('#fleet-tracker-km-open').click();const dlg=page.locator('#fleet-tracker-km');
  await dlg.getByText('STRATEGIA_API_HASH').waitFor();
  await dlg.getByRole('button',{name:'Fechar'}).click();
  // Com a chave: ONIX pela placa do aparelho (sensor de hodômetro), HB20 pela placa no nome (distância total), ARGO sem rastreador, um aparelho sobrando.
  resposta={ativo:true,veiculos:[
   {id:1,nome:'ONIX PRATA',placa:'AAA1A11',grupo:'Frota',online:'online',ultima_comunicacao:'06-12-2026 08:10',sensor:{nome:'Hodômetro',valor:'11.020 km',km:11020},total_distance:900},
   {id:2,nome:'HB20 - BBB-2B22',placa:null,online:'offline',ultima_comunicacao:'05-12-2026 22:00',sensor:null,total_distance:3800.4},
   {id:3,nome:'TERA ZZZ9Z99',placa:'ZZZ9Z99',online:'online',sensor:{nome:'Odometer',valor:'5000',km:5000},total_distance:null}]};
  await page.locator('#fleet-tracker-km-open').click();await dlg.locator('tr[data-placa="AAA1A11"]').waitFor();
  const cel=async p=>dlg.locator(`tr[data-placa="${p}"] td`).allInnerTexts();
  const a=await cel('AAA1A11');assert.match(a[2],/ONIX PRATA/);assert.match(a[3],/11\.020 km[\s\S]*Hodômetro/);assert.match(a[4],/10\.350 km/);assert.match(a[5],/\+670 km/);
  assert.equal(await dlg.locator('tr[data-placa="AAA1A11"] td.trk-dif').getAttribute('class'),'num trk-dif alta');
  const b=await cel('BBB2B22');assert.match(b[2],/HB20 - BBB-2B22/);assert.match(b[3],/3\.800 km[\s\S]*distância total/);assert.match(b[5],/—/);
  const c=await cel('CCC3C33');assert.match(c[2],/Sem rastreador/);
  assert.match(await dlg.innerText(),/3 veículo\(s\) na Strategia · 2 de 3 carro\(s\)/);
  assert.match(await dlg.innerText(),/sem carro com a mesma placa[\s\S]*TERA ZZZ9Z99 · placa ZZZ9Z99 · 5\.000 km/i);
  await page.screenshot({path:path.join(root,'tests','prints','frota-rastreador.png')});
  // Erro da Strategia aparece claro.
  await dlg.getByRole('button',{name:'Fechar'}).click();await page.unroute('https://qa.test/api/strategia-teste');
  await page.route('https://qa.test/api/strategia-teste',r=>r.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'A chave da Strategia (STRATEGIA_API_HASH) está errada ou venceu.'})}));
  await page.locator('#fleet-tracker-km-open').click();await dlg.getByText('está errada ou venceu').waitFor();
  assert.deepEqual(erros,[]);console.log('browser ok: KM do rastreador (Strategia)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
