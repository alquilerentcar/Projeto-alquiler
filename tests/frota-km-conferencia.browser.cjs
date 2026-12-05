// Frotas → Conferir KM da frota: digita o KM de vários carros, avisa KM menor, salva só os preenchidos e mostra erro por linha.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);if(f==='t')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><body>
   <script type="module">import {openKmConference} from '/frota-km-conferencia.mjs';
   window.chamadas=[];window.salvos=null;
   const db={rpc:async(n,a)=>{window.chamadas.push({n,a});return {data:a.p_itens.map(i=>i.carro_id==='b'?{carro_id:'b',ok:false,erro:'KM incompatível com uma leitura anterior ou posterior.'}:{carro_id:i.carro_id,ok:true,id:'k'+i.carro_id}),error:null};}};
   window.abrir=()=>openKmConference(db,{id:'emp'},[{id:'a',placa:'AAA1A11',modelo:'Onix',quem:'ANA',km:10000,data:'2026-11-01T12:00:00Z'},{id:'b',placa:'BBB2B22',modelo:'HB20',quem:'',km:null},{id:'c',placa:'CCC3C33',modelo:'Argo',quem:'CAIO',km:50000,data:'2026-11-02T12:00:00Z'}],(ok,falha)=>{window.salvos={ok,falha};});
   window.abrir();</script>`});
   if(f==='frota-km-conferencia.mjs')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+'/'+f,'utf8')});return r.fulfill({body:''});});
  await page.goto('https://qa.test/t');await page.waitForSelector('#fleet-km-conference[open]');
  const botao=page.getByRole('button',{name:'Salvar KM conferido'});assert.equal(await botao.isDisabled(),true,'nada digitado, não salva');
  await page.getByLabel('KM do painel AAA1A11').fill('10350');
  await page.getByLabel('KM do painel CCC3C33').fill('49000');
  assert.match(await page.locator('tr',{has:page.getByLabel('KM do painel CCC3C33')}).innerText(),/Menor que o último KM/);
  await page.getByLabel('KM do painel CCC3C33').fill('');
  await page.getByLabel('KM do painel BBB2B22').fill('12a34');assert.equal(await page.getByLabel('KM do painel BBB2B22').inputValue(),'1234','só números');
  assert.match(await page.locator('.km-conf-rodape').innerText(),/2 carro\(s\) para salvar/);
  await page.getByLabel('Buscar carro').fill('onix');assert.equal(await page.locator('tbody tr:visible').count(),1);await page.getByLabel('Buscar carro').fill('');
  await botao.click();await page.waitForFunction(()=>window.salvos);
  const ch=await page.evaluate(()=>window.chamadas);assert.equal(ch.length,1);assert.equal(ch[0].n,'frota_conferir_km');assert.deepEqual(ch[0].a.p_itens,[{carro_id:'a',km:'10350'},{carro_id:'b',km:'1234'}]);
  assert.ok(new Date(ch[0].a.p_leitura)<=new Date(),'data no passado');
  assert.deepEqual(await page.evaluate(()=>window.salvos),{ok:1,falha:1});
  assert.equal(await page.getByLabel('KM do painel AAA1A11').isDisabled(),true,'salvo fica travado');
  assert.match(await page.locator('tr.erro').innerText(),/incompatível/);
  assert.match(await page.locator('.erro[role=alert]').innerText(),/1 salvo\(s\). 1 com problema/);
  // Corrige o que deu erro e salva de novo: manda só o que faltou.
  await page.getByLabel('KM do painel BBB2B22').fill('1300');await botao.click();await page.waitForFunction(()=>window.chamadas.length===2);
  assert.deepEqual((await page.evaluate(()=>window.chamadas))[1].a.p_itens,[{carro_id:'b',km:'1300'}]);
  assert.deepEqual(erros,[]);console.log('browser ok: conferência do KM da frota');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
