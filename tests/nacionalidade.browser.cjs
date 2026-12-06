// Nacionalidade no cadastro: lista (brasileiro, venezuelano, americano…) + "Outra" para digitar; editar cliente acompanha a lista.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);if(f==='t')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><body>
   <form id="pub"><label>Nacionalidade<input name="nacionalidade" maxlength="40" value="brasileiro(a)"></label></form>
   <form id="equipe"><label>Nacionalidade<input name="nacionalidade"></label></form>
   <script type="module">import {montarNacionalidade,opcaoDe} from '/nacionalidade.mjs';window.opcaoDe=opcaoDe;
   montarNacionalidade(document.querySelector('#pub').elements.nacionalidade,{padrao:'brasileiro(a)'});montarNacionalidade(document.querySelector('#equipe').elements.nacionalidade);window.pronto=1;</script>`});
   if(f==='nacionalidade.mjs')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+'/'+f,'utf8')});return r.fulfill({body:''});});
  await page.goto('https://qa.test/t');await page.waitForFunction(()=>window.pronto);
  const pub=page.locator('#pub'),eq=page.locator('#equipe');const val=f=>page.evaluate(s=>document.querySelector(s).elements.nacionalidade.value,f);
  assert.equal(await pub.locator('select').inputValue(),'brasileiro(a)','link já vem com brasileiro');assert.equal(await pub.locator('input').isHidden(),true);
  await pub.locator('select').selectOption({label:'Americano(a)'});assert.equal(await val('#pub'),'americano(a)');
  await pub.locator('select').selectOption({label:'Venezuelano(a)'});assert.equal(await val('#pub'),'venezuelano(a)');
  await pub.locator('select').selectOption({label:'Outra (digitar)'});assert.equal(await pub.locator('input').isVisible(),true);await pub.locator('input').fill('japonês');assert.equal(await val('#pub'),'japonês');
  // Cadastro da equipe: vazio fica "Selecione"; abrir cliente com "BRASILEIRA" mostra Brasileiro(a); texto desconhecido cai em Outra.
  assert.equal(await eq.locator('select').inputValue(),'');
  await page.evaluate(()=>{document.querySelector('#equipe').elements.nacionalidade.value='BRASILEIRA';});assert.equal(await eq.locator('select').inputValue(),'brasileiro(a)');
  await page.evaluate(()=>{document.querySelector('#equipe').elements.nacionalidade.value='Norueguês';});assert.equal(await eq.locator('select').inputValue(),'__outra__');assert.equal(await eq.locator('input').inputValue(),'Norueguês');
  await page.evaluate(()=>document.querySelector('#equipe').reset());await page.waitForTimeout(20);assert.equal(await eq.locator('select').inputValue(),'');
  await page.evaluate(()=>document.querySelector('#pub').reset());await page.waitForTimeout(20);assert.equal(await pub.locator('select').inputValue(),'brasileiro(a)');
  assert.deepEqual(await page.evaluate(()=>['brasileiro','Brasileira','americana','PORTUGUESA','espanhola','guianense','xyz',''].map(window.opcaoDe)),['brasileiro(a)','brasileiro(a)','americano(a)','português(a)','espanhol(a)','guianense',null,'']);
  assert.deepEqual(erros,[]);console.log('browser ok: nacionalidade no cadastro (lista + outra)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
