// Linha do tempo do veículo na tela: lista única por data, locação ativa cortada na troca e 'Em andamento (previsão ...)', termos de entrada/saída.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const stubAuth=`export async function requireAuth(){window.alquilerContext={company:{id:'e',nome:'ALQUILER'}};}export function bindLogout(){}`;
const stubSupabase=`export function createClient(){const t={
 locacoes:[{id:'l1',carro_id:'c1',cliente_id:'cli2',data_inicio:'2026-12-05T12:52:00Z',data_fim:'2027-06-03T12:52:00Z',status:'Ativa'}],
 clientes:[{id:'cli1',nome_completo:'ANA MARIA',contato_1_numero:'92999990000',situacao:'Ativo'},{id:'cli2',nome_completo:'DAVID COSTA',situacao:'Ativo'}],
 frota_substituicoes:[{id:'s3',cliente_id:'cli2',anterior_id:'c9',posterior_id:'c1',data_troca:'2026-12-05T23:28:00Z',confirmado_em:'x',valores:{tipo_substituicao:'temporaria',motivo_alteracao:'o anterior vai para manutenção'},snapshot:{cliente:{nome_completo:'DAVID COSTA'},anterior:{placa:'QZZ7H18'},posterior:{placa:'AAA1A11'}}}],
 frota_ocupacoes_encerradas:[{id:'e1',origem:'levantamento',fim:'2026-10-23T20:00:00Z',motivo:'Não pagamento',situacao_posterior:'Disponível',snapshot:{responsavel:'THIAGO',inicio:null}}],
 frota_km:[{carro_id:'c1',km:10350,leitura_em:'2026-12-01T12:00:00Z'}],frota_levantamento:[]};
 const q=rows=>{const o={select(){return o},eq(){return o},in(){return o},order(){return o},not(){return o},or(){return o},range(){return Promise.resolve({data:rows,error:null})},then(r){r({data:rows,error:null})}};return o;};
 return {from:n=>q(t[n]||[]),rpc:async n=>n==='frota_painel'?{data:{carros:[
  {id:'c1',empresa_id:'e',placa:'AAA1A11',modelo:'ONIX',situacao:'Locado',proprietario_nome:'ALQUILER',valor_diaria:145},
  {id:'c2',empresa_id:'e',placa:'BBB2B22',modelo:'HB20',situacao:'Disponível',proprietario_nome:'ALQUILER',valor_diaria:150},
  {id:'c3',empresa_id:'e',placa:'CCC3C33',modelo:'ARGO',situacao:'Manutenção',observacoes:'Troca de embreagem',proprietario_nome:'PF'}],
  periodos:[{id:'p1',carro_id:'c1',cliente_id:'cli1',tipo:'locacao',inicio:'2026-11-01T12:00:00Z',fim:'2026-12-04T12:00:00Z',diaria:145}],clientes:[]},error:null}:{data:[],error:null}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:1400,height:900}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1)||'frota.html';
   if(f==='frota.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/frota.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('frota.js')?s:'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/frota.html');
  await page.waitForSelector('#fleet-grid table.tp-tabela tbody tr td[data-tp-col]');
  await page.locator('#fleet-grid tbody tr',{hasText:'AAA1A11'}).getByRole('button',{name:'Histórico / KM'}).click();
  const quem=page.locator('#fleet-history .km-section',{hasText:'Quem utilizou o veículo'});await quem.locator('.km-event').first().waitFor();
  const itens=await quem.locator('.km-event').allInnerTexts();
  assert.equal(itens.length,3,itens.join(' | '));
  assert.match(itens[0],/^DAVID COSTA\s+05\/12\/2026, 19:28:00 → Em andamento \(previsão 03\/06\/2027\)[\s\S]*Entrou neste carro por troca temporária QZZ7H18 → AAA1A11 · o anterior vai para manutenção[\s\S]*Termo da entrada/);
  assert.match(itens[1],/^ANA MARIA\s+01\/11\/2026, 08:00:00 → 04\/12\/2026, 08:00:00/);
  assert.match(itens[2],/^THIAGO\s+Início não informado → 23\/10\/2026, 16:00:00[\s\S]*Não pagamento · Situação após devolução: Disponível/);
  assert.equal(await quem.getByRole('link',{name:'Termo da entrada'}).getAttribute('href'),'/locacao/substituicao?termo=s3');
  await quem.screenshot({path:path.join(root,'tests','prints','frota-linha-tempo.png')});
  assert.deepEqual(erros,[]);console.log('browser ok: linha do tempo do veículo');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
