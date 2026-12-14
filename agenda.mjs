// Agenda: calendário do mês com agendamentos, registros do dia e o que o sistema já registra
// (manutenções abertas/concluídas, entradas e saídas de peças, substituições).
export const CATEGORIAS={
 agendado:{nome:'Agendado',cor:'ag-azul'},
 registro:{nome:'Registro do dia',cor:'ag-cinza'},
 manutencao_aberta:{nome:'Manutenção aberta',cor:'ag-laranja'},
 manutencao_feita:{nome:'Manutenção concluída',cor:'ag-verde'},
 entrada_pecas:{nome:'Entrada de peças',cor:'ag-teal'},
 saida_pecas:{nome:'Saída de peças',cor:'ag-roxo'},
 substituicao:{nome:'Substituição',cor:'ag-vermelho'}};
export const TIPOS={manutencao:'Manutenção',revisao:'Revisão',outro:'Outro',registro:'Registro do dia'};
export const RESPONSAVEIS=['Augusto','Leonardo','Marcos Paulo'];
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const SEMANA=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

// Datas como texto AAAA-MM-DD (sem fuso): o dia de hoje é o de Manaus.
export const hojeManaus=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const iso=d=>d.toISOString().slice(0,10);
export function gradeDoMes(ano,mes){// mes 0-11 → 42 dias começando no domingo
 const primeiro=new Date(Date.UTC(ano,mes,1)),ini=new Date(primeiro);ini.setUTCDate(1-primeiro.getUTCDay());
 return Array.from({length:42},(_,i)=>{const d=new Date(ini);d.setUTCDate(ini.getUTCDate()+i);return {data:iso(d),dia:d.getUTCDate(),doMes:d.getUTCMonth()===mes};});
}
export function porDia(eventos){const m=new Map();for(const e of eventos){if(!m.has(e.data))m.set(e.data,[]);m.get(e.data).push(e);}return m;}
export const dataBr=s=>s?s.split('-').reverse().join('/'):'';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,cls='btn btn-quiet')=>{const b=el('button',text,cls);b.type='button';return b;};

export async function mountAgenda({db,host,company=null,toast=()=>{}}){
 const hoje=hojeManaus();let ano=Number(hoje.slice(0,4)),mes=Number(hoje.slice(5,7))-1,diaSel=hoje,dados={eventos:[],empresas:[],responsaveis:[]};
 const ativos=new Set(Object.keys(CATEGORIAS));let resp='',frota=[];
 // Carros da frota para escolher a placa no agendamento.
 async function carregarFrota(){try{const r=await db.from('carros').select('placa,marca,modelo,responsavel_adm,situacao').order('placa').range(0,999);if(!r.error)frota=(r.data||[]).filter(c=>!/vend/i.test(c.situacao||''));}catch{}}
 const rpc=async(n,a)=>{const r=await db.rpc(n,a);if(r.error)throw Error(/Could not find the function|schema cache/i.test(r.error.message)?'Aplique sql/agenda.sql no banco.':r.error.message);return r.data;};

 host.replaceChildren();const wrap=el('div',null,'agenda');host.append(wrap);
 const topo=el('div',null,'ag-topo'),ant=btn('‹','btn btn-quiet ag-nav'),prox=btn('›','btn btn-quiet ag-nav'),hojeB=btn('Hoje'),titulo=el('h2',null,'ag-titulo');
 ant.setAttribute('aria-label','Mês anterior');prox.setAttribute('aria-label','Próximo mês');
 const novo=btn('＋ Agendar','btn btn-primary'),reg=btn('＋ Registro do dia','btn btn-quiet'),pdfB=btn('Relatório (papel timbrado)','btn btn-quiet');
 const selResp=el('select');selResp.setAttribute('aria-label','Responsável');
 topo.append(ant,titulo,prox,hojeB,selResp,pdfB,reg,novo);
 const legenda=el('div',null,'ag-legenda');legenda.setAttribute('aria-label','Mostrar no calendário');
 const status=el('p',null,'section-note');status.setAttribute('aria-live','polite');
 const corpo=el('div',null,'ag-corpo'),grade=el('div',null,'ag-grade'),lado=el('aside',null,'ag-dia panel');corpo.append(grade,lado);
 wrap.append(topo,legenda,status,corpo);

 for(const [k,c] of Object.entries(CATEGORIAS)){const l=el('label',null,'ag-chip '+c.cor),cb=el('input');cb.type='checkbox';cb.checked=true;cb.onchange=()=>{cb.checked?ativos.add(k):ativos.delete(k);desenhar();};l.append(cb,el('span',c.nome));legenda.append(l);}
 selResp.onchange=()=>{resp=selResp.value;desenhar();};
 const visiveis=()=>dados.eventos.filter(e=>ativos.has(e.categoria)&&(!resp||(resp==='-'?!e.responsavel:e.responsavel===resp)));

 async function carregar(){const g=gradeDoMes(ano,mes);status.textContent='Carregando…';
  try{dados=await rpc('agenda_eventos',{p_de:g[0].data,p_ate:g[41].data});status.textContent='';}catch(e){status.textContent=e.message;dados={eventos:[],empresas:[],responsaveis:[]};}
  const nomes=[...new Set([...RESPONSAVEIS,...(dados.responsaveis||[])])];selResp.replaceChildren();for(const [v,l] of [['','Todos os responsáveis'],['-','Sem responsável'],...nomes.map(n=>[n,n])]){const o=el('option',l);o.value=v;selResp.append(o);}selResp.value=resp;
  desenhar();}

 function desenhar(){titulo.textContent=MESES[mes][0].toUpperCase()+MESES[mes].slice(1)+' de '+ano;
  const g=gradeDoMes(ano,mes),dias=porDia(visiveis());grade.replaceChildren(...SEMANA.map(s=>el('div',s,'ag-sem')));
  for(const d of g){const lst=dias.get(d.data)||[],c=btn('','ag-cel');c.classList.toggle('fora',!d.doMes);c.classList.toggle('hoje',d.data===hoje);c.classList.toggle('sel',d.data===diaSel);
   c.setAttribute('aria-label',dataBr(d.data)+': '+lst.length+' registro(s)');c.append(el('span',String(d.dia),'ag-num'));
   const pend=lst.filter(e=>e.categoria==='agendado'&&e.status==='agendado').length;if(pend)c.append(el('span',pend+' agendado'+(pend>1?'s':''),'ag-pend'));
   for(const e of lst.slice(0,3)){const t=el('span',(e.hora?e.hora+' ':'')+(e.placa||CATEGORIAS[e.categoria].nome),'ag-ev '+CATEGORIAS[e.categoria].cor);if(e.status==='feito'||e.status==='cancelado')t.classList.add('riscado');c.append(t);}
   if(lst.length>3)c.append(el('span','+'+(lst.length-3)+' mais','ag-mais'));
   c.onclick=()=>{diaSel=d.data;desenhar();};grade.append(c);}
  desenharDia(dias.get(diaSel)||[]);}

 function desenharDia(lst){lado.replaceChildren(el('h3',dataBr(diaSel)+(diaSel===hoje?' · hoje':'')));
  const acoes=el('div',null,'ag-acoes'),a1=btn('＋ Agendar neste dia','btn btn-primary'),a2=btn('＋ Registro');a1.onclick=()=>formulario({data:diaSel});a2.onclick=()=>formulario({data:diaSel,tipo:'registro'});acoes.append(a1,a2);lado.append(acoes);
  if(!lst.length){lado.append(el('p','Nada registrado neste dia.','section-note'));return;}
  for(const e of lst){const c=CATEGORIAS[e.categoria],it=el('article',null,'ag-item '+c.cor);if(e.status==='cancelado')it.classList.add('riscado');
   const cab=el('div',null,'ag-item-cab');cab.append(el('span',c.nome+(e.categoria==='agendado'&&TIPOS[e.subtipo]?' · '+TIPOS[e.subtipo]:''),'ag-tag'),el('span',e.hora||'','ag-hora'));
   it.append(cab,el('strong',e.titulo));if(e.detalhe)it.append(el('p',e.detalhe,'ag-det'));
   const meta=[e.placa&&!e.titulo.includes(e.placa)?'Carro '+e.placa:null,e.responsavel?'Responsável: '+e.responsavel:null,dados.empresas.length>1?e.empresa:null,e.categoria==='agendado'?{agendado:'Pendente',feito:'Feito',cancelado:'Cancelado'}[e.status]:null].filter(Boolean).join(' · ');
   if(meta)it.append(el('small',meta,'ag-meta'));
   if(e.item_id){const ac=el('div',null,'ag-acoes');
    if(e.categoria==='agendado'&&e.status==='agendado'){const f=btn('✓ Feito','btn btn-primary');f.onclick=()=>mudar(e,'feito');const x=btn('Cancelar');x.onclick=()=>mudar(e,'cancelado');ac.append(f,x);}
    else if(e.categoria==='agendado'){const v=btn('Voltar para pendente');v.onclick=()=>mudar(e,'agendado');ac.append(v);}
    const ed=btn('Editar');ed.onclick=()=>formulario(e);ac.append(ed);it.append(ac);}
   else if(e.link){const a=el('a','Abrir','ag-link');a.href=e.link;it.append(a);}
   lado.append(it);}}

 async function mudar(e,st){try{await rpc('agenda_status',{p_id:e.item_id,p_status:st});toast(st==='feito'?'Marcado como feito.':st==='cancelado'?'Agendamento cancelado.':'Voltou para pendente.');await carregar();}catch(err){toast(err.message,true);}}

 const dlg=el('dialog',null,'ag-dialog');document.body.append(dlg);
 // Relatório em papel timbrado: período (até 62 dias), o que mostrar (as categorias marcadas) e o responsável escolhido.
 function relatorio(){dlg.replaceChildren();const f=el('form',null,'ag-form');f.append(el('h2','Relatório da agenda'),el('p','Sai em PDF no papel timbrado, como uma planilha. Usa os tipos marcados na legenda e o responsável escolhido.','section-note'));
  const campo=(rot,inp)=>{const l=el('label');l.append(el('span',rot),inp);f.append(l);return inp;};const g=gradeDoMes(ano,mes),pri=g.find(d=>d.doMes).data,ult=[...g].reverse().find(d=>d.doMes).data;
  const de=campo('De',el('input'));de.type='date';de.value=pri;const ate=campo('Até',el('input'));ate.type='date';ate.value=ult;
  const so=campo('Mostrar',el('select'));for(const [v,l] of [['tela','O que está marcado na legenda'],['agenda','Só agendamentos e registros do dia'],['tudo','Tudo']]){const o=el('option',l);o.value=v;so.append(o);}
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Gerar PDF','btn btn-primary'),cx=btn('Fechar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);f.append(erro,bar);
  f.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';const dias=(new Date(ate.value)-new Date(de.value))/864e5;if(!(dias>=0&&dias<=62)){erro.textContent='Escolha um período de até 62 dias.';return;}ok.disabled=true;ok.textContent='Gerando…';
   try{const r=await rpc('agenda_eventos',{p_de:de.value,p_ate:ate.value});const {gerarAgendaPdf,linhasAgendaPdf}=await import('./agenda-pdf.mjs?v=20261214');
    const cats=so.value==='tudo'?null:so.value==='agenda'?new Set(['agendado','registro']):ativos;
    const evs=(r.eventos||[]).filter(e=>(!cats||cats.has(e.categoria))&&(!resp||(resp==='-'?!e.responsavel:e.responsavel===resp)));
    const pend=evs.filter(e=>e.categoria==='agendado'&&e.status==='agendado').length,feitos=evs.filter(e=>e.categoria==='agendado'&&e.status==='feito').length;
    const filtro=['Mostrando: '+(so.value==='tudo'?'tudo':so.value==='agenda'?'agendamentos e registros':[...ativos].map(k=>CATEGORIAS[k].nome.toLowerCase()).join(', ')),resp?'responsável: '+(resp==='-'?'sem responsável':resp):''].filter(Boolean).join(' · ');
    const bytes=await gerarAgendaPdf({db,company:company||{},linhas:linhasAgendaPdf(evs,CATEGORIAS,TIPOS),periodo:dataBr(de.value)+' a '+dataBr(ate.value),filtro,resumo:[`Agendamentos: ${pend} pendente(s) · ${feitos} feito(s)`]});
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=el('a');a.href=url;a.download=`agenda-${de.value}-a-${ate.value}.pdf`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    dlg.close();toast('Relatório da agenda gerado.');}
   catch(err){erro.textContent=err.message;}finally{ok.disabled=false;ok.textContent='Gerar PDF';}};
  dlg.append(f);dlg.showModal();}
 function formulario(e={}){const reg=e.tipo==='registro'||e.subtipo==='registro';dlg.replaceChildren();const f=el('form',null,'ag-form');f.method='dialog';
  f.append(el('h2',e.item_id?'Editar':reg?'Registro do dia':'Agendar'));
  const campo=(rot,inp)=>{const l=el('label');l.append(el('span',rot),inp);f.append(l);return inp;};
  const data=campo('Data',el('input'));data.type='date';data.required=true;data.value=e.data||diaSel;
  const hora=campo('Hora (opcional)',el('input'));hora.type='time';hora.value=e.hora||'';
  const tipo=campo('Tipo',el('select'));for(const [k,l] of Object.entries(TIPOS)){const o=el('option',l);o.value=k;tipo.append(o);}tipo.value=e.subtipo||e.tipo||'manutencao';
  const tit=campo('O que é',el('input'));tit.required=true;tit.maxLength=200;tit.placeholder=reg?'Ex.: Chegou o lote de óleo; cliente avisou atraso':'Ex.: Revisão 60.000 km, troca de pastilhas';tit.value=e.titulo||'';
  const placa=campo('Carro da frota (opcional)',el('input'));placa.maxLength=8;placa.placeholder='Digite a placa ou o modelo e escolha na lista';placa.value=e.placa||'';placa.autocomplete='off';
  const dl=el('datalist');dl.id='ag-frota-'+Date.now();for(const c of frota){const o=el('option',[c.marca,c.modelo].filter(Boolean).join(' ')+(c.responsavel_adm?' · '+c.responsavel_adm:''));o.value=c.placa;dl.append(o);}placa.setAttribute('list',dl.id);placa.after(dl);
  const infoCarro=el('small',null,'ag-meta');placa.parentElement.append(infoCarro);
  const carroDa=v=>frota.find(c=>c.placa===v);
  const mostrar=()=>{const c=carroDa(placa.value);infoCarro.textContent=c?[c.marca,c.modelo].filter(Boolean).join(' ')+(c.responsavel_adm?' · responsável: '+c.responsavel_adm:' · sem responsável'):placa.value.length>=7&&frota.length?'Esta placa não está na frota.':'';};
  placa.oninput=()=>{placa.value=placa.value.toUpperCase().replace(/[^A-Z0-9]/g,'');mostrar();};mostrar();
  const rs=campo('Responsável',el('select'));for(const n of ['',...new Set([...RESPONSAVEIS,...(dados.responsaveis||[])])]){const o=el('option',n||'Do carro / ninguém');o.value=n;rs.append(o);}rs.value=e.item_id?(e.responsavel||''):'';
  let emp=null;if(!e.item_id&&dados.empresas.length>1){emp=campo('Empresa',el('select'));for(const x of dados.empresas){const o=el('option',x.nome);o.value=x.id;emp.append(o);}const alq=dados.empresas.find(x=>/alquiler/i.test(x.nome));if(alq)emp.value=alq.id;}
  const desc=campo('Detalhes (opcional)',el('textarea'));desc.maxLength=2000;desc.value=e.item_id?(e.detalhe||''):'';
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Salvar','btn btn-primary'),cx=btn('Fechar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);f.append(erro,bar);
  f.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';if(placa.value&&frota.length&&!carroDa(placa.value)){erro.textContent='Escolha uma placa da frota (lista ao digitar).';placa.focus();return;}ok.disabled=true;
   try{await rpc('agenda_salvar',{p_id:e.item_id||null,p_dados:{empresa_id:emp?.value||e.empresa_id||dados.empresas[0]?.id,data:data.value,hora:hora.value,tipo:tipo.value,titulo:tit.value,placa:placa.value,responsavel:rs.value,descricao:desc.value}});
    dlg.close();diaSel=data.value;const [a,m]=data.value.split('-').map(Number);ano=a;mes=m-1;toast('Salvo na agenda.');await carregar();}
   catch(err){erro.textContent=err.message;}finally{ok.disabled=false;}};
  dlg.append(f);dlg.showModal();tit.focus();}

 ant.onclick=()=>{mes--;if(mes<0){mes=11;ano--;}carregar();};prox.onclick=()=>{mes++;if(mes>11){mes=0;ano++;}carregar();};
 hojeB.onclick=()=>{ano=Number(hoje.slice(0,4));mes=Number(hoje.slice(5,7))-1;diaSel=hoje;carregar();};
 pdfB.onclick=()=>relatorio();
 novo.onclick=()=>formulario({data:diaSel});reg.onclick=()=>formulario({data:diaSel,tipo:'registro'});
 await Promise.all([carregarFrota(),carregar()]);
}
