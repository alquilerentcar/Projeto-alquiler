// Locações e Contratos: nenhuma tabela da tela mostra botão dentro da linha; as ações ficam na barra da direita.
// Página da locação no navegador, com banco simulado: nada chega ao Supabase real.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const qa=path.join(root,'tmp','qa');fs.mkdirSync(qa,{recursive:true});
const seed=()=>{
  const inspection=(locacao_id,tipo)=>({locacao_id,tipo,data_hora:'2026-11-01T12:00:00Z',responsavel:'ANA',quilometragem:100,combustivel:'Cheio',condicao_geral:'Bom estado'});
  const rentals=[
    {id:'nova',empresa_id:'e',cliente_id:'semEmail',carro_id:'c1',status:'Reservada',data_inicio:'2026-11-01T12:00:00Z',data_fim:'2026-12-01T12:00:00Z',valor_diaria:145,valor_caucao:1000,saldo_caucao:400},
    {id:'entrega',empresa_id:'e',cliente_id:'comEmail',carro_id:'c1',status:'Ativa',data_inicio:'2026-11-01T12:00:00Z',contrato_gerado_em:'2026-11-01T12:30:00Z',valor_diaria:145},
    {id:'retorno',empresa_id:'e',cliente_id:'comEmail',carro_id:'c1',status:'Ativa',data_inicio:'2026-11-01T12:00:00Z',contrato_gerado_em:'2026-11-01T12:30:00Z',assinatura_locadora_em:'2026-11-01T13:00:00Z',assinatura_cliente_em:'2026-11-01T14:00:00Z'},
    {id:'fechar',empresa_id:'e',cliente_id:'comEmail',carro_id:'c1',status:'Ativa',data_inicio:'2026-11-01T12:00:00Z',contrato_gerado_em:'2026-11-01T12:30:00Z'},
    {id:'outra',empresa_id:'x',cliente_id:'comEmail',carro_id:'c1',status:'Ativa'},
  ];
  const clients=[{id:'semEmail',nome_completo:'CLIENTE SEM EMAIL'},{id:'comEmail',nome_completo:'CLIENTE COM EMAIL',email:'cliente@example.test'}];
  const inspections=[inspection('entrega','saida'),inspection('retorno','saida'),inspection('retorno','devolucao'),inspection('fechar','saida'),inspection('fechar','devolucao')];
  const event=(locacao_id,acao)=>({locacao_id,acao,criado_em:'2026-11-02T12:00:00Z',usuario_id:'u',dados:{observacoes:'ok'}});
  const events=[event('entrega','contrato_pdf'),event('retorno','contrato_pdf'),event('retorno','entrega'),event('fechar','contrato_pdf'),event('fechar','entrega'),event('fechar','devolucao')];
  const tables={locacoes:rentals,clientes:clients,carros:[{id:'c1',empresa_id:'e',placa:'AAA1111',marca:'FIAT',modelo:'MOBI',situacao:'Disponível',valor_diaria:145,caucao:1000},{id:'c2',empresa_id:'e',placa:'BBB2222',marca:'VW',modelo:'GOL',situacao:'Disponível',valor_diaria:150,caucao:1500}],vistorias_locacao:inspections,locacao_eventos:events};
  window.calls=[];
  window.db={from(table){const filters=[];const rows=()=>(tables[table]||[]).filter(r=>filters.every(([k,v])=>r[k]===v));const q={select(){return q},order(){return q},eq(k,v){filters.push([k,v]);return q},maybeSingle(){return Promise.resolve({data:rows()[0]||null})},single(){return Promise.resolve({data:rows()[0]||null})},insert(payload){localStorage.setItem('inserted',JSON.stringify(payload));return {select(){return {single(){return Promise.resolve({data:{id:'criada'}})}}}}},then(resolve){resolve({data:rows()})}};return q;},async rpc(name,args){window.calls.push({name,args});return {data:name==='frota_painel'?{periodos:[{tipo:'locacao',grupo_id:'g1',cliente_id:'comEmail',carro_id:'c1',inicio:'2026-11-01T12:00:00Z',fim:null,diaria:145}],clientes:[{id:'comEmail',nome:'CLIENTE COM EMAIL'}],carros:[{id:'c1',placa:'AAA1111'}]}:{}}}};
};
const pageRoutes=page=>page.route('https://qa.test/**',route=>{
  const f=new URL(route.request().url()).pathname.slice(1);
  if(f==='locacao-painel'){const html=fs.readFileSync(root+'/locacao-painel.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('src="locacao-painel.js')?s:'');return route.fulfill({contentType:'text/html',body:html});}
  if(f==='contratos'){const html=fs.readFileSync(root+'/contratos.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('src="contratos.js')?s:'')+'<script type="module">import("/ui-plus.mjs").then(m=>m.iniciar())</script>';return route.fulfill({contentType:'text/html',body:html});}
  if(f==='locacoes'){const html=fs.readFileSync(root+'/locacoes.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('src="locacoes.js')?s:'')+'<script type="module">import("/ui-plus.mjs").then(m=>m.iniciar())</script>';return route.fulfill({contentType:'text/html',body:html});}
  if(['contrato','registros','assinaturas'].includes(f)){const html=fs.readFileSync(root+'/'+f+'.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('src="locacao-voltar.js')?s:'');return route.fulfill({contentType:'text/html',body:html});}
  if(f==='vistoriadores.mjs')return route.fulfill({contentType:'text/javascript',body:'export async function bindVistoriadores(){}'});
  if(f==='auth-guard.js')return route.fulfill({contentType:'text/javascript',body:'export async function requireAuth(){};export function bindLogout(){};'});
  if(f&&fs.existsSync(root+'/'+f)&&!f.includes('..'))return route.fulfill({contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(root+'/'+f,'utf8').replace(/import \{createClient\} from ['"]https:\/\/esm.sh\/@supabase\/supabase-js@2['"];?/,'const createClient=()=>window.db;')});
  return route.fulfill({body:''});
});
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
  for(const pg of ['locacoes','contratos']){
    const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
    await page.addInitScript(()=>{window.alquilerContext={company:{id:'e'},canManageCompany:true};});await page.addInitScript(seed);await pageRoutes(page);
    await page.route('**/api/**',r=>r.fulfill({json:{}}));
    await page.goto('https://qa.test/'+pg);await page.waitForTimeout(2500);
    const r=await page.evaluate(()=>[...document.querySelectorAll('table')].map(t=>({id:t.id||t.closest('[id]')?.id,auto:t.dataset.tpAuto||null,tp:t.classList.contains('tp-tabela'),comAcoes:t.classList.contains('tp-com-acoes'),rows:t.tBodies[0]?.rows.length,botoesVisiveis:[...t.querySelectorAll('tbody button,tbody a[href],tbody select')].filter(e=>e.offsetParent!==null&&!e.closest('.tp-acoes')).length,thead:[...(t.tHead?.rows[0]?.cells||[])].map(c=>c.textContent.trim()).join('|').slice(0,80)})));
    assert.ok(r.length>=(pg==='locacoes'?2:1),pg+': tabelas esperadas na tela');for(const t of r)assert.equal(t.botoesVisiveis,0,pg+': nenhuma tabela mostra botão dentro da linha ('+t.thead+')');assert.deepEqual(page.errors,[]);await context.close();
  }
  await browser.close();console.log('browser ok: tabelas das Locações (histórico, locações da frota e contratos) sem botões na linha');
})().catch(e=>{console.error(e);process.exit(1);});
