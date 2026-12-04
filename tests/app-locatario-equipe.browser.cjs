// Locatários → App do locatário: lista, busca, quem falta dado não pode ser liberado, liberar e bloquear.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);if(f==='t')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><body><button id="novo">Novo</button><div id="aviso"></div>
   <script type="module">import {montarAppLocatario} from '/app-locatario-equipe.mjs';
   const itens=[{cliente_id:'c1',nome:'ANA MARIA',placas:'ABC1D23',liberado:false,vinculado:false,faltando:[]},{cliente_id:'c2',nome:'BRUNO SEM DATA',placas:'XYZ9K88',liberado:false,vinculado:false,faltando:['data de nascimento']}];
   window.chamadas=[];const supabase={rpc:async(n,a)=>{window.chamadas.push({n,a});if(n==='app_locatarios_lista')return {data:JSON.parse(JSON.stringify(itens)),error:null};
    if(n==='app_locatario_liberar'){const x=itens.find(i=>i.cliente_id===a.p_cliente);x.liberado=a.p_liberado;if(a.p_liberado)x.senha_criada_em=null;return {data:{liberado:a.p_liberado},error:null};}}};
   montarAppLocatario({supabase,company:{id:'e1'},botaoHost:document.querySelector('#novo'),notify:(m)=>{document.querySelector('#aviso').textContent=m;}});window.pronto=true;</script>`});
   const arq=path.join(root,f);return fs.existsSync(arq)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(arq)}):r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/t');await page.waitForFunction(()=>window.pronto);
  await page.getByRole('button',{name:'📱 App do locatário'}).click();const dlg=page.locator('dialog.app-loc-dialog');await dlg.getByText('ANA MARIA').waitFor();
  assert.match(await dlg.innerText(),/BRUNO SEM DATA[\s\S]*Falta no cadastro: data de nascimento/);
  const itemB=dlg.locator('.app-loc-item',{hasText:'BRUNO'});assert.equal(await itemB.getByRole('button').isDisabled(),true,'sem nascimento não libera');
  await dlg.getByLabel('Buscar locatário').fill('abc1');assert.equal(await dlg.locator('.app-loc-item').count(),1,'busca por placa');await dlg.getByLabel('Buscar locatário').fill('');
  await dlg.locator('.app-loc-item',{hasText:'ANA'}).getByRole('button',{name:'Liberar no app'}).click();
  await dlg.locator('.app-loc-item.liberado',{hasText:'ANA'}).waitFor();assert.match(await dlg.locator('.app-loc-item',{hasText:'ANA'}).innerText(),/Liberado · ainda não fez o primeiro acesso/);
  assert.match(await page.locator('#aviso').innerText(),/CPF \+ data de nascimento/);
  await dlg.locator('.app-loc-item',{hasText:'ANA'}).getByRole('button',{name:'Bloquear'}).click();await dlg.locator('.app-loc-item:not(.liberado)',{hasText:'ANA'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.chamadas.filter(c=>c.n==='app_locatario_liberar').map(c=>c.a.p_liberado)),[true,false]);
  assert.deepEqual(erros,[]);console.log('PASS browser: App do locatário na equipe — lista, busca, falta de dados bloqueia, liberar e bloquear.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
