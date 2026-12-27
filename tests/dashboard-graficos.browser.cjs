// Dashboard: gráficos de linha, resumo e sem o painel de atalhos soltos.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const root=path.resolve(__dirname,'..');const {chromium}=require('playwright');
const hoje=new Date(),dia=n=>new Date(hoje.getTime()-n*86400000).toISOString();
const linhas=[{status:'Ativa',data_inicio:dia(3),data_fim:null},{status:'Ativa',data_inicio:dia(3),data_fim:null},{status:'Ativa',data_inicio:dia(10),data_fim:null},{status:'Encerrada',data_inicio:dia(40),data_fim:dia(5)},{status:'Cancelada',data_inicio:dia(2),data_fim:null}];
const html=fs.readFileSync(root+'/dashboard.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,s=>s.includes('dashboard-graficos.mjs')?s:'');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{
  const page=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage(),erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',route=>{const f=new URL(route.request().url()).pathname;
   if(f==='/dashboard')return route.fulfill({contentType:'text/html',body:html});
   if(f==='/auth-guard.js')return route.fulfill({contentType:'text/javascript',body:"export async function requireAuth(){window.alquilerContext={company:{id:'empresa-1'}};}"});
   const arq=f.slice(1);if(arq&&fs.existsSync(root+'/'+arq)&&!arq.includes('..'))return route.fulfill({contentType:arq.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(root+'/'+arq)});
   return route.fulfill({status:404,body:''});});
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>({from:t=>({select:()=>({eq:async()=>({data:${JSON.stringify(linhas)},error:null})})})});`}));
  await page.goto('https://qa.test/dashboard');
  await page.waitForSelector('#dash-graficos svg.dg-svg');
  assert.equal(await page.locator('#dash-graficos article.dg-card').count(),5,'cinco gráficos');
  assert.ok(await page.locator('#dash-graficos polyline').count()>=4,'linhas desenhadas');
  assert.equal(await page.locator('#dash-graficos svg[role=img]').count(),5,'gráficos com descrição para leitor de tela');
  const chips=await page.locator('.dg-chip').allInnerTexts();
  assert.match(chips.join('|'),/Locações fechadas\s*4\b/,'4 fechadas em 90 dias (cancelada fora)');
  assert.match(chips.join('|'),/Ativas hoje\s*3\b/);assert.match(chips.join('|'),/Encerradas\s*1\b/);
  assert.equal(await page.getByText('Atalhos').count(),0,'sem o painel de atalhos');
  await page.selectOption('#dg-periodo','30');await page.waitForTimeout(100);
  assert.equal(await page.locator('#dash-graficos article.dg-card').count(),5);
  assert.match((await page.locator('.dg-chip').allInnerTexts()).join('|'),/Locações fechadas\s*3\b/,'3 fechadas em 30 dias');
  await page.selectOption('#dg-periodo','0');await page.waitForTimeout(100);
  assert.deepEqual(erros,[]);
  fs.mkdirSync(root+'/tests/prints',{recursive:true});await page.screenshot({path:root+'/tests/prints/dashboard-graficos.png',fullPage:true});
  console.log('browser ok: dashboard com 5 gráficos, resumo, seletor de período e sem atalhos soltos');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
