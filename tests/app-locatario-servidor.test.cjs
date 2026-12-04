// Servidor do app do locatário com Supabase e WhatsApp simulados: código vai pelo modelo do WhatsApp,
// senha cria o login (ou troca a senha), entrar usa o CPF, e o código nunca volta para o navegador.
const assert=require('node:assert/strict');
process.env.SUPABASE_SERVICE_ROLE_KEY='srv-teste';process.env.GMAIL_USER='empresa@exemplo.test';process.env.GMAIL_APP_PASSWORD='abcd efgh ijkl mnop';
const emails=[];let falharEmail=false,falharWa=false;
require.cache[require.resolve('nodemailer')]={id:'nodemailer',filename:'nodemailer',loaded:true,exports:{createTransport:cfg=>({sendMail:async m=>{if(falharEmail)throw Object.assign(new Error('x'),{code:'EAUTH'});emails.push({cfg,m});}})}};process.env.WHATSAPP_TOKEN='wa-teste';process.env.WHATSAPP_NUMERO_ID='999';
const chamadas=[];let situacao='enviar',conferir={situacao:'ok',empresa_id:'e1',cliente_id:'c1',auth_user_id:null,email_login:'locatario.c1@app.grupoalquiler.com.br'},senhaCerta='senha1234';
global.fetch=async(url,init={})=>{url=String(url);const body=init.body&&typeof init.body==='string'?JSON.parse(init.body):null;chamadas.push({url,method:init.method,headers:init.headers,body});
 const ok=(j,st=200)=>new Response(JSON.stringify(j),{status:st,headers:{'content-type':'application/json'}});
 if(url.endsWith('/rpc/app_codigo_pedir'))return ok(situacao==='enviar'?{situacao,codigo:'482913',telefone:'5592999990000',telefone_final:'0000',email:'ana@exemplo.test',email_mascara:'an***@exemplo.test',primeiro_nome:'Ana',empresa:'ALQUILER',ja_tem_senha:false}:{situacao});
 if(url.endsWith('/rpc/app_codigo_conferir'))return ok(conferir);
 if(url.endsWith('/rpc/app_vincular_login'))return new Response('',{status:200});
 if(url.endsWith('/rpc/app_login_cpf'))return ok({situacao:'ok',email_login:'locatario.c1@app.grupoalquiler.com.br'});
 if(url.endsWith('/rpc/app_login_resultado'))return new Response('',{status:200});
 if(url.endsWith('/auth/v1/admin/users'))return ok({id:'auth-novo'});
 if(url.includes('/auth/v1/admin/users/'))return ok({id:'auth-velho'});
 if(url.includes('/auth/v1/token'))return body.password===senhaCerta?ok({access_token:'at',refresh_token:'rt',expires_in:3600}):ok({error:'invalid_grant'},400);
 if(url.endsWith('/rpc/app_arquivos_permitidos'))return ok(body.p_itens.map(x=>x.path.startsWith('meu/')));
 if(url.includes('/storage/v1/object/sign/'))return ok({signedURL:'/object/sign/'+url.split('/object/sign/')[1]+'?token=t'});
 if(url.endsWith('/999/messages'))return falharWa?ok({error:{code:132001,message:'Template does not exist'}},400):ok({messages:[{id:'wamid.X'}]});
 return ok({error:'inesperado '+url},500);};
const {acao}=require('../app-locatario/api/acesso.js'),handler=require('../app-locatario/api/acesso.js');
const tenta=async(b)=>{try{return await acao(b,'1.2.3.4');}catch(e){return {erro:e.message,status:e.status};}};
(async()=>{
 // Código
 let r=await tenta({acao:'codigo',cpf:'123.456.789-09',nascimento:'1990-05-20'});
 assert.deepEqual(r,{ok:true,final:'0000',email:'an***@exemplo.test',nome:'Ana',ja_tem_senha:false});assert.ok(!JSON.stringify(r).includes('482913'),'código não volta para o navegador');
 const wa=chamadas.find(c=>c.url.endsWith('/999/messages'));assert.equal(wa.headers.Authorization,'Bearer wa-teste');assert.equal(wa.body.to,'5592999990000');
 assert.equal(wa.body.template.name,'codigo_acesso');assert.equal(wa.body.template.components[0].parameters[0].text,'482913');
 const ped=chamadas.find(c=>c.url.endsWith('/rpc/app_codigo_pedir'));assert.equal(ped.headers.Authorization,'Bearer srv-teste');assert.equal(ped.body.p_cpf,'12345678909');assert.equal(ped.body.p_ip,'1.2.3.4');
 assert.equal(emails[0].m.to,'ana@exemplo.test');assert.match(emails[0].m.subject,/482913/);assert.match(emails[0].m.html,/482913/);assert.equal(emails[0].m.from.address,'empresa@exemplo.test');
 // Modelo do WhatsApp ainda não aprovado: o e-mail basta
 falharWa=true;r=await tenta({acao:'codigo',cpf:'12345678909',nascimento:'1990-05-20'});assert.equal(r.final,null);assert.equal(r.email,'an***@exemplo.test');
 falharEmail=true;r=await tenta({acao:'codigo',cpf:'12345678909',nascimento:'1990-05-20'});assert.match(r.erro,/WhatsApp e e-mail/);falharWa=false;falharEmail=false;
 situacao='nao_confere';r=await tenta({acao:'codigo',cpf:'12345678909',nascimento:'1990-05-20'});assert.match(r.erro,/Não encontramos/);
 situacao='limite';r=await tenta({acao:'codigo',cpf:'12345678909',nascimento:'1990-05-20'});assert.equal(r.status,429);
 r=await tenta({acao:'codigo',cpf:'123',nascimento:'1990-05-20'});assert.match(r.erro,/11 números/);
 // Senha nova
 r=await tenta({acao:'senha',cpf:'12345678909',codigo:'482913',senha:'curta'});assert.match(r.erro,/8 caracteres/);
 r=await tenta({acao:'senha',cpf:'12345678909',codigo:'482913',senha:senhaCerta});assert.deepEqual(r.sessao,{access_token:'at',refresh_token:'rt',expires_in:3600});
 const cria=chamadas.find(c=>c.url.endsWith('/auth/v1/admin/users'));assert.equal(cria.body.email,'locatario.c1@app.grupoalquiler.com.br');assert.equal(cria.body.email_confirm,true);assert.equal(cria.body.app_metadata.tipo,'locatario');
 assert.deepEqual(chamadas.find(c=>c.url.endsWith('/rpc/app_vincular_login')).body,{p_empresa:'e1',p_cliente:'c1',p_auth:'auth-novo'});
 // Esqueci a senha: troca a senha do login que já existe
 conferir={...conferir,auth_user_id:'auth-velho'};r=await tenta({acao:'senha',cpf:'12345678909',codigo:'482913',senha:senhaCerta});assert.ok(r.sessao);
 const troca=chamadas.find(c=>c.url.endsWith('/auth/v1/admin/users/auth-velho'));assert.equal(troca.method,'PUT');assert.equal(troca.body.password,senhaCerta);
 conferir={situacao:'codigo_errado',restam:3};r=await tenta({acao:'senha',cpf:'12345678909',codigo:'000000',senha:senhaCerta});assert.match(r.erro,/Código errado.*Restam 3/);
 // Entrar
 r=await tenta({acao:'entrar',cpf:'123.456.789-09',senha:senhaCerta});assert.ok(r.sessao);
 assert.equal(chamadas.filter(c=>c.url.endsWith('/rpc/app_login_resultado')).at(-1).body.p_ok,true);
 r=await tenta({acao:'entrar',cpf:'12345678909',senha:'errada123'});assert.equal(r.status,401);assert.match(r.erro,/CPF ou senha incorretos/);
 assert.equal(chamadas.filter(c=>c.url.endsWith('/rpc/app_login_resultado')).at(-1).body.p_ok,false,'erro de senha conta no limite');
 assert.ok(!chamadas.some(c=>c.url.includes('/token')&&c.headers.apikey==='srv-teste'),'login do locatário não usa a chave de serviço');
 // Arquivos: o banco confere com o login do locatário; só o que é dele ganha link de 5 minutos
 const tentaArq=async(b,auth)=>{try{return await acao(b,'1.2.3.4',auth);}catch(e){return {erro:e.message,status:e.status};}};
 r=await tentaArq({acao:'arquivos',itens:[{bucket:'documentos-clientes',path:'meu/cnh/a.jpg'},{bucket:'documentos-clientes',path:'outro/cnh/b.jpg'}]},'Bearer token-do-locatario-123456');
 assert.equal(r.urls.length,2);assert.match(r.urls[0],/\/storage\/v1\/object\/sign\/documentos-clientes\/meu\/cnh\/a\.jpg\?token=t$/);assert.equal(r.urls[1],null,'arquivo de outro não ganha link');
 const conf=chamadas.filter(c=>c.url.endsWith('/rpc/app_arquivos_permitidos')).at(-1);assert.equal(conf.headers.Authorization,'Bearer token-do-locatario-123456','confere com o login do locatário');
 const assin=chamadas.filter(c=>c.url.includes('/object/sign/'));assert.equal(assin.length,1);assert.equal(assin[0].headers.Authorization,'Bearer srv-teste');assert.equal(assin[0].body.expiresIn,300);
 assert.equal((await tentaArq({acao:'arquivos',itens:[{bucket:'documentos-clientes',path:'meu/a.jpg'}]},undefined)).status,401,'sem login não abre');
 assert.equal((await tentaArq({acao:'arquivos',itens:[{bucket:'certificados-digitais',path:'meu/a'}]},'Bearer token-do-locatario-123456')).status,400,'pasta fora da lista');
 assert.equal((await tentaArq({acao:'arquivos',itens:[{bucket:'documentos-clientes',path:'meu/../x'}]},'Bearer token-do-locatario-123456')).status,400);
 // Handler
 const res={writeHead(s){this.s=s;},end(b){this.b=b;}};await handler({method:'GET',headers:{}},res);assert.equal(res.s,405);
 console.log('PASS servidor: app do locatário — código pelo modelo do WhatsApp sem voltar ao navegador, senha cria/troca o login, entrar pelo CPF com limite.');
})().catch(e=>{console.error(e);process.exit(1);});
