// Tela do app do locatário (servidor e banco simulados): primeiro acesso com CPF + nascimento + código, cria a senha,
// vê o que falta pagar; sair e entrar de novo com CPF + senha; erro de senha mostra aviso. Celular e computador.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');
const dir=path.resolve(__dirname,'..','app-locatario');
const supaMock=`export function createClient(){const w=window;w.chamadas=w.chamadas||[];let sessao=JSON.parse(sessionStorage.getItem('s')||'null');return {
 auth:{getSession:async()=>({data:{session:sessao}}),setSession:async s=>{sessao=s;sessionStorage.setItem('s',JSON.stringify(s));w.chamadas.push({n:'setSession',a:s});return {data:{session:s},error:null};},
  signOut:async()=>{sessao=null;sessionStorage.removeItem('s');w.chamadas.push({n:'signOut'});return {error:null};}},
 rpc:async(n,a)=>{w.chamadas.push({n,a});if(!sessao)return {data:null,error:{message:'sem login'}};
  if(n==='app_entrar')return {data:{nome:'ANA MARIA SOUZA',empresa:'ALQUILER'},error:null};
  if(n==='app_resumo')return {data:{hoje:'2026-12-04',empresa:'ALQUILER',locatario:{nome:'ANA MARIA SOUZA'},veiculo:{placa:'ABC1D23',marca:'FIAT',modelo:'MOBI',ultimo_km:{km:48215,leitura_em:'2026-12-03T10:00:00Z'}},
   locacao:{diaria:145},caucao:{total:1500,em_aberto:900,pago_em_parcelas:600},a_pagar:{vencido:180,a_vencer:35.5,proximo_vencimento:'2026-12-05',itens:[
    {tipo:'diaria',descricao:'Diária · ABC1D23',vencimento:'2026-12-04',valor:145,recebido:0},{tipo:'manutencao',descricao:'Manutenção #12 · ABC1D23 · parcela 3',vencimento:'2026-12-03',valor:35.5,recebido:0.5},
    {tipo:'manutencao',descricao:'Manutenção #12 · ABC1D23 · parcela 4',vencimento:'2026-12-05',valor:35.5,recebido:0}]}},error:null};
  return {data:null,error:{message:'inesperado'}};}};}`;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{for(const viewport of [{width:375,height:812},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});const erros=[],api=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:supaMock}));
  await page.route('https://app.test/**',async r=>{const u=new URL(r.request().url());
   if(u.pathname==='/api/acesso'){const b=JSON.parse(r.request().postData());api.push(b);
    if(b.acao==='codigo')return r.fulfill({json:b.nascimento==='1990-05-20'?{ok:true,final:'0000',nome:'Ana',ja_tem_senha:false}:{error:'Não encontramos um cadastro liberado com esse CPF e essa data de nascimento.'},status:b.nascimento==='1990-05-20'?200:400});
    if(b.acao==='senha')return r.fulfill({json:b.codigo==='482913'?{ok:true,sessao:{access_token:'at',refresh_token:'rt'}}:{error:'Código errado. Confira o número que chegou no seu WhatsApp. Restam 4 tentativa(s).'},status:b.codigo==='482913'?200:400});
    if(b.acao==='entrar')return r.fulfill({json:b.senha==='senha1234'?{ok:true,sessao:{access_token:'at2',refresh_token:'rt2'}}:{error:'CPF ou senha incorretos.'},status:b.senha==='senha1234'?200:401});}
   const f=path.join(dir,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f))return r.fulfill({status:404,body:''});
   return r.fulfill({contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json'}[path.extname(f)]||'text/plain',body:fs.readFileSync(f)});});
  await page.goto('https://app.test/');await page.locator('#t-entrar').waitFor();
  // Primeiro acesso
  await page.getByRole('button',{name:'Primeiro acesso ou esqueci a senha'}).click();
  await page.locator('#f-cpf [name=cpf]').fill('12345678909');assert.equal(await page.locator('#f-cpf [name=cpf]').inputValue(),'123.456.789-09','CPF formatado');
  await page.locator('#f-cpf [name=nascimento]').fill('1990-05-21');await page.getByRole('button',{name:'Receber código no WhatsApp'}).click();
  await page.locator('#f-cpf .erro',{hasText:'Não encontramos'}).waitFor();
  await page.locator('#f-cpf [name=nascimento]').fill('1990-05-20');await page.getByRole('button',{name:'Receber código no WhatsApp'}).click();
  await page.locator('#t-senha').waitFor();assert.match(await page.locator('#senha-sub').innerText(),/Ana, mandamos um código para o WhatsApp terminado em 0000/);
  await page.getByLabel('Código do WhatsApp').fill('111111');await page.getByLabel('Nova senha').fill('senha1234');await page.getByLabel('Repita a senha').fill('senha9999');
  await page.getByRole('button',{name:'Salvar senha e entrar'}).click();await page.locator('#f-senha .erro',{hasText:'não são iguais'}).waitFor();
  await page.getByLabel('Repita a senha').fill('senha1234');await page.locator('#f-senha .erro:empty').waitFor({state:'attached'});await page.getByRole('button',{name:'Salvar senha e entrar'}).click();await page.locator('#f-senha .erro',{hasText:'Restam 4'}).waitFor();
  await page.getByLabel('Código do WhatsApp').fill('482913');await page.getByRole('button',{name:'Salvar senha e entrar'}).click();
  await page.locator('#t-inicio').waitFor();
  assert.deepEqual(api.find(b=>b.acao==='senha'&&b.codigo==='482913'),{acao:'senha',cpf:'123.456.789-09',codigo:'482913',senha:'senha1234'});
  // Início
  const txt=await page.locator('#t-inicio').innerText();
  assert.match(txt,/Olá, Ana · ALQUILER/);assert.match(txt,/R\$\s180,00/);assert.match(txt,/Próximo vencimento: 05\/12\/2026/);assert.match(txt,/FIAT MOBI · ABC1D23/);assert.match(txt,/Diária: R\$\s145,00/);
  assert.match(txt,/Falta: R\$\s900,00/);assert.match(txt,/Manutenção #12 · ABC1D23 · parcela 3/);assert.match(txt,/R\$\s35,00/,'mostra o que falta da parcela');assert.match(txt,/Venceu 03\/12\/2026/);
  assert.equal(await page.locator('#itens li').count(),3);assert.equal(await page.locator('#itens li.vencido').count(),2);
  const largura=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);assert.ok(largura,'sem rolagem para o lado em '+viewport.width);
  // Sair e entrar com CPF + senha
  await page.getByRole('button',{name:'Sair'}).click();await page.locator('#t-entrar').waitFor();
  await page.locator('#f-entrar [name=cpf]').fill('12345678909');await page.locator('#f-entrar [name=senha]').fill('errada');await page.getByRole('button',{name:'Entrar'}).click();
  await page.locator('#f-entrar .erro',{hasText:'CPF ou senha incorretos'}).waitFor();
  await page.locator('#f-entrar [name=senha]').fill('senha1234');await page.getByRole('button',{name:'Entrar'}).click();await page.locator('#t-inicio').waitFor();
  // Recarregar mantém o login
  await page.reload();await page.locator('#t-inicio').waitFor();
  assert.deepEqual(erros,[]);await page.close();}
  console.log('PASS browser: app do locatário — primeiro acesso com código, senha, parcelas em aberto, sair/entrar pelo CPF, celular e computador.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
