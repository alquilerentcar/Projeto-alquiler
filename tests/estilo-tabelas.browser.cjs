// Pacote de estilo nas tabelas (linha-ui.js + dialogo.js, carregados pelo site-ui.js):
// botões da linha em "⋯ Mais", situação em etiqueta colorida, números do topo filtram e janela própria no lugar de confirm/prompt.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const prints=path.join(__dirname,'prints');fs.mkdirSync(prints,{recursive:true});
const stubAuth=`export async function requireAuth(){window.alquilerContext={company:{id:'e',nome:'ALQUILER'}};}export function bindLogout(){}`;
const stubSupabase=`export function createClient(){const t={
 locacoes:[],clientes:[{id:'cli1',nome_completo:'ANA MARIA',contato_1_numero:'92999990000',situacao:'Ativo'}],
 frota_km:[{carro_id:'c1',km:10350,leitura_em:'2026-12-01T12:00:00Z'}],frota_levantamento:[]};
 const q=rows=>{const o={select(){return o},eq(){return o},in(){return o},order(){return o},gte(){return o},lte(){return o},range(){return Promise.resolve({data:rows,error:null})},then(r){r({data:rows,error:null})}};return o;};
 return {auth:{getSession:async()=>({data:{session:null}})},from:n=>q(t[n]||[]),rpc:async n=>n==='frota_painel'?{data:{carros:[
  {id:'c1',empresa_id:'e',placa:'AAA1A11',modelo:'ONIX',situacao:'Locado',proprietario_nome:'ALQUILER',valor_diaria:145},
  {id:'c2',empresa_id:'e',placa:'BBB2B22',modelo:'HB20',situacao:'Disponível',proprietario_nome:'ALQUILER',valor_diaria:150},
  {id:'c3',empresa_id:'e',placa:'CCC3C33',modelo:'ARGO',situacao:'Manutenção',observacoes:'Troca de embreagem',proprietario_nome:'PF'},
  {id:'c4',empresa_id:'e',placa:'DDD4D44',modelo:'MOBI',situacao:'Vendido',proprietario_nome:'PF'}],
  periodos:[{id:'p1',carro_id:'c1',cliente_id:'cli1',tipo:'locacao',inicio:'2026-11-01T12:00:00Z',fim:null,diaria:145}],clientes:[]},error:null}:{data:[],error:null}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:1400,height:900}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1)||'frota.html';
   if(f==='frota.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/frota.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('frota.js')||s.includes('site-ui.js')?s:'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/frota.html?standalone');
  await page.waitForSelector('#fleet-grid tbody tr td[data-tp-col]');await page.waitForFunction(()=>window.bgLinhaUi&&window.bgConfirmar);
  const linha=placa=>page.locator('#fleet-grid tbody tr',{hasText:placa});
  // 1) ⋯ Mais: um botão à vista, o resto no menu.
  const acoes=linha('AAA1A11').locator('td.table-actions');await acoes.locator('.la-mais-btn').waitFor();
  const visiveis=await acoes.locator(':scope > button:visible, :scope > a:visible').count();assert.equal(visiveis,1,'só 1 botão à vista');
  assert.equal(await acoes.locator('.la-menu').isHidden(),true);
  // O menu fecha quando a página rola ou muda de tamanho; numa máquina lenta a tabela ainda pode estar terminando de desenhar.
  // Espera a tabela parar de mudar e, se o menu fechar sozinho, abre de novo (até 3 vezes) antes de conferir os itens.
  await page.evaluate(()=>new Promise(ok=>{let t=setTimeout(ok,400);new MutationObserver(()=>{clearTimeout(t);t=setTimeout(ok,400);}).observe(document.body,{childList:true,subtree:true,attributes:true});setTimeout(ok,4000);}));
  const menu=acoes.locator('.la-menu');
  await page.evaluate(()=>{window.__ev=[];addEventListener('scroll',e=>__ev.push('scroll:'+(e.target.id||e.target.className||e.target.nodeName)),true);addEventListener('resize',()=>__ev.push('resize:'+innerWidth+'x'+innerHeight));});
  const diag=async()=>console.log('diag menu:',JSON.stringify(await page.evaluate(()=>{const td=[...document.querySelectorAll('#fleet-grid tbody tr')].find(r=>r.textContent.includes('AAA1A11'))?.querySelector('td.table-actions');return {ev:window.__ev,vp:innerWidth+'x'+innerHeight,menus:td?[...td.querySelectorAll('.la-menu')].map(m=>({hidden:m.hidden,rect:JSON.stringify(m.getBoundingClientRect()),itens:m.children.length})):'sem td',html:td?.innerHTML.slice(0,600)};})));
  for(let tentativa=1;;tentativa++){if(await menu.isHidden())await acoes.locator('.la-mais-btn').click();try{await menu.waitFor({state:'visible',timeout:3000});}catch(e){await diag();if(tentativa>=3)throw e;continue;}
   try{for(const t of ['Histórico completo','Alterar locatário','Encerrar ocupação','Substituir veículo'])await menu.getByText(t,{exact:true}).waitFor({state:'visible',timeout:1500});break;}
   catch(e){const info=await menu.evaluate(m=>({oculto:m.hidden,itens:[...m.children].map(n=>n.textContent.trim()+(n.hidden||getComputedStyle(n).display==='none'?' (oculto)':''))}));console.log('menu tentativa '+tentativa+':',JSON.stringify(info));if(tentativa>=3)throw e;}}
  await page.screenshot({path:path.join(prints,'tabela-mais.png')});
  await page.keyboard.press('Escape');assert.equal(await menu.isHidden(),true);
  // Linha com poucos botões não ganha menu.
  assert.equal(await linha('BBB2B22').locator('.la-mais').count()<=1,true);
  // 2) Etiquetas coloridas na coluna Situação.
  const etq=async placa=>linha(placa).locator('.etq').first().getAttribute('class');
  assert.match(await etq('AAA1A11'),/etq-azul/);assert.match(await etq('BBB2B22'),/etq-verde/);assert.match(await etq('CCC3C33'),/etq-laranja/);assert.match(await etq('DDD4D44'),/etq-cinza/);
  // 3) Números do topo filtram.
  const met=page.locator('#fleet-metrics button.metric-filtro',{hasText:'Manutenção'});await met.click();
  assert.equal(await page.locator('#fleet-filter').inputValue(),'Manutenção');assert.equal(await page.locator('#fleet-grid tbody tr').count(),1);
  assert.equal(await page.locator('#fleet-metrics button.metric-filtro',{hasText:'Manutenção'}).getAttribute('aria-pressed'),'true');
  await page.locator('#fleet-metrics button.metric-filtro',{hasText:'Manutenção'}).click();assert.equal(await page.locator('#fleet-filter').inputValue(),'');
  // 4) Janela própria: confirmar e campo em R$.
  let p=page.evaluate(()=>bgConfirmar('Excluir esta foto do contrato?'));const dg=page.locator('dialog.dg');await dg.waitFor();
  assert.match(await dg.getAttribute('class'),/perigo/);await page.screenshot({path:path.join(prints,'janela-confirmar.png')});
  await dg.getByRole('button',{name:'Confirmar'}).click();assert.equal(await p,true);
  p=page.evaluate(()=>bgConfirmar('Ativar a locação?'));await dg.waitFor();await page.keyboard.press('Escape');assert.equal(await p,false);
  p=page.evaluate(()=>bgPerguntar('Valor recebido para esta diária (R$):','145,00',{titulo:'Receber diária',tipo:'dinheiro',ok:'Registrar'}));await dg.waitFor();
  assert.equal(await dg.locator('.dg-campo b').innerText(),'R$');const campo=dg.locator('input');
  await campo.fill('abc');await dg.getByRole('button',{name:'Registrar'}).click();assert.match(await dg.locator('.dg-erro').innerText(),/valor em reais/);
  await campo.fill('1.234,50');await page.screenshot({path:path.join(prints,'janela-dinheiro.png')});await dg.getByRole('button',{name:'Registrar'}).click();assert.equal(await p,'1234.5');
  p=page.evaluate(()=>bgPerguntar('Motivo?'));await dg.waitFor();await dg.getByRole('button',{name:'Cancelar'}).click();assert.equal(await p,null);
  assert.equal(await page.locator('dialog.dg').count(),0,'janela sai da página');
  assert.deepEqual(erros,[]);console.log('browser ok: ⋯ Mais, etiquetas, números que filtram e janela própria');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
