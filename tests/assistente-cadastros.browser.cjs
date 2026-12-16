// RECRUTA: formulário do carro pelo CRLV e do orçamento pela mensagem, com banco falso. Print em tests/prints/.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const prints=path.join(__dirname,'prints');fs.mkdirSync(prints,{recursive:true});
const pagina=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/assistente.css"></head><body><div id="host" style="max-width:460px;padding:12px"></div>
<script type="module">
window.__chamadas=[];const E1='tempo',E2='alq';
const tabela=(nome)=>{if(nome==='frota_km'){let id;const k={select(){return k},eq(_,v){id=v;return k},order(){return k},limit:async()=>({data:id==='c1'?[{km:15000,leitura_em:'2026-12-01T12:00:00Z'}]:[],error:null})};return k;}const q={_f:{},select(){return q},eq(k,v){q._f[k]=v;return q},order(){return Promise.resolve(nome==='empresas'?{data:[{id:E1,nome_fantasia:'TEMPO DA MECANICA'},{id:E2,nome_fantasia:'ALQUILER RENT A CAR'}],error:null}:{data:[],error:null})},
 maybeSingle(){return Promise.resolve({data:null,error:null})},then(r){return Promise.resolve(nome==='oficina_servicos'?{data:[{id:'s-oleo',descricao:'TROCA DE OLEO',categoria:'mecanica',ativo:true}],error:null}:{data:[],error:null}).then(r)},
 insert(p){window.__chamadas.push(['insert:'+nome,p]);return {select(){return {single:async()=>({data:{id:'carro-novo'},error:null})}}}},update(p){window.__chamadas.push(['update:'+nome,p]);return {eq:async()=>({error:null})}}};return q;};
window.db={auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}})},from:tabela,storage:{from:()=>({upload:async(p)=>{window.__chamadas.push(['upload',p]);return {error:null}}})},
 rpc:async(n,a)=>{window.__chamadas.push([n,a]);if(n==='oficina_veiculos')return a.p_empresa===E1?{data:[{placa:'QZA3C46',veiculo:'VW GOL',empresa:'ALQUILER',carro_id:'c1'}],error:null}:{data:null,error:{message:'sem acesso'}};
  if(n==='frota_painel')return {data:{carros:[{id:'c1',placa:'QZA3C46',modelo:'GOL',empresa_id:E2},{id:'c2',placa:'PHZ-3B99',modelo:'KA',empresa_id:E2}]},error:null};if(n==='frota_registrar_km')return {data:'k1',error:null};if(n==='oficina_manutencao_abrir')return {data:{id:'m1',numero:37},error:null};return {data:[],error:null};}};
const {showAction}=await import('/assistente-actions.mjs');window.mostrar=a=>showAction({action:a,db:window.db,context:{company:{id:E2},modules:['locacao']},host:document.querySelector('#host'),notify:t=>window.__aviso=t,userId:'u1'});
window.__pronto=true;</script></body></html>`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage({viewport:{width:520,height:1300}});const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const p=new URL(r.request().url()).pathname;if(p==='/t')return r.fulfill({contentType:'text/html',body:pagina});
   const file=path.join(root,p.slice(1));if(fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({contentType:p.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(file)});return r.fulfill({status:404,body:''});});
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:'export const plainBlocks=()=>[];export default {};'}));
  await page.goto('https://qa.test/t');await page.waitForFunction(()=>window.__pronto);
  // Orçamento da mensagem do Gol G4.
  await page.evaluate(()=>window.mostrar({tipo:'orcamento',placa:'JRX7003',cliente:'Sub Citra',veiculo:'Gol G4 preta',tipo_manutencao:'corretiva',motivo:'Limpeza do pescador e troca de óleo.',total_informado:557,itens:[{descricao:'Troca de óleo 5W30 sintético',quantidade:3.5,valor_unitario:45,tipo:'peca'},{descricao:'Remoção do cárter e remontagem',quantidade:1,valor_unitario:250,tipo:'servico'},{descricao:'Limpeza e descontaminação do pescador',quantidade:1,valor_unitario:150,tipo:'servico'}]}));
  await page.waitForSelector('text=Total: R$ 557,50');assert.ok(await page.isVisible('text=Veículo de fora da frota'));assert.ok(await page.isVisible('text=mas a soma das linhas dá R$ 557,50'));
  await page.screenshot({path:path.join(prints,'recruta-orcamento.png'),fullPage:true});
  await page.click('button:has-text("Abrir orçamento na Oficina")');await page.waitForSelector('text=Orçamento #37 aberto');
  const ch=await page.evaluate(()=>window.__chamadas);const abrir=ch.find(c=>c[0]==='oficina_manutencao_abrir')[1];
  assert.equal(abrir.p_empresa,'tempo');assert.equal(abrir.p_dados.cliente_externo,'Sub Citra');assert.equal(abrir.p_dados.carro_id,null);
  const linhas=ch.filter(c=>c[0]==='oficina_servico_lancar').map(c=>c[1].p_dados);assert.equal(linhas.length,3);assert.equal(linhas[0].servico_id,'s-oleo');assert.equal(linhas[0].quantidade,3.5);
  // Carro pelo CRLV.
  await page.evaluate(()=>{document.querySelector('#host').replaceChildren();window.__chamadas=[];return window.mostrar({tipo:'carro',veiculo:{placa:'QZJ2A01',marca:'CHEVROLET',modelo:'ONIX 10MT LT1',ano_fabricacao:'2022',ano_modelo:'2023',cor:'BRANCA',renavam:'01340103068',chassi:'9BGEB48A0PG227379',motor:'LIJ223084716',exercicio:'2026'},arquivo:new File(['%PDF'],'CRLV.pdf',{type:'application/pdf'})});});
  await page.waitForSelector('text=Cadastrar carro pelo CRLV');await page.selectOption('select[name=responsavel_adm]','Marcos Paulo');
  await page.screenshot({path:path.join(prints,'recruta-carro.png'),fullPage:true});
  await page.click('button:has-text("Cadastrar carro")');await page.waitForSelector('text=cadastrado na Frota');
  const c2=await page.evaluate(()=>window.__chamadas);const ins=c2.find(c=>c[0]==='insert:carros')[1];
  assert.equal(ins.empresa_id,'alq');assert.equal(ins.placa,'QZJ2A01');assert.equal(ins.ano,2023);assert.equal(ins.responsavel_adm,'Marcos Paulo');
  assert.ok(c2.some(c=>c[0]==='upload'));assert.equal(c2.find(c=>c[0]==='carro_documento_registrar')[1].p_tipo,'crlv');
  // KM de dois carros, um deles com KM menor que o último.
  await page.evaluate(()=>{document.querySelector('#host').replaceChildren();window.__chamadas=[];return window.mostrar({tipo:'km',registros:[{placa:'QZA3C46',km:'1.501',data:'2026-12-10',hora:'08:30'},{placa:'PHZ3B99',km:'40200',data:'2026-12-10',hora:'09:15'}]});});
  await page.waitForSelector('text=Registrar KM de 2 carros');await page.waitForSelector('text=Não combina com o último KM');
  await page.click('button:has-text("Registrar KM")');assert.equal(await page.evaluate(()=>window.__chamadas.filter(c=>c[0]==='frota_registrar_km').length),0);
  await page.fill('input[name=km0]','15.010');await page.screenshot({path:path.join(prints,'recruta-km.png'),fullPage:true});
  await page.click('button:has-text("Registrar KM")');await page.waitForSelector('text=KM registrado: QZA3C46');
  const c3=(await page.evaluate(()=>window.__chamadas)).filter(c=>c[0]==='frota_registrar_km').map(c=>c[1]);
  assert.deepEqual(c3.map(x=>[x.p_empresa,x.p_carro,x.p_leitura,x.p_km]),[['alq','c1','2026-12-10T12:30:00.000Z',15010],['alq','c2','2026-12-10T13:15:00.000Z',40200]]);
  assert.deepEqual(erros,[]);console.log('ok: orçamento, carro e KM pelo RECRUTA');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
