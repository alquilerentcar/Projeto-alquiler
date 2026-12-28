// Infrações de trânsito por carro: lista, filtros e cadastro. Não lança cobrança para o locatário.
import {PERIODOS,validarSelecao,previa,numeroParcelas} from './infracoes-parcelamento-core.mjs?v=20261228';
export const SITUACOES={aberta:{nome:'Em aberto',cls:'rv-laranja'},vencida:{nome:'Vencida',cls:'rv-vermelho'},recurso:{nome:'Em recurso',cls:'rv-cinza'},descontada:{nome:'Descontada no caução',cls:'rv-verde'},paga:{nome:'Paga',cls:'rv-verde'},cancelada:{nome:'Cancelada',cls:'rv-cinza'},parcelada:{nome:'Parcelada',cls:'rv-cinza'}};
const PENDENTES=['aberta','vencida','recurso'];
export const dinheiro=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/ /g,' ');
const simples=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
// "1.234,56", "1234,56" ou "1234.56" → número; texto inválido → null.
export function lerValor(t){const s=String(t??'').replace(/R\$|\s/g,'');if(!s)return null;const n=s.includes(',')?s.replace(/\./g,'').replace(',','.'):s;return /^\d+(\.\d{1,2})?$/.test(n)&&Number(n)>0?Number(n):null;}
// Data e hora no fuso de Manaus.
export function partes(iso){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(iso)).map(x=>[x.type,x.value]));return {data:`${p.year}-${p.month}-${p.day}`,hora:`${p.hour}:${p.minute}`};}
export function filtrar(lista,{busca='',situacao='',locatario=''}={}){const b=simples(busca).trim();
 return lista.filter(i=>(!situacao||(situacao==='pendentes'?PENDENTES.includes(i.situacao):i.situacao===situacao))&&(!locatario||(locatario==='-'?!i.cliente_id:i.cliente_id===locatario))&&(!b||simples([i.placa,i.modelo,i.auto,i.cliente,i.condutor,i.sugerido,i.local,i.descricao].join(' ')).includes(b)));}
// Uma aba por carro, como na planilha: primeiro os que têm infração. Com filtro ligado, só os carros encontrados.
export function abasPorCarro(carros,lista,f={}){const achadas=filtrar(lista,f),filtrando=!!(f.situacao||f.locatario),b=simples(f.busca).trim();
 return carros.map(c=>({...c,itens:achadas.filter(i=>i.carro_id===c.id)})).filter(c=>c.itens.length||(!filtrando&&(!b||simples(c.placa+' '+(c.modelo||'')).includes(b))&&!lista.some(i=>i.carro_id===c.id)))
  .sort((x,y)=>(y.itens.length>0)-(x.itens.length>0)||x.placa.localeCompare(y.placa));}
export const soma=l=>Math.round(l.reduce((s,i)=>s+Number(i.valor)*100,0))/100;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,cls='btn btn-quiet')=>{const b=el('button',text,cls);b.type='button';return b;};
const opcoes=(sel,lst,valor='')=>{sel.replaceChildren(...lst.map(([v,l])=>{const o=el('option',l);o.value=v;return o;}));sel.value=valor;return sel;};

export async function mountInfracoes({db,company,host,toast=()=>{}}){
 const rpc=async(n,a)=>{const r=await db.rpc(n,a);if(r.error)throw Error(/Could not find the function|schema cache/i.test(r.error.message)?(/parcel/i.test(n)?'Aplique sql/infracoes_parcelamento.sql no banco.':'Aplique sql/infracoes.sql no banco.'):r.error.message);return r.data;};
 let dados={infracoes:[],carros:[],clientes:[],admin:false};const sel=new Set();const q=new URLSearchParams(location.search),f={busca:q.get('placa')||'',situacao:'',locatario:''};let visao='carros',aberto='';
 const wrap=el('div',null,'revisoes'),metricas=el('div',null,'metrics dashboard-metrics'),filtros=el('div',null,'rv-filtros'),status=el('p',null,'section-note'),tabela=el('section',null,'panel');status.setAttribute('aria-live','polite');
 host.replaceChildren(wrap);const barra=el('div',null,'inf-barra');barra.hidden=true;barra.setAttribute('role','region');barra.setAttribute('aria-label','Infrações marcadas');wrap.append(metricas,filtros,barra,status,tabela);
 const inBusca=el('input'),selSit=el('select'),selLoc=el('select'),novo=btn('Nova infração','btn btn-primary');inBusca.type='search';inBusca.placeholder='Buscar placa, auto ou local';inBusca.value=f.busca;inBusca.setAttribute('aria-label','Buscar');selSit.setAttribute('aria-label','Situação');selLoc.setAttribute('aria-label','Locatário');
 opcoes(selSit,[['','Todas as situações'],['pendentes','Pendentes (não pagas)'],...Object.entries(SITUACOES).map(([k,s])=>[k,s.nome])]);
 const alternar=el('div',null,'inf-visao');alternar.setAttribute('role','group');alternar.setAttribute('aria-label','Forma de ver');
 for(const [v,l] of [['carros','Por carro'],['lista','Lista completa']]){const b=el('button',l);b.type='button';b.dataset.v=v;b.onclick=()=>{visao=v;desenhar();};alternar.append(b);}
 filtros.append(alternar,inBusca,selSit,selLoc,novo);inBusca.oninput=()=>{f.busca=inBusca.value;desenhar();};selSit.onchange=()=>{f.situacao=selSit.value;desenhar();};selLoc.onchange=()=>{f.locatario=selLoc.value;desenhar();};novo.onclick=()=>editar(null,visao==='carros'?aberto:'');

 async function carregar(){status.textContent='Carregando…';novo.disabled=true;
  try{dados=await rpc('infracoes_painel',{p_empresa:company.id});status.textContent='';novo.disabled=false;for(const id of [...sel])if(!dados.infracoes.some(i=>i.id===id&&PENDENTES.includes(i.situacao)))sel.delete(id);}catch(e){status.textContent=e.message;return;}
  const nomes=new Map(dados.infracoes.filter(i=>i.cliente_id).map(i=>[i.cliente_id,i.cliente]));if(f.locatario&&f.locatario!=='-'&&!nomes.has(f.locatario))f.locatario='';
  opcoes(selLoc,[['','Todos os locatários'],['-','Sem locatário'],...[...nomes].sort((a,b)=>a[1].localeCompare(b[1]))],f.locatario);desenhar();}

 function desenhar(){
  const todas=dados.infracoes,pend=filtrar(todas,{situacao:'pendentes'}),lst=filtrar(todas,f);metricas.replaceChildren();
  for(const [rotulo,valor,nota,acao] of [['Infrações',todas.length,dinheiro(soma(todas)),()=>{f.situacao='';f.locatario='';}],['Pendentes',pend.length,dinheiro(soma(pend)),()=>{f.situacao='pendentes';f.locatario='';}],['Vencidas',filtrar(todas,{situacao:'vencida'}).length,dinheiro(soma(filtrar(todas,{situacao:'vencida'}))),()=>{f.situacao='vencida';f.locatario='';}],['Sem locatário',filtrar(todas,{locatario:'-'}).length,dinheiro(soma(filtrar(todas,{locatario:'-'}))),()=>{f.situacao='';f.locatario='-';}]]){
   const m=el('div',null,'metric rv-clicavel');m.tabIndex=0;m.setAttribute('role','button');m.append(el('span',rotulo),el('strong',String(valor)),el('small',nota,'rv-sub'));m.onclick=()=>{acao();selSit.value=f.situacao;selLoc.value=f.locatario;desenhar();};m.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();m.click();}};metricas.append(m);}
  for(const b of alternar.children)b.setAttribute('aria-pressed',String(b.dataset.v===visao));desenharBarra();
  if(visao==='carros')return desenharCarros();
  tabela.replaceChildren(el('h2','Infrações da frota'),el('p',`${lst.length} infração(ões) · ${dinheiro(soma(lst))}. Para cobrar o locatário, marque as infrações pendentes e use Parcelar.`,'section-note'));
  tabela.append(montarTabela(lst));}

 function montarTabela(lst,comPlaca=true){const t=el('table'),th=el('thead'),hr=el('tr'),tb=el('tbody');for(const h of ['',...(comPlaca?['Placa']:[]),'Data e hora','Auto','Locatário','Local','Valor','Situação',''])hr.append(el('th',h));th.append(hr);t.append(th,tb);
  if(!lst.length){const r=el('tr'),d=el('td','Nenhuma infração neste filtro.');d.colSpan=comPlaca?9:8;r.append(d);tb.append(r);}
  for(const i of lst){const r=el('tr'),p=partes(i.ocorrida_em),s=SITUACOES[i.situacao]||SITUACOES.aberta;
   const pl=el('td',null,'rv-placa');pl.append(el('div',i.placa));if(i.modelo)pl.append(el('small',i.modelo,'rv-sub'));
   const lo=el('td',i.cliente||'Sem locatário');if(!i.cliente){if(i.sugerido)lo.append(el('small','Pode ser '+i.sugerido+' — confira','rv-sub rv-ag'));else if(i.condutor)lo.append(el('small','Na planilha: '+i.condutor,'rv-sub'));}
   const lc=el('td',i.local||'—');if(i.descricao)lc.append(el('small',i.descricao,'rv-sub'));
   const st=el('td');st.append(el('span',s.nome,'rv-badge '+s.cls));if(i.situacao==='parcelada')st.append(el('small','Pago '+dinheiro(i.pago_parcelamento)+' do parcelamento','rv-sub'));if(i.observacao)st.append(el('small',i.observacao,'rv-sub'));
   const mk=el('td',null,'inf-marca');if(PENDENTES.includes(i.situacao)){const ck=el('input');ck.type='checkbox';ck.checked=sel.has(i.id);ck.setAttribute('aria-label','Marcar auto '+i.auto+' para parcelar');ck.onchange=()=>{ck.checked?sel.add(i.id):sel.delete(i.id);desenharBarra();};mk.append(ck);}
const ac=el('td',null,'rv-acoes'),b=btn('Editar');b.setAttribute('aria-label','Editar auto '+i.auto);b.onclick=()=>editar(i);ac.append(b);if(i.situacao==='parcelada'&&dados.admin&&!Number(i.pago_parcelamento)){const d=btn('Desfazer parcelamento');d.onclick=()=>desfazer(i);ac.append(d);}
   r.append(mk);if(comPlaca)r.append(pl);r.append(el('td',p.data.split('-').reverse().join('/')+(i.hora_informada?' '+p.hora:'')),el('td',i.auto),lo,lc,el('td',dinheiro(i.valor)),st,ac);tb.append(r);}
  const w=el('div',null,'table-scroll');w.append(t);return w;}

 function desenharCarros(){const abas=abasPorCarro(dados.carros,dados.infracoes,f);if(!abas.some(c=>c.id===aberto))aberto=abas[0]?.id||'';
  const nav=el('div',null,'inf-abas');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Carros');
  for(const c of abas){const n=c.itens.length,b=el('button',c.placa,'inf-aba'+(n?'':' inf-limpa'));b.type='button';b.id='inf-aba-'+c.id;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(c.id===aberto));b.tabIndex=c.id===aberto?0:-1;b.setAttribute('aria-label',c.placa+(n?`, ${n} infração(ões)`:', sem infrações'));if(n)b.append(el('b',String(n)));
   b.onclick=()=>abrir(c.id);b.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();abrir(abas[(abas.indexOf(c)+d+abas.length)%abas.length].id);};nav.append(b);}
  const abrir=id=>{aberto=id;const x=tabela.querySelector('.inf-abas')?.scrollLeft||0;desenharCarros();const n=tabela.querySelector('.inf-abas');n.scrollLeft=x;document.getElementById('inf-aba-'+id)?.focus({preventScroll:true});document.getElementById('inf-aba-'+id)?.scrollIntoView({block:'nearest',inline:'nearest'});};
  const c=abas.find(x=>x.id===aberto);tabela.replaceChildren(nav);if(!c){tabela.append(el('p','Nenhum carro neste filtro.','section-note'));return;}
  const pend=c.itens.filter(i=>PENDENTES.includes(i.situacao)),corpo=el('div');corpo.setAttribute('role','tabpanel');corpo.setAttribute('aria-labelledby','inf-aba-'+c.id);
  const topo=el('div',null,'inf-topo'),tx=el('div');tx.append(el('h2',c.placa+(c.modelo?' · '+c.modelo:'')),el('p',c.itens.length?`${c.itens.length} infração(ões) · ${dinheiro(soma(c.itens))} · pendente ${dinheiro(soma(pend))}`:'Sem infrações','section-note'));topo.append(tx);corpo.append(topo);
  if(c.itens.length)corpo.append(montarTabela(c.itens,false));tabela.append(corpo);}

 const dlg=el('dialog',null,'ag-dialog');document.body.append(dlg);
 function editar(i,carroId=''){const p=i?partes(i.ocorrida_em):{data:'',hora:''},fm=el('form',null,'ag-form');dlg.replaceChildren(fm);fm.append(el('h2',i?'Infração '+i.auto:'Nova infração'));
  const campo=(rot,inp,valor)=>{const l=el('label');l.append(el('span',rot),inp);if(valor!=null)inp.value=valor;fm.append(l);return inp;};
  const carro=campo('Carro',opcoes(el('select'),[['','Escolha o carro'],...dados.carros.map(c=>[c.id,c.placa+(c.modelo?' · '+c.modelo:'')])],i?.carro_id||carroId));carro.required=true;
  const auto=campo('Número do auto',el('input'),i?.auto||'');auto.required=true;auto.maxLength=40;
  const data=campo('Data',el('input'));data.type='date';data.value=p.data;data.max=partes(new Date()).data;data.required=true;
  const hora=campo('Hora (se souber)',el('input'));hora.type='time';hora.value=i?.hora_informada?p.hora:'';
  const valor=campo('Valor (R$)',el('input'),i?Number(i.valor).toFixed(2).replace('.',','):'');valor.inputMode='decimal';valor.required=true;
  const cli=campo('Locatário',opcoes(el('select'),[['','Sem locatário'],...dados.clientes.map(c=>[c.id,c.nome])],i?.cliente_id||''));
  if(i?.sugerido_id&&!i.cliente_id){const b=btn('Usar sugestão: '+i.sugerido);b.onclick=()=>{cli.value=i.sugerido_id;};fm.append(b);}
  const parc=i?.situacao==='parcelada',sit=campo('Situação',opcoes(el('select'),Object.entries(SITUACOES).filter(([k])=>parc?k==='parcelada':k!=='parcelada').map(([k,s])=>[k,s.nome]),i?.situacao||'aberta'));if(parc){sit.disabled=true;valor.readOnly=true;cli.disabled=true;fm.append(el('p','Infração parcelada: valor, locatário e situação só mudam desfazendo o parcelamento.','section-note'));}
  const local=campo('Local',el('input'),i?.local||'');local.maxLength=300;const desc=campo('Infração (o que foi)',el('input'),i?.descricao||'');desc.maxLength=300;
  const obs=campo('Observação',el('textarea'),i?.observacao||'');obs.maxLength=1000;
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Salvar','btn btn-primary'),cx=btn('Fechar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);fm.append(erro,bar);
  fm.onsubmit=async ev=>{ev.preventDefault();erro.textContent='';const v=lerValor(valor.value);if(v==null){erro.textContent='Confira o valor. Exemplo: 293,47';return;}ok.disabled=true;
   try{await rpc('infracao_salvar',{p_empresa:company.id,p_id:i?.id||null,p_dados:{carro_id:carro.value,auto:auto.value,data:data.value,hora:hora.value,valor:v,cliente_id:cli.value,situacao:sit.value,local:local.value,descricao:desc.value,observacao:obs.value}});dlg.close();toast('Infração salva.');await carregar();}catch(e){erro.textContent=e.message;ok.disabled=false;}};
  dlg.showModal();}
  function desenharBarra(){const itens=dados.infracoes.filter(i=>sel.has(i.id));barra.hidden=!itens.length;barra.replaceChildren();if(!itens.length)return;
  const v=validarSelecao(itens),t=Math.round(itens.reduce((x,i)=>x+Number(i.valor)*100,0))/100;
  barra.append(el('strong',itens.length+(itens.length===1?' infração marcada':' infrações marcadas')+' · '+dinheiro(t)));
  if(v.erro)barra.append(el('span',v.erro,'rv-ag'));
  const limpar=btn('Limpar seleção');limpar.onclick=()=>{sel.clear();desenhar();};barra.append(limpar);
  if(!dados.admin)barra.append(el('span','Só o administrador da empresa parcela.','section-note'));
  else{const p=btn('Parcelar','btn btn-primary');p.disabled=!!v.erro;p.onclick=()=>parcelar(itens,v);barra.append(p);}}

 function parcelar(itens,v){const fm=el('form',null,'ag-form'),op=crypto.randomUUID();dlg.replaceChildren(fm);fm.append(el('h2','Parcelar infrações de '+v.cliente));
  const lista=el('ul',null,'inf-lista');for(const i of itens){const p=partes(i.ocorrida_em);lista.append(el('li',i.auto+' · '+i.placa+' · '+p.data.split('-').reverse().join('/')+' · '+dinheiro(i.valor)));}fm.append(lista,el('p','Soma das multas: '+dinheiro(v.total),'section-note'));
  const campo=(rot,inp,valor)=>{const l=el('label');l.append(el('span',rot),inp);if(valor!=null)inp.value=valor;fm.append(l);return inp;};
  const total=campo('Valor total a pagar no parcelamento (R$)',el('input'),v.total.toFixed(2).replace('.',','));total.inputMode='decimal';total.required=true;
  const hoje=partes(new Date()).data,ini=campo('Primeiro vencimento (início)',el('input'));ini.type='date';ini.min=hoje;ini.value=hoje;ini.required=true;
  const fim=campo('Último vencimento (fim)',el('input'));fim.type='date';fim.min=hoje;fim.required=true;
  const per=campo('Periodicidade',opcoes(el('select'),Object.entries(PERIODOS).map(([k,x])=>[k,x.nome]),'diaria'));
  const pre=el('p',null,'inf-previa');pre.setAttribute('aria-live','polite');const dif=el('p',null,'section-note');fm.append(pre,dif);
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Criar parcelas','btn btn-primary'),cx=btn('Cancelar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);fm.append(erro,bar);
  const calc=()=>{erro.textContent='';const t=lerValor(total.value),x=!t?{erro:'Informe o valor a pagar. Exemplo: 400,00'}:!fim.value?{erro:'Escolha o último vencimento.'}:previa(t,ini.value,fim.value,per.value,dinheiro);
   pre.textContent=x.erro||x.texto;pre.classList.toggle('rv-ag',!!x.erro);ok.disabled=!!x.erro;const d=t?Math.round((t-v.total)*100)/100:0;dif.textContent=d>0?'Acréscimo de '+dinheiro(d)+' sobre as multas.':d<0?'Desconto de '+dinheiro(-d)+' sobre as multas.':'';return x;};
  for(const e of [total,ini,fim,per])e.oninput=calc;calc();
  fm.onsubmit=async ev=>{ev.preventDefault();const x=calc();if(x.erro)return;ok.disabled=true;
   try{await rpc('infracoes_parcelar',{p_empresa:company.id,p_operacao:op,p_cliente:v.cliente_id,p_infracoes:itens.map(i=>i.id),p_total:lerValor(total.value),p_inicio:ini.value,p_fim:fim.value,p_periodicidade:per.value});
    dlg.close();sel.clear();toast(x.n+(x.n===1?' parcela criada':' parcelas criadas')+' em Contas a receber.');await carregar();}catch(e){erro.textContent=e.message;ok.disabled=false;}};
  dlg.showModal();}

 function desfazer(i){const fm=el('form',null,'ag-form');dlg.replaceChildren(fm);fm.append(el('h2','Desfazer parcelamento'),el('p','As parcelas deste parcelamento serão apagadas e as infrações voltam à situação de antes. Só é possível enquanto nada foi pago.'));
  const erro=el('p',null,'ofi-erro'),bar=el('div',null,'ag-acoes'),ok=el('button','Desfazer','btn btn-primary'),cx=btn('Voltar');ok.type='submit';cx.onclick=()=>dlg.close();bar.append(cx,ok);fm.append(erro,bar);
  fm.onsubmit=async ev=>{ev.preventDefault();ok.disabled=true;try{const n=await rpc('infracoes_parcelamento_desfazer',{p_empresa:company.id,p_debito:i.debito_id});dlg.close();toast(n+(n===1?' infração voltou':' infrações voltaram')+' à situação anterior.');await carregar();}catch(e){erro.textContent=e.message;ok.disabled=false;}};dlg.showModal();}
 await carregar();
}
