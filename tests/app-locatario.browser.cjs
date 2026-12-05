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
  if(n==='app_financeiro')return {data:{hoje:'2026-12-04',aberto:[
    {tipo:'diaria',titulo:'Diária',detalhe:'ABC1D23',vencimento:'2026-12-02',valor:156.5,multa:11.5,recebido:0},
    {tipo:'manutencao',titulo:'Manutenção',detalhe:'Manutenção #12 · ABC1D23',vencimento:'2026-12-03',valor:35.5,multa:0,recebido:0.5,parcela:3,parcelas:10},
    {tipo:'diaria',titulo:'Diária',detalhe:'ABC1D23',vencimento:'2026-12-04',valor:145,multa:0,recebido:0},
    {tipo:'manutencao',titulo:'Manutenção',detalhe:'Manutenção #12 · ABC1D23',vencimento:'2026-12-05',valor:35.5,multa:0,recebido:0,parcela:4,parcelas:10}],
   parcelamentos:[{id:'d1',categoria:'manutencao',descricao:'Manutenção #12 · ABC1D23',parcelas:10,pagas:2,total:355,pago:71.5,proxima:'2026-12-03',valor_proxima:35.5,atrasadas:1}],
   pagos:[{tipo:'diaria',descricao:'ABC1D23',referencia:'2026-12-01',valor:145,recebido_em:'2026-12-01T15:00:00Z'}]},error:null};
  if(n==='app_perfil')return {data:{nome_completo:'ANA MARIA SOUZA',cpf:'12345678909',data_nascimento:'1990-05-20',contato_1_numero:'(92) 99999-0000',cidade:'MANAUS',uf:'AM',endereco:'RUA A',numero:'10',cnh_validade:'2028-01-31'},error:null};
  if(n==='app_extrato')return {data:{cobrancas:[],pagamentos:[{tipo:'diaria',descricao:'ABC1D23',referencia:'2026-12-02',valor:145,recebido_em:'2026-12-02T15:00:00Z'},{tipo:'caucao',descricao:'Caução · parcela 1',referencia:'2026-11-30',valor:25,recebido_em:'2026-11-30T15:00:00Z'}]},error:null};
  if(n==='app_documentos')return {data:{veiculo:[{nome:'CRLV 2026',tipo:'crlv',validade:'2026-12-31',bucket:'documentos-veiculos',path:'e/c/crlv.pdf'}],cnh:[{nome:'CNH',bucket:'documentos-clientes',path:'cli/cnh/a.jpg'}],
   contratos:[{nome:'Contrato',placa:'ABC1D23',data:'2026-11-01',assinado:true,bucket:'documentos-contratuais',path:'l/c.pdf'}],termos:[]},error:null};
  if(n==='app_historico')return {data:{locacoes:[{placa:'ABC1D23',veiculo:'FIAT MOBI',inicio:'2026-11-01',fim:null,diaria:145,fotos:[{bucket:'documentos-locacao',path:'l/f1.jpg',descricao:'Frente'},{bucket:'documentos-locacao',path:'l/f2.jpg',descricao:'Traseira'}]}],
   ocupacoes:[{placa:'OLD1A11',veiculo:'VW GOL',inicio:'2026-09-01',fim:'2026-10-31',diaria:120}],trocas:[{data:'2026-11-01T10:00:00Z',de:{placa:'OLD1A11'},para:{placa:'ABC1D23'},tipo:'permanente',motivo:'Manutenção',fotos:[]}]},error:null};
  return {data:null,error:{message:'inesperado'}};}};}`;
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{for(const viewport of [{width:375,height:812},{width:1280,height:800}]){
  const page=await browser.newPage({viewport});const erros=[],api=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://esm.sh/**',r=>r.fulfill({contentType:'text/javascript',body:supaMock}));
  await page.context().route('https://app.test/**',async r=>{const u=new URL(r.request().url());
   if(u.pathname==='/api/acesso'){const b=JSON.parse(r.request().postData());api.push(b);
    if(b.acao==='codigo')return r.fulfill({json:b.nascimento==='1990-05-20'?{ok:true,email:'an***@exemplo.test',nome:'Ana',ja_tem_senha:false}:{error:'Não encontramos um cadastro liberado com esse CPF e essa data de nascimento.'},status:b.nascimento==='1990-05-20'?200:400});
    if(b.acao==='senha')return r.fulfill({json:b.codigo==='482913'?{ok:true,sessao:{access_token:'at',refresh_token:'rt'}}:{error:'Código errado. Confira o número que chegou no seu WhatsApp. Restam 4 tentativa(s).'},status:b.codigo==='482913'?200:400});
    if(b.acao==='arquivos'){assert.match(r.request().headers().authorization,/^Bearer at/);return r.fulfill({json:{ok:true,urls:b.itens.map(i=>'https://app.test/arquivo/'+i.path.replace(/\//g,'_'))}});}
    if(b.acao==='entrar')return r.fulfill({json:b.senha==='senhasegura1234'?{ok:true,sessao:{access_token:'at2',refresh_token:'rt2'}}:{error:'CPF ou senha incorretos.'},status:b.senha==='senhasegura1234'?200:401});}
   if(u.pathname.startsWith('/arquivo/'))return r.fulfill({contentType:u.pathname.endsWith('.jpg')?'image/png':'application/pdf',body:u.pathname.endsWith('.jpg')?pixel:'%PDF-1.4'});
   const f=path.join(dir,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f))return r.fulfill({status:404,body:''});
   return r.fulfill({contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json'}[path.extname(f)]||'text/plain',body:fs.readFileSync(f)});});
  await page.goto('https://app.test/');await page.locator('#t-entrar').waitFor();assert.equal(await page.locator('#abas').isVisible(),false,'barra de baixo só depois do login');
  // Primeiro acesso
  await page.getByRole('button',{name:'Primeiro acesso ou esqueci a senha'}).click();
  await page.locator('#f-cpf [name=cpf]').fill('12345678909');assert.equal(await page.locator('#f-cpf [name=cpf]').inputValue(),'123.456.789-09','CPF formatado');
  await page.locator('#f-cpf [name=nascimento]').fill('1990-05-21');await page.getByRole('button',{name:'Receber código'}).click();
  await page.locator('#f-cpf .erro',{hasText:'Não encontramos'}).waitFor();
  await page.locator('#f-cpf [name=nascimento]').fill('1990-05-20');await page.getByRole('button',{name:'Receber código'}).click();
  await page.locator('#t-senha').waitFor();assert.match(await page.locator('#senha-sub').innerText(),/Ana, mandamos um código para o e-mail an\*\*\*@exemplo\.test \(confira também a caixa de spam\)/);
  await page.getByLabel('Código recebido').fill('111111');await page.getByLabel('Nova senha').fill('senhasegura1234');await page.getByLabel('Repita a senha').fill('senhasegura9999');
  await page.getByRole('button',{name:'Salvar senha e entrar'}).click();await page.locator('#f-senha .erro',{hasText:'não são iguais'}).waitFor();
  await page.getByLabel('Repita a senha').fill('senhasegura1234');await page.locator('#f-senha .erro:empty').waitFor({state:'attached'});await page.locator('#f-senha button[type=submit]:not([disabled])').waitFor();assert.equal(await page.getByLabel('Repita a senha').inputValue(),'senhasegura1234');await page.waitForTimeout(400);await page.getByRole('button',{name:'Salvar senha e entrar'}).click();await page.locator('#f-senha .erro',{hasText:'Restam 4'}).waitFor();
  await page.getByLabel('Código recebido').fill('482913');await page.getByRole('button',{name:'Salvar senha e entrar'}).click();
  await page.locator('#t-inicio').waitFor();
  assert.deepEqual(api.find(b=>b.acao==='senha'&&b.codigo==='482913'),{acao:'senha',cpf:'123.456.789-09',codigo:'482913',senha:'senhasegura1234'});
  // Financeiro (aba inicial)
  await page.locator('#aba-financeiro:not([hidden])').waitFor();assert.equal(await page.locator('[data-aba=financeiro]').getAttribute('aria-current'),'page');
  await page.locator('#fin .resumo').waitFor();let txt=await page.locator('#t-inicio').innerText();
  assert.match(txt,/Olá, Ana · ALQUILER/);
  assert.match(txt,/Para ficar em dia hoje\s*R\$\s336,50/,'atraso (156,50 + 35,00) + hoje (145,00)');
  assert.match(txt,/Em atraso\s*R\$\s191,50/);assert.match(txt,/Vence hoje\s*R\$\s145,00/);assert.match(txt,/Próximos 7 dias\s*R\$\s35,50/);
  assert.match(txt,/Você tem 2 pagamentos atrasados/);
  assert.equal(await page.locator('#fin li.atrasado').count(),2);assert.equal(await page.locator('#fin li.hoje').count(),1);
  assert.match(txt,/parcela 3 de 10/);assert.match(txt,/com multa/);assert.match(txt,/já pagou R\$\s0,50 de R\$\s35,50/);
  assert.match(txt,/O que você está pagando/);assert.match(txt,/2 de 10 parcelas pagas/);assert.match(txt,/1 parcela atrasada/);assert.match(txt,/R\$\s283,50\s*faltam/);
  assert.equal(await page.locator('#fin .barra i').evaluate(e=>e.style.width),'20%');
  await page.getByText('Ver o que já paguei (1)').click();assert.match(await page.locator('#fin details').innerText(),/referente a 01\/12\/2026 · pago em 01\/12\/2026/);
  // Tema escuro e de volta
  const fundo=()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor);const antes=await fundo();
  await page.getByRole('button',{name:'Trocar tema claro/escuro'}).click();assert.notEqual(await fundo(),antes,'tema escuro muda o fundo');
  await page.reload();await page.locator('#t-inicio').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.dataset.tema),'escuro','lembra o tema');
  await page.getByRole('button',{name:'Trocar tema claro/escuro'}).click();assert.equal(await page.evaluate(()=>document.documentElement.dataset.tema),'claro');
  assert.equal(await page.locator('#abas button svg').count(),4,'ícones de linha, sem emoji');assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(await page.locator('#abas').innerText()),'sem emoji colorido');
  // Perfil
  await page.getByRole('button',{name:'Perfil'}).click();await page.locator('#perfil-dados dt').first().waitFor();txt=await page.locator('#aba-perfil').innerText();
  assert.match(txt,/FIAT MOBI · ABC1D23/);assert.match(txt,/Diária: R\$\s145,00/);assert.match(txt,/123\.456\.789-09/);assert.match(txt,/20\/05\/1990/);assert.match(txt,/RUA A, 10/);assert.match(txt,/MANAUS - AM/);assert.match(txt,/31\/01\/2028/);
  assert.equal(await page.locator('#aba-financeiro').isHidden(),true,'troca de aba');
  // Documentos
  await page.getByRole('button',{name:'Documentos'}).click();await page.locator('#docs .docs').first().waitFor();txt=await page.locator('#docs').innerText();
  assert.match(txt,/CRLV 2026/);assert.match(txt,/válido até 31\/12\/2026/);assert.match(txt,/Minha CNH/);assert.match(txt,/Contrato[\s\S]*assinado/);assert.match(txt,/Nenhum termo disponível/);
  const [aba]=await Promise.all([page.context().waitForEvent('page'),page.locator('#docs li',{hasText:'CNH'}).getByRole('button',{name:'Abrir'}).click()]);
  await aba.waitForURL(/arquivo\/cli_cnh_a\.jpg/);await aba.close();
  assert.deepEqual(api.filter(b=>b.acao==='arquivos').at(-1).itens,[{bucket:'documentos-clientes',path:'cli/cnh/a.jpg'}]);
  // Histórico
  await page.getByRole('button',{name:'Histórico'}).click();await page.locator('.linha-tempo li').first().waitFor();
  assert.equal(await page.locator('.linha-tempo li').count(),3);txt=await page.locator('#hist').innerText();
  assert.match(txt,/Troca de carro · 01\/11\/2026/);assert.match(txt,/OLD1A11 → ABC1D23 · permanente · Manutenção/);assert.match(txt,/VW GOL · OLD1A11/);
  await page.getByRole('button',{name:'Ver fotos (2)'}).click();await page.locator('.fotos img').nth(1).waitFor();
  assert.equal(await page.locator('.fotos img').first().getAttribute('alt'),'Frente');
  await page.reload();await page.locator('#aba-historico:not([hidden])').waitFor();await page.getByRole('button',{name:'Financeiro'}).click();
  const largura=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);assert.ok(largura,'sem rolagem para o lado em '+viewport.width);
  // Sair e entrar com CPF + senha
  await page.getByRole('button',{name:'Sair'}).click();await page.locator('#t-entrar').waitFor();
  await page.locator('#f-entrar [name=cpf]').fill('12345678909');await page.locator('#f-entrar [name=senha]').fill('errada');await page.getByRole('button',{name:'Entrar'}).click();
  await page.locator('#f-entrar .erro',{hasText:'CPF ou senha incorretos'}).waitFor();
  await page.locator('#f-entrar [name=senha]').fill('senhasegura1234');await page.getByRole('button',{name:'Entrar'}).click();await page.locator('#t-inicio').waitFor();
  // Recarregar mantém o login
  await page.reload();await page.locator('#t-inicio').waitFor();
  assert.deepEqual(erros,[]);await page.close();}
  console.log('PASS browser: app do locatário — primeiro acesso com código, senha, parcelas em aberto, sair/entrar pelo CPF, celular e computador.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
