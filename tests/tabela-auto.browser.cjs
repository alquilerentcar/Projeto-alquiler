// Padrão automático nas tabelas que as telas já montam (ui-plus + tabela-padrao): ordenar, ver a célula, colunas, planilha,
// duplo clique no botão Editar, ordem mantida quando a tela redesenha. Tabelas com campos ou dentro de janelas ficam como estão.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const qa=path.join(root,'tmp','qa');fs.mkdirSync(qa,{recursive:true});
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/ui-plus.css"></head>
<body class="interface-v2"><main class="main"><h1>Contas teste</h1><section class="panel">
<div class="table-scroll"><table id="t1"><thead><tr><th>CLIENTE</th><th>VENCIMENTO</th><th>VALOR</th><th>SITUAÇÃO</th><th class="actions-head">AÇÕES</th></tr></thead><tbody></tbody></table></div>
<div class="table-scroll"><table id="t2"><thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead><tbody><tr><td>x</td><td>y</td><td><input value="1"></td><td>z</td></tr></tbody></table></div>
<div class="table-scroll"><table id="t3"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table></div>
</section><dialog id="d"><div class="table-scroll"><table id="t4"><thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td><td>4</td></tr></tbody></table></div></dialog></main>
<script type="module">
window.editados=[];
const linhas=[['MARIA','10/12/2026','R$ 1.250,00','Pendente'],['ANA','02/11/2026','R$ 80,00','Pago'],['JOÃO VICTOR','25/11/2026','R$ 345,50','Atrasado']];
window.desenhar=lista=>{const tb=document.querySelector('#t1 tbody');tb.replaceChildren();for(const l of lista){const tr=document.createElement('tr');for(const v of l){const td=document.createElement('td');td.textContent=v;tr.append(td);}
 const a=document.createElement('td'),b=document.createElement('button');b.textContent='Editar';b.onclick=()=>window.editados.push(l[0]);a.append(b);tr.append(a);tb.append(tr);}};
window.desenhar(linhas);
const m=await import('/ui-plus.mjs');m.iniciar();window.pronto=true;
</script></body></html>`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true}),page=await context.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname.slice(1);
   if(f==='')return route.fulfill({contentType:'text/html',body:html});
   if(fs.existsSync(path.join(root,f))&&!f.includes('..'))return route.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(path.join(root,f),'utf8')});
   return route.fulfill({status:404,body:''});});
  await page.route('**/api/**',r=>r.fulfill({json:{}}));
  await page.goto('https://qa.test/');await page.waitForFunction(()=>window.pronto&&document.querySelector('#t1[data-tp-auto]'));
  assert.equal(await page.locator('.tp-barra-auto').count(),1,'só a tabela de contas ganhou a barra');
  for(const id of ['#t2','#t3','#t4'])assert.equal(await page.locator(id+'[data-tp-auto]').count(),0,id+' fica como está');
  assert.equal(await page.locator('.tp-contagem').innerText(),'3 linhas');
  const col=async i=>page.locator(`#t1 tbody tr td:nth-child(${i})`).allInnerTexts();
  // Ordenar por valor (número) e por vencimento (data).
  await page.locator('#t1 .tp-ordenar',{hasText:'VALOR'}).click();assert.deepEqual(await col(1),['ANA','JOÃO VICTOR','MARIA'],'valor do menor para o maior');
  await page.locator('#t1 .tp-ordenar',{hasText:'VALOR'}).click();assert.deepEqual(await col(1),['MARIA','JOÃO VICTOR','ANA'],'valor do maior para o menor');
  await page.locator('#t1 .tp-ordenar',{hasText:'VENCIMENTO'}).click();assert.deepEqual(await col(1),['ANA','JOÃO VICTOR','MARIA'],'data em ordem');
  // A tela redesenha: a ordem escolhida continua.
  await page.evaluate(()=>window.desenhar([['ZECA','01/01/2027','R$ 10,00','Pendente'],['BIA','15/10/2026','R$ 20,00','Pago']]));await page.waitForTimeout(150);
  assert.deepEqual(await col(1),['BIA','ZECA'],'ordem mantida depois de redesenhar');assert.equal(await page.locator('.tp-contagem').innerText(),'2 linhas');
  await page.evaluate(()=>window.desenhar([['MARIA','10/12/2026','R$ 1.250,00','Pendente'],['ANA','02/11/2026','R$ 80,00','Pago'],['JOÃO VICTOR','25/11/2026','R$ 345,50','Atrasado']]));await page.waitForTimeout(150);
  // Clicar na célula mostra o conteúdo; setas andam.
  await page.locator('#t1 td',{hasText:'R$ 345,50'}).click();assert.match(await page.locator('.tp-celula').innerText(),/VALOR\s*R\$ 345,50/);
  await page.keyboard.press('ArrowRight');assert.match(await page.locator('.tp-celula').innerText(),/SITUAÇÃO\s*Atrasado/);
  // Colunas: esconder SITUAÇÃO.
  await page.locator('.tp-btn',{hasText:'Colunas'}).click();await page.locator('.tp-colunas label',{hasText:'SITUAÇÃO'}).locator('input').uncheck();
  assert.equal(await page.locator('#t1 thead th:nth-child(4)').isVisible(),false,'coluna escondida');
  await page.screenshot({path:path.join(qa,'tabela-automatica.png')});
  // Planilha só com as colunas que aparecem (sem Ações).
  await page.keyboard.press('Escape');const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('.tp-btn',{hasText:'Baixar planilha'}).click()]);
  assert.equal(dl.suggestedFilename(),'contas-teste.csv');const csv=fs.readFileSync(await dl.path(),'utf8').replace(/^\ufeff/,'').split('\r\n');
  assert.equal(csv[0],'CLIENTE;VENCIMENTO;VALOR');assert.equal(csv[1],'ANA;02/11/2026;R$ 80,00');
  // Duplo clique usa o botão Editar da linha.
  await page.locator('#t1 td',{hasText:'MARIA'}).dblclick();assert.deepEqual(await page.evaluate(()=>window.editados),['MARIA']);
  // A escolha fica guardada: recarregar mantém a ordem e a coluna escondida.
  await page.reload();await page.waitForFunction(()=>window.pronto&&document.querySelector('#t1[data-tp-auto]'));await page.waitForTimeout(150);
  assert.deepEqual(await col(1),['ANA','JOÃO VICTOR','MARIA']);assert.equal(await page.locator('#t1 thead th:nth-child(4)').isVisible(),false);
  // Celular: continua tabela, sem rolagem lateral da página.
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'sem rolagem lateral');
  assert.deepEqual(erros,[]);
  console.log('PASS browser: padrão automático nas tabelas (ordem por número e data, mantida ao redesenhar e ao recarregar, célula, colunas, planilha, duplo clique; tabelas com campos, pequenas ou em janelas ficam como estão).');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
