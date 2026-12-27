// Menu de ações à direita nas tabelas: os botões da coluna de ações saem da linha e vão para um menu lateral,
// que só libera com uma linha escolhida (clique numa célula). O clique no menu aciona o botão original da linha.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/ui-plus.css"></head>
<body class="interface-v2"><main class="main"><h1>Manutenções teste</h1><section class="panel">
<div class="table-scroll"><table id="t1"><thead><tr><th>Nº</th><th>Veículo</th><th>Situação</th><th>Total</th><th>Ações</th></tr></thead><tbody></tbody></table></div>
<div class="table-scroll"><table id="t2"><thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td><td>4</td></tr></tbody></table></div>
</section></main>
<script type="module">
window.log=[];
const dados=[['#32','QZA3C46 · Gol','Aberta','7.766,00'],['#31','QZZ7H18 · Gol','Concluída','1.240,00']];window.muitas=()=>window.desenhar(Array.from({length:60},(_,i)=>['#'+(100-i),'AAA'+i+' · Gol','Aberta',String(i)]));
window.desenhar=lista=>{const tb=document.querySelector('#t1 tbody');tb.replaceChildren();for(const l of lista){const tr=document.createElement('tr');for(const v of l){const td=document.createElement('td');td.textContent=v;tr.append(td);}
 const a=document.createElement('td');a.className='table-actions';
 const b1=document.createElement('button');b1.textContent='Orçamento';b1.onclick=()=>window.log.push('orcamento '+l[0]);
 const b2=document.createElement('a');b2.textContent='Lançar peça';b2.href='#peca-'+l[0].slice(1);b2.onclick=e=>{e.preventDefault();window.log.push('peca '+l[0]);};
 const st=document.createElement('select');for(const [v,t] of [['','Mudar situação…'],['concluida','Concluir'],['cancelada','Cancelar']]){const o=document.createElement('option');o.value=v;o.textContent=t;st.append(o);}st.onchange=()=>window.log.push('situacao '+l[0]+' '+st.value);
 a.append(b1,b2,st);tr.append(a);tb.append(tr);}};
window.desenhar(dados);
const m=await import('/ui-plus.mjs');m.iniciar();window.pronto=true;
</script></body></html>`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  const page=await (await browser.newContext({viewport:{width:1280,height:800}})).newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname.slice(1);
   if(f==='')return route.fulfill({contentType:'text/html',body:html});
   if(fs.existsSync(path.join(root,f))&&!f.includes('..'))return route.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(path.join(root,f),'utf8')});
   return route.fulfill({status:404,body:''});});
  await page.route('**/api/**',r=>r.fulfill({json:{}}));
  await page.goto('https://qa.test/');await page.waitForFunction(()=>window.pronto&&document.querySelector('#t1[data-tp-auto]'));
  const aside=page.locator('.tp-acoes:visible');
  assert.equal(await aside.count(),1,'só um menu de ações aparece');assert.ok(await aside.isVisible(),'menu visível quando a tabela tem ações');
  assert.equal(await page.locator('.tp-acoes').count(),2,'cada tabela melhorada tem a sua barra');
  const box=await aside.boundingBox(),tab=await page.locator('#t1').boundingBox();assert.ok(box.x>=tab.x+tab.width-2,'menu fica à direita da tabela');assert.ok(Math.abs(box.x+box.width-1280)<=1&&Math.abs(box.height-800)<=1,'menu do alto ao fim da tela, colado na direita');
  assert.equal(await page.locator('#t1 td.table-actions').first().isVisible(),false,'coluna de ações sai da linha');
  const botoes=aside.locator('button');assert.deepEqual(await botoes.allInnerTexts(),['Ver','Copiar linha','Orçamento','Lançar peça','Concluir','Cancelar']);
  for(let i=0;i<6;i++)assert.equal(await botoes.nth(i).isDisabled(),true,'sem linha escolhida, tudo bloqueado');
  // Escolhe uma célula: libera.
  await page.locator('#t1 tbody tr:nth-child(1) td:nth-child(2)').click();
  for(let i=0;i<6;i++)assert.equal(await botoes.nth(i).isDisabled(),false,'com linha escolhida, libera');
  assert.match(await page.locator('.tp-acoes:visible .tp-acoes-sel').innerText(),/#32 · QZA3C46/);
  assert.equal(await page.locator('#t1 tr.tp-linha-sel').count(),1);
  // Cada botão aciona o original daquela linha.
  await botoes.nth(2).click();await botoes.nth(3).click();await botoes.nth(4).click();
  assert.deepEqual(await page.evaluate(()=>window.log),['orcamento #32','peca #32','situacao #32 concluida']);
  // "Ver" mostra todos os dados da linha.
  await aside.getByRole('button',{name:'Ver',exact:true}).click();const ver=page.locator('#tp-ver[open]');await ver.waitFor();
  assert.match(await ver.innerText(),/Veículo[\s\S]*QZA3C46 · Gol/);await ver.getByRole('button',{name:'Fechar'}).click();
  // Outra linha.
  await page.locator('#t1 tbody tr:nth-child(2) td:nth-child(1)').click();await aside.locator('button',{hasText:'Orçamento'}).click();
  assert.equal((await page.evaluate(()=>window.log)).pop(),'orcamento #31');
  // Tabela comprida: a página e a tabela rolam, e o menu fica parado do alto ao fim da tela.
  await page.evaluate(()=>window.muitas());await page.waitForTimeout(300);await page.locator('#t1 tbody tr:nth-child(3) td:nth-child(2)').click();
  const antes=await aside.boundingBox();await page.evaluate(()=>{window.scrollTo(0,99999);document.querySelector('#t1').closest('.table-scroll').scrollTop=600;});await page.waitForTimeout(150);
  const depois=await aside.boundingBox();assert.equal(depois.y,antes.y,'o menu não se mexe');assert.ok(Math.abs(depois.height-800)<=1);
  await page.evaluate(()=>window.desenhar([['#32','QZA3C46 · Gol','Aberta','7,00'],['#31','QZZ7H18 · Gol','Concluída','1,00']]));await page.waitForTimeout(300);await page.locator('#t1 tbody tr:nth-child(1) td:nth-child(2)').click();
  // Tabela sem botões também ganha a barra, com Ver e Copiar linha; a barra acompanha a tabela escolhida.
  await page.locator('#t2 tbody td').first().click();assert.deepEqual(await aside.locator('button').allInnerTexts(),['Ver','Copiar linha']);
  assert.equal(await page.locator('#t1 tr.tp-linha-sel').count(),0,'a escolha da outra tabela é limpa');
  assert.equal(await page.locator('#t1 tbody td.table-actions button:visible').count(),0,'a tabela que não está com a barra também não mostra botões na linha');
  await page.locator('#t1 tbody tr:nth-child(1) td:nth-child(2)').click();assert.equal((await aside.locator('button').allInnerTexts()).length,6);
  // Esc tira a escolha.
  await page.keyboard.press('Escape');for(let i=0;i<6;i++)assert.equal(await botoes.nth(i).isDisabled(),true,'Esc bloqueia de novo');
  // A tela redesenha: a escolha some e o menu continua.
  await page.locator('#t1 tbody tr:nth-child(1) td:nth-child(2)').click();
  await page.evaluate(()=>window.desenhar([['#40','AAA1A11 · Ka','Aberta','10,00']]));await page.waitForTimeout(300);
  assert.equal(await botoes.nth(0).isDisabled(),true,'linha sumiu, bloqueia');assert.equal(await aside.isVisible(),true);
  // Primeira tabela vazia: a barra passa a ser a da outra tabela (Ver e Copiar linha).
  await page.evaluate(()=>window.desenhar([]));await page.waitForTimeout(700);assert.deepEqual(await aside.locator('button').allInnerTexts(),['Ver','Copiar linha']);
  assert.deepEqual(erros,[],'sem erros na página');
  console.log('browser ok: menu de ações à direita nas tabelas');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
