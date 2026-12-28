// Locatários: gerar o link de contrato de um locatário aprovado e acompanhar as reservas feitas por ele.
// O link só aparece uma vez (o banco guarda só o resumo do código). A locação nasce quando a equipe confirma a entrada recebida.
import {formatPhone,normalizePhone,validPhone} from './cadastro-core.mjs';
import {reais,quando,tituloOpcao,textoParcelas,porDia} from './contrato-link-core.mjs?v=20261228';
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
export const linkContrato=token=>location.origin+'/contrato-link#c='+token;
export const mensagemContrato=(empresa,nome,link)=>`Olá, ${String(nome||'').trim().split(' ')[0]}! Seu cadastro na ${empresa} foi aprovado. Escolha seu carro e a forma de pagar a caução por este link (vale 7 dias): ${link}`;
const confirmar=t=>(window.bgConfirmar||window.confirm)(t);

export function montarLinksContrato({supabase,company,host,notify,abrirLocacao=id=>{location.href='/locacao-painel.html?locacao='+encodeURIComponent(id);}}){
 const dlg=el('dialog',null,'client-dialog cadastro-link-dialog');dlg.id='contrato-link-dialog';document.body.append(dlg);

 function gerar(cliente,{aprovado=false}={}){dlg.replaceChildren();
  const head=el('div',null,'dialog-header'),body=el('div',null,'dialog-body'),foot=el('div',null,'dialog-footer'),erro=el('p',null,'cadastro-link-erro'),res=el('div');
  erro.setAttribute('role','alert');
  const fechar=el('button',aprovado?'Agora não':'Fechar','btn btn-quiet'),ok=el('button','Gerar link de contrato','btn btn-primary');fechar.type=ok.type='button';fechar.onclick=()=>dlg.close();
  const campoDias=el('label'),dias=el('input');dias.type='number';dias.min='1';dias.max='730';dias.step='1';dias.value='180';campoDias.append(el('span','Tempo de contrato (dias)'),dias);
  const grade=el('div',null,'form-grid');grade.append(campoDias);head.append(el('h2','Link de contrato'));
  body.append(el('strong',cliente.nome_completo),el('p','O locatário vê os carros livres, escolhe um e a forma de pagar a caução. O carro fica reservado por 8 horas. O link vale 7 dias; gerar outro cancela o anterior.','section-note'),grade,erro,res);
  foot.append(fechar,ok);dlg.append(head,body,foot);
  ok.onclick=async()=>{erro.textContent='';const n=Number(dias.value);if(!Number.isInteger(n)||n<1||n>730){erro.textContent='Informe o tempo de contrato entre 1 e 730 dias.';return;}ok.disabled=true;
   try{const {data,error}=await supabase.rpc('contrato_link_criar',{p_empresa:company.id,p_cliente:cliente.id,p_dias:n});if(error)throw error;
    const link=linkContrato(data.token),msg=mensagemContrato(company.nome_fantasia||company.razao_social||'locadora',cliente.nome_completo,link),campo=el('input',null,'cadastro-link-campo');
    ok.hidden=grade.hidden=true;fechar.textContent='Fechar';campo.readOnly=true;campo.value=link;campo.setAttribute('aria-label','Link de contrato');
    const acoes=el('div',null,'cadastro-link-acoes'),copiar=el('button','Copiar link','btn btn-primary');copiar.type='button';
    copiar.onclick=async()=>{try{await navigator.clipboard.writeText(msg);copiar.textContent='Copiado (com a mensagem)';}catch{campo.select();copiar.textContent='Selecione e copie';}};acoes.append(copiar);
    const tel=normalizePhone(cliente.contato_1_numero);if(tel&&validPhone(tel)){const wa=el('a','Enviar no WhatsApp','btn btn-quiet');wa.href='https://wa.me/55'+tel+'?text='+encodeURIComponent(msg);wa.target='_blank';wa.rel='noopener noreferrer';acoes.append(wa);}
    res.append(el('p','Link criado. Ele só aparece agora: copie e envie.','section-note'),campo,acoes);campo.select();await carregar();}
   catch(e){erro.textContent=e.message||'Não foi possível gerar o link.';}finally{ok.disabled=false;}};
  dlg.showModal();}

 async function carregar(){const {data,error}=await supabase.rpc('contrato_links_listar',{p_empresa:company.id});if(error){host.hidden=true;console.error('Links de contrato:',error.message);return;}desenhar(data||[]);}
 function desenhar(itens){host.replaceChildren();host.hidden=!itens.length;if(!itens.length)return;
  const n=itens.filter(i=>i.situacao==='reservado').length;
  host.append(el('h2','Reservas pelo link de contrato'),el('p',n?`${n} carro(s) reservado(s) aguardando o locatário.`:'Nenhum carro reservado agora.','section-note'));
  const lista=el('div',null,'cadastro-convites-lista');host.append(lista);
  for(const k of itens){const reserva=k.situacao==='reservado'||k.situacao==='reserva_vencida',linha=el('div',null,'cadastro-convite '+(k.situacao==='reservado'?'preenchido':k.situacao==='aberto'?'':'vencido')),info=el('div'),acoes=el('div',null,'table-actions');
   const st={reservado:'Reservado até '+quando(k.reservado_ate),reserva_vencida:'Não veio até '+quando(k.reservado_ate)+' · carro liberado',aberto:'Link enviado · ainda não escolheu',vencido:'Link vencido'}[k.situacao];
   info.append(el('strong',k.nome),el('span',[k.telefone?formatPhone(k.telefone):'',st].filter(Boolean).join(' · '),'cadastro-convite-info'));
   if(reserva)info.append(el('span',[k.placa,k.carro].filter(Boolean).join(' · '),'cadastro-convite-info'),el('span',`${tituloOpcao(k)} · ${textoParcelas(k)} · ${reais(porDia(k.diaria,k))} por dia · ${k.prazo_dias} dias`,'cadastro-convite-info'));
   if(reserva){const abrir=el('button','Entrada recebida: abrir locação','btn '+(k.situacao==='reservado'?'btn-primary':'btn-quiet'));abrir.type='button';
    abrir.onclick=async()=>{if(!await confirmar(`Confirma que recebeu ${reais(k.entrada)} de ${k.nome}? A locação do ${k.placa} será aberta com esse valor como caução paga.`))return;abrir.disabled=true;
     const {data,error}=await supabase.rpc('contrato_link_confirmar',{p_empresa:company.id,p_id:k.id,p_entrada:k.entrada});if(error){notify(error.message,true);return carregar();}abrirLocacao(data);};acoes.append(abrir);}
   const canc=el('button',k.situacao==='reservado'?'Cancelar reserva':'Cancelar link','btn btn-quiet');canc.type='button';
   canc.onclick=async()=>{if(!await confirmar(k.situacao==='reservado'?'Cancelar esta reserva? O carro volta para a lista e o link para de funcionar.':'Cancelar este link? Ele para de funcionar.'))return;
    const {error}=await supabase.rpc('contrato_link_cancelar',{p_empresa:company.id,p_id:k.id});if(error)notify(error.message,true);else notify('Feito.');carregar();};
   acoes.append(canc);linha.append(info,acoes);lista.append(linha);}}

 carregar();
 return {gerar,carregar};
}
