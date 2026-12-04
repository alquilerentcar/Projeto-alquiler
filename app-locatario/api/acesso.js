// Servidor do app do locatário (projeto Vercel separado). Ações: codigo, senha, entrar.
// Variáveis (na Vercel deste projeto; nunca no código nem no chat):
//  SUPABASE_SERVICE_ROLE_KEY  chave de serviço do mesmo Supabase do sistema
//  WHATSAPP_TOKEN             token permanente da Meta
//  WHATSAPP_NUMERO_ID         "Phone number ID" do número que manda o código
//  WHATSAPP_MODELO_CODIGO     nome do modelo de autenticação aprovado na Meta (padrão: codigo_acesso)
//  GMAIL_USER / GMAIL_APP_PASSWORD  e-mail da empresa e senha de app do Google (o código também vai por e-mail)
const SUPABASE_URL=process.env.SUPABASE_URL||'https://xtelzwclrzzlsqjecscl.supabase.co';
const ANON=process.env.SUPABASE_ANON_KEY||'sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3';
const GRAPH=()=>'https://graph.facebook.com/'+(process.env.WHATSAPP_GRAPH_VERSION||'v23.0');
const falha=(status,message)=>Object.assign(new Error(message),{status});

function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
async function lerJson(req){const partes=[];let n=0;for await(const c of req){n+=c.length;if(n>32768)throw falha(413,'Dados grandes demais.');partes.push(c);}
 try{return JSON.parse(Buffer.concat(partes).toString('utf8')||'{}');}catch{throw falha(400,'Dados inválidos.');}}
const ipDe=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim().slice(0,64)||null;

function servico(){const k=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!k)throw falha(503,'O app ainda não foi configurado. Fale com a locadora.');return {apikey:k,Authorization:'Bearer '+k,'Content-Type':'application/json'};}
async function rpc(nome,args){const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+nome,{method:'POST',headers:servico(),body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
 if(!r.ok){console.error('rpc',nome,r.status,(await r.text()).slice(0,200));throw falha(503,'Não foi possível conferir agora. Tente de novo em instantes.');}
 const t=await r.text();return t?JSON.parse(t):null;}

async function enviarWhatsapp(telefone,codigo){
 const token=process.env.WHATSAPP_TOKEN,numero=process.env.WHATSAPP_NUMERO_ID;
 if(!token||!numero)throw falha(503,'O envio do código pelo WhatsApp ainda não foi ligado. Fale com a locadora.');
 const modelo=process.env.WHATSAPP_MODELO_CODIGO||'codigo_acesso';
 const corpo={messaging_product:'whatsapp',to:telefone,type:'template',template:{name:modelo,language:{code:'pt_BR'},components:[
  {type:'body',parameters:[{type:'text',text:codigo}]},{type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:codigo}]}]}};
 let r,j;try{r=await fetch(GRAPH()+'/'+numero+'/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(corpo),signal:AbortSignal.timeout(20000)});j=await r.json().catch(()=>({}));}
 catch{throw falha(504,'O WhatsApp não respondeu. Tente de novo em instantes.');}
 if(!r.ok||j.error){console.error('whatsapp',r.status,j?.error?.code,j?.error?.message);throw falha(502,'Não foi possível mandar o código no WhatsApp agora. Fale com a locadora.');}}

// Código por e-mail, pelo Gmail da empresa (senha de app do Google).
let transporte=null;
async function enviarEmail(email,codigo,nome,empresa){
 if(!process.env.GMAIL_USER||!process.env.GMAIL_APP_PASSWORD)throw falha(503,'O envio do código por e-mail ainda não foi ligado.');
 if(!transporte)transporte=require('nodemailer').createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:process.env.GMAIL_USER.trim(),pass:String(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g,'')},connectionTimeout:20000,socketTimeout:30000});
 const emp=String(empresa||'Alquiler').replace(/[\r\n"<>]/g,' ').slice(0,80),quem=String(nome||'').replace(/[\r\n<>&"]/g,'').slice(0,40);
 try{await transporte.sendMail({from:{name:emp,address:process.env.GMAIL_USER.trim()},to:email,subject:`Seu código de acesso: ${codigo}`,
  text:`Olá${quem?', '+quem:''}! Seu código de acesso ao app da ${emp} é ${codigo}. Ele vale 10 minutos. Não compartilhe com ninguém. Se não foi você que pediu, ignore este e-mail.`,
  html:`<div style="font-family:Arial,sans-serif;font-size:15px;color:#17243b;line-height:1.5"><p>Olá${quem?', '+quem:''}!</p><p>Seu código de acesso ao app da ${emp} é:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;margin:8px 0">${codigo}</p><p>Ele vale <b>10 minutos</b>. Não compartilhe com ninguém.</p><p style="color:#5b6577">Se não foi você que pediu, ignore este e-mail.</p></div>`});}
 catch(e){transporte=null;console.error('gmail',e.code,e.responseCode);throw falha(502,'Não foi possível mandar o código por e-mail agora.');}}

async function entrarSupabase(email,senha){
 const r=await fetch(SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:ANON,'Content-Type':'application/json'},body:JSON.stringify({email,password:senha}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)return null;const j=await r.json();return {access_token:j.access_token,refresh_token:j.refresh_token,expires_in:j.expires_in};}

async function admin(caminho,metodo,corpo){
 const r=await fetch(SUPABASE_URL+'/auth/v1/admin/'+caminho,{method:metodo,headers:servico(),body:JSON.stringify(corpo),signal:AbortSignal.timeout(15000)});
 const j=await r.json().catch(()=>({}));if(!r.ok){console.error('auth admin',r.status,j?.msg||j?.message||j?.error_code);throw falha(503,'Não foi possível salvar a senha agora. Tente de novo.');}return j;}

const senhaValida=s=>typeof s==='string'&&s.length>=8&&s.length<=72&&/[A-Za-z]/.test(s)&&/\d/.test(s);
const nascimentoValido=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))&&!Number.isNaN(Date.parse(s+'T12:00:00Z'));
const MSG={nao_confere:'Não encontramos um cadastro liberado com esse CPF e essa data de nascimento. Confira os dados ou fale com a locadora.',
 limite:'Muitas tentativas. Espere uma hora e tente de novo, ou fale com a locadora.',sem_celular:'Seu cadastro está sem celular e sem e-mail. Fale com a locadora para atualizar.',
 codigo_errado:'Código errado. Confira o número que chegou no seu WhatsApp.',expirado:'Esse código venceu ou já foi usado. Peça um código novo.'};

// Arquivos (CNH, contratos, termos, CRLV, fotos): o banco confere, com o login do locatário, se cada um é dele;
// só então o servidor gera links que valem 5 minutos. Nada fica público.
const BUCKETS=new Set(['documentos-contratuais','documentos-veiculos','documentos-clientes','documentos-locacao','documentos-modelos','substituicoes-frota']);
async function arquivos(body,autorizacao){
 if(!/^Bearer [A-Za-z0-9._-]{20,}$/.test(String(autorizacao||'')))throw falha(401,'Entre de novo no app.');
 const itens=Array.isArray(body?.itens)?body.itens.slice(0,60).map(x=>({bucket:String(x?.bucket||''),path:String(x?.path||'')})):[];
 if(!itens.length||itens.some(x=>!BUCKETS.has(x.bucket)||!x.path||x.path.length>400||x.path.includes('..')))throw falha(400,'Arquivo inválido.');
 const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/app_arquivos_permitidos',{method:'POST',headers:{apikey:ANON,Authorization:autorizacao,'Content-Type':'application/json'},body:JSON.stringify({p_itens:itens}),signal:AbortSignal.timeout(15000)});
 if(r.status===401||r.status===403)throw falha(401,'Entre de novo no app.');
 if(!r.ok)throw falha(503,'Não foi possível abrir os arquivos agora.');
 const ok=await r.json();const h=servico();const urls=[];
 for(let i=0;i<itens.length;i++){if(ok[i]!==true){urls.push(null);continue;}
  const caminho=itens[i].path.split('/').map(encodeURIComponent).join('/');
  const s=await fetch(SUPABASE_URL+'/storage/v1/object/sign/'+itens[i].bucket+'/'+caminho,{method:'POST',headers:h,body:JSON.stringify({expiresIn:300}),signal:AbortSignal.timeout(15000)});
  const j=s.ok?await s.json().catch(()=>null):null;urls.push(j?.signedURL?SUPABASE_URL+'/storage/v1'+j.signedURL:null);}
 return {ok:true,urls};}

async function acao(body,ip,autorizacao){
 if(body?.acao==='arquivos')return arquivos(body,autorizacao);
 const cpf=String(body?.cpf||'').replace(/\D/g,'');if(cpf.length!==11)throw falha(400,'Informe os 11 números do CPF.');
 if(body.acao==='codigo'){
  if(!nascimentoValido(body.nascimento))throw falha(400,'Informe a data de nascimento.');
  const r=await rpc('app_codigo_pedir',{p_cpf:cpf,p_nascimento:body.nascimento,p_ip:ip});
  if(r?.situacao!=='enviar')throw falha(r?.situacao==='limite'?429:400,MSG[r?.situacao]||MSG.nao_confere);
  // Manda pelos dois canais do cadastro; basta um chegar.
  const t=await Promise.allSettled([r.telefone?enviarWhatsapp(r.telefone,r.codigo):Promise.reject(falha(400,'sem celular')),r.email?enviarEmail(r.email,r.codigo,r.primeiro_nome,r.empresa):Promise.reject(falha(400,'sem e-mail'))]);
  const whatsapp=t[0].status==='fulfilled',email=t[1].status==='fulfilled';
  if(!whatsapp&&!email)throw falha(502,'Não foi possível mandar o código agora (WhatsApp e e-mail). Tente de novo em instantes ou fale com a locadora.');
  return {ok:true,final:whatsapp?r.telefone_final:null,email:email?r.email_mascara:null,nome:r.primeiro_nome,ja_tem_senha:r.ja_tem_senha};}
 if(body.acao==='senha'){
  if(!/^\d{6}$/.test(String(body.codigo||'')))throw falha(400,'O código tem 6 números.');
  if(!senhaValida(body.senha))throw falha(400,'A senha precisa ter pelo menos 8 caracteres, com letras e números.');
  const r=await rpc('app_codigo_conferir',{p_cpf:cpf,p_codigo:String(body.codigo),p_ip:ip});
  if(r?.situacao!=='ok')throw falha(400,(MSG[r?.situacao]||MSG.expirado)+(r?.restam!=null?` Restam ${r.restam} tentativa(s).`:''));
  let authId=r.auth_user_id;
  if(authId)await admin('users/'+authId,'PUT',{password:body.senha});
  else{const u=await admin('users','POST',{email:r.email_login,password:body.senha,email_confirm:true,app_metadata:{tipo:'locatario'}});authId=u.id;
   await rpc('app_vincular_login',{p_empresa:r.empresa_id,p_cliente:r.cliente_id,p_auth:authId});}
  const sessao=await entrarSupabase(r.email_login,body.senha);if(!sessao)throw falha(503,'Senha salva. Entre com o CPF e a nova senha.');
  return {ok:true,sessao};}
 if(body.acao==='entrar'){
  if(typeof body.senha!=='string'||!body.senha)throw falha(400,'Informe a senha.');
  const r=await rpc('app_login_cpf',{p_cpf:cpf,p_ip:ip});
  if(r?.situacao==='limite')throw falha(429,MSG.limite);
  const sessao=r?.situacao==='ok'?await entrarSupabase(r.email_login,body.senha):null;
  await rpc('app_login_resultado',{p_cpf:cpf,p_ip:ip,p_ok:Boolean(sessao)}).catch(()=>{});
  if(!sessao)throw falha(401,'CPF ou senha incorretos. Se é o seu primeiro acesso, toque em "Primeiro acesso".');
  return {ok:true,sessao};}
 throw falha(400,'Ação inválida.');}

module.exports=async function handler(req,res){
 if(req.method!=='POST')return json(res,405,{error:'Método não permitido.'});
 try{return json(res,200,await acao(await lerJson(req),ipDe(req),req.headers.authorization));}
 catch(e){return json(res,e.status||500,{error:e.status?e.message:'Erro inesperado. Tente de novo.'});}};
module.exports.acao=acao;
