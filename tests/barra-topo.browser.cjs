// Barra superior: empresa e usuário, tema claro/escuro/misto (troca na hora, vale para a tela aberta e é lembrado por usuário)
// e o chat "Informar erro" (envia a mensagem com a tela e mostra a resposta do suporte). Prints nos 3 temas em tests/prints/.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const prints=path.join(__dirname,'prints');fs.mkdirSync(prints,{recursive:true});
const contexto={company:{id:'emp1',nome_fantasia:'Alquiler Rent a Car',logo_url:''},user:{nome:'Maria Souza',email:'maria@exemplo.test'},modules:['locacao'],developer:false,canManageCompany:true,documentModels:[],__loadedAt:Date.now()};
const fakeDb=`window.__chamadas=[];window.__relatos=[{id:'r1',mensagem:'O botão de salvar não respondeu.',tela:'/frota.html',status:'resolvido',resposta:'Corrigido, pode tentar de novo.',respondido_em:'2026-12-04T15:00:00Z',criado_em:'2026-12-04T14:00:00Z',meu:true}];
 const db={auth:{signOut:async()=>({})},rpc:async(n,a)=>{window.__chamadas.push([n,a]);
  if(n==='sistema_relatos_listar')return {data:window.__relatos.slice(),error:null};
  if(n==='sistema_relato_enviar'){window.__relatos.unshift({id:'r2',mensagem:a.p_mensagem,tela:a.p_tela,status:'aberto',criado_em:new Date().toISOString(),meu:true});return {data:'r2',error:null};}
  return {data:null,error:{message:'?'}};}};`;
const tela=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><script src="/site-ui.js"></script><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/ui-theme.css"></head>
<body class="interface-v2"><main class="main"><section class="panel"><h1>Painel de locação</h1><p>Resumo do dia.</p>
<label>Buscar <input placeholder="Placa ou locatário"></label> <button class="btn btn-primary">Nova locação</button> <button class="btn btn-quiet">Filtrar</button>
<table class="tp-tabela"><thead><tr><th>Placa</th><th>Veículo</th><th>Locatário</th><th>Diária</th></tr></thead><tbody>
<tr><td>AAA1A11</td><td>ONIX</td><td>ANA MARIA</td><td>R$ 145,00</td></tr><tr><td>BBB2B22</td><td>HB20</td><td>JOÃO LIMA</td><td>R$ 150,00</td></tr></tbody></table></section><style>.cadastro-convite{background:#fff}.cadastro-convite.preenchido{background:#fffaf2;border:1px solid #f0b35a}</style><div class="cadastro-convite preenchido"><div><strong>FULANO DE TESTE</strong><span class="cadastro-convite-info">Aguardando conferência</span></div></div></main></body></html>`;
function app(){let html=fs.readFileSync(root+'/app.html','utf8');
 html=html.replace(/<script type="module" src="\/app-shell\.js[^"]*"><\/script>/,`<script type="module">${fakeDb}
  import {iniciarBarraTopo} from '/barra-topo.mjs';window.alquilerContext=${JSON.stringify(contexto)};
  const f=document.createElement('iframe');f.src='/tela-teste.html';f.style.cssText='width:100%;height:100%;border:0';document.querySelector('#shell-content').append(f);document.querySelector('#shell-status').hidden=true;
  iniciarBarraTopo({db});window.dispatchEvent(new CustomEvent('app-context-ready',{detail:window.alquilerContext}));window.__pronto=true;</script>`);
 return html.replace(/<script defer src="\/pwa\.js"><\/script>/,'');}
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const ctx=await browser.newContext({viewport:{width:1400,height:860}});
  await ctx.addInitScript(()=>{if(location.pathname==='/app'&&!sessionStorage.getItem('iniciado')){sessionStorage.setItem('iniciado','1');localStorage.setItem('sb-xtelzwclrzzlsqjecscl-auth-token',JSON.stringify({user:{id:'u-maria'}}));}});
  const page=await ctx.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await ctx.route('https://qa.test/**',r=>{const p=new URL(r.request().url()).pathname;
   if(p==='/app')return r.fulfill({contentType:'text/html',body:app()});
   if(p==='/tela-teste.html')return r.fulfill({contentType:'text/html',body:tela});
   const file=path.join(root,p.slice(1));if(fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({contentType:p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/app');await page.waitForFunction(()=>window.__pronto);
  const barra=page.locator('header.bt');await barra.waitFor();
  // Empresa e usuário na barra; marca e rodapé da sidebar escondidos.
  assert.equal(await barra.locator('.bt-nome strong').innerText(),'Alquiler Rent a Car');
  assert.equal(await barra.locator('.bt-avatar').innerText(),'MS');assert.match(await barra.locator('.bt-quem').innerText(),/Maria Souza/);
  assert.ok(await page.evaluate(()=>document.documentElement.classList.contains('com-barra-topo')));
  // Computador: a barra atravessa a tela toda e o menu lateral começa logo abaixo dela (inclusive recolhido).
  const caixas=()=>page.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect();const b=r('header.bt'),s=r('.sidebar'),c=r('#shell-content');return {bl:b.left,bw:b.width,bb:b.bottom,st:s.top,sb:s.bottom,ct:c.top,vw:innerWidth,vh:innerHeight,rola:document.documentElement.scrollHeight>innerHeight+1};});
  const conferir=async q=>{const k=await caixas();assert.equal(k.bl,0,q);assert.ok(Math.abs(k.bw-k.vw)<=1,q+' largura '+JSON.stringify(k));assert.ok(Math.abs(k.st-k.bb)<=1&&Math.abs(k.ct-k.bb)<=1,q+' abaixo '+JSON.stringify(k));assert.ok(Math.abs(k.sb-k.vh)<=1,q+' menu até o fim');assert.ok(!k.rola,q+' sem rolagem na moldura');};
  await conferir('menu aberto');
  // ☰ da barra recolhe e abre o menu (o botão da sidebar fica escondido, mas é ele que guarda a escolha).
  await barra.locator('.bt-recolher').click();assert.ok(await page.evaluate(()=>document.documentElement.classList.contains('menu-recolhido')),'menu recolhido');await page.waitForTimeout(300);await conferir('menu recolhido');await page.screenshot({path:path.join(prints,'barra-topo-recolhido.png')});
  await barra.locator('.bt-recolher').click();assert.ok(!await page.evaluate(()=>document.documentElement.classList.contains('menu-recolhido')),'menu aberto');
  // Meu perfil e Empresas e módulos ficam só no menu do usuário (saem do menu lateral).
  assert.equal(await page.locator('.sidebar a[href="perfil.html"]').isHidden(),true);assert.equal(await page.locator('.sidebar a[href="modulos.html"]').isHidden(),true);
  // Misto: barra superior da mesma cor da lateral.
  const corTopo=await page.evaluate(()=>getComputedStyle(document.querySelector('header.bt')).backgroundColor);
  assert.equal(corTopo,await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--t-side').trim()).then(h=>{const n=parseInt(h.slice(1),16);return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`;}),'misto: barra = lateral');
  // Tema padrão: misto (sidebar e barra escuras, conteúdo claro).
  const temaDe=()=>page.evaluate(()=>document.documentElement.dataset.tema);
  const temaTela=()=>page.frameLocator('#shell-content iframe').locator('html').getAttribute('data-tema');
  assert.equal(await temaDe(),'misto');await page.frameLocator('#shell-content iframe').locator('h1').waitFor();
  assert.equal(await barra.locator('.bt-temas button[aria-pressed="true"]').getAttribute('data-tema'),'misto');
  const fundo=()=>page.frameLocator('#shell-content iframe').locator('body').evaluate(b=>getComputedStyle(b).backgroundColor);
  const luz=c=>{const [r,g,b]=c.match(/\d+/g).map(Number);return (r+g+b)/3;};
  assert.ok(luz(await fundo())>200,'misto: conteúdo claro '+await fundo());
  await page.waitForTimeout(400);await page.screenshot({path:path.join(prints,'barra-topo-misto.png')});
  for(const t of ['escuro','claro']){await barra.locator(`.bt-temas button[data-tema="${t}"]`).click();
   assert.equal(await temaDe(),t);await page.waitForFunction(t=>document.querySelector('#shell-content iframe').contentDocument.documentElement.dataset.tema===t,t);
   assert.equal(await temaTela(),t,'a tela aberta troca junto');
   assert.equal(await barra.locator('.bt-temas button[aria-pressed="true"]').getAttribute('data-tema'),t);
   await page.waitForTimeout(700);const f=await fundo();assert.ok(t==='escuro'?luz(f)<60:luz(f)>200,t+': fundo '+f);
   if(t==='escuro'){const card=page.frameLocator('#shell-content iframe').locator('.cadastro-convite');const [bg,cor]=await card.evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e.querySelector('strong')).color]);
    assert.ok(luz(bg.replace(/rgba?\(([^)]*)\)/,(m,x)=>'rgb('+x.split(',').slice(0,3).join(',')+')'))<120||bg.startsWith('rgba'),'cartão escuro '+bg);assert.ok(luz(cor)>180,'nome legível '+cor);}
   await page.waitForTimeout(400);await page.screenshot({path:path.join(prints,`barra-topo-${t}.png`)});}
  // Lembrado por usuário: recarregar mantém "claro".
  assert.equal(await page.evaluate(()=>localStorage.getItem('bgsys:tema:u-maria')),'claro');
  await barra.locator('.bt-temas button[data-tema="escuro"]').click();
  await page.reload();await page.waitForFunction(()=>window.__pronto);assert.equal(await temaDe(),'escuro');
  // Chat: histórico com resposta do suporte, envio com a tela atual.
  await page.locator('.bt-chat').click();const painel=page.locator('.bt-painel');await painel.waitFor();
  await page.waitForSelector('.bt-resposta');assert.match(await painel.innerText(),/Corrigido, pode tentar de novo/);assert.match(await painel.innerText(),/Resolvido/);
  await painel.locator('textarea').fill('Ao gerar o contrato apareceu tela branca.');await painel.getByRole('button',{name:'Enviar'}).click();
  await page.waitForFunction(()=>document.querySelector('.bt-envio small').textContent.includes('Recebido'));
  const envio=await page.evaluate(()=>window.__chamadas.find(c=>c[0]==='sistema_relato_enviar')[1]);
  assert.equal(envio.p_empresa,'emp1');assert.equal(envio.p_tela,'/tela-teste.html');assert.equal(envio.p_mensagem,'Ao gerar o contrato apareceu tela branca.');
  assert.match(envio.p_detalhes.tela_tamanho,/^\d+x\d+$/);assert.equal(envio.p_detalhes.tema,'escuro');
  assert.match(await painel.innerText(),/apareceu tela branca[\s\S]*Em análise/);
  await page.screenshot({path:path.join(prints,'barra-topo-chat.png')});
  await page.keyboard.press('Escape');assert.equal(await painel.isHidden(),true);
  // Menu do usuário.
  await barra.locator('.bt-quem').click();assert.ok(await barra.getByRole('link',{name:'Meu perfil'}).isVisible());assert.ok(await barra.getByRole('button',{name:'Sair'}).isVisible());
  // Celular: barra compacta.
  await page.setViewportSize({width:390,height:800});await page.keyboard.press('Escape');await page.waitForTimeout(500);
  assert.equal(await barra.locator('.bt-nome').isHidden(),true);assert.equal(await barra.locator('.bt-temas button span').first().isHidden(),true);
  const larg=await barra.evaluate(b=>b.scrollWidth<=b.clientWidth+1);assert.ok(larg,'barra cabe no celular');
  assert.equal(await page.locator('.mobile-menu-toggle').isHidden(),true,'faixa antiga some');
  await page.screenshot({path:path.join(prints,'barra-topo-celular.png')});
  await barra.locator('.bt-recolher').click();await page.waitForTimeout(400);
  assert.ok(await page.evaluate(()=>document.body.classList.contains('mobile-menu-open')),'menu abre pela barra');
  await page.screenshot({path:path.join(prints,'barra-topo-celular-menu.png')});
  assert.deepEqual(erros,[]);console.log('browser ok: barra superior, temas e chat de erros');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
