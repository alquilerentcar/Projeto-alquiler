// Aba Rastreadores: números do topo, alertas, lista com andando/parado/sem sinal, mapa com os carros, detalhe e trajeto no mapa.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const stubAuth=`export async function requireAuth(){window.alquilerContext={company:{id:'e',nome:'ALQUILER'}};}export function bindLogout(){}`;
const stubSupabase=`export function createClient(){
 const q=rows=>{const o={select(){return o},eq(){return o},then(r){r({data:rows,error:null})}};return o;};
 return {from:()=>q([{id:'k1',nome_completo:'ANA MARIA'}]),rpc:async(n,a)=>n==='rastreador_config_ler'?{data:{emails:[],email_empresa:'empresa@x.test',pode_editar:true},error:null}:n==='rastreador_config_salvar'?{data:{emails:a.p_emails,email_empresa:'empresa@x.test',pode_editar:true},error:null}:a?.p_empresa!=='e'?{data:null,error:{message:'Could not find the function public.frota_painel without parameters'}}:({data:{carros:[
  {id:'c1',empresa_id:'e',placa:'QZA1B23',modelo:'TERA',situacao:'Locado'},{id:'c2',empresa_id:'e',placa:'ABC1D23',modelo:'GOL',situacao:'Locado'},
  {id:'c3',empresa_id:'e',placa:'MAN0T00',modelo:'ONIX',situacao:'Manutenção'},{id:'c4',empresa_id:'e',placa:'PAT1O00',modelo:'ARGO',situacao:'Disponível'},
  {id:'c5',empresa_id:'e',placa:'SEM0R00',modelo:'MOBI',situacao:'Disponível'}],
  periodos:[{carro_id:'c1',tipo:'locacao',cliente_id:'k1',fim:null},{carro_id:'c2',tipo:'locacao',fim:null},{carro_id:'c3',tipo:'manutencao',fim:null}]},error:null})};}`;
const veiculos=[{id:1,nome:'TERA QZA1B23',placa:'QZA1B23',online:'online',ultima_comunicacao:'06-12-2026 10:00',lat:-3.0901,lng:-60.0201,velocidade:0,andando:false,parado_seg:14*3600+1200,ignicao:false,sensor:{nome:'Odômetro',km:5010}},
 {id:2,nome:'GOL ABC1D23',placa:'ABC1D23',online:'online',lat:-3.1201,lng:-59.9801,velocidade:62,andando:true,parado_seg:0,ignicao:true},
 {id:3,nome:'ONIX MAN0T00',placa:'MAN0T00',online:'online',lat:-3.0501,lng:-60.0601,velocidade:0,andando:false,parado_seg:50*3600},
 {id:4,nome:'ARGO PAT1O00',placa:'PAT1O00',online:'offline',lat:-3.0701,lng:-60.0001,andando:false,parado_seg:300*3600}];
const trajeto={km:42.1,distancia:'42.1 km',tempo_andando:'1h 30min',tempo_parado:'12h 10min',velocidade_maxima:'88 km/h',
 pontos:[[-3.0901,-60.0201,'06-12-2026 07:10',0],[-3.10,-60.04,'06-12-2026 07:20',50],[-3.115,-60.03,'06-12-2026 07:35',40],[-3.0901,-60.0201,'06-12-2026 08:40',0]],
 paradas:[{lat:-3.115,lng:-60.03,inicio:'06-12-2026 07:40',duracao:'55min'}]};
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:1400,height:950}});const erros=[];page.on('pageerror',e=>erros.push(e.message));let pedidos=[];
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const u=new URL(r.request().url()),f=u.pathname.slice(1)||'rastreadores.html';
   if(f==='api/rastreadores'){pedidos.push(u.search);return r.fulfill({contentType:'application/json',body:JSON.stringify(u.searchParams.get('veiculo')?{ativo:true,trajeto}:{ativo:true,agora:'2026-12-06T14:00:00Z',veiculos})});}
   if(f==='api/rastreadores/avisos-agora')return r.fulfill({contentType:'application/json',body:JSON.stringify({empresas:1,alertas:3,emails:2,erros:[]})});
   if(f==='rastreadores.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(root+'/rastreadores.html','utf8').replace(/<script src="sidebar[^>]*><\/script>/,'')});
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/rastreadores.html');
  await page.waitForSelector('#trk-lista .trk-item');
  const met=Object.fromEntries((await page.locator('#trk-metricas .metric').allInnerTexts()).map(t=>{const [a,b]=t.split('\n');return [a.trim(),Number(b)];}));
  assert.deepEqual(met,{'Carros':5,'Andando':1,'Parados':2,'Sem sinal':1,'Sem rastreador':1,'Com alerta':2});
  const alertas=await page.locator('#trk-alertas .trk-alerta').allInnerTexts();assert.equal(alertas.length,2);
  assert.match(alertas.join('|'),/QZA1B23[\s\S]*Locado e parado há 14h20[\s\S]*abandono/);assert.match(alertas.join('|'),/MAN0T00[\s\S]*manutenção e parado há 2 dias e 2h/);
  assert.match(await page.locator('.trk-item[data-placa="ABC1D23"]').innerText(),/Andando/);
  assert.match(await page.locator('.trk-item[data-placa="QZA1B23"]').innerText(),/Parado há 14h20[\s\S]*Locado · ANA MARIA/);
  assert.match(await page.locator('.trk-item[data-placa="SEM0R00"]').innerText(),/Sem rastreador/);
  assert.equal(await page.locator('.trk-marcador').count(),4,'4 carros no mapa');
  // Filtro pelos números do topo
  await page.locator('#trk-metricas .metric[data-filtro="alerta"]').click();assert.equal(await page.locator('#trk-lista .trk-item').count(),2);
  await page.locator('#trk-metricas .metric[data-filtro="alerta"]').click();assert.equal(await page.locator('#trk-lista .trk-item').count(),5);
  const busca=v=>page.evaluate(v=>{const i=document.querySelector('#trk-busca');i.value=v;i.dispatchEvent(new Event('input'));},v);await busca('ana');assert.equal(await page.locator('#trk-lista .trk-item').count(),1);await busca('');
  await page.waitForTimeout(1500);await page.screenshot({path:path.join(root,'tests','prints','rastreadores-lista.png')});
  // Detalhe e trajeto
  await page.locator('.trk-item[data-placa="QZA1B23"]').click();const det=page.locator('#trk-detalhe');await det.waitFor();
  assert.equal(await page.locator('.trk-marcador').count(),1,'só o carro escolhido no mapa');
  assert.match(await det.innerText(),/QZA1B23 · TERA[\s\S]*Parado há\s*14h20[\s\S]*Ignição\s*Desligada[\s\S]*5\.010 km/i);
  assert.equal(await det.getByRole('link',{name:'Abrir no Google Maps'}).getAttribute('href'),'https://www.google.com/maps?q=-3.0901,-60.0201');
  await det.getByRole('button',{name:'Ver trajeto'}).click();await det.getByText('Rodou 42.1 km').waitFor();
  assert.match(pedidos.at(-1),/veiculo=1&de=\d{4}-\d{2}-\d{2}(%20|\+)00%3A00&ate=/);
  assert.match(await det.innerText(),/Paradas \(1\)[\s\S]*07:40 · 55min/);
  assert.ok(await page.locator('.trk-mapa path.leaflet-interactive').count()>=1,'linha do trajeto no mapa');
  // Com o trajeto: só o trajeto e o carro da reprodução no mapa.
  assert.equal(await page.locator('.trk-marcador:not(.trk-carro-anim)').count(),0,'outros carros somem');
  assert.equal(await page.locator('.trk-carro-anim').count(),1);
  const player=det.locator('.trk-player');assert.match(await player.innerText(),/Reproduzir/);
  const posCarro=()=>page.locator('.trk-carro-anim').evaluate(e=>e.parentElement.style.transform);
  const antes=await posCarro();await player.locator('select').selectOption('12');await player.getByRole('button',{name:/Reproduzir/}).click();
  await page.waitForTimeout(2500);assert.notEqual(await posCarro(),antes,'o carro anda na reprodução');assert.match(await player.innerText(),/Pausar/);
  assert.match(await player.locator('.trk-player-info').innerText(),/06-12-2026 07:\d\d/);
  await page.screenshot({path:path.join(root,'tests','prints','rastreadores-reproducao.png')});
  await player.getByRole('button',{name:/Pausar/}).click();assert.match(await player.innerText(),/Continuar/);
  await player.locator('input[type=range]').evaluate(i=>{i.value=String(i.max);i.dispatchEvent(new Event('input'));});
  assert.match(await player.locator('.trk-player-info').innerText(),/08:40/,'barra leva ao fim');
  await page.waitForTimeout(800);assert.match(await player.innerText(),/Continuar/,'pausado continua parado');
  await page.waitForTimeout(1500);await page.screenshot({path:path.join(root,'tests','prints','rastreadores-trajeto.png'),fullPage:true});
  await det.getByRole('button',{name:'← Ver todos os carros'}).click();assert.equal(await page.locator('.trk-marcador').count(),4,'volta todos');assert.equal(await page.locator('.trk-carro-anim').count(),0);
  await page.click('#trk-email');const dlg=page.locator('#trk-email-dialog');await dlg.getByText(/empresa@x\.test/).waitFor();
  await dlg.locator('textarea').fill('gestor@x.test\nfrota@x.test');await dlg.getByRole('button',{name:'Salvar'}).click();
  await dlg.getByRole('button',{name:'Enviar agora'}).click();await dlg.getByText(/3 alerta\(s\) · 2 e-mail/).waitFor();
  assert.equal(await dlg.locator('textarea').inputValue(),'gestor@x.test\nfrota@x.test');await page.click('#trk-email-fechar');
  assert.deepEqual(erros,[]);console.log('browser ok: aba Rastreadores (lista, alertas, mapa, trajeto, e-mail dos alertas)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
