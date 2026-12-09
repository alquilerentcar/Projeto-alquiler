// Cadastro feito pelo próprio locatário, pelo link que a locadora mandou (/cadastro#c=CÓDIGO). Sem login.
// O código fica depois do # (não vai para o servidor nos acessos); os dados só entram pela função do banco,
// que confere o link, filtra os campos e deixa o cadastro aguardando a conferência da locadora.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {validCpf,validPhone,validEmail,formatCpf,formatPhone,onlyDigits,normalizePhone,upperName} from './cadastro-core.mjs';
import {montarNacionalidade} from './nacionalidade.mjs?v=20261205';

const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3',{auth:{persistSession:false,autoRefreshToken:false}});
const $=s=>document.querySelector(s),form=$('#cp-form'),aviso=$('#cp-aviso'),erro=$('#cp-erro');
montarNacionalidade(form.elements.nacionalidade,{padrao:'brasileiro(a)'});
// Link individual: /cadastro#c=CÓDIGO. Link fixo da empresa (para a IA/WhatsApp): /cadastro?l=CÓDIGO ou #l=CÓDIGO.
let token=new URLSearchParams(location.hash.slice(1)).get('c')||'';
const codigoFixo=(new URLSearchParams(location.search).get('l')||new URLSearchParams(location.hash.slice(1)).get('l')||'').toLowerCase();
const CHAVE_FIXO='bgsys:cadastro-fixo:'+codigoFixo;
const lerSessao=()=>{try{return sessionStorage.getItem(CHAVE_FIXO)||'';}catch{return '';}};
const gravarSessao=v=>{try{v?sessionStorage.setItem(CHAVE_FIXO,v):sessionStorage.removeItem(CHAVE_FIXO);}catch{}};
const DOCS=[['cnh','CNH'],['rg','RG'],['comprovante','comprovante de residência']],TIPOS={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
let convite=null;const enviados={};

function mostrarAviso(icone,titulo,texto){form.hidden=true;$('#cp-sub').textContent='';aviso.hidden=false;aviso.className='cp-cartao cp-ok';aviso.replaceChildren();
 const i=document.createElement('div');i.className='cp-icone';const ICONES={'✅':'M20 6 9 17l-5-5','⚠️':'M12 3 2 20h20L12 3zM12 10v4M12 17h.01','🔗':'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1','⏰':'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z','⏳':'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9'};const d=ICONES[icone];if(d){i.innerHTML='<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';}else i.textContent=icone;const h=document.createElement('h2');h.textContent=titulo;const p=document.createElement('p');p.textContent=texto;aviso.append(i,h,p);}

// Depois de enviar: botão que abre o WhatsApp da locadora com "Já finalizei meu cadastro" e o nome informado.
export function linkAviso(numero,nome){const txt='Olá! Já finalizei meu cadastro. Nome: '+String(nome||'').trim();let n=String(numero||'').replace(/[^0-9]/g,'');if(n&&n.length<=11)n='55'+n;
 return 'https://wa.me/'+(n||'')+'?text='+encodeURIComponent(txt);}
function avisarWhatsapp(nome){const a=document.createElement('a');a.className='cp-botao cp-whatsapp';a.href=linkAviso(convite?.whatsapp,nome);a.target='_blank';a.rel='noopener';
 a.textContent='Avisar no WhatsApp que finalizei';aviso.append(a);}

async function abrir(){
 if(codigoFixo&&!token){
  if(!/^[0-9a-f]{20}$/.test(codigoFixo))return mostrarAviso('🔗','Link incompleto','Abra o link exatamente como a locadora enviou.');
  // Recarregar a página continua o mesmo cadastro (não cria outro).
  const salvo=lerSessao();
  if(/^[0-9a-f]{64}$/.test(salvo)){const {data:v}=await db.rpc('cadastro_publico_abrir',{p_token:salvo});if(v?.situacao==='aberto'||v?.situacao==='enviado')token=salvo;else gravarSessao('');}
  if(!token){const {data:n,error:er}=await db.rpc('cadastro_link_abrir',{p_codigo:codigoFixo});
   if(er)return mostrarAviso('⚠️','Não foi possível abrir','Confira sua internet e tente de novo em instantes.');
   if(n?.situacao==='limite')return mostrarAviso('⏳','Muitos acessos agora','Tente de novo daqui a uma hora ou fale com a locadora.');
   if(n?.situacao!=='aberto'||!n.token)return mostrarAviso('🔗','Link inválido','Este link não vale mais. Peça o link novo à locadora.');
   token=n.token;gravarSessao(token);}
 }
 if(!/^[0-9a-f]{64}$/.test(token))return mostrarAviso('🔗','Link incompleto','Abra o link exatamente como a locadora enviou. Se continuar assim, peça um novo.');
 const {data,error}=await db.rpc('cadastro_publico_abrir',{p_token:token});
 if(error)return mostrarAviso('⚠️','Não foi possível abrir','Confira sua internet e tente de novo em instantes.');
 if(data?.empresa){$('#cp-empresa').textContent=data.empresa;document.title='Cadastro · '+data.empresa;}
 if(data?.situacao==='enviado')return mostrarAviso('✅','Cadastro já enviado','A locadora vai conferir seus dados. Se precisar corrigir algo, fale com ela.');
 if(data?.situacao==='vencido')return mostrarAviso('⏰','Link vencido','Este link passou do prazo de 7 dias. Peça um novo à locadora.');
 if(data?.situacao!=='aberto'||!data.id)return mostrarAviso('🔗','Link inválido','Este link não vale mais. Peça um novo à locadora.');
 convite=data;$('#cp-sub').textContent='Preencha seus dados para a locação. Leva uns 5 minutos. Os campos com * são obrigatórios.';
 if(data.nome&&!form.elements.nome_completo.value)form.elements.nome_completo.value=data.nome;
 form.hidden=false;
}

// Formatação e endereço pelo CEP.
// CPF: só alerta quando os dígitos não batem; o envio continua liberado.
const avisoCpf=document.createElement('small');avisoCpf.className='cp-alerta-cpf';avisoCpf.setAttribute('role','status');avisoCpf.style.cssText='display:block;color:#b42318;font-weight:600;margin-top:4px';form.elements.cpf.after(avisoCpf);
form.elements.cpf.addEventListener('blur',e=>{e.target.value=formatCpf(e.target.value);const d=onlyDigits(e.target.value);avisoCpf.textContent=d.length===11&&!validCpf(d)?'CPF inválido: confira os números. Se estiver certo, pode enviar assim mesmo.':'';});
for(const n of ['contato_1_numero','contato_2_numero','contato_3_numero','contato_4_numero'])form.elements[n].addEventListener('blur',e=>{if(e.target.value)e.target.value=formatPhone(e.target.value);});
form.elements.uf.addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z]/g,'');});
form.elements.cep.addEventListener('blur',async e=>{const cep=onlyDigits(e.target.value);if(cep.length!==8)return;e.target.value=cep.replace(/(\d{5})(\d{3})/,'$1-$2');
 try{const r=await fetch('https://viacep.com.br/ws/'+cep+'/json/',{signal:AbortSignal.timeout(6000)});const j=await r.json();if(j.erro)return;
  const f=form.elements,set=(n,v)=>{if(v&&!f[n].value)f[n].value=v;};set('endereco',j.logradouro);set('bairro',j.bairro);set('cidade',j.localidade);set('uf',j.uf);if(j.logradouro)f.numero.focus();}catch{}});

// Tipo do arquivo: no celular o PDF costuma vir sem tipo (ou como "octet-stream"); confere pelo conteúdo e pelo nome.
async function tipoDoArquivo(f){
 if(TIPOS[f.type])return f.type;
 let b=new Uint8Array(0);try{b=new Uint8Array(await f.slice(0,12).arrayBuffer());}catch{}
 const ini=(...x)=>x.every((v,i)=>b[i]===v);
 if(ini(0x25,0x50,0x44,0x46))return 'application/pdf';
 if(ini(0xFF,0xD8,0xFF))return 'image/jpeg';
 if(ini(0x89,0x50,0x4E,0x47))return 'image/png';
 if(ini(0x52,0x49,0x46,0x46)&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50)return 'image/webp';
 const ext=String(f.name||'').toLowerCase().split('.').pop();
 return {pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[ext]||null;}

// Arquivos: sobem assim que a pessoa escolhe (para o envio final ficar rápido).
for(const [doc,nome] of DOCS){const input=form.elements['arq_'+doc],info=input.parentElement.querySelector('small');
 input.addEventListener('change',async()=>{const f=input.files[0];delete enviados[doc];info.className='';info.textContent='';if(!f)return;
  const tipo=await tipoDoArquivo(f);
  if(!tipo){info.className='erro';info.textContent=/heic|heif/i.test(f.type+f.name)?'Foto do iPhone (HEIC) não é aceita. Tire um print da foto ou envie em PDF.':'Use foto (JPG, PNG) ou PDF.';input.value='';return;}
  if(f.size>10*1024*1024){info.className='erro';info.textContent='Arquivo maior que 10 MB. Envie uma foto da CNH ou um PDF menor.';input.value='';return;}
  info.textContent='Enviando…';const caminho=`${convite.id}/${doc}/${crypto.randomUUID()}.${TIPOS[tipo]}`;
  const corpo=f.type===tipo?f:new Blob([f],{type:tipo});
  const {error}=await db.storage.from('cadastro-convites').upload(caminho,corpo,{contentType:tipo,upsert:false});
  if(error){info.className='erro';info.textContent='Não foi possível enviar a '+nome+'. Tente de novo.'+(error.message?' ('+error.message+')':'');input.value='';return;}
  enviados[doc]=caminho;info.textContent='✓ '+nome.charAt(0).toUpperCase()+nome.slice(1)+' recebida';});}

function conferir(d){const f=form.elements;form.querySelectorAll('.cp-invalido').forEach(x=>x.classList.remove('cp-invalido'));
 const falha=(campo,msg)=>{f[campo]?.classList.add('cp-invalido');f[campo]?.focus();return msg;};
 if(d.nome_completo.split(' ').length<2)return falha('nome_completo','Informe o nome completo.');
 if(d.cpf.length!==11)return falha('cpf','O CPF tem 11 números.');
 if(!validPhone(d.contato_1_numero))return falha('contato_1_numero','Confira o telefone com DDD.');
 if(d.email&&!validEmail(d.email))return falha('email','Confira o e-mail.');
 for(const n of ['contato_2_numero','contato_3_numero','contato_4_numero'])if(d[n]&&!validPhone(d[n]))return falha(n,'Confira o telefone do contato de referência.');
 if(d.cep&&d.cep.length!==8)return falha('cep','O CEP tem 8 números.');
 if(!enviados.cnh)return falha('arq_cnh','Anexe a foto da CNH.');
 if(DOCS.some(([doc])=>form.elements['arq_'+doc].files[0]&&!enviados[doc]))return 'Espere os documentos terminarem de enviar.';
 if(!f.aceite.checked)return falha('aceite','Marque a confirmação no fim do formulário.');
 return null;}

form.addEventListener('submit',async e=>{e.preventDefault();erro.textContent='';const f=form.elements,botao=form.querySelector('button[type=submit]');if(botao.disabled)return;
 const v=n=>String(f[n]?.value||'').trim();
 const d={nome_completo:upperName(v('nome_completo')),cpf:onlyDigits(v('cpf')),data_nascimento:v('data_nascimento'),rg:v('rg'),cnh:onlyDigits(v('cnh')),estado_civil:v('estado_civil'),profissao:v('profissao'),
  nacionalidade:v('nacionalidade'),contato_1_numero:normalizePhone(v('contato_1_numero')),contato_1_responsavel:upperName(v('nome_completo')),email:v('email').toLowerCase(),nome_mae:upperName(v('nome_mae')),nome_pai:upperName(v('nome_pai')),
  cep:onlyDigits(v('cep')),endereco:v('endereco'),numero:v('numero'),complemento:v('complemento'),bairro:v('bairro'),cidade:v('cidade'),uf:v('uf').toUpperCase(),
  contato_2_responsavel:upperName(v('contato_2_responsavel')),contato_2_numero:normalizePhone(v('contato_2_numero')),contato_3_responsavel:upperName(v('contato_3_responsavel')),contato_3_numero:normalizePhone(v('contato_3_numero')),contato_4_responsavel:upperName(v('contato_4_responsavel')),contato_4_numero:normalizePhone(v('contato_4_numero'))};
 const problema=conferir(d);if(problema){erro.textContent=problema;return;}
 botao.disabled=true;botao.textContent='Enviando…';
 try{const {error}=await db.rpc('cadastro_publico_enviar',{p_token:token,p_dados:d,p_arquivos:enviados});if(error)throw error;
  mostrarAviso('✅','Cadastro enviado!','Obrigado. Agora avise a locadora pelo WhatsApp, a mensagem já vai pronta.');avisarWhatsapp(d.nome_completo);window.scrollTo(0,0);}
 catch(err){erro.textContent=err?.message||'Não foi possível enviar. Tente de novo.';}
 finally{botao.disabled=false;botao.textContent='Enviar cadastro';}});

abrir();
