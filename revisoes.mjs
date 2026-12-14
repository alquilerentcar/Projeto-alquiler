// Revisões por KM e por tempo: painel da frota, registrar revisão feita, agendar na Agenda e plano de itens.
export const SITUACAO={vencida:{nome:'Vencida',cls:'rv-vermelho',ordem:0},proxima:{nome:'Perto de vencer',cls:'rv-laranja',ordem:1},incompleta:{nome:'Histórico incompleto',cls:'rv-cinza',ordem:2},sem_historico:{nome:'Sem histórico',cls:'rv-cinza',ordem:3},ok:{nome:'Em dia',cls:'rv-verde',ordem:4}};
const nf=n=>Number(n).toLocaleString('pt-BR');
export const dataBr=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'';
// Texto do que falta para um item: "faltam 800 km", "venceu há 12 dias"...
export function faltaTexto(i){
 if(!i||i.situacao==='sem_historico')return 'sem registro';
 const p=[];if(i.falta_km!=null)p.push(i.falta_km<=0?'passou '+nf(-i.falta_km)+' km':'faltam '+nf(i.falta_km)+' km');
 if(i.falta_dias!=null)p.push(i.falta_dias<=0?'venceu há '+nf(-i.falta_dias)+' dia(s)':'faltam '+nf(i.falta_dias)+' dia(s)');
 if(!p.length&&i.prox_km!=null)p.push('próxima com '+nf(i.prox_km)+' km (sem KM atual)');
 return p.join(' · ')||'—';
}
export const intervaloTexto=p=>[p.intervalo_km?'a cada '+nf(p.intervalo_km)+' km':null,p.intervalo_meses?(p.intervalo_km?'ou ':'a cada ')+p.intervalo_meses+' mes'+(p.intervalo_meses>1?'es':''):null].filter(Boolean).join(' ');
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,cls='btn btn-quiet')=>{const b=el('button',text,cls);b.type='button';return b;};
const hojeManaus=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export async function mountRevisoes({db,company,host,toast=()=>{}}){
 const rpc=async(n,a)=>{const r=await db.rpc(n,a);if(r.error)throw Error(/Could not find the function|schema cache/i.test(r.error.message)?'Aplique sql/revisoes.sql no banco.':r.error.message);return r.data;};
 let dados={carros:[],planos:[]},resp='',sit='',busca='';const abertos=new Set();
 host.replaceChildren();const wrap=el('div',null,'revisoes');host.append(wrap);
 const metricas=el('div',null,'metrics dashboard-metrics'),filtros=el('div',null,'rv-filtros'),status=el('p',null,'section-note'),tabela=el('section',null,'panel'),planoSec=el('section',null,'panel');
 status.setAttribute('aria-live','polite');wrap.append(metricas,filtros,status,tabela,planoSec);
 const selResp=el('select'),selSit=el('select'),inBusca=el('input');selResp.setAttribute('aria-label','Responsável');selSit.setAttribute('aria-label','Situação');inBusca.type='search';inBusca.placeholder='Buscar placa ou modelo';inBusca.setAttribute('aria-label','Buscar');
 for(const [v,l] of [['','Todas as situações'],...Object.entries(SITUACAO).map(([k,s])=>[k,s.nome])]){const o=el('option',l);o.value=v;selSit.append(o);}
 filtros.append(selResp,selSit,inBusca);selResp.onchange=()=>{resp=selResp.value;desenhar();};selSit.onchange=()=>{sit=selSit.value;desenhar();};inBusca.oninput=()=>{busca=inBusca.value.trim().toUpperCase();desenhar();};
 const q=new URLSearchParams(location.search);resp=q.get('responsavel')||'';sit=q.get('situacao')||'';selSit.value=sit;

 async function carregar(){status.textContent='Carregando…';try{dados=await rpc('revisao_painel',{p_empresa:company.id});status.textContent='';}catch(e){status.textContent=e.message;dados={carros:[],planos:[]};}
  const nomes=[...new Set(['Augusto','Leonardo','Marcos Paulo',...dados.carros.map(c=>c.responsavel).filter(Boolean)])];selResp.replaceChildren();for(const [v,l] of [['','Todos os responsáveis'],['-','Sem responsável'],...nomes.map(n=>[n,n])]){const o=el('option',l);o.value=v;selResp.append(o);}selResp.value=resp;
  desenhar();desenharPlano();}

 const visiveis=()=>dados.carros.filter(c=>(!resp||(resp==='-'?!c.responsavel:c.responsavel===resp))&&(!sit||c.situacao===sit)&&(!busca||(c.placa+' '+(c.modelo||'')).toUpperCase().includes(busca)))
  .sort((a,b)=>(SITUACAO[a.situacao]?.ordem??9)-(SITUACAO[b.situacao]?.ordem??9)||a.placa.localeCompare(b.placa));

 function desenhar(){
  const base=dados.carros.filter(c=>!resp||(resp==='-'?!c.responsavel:c.responsavel===resp)),conta=k=>base.filter(c=>c.situacao===k).length;
  metricas.replaceChildren();for(const [l,v,k] of [['Vencidas',conta('vencida'),'vencida'],['Perto de vencer',conta('proxima'),'proxima'],['Sem histórico',conta('sem_historico')+conta('incompleta'),'sem_historico'],['Em dia',conta('ok'),'ok'],['Sem KM',base.filter(c=>c.km==null).length,null]]){
   const m=el('div',null,'metric');m.append(el('span',l),el('strong',String(v)));if(k){m.classList.add('rv-clicavel');m.tabIndex=0;m.onclick=()=>{sit=sit===k?'':k;selSit.value=sit;desenhar();};}metricas.append(m);}
  const lst=visiveis();tabela.replaceChildren(el('h2','Revisões da frota'),el('p',`${lst.length} carro(s). KM atual = leitura mais recente (Frota/rastreador, levantamento, oficina ou revisão). Perto de vencer = até 1.000 km ou 30 dias.`,'section-note'));
  const t=el('table'),th=el('thead'),hr=el('tr'),tb=el('tbody');for(const h of ['Placa','Carro','Responsável','KM atual','Última revisão','Próximo item','Situação',''])hr.append(el('th',h));th.append(hr);t.append(th,tb);
  if(!lst.length){const r=el('tr'),d=el('td','Nenhum carro neste filtro.');d.colSpan=8;r.append(d);tb.append(r);}
  for(const c of lst){const r=el('tr'),s=SITUACAO[c.situacao]||SITUACAO.sem_historico,i=(c.itens||[])[0];
   const kmTd=el('td');kmTd.append(el('div',c.km!=null?nf(c.km)+' km':'Sem KM'));if(c.km_em)kmTd.append(el('small',dataBr(c.km_em)+' · '+c.km_fonte,'rv-sub'));
   const ult=el('td');if(c.ultima_revisao){ult.append(el('div',dataBr(c.ultima_revisao.data)+(c.ultima_revisao.km!=null?' · '+nf(c.ultima_revisao.km)+' km':'')));}else ult.textContent='—';
   const prox=el('td');if(i&&c.situacao!=='sem_historico'){prox.append(el('div',i.item),el('small',faltaTexto(i),'rv-sub'));}else prox.textContent='Registre a última revisão';
   const stTd=el('td');stTd.append(el('span',s.nome,'rv-badge '+s.cls));if(c.agendada)stTd.append(el('small','Agendada '+dataBr(c.agendada.data)+(c.agendada.hora?' '+c.agendada.hora:''),'rv-sub rv-ag'));
   const ac=el('td',null,'rv-acoes'),bReg=btn('Registrar revisão','btn btn-primary'),bAg=btn('Agendar'),bVer=btn(abertos.has(c.id)?'Fechar itens':'Ver itens');
   bReg.onclick=()=>registrar(c);bAg.onclick=()=>agendar(c);bVer.onclick=()=>{abertos.has(c.id)?abertos.delete(c.id):abertos.add(c.id);desenhar();};ac.append(bReg,bAg,bVer);
   r.append(el('td',c.placa,'rv-placa'),el('td',[c.marca,c.modelo].filter(Boolean).join(' ')+(c.ano?' · '+c.ano:'')),el('td',c.responsavel||'—'),kmTd,ult,prox,stTd,ac);tb.append(r);
   if(abertos.has(c.id)){const rr=el('tr',null,'rv-detalhe'),td=el('td');td.colSpan=8;const ti=el('table'),hh=el('tr');for(const h of ['Item','Intervalo','Última vez','Próxima','O que falta','Situação'])hh.append(el('th',h));ti.append(hh);
    for(const it of c.itens||[]){const x=el('tr'),ss=SITUACAO[it.situacao]||SITUACAO.sem_historico,st=el('td');st.append(el('span',ss.nome,'rv-badge '+ss.cls));
     x.append(el('td',it.item),el('td',intervaloTexto(it)),el('td',it.ult_data?dataBr(it.ult_data)+(it.ult_km!=null?' · '+nf(it.ult_km)+' km':''):'—'),el('td',[it.prox_km!=null?nf(it.prox_km)+' km':null,it.prox_data?dataBr(it.prox_data):null].filter(Boolean).join(' ou ')||'—'),el('td',faltaTexto(it)),st);ti.append(x);}
    td.append(ti);if(c.ultima_revisao){const u=c.ultima_revisao,info=el('p',`Última revisão: ${dataBr(u.data)}${u.km!=null?' · '+nf(u.km)+' km':''} · ${(u.itens||[]).join(', ')}${u.observacao?' · '+u.observacao:''}`,'section-note'),cx=btn('Desfazer esta revisão');
     cx.onclick=async()=>{const m=prompt('Por que desfazer a revisão de '+dataBr(u.data)+'?');if(m==null)return;try{await rpc('revisao_registro_cancelar',{p_empresa:company.id,p_registro:u.id,p_motivo:m});toast('Revisão desfeita.');await carregar();}catch(e){toast(e.message,true);}};td.append(info,cx);}
    rr.append(td);tb.append(rr);}}
  const w=el('div',null,'table-scroll');w.append(t);tabela.append(w);}

 const dlg=el('dialog',null,'ag-dialog');document.body.append(dlg);
 const form=(titulo)=>{dlg.replaceChildren();const f=el('form',null,'ag-form');f.append(el('h2',titulo));const campo=(rot,inp)=>{const l=el('label');l.append(el('span',rot),inp);f.append(l);return inp;};
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Salvar','btn btn-primary'),cx=btn('Fechar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);
  return {f,campo,fim:()=>{f.append(erro,bar);dlg.append(f);dlg.showModal();},erro,ok};};

 function registrar(c){const {f,campo,fim,erro,ok}=form('Revisão feita · '+c.placa);
  const data=campo('Data da revisão',el('input'));data.type='date';data.max=hojeManaus();data.value=hojeManaus();
  const km=campo('KM na revisão',el('input'));km.inputMode='numeric';km.placeholder=c.km!=null?'KM atual: '+nf(c.km):'Ex.: 85000';if(c.km!=null)km.value=String(c.km);
  const fs=el('fieldset',null,'rv-checks');fs.append(el('legend','O que foi feito'));const marcados=new Map();
  for(const it of c.itens||[]){const l=el('label'),cb=el('input');cb.type='checkbox';cb.checked=['vencida','proxima','sem_historico'].includes(it.situacao);marcados.set(it.plano_id,cb);l.append(cb,el('span',it.item));fs.append(l);}
  const todos=btn('Marcar tudo');todos.onclick=()=>{for(const cb of marcados.values())cb.checked=true;};fs.append(todos);f.append(fs);
  const obs=campo('Observação (opcional)',el('textarea'));obs.maxLength=1000;obs.placeholder='Ex.: feita na oficina, OS #34; óleo 5W30';
  f.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';const itens=[...marcados].filter(([,cb])=>cb.checked).map(([id])=>id);const k=km.value.replace(/\D/g,'');
   if(!itens.length){erro.textContent='Marque o que foi feito.';return;}if(k&&c.km!=null&&Number(k)<c.km-5000&&!confirm('A KM informada ('+nf(k)+') é bem menor que a KM atual ('+nf(c.km)+'). Salvar assim mesmo?'))return;
   ok.disabled=true;try{await rpc('revisao_registrar',{p_empresa:company.id,p_carro:c.id,p_data:data.value,p_km:k?Number(k):null,p_itens:itens,p_observacao:obs.value});dlg.close();toast('Revisão registrada para '+c.placa+'.');await carregar();}
   catch(e){erro.textContent=e.message;}finally{ok.disabled=false;}};fim();}

 function agendar(c){const {f,campo,fim,erro,ok}=form('Agendar revisão · '+c.placa);
  const data=campo('Data',el('input'));data.type='date';data.min=hojeManaus();data.value=hojeManaus();const hora=campo('Hora (opcional)',el('input'));hora.type='time';
  const pend=(c.itens||[]).filter(i=>['vencida','proxima'].includes(i.situacao)).map(i=>i.item);
  const tit=campo('O que fazer',el('input'));tit.maxLength=200;tit.value=pend.length?'Revisão: '+pend.join(', '):'Revisão';tit.value=tit.value.slice(0,200);
  const rs=campo('Responsável',el('input'));rs.value=c.responsavel||'';rs.maxLength=60;
  f.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';ok.disabled=true;
   try{await rpc('agenda_salvar',{p_id:null,p_dados:{empresa_id:company.id,data:data.value,hora:hora.value,tipo:'revisao',titulo:tit.value,placa:c.placa,responsavel:rs.value,descricao:c.km!=null?'KM atual: '+nf(c.km):''}});dlg.close();toast('Revisão agendada na Agenda.');await carregar();}
   catch(e){erro.textContent=e.message;}finally{ok.disabled=false;}};fim();}

 function desenharPlano(){planoSec.replaceChildren(el('h2','Plano de revisão'),el('p','Cada item vence pelo que chegar primeiro: a KM ou o tempo. Deixe "Modelos" vazio para valer para todos (ou escreva, por exemplo: GOL, VOYAGE).','section-note'));
  const t=el('table'),hr=el('tr');for(const h of ['Item','A cada (km)','Ou a cada (meses)','Modelos','Ativo',''])hr.append(el('th',h));t.append(hr);
  const linha=(p={})=>{const r=el('tr'),it=el('input'),km=el('input'),me=el('input'),mo=el('input'),at=el('input'),sv=btn(p.id?'Salvar':'Adicionar',p.id?'btn btn-quiet':'btn btn-primary');
   it.value=p.item||'';it.placeholder='Ex.: Correia dentada';km.inputMode='numeric';km.value=p.intervalo_km??'';me.inputMode='numeric';me.value=p.intervalo_meses??'';mo.value=(p.modelos||[]).join(', ');mo.placeholder='Todos';at.type='checkbox';at.checked=p.ativo!==false;
   for(const [i,l] of [[it,'Item'],[km,'Intervalo em km'],[me,'Intervalo em meses'],[mo,'Modelos'],[at,'Ativo']])i.setAttribute('aria-label',l+(p.item?' · '+p.item:''));
   sv.onclick=async()=>{sv.disabled=true;try{await rpc('revisao_plano_salvar',{p_empresa:company.id,p_id:p.id||null,p_dados:{item:it.value,intervalo_km:km.value.replace(/\D/g,''),intervalo_meses:me.value.replace(/\D/g,''),modelos:mo.value.split(',').map(s=>s.trim()).filter(Boolean),ativo:at.checked}});toast('Plano salvo.');await carregar();}catch(e){toast(e.message,true);}finally{sv.disabled=false;}};
   for(const i of [it,km,me,mo,at]){const d=el('td');d.append(i);r.append(d);}const d=el('td');d.append(sv);r.append(d);t.append(r);};
  for(const p of dados.planos||[])linha(p);linha();const w=el('div',null,'table-scroll');w.append(t);planoSec.append(w);}

 await carregar();
}
