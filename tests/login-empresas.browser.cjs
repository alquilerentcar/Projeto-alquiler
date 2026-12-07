// Login novo (olho no campo, Caps Lock, entrar direto na empresa padrão), cartões de Empresas e módulos e empresa padrão em Meu perfil.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const A={id:'a1',cnpj:'1',nome_fantasia:'ALQUILER RENT A CAR'},T={id:'t1',cnpj:'2',nome_fantasia:'TEMPO DA MECANICA'};
const stubSupabase=`export function createClient(){
 const st=JSON.parse(localStorage.getItem('teste')||'{}');const salva=()=>localStorage.setItem('teste',JSON.stringify(st));
 const ctx=e=>({schemaVersion:2,developer:false,canManageCompany:true,company:e?{...{a1:${JSON.stringify(A)},t1:${JSON.stringify(T)}}[e]}:null,companies:[${JSON.stringify(A)},${JSON.stringify(T)}],modules:e==='t1'?['oficina']:e==='a1'?['locacao','oficina']:[],user:{nome:'MARIA TESTE',usuario:'maria'},accessDenied:false});
 const q=()=>{const o={select(){return o},eq(){return o},in(){return o},order(){return o},limit(){return o},maybeSingle(){return Promise.resolve({data:null,error:null})},then(r){r({data:[],error:null})}};return o;};
 return {from:q,auth:{
  signInWithPassword:async({password})=>password==='certa'?{data:{},error:null}:{error:{message:'Invalid'}},
  signOut:async()=>({}),getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'x'}}}),getUser:async()=>({data:{user:{id:'u1',email:'maria@x.test'}},error:null}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}},
  rpc:async(n,a)=>{st.chamadas=(st.chamadas||[]).concat(n);salva();
   if(n==='acessos_contexto')return {data:ctx(a?.p_empresa),error:null};
   if(n==='minha_empresa_padrao')return {data:st.padrao||null,error:null};
   if(n==='definir_empresa_padrao'){st.padrao=a.p_empresa;salva();return {data:a.p_empresa,error:null};}
   if(n==='acesso_minha_tela_inicial')return {data:null,error:null};
   return {data:null,error:null};}};}`;
const stubAuth=`export async function requireAuth(){window.alquilerContext={schemaVersion:2,developer:false,company:${JSON.stringify(A)},companies:[${JSON.stringify(A)},${JSON.stringify(T)}],modules:['locacao','oficina'],user:{nome:'MARIA TESTE',usuario:'maria',administrador:true}};document.querySelectorAll('.global-user').forEach(n=>n.textContent='MARIA TESTE');}export function bindLogout(){}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const ctxB=await browser.newContext({viewport:{width:1280,height:820}});const page=await ctxB.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:stubSupabase}));
  await page.route('https://qa.test/**',r=>{const u=new URL(r.request().url());let f=u.pathname.slice(1)||'login.html';if(!f.includes('.'))f+='.html';if(f.startsWith('conta/'))f=f.slice(6);
   if(f==='auth-guard.js')return r.fulfill({contentType:'text/javascript',body:stubAuth});
   if(['dashboard.html','oficina.html','controle.html'].includes(f))return r.fulfill({contentType:'text/html',body:'<h1>'+f+'</h1>'});
   if(f.endsWith('.html')){const file=path.join(root,f);return r.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace(/<script[^>]*(pwa|assistente|sidebar)[^>]*><\/script>/g,'')});}
   const file=path.join(root,f);if(fs.existsSync(file))return r.fulfill({contentType:f.endsWith('.css')?'text/css':f.endsWith('.png')?'image/png':'text/javascript',body:fs.readFileSync(file)});
   return r.fulfill({status:404,body:''});});
  // ===== Login (tema escuro) =====
  await page.addInitScript(()=>{if(!localStorage.getItem('bgsys:tema'))localStorage.setItem('bgsys:tema','escuro');});
  await page.goto('https://qa.test/login.html');await page.locator('.lg-card').waitFor();
  // Título legível no escuro: texto claro sobre o cartão escuro.
  const cor=await page.locator('.lg-card h1').evaluate(h=>getComputedStyle(h).color);const luz=c=>{const [r,g,b]=c.match(/[0-9]+/g).map(Number);return (r*299+g*587+b*114)/1000;};assert.ok(luz(cor)>200,'título claro no tema escuro: '+cor);
  // Olho dentro do campo de senha.
  const olho=page.locator('.lg-campo-senha .password-visibility');await olho.waitFor();
  const [ri,ro]=await Promise.all([page.locator('#system-password').boundingBox(),olho.boundingBox()]);
  assert.ok(ro.x>ri.x&&ro.x+ro.width<=ri.x+ri.width+1&&ro.y>=ri.y-1&&ro.y+ro.height<=ri.y+ri.height+1,'olho dentro do campo');
  await page.fill('#system-password','abc');await olho.click();assert.equal(await page.locator('#system-password').getAttribute('type'),'text');await olho.click();
  // Caps Lock.
  await page.locator('#system-password').dispatchEvent('keydown',{key:'A',modifierCapsLock:true});
  await page.evaluate(()=>{const i=document.querySelector('#system-password');const e=new KeyboardEvent('keyup',{key:'A'});e.getModifierState=k=>k==='CapsLock';i.dispatchEvent(e);});
  assert.equal(await page.locator('#lg-caps').isVisible(),true,'avisa Caps Lock');
  await page.evaluate(()=>{const i=document.querySelector('#system-password');const e=new KeyboardEvent('keyup',{key:'a'});e.getModifierState=()=>false;i.dispatchEvent(e);});
  assert.equal(await page.locator('#lg-caps').isHidden(),true);
  // Campos vazios e senha errada.
  await page.fill('#system-password','');await page.click('#system-login-button');assert.match(await page.locator('#login-message').innerText(),/e-mail ou usuário/i);
  await page.fill('#system-username','maria@x.test');await page.fill('#system-password','errada');await page.click('#system-login-button');
  await page.locator('#login-message',{hasText:'incorretos'}).waitFor();
  await page.screenshot({path:path.join(root,'tests','prints','login-escuro.png')});
  // Sem empresa padrão (2 empresas): vai para Empresas e módulos.
  await page.fill('#system-password','certa');await page.click('#system-login-button');await page.waitForURL(/modulos/);
  // ===== Empresas e módulos =====
  await page.locator('.em-card[data-empresa="t1"] .em-mod').waitFor();
  assert.equal(await page.locator('.em-card').count(),2);
  assert.deepEqual(await page.locator('.em-card[data-empresa="a1"] .em-mod strong').allInnerTexts(),['Locação','Oficina']);
  assert.deepEqual(await page.locator('.em-card[data-empresa="t1"] .em-mod strong').allInnerTexts(),['Oficina']);
  assert.match(await page.locator('.em-card[data-empresa="a1"]').innerText(),/Atual/i);assert.match(await page.locator('#em-dica').innerText(),/Meu perfil/);
  await page.screenshot({path:path.join(root,'tests','prints','empresas-modulos.png')});
  // ===== Meu perfil: escolhe a TEMPO como padrão =====
  await page.goto('https://qa.test/perfil.html?standalone=1');const sel=page.locator('#empresa-padrao-select');await sel.waitFor();
  await sel.selectOption('t1');await page.locator('#empresa-padrao',{hasText:'entra direto em TEMPO DA MECANICA'}).waitFor();
  // Cartões: TEMPO primeiro, com o selo Padrão.
  await page.goto('https://qa.test/modulos.html');await page.locator('.em-card .em-mod').first().waitFor();
  assert.equal(await page.locator('.em-card').first().getAttribute('data-empresa'),'t1');assert.match(await page.locator('.em-card').first().innerText(),/Padrão/i);
  // Clicar no módulo entra na empresa.
  await page.locator('.em-card[data-empresa="t1"] .em-mod').click();await page.waitForURL(/oficina/);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bgsys:empresa-id')),'t1');
  // ===== Login com padrão: entra direto na TEMPO (só Oficina) =====
  await page.goto('https://qa.test/login.html');await page.fill('#system-username','maria@x.test');await page.fill('#system-password','certa');
  await page.click('#system-login-button');await page.waitForURL(/oficina\.html\?secao=manutencoes/);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bgsys:empresa-id')),'t1');
  // Tema claro: login legível.
  await page.evaluate(()=>{localStorage.setItem('bgsys:tema','claro');});await page.goto('https://qa.test/login.html');await page.locator('.lg-card').waitFor();
  assert.ok(luz(await page.locator('.lg-card h1').evaluate(h=>getComputedStyle(h).color))<80,'título escuro no tema claro');
  await page.screenshot({path:path.join(root,'tests','prints','login-claro.png')});
  assert.deepEqual(erros,[]);console.log('browser ok: login novo, empresas e módulos em cartões, empresa padrão');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
