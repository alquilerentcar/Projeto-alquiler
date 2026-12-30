// Locações: gerar o link de contrato de um locatário aprovado e acompanhar as reservas; da reserva a equipe vai direto para a vistoria.
// Em Locatários o mesmo módulo só gera o link (sem a lista).
// O link só aparece uma vez (o banco guarda só o resumo do código). A locação nasce quando a equipe confirma a entrada recebida.
import {formatPhone,normalizePhone,validPhone} from './cadastro-core.mjs';
import {estilo} from './cadastro-convites.mjs?v=20261228';
import {matchesSearch} from './locacao-rapida.mjs';
import {reais,quando,tituloOpcao,textoParcelas,porDia} from './contrato-link-core.mjs?v=20261230';
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
export const linkContrato=token=>location.origin+'/contrato-link#c='+token;
export const mensagemContrato=(empresa,nome,link)=>`Olá, ${String(nome||'').trim().split(' ')[0]}! Seu cadastro na ${empresa} foi aprovado. Escolha seu carro e a forma de pagar a caução por este link (vale 7 dias): ${link}`;
const confirmar=t=>(window.bgConfirmar||window.confirm)(t);

export function montarLinksContrato({supabase,company,host=null,botaoHost=null,clientes=()=>[],notify,abrirVistoria=id=>{location.href='/contrato.html?locacao='+encodeURIComponent(id);}}){
 estilo();
 if(botaoHost){const b=el('button','Link de contrato','btn btn-quiet');b.type='button';b.id='contrato-link-button';b.onclick=()=>gerar();const grupo=el('div',null,'cadastro-link-acoes');botaoHost.before(grupo);const c=el('button','Carros do link','btn btn-quiet');c.type='button';c.id='contrato-carros-button';c.onclick=()=>carrosDoLink();grupo.append(c,b,botaoHost);}
 const dlg=el('dialog',null,'client-dialog cadastro-link-dialog');dlg.id='contrato-link-dialog';document.body.append(dlg);

 function gerar(cliente=null,{aprovado=false}={}){dlg.replaceChildren();
  const head=el('div',null,'dialog-header'),body=el('div',null,'dialog-body'),foot=el('div',null,'dialog-footer'),erro=el('p',null,'cadastro-link-erro'),res=el('div');
  erro.setAttribute('role','alert');
  const fechar=el('button',aprovado?'Agora não':'Fechar','btn btn-quiet'),ok=el('button','Gerar link de contrato','btn btn-primary');fechar.type=ok.type='button';fechar.onclick=()=>dlg.close();
  const campoDias=el('label'),dias=el('input');dias.type='number';dias.min='1';dias.max='730';dias.step='1';dias.value='90';campoDias.append(el('span','Tempo de contrato (dias)'),dias);
  const grade=el('div',null,'form-grid');
  const busca=el('input'),lista=el('select');if(!cliente){busca.type='search';busca.placeholder='Digite o nome para buscar';busca.autocomplete='off';busca.setAttribute('aria-label','Buscar locatário');lista.setAttribute('aria-label','Locatário');
   const preencher=()=>{const r=clientes().filter(c=>String(c.situacao||'Ativo')==='Ativo'&&matchesSearch(c.nome_completo,busca.value)),atual=lista.value;lista.replaceChildren(new Option(r.length?'Selecione':'Nenhum locatário ativo encontrado',''),...r.map(c=>new Option(c.nome_completo,c.id)));lista.value=r.length===1?r[0].id:r.some(c=>c.id===atual)?atual:'';};busca.oninput=preencher;preencher();
   const l=el('label',null,'wide');l.append(el('span','Locatário aprovado'),busca,lista);grade.append(l);}
  grade.append(campoDias);head.append(el('h2','Link de contrato'));
  if(cliente)body.append(el('strong',cliente.nome_completo));
  body.append(el('p','O locatário vê os carros livres, escolhe um e a forma de pagar a caução. O carro fica reservado por 8 horas. O link vale 7 dias; gerar outro cancela o anterior.','section-note'),grade,erro,res);
  foot.append(fechar,ok);dlg.append(head,body,foot);
  ok.onclick=async()=>{erro.textContent='';const n=Number(dias.value);if(!Number.isInteger(n)||n<1||n>730){erro.textContent='Informe o tempo de contrato entre 1 e 730 dias.';return;}
   const quem=cliente||clientes().find(c=>c.id===lista.value);if(!quem){erro.textContent='Escolha o locatário.';return;}ok.disabled=true;
   try{const {data,error}=await supabase.rpc('contrato_link_criar',{p_empresa:company.id,p_cliente:quem.id,p_dias:n});if(error)throw error;
    const link=linkContrato(data.token),msg=mensagemContrato(company.nome_fantasia||company.razao_social||'locadora',quem.nome_completo,link),campo=el('input',null,'cadastro-link-campo');
    ok.hidden=grade.hidden=true;fechar.textContent='Fechar';campo.readOnly=true;campo.value=link;campo.setAttribute('aria-label','Link de contrato');
    const acoes=el('div',null,'cadastro-link-acoes'),copiar=el('button','Copiar link','btn btn-primary');copiar.type='button';
    copiar.onclick=async()=>{try{await navigator.clipboard.writeText(msg);copiar.textContent='Copiado (com a mensagem)';}catch{campo.select();copiar.textContent='Selecione e copie';}};acoes.append(copiar);
    const tel=normalizePhone(quem.contato_1_numero);if(tel&&validPhone(tel)){const wa=el('a','Enviar no WhatsApp','btn btn-quiet');wa.href='https://wa.me/55'+tel+'?text='+encodeURIComponent(msg);wa.target='_blank';wa.rel='noopener noreferrer';acoes.append(wa);}
    res.append(el('p','Link criado. Ele só aparece agora: copie e envie. A reserva vai aparecer em Locações.','section-note'),campo,acoes);campo.select();await carregar();}
   catch(e){erro.textContent=e.message||'Não foi possível gerar o link.';}finally{ok.disabled=false;}};
  dlg.showModal();}

 // Quais carros o locatário vê no link. Marcou, vale na hora; carro ocupado ou em manutenção some sozinho e volta quando liberar.
 async function carrosDoLink(){dlg.replaceChildren();const head=el('div',null,'dialog-header'),body=el('div',null,'dialog-body'),foot=el('div',null,'dialog-footer'),fechar=el('button','Fechar','btn btn-primary'),erro=el('p',null,'cadastro-link-erro'),busca=el('input'),conta=el('p','Carregando…','section-note'),lista=el('div',null,'contrato-carros-lista');
  fechar.type='button';fechar.onclick=()=>dlg.close();erro.setAttribute('role','alert');busca.type='search';busca.placeholder='Buscar placa ou modelo';busca.setAttribute('aria-label','Buscar carro');const caixa=el('div',null,'form-grid'),rotulo=el('label',null,'wide');rotulo.append(el('span','Buscar'),busca);caixa.append(rotulo);rotulo.style.cssText='display:grid;gap:6px;width:100%';busca.style.cssText='width:100%;min-height:42px;padding:8px 12px;border:1px solid #cfd6e2;border-radius:10px;font:inherit;box-sizing:border-box';caixa.style.cssText='display:block;margin:12px 0';
  lista.style.cssText='display:grid;gap:2px;max-height:46vh;overflow:auto;margin-top:8px';
  head.append(el('h2','Carros do link'));body.append(el('p','Marque os carros que o locatário pode escolher. Carro ocupado ou em manutenção não aparece, mesmo marcado, e volta sozinho quando liberar.','section-note'),caixa,conta,erro,lista);foot.append(fechar);dlg.append(head,body,foot);dlg.showModal();
  const {data,error}=await supabase.rpc('contrato_carros_listar',{p_empresa:company.id});if(error){conta.textContent='';erro.textContent=error.message;return;}
  const carros=[...data].sort((a,b)=>b.no_link-a.no_link);
  const contar=()=>{const m=carros.filter(c=>c.no_link);conta.textContent=`${m.length} marcado(s) · ${m.filter(c=>c.livre).length} aparecendo agora para o locatário`;};
  const ver=()=>lista.replaceChildren(...carros.filter(c=>matchesSearch([c.placa,c.modelo,c.ano].join(' '),busca.value)).map(c=>{const l=el('label',null,'contrato-carro'),i=el('input'),t=el('span');l.style.cssText='display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid #e8ecf3';i.type='checkbox';i.checked=c.no_link;i.style.cssText='width:18px;height:18px;flex:none';
   t.append(el('strong',c.placa),` · ${c.modelo} · ${c.ano||''}`+(c.livre?'':` · ${c.motivo||'Ocupado'}`));
   i.onchange=async()=>{i.disabled=true;erro.textContent='';const {error:e}=await supabase.rpc('contrato_carro_marcar',{p_empresa:company.id,p_carro:c.id,p_no_link:i.checked});i.disabled=false;if(e){i.checked=!i.checked;erro.textContent=e.message;return;}c.no_link=i.checked;contar();};
   l.append(i,t);return l;}));
  busca.oninput=ver;contar();ver();}

 async function carregar(){if(!host)return;const {data,error}=await supabase.rpc('contrato_links_listar',{p_empresa:company.id});if(error){host.hidden=true;console.error('Links de contrato:',error.message);return;}desenhar(data||[]);}
 function desenhar(itens){host.replaceChildren();host.hidden=!itens.length;if(!itens.length)return;
  const n=itens.filter(i=>i.situacao==='reservado').length;
  host.append(el('h2','Reservas pelo link de contrato'),el('p',n?`${n} carro(s) reservado(s) aguardando o locatário.`:'Nenhum carro reservado agora.','section-note'));
  const lista=el('div',null,'cadastro-convites-lista');host.append(lista);
  for(const k of itens){const reserva=k.situacao==='reservado'||k.situacao==='reserva_vencida',linha=el('div',null,'cadastro-convite '+(k.situacao==='reservado'?'preenchido':k.situacao==='aberto'?'':'vencido')),info=el('div'),acoes=el('div',null,'table-actions');
   const st={reservado:'Reservado até '+quando(k.reservado_ate),reserva_vencida:'Não veio até '+quando(k.reservado_ate)+' · carro liberado',aberto:'Link enviado · ainda não escolheu',vencido:'Link vencido'}[k.situacao];
   info.append(el('strong',k.nome),el('span',[k.telefone?formatPhone(k.telefone):'',st].filter(Boolean).join(' · '),'cadastro-convite-info'));
   if(reserva)info.append(el('span',[k.placa,k.carro].filter(Boolean).join(' · '),'cadastro-convite-info'),el('span',`${tituloOpcao(k)} · ${textoParcelas(k)} · ${reais(porDia(k.diaria,k))} por dia · ${k.prazo_dias} dias`,'cadastro-convite-info'));
   if(reserva){const abrir=el('button','Fazer vistoria','btn '+(k.situacao==='reservado'?'btn-primary':'btn-quiet'));abrir.type='button';
    abrir.onclick=async()=>{if(!await confirmar(`Confirma que recebeu ${reais(k.entrada)} de ${k.nome}? A locação do ${k.placa} será aberta no nome dele e você segue para a vistoria de saída.`))return;abrir.disabled=true;
     const {data,error}=await supabase.rpc('contrato_link_confirmar',{p_empresa:company.id,p_id:k.id,p_entrada:k.entrada});if(error){notify(error.message,true);return carregar();}abrirVistoria(data);};acoes.append(abrir);}
   const canc=el('button',k.situacao==='reservado'?'Cancelar reserva':'Cancelar link','btn btn-quiet');canc.type='button';
   canc.onclick=async()=>{if(!await confirmar(k.situacao==='reservado'?'Cancelar esta reserva? O carro volta para a lista e o link para de funcionar.':'Cancelar este link? Ele para de funcionar.'))return;
    const {error}=await supabase.rpc('contrato_link_cancelar',{p_empresa:company.id,p_id:k.id});if(error)notify(error.message,true);else notify('Feito.');carregar();};
   acoes.append(canc);linha.append(info,acoes);lista.append(linha);}}

 carregar();
 return {gerar,carregar};
}
