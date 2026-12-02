// WhatsApp pela API oficial da Meta (Cloud API).
// Variáveis na Vercel (nunca no código nem no chat):
//  WHATSAPP_TOKEN         token permanente do "usuário do sistema" do Business Manager
//  WHATSAPP_APP_SECRET    "Chave secreta do app" (confere que o aviso veio mesmo da Meta)
//  WHATSAPP_VERIFY_TOKEN  frase qualquer, a mesma colocada no painel da Meta ao ligar o webhook
//  WHATSAPP_GRAPH_VERSION opcional (padrão v23.0)
const crypto=require('node:crypto');
const GRAPH=()=>'https://graph.facebook.com/'+(process.env.WHATSAPP_GRAPH_VERSION||'v23.0');
const TIPOS_DOC={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};

function configurado(){return Boolean(process.env.WHATSAPP_TOKEN&&process.env.WHATSAPP_APP_SECRET&&process.env.WHATSAPP_VERIFY_TOKEN);}

// Meta liga o webhook com GET ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
function verificar(params){
 const esperado=process.env.WHATSAPP_VERIFY_TOKEN||'';
 if(!esperado||params.get('hub.mode')!=='subscribe')return null;
 const t=Buffer.from(params.get('hub.verify_token')||''),e=Buffer.from(esperado);
 if(t.length!==e.length||!crypto.timingSafeEqual(t,e))return null;
 return params.get('hub.challenge')||'';}

// Cabeçalho X-Hub-Signature-256: sha256=<hmac do corpo com a chave secreta do app>.
function assinaturaValida(corpo,cabecalho){
 const segredo=process.env.WHATSAPP_APP_SECRET||'';
 if(!segredo||!/^sha256=[0-9a-f]{64}$/.test(String(cabecalho||'')))return false;
 const a=Buffer.from(cabecalho.slice(7),'hex'),b=crypto.createHmac('sha256',segredo).update(corpo).digest();
 return a.length===b.length&&crypto.timingSafeEqual(a,b);}

const so=(v,n)=>v==null?null:String(v).slice(0,n);
// Transforma o aviso da Meta em mensagens recebidas e mudanças de status (entregue, lida, falhou).
function extrair(payload){
 const mensagens=[],status=[];
 for(const entry of payload?.entry||[])for(const ch of entry?.changes||[]){
  const v=ch?.value||{},pid=String(v.metadata?.phone_number_id||'');if(!pid)continue;
  const nomes=new Map((v.contacts||[]).map(c=>[String(c.wa_id),c.profile?.name]));
  for(const m of v.messages||[]){
   const tipo=String(m.type||'desconhecido'),corpo=m[tipo]||{};
   const texto=tipo==='text'?m.text?.body:tipo==='button'?m.button?.text:tipo==='interactive'?(m.interactive?.button_reply?.title||m.interactive?.list_reply?.title):corpo.caption;
   mensagens.push({phone_number_id:pid,contato:String(m.from||'').replace(/\D/g,''),contato_nome:so(nomes.get(String(m.from)),120),tipo:so(tipo,20),texto:so(texto,4096),
    arquivo_nome:so(corpo.filename,200),media_id:so(corpo.id,100),wamid:so(m.id,200),criado_em:m.timestamp?new Date(Number(m.timestamp)*1000).toISOString():new Date().toISOString()});}
  for(const s of v.statuses||[])status.push({wamid:so(s.id,200),status:so(s.status,20),erro:s.errors?.length?so(s.errors.map(e=>e.title||e.message||e.code).join('; '),500):null,
   status_em:s.timestamp?new Date(Number(s.timestamp)*1000).toISOString():new Date().toISOString()});}
 return {mensagens:mensagens.filter(m=>/^[0-9]{8,15}$/.test(m.contato)&&m.wamid),status:status.filter(s=>s.wamid)};}

// Grava o que chegou (com a chave de serviço: a Meta não tem login no sistema).
async function receber(payload,{supabaseUrl,serviceKey}){
 const {mensagens,status}=extrair(payload);if(!mensagens.length&&!status.length)return {mensagens:0,status:0};
 const h={apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'};
 let gravadas=0;
 if(mensagens.length){
  const ids=[...new Set(mensagens.map(m=>m.phone_number_id))];
  const r=await fetch(supabaseUrl+'/rest/v1/whatsapp_numeros?select=id,empresa_id,phone_number_id&phone_number_id=in.('+ids.join(',')+')',{headers:h,signal:AbortSignal.timeout(10000)});
  const numeros=new Map((r.ok?await r.json():[]).map(n=>[n.phone_number_id,n]));
  const linhas=mensagens.filter(m=>numeros.has(m.phone_number_id)).map(({phone_number_id,...m})=>({...m,empresa_id:numeros.get(phone_number_id).empresa_id,numero_id:numeros.get(phone_number_id).id,direcao:'entrada',status:'recebido'}));
  if(linhas.length){const w=await fetch(supabaseUrl+'/rest/v1/whatsapp_mensagens?on_conflict=wamid',{method:'POST',headers:{...h,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(linhas),signal:AbortSignal.timeout(10000)});
   if(!w.ok)throw Object.assign(new Error('Falha ao gravar mensagens.'),{status:500});gravadas=linhas.length;}}
 for(const s of status){const {wamid,...resto}=s;
  await fetch(supabaseUrl+'/rest/v1/whatsapp_mensagens?direcao=eq.saida&wamid=eq.'+encodeURIComponent(wamid),{method:'PATCH',headers:{...h,Prefer:'return=minimal'},body:JSON.stringify(resto),signal:AbortSignal.timeout(10000)}).catch(()=>{});}
 return {mensagens:gravadas,status:status.length};}

function erroMeta(j,st){
 const e=j?.error||{},c=Number(e.code);
 if(c===131047||c===131026&&/24/.test(e.message||''))return 'Passaram 24 horas desde a última mensagem da pessoa. Para puxar a conversa é preciso um modelo aprovado pela Meta.';
 if(c===190||st===401)return 'A chave do WhatsApp (WHATSAPP_TOKEN) venceu ou está errada. Gere outra no Business Manager e troque na Vercel.';
 if(c===131030)return 'Este número ainda não está liberado para receber (no modo de teste, cadastre-o na lista de destinatários da Meta).';
 if(c===100&&/phone_number_id|Unsupported post request/i.test(e.message||''))return 'O ID do número do WhatsApp está errado. Confira em Administração → WhatsApp.';
 return 'A Meta recusou o envio'+(e.message?': '+String(e.message).slice(0,200):'.');}

async function graph(caminho,init){
 let r,j;try{r=await fetch(GRAPH()+caminho,{...init,headers:{Authorization:'Bearer '+process.env.WHATSAPP_TOKEN,...(init.headers||{})},signal:AbortSignal.timeout(60000)});j=await r.json().catch(()=>({}));}
 catch{throw Object.assign(new Error('Sem resposta da Meta. Confira se a mensagem chegou antes de reenviar.'),{status:504});}
 if(!r.ok||j.error)throw Object.assign(new Error(erroMeta(j,r.status)),{status:502,meta:true});
 return j;}

// Envia texto e/ou um arquivo (PDF ou foto). arquivo: {buffer, tipo, nome}.
async function enviar({phoneNumberId,para,texto,arquivo}){
 if(!configurado())throw Object.assign(new Error('O WhatsApp ainda não foi ligado no servidor (faltam as chaves da Meta na Vercel).'),{status:503});
 const to=String(para||'').replace(/\D/g,'');if(!/^[0-9]{12,15}$/.test(to))throw Object.assign(new Error('Telefone inválido: use DDI + DDD + número (ex.: 5592999999999).'),{status:400});
 let corpo;
 if(arquivo){
  if(!TIPOS_DOC[arquivo.tipo])throw Object.assign(new Error('Envie PDF ou foto (JPG, PNG, WEBP).'),{status:400});
  if(!arquivo.buffer?.length||arquivo.buffer.length>16*1024*1024)throw Object.assign(new Error('Arquivo vazio ou maior que 16 MB.'),{status:413});
  const f=new FormData();f.append('messaging_product','whatsapp');f.append('type',arquivo.tipo);f.append('file',new Blob([arquivo.buffer],{type:arquivo.tipo}),arquivo.nome||('arquivo.'+TIPOS_DOC[arquivo.tipo]));
  const m=await graph('/'+phoneNumberId+'/media',{method:'POST',body:f});
  const legenda=texto?String(texto).slice(0,1024):undefined;
  corpo=arquivo.tipo==='application/pdf'?{type:'document',document:{id:m.id,filename:String(arquivo.nome||'documento.pdf').slice(0,200),...(legenda?{caption:legenda}:{})}}:{type:'image',image:{id:m.id,...(legenda?{caption:legenda}:{})}};
 }else{
  const t=String(texto||'').trim();if(!t)throw Object.assign(new Error('Escreva a mensagem.'),{status:400});
  corpo={type:'text',text:{body:t.slice(0,4096),preview_url:true}};}
 const j=await graph('/'+phoneNumberId+'/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to,...corpo})});
 return {wamid:j.messages?.[0]?.id||null,tipo:corpo.type};}

module.exports={configurado,verificar,assinaturaValida,extrair,receber,enviar,erroMeta,TIPOS_DOC};
