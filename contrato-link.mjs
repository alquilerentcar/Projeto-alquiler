// Página do locatário aprovado (/contrato-link#c=CÓDIGO): vê os carros livres, escolhe a caução e reserva por 8 horas. Sem login.
// O código fica depois do # (não vai para o servidor nos acessos). O banco confere o link, o carro e os valores.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {reais,quando,nomeCarro,detalheCarro,tituloOpcao,textoParcelas,porDia,resumo} from './contrato-link-core.mjs?v=20261230';

const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3',{auth:{persistSession:false,autoRefreshToken:false}});
const $=s=>document.querySelector(s),form=$('#cl-form'),erro=$('#cl-erro'),botao=form.querySelector('button[type=submit]');
const token=new URLSearchParams(location.hash.slice(1)).get('c')||'';
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
let dados=null,carro=null,opcao=null,relogio=null;

function linkWhats(numero,texto){let n=String(numero||'').replace(/\D/g,'');if(n&&n.length<=11)n='55'+n;return 'https://wa.me/'+n+'?text='+encodeURIComponent(texto);}
function botaoWhats(rotulo,texto){const a=el('a',rotulo,'cp-botao cp-whatsapp');a.href=linkWhats(dados?.whatsapp,texto);a.target='_blank';a.rel='noopener noreferrer';return a;}
function mostrar(qual){for(const s of ['#cl-aviso','#cl-form','#cl-reserva'])$(s).hidden=s!==qual;}
function aviso(titulo,texto,whats){const a=$('#cl-aviso');$('#cl-sub').textContent='';a.replaceChildren(el('h2',titulo),el('p',texto));if(whats&&dados?.whatsapp)a.append(botaoWhats('Falar com a locadora',whats));mostrar('#cl-aviso');}
function tabela(dl,linhas){dl.replaceChildren(...linhas.map(([t,v])=>{const d=el('div');d.append(el('dt',t),el('dd',v));return d;}));}

function item(nome,valor,titulo,detalhe,preco,precoNota,aoEscolher){
 const l=el('label',null,'cl-item'),i=el('input'),t=el('span',null,'cl-texto'),p=el('span',preco,'cl-preco');i.type='radio';i.name=nome;i.value=valor;
 t.append(el('strong',titulo),el('span',detalhe));if(preco)p.append(el('small',precoNota));else p.hidden=true;i.addEventListener('change',aoEscolher);l.append(i,t,p);return l;}

function desenharCarros(){
 carro=opcao=null;botao.disabled=true;$('#cl-passo-caucao').hidden=$('#cl-passo-resumo').hidden=true;
 $('#cl-nota').hidden=!dados.reserva_perdida;$('#cl-nota').textContent='Sua reserva passou de 8 horas e o carro voltou para a lista. Você pode reservar de novo.';
 $('#cl-carros').replaceChildren(...dados.carros.map(c=>item('carro',c.id,nomeCarro(c),detalheCarro(c),null,null,()=>{carro=c;desenharOpcoes();})));}
function desenharOpcoes(){
 opcao=null;botao.disabled=true;erro.textContent='';$('#cl-passo-resumo').hidden=true;$('#cl-passo-caucao').hidden=false;
 $('#cl-opcoes').replaceChildren(...carro.opcoes.map(o=>item('opcao',o.id,tituloOpcao(o),textoParcelas(o),reais(porDia(carro.diaria,o)),Number(o.parcela)>0?'por dia, com a parcela':'por dia',()=>{
  opcao=o;tabela($('#cl-resumo'),[['Carro',nomeCarro(carro)+' · '+detalheCarro(carro)],...resumo(carro.diaria,carro.caucao,o,dados.prazo_dias)]);$('#cl-passo-resumo').hidden=false;botao.disabled=false;})));}

function desenharReserva(){
 const box=$('#cl-reserva'),dl=el('dl',null,'cl-resumo'),nome=nomeCarro(dados.carro);
 tabela(dl,[['Carro',nome+' · '+detalheCarro(dados.carro)],...resumo(dados.diaria,dados.caucao,dados.opcao,dados.prazo_dias)]);
 box.replaceChildren(el('h2','Carro reservado'),el('p','Venha até a locadora com a CNH antes de '+quando(dados.reservado_ate)+'. Depois desse horário o carro volta para a lista.','cl-ate'),dl);
 if(dados.whatsapp)box.append(botaoWhats('Avisar a locadora no WhatsApp',`Olá! Reservei o ${nome}, placa ${dados.carro.placa}, pelo link. ${tituloOpcao(dados.opcao)}. Vou até aí antes de ${quando(dados.reservado_ate)}. Nome: ${dados.nome}`));
 if(dados.pode_trocar){const t=el('button','Trocar de carro ou de caução','btn btn-quiet cl-trocar');t.type='button';
  t.onclick=async()=>{if(!t.dataset.certo){t.dataset.certo='1';t.textContent='Toque de novo para soltar este carro';return;}t.disabled=true;const {data,error}=await db.rpc('contrato_publico_trocar',{p_token:token});if(error)return abrir();receber(data);};box.append(t);}
 const d=el('button','Não quero mais: cancelar reserva','btn btn-quiet cl-trocar cl-desistir');d.type='button';
 d.onclick=async()=>{if(!d.dataset.certo){d.dataset.certo='1';d.textContent='Toque de novo para cancelar a reserva';return;}d.disabled=true;const {data,error}=await db.rpc('contrato_publico_desistir',{p_token:token});if(error)return abrir();clearTimeout(relogio);receber({...dados,...data});};box.append(d);
 $('#cl-sub').textContent='';mostrar('#cl-reserva');
 clearTimeout(relogio);const falta=new Date(dados.reservado_ate)-Date.now();if(falta>0)relogio=setTimeout(abrir,Math.min(falta+1500,2147483000));}

function receber(d){
 dados=d;if(d?.empresa){$('#cl-empresa').textContent=d.empresa;document.title='Escolha seu carro · '+d.empresa;}
 const s=d?.situacao;
 if(s==='reservado')return desenharReserva();
 if(s==='concluido')return aviso('Locação já aberta','Sua locação já está com a equipe. Qualquer dúvida, fale com a locadora.','Olá! Tenho uma dúvida sobre a minha locação.');
 if(s==='desistiu')return aviso('Reserva cancelada','O carro foi liberado e a locadora já foi avisada. Se mudar de ideia, peça um link novo.','Olá! Cancelei minha reserva pelo link.');
 if(s==='vencido')return aviso('Link vencido','Este link passou do prazo de 7 dias. Peça um novo à locadora.','Olá! Meu link de contrato venceu. Pode me enviar outro?');
 if(s==='limite')return aviso('Fale com a locadora','Você já fez 3 reservas por este link. A equipe ajuda você a escolher o carro.','Olá! Quero reservar um carro e o link chegou ao limite de reservas.');
 if(s!=='aberto')return aviso('Link inválido','Este link não vale mais. Peça um novo à locadora.');
 if(!d.carros.length)return aviso('Nenhum carro livre agora','Todos os carros estão ocupados neste momento. Abra o link mais tarde ou fale com a locadora.','Olá! Quero alugar um carro, mas o link não mostra nenhum disponível agora.');
 $('#cl-sub').textContent=`Olá, ${d.nome}! Seu cadastro foi aprovado. Escolha o carro e a forma de pagar a caução.`;erro.textContent='';desenharCarros();mostrar('#cl-form');}

async function abrir(){
 if(!/^[0-9a-f]{64}$/.test(token))return aviso('Link incompleto','Abra o link exatamente como a locadora enviou. Se continuar assim, peça um novo.');
 const {data,error}=await db.rpc('contrato_publico_abrir',{p_token:token});
 if(error)return aviso('Não foi possível abrir','Confira sua internet e tente de novo em instantes.');
 receber(data);}

form.addEventListener('submit',async e=>{e.preventDefault();if(!carro||!opcao||botao.disabled)return;erro.textContent='';botao.disabled=true;botao.textContent='Reservando…';
 try{const {data,error}=await db.rpc('contrato_publico_reservar',{p_token:token,p_carro:carro.id,p_opcao:opcao.id,p_diaria:carro.diaria,p_caucao:carro.caucao});
  if(error){await abrir();erro.textContent=error.message||'Não foi possível reservar. Tente de novo.';return;}
  receber(data);window.scrollTo(0,0);}
 finally{botao.textContent='Reservar por 8 horas';if(!$('#cl-form').hidden)botao.disabled=!opcao;}});

window.addEventListener('hashchange',()=>location.reload());
abrir();
