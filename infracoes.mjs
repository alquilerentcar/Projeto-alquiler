// Infrações de trânsito por carro: lista, filtros e cadastro. Não lança cobrança para o locatário.
export const SITUACOES={aberta:{nome:'Em aberto',cls:'rv-laranja'},vencida:{nome:'Vencida',cls:'rv-vermelho'},recurso:{nome:'Em recurso',cls:'rv-cinza'},descontada:{nome:'Descontada no caução',cls:'rv-verde'},paga:{nome:'Paga',cls:'rv-verde'},cancelada:{nome:'Cancelada',cls:'rv-cinza'}};
const PENDENTES=['aberta','vencida','recurso'];
export const dinheiro=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/ /g,' ');
const simples=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
// "1.234,56", "1234,56" ou "1234.56" → número; texto inválido → null.
export function lerValor(t){const s=String(t??'').replace(/R\$|\s/g,'');if(!s)return null;const n=s.includes(',')?s.replace(/\./g,'').replace(',','.'):s;return /^\d+(\.\d{1,2})?$/.test(n)&&Number(n)>0?Number(n):null;}
// Data e hora no fuso de Manaus.
export function partes(iso){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(iso)).map(x=>[x.type,x.value]));return {data:`${p.year}-${p.month}-${p.day}`,hora:`${p.hour}:${p.minute}`};}
export function filtrar(lista,{busca='',situacao='',locatario=''}={}){const b=simples(busca).trim();
 return lista.filter(i=>(!situacao||(situacao==='pendentes'?PENDENTES.includes(i.situacao):i.situacao===situacao))&&(!locatario||(locatario==='-'?!i.cliente_id:i.cliente_id===locatario))&&(!b||simples([i.placa,i.modelo,i.auto,i.cliente,i.condutor,i.sugerido,i.local,i.descricao].join(' ')).includes(b)));}
export const soma=l=>Math.round(l.reduce((s,i)=>s+Number(i.valor)*100,0))/100;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,cls='btn btn-quiet')=>{const b=el('button',text,cls);b.type='button';return b;};
const opcoes=(sel,lst,valor='')=>{sel.replaceChildren(...lst.map(([v,l])=>{const o=el('option',l);o.value=v;return o;}));sel.value=valor;return sel;};

export async function mountInfracoes({db,company,host,toast=()=>{}}){
 const rpc=async(n,a)=>{const r=await db.rpc(n,a);if(r.error)throw Error(/Could not find the function|schema cache/i.test(r.error.message)?'Aplique sql/infracoes.sql no banco.':r.error.message);return r.data;};
 let dados={infracoes:[],carros:[],clientes:[]};const q=new URLSearchParams(location.search),f={busca:q.get('placa')||'',situacao:'',locatario:''};
 const wrap=el('div',null,'revisoes'),metricas=el('div',null,'metrics dashboard-metrics'),filtros=el('div',null,'rv-filtros'),status=el('p',null,'section-note'),tabela=el('section',null,'panel');status.setAttribute('aria-live','polite');
 host.replaceChildren(wrap);wrap.append(metricas,filtros,status,tabela);
 const inBusca=el('input'),selSit=el('select'),selLoc=el('select'),novo=btn('Nova infração','btn btn-primary');inBusca.type='search';inBusca.placeholder='Buscar placa, auto ou local';inBusca.value=f.busca;inBusca.setAttribute('aria-label','Buscar');selSit.setAttribute('aria-label','Situação');selLoc.setAttribute('aria-label','Locatário');
 opcoes(selSit,[['','Todas as situações'],['pendentes','Pendentes (não pagas)'],...Object.entries(SITUACOES).map(([k,s])=>[k,s.nome])]);
 filtros.append(inBusca,selSit,selLoc,novo);inBusca.oninput=()=>{f.busca=inBusca.value;desenhar();};selSit.onchange=()=>{f.situacao=selSit.value;desenhar();};selLoc.onchange=()=>{f.locatario=selLoc.value;desenhar();};novo.onclick=()=>editar();

 async function carregar(){status.textContent='Carregando…';novo.disabled=true;
  try{dados=await rpc('infracoes_painel',{p_empresa:company.id});status.textContent='';novo.disabled=false;}catch(e){status.textContent=e.message;return;}
  const nomes=new Map(dados.infracoes.filter(i=>i.cliente_id).map(i=>[i.cliente_id,i.cliente]));if(f.locatario&&f.locatario!=='-'&&!nomes.has(f.locatario))f.locatario='';
  opcoes(selLoc,[['','Todos os locatários'],['-','Sem locatário'],...[...nomes].sort((a,b)=>a[1].localeCompare(b[1]))],f.locatario);desenhar();}

 function desenhar(){
  const todas=dados.infracoes,pend=filtrar(todas,{situacao:'pendentes'}),lst=filtrar(todas,f);metricas.replaceChildren();
  for(const [rotulo,valor,nota,acao] of [['Infrações',todas.length,dinheiro(soma(todas)),()=>{f.situacao='';f.locatario='';}],['Pendentes',pend.length,dinheiro(soma(pend)),()=>{f.situacao='pendentes';f.locatario='';}],['Vencidas',filtrar(todas,{situacao:'vencida'}).length,dinheiro(soma(filtrar(todas,{situacao:'vencida'}))),()=>{f.situacao='vencida';f.locatario='';}],['Sem locatário',filtrar(todas,{locatario:'-'}).length,dinheiro(soma(filtrar(todas,{locatario:'-'}))),()=>{f.situacao='';f.locatario='-';}]]){
   const m=el('div',null,'metric rv-clicavel');m.tabIndex=0;m.setAttribute('role','button');m.append(el('span',rotulo),el('strong',String(valor)),el('small',nota,'rv-sub'));m.onclick=()=>{acao();selSit.value=f.situacao;selLoc.value=f.locatario;desenhar();};m.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();m.click();}};metricas.append(m);}
  tabela.replaceChildren(el('h2','Infrações da frota'),el('p',`${lst.length} infração(ões) · ${dinheiro(soma(lst))}. Esta tela é só controle: não lança cobrança para o locatário.`,'section-note'));
  const t=el('table'),th=el('thead'),hr=el('tr'),tb=el('tbody');for(const h of ['Placa','Data e hora','Auto','Locatário','Local','Valor','Situação',''])hr.append(el('th',h));th.append(hr);t.append(th,tb);
  if(!lst.length){const r=el('tr'),d=el('td','Nenhuma infração neste filtro.');d.colSpan=8;r.append(d);tb.append(r);}
  for(const i of lst){const r=el('tr'),p=partes(i.ocorrida_em),s=SITUACOES[i.situacao]||SITUACOES.aberta;
   const pl=el('td',null,'rv-placa');pl.append(el('div',i.placa));if(i.modelo)pl.append(el('small',i.modelo,'rv-sub'));
   const lo=el('td',i.cliente||'Sem locatário');if(!i.cliente){if(i.sugerido)lo.append(el('small','Pode ser '+i.sugerido+' — confira','rv-sub rv-ag'));else if(i.condutor)lo.append(el('small','Na planilha: '+i.condutor,'rv-sub'));}
   const lc=el('td',i.local||'—');if(i.descricao)lc.append(el('small',i.descricao,'rv-sub'));
   const st=el('td');st.append(el('span',s.nome,'rv-badge '+s.cls));if(i.observacao)st.append(el('small',i.observacao,'rv-sub'));
   const ac=el('td',null,'rv-acoes'),b=btn('Editar');b.setAttribute('aria-label','Editar auto '+i.auto);b.onclick=()=>editar(i);ac.append(b);
   r.append(pl,el('td',p.data.split('-').reverse().join('/')+(i.hora_informada?' '+p.hora:'')),el('td',i.auto),lo,lc,el('td',dinheiro(i.valor)),st,ac);tb.append(r);}
  const w=el('div',null,'table-scroll');w.append(t);tabela.append(w);}

 const dlg=el('dialog',null,'ag-dialog');document.body.append(dlg);
 function editar(i){const p=i?partes(i.ocorrida_em):{data:'',hora:''},fm=el('form',null,'ag-form');dlg.replaceChildren(fm);fm.append(el('h2',i?'Infração '+i.auto:'Nova infração'));
  const campo=(rot,inp,valor)=>{const l=el('label');l.append(el('span',rot),inp);if(valor!=null)inp.value=valor;fm.append(l);return inp;};
  const carro=campo('Carro',opcoes(el('select'),[['','Escolha o carro'],...dados.carros.map(c=>[c.id,c.placa+(c.modelo?' · '+c.modelo:'')])],i?.carro_id||''));carro.required=true;
  const auto=campo('Número do auto',el('input'),i?.auto||'');auto.required=true;auto.maxLength=40;
  const data=campo('Data',el('input'));data.type='date';data.value=p.data;data.max=partes(new Date()).data;data.required=true;
  const hora=campo('Hora (se souber)',el('input'));hora.type='time';hora.value=i?.hora_informada?p.hora:'';
  const valor=campo('Valor (R$)',el('input'),i?Number(i.valor).toFixed(2).replace('.',','):'');valor.inputMode='decimal';valor.required=true;
  const cli=campo('Locatário',opcoes(el('select'),[['','Sem locatário'],...dados.clientes.map(c=>[c.id,c.nome])],i?.cliente_id||''));
  if(i?.sugerido_id&&!i.cliente_id){const b=btn('Usar sugestão: '+i.sugerido);b.onclick=()=>{cli.value=i.sugerido_id;};fm.append(b);}
  const sit=campo('Situação',opcoes(el('select'),Object.entries(SITUACOES).map(([k,s])=>[k,s.nome]),i?.situacao||'aberta'));
  const local=campo('Local',el('input'),i?.local||'');local.maxLength=300;const desc=campo('Infração (o que foi)',el('input'),i?.descricao||'');desc.maxLength=300;
  const obs=campo('Observação',el('textarea'),i?.observacao||'');obs.maxLength=1000;
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Salvar','btn btn-primary'),cx=btn('Fechar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);fm.append(erro,bar);
  fm.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';const v=lerValor(valor.value);if(v==null){erro.textContent='Confira o valor. Exemplo: 293,47';return;}ok.disabled=true;
   try{await rpc('infracao_salvar',{p_empresa:company.id,p_id:i?.id||null,p_dados:{carro_id:carro.value,auto:auto.value,data:data.value,hora:hora.value,valor:v,cliente_id:cli.value,situacao:sit.value,local:local.value,descricao:desc.value,observacao:obs.value}});dlg.close();toast('Infração salva.');await carregar();}catch(e){erro.textContent=e.message;ok.disabled=false;}};
  dlg.showModal();}
 await carregar();
}
