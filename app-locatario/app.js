// App do locatário: entrar com CPF + senha; primeiro acesso com CPF + nascimento + código no WhatsApp.
// Os dados vêm só pelas funções app_* do banco, que mostram apenas o que é deste locatário.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3',{auth:{storageKey:'alquiler-app-locatario',persistSession:true,autoRefreshToken:true}});
const $=s=>document.querySelector(s);
const telas=['t-entrar','t-cpf','t-senha','t-inicio'];
function mostrar(id){for(const t of telas)$('#'+t).hidden=t!==id;$('#carregando').hidden=true;$('#sair').hidden=id!=='t-inicio';window.scrollTo(0,0);
 const campo=$('#'+id+' input');if(campo)setTimeout(()=>campo.focus(),50);}
const brl=v=>(Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'';
const cpfFmt=v=>{const d=String(v).replace(/\D/g,'').slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');};
for(const i of document.querySelectorAll('input[name=cpf]'))i.addEventListener('input',e=>{e.target.value=cpfFmt(e.target.value);});
for(const b of document.querySelectorAll('[data-ir]'))b.addEventListener('click',()=>mostrar(b.dataset.ir));

async function servidor(corpo){
 let r,j;try{r=await fetch('/api/acesso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});j=await r.json().catch(()=>({}));}
 catch{throw new Error('Sem internet. Confira a conexão e tente de novo.');}
 if(!r.ok)throw new Error(j.error||'Não foi possível concluir. Tente de novo.');return j;}
function enviar(form,fn){form.addEventListener('input',()=>{form.querySelector('.erro').textContent='';});form.addEventListener('submit',async e=>{e.preventDefault();const erro=form.querySelector('.erro'),botao=form.querySelector('button[type=submit]');if(botao.disabled)return;
 erro.textContent='';botao.disabled=true;const texto=botao.textContent;botao.textContent='Aguarde…';
 try{await fn(Object.fromEntries(new FormData(form)));}catch(err){erro.textContent=err.message;}finally{botao.disabled=false;botao.textContent=texto;}});}

let cpfPrimeiroAcesso='';
enviar($('#f-entrar'),async d=>{const r=await servidor({acao:'entrar',cpf:d.cpf,senha:d.senha});await db.auth.setSession(r.sessao);$('#f-entrar').reset();await abrirInicio();});
enviar($('#f-cpf'),async d=>{if(!d.nascimento)throw new Error('Informe a data de nascimento.');
 const r=await servidor({acao:'codigo',cpf:d.cpf,nascimento:d.nascimento});cpfPrimeiroAcesso=d.cpf;
 $('#senha-sub').textContent=`${r.nome?r.nome+', m':'M'}andamos um código para o WhatsApp terminado em ${r.final}. Ele vale 10 minutos.${r.ja_tem_senha?' A senha nova vai substituir a antiga.':''}`;
 $('#f-senha').reset();mostrar('t-senha');});
enviar($('#f-senha'),async d=>{if(d.senha!==d.senha2)throw new Error('As duas senhas não são iguais.');
 const r=await servidor({acao:'senha',cpf:cpfPrimeiroAcesso,codigo:d.codigo,senha:d.senha});await db.auth.setSession(r.sessao);$('#f-senha').reset();await abrirInicio();});
$('#sair').addEventListener('click',async()=>{await db.auth.signOut().catch(()=>{});mostrar('t-entrar');});

const el=(tag,cls,texto)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(texto!=null)n.textContent=texto;return n;};
const ROTULO={diaria:'Diária',caucao:'Caução',manutencao:'Manutenção',multa:'Multa',outro:'Outro'};
async function abrirInicio(){
 const ent=await db.rpc('app_entrar');if(ent.error){await db.auth.signOut().catch(()=>{});mostrar('t-entrar');$('#f-entrar .erro').textContent=ent.error.message;return;}
 const {data:r,error}=await db.rpc('app_resumo');if(error){mostrar('t-entrar');$('#f-entrar .erro').textContent=error.message;return;}
 $('#ola').textContent='Olá, '+String(r.locatario?.nome||ent.data.nome||'').split(' ')[0].toLowerCase().replace(/^./,c=>c.toUpperCase())+(r.empresa?' · '+r.empresa:'');
 $('#vencido').textContent=brl(r.a_pagar.vencido);
 $('#proximo').textContent=r.a_pagar.proximo_vencimento?`Próximo vencimento: ${data(r.a_pagar.proximo_vencimento)} · a vencer ${brl(r.a_pagar.a_vencer)}`:(Number(r.a_pagar.vencido)>0?'':'Nada em aberto. Obrigado!');
 const cv=$('#c-veiculo');cv.replaceChildren();cv.hidden=!r.veiculo;
 if(r.veiculo){cv.append(el('h2',null,'Seu carro'),el('p','grande',[r.veiculo.marca,r.veiculo.modelo].filter(Boolean).join(' ')+' · '+r.veiculo.placa));
  if(r.locacao?.diaria)cv.append(el('p',null,'Diária: '+brl(r.locacao.diaria)));
  if(r.veiculo.ultimo_km)cv.append(el('p','sub','Último KM registrado: '+Number(r.veiculo.ultimo_km.km).toLocaleString('pt-BR')+' em '+data(r.veiculo.ultimo_km.leitura_em)));}
 const cc=$('#c-caucao');cc.replaceChildren();const ca=r.caucao;cc.hidden=!(ca&&(ca.total||ca.em_aberto));
 if(!cc.hidden){cc.append(el('h2',null,'Caução'));if(ca.total)cc.append(el('p',null,'Total: '+brl(ca.total)));
  if(ca.pago_em_parcelas!=null)cc.append(el('p',null,'Já pago em parcelas: '+brl(ca.pago_em_parcelas)));if(ca.em_aberto!=null)cc.append(el('p',null,'Falta: '+brl(ca.em_aberto)));}
 const ul=$('#itens');ul.replaceChildren();const itens=r.a_pagar.itens||[];
 if(!itens.length)ul.append(el('li','vazio','Nenhuma parcela em aberto.'));
 for(const it of itens){const li=el('li',(it.vencimento<=r.hoje?'vencido':'')),falta=Number(it.valor)-Number(it.recebido);
  const esq=el('div');esq.append(el('strong',null,ROTULO[it.tipo]||it.tipo),el('span','sub',it.descricao));
  const dir=el('div','dir');dir.append(el('strong',null,brl(falta)),el('span','sub',(it.vencimento<=r.hoje?'Venceu ':'Vence ')+data(it.vencimento)));
  if(Number(it.recebido)>0)dir.append(el('span','sub','pago '+brl(it.recebido)+' de '+brl(it.valor)));
  li.append(esq,dir);ul.append(li);}
 mostrar('t-inicio');}

(async()=>{const {data:{session}}=await db.auth.getSession();if(session)await abrirInicio();else mostrar('t-entrar');})();
if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(()=>{}).catch(()=>{});
