// Cadastro do locatário e demais telas: CPF com dígitos errados mostra alerta vermelho, mas não bloqueia o formulário.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);if(f==='t')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><body>
   <form id="loc"><div class="dialog-body"><label>CPF<input name="cpf"></label><input name="nome_completo"><input name="contato_1_responsavel"><input name="contato_1_numero"><input name="email"><label><input name="cep"></label><input name="endereco"><input name="bairro"><input name="cidade"><input name="uf"></div></form>
   <form id="forn"><label>CPF<input name="cpf"></label></form>
   <script type="module">import {bindClientFields} from '/cadastro-fields.mjs';import {iniciarCadastros} from '/cadastro-ajuda.mjs';bindClientFields(document.querySelector('#loc'));iniciarCadastros();window.pronto=true;</script>`});
   const arq=path.join(root,f);return fs.existsSync(arq)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(arq)}):r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/t');await page.waitForFunction(()=>window.pronto);
  const loc=page.locator('#loc [name=cpf]');await loc.fill('12345678901');await loc.blur();
  assert.match(await page.locator('#loc .cpf-alerta').innerText(),/CPF inválido/);assert.equal(await loc.inputValue(),'123.456.789-01');
  assert.equal(await page.evaluate(()=>document.querySelector('#loc').checkValidity()),true,'não bloqueia');
  await loc.fill('52998224725');await loc.blur();assert.equal(await page.locator('#loc .cpf-alerta').isHidden(),true,'some com CPF certo');
  const forn=page.locator('#forn [name=cpf]');await forn.fill('11122233300');await forn.blur();
  assert.match(await page.locator('#forn').innerText(),/CPF inválido/);assert.equal(await page.evaluate(()=>document.querySelector('#forn').checkValidity()),true,'não bloqueia nas outras telas');
  assert.deepEqual(erros,[]);console.log('PASS browser: CPF errado mostra alerta e não bloqueia (locatário e outras telas).');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
