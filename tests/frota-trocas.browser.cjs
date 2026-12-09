// Trocas por KM: registra óleo/filtro/pastilha com o KM do painel e o KM do rastreador; conta o que rodou depois e quanto falta.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const stubAuth=`export async function requireAuth(){window.alquilerContext={company:{id:'e',nome:'ALQUILER'}};}export function bindLogout(){}`;
const stubSupabase=`export function createClient(){const t={
 locacoes:[],clientes:[{id:'cli1',nome_completo:'ANA MARIA',contato_1_numero:'92999990000',situacao:'Ativo'}],
 frota_km:window.__km||[{carro_id:'c1',km:10350,leitura_em:'2026-12-01T12:00:00Z'}],frota_levantamento:[]};
 const q=rows=>{const o={select(){return o},eq(){return o},in(){return o},order(){return o},range(){return Promise.resolve({data:rows,error:null})},then(r){r({data:rows,error:null})}};return o;};
 const trocas=window.__trocas=(window.__seed||[]);window.__chamadas=[];
 return {from:n=>q(t[n]||[]),rpc:async(n,a)=>{window.__chamadas.push([n,a]);if(n==='frota_trocas_listar')return {data:trocas.slice(),error:null};if(n==='frota_troca_definir_base'){let k=0;for(const t of trocas)if(t.carro_id===a.p_carro&&t.feita_em===a.p_feita_em&&t.km_rastreador==null){t.km_rastreador=a.p_km_rastreador;k++;}return {data:k,error:null};}if(n==='frota_troca_registrar'){for(const i of a.p_itens)trocas.push({id:'t'+trocas.length,carro_id:a.p_carro,item:i.item,feita_em:a.p_feita_em,km:a.p_km,km_rastreador:a.p_km_rastreador,intervalo_km:i.intervalo_km,placa:'AAA1A11',modelo:'ONIX'});return {data:a.p_itens.length,error:null};}return n==='frota_painel'?{data:{carros:[
  {id:'c1',empresa_id:'e',placa:'AAA1A11',modelo:'ONIX',situacao:'Locado',proprietario_nome:'ALQUILER',valor_diaria:145},
  {id:'c2',empresa_id:'e',placa:'BBB2B22',modelo:'HB20',situacao:'Disponível',proprietario_nome:'ALQUILER',valor_diaria:150},
  {id:'c3',empresa_id:'e',placa:'CCC3C33',modelo:'ARGO',situacao:'Manutenção',observacoes:'Troca de embreagem',proprietario_nome:'PF'}],
  periodos:[{id:'p1',carro_id:'c1',cliente_id:'cli1',tipo:'locacao',inicio:'2026-11-01T12:00:00Z',fim:null,diaria:145}],clientes:[]},error:null}:{data:[],error:null}}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:1400,height:900}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1)||'frota.html';
   if(f==='frota.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/frota.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('frota.js')?s:'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  let rast={ativo:true,veiculos:[{id:1,nome:'ONIX PRATA',placa:'AAA1A11',sensor:{nome:'Hodômetro',km:11020}}]};
  await page.route('https://qa.test/api/rastreadores',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(rast)}));
  await page.goto('https://qa.test/frota.html');
  await page.waitForSelector('#fleet-grid table.tp-tabela tbody tr td[data-tp-col]');
  await page.locator('#fleet-trocas-open').click();const dlg=page.locator('#fleet-trocas');
  await dlg.getByText('Nenhuma troca registrada ainda.').waitFor();
  // Sem marcar nada: pede o que falta.
  await dlg.getByRole('button',{name:'Registrar troca'}).click();await dlg.getByText('Escolha o carro.').waitFor();
  await dlg.locator('select').selectOption({label:'AAA1A11 · ONIX'});await dlg.getByPlaceholder('KM do painel').fill('12.500');
  await dlg.getByRole('button',{name:'Registrar troca'}).click();await dlg.getByText('Marque o que foi trocado.').waitFor();
  await dlg.getByLabel('Óleo do motor a cada').check().catch(async()=>dlg.locator('.trc-item',{hasText:'Óleo do motor'}).locator('input[type=checkbox]').check());
  await dlg.locator('.trc-item',{hasText:'Filtro de óleo'}).locator('input[type=checkbox]').check();
  await dlg.locator('.trc-item',{hasText:'Pastilha de freio'}).locator('input[type=checkbox]').check();
  await dlg.locator('.trc-item',{hasText:'Pastilha de freio'}).locator('input[type=number]').fill('25000');
  await dlg.getByRole('button',{name:'Registrar troca'}).click();await dlg.getByText(/Troca registrada: AAA1A11 com 12.500 km/).waitFor();
  const reg=await page.evaluate(()=>window.__chamadas.find(c=>c[0]==='frota_troca_registrar')[1]);
  assert.equal(reg.p_km,12500);assert.equal(reg.p_km_rastreador,11020,'guarda o KM do rastreador na hora');
  assert.deepEqual(reg.p_itens,[{item:'Óleo do motor',intervalo_km:5000},{item:'Filtro de óleo',intervalo_km:10000},{item:'Pastilha de freio',intervalo_km:25000}]);
  // O carro roda 4.700 km pelo rastreador: óleo perto (faltam 300), filtro ok, pastilha ok.
  rast={ativo:true,veiculos:[{id:1,nome:'ONIX PRATA',placa:'AAA1A11',sensor:{nome:'Hodômetro',km:15720}}]};
  await dlg.getByRole('button',{name:'Fechar'}).click();await page.locator('#fleet-trocas-open').click();
  await dlg.locator('.trc-tabela tbody tr').nth(2).waitFor();
  const linhas=await dlg.locator('.trc-tabela tbody tr').allInnerTexts();
  assert.match(linhas[0],/Óleo do motor[\s\S]*4\.700 km[\s\S]*agora ≈ 17\.200 km · rastreador[\s\S]*17\.500 km[\s\S]*Faltam 300 km/);
  assert.match(linhas[1],/Filtro de óleo[\s\S]*Faltam 5\.300 km/);assert.match(linhas[2],/Pastilha de freio[\s\S]*Faltam 20\.300 km/);
  assert.equal(await dlg.locator('.trc-selo.perto').count(),1);
  await page.screenshot({path:path.join(root,'tests','prints','frota-trocas.png')});
  // Troca lançada 2 dias depois (sem base do rastreador): a tela pede à Strategia o que o carro rodou desde então e grava a base.
  const quando=new Date(Date.now()-2*86400e3).toISOString();let pedido=null;
  await page.route(/\/api\/rastreadores\?veiculo=/,r=>{pedido=new URL(r.request().url()).searchParams;r.fulfill({contentType:'application/json',body:JSON.stringify({ativo:true,trajeto:{km:700,pontos:[]}})});});
  await page.evaluate(q=>window.__trocas.push({id:'velha',carro_id:'c1',item:'Filtro de ar',feita_em:q,km:16000,km_rastreador:null,intervalo_km:10000,placa:'AAA1A11',modelo:'ONIX'}),quando);
  await dlg.getByRole('button',{name:'Fechar'}).click();await page.locator('#fleet-trocas-open').click();
  await dlg.locator('.trc-tabela tr',{hasText:'Filtro de ar'}).waitFor();
  const base=await page.evaluate(()=>window.__chamadas.find(c=>c[0]==='frota_troca_definir_base')?.[1]);
  assert.equal(base.p_km_rastreador,15020,'base = 15.720 agora − 700 rodados');assert.equal(base.p_carro,'c1');
  assert.equal(pedido.get('veiculo'),'1');assert.match(pedido.get('de'),/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.match(await dlg.locator('.trc-tabela tr',{hasText:'Filtro de ar'}).innerText(),/700 km[\s\S]*agora ≈ 16\.700 km · rastreador/);
  // Minha frota: KM atual = último KM digitado (com a base do rastreador) + o que o rastreador contou desde então (rastreador agora 15.720; base 11.020; painel 12.500).
  const p2=await browser.newPage({viewport:{width:1400,height:900}});p2.on('pageerror',e=>erros.push(e.message));
  await p2.addInitScript(()=>{window.__km=[{carro_id:'c1',km:10350,leitura_em:'2026-12-01T12:00:00Z',km_rastreador:null},{carro_id:'c1',km:12500,leitura_em:new Date(Date.now()-3600e3).toISOString(),km_rastreador:11020}];window.__seed=[{id:'s1',carro_id:'c1',item:'Óleo do motor',feita_em:new Date(Date.now()+3600e3).toISOString(),km:12500,km_rastreador:11020,intervalo_km:5000,placa:'AAA1A11',modelo:'ONIX'}];});
  await p2.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await p2.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1)||'frota.html';
   if(f==='frota.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/frota.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('frota.js')?s:'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   if(f==='api/rastreadores')return r.fulfill({contentType:'application/json',body:JSON.stringify(rast)});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await p2.goto('https://qa.test/frota.html');
  await p2.locator('#fleet-grid tbody tr',{hasText:'AAA1A11'}).getByText('17.200 km (rastreador)').waitFor();
  await p2.close();
  assert.deepEqual(erros,[]);console.log('browser ok: Trocas por KM (registro, base do rastreador, quanto falta)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
