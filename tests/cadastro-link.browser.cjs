// Link de cadastro: a página pública (preencher, anexar CNH, enviar uma vez) e a parte da empresa (gerar o link, ver o que chegou).
// Supabase simulado: nada sai deste computador.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const qa=path.join(root,'tmp','qa');fs.mkdirSync(qa,{recursive:true});
const TOKEN='a'.repeat(64),FIXO='0123456789abcdef0123',FIXO2='fedcba98765432100000',ID='11111111-1111-4111-8111-111111111111';
const supaMock=`export function createClient(){const w=window;w.chamadas=w.chamadas||[];return {
 rpc:async(n,a)=>{w.chamadas.push({n,a});
  if(n==='cadastro_publico_abrir')return {data:a.p_token==='${TOKEN}'?{situacao:'aberto',id:'${ID}',empresa:'ALQUILER RENT A CAR',nome:'JOÃO VICTOR',whatsapp:'92981112222'}:{situacao:'invalido'},error:null};
  if(n==='cadastro_link_abrir')return {data:a.p_codigo==='${FIXO}'?{situacao:'aberto',token:'${TOKEN}',id:'${ID}',empresa:'ALQUILER RENT A CAR'}:{situacao:'invalido'},error:null};
  if(n==='cadastro_link_fixo')return {data:{id:'l1',codigo:'${FIXO}',cadastros:3},error:null};
  if(n==='cadastro_link_trocar')return {data:{id:'l2',codigo:'${FIXO2}',cadastros:0},error:null};
  if(n==='cadastro_publico_enviar')return {data:{enviado:true},error:null};
  if(n==='cadastro_convite_criar')return {data:{id:'c9',token:'${TOKEN}',expira_em:'2026-12-07T12:00:00Z'},error:null};
  if(n==='cadastro_convites_listar')return {data:[{id:'c1',nome:'MARIA DE SOUZA',telefone:'92993334444',status:'preenchido',preenchido_em:'2026-11-30T15:00:00Z',dados:{nome_completo:'MARIA DE SOUZA'},arquivos:{cnh:'c1/cnh/x.jpg'}},
   {id:'c2',nome:'PEDRO',telefone:null,status:'aberto',criado_em:'2026-11-29T15:00:00Z'}],error:null};
  return {data:null,error:null};},
 storage:{from:b=>({upload:async(p,f,o)=>{w.chamadas.push({n:'upload',b,p,tipo:o.contentType});return {data:{path:p},error:null};},download:async()=>({data:new Blob(['x'],{type:'image/jpeg'}),error:null})})}};}`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  const nova=async(viewport={width:420,height:900})=>{const ctx=await browser.newContext({viewport}),page=await ctx.newPage();page.erros=[];page.on('pageerror',e=>page.erros.push(e.message));
   await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:supaMock}));
   await page.route('https://viacep.com.br/**',r=>r.fulfill({json:{logradouro:'Rua das Flores',bairro:'Adrianópolis',localidade:'Manaus',uf:'AM'}}));
   await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname.slice(1)||'cadastro.html';const arq=path.join(root,f==='cadastro'?'cadastro.html':f);
    if(f==='empresa-teste')return route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head><body class="interface-v2"><button id="novo">Novo cliente</button><section id="host"></section><p id="saida"></p>
     <script type="module">import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';import {montarConvites} from '/cadastro-convites.mjs';
     window.aprovados=[];montarConvites({supabase:createClient(),company:{id:'e1',nome_fantasia:'ALQUILER RENT A CAR'},host:document.querySelector('#host'),botaoHost:document.querySelector('#novo'),notify:t=>{document.querySelector('#saida').textContent=t;},aprovar:c=>window.aprovados.push(c.id)});</script></body></html>`});
    if(fs.existsSync(arq)&&!f.includes('..'))return route.fulfill({contentType:f.endsWith('.css')?'text/css':f.endsWith('.html')||f==='cadastro'?'text/html':'text/javascript',body:fs.readFileSync(arq)});
    return route.fulfill({status:404,body:''});});
   return page;};
  // ===== Página pública =====
  let page=await nova();await page.goto('https://qa.test/cadastro#c=curto');await page.getByText('Link incompleto').waitFor();
  page=await nova();await page.goto('https://qa.test/cadastro#c='+'b'.repeat(64));await page.getByText('Link inválido').waitFor();
  // Link fixo: abre um cadastro próprio; recarregar não cria outro.
  page=await nova();await page.goto('https://qa.test/cadastro?l='+FIXO);await page.locator('#cp-form:not([hidden])').waitFor();
  assert.equal(await page.locator('#cp-empresa').innerText(),'ALQUILER RENT A CAR');
  await page.reload();await page.locator('#cp-form:not([hidden])').waitFor();
  const abriu=await page.evaluate(()=>window.chamadas.map(c=>c.n));assert.deepEqual(abriu,['cadastro_publico_abrir','cadastro_publico_abrir'],'recarregar usa o mesmo cadastro');
  page=await nova();await page.goto('https://qa.test/cadastro?l='+'9'.repeat(20));await page.getByText('Link inválido').waitFor();
  page=await nova();await page.goto('https://qa.test/cadastro#c='+TOKEN);await page.locator('#cp-form:not([hidden])').waitFor();
  assert.equal(await page.locator('#cp-empresa').innerText(),'ALQUILER RENT A CAR');assert.equal(await page.locator('[name=nome_completo]').inputValue(),'JOÃO VICTOR','nome sugerido pela locadora');
  await page.screenshot({path:path.join(qa,'cadastro-publico.png'),fullPage:true});
  const f=n=>page.locator(`[name=${n}]`);
  await f('nome_completo').fill('joão victor cunha');await f('cpf').fill('52998224725');await f('contato_1_numero').fill('92991234567');
  // Sem CNH não envia.
  await f('aceite').check();await page.locator('button[type=submit]').click();assert.match(await page.locator('#cp-erro').innerText(),/CNH/);
  await f('cpf').fill('12345678901');await f('cpf').blur();assert.match(await page.locator('.cp-alerta-cpf').innerText(),/CPF inválido/,'alerta de CPF');
  await f('cpf').fill('1234567');await page.locator('button[type=submit]').click();assert.match(await page.locator('#cp-erro').innerText(),/CPF tem 11/);await f('cpf').fill('529.982.247-25');await f('cpf').blur();assert.equal(await page.locator('.cp-alerta-cpf').innerText(),'','alerta some com CPF certo');
  await f('cep').fill('69057000');await f('cep').blur();await page.waitForFunction(()=>document.querySelector('[name=cidade]').value==='Manaus');assert.equal(await f('endereco').inputValue(),'Rua das Flores');
  await f('numero').fill('120');await f('email').fill('Joao@Exemplo.com');
  // Terceiro contato de emergência.
  await f('contato_4_responsavel').fill('maria souza');await f('contato_4_numero').fill('92988887777');await f('contato_4_numero').blur();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
  await f('arq_cnh').setInputFiles({name:'cnh.png',mimeType:'image/png',buffer:png});await page.getByText('✓ CNH recebida').waitFor();
  // PDF vindo do celular sem tipo (vazio): reconhece pelo conteúdo e sobe como PDF.
  await f('arq_comprovante').setInputFiles({name:'comprovante',mimeType:'',buffer:Buffer.from('%PDF-1.4 teste')});await page.getByText('✓ Comprovante de residência recebida').waitFor();
  await f('arq_rg').setInputFiles({name:'rg.txt',mimeType:'text/plain',buffer:Buffer.from('oi')});await page.getByText('Use foto (JPG, PNG) ou PDF.').waitFor();
  await page.locator('button[type=submit]').click();await page.getByText('Cadastro enviado!').waitFor();
  // Aviso pelo WhatsApp com o nome informado.
  const aviso=await page.locator('a.cp-whatsapp').getAttribute('href');assert.equal(aviso,'https://wa.me/5592981112222?text='+encodeURIComponent('Olá! Já finalizei meu cadastro. Nome: JOÃO VICTOR CUNHA'));
  const ch=await page.evaluate(()=>window.chamadas);const up=ch.find(c=>c.n==='upload'),env=ch.find(c=>c.n==='cadastro_publico_enviar');
  assert.equal(up.b,'cadastro-convites');assert.match(up.p,new RegExp('^'+ID+'/cnh/[0-9a-f-]{36}\\.png$'));
  assert.equal(env.a.p_token,TOKEN);const upPdf=ch.find(c=>c.n==='upload'&&c.p.includes('/comprovante/'));assert.equal(upPdf.tipo,'application/pdf');assert.match(upPdf.p,/\.pdf$/);
  assert.deepEqual(env.a.p_arquivos,{cnh:up.p,comprovante:upPdf.p});
  assert.equal(env.a.p_dados.nome_completo,'JOÃO VICTOR CUNHA');assert.equal(env.a.p_dados.cpf,'52998224725');assert.equal(env.a.p_dados.email,'joao@exemplo.com');assert.equal(env.a.p_dados.cidade,'Manaus');assert.equal(env.a.p_dados.contato_4_responsavel,'MARIA SOUZA');assert.match(env.a.p_dados.contato_4_numero,/92988887777$/);
  await page.screenshot({path:path.join(qa,'cadastro-publico-enviado.png')});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'sem rolagem lateral no celular');assert.deepEqual(page.erros,[]);
  // ===== Empresa: gerar link e ver o que chegou =====
  page=await nova({width:1280,height:900});await page.goto('https://qa.test/empresa-teste');await page.getByText('Cadastros pelo link').waitFor();
  assert.match(await page.locator('#host').innerText(),/1 cadastro\(s\) aguardando conferência/);assert.match(await page.locator('#host').innerText(),/MARIA DE SOUZA[\s\S]*\(92\) 99333-4444/);
  await page.locator('#host button',{hasText:'Conferir e aprovar'}).click();assert.deepEqual(await page.evaluate(()=>window.aprovados),['c1']);
  await page.locator('#cadastro-link-button').click();
  // Link fixo no topo do diálogo, com copiar e trocar.
  await page.waitForFunction(()=>document.querySelector('[aria-label="Link fixo de cadastro"]')?.value.includes('?l='));
  assert.equal(await page.getByLabel('Link fixo de cadastro').inputValue(),'https://qa.test/cadastro?l='+FIXO);assert.match(await page.locator('.cadastro-link-fixo').innerText(),/3 cadastro\(s\)/);
  page.once('dialog',d=>d.accept());await page.locator('dialog button',{hasText:'Trocar link'}).click();
  await page.waitForFunction(f=>document.querySelector('[aria-label="Link fixo de cadastro"]').value.endsWith(f),FIXO2);await page.getByLabel('Nome do locatário').fill('Pedro Alves');await page.getByLabel('WhatsApp do locatário').fill('92 99888-7777');
  await page.locator('dialog button',{hasText:'Gerar link'}).click();await page.getByText('Link criado').waitFor();
  assert.equal(await page.getByLabel('Link de cadastro').inputValue(),'https://qa.test/cadastro#c='+TOKEN);
  const wa=await page.locator('dialog a',{hasText:'Enviar no WhatsApp'}).getAttribute('href');assert.match(wa,/^https:\/\/wa\.me\/5592998887777\?text=/);assert.match(decodeURIComponent(wa),/ALQUILER RENT A CAR[\s\S]*vale 7 dias/);
  const criar=(await page.evaluate(()=>window.chamadas)).find(c=>c.n==='cadastro_convite_criar');assert.deepEqual(criar.a,{p_empresa:'e1',p_nome:'Pedro Alves',p_telefone:'92998887777'});
  await page.screenshot({path:path.join(qa,'cadastro-link-gerado.png')});assert.deepEqual(page.erros,[]);
  console.log('PASS browser: link de cadastro (página pública com CPF, CEP, CNH obrigatória e envio único; empresa gera o link com WhatsApp e vê o cadastro para conferir).');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
