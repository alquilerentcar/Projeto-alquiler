// Link de contrato no navegador: página do locatário (celular) e painel da equipe. Supabase simulado: nada sai deste computador.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const qa=path.join(root,'tmp','qa');fs.mkdirSync(qa,{recursive:true});const T='a'.repeat(64);
const mock=`const op=(id,entrada,parcela,parcelas,ultima)=>({id,entrada,parcela,parcelas,ultima});
const A=[op('integral',2500,0,0,0),op('o500',500,65,31,50),op('o750',750,35,50,35),op('o1000',1000,25,60,25)],B=[op('integral',5000,0,0,0),op('o1500',1500,25,140,25)];
const carros=[{id:'c1',placa:'GOL1A11',modelo:'GOL 1.0L MC4',ano:2021,diaria:145,caucao:2500,opcoes:A},{id:'c2',placa:'POL1A12',modelo:'POLO TRACK MA',ano:2025,diaria:145,caucao:2500,opcoes:A},{id:'c3',placa:'TER1A13',modelo:'TERA MPI',ano:2026,diaria:210,caucao:5000,opcoes:B}];
const base={empresa:'ALQUILER RENT A CAR',whatsapp:'92981112222',nome:'MARIA',prazo_dias:180};const q=new URLSearchParams(location.search);
const aberto=()=>({...base,situacao:'aberto',reserva_perdida:q.has('perdida'),carros:q.has('vazio')?[]:carros});let atual=aberto();
export function createClient(){const w=window;w.chamadas=[];return {rpc:async(n,a)=>{w.chamadas.push({n,a});
 if(n==='contrato_publico_abrir')return {data:a.p_token==='${T}'?atual:{situacao:'invalido'},error:null};
 if(n==='contrato_publico_reservar'){if(q.has('perdeu'))return {data:null,error:{message:'Este carro acabou de ser reservado. Escolha outro.'}};const c=carros.find(x=>x.id===a.p_carro);atual={...base,situacao:'reservado',pode_trocar:true,reservado_ate:'2027-01-05T01:30:00Z',carro:c,diaria:c.diaria,caucao:c.caucao,opcao:c.opcoes.find(o=>o.id===a.p_opcao)};return {data:atual,error:null};}
 if(n==='contrato_publico_trocar'){atual=aberto();return {data:atual,error:null};}
 if(n==='contrato_publico_desistir')return {data:{situacao:'desistiu'},error:null};
 if(n==='contrato_link_criar')return {data:{id:'k9',token:'${T}'},error:null};
 if(n==='contrato_carros_listar')return {data:[{id:'a',placa:'GOL1A11',modelo:'GOL',ano:2021,no_link:true,livre:true},{id:'b',placa:'TER1A13',modelo:'TERA',ano:2026,no_link:true,livre:false,motivo:'Locação ativa'},{id:'c',placa:'POL1A12',modelo:'POLO',ano:2025,no_link:false,livre:true}],error:null};
 if(n==='contrato_link_confirmar')return {data:'loc-1',error:null};
 if(n==='contrato_links_listar')return {data:[{id:'k1',nome:'MARIA DE SOUZA',telefone:'92993334444',situacao:'reservado',reservado_ate:'2027-01-05T01:30:00Z',placa:'GOL1A11',carro:'VW GOL 1.0L MC4 2021 PRETA',diaria:145,caucao:2500,entrada:500,parcela:65,parcelas:31,ultima:50,prazo_dias:180},{id:'k2',nome:'PEDRO LIMA',telefone:null,situacao:'reserva_vencida',reservado_ate:'2026-12-27T18:00:00Z',placa:'TER1A13',carro:'VW TERA',diaria:210,caucao:5000,entrada:1500,parcela:25,parcelas:140,ultima:25,prazo_dias:90},{id:'k3',nome:'ANA',situacao:'aberto',prazo_dias:90}],error:null};
 return {data:null,error:null};}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const nova=async(viewport={width:390,height:844})=>{const page=await(await browser.newContext({viewport})).newPage();page.erros=[];page.on('pageerror',e=>page.erros.push(e.message));
   await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:mock}));
   await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname.slice(1),arq=path.join(root,f==='contrato-link'?'contrato-link.html':f);
    if(f==='equipe')return route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/ui-theme.css"></head><body class="interface-v2"><main style="padding:24px"><div class="topbar"><h1>Locações</h1><button id="nova" class="btn btn-primary">Nova locação</button></div><section class="panel cadastro-convites" id="host"></section></main><script type="module">import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';import {montarLinksContrato} from '/contrato-links.mjs';const supabase=createClient(),company={id:'e1',nome_fantasia:'ALQUILER RENT A CAR'},notify=()=>{};window.links=montarLinksContrato({supabase,company,host:document.querySelector('#host'),notify,botaoHost:document.querySelector('#nova'),clientes:()=>[{id:'cli1',nome_completo:'MARIA DE SOUZA',situacao:'Ativo',contato_1_numero:'92993334444'},{id:'cli2',nome_completo:'JOSÉ INATIVO',situacao:'Inativo'},{id:'cli3',nome_completo:'PEDRO LIMA',situacao:'Ativo'}],abrirVistoria:i=>{window.aberta=i;}});</script></body></html>`});
    if(fs.existsSync(arq)&&fs.statSync(arq).isFile())return route.fulfill({contentType:/\.css$/.test(arq)?'text/css':/\.html$/.test(arq)?'text/html':'text/javascript',body:fs.readFileSync(arq)});return route.fulfill({status:404,body:''});});return page;};
  const url=(b='')=>'https://qa.test/contrato-link'+b+'#c='+T;
  let page=await nova();await page.goto('https://qa.test/contrato-link#c=x');await page.getByText('Link incompleto').waitFor();
  page=await nova();await page.goto('https://qa.test/contrato-link#c='+'b'.repeat(64));await page.getByText('Link inválido').waitFor();
  page=await nova();await page.goto(url('?vazio'));await page.getByText('Nenhum carro livre agora').waitFor();
  page=await nova();await page.goto(url('?perdida'));await page.getByText('Sua reserva passou de 8 horas').waitFor();

  // Escolha completa no celular.
  page=await nova();await page.goto(url());await page.getByText('Olá, MARIA!').waitFor();const enviar=page.locator('button[type=submit]');assert.equal(await enviar.isDisabled(),true);
  assert.deepEqual((await page.locator('#cl-carros .cl-item').allInnerTexts()).map(t=>t.trim().replace(/\s*\n\s*/g,' | ')),['GOL 1.0L MC4 | 2021 · Placa GOL1A11','POLO TRACK MA | 2025 · Placa POL1A12','TERA MPI | 2026 · Placa TER1A13'],'só modelo, ano e placa');await page.screenshot({path:path.join(qa,'contrato-link-carros.png'),fullPage:true});
  await page.getByText('GOL 1.0L MC4').click();assert.equal(await enviar.isDisabled(),true,'falta a caução');
  const opcoes=await page.locator('#cl-opcoes').innerText();assert.match(opcoes,/Caução integral de R\$ 2\.500,00/);assert.match(opcoes,/31 parcelas diárias: 30 de R\$ 65,00 e a última de R\$ 50,00/);assert.match(opcoes,/R\$ 210,00[\s\S]*R\$ 180,00[\s\S]*R\$ 170,00/);
  await page.getByText('Entrada de R$ 500,00').click();assert.match(await page.locator('#cl-resumo').innerText(),/180 dias/);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.cl-item')].every(i=>i.getBoundingClientRect().right<=document.querySelector('.cl-lista').parentElement.getBoundingClientRect().right+1&&i.scrollWidth<=i.clientWidth+1)),'opções cabem na tela');
  await page.waitForTimeout(400);
  await page.screenshot({path:path.join(qa,'contrato-link.png'),fullPage:true});
  // Mudar de carro apaga a caução escolhida.
  await page.getByText('TERA MPI').click();assert.equal(await enviar.isDisabled(),true);assert.match(await page.locator('#cl-opcoes').innerText(),/Entrada de R\$ 1\.500,00[\s\S]*140 parcelas diárias de R\$ 25,00/);
  await page.getByText('Entrada de R$ 1.500,00').click();await enviar.click();await page.getByText('Carro reservado').waitFor();
  assert.match(await page.locator('#cl-reserva').innerText(),/antes de 04\/01 às 21:30/);
  assert.deepEqual((await page.evaluate(()=>window.chamadas)).find(c=>c.n==='contrato_publico_reservar').a,{p_token:T,p_carro:'c3',p_opcao:'o1500',p_diaria:210,p_caucao:5000});
  assert.match(decodeURIComponent(await page.locator('a.cp-whatsapp').getAttribute('href')),/^https:\/\/wa\.me\/5592981112222\?text=Olá! Reservei o TERA MPI, placa TER1A13,/);
  await page.screenshot({path:path.join(qa,'contrato-link-reservado.png'),fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'sem rolagem lateral');
  const t=page.locator('.cl-trocar').first();await t.click();assert.equal(await page.locator('#cl-reserva').isVisible(),true,'pede confirmação');await t.click();await page.locator('#cl-form').waitFor();assert.deepEqual(page.erros,[]);
  // Desistir pede confirmação e termina o link.
  await page.getByText('GOL 1.0L MC4').click();await page.getByText('Caução integral').click();await enviar.click();const d=page.locator('.cl-desistir');await d.click();assert.equal(await page.locator('#cl-reserva').isVisible(),true);await d.click();await page.getByText('Reserva cancelada').waitFor();assert.deepEqual(page.erros,[]);
  // Outro cliente reservou primeiro.
  page=await nova();await page.goto(url('?perdeu'));await page.getByText('GOL 1.0L MC4').click();await page.getByText('Caução integral').click();await page.locator('button[type=submit]').click();await page.getByText('acabou de ser reservado').waitFor();assert.equal(await page.locator('#cl-passo-caucao').isVisible(),false,'escolhe de novo');

  // Equipe.
  page=await nova({width:1280,height:800});page.on('dialog',d=>{page.pergunta=d.message();d.accept();});await page.goto('https://qa.test/equipe');await page.getByText('Reservas pelo link de contrato').waitFor();
  const h=await page.locator('#host').innerText();assert.match(h,/1 carro\(s\) reservado/);assert.match(h,/Reservado até 04\/01 às 21:30/);assert.match(h,/carro liberado/);assert.match(h,/ainda não escolheu/);
  await page.screenshot({path:path.join(qa,'contrato-links-equipe.png')});
  await page.getByRole('button',{name:'Fazer vistoria'}).first().click();await page.waitForFunction(()=>window.aberta==='loc-1');assert.match(page.pergunta,/R\$ 500,00 de MARIA DE SOUZA/);
  await page.locator('#contrato-carros-button').click();await page.getByText('2 marcado(s) · 1 aparecendo').waitFor();await page.getByLabel(/POL1A12/).check();await page.getByText('3 marcado(s) · 2 aparecendo').waitFor();assert.deepEqual((await page.evaluate(()=>window.chamadas)).find(c=>c.n==='contrato_carro_marcar').a,{p_empresa:'e1',p_carro:'c',p_no_link:true});await page.screenshot({path:path.join(qa,'contrato-carros-do-link.png')});await page.getByRole('button',{name:'Fechar'}).click();
  await page.locator('#contrato-link-button').click();const gera=page.getByRole('button',{name:'Gerar link de contrato'});await gera.click();await page.getByText('Escolha o locatário.').waitFor();
  assert.deepEqual(await page.getByLabel('Locatário',{exact:true}).locator('option').allInnerTexts(),['Selecione','MARIA DE SOUZA','PEDRO LIMA'],'só ativos');await page.getByLabel('Buscar locatário').fill('maria');await page.getByRole('button',{name:'Gerar link de contrato'}).click();await page.getByText('Link criado').waitFor();
  assert.equal((await page.evaluate(()=>window.chamadas)).find(c=>c.n==='contrato_link_criar').a.p_dias,90,'padrão de 90 dias');assert.equal((await page.evaluate(()=>window.chamadas)).find(c=>c.n==='contrato_link_criar').a.p_cliente,'cli1');
  assert.equal(await page.getByLabel('Link de contrato',{exact:true}).inputValue(),'https://qa.test/contrato-link#c='+T);assert.match(decodeURIComponent(await page.getByText('Enviar no WhatsApp').getAttribute('href')),/5592993334444\?text=Olá, MARIA!/);
  await page.screenshot({path:path.join(qa,'contrato-link-gerar.png')});assert.deepEqual(page.erros,[]);
  console.log('PASS browser: link de contrato (escolha, contas, reserva, troca, disputa, aviso no WhatsApp e painel da equipe).');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
