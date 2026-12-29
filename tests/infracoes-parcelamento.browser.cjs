// Parcelar infrações: marcar, ver a prévia, criar as parcelas e desfazer (dados fictícios).
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:{})});
 try{const page=await browser.newPage({viewport:{width:1280,height:800}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);if(f==='t')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/ui-theme.css"><link rel="stylesheet" href="/ui-plus.css"><link rel="stylesheet" href="/revisoes.css"><link rel="stylesheet" href="/infracoes.css"><body class="interface-v2"><main class="main" id="h"></main>'});
   const a=path.join(root,f);return fs.existsSync(a)?r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(a)}):r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/t');
  await page.evaluate(async()=>{const {mountInfracoes}=await import('/infracoes.mjs');window.chamadas=[];window.admin=true;
   const base={local:'AV. TESTE',hora_informada:true,modelo:'GOL',carro_id:'c1',placa:'AAA1A11'};
   const mk=(id,auto,valor,cli,sit,extra={})=>({...base,id,auto,ocorrida_em:'2026-01-11T15:30:00Z',valor,cliente_id:cli?'k'+cli:null,cliente:cli?'Cliente '+cli:null,situacao:sit,...extra});
   window.lista=[mk('1','MR001',293.47,1,'aberta'),mk('2','MR002',130.16,1,'vencida'),mk('3','MR003',50,2,'aberta'),mk('4','MR004',70,1,'paga'),mk('5','MR005',90,1,'parcelada',{debito_id:'d1',pago_parcelamento:0}),mk('6','MR006',60,1,'parcelada',{debito_id:'d2',pago_parcelamento:20}),mk('7','MR007',40,null,'aberta')];
   const db={rpc:async(n,a)=>{chamadas.push([n,a]);if(n==='infracoes_painel')return {data:{infracoes:lista,carros:[{id:'c1',placa:'AAA1A11',modelo:'GOL'}],clientes:[{id:'k1',nome:'Cliente 1'},{id:'k2',nome:'Cliente 2'}],admin}};return {data:'ok'};}};
   await mountInfracoes({db,company:{id:'e'},host:document.querySelector('#h'),toast:t=>{window.ultimoAviso=t;}});});
  await page.getByRole('button',{name:'Lista completa'}).click();
  const box=n=>page.getByLabel('Marcar auto '+n+' para parcelar');
  // só pendentes têm caixa de marcar
  assert.equal(await box('MR001').count(),1);assert.equal(await box('MR004').count(),0);assert.equal(await box('MR005').count(),0);
  assert.equal(await page.locator('.inf-barra').isVisible(),false);
  // dois locatários diferentes: avisa e não deixa parcelar
  await box('MR001').check();await box('MR003').check();assert.match(await page.locator('.inf-barra').innerText(),/2 infrações marcadas · R\$\s343,47[\s\S]*locatários diferentes/);assert.equal(await page.getByRole('button',{name:'Parcelar',exact:true}).isDisabled(),true);
  // sem locatário: pede para definir
  await box('MR003').uncheck();await box('MR007').check();assert.match(await page.locator('.inf-barra').innerText(),/Defina o locatário/);await box('MR007').uncheck();
  // mesmo locatário: abre o parcelamento
  await box('MR002').check();assert.match(await page.locator('.inf-barra').innerText(),/2 infrações marcadas · R\$\s423,63/);
  await page.getByRole('button',{name:'Parcelar',exact:true}).click();const dlg=page.locator('dialog');
  assert.match(await dlg.innerText(),/Parcelar infrações de Cliente 1[\s\S]*MR001[\s\S]*MR002[\s\S]*Soma das multas: R\$\s423,63/);assert.equal(await dlg.getByLabel(/Valor total a pagar/).inputValue(),'423,63');
  // sem o último vencimento ainda não dá para criar
  assert.equal(await dlg.getByRole('button',{name:'Criar parcelas'}).isDisabled(),true);
  await dlg.getByLabel('Primeiro vencimento (início)').fill('2027-01-10');await dlg.getByLabel('Último vencimento (fim)').fill('2027-01-19');await dlg.getByLabel(/Valor total a pagar/).fill('400,00');
  assert.match(await dlg.locator('.inf-previa').innerText(),/10 parcelas diárias de R\$\s40,00, de 10\/01\/2027 a 19\/01\/2027/);assert.match(await dlg.innerText(),/Desconto de R\$\s23,63/);
  await dlg.getByLabel('Periodicidade').selectOption('semanal');assert.match(await dlg.locator('.inf-previa').innerText(),/2 parcelas semanais de R\$\s200,00/);
  await dlg.getByLabel('Último vencimento (fim)').fill('2027-01-05');assert.match(await dlg.locator('.inf-previa').innerText(),/antes do primeiro/);assert.equal(await dlg.getByRole('button',{name:'Criar parcelas'}).isDisabled(),true);
  await dlg.getByLabel('Último vencimento (fim)').fill('2027-01-19');await dlg.getByLabel('Periodicidade').selectOption('diaria');
  await dlg.getByRole('button',{name:'Criar parcelas'}).click();await page.waitForFunction(()=>chamadas.some(c=>c[0]==='infracoes_parcelar'));
  const c=await page.evaluate(()=>chamadas.find(c=>c[0]==='infracoes_parcelar')[1]);
  assert.deepEqual([c.p_empresa,c.p_cliente,c.p_infracoes.sort().join(),c.p_total,c.p_inicio,c.p_fim,c.p_periodicidade],['e','k1','1,2',400,'2027-01-10','2027-01-19','diaria']);assert.match(c.p_operacao,/^[0-9a-f-]{36}$/);
  assert.match(await page.evaluate(()=>ultimoAviso),/10 parcelas criadas em Contas a receber/);assert.equal(await page.locator('.inf-barra').isVisible(),false);
  // parceladas: mostram quanto já foi pago e só desfaz quem não recebeu nada
  const t=await page.locator('#h').innerText();assert.match(t,/Parcelada/);assert.match(t,/Pago R\$\s20,00 do parcelamento/);assert.equal(await page.getByRole('button',{name:'Desfazer parcelamento'}).count(),1);
  await page.getByRole('button',{name:'Desfazer parcelamento'}).click();await page.getByRole('button',{name:'Desfazer',exact:true}).click();await page.waitForFunction(()=>chamadas.some(c=>c[0]==='infracoes_parcelamento_desfazer'));
  assert.deepEqual(await page.evaluate(()=>chamadas.find(c=>c[0]==='infracoes_parcelamento_desfazer')[1]),{p_empresa:'e',p_debito:'d1'});
  // editar uma parcelada: valor, locatário e situação travados
  await page.getByRole('button',{name:'Editar auto MR005'}).click();assert.equal(await page.locator('dialog').getByLabel('Situação').isDisabled(),true);assert.equal(await page.locator('dialog').getByLabel('Locatário').isDisabled(),true);assert.match(await page.locator('dialog').innerText(),/só mudam desfazendo o parcelamento/);await page.getByRole('button',{name:'Fechar'}).click();
  if(process.env.PRINT){await page.getByRole('button',{name:'Lista completa'}).click();await page.locator('input[aria-label^="Marcar auto MR001"]').check();await page.locator('input[aria-label^="Marcar auto MR002"]').check();await page.screenshot({path:process.env.PRINT});}
  // quem não é administrador vê a seleção mas não o botão
  await page.evaluate(async()=>{window.admin=false;const {mountInfracoes}=await import('/infracoes.mjs');await mountInfracoes({db:{rpc:async n=>({data:{infracoes:lista,carros:[{id:'c1',placa:'AAA1A11',modelo:'GOL'}],clientes:[],admin:false}})},company:{id:'e'},host:document.querySelector('#h')});});
  await page.getByRole('button',{name:'Lista completa'}).click();await page.getByLabel('Marcar auto MR001 para parcelar').check();assert.equal(await page.getByRole('button',{name:'Parcelar',exact:true}).count(),0);assert.match(await page.locator('.inf-barra').innerText(),/Só o administrador/);assert.equal(await page.getByRole('button',{name:'Desfazer parcelamento'}).count(),0);
  assert.deepEqual(erros,[]);console.log('browser ok: parcelamento de infrações');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
