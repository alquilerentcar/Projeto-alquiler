// Tabela padrão do sistema: todas as colunas com rolagem para o lado, cabeçalho e primeira coluna fixos,
// clique no título ordena, (no celular continua tabela, com a primeira coluna fixa) clique na célula mostra o conteúdo inteiro (com Copiar), setas andam entre as células,
// escolha de colunas (lembrada neste aparelho), planilha CSV.
// melhorarTabela(table): aplica o mesmo padrão numa tabela que a tela já montou (usado em todas as telas pelo ui-plus).
//
// tabelaPadrao({id, colunas:[{k, t, valor:row=>texto, ordem?:row=>valor para ordenar, num?:true, classe?:row=>css, oculta?:true}],
//   acoes?:row=>[botões], aoAbrir?:row=>void (duplo clique / Enter), vazio:'texto', arquivo:'nome-da-planilha'})
// devolve {el, definir(linhas), linhasNaTela() (na ordem que está na tela)}.
const criar=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const ler=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch{return null;}};
const gravar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const lerS=k=>{try{return JSON.parse(sessionStorage.getItem(k)||'null');}catch{return null;}};
const gravarS=(k,v)=>{try{sessionStorage.setItem(k,JSON.stringify(v));}catch{}};
const comparar=(a,b)=>{if(a==null||a==='')return b==null||b===''?0:1;if(b==null||b==='')return -1;if(typeof a==='number'&&typeof b==='number')return a-b;return String(a).localeCompare(String(b),'pt-BR',{numeric:true,sensitivity:'base'});};

// Estilo da tabela padrão (entra uma vez na página).
const CSS=`
.tp{display:flex;flex-direction:column;gap:8px;position:relative}
.tp-barra{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:36px;position:relative}
.tp-celula{flex:1 1 320px;display:flex;align-items:center;gap:10px;min-width:0;padding:4px 10px;min-height:34px;border:1px dashed var(--ui-border,#d6dbe4);border-radius:10px;font-size:13px;color:var(--ui-muted,#5b6577)}
.tp-celula:empty::before{content:attr(data-dica);font-size:12px}
.tp-celula b{white-space:nowrap;color:var(--ui-accent,#1d3fa8)}
.tp-celula-texto{flex:1;min-width:0;color:#17243b;overflow-wrap:anywhere;user-select:text}
.tp-ferramentas{display:flex;align-items:center;gap:6px;margin-left:auto}
.tp-contagem{font-size:12px;font-weight:650;color:var(--ui-muted,#5b6577);padding:0 6px;white-space:nowrap}
.tp-btn{padding:6px 12px!important;min-height:0!important;font-size:13px!important}
.tp-colunas{position:absolute;right:0;top:44px;z-index:30;display:flex;flex-direction:column;gap:6px;padding:12px 14px;min-width:220px;max-height:60vh;overflow:auto;background:#fff;border:1px solid var(--ui-border,#d6dbe4);border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.16)}
.tp-colunas[hidden]{display:none}
.tp-colunas label{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:13px;cursor:pointer}
.tp-scroll{max-height:min(70vh,760px);overflow:auto!important;border:1px solid var(--ui-border,#d6dbe4);border-radius:12px}
.tp-tabela{border-collapse:separate;border-spacing:0;width:max-content;min-width:100%}
.tp-tabela th,.tp-tabela td{white-space:nowrap;max-width:340px;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid var(--ui-border,#e4e8ef);border-right:1px solid #eef1f5}
.tp-tabela thead th{position:sticky;top:0;z-index:2;background:#f3f5f9;padding:0}
.tp-tabela thead th:empty{padding:8px}
.tp-ordenar{all:unset;box-sizing:border-box;display:block;width:100%;padding:9px 12px;font-size:11.5px;font-weight:750;letter-spacing:.03em;text-transform:uppercase;color:#46536a;cursor:pointer}
.tp-ordenar:hover{color:var(--ui-accent,#1d3fa8);background:#e9edf6}
.tp-ordenar:focus-visible{outline:2px solid var(--ui-accent,#1d3fa8);outline-offset:-2px}
.tp-num,.tp-num .tp-ordenar{text-align:right}
.tp-tabela td{padding:8px 12px;cursor:cell;background:#fff}
.tp-tabela tbody tr:nth-child(even) td{background:#fafbfd}
.tp-tabela tbody tr:hover td{background:#f1f5ff}
.tp-tabela .tp-fixa{position:sticky;left:0;z-index:1;box-shadow:1px 0 0 var(--ui-border,#d6dbe4)}
.tp-tabela thead .tp-fixa{z-index:3}
.tp-tabela td.tp-verde{color:#15803d;font-weight:650}.tp-tabela td.tp-vermelho{color:#b42318;font-weight:650}.tp-tabela td.tp-laranja{color:#b45309;font-weight:650}
.tp-tabela td.tp-sel{outline:2px solid var(--ui-accent,#1d3fa8);outline-offset:-2px;background:#eaf0ff!important}
.tp-tabela td.table-actions{cursor:default;overflow:visible;max-width:none;display:table-cell!important;white-space:nowrap!important}
.tp-tabela td.table-actions>*{display:inline-flex!important;width:auto!important;margin:0 6px 0 0!important;padding:5px 10px!important;min-height:0!important;font-size:12.5px!important;vertical-align:middle}
.tp-tabela thead th{padding:0!important}
.tp-tabela tbody td{padding:7px 12px!important;vertical-align:middle;line-height:1.35}
.tp-barra-auto{margin:6px 0 8px}
.tp-celula{border-radius:0!important;border-style:solid!important;background:#fff}
.tp-scroll,.table-scroll.tp-scroll-auto{border-radius:0!important;border:1px solid #c9d1de!important}
.tp-tabela th,.tp-tabela td,.tp-auto th,.tp-auto td{border-bottom:1px solid #d9dfe9!important;border-right:1px solid #e3e8f0!important}
.tp-tabela tbody td,.tp-auto tbody td{padding:5px 9px!important;font-size:13px;line-height:1.3}
.tp-auto thead th{padding:6px 9px!important;background:#f3f5f9}
.tp-btn{border-radius:0!important}
.tp-acoes{position:fixed;right:0;top:var(--tp-topo,0px);bottom:0;width:188px;z-index:40;display:flex;flex-direction:column;overflow:auto;border-left:1px solid #c9d1de;background:#f3f5f9;font-size:13px}
html.tp-barra-direita body{padding-right:196px}
.tp-acoes[hidden]{display:none}
.tp-acoes h4{margin:0;padding:7px 10px;font-size:11px;font-weight:750;letter-spacing:.04em;color:#46536a;border-bottom:1px solid #c9d1de}
.tp-acoes-sel{padding:8px 10px;border-bottom:1px solid #c9d1de;min-height:40px;color:#5b6577;overflow-wrap:anywhere}
.tp-acoes-sel b{color:#17243b;font-weight:700}
.tp-acoes-grupo{padding:6px 10px 3px;font-size:11px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:#46536a;background:#eaeef5;border-bottom:1px solid #dde3ec}
.tp-acoes button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #dde3ec;border-radius:0;background:transparent;padding:7px 10px;font:inherit;font-size:13px;color:#17243b;cursor:pointer;min-height:0}
.tp-acoes button:hover:not(:disabled),.tp-acoes button:focus-visible:not(:disabled){background:#e4ecff;outline:none}
.tp-acoes button:disabled{color:#9aa4b5;cursor:not-allowed}
.tp-acoes button[data-tom="danger"]:not(:disabled){color:#b42318}
.tp-com-acoes td.table-actions,.tp-com-acoes th.tp-th-acao{display:none!important}
tr.tp-linha-sel>td{background:#eaf0ff!important}
.tp-ver{border:1px solid #c9d1de;border-radius:0;padding:16px 18px;max-width:min(560px,92vw);max-height:80vh;overflow:auto}
.tp-ver::backdrop{background:rgba(11,20,38,.45)}
.tp-ver h3{margin:0 0 10px;font-size:16px}
.tp-ver dl{display:grid;grid-template-columns:minmax(110px,max-content) 1fr;gap:0;margin:0 0 14px;border:1px solid #d9dfe9}
.tp-ver dt,.tp-ver dd{margin:0;padding:6px 10px;border-bottom:1px solid #e3e8f0;font-size:13px;overflow-wrap:anywhere}
.tp-ver dt{background:#f3f5f9;font-weight:700;color:#46536a;border-right:1px solid #e3e8f0}
tr.tp-linha-sel>td.tp-sel{outline:2px solid var(--ui-accent,#1d3fa8);outline-offset:-2px}
@media(max-width:700px){.tp-acoes{left:0;right:0;top:auto;width:auto;max-height:45vh;border-left:0;border-top:1px solid #c9d1de}html.tp-barra-direita body{padding-right:0;padding-bottom:46vh}}

.tp-auto tbody td{cursor:cell}
.tp-auto thead th:first-child,.tp-auto tbody td:first-child{position:sticky;left:0;z-index:1;box-shadow:1px 0 0 var(--ui-border,#d6dbe4)}
.tp-auto tbody td:first-child{background:#fff}.tp-auto tbody tr:nth-child(even) td:first-child{background:#fafbfd}.tp-auto tbody tr:hover td:first-child{background:#f1f5ff}
.tp-auto thead th{position:sticky;top:0;z-index:2}
.tp-auto thead th:first-child{z-index:3}
.tp-auto td.tp-sel{outline:2px solid var(--ui-accent,#1d3fa8);outline-offset:-2px;background:#eaf0ff!important}
.tp-auto .tp-ordenar{padding:0;font:inherit;text-transform:inherit;letter-spacing:inherit;color:inherit;display:inline}
.tp-auto .tp-ordenar:hover{background:none;color:var(--ui-accent,#1d3fa8)}
.table-scroll.tp-scroll-auto{max-height:min(70vh,760px);overflow:auto!important}
@media(max-width:700px){.tp-celula{display:none}.table-scroll.tp-scroll-auto{max-height:70vh}.tp-scroll{max-height:70vh}.tp-tabela th,.tp-tabela td{max-width:220px}.tp-tabela .tp-fixa{max-width:150px;white-space:normal}}
`;
function estilo(){if(document.getElementById('tabela-padrao-css'))return;const s=document.createElement('style');s.id='tabela-padrao-css';s.textContent=CSS;document.head.append(s);}

// ===== Ações da linha no menu da direita =====
// Os botões que a tela já põe na coluna de ações ficam escondidos e aparecem num menu à direita, que só libera com uma linha escolhida
// (clicar numa célula escolhe a linha). Clicar no item do menu aciona o botão original, então permissões e regras seguem iguais.
function dadosDaLinha(tr,titulos){return [...tr.cells].map((c,i)=>[titulos[i]||'',c.classList.contains('table-actions')?'':c.textContent.replace(/\s+/g,' ').trim()]).filter(([t,v])=>t&&v);}
function verLinha(tr,titulos){let d=document.getElementById('tp-ver');if(!d){d=criar('dialog',null,'tp-ver');d.id='tp-ver';document.body.append(d);}
 const dl=criar('dl'),fechar=criar('button','Fechar','btn btn-primary tp-btn');fechar.type='button';fechar.onclick=()=>d.close();
 for(const [t,v] of dadosDaLinha(tr,titulos)){dl.append(criar('dt',t),criar('dd',v));}
 d.replaceChildren(criar('h3','Dados da linha'),dl,fechar);if(!d.open)d.showModal();fechar.focus();}
function itensPadrao(tr,titulos,jaTem){const out=[];
 if(!jaTem.some(i=>/^(ver|detalhes|ver detalhes)$/i.test(i.t)))out.push({t:'Ver',off:false,run:()=>verLinha(tr,titulos)});
 out.push({t:'Copiar linha',off:false,run:async()=>{const txt=dadosDaLinha(tr,titulos).map(([t,v])=>t+': '+v).join('\n');try{await navigator.clipboard.writeText(txt);}catch{const a=criar('textarea');a.value=txt;document.body.append(a);a.select();try{document.execCommand('copy');}catch{}a.remove();}}});
 return out;}
function acoesDaLinha(tr){const out=[];
 for(const td of tr.querySelectorAll('td.table-actions'))for(const e of td.querySelectorAll('button,a[href],select')){
  if(e.classList.contains('la-mais-btn'))continue;
  if(e.tagName==='SELECT'){const rot=(e.options[0]&&!e.options[0].value?e.options[0].textContent:e.getAttribute('aria-label')||'').replace(/[….]+$/,'').replace(/\s+da manuten.*$/i,'').trim();if(rot)out.push({rotulo:rot});for(const o of e.options){if(!o.value)continue;out.push({t:o.textContent.trim(),off:o.disabled||e.disabled,run:()=>{e.value=o.value;e.dispatchEvent(new Event('change',{bubbles:true}));}});}continue;}
  const t=(e.textContent||'').replace(/\s+/g,' ').trim()||e.getAttribute('aria-label')||e.title;if(!t)continue;
  out.push({t,off:e.disabled||e.getAttribute('aria-disabled')==='true',tom:e.dataset.actionTone,run:()=>e.click()});}
 return out;}
const laterais=new Set();let vigiaLaterais=null;
function reavaliarLaterais(){let ativo=null;
 for(const l of laterais){if(!l.table.isConnected){l.aside.remove();laterais.delete(l);continue;}
  if(l.tem()&&l.table.offsetParent!==null&&(l.linha()&&(!ativo||!ativo.linha())||!ativo))ativo=l;}
 for(const l of laterais){const on=l===ativo;l.aside.hidden=!on;l.table.classList.toggle('tp-com-acoes',on||l.tem());}
 document.documentElement.classList.toggle('tp-barra-direita',!!ativo);
 if(ativo){const bt=document.querySelector('.bt');document.documentElement.style.setProperty('--tp-topo',(bt?Math.max(0,Math.round(bt.getBoundingClientRect().bottom)):0)+'px');}}
// A barra de ações fica fixa na lateral direita, do alto ao fim da tela, e só uma por vez (a da tabela que está na tela).
export function acoesLateral(table,sc,{resumo,aoLimpar,titulos=()=>[],marcar}={}){
 const aside=criar('aside',null,'tp-acoes'),cab=criar('h4','AÇÕES'),resumoEl=criar('div',null,'tp-acoes-sel'),lista=criar('div');
 aside.hidden=true;aside.setAttribute('aria-label','Ações da linha escolhida');resumoEl.setAttribute('aria-live','polite');aside.append(cab,resumoEl,lista);
 aside.addEventListener('keydown',e=>{if(e.key==='Escape'&&linha){e.preventDefault();if(aoLimpar)aoLimpar();else{linha=null;atualizar();}}});
 let linha=null,temAcoes=false;const reg={table,aside,tem:()=>temAcoes,linha:()=>linha,limpar:()=>{if(linha){linha=null;table.querySelectorAll('td.tp-sel').forEach(x=>x.classList.remove('tp-sel'));atualizar(true);}}};laterais.add(reg);document.body.append(aside);
 if(!vigiaLaterais)vigiaLaterais=setInterval(reavaliarLaterais,500);
 const linhasTodas=()=>{marcar?.();return [...(table.tBodies[0]?.rows||[])].filter(r=>!(r.cells.length===1&&r.cells[0].colSpan>1)&&!r.classList.contains('rv-detalhe'));};
 const vis=r=>r.style.display!=='none'&&!r.hidden;
 function atualizar(semReavaliar){
  if(linha&&(!linha.isConnected||!vis(linha)))linha=null;
  table.querySelectorAll('tr.tp-linha-sel').forEach(r=>{if(r!==linha)r.classList.remove('tp-linha-sel');});if(linha)linha.classList.add('tp-linha-sel');
  const modelo=linha||linhasTodas().find(vis);temAcoes=!!modelo;
  if(!temAcoes){lista.replaceChildren();if(!semReavaliar)reavaliarLaterais();return;}
  const ca=modelo.querySelector('td.table-actions'),ci=ca?[...modelo.cells].indexOf(ca):-1;const th=ci>=0?table.tHead?.rows[0]?.cells[ci]:null;if(th)th.classList.add('tp-th-acao');
  const proprias=acoesDaLinha(modelo),itens=[...itensPadrao(modelo,titulos(),proprias),...proprias];
  resumoEl.replaceChildren();
  if(linha){const b=criar('b',(resumo?resumo(linha):[...linha.cells].slice(0,2).map(c=>c.textContent.trim()).filter(Boolean).join(' · '))||'Linha escolhida');resumoEl.append(b);}else resumoEl.textContent='Clique numa célula para escolher a linha';
  lista.replaceChildren(...itens.map(i=>{if(i.rotulo)return criar('div',i.rotulo,'tp-acoes-grupo');const b=criar('button',i.t);b.type='button';b.disabled=!linha||i.off;if(i.tom)b.dataset.tom=i.tom;if(!linha)b.title='Escolha uma linha na tabela';
   b.onclick=()=>{const antes=linha;i.run();setTimeout(atualizar,0);if(antes)antes.classList.add('tp-linha-sel');};return b;}));
  if(!semReavaliar)reavaliarLaterais();}
 return {escolher(tr){linha=tr||null;if(linha)for(const o of laterais)if(o!==reg)o.limpar();atualizar();},atualizar:()=>atualizar(),linha:()=>linha};}

export function tabelaPadrao({id,colunas,acoes,aoAbrir,vazio='Nada para mostrar.',arquivo}){
 estilo();
 const chave='bgsys:tabela:'+id,pref=ler(chave)||{},rol=lerS(chave+':rolagem')||{};
 let ocultas=new Set(pref.ocultas||colunas.filter(c=>c.oculta).map(c=>c.k)),ordem=pref.ordem||null,linhas=[],sel=null;
 const el=criar('div',null,'tp'),barra=criar('div',null,'tp-barra'),celulaInfo=criar('div',null,'tp-celula'),ferr=criar('div',null,'tp-ferramentas');
 const contagem=criar('span',null,'tp-contagem'),btCols=criar('button','Colunas','btn btn-quiet tp-btn'),btCsv=criar('button','Baixar planilha','btn btn-quiet tp-btn');btCols.type=btCsv.type='button';
 btCols.setAttribute('aria-haspopup','true');btCols.setAttribute('aria-expanded','false');
 const painelCols=criar('div',null,'tp-colunas');painelCols.hidden=true;
 const scroll=criar('div',null,'table-scroll tp-scroll'),table=criar('table',null,'tp-tabela');table.dataset.semCartoes='';scroll.append(table);scroll.tabIndex=-1;
 celulaInfo.dataset.dica='Clique numa célula para ver o conteúdo inteiro'+(aoAbrir?' · duplo clique abre o item':'');ferr.append(contagem,btCols,btCsv);barra.append(celulaInfo,ferr);el.append(barra,painelCols,scroll);const lateral=acoesLateral(table,scroll,{aoLimpar:()=>mostrarCelula(null),titulos:()=>[...visiveis().map(c=>c.t),'']});
 const salvarPref=()=>gravar(chave,{ocultas:[...ocultas],ordem});
 const visiveis=()=>colunas.filter(c=>!ocultas.has(c.k));
 const ordenadas=()=>{if(!ordem)return linhas;const c=colunas.find(x=>x.k===ordem.k);if(!c)return linhas;const f=c.ordem||c.valor,dir=ordem.dir==='desc'?-1:1;
  return linhas.map((r,i)=>[r,i]).sort((a,b)=>comparar(f(a[0]),f(b[0]))*dir||a[1]-b[1]).map(x=>x[0]);};

 // Barra da célula: mostra o conteúdo inteiro da célula escolhida, com botão Copiar.
 function mostrarCelula(td){table.querySelectorAll('td.tp-sel').forEach(x=>x.classList.remove('tp-sel'));celulaInfo.replaceChildren();sel=td||null;lateral?.escolher(td?td.parentElement:null);if(!td)return;
  td.classList.add('tp-sel');const col=td.dataset.tpCol?colunas.find(c=>c.k===td.dataset.tpCol):null;if(!col)return;
  const txt=td.textContent,copiar=criar('button','Copiar','btn btn-quiet tp-btn');copiar.type='button';
  copiar.onclick=async()=>{try{await navigator.clipboard.writeText(txt);copiar.textContent='Copiado';}catch{const r=document.createRange();r.selectNodeContents(td);const s=getSelection();s.removeAllRanges();s.addRange(r);copiar.textContent='Selecionado';}setTimeout(()=>{copiar.textContent='Copiar';},1500);};
  celulaInfo.append(criar('b',col.t),criar('span',txt||'—','tp-celula-texto'),copiar);}

 function desenhar(){const cols=visiveis(),lista=ordenadas(),thead=criar('thead'),hr=criar('tr'),tbody=criar('tbody');
  cols.forEach((c,i)=>{const th=criar('th',null,(c.num?'tp-num ':'')+(i===0?'tp-fixa':''));const b=criar('button',c.t,'tp-ordenar');b.type='button';
   const ativo=ordem?.k===c.k;th.setAttribute('aria-sort',ativo?(ordem.dir==='desc'?'descending':'ascending'):'none');if(ativo)b.append(criar('span',ordem.dir==='desc'?' ▼':' ▲','tp-seta'));
   b.title='Ordenar por '+c.t;b.onclick=()=>{ordem=!ativo?{k:c.k,dir:'asc'}:ordem.dir==='asc'?{k:c.k,dir:'desc'}:null;salvarPref();desenhar();};th.append(b);hr.append(th);});
  if(acoes)hr.append(criar('th','',''));thead.append(hr);
  for(const r of lista){const tr=criar('tr');tr._tpLinha=r;
   cols.forEach((c,i)=>{const td=criar('td',String(c.valor(r)??''),[c.num?'tp-num':'',i===0?'tp-fixa':'',c.classe?.(r)||''].filter(Boolean).join(' '));td.dataset.tpCol=c.k;td.tabIndex=-1;tr.append(td);});
   if(acoes){const td=criar('td',null,'table-actions');td.append(...(acoes(r)||[]));tr.append(td);}
   tbody.append(tr);}
  if(!lista.length){const tr=criar('tr'),td=criar('td',vazio);td.colSpan=cols.length+(acoes?1:0);tr.append(td);tbody.append(tr);}
  table.replaceChildren(thead,tbody);contagem.textContent=lista.length===1?'1 linha':lista.length+' linhas';mostrarCelula(null);lateral?.atualizar();}

 table.addEventListener('click',e=>{const td=e.target.closest('td[data-tp-col]');if(td&&!e.target.closest('button,a,input,select')){mostrarCelula(td);td.focus({preventScroll:true});}});
 table.addEventListener('dblclick',e=>{const tr=e.target.closest('tbody tr');if(aoAbrir&&tr?._tpLinha&&!e.target.closest('button,a,input,select'))aoAbrir(tr._tpLinha);});
 // Setas andam entre as células; Enter abre a linha; Esc tira a seleção.
 table.addEventListener('keydown',e=>{if(!sel)return;const tr=sel.parentElement;let alvo=null;
  if(e.key==='ArrowRight')alvo=sel.nextElementSibling?.dataset.tpCol?sel.nextElementSibling:null;else if(e.key==='ArrowLeft')alvo=sel.previousElementSibling;
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){const outra=e.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;alvo=outra?.children[[...tr.children].indexOf(sel)]||null;}
  else if(e.key==='Enter'&&aoAbrir&&tr._tpLinha){e.preventDefault();aoAbrir(tr._tpLinha);return;}else if(e.key==='Escape'){mostrarCelula(null);return;}else return;
  if(alvo?.dataset?.tpCol){e.preventDefault();mostrarCelula(alvo);alvo.focus({preventScroll:false});}});
 scroll.addEventListener('scroll',()=>gravarS(chave+':rolagem',{x:scroll.scrollLeft,y:scroll.scrollTop}),{passive:true});

 // Escolha de colunas (a primeira sempre aparece).
 function desenharColunas(){painelCols.replaceChildren(criar('b','Colunas que aparecem'));
  colunas.forEach((c,i)=>{const l=criar('label'),cb=criar('input');cb.type='checkbox';cb.checked=!ocultas.has(c.k);cb.disabled=i===0;
   cb.onchange=()=>{cb.checked?ocultas.delete(c.k):ocultas.add(c.k);salvarPref();desenhar();};l.append(cb,document.createTextNode(' '+c.t));painelCols.append(l);});
  const todas=criar('button','Mostrar todas','btn btn-quiet tp-btn');todas.type='button';todas.onclick=()=>{ocultas.clear();salvarPref();desenharColunas();desenhar();};painelCols.append(todas);}
 const fecharCols=()=>{painelCols.hidden=true;btCols.setAttribute('aria-expanded','false');};
 btCols.onclick=()=>{if(painelCols.hidden){desenharColunas();painelCols.hidden=false;btCols.setAttribute('aria-expanded','true');}else fecharCols();};
 document.addEventListener('click',e=>{if(!painelCols.hidden&&!el.contains(e.target))fecharCols();});
 painelCols.addEventListener('keydown',e=>{if(e.key==='Escape'){fecharCols();btCols.focus();}});

 // Planilha com as colunas visíveis, na ordem da tela.
 btCsv.onclick=()=>{const cols=visiveis(),cel=x=>{const t=String(x??'');return /[;"\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
  const txt=[cols.map(c=>cel(c.t)).join(';'),...ordenadas().map(r=>cols.map(c=>cel(c.valor(r))).join(';'))].join('\r\n');
  const a=criar('a');a.href=URL.createObjectURL(new Blob(['﻿'+txt+'\r\n'],{type:'text/csv;charset=utf-8'}));a.download=((typeof arquivo==='function'?arquivo():arquivo)||id)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};

 return {el,linhasNaTela:()=>ordenadas(),definir(novas){linhas=novas||[];desenhar();requestAnimationFrame(()=>{if(rol.x||rol.y){scroll.scrollLeft=rol.x||0;scroll.scrollTop=rol.y||0;rol.x=rol.y=0;}});}};
}


// ===== Tabelas que a tela já monta: mesmo padrão sem refazer a tela =====
// Entra em tabelas dentro de .table-scroll, com 4 colunas ou mais, fora de janelas e sem campos para digitar.

const num=t=>{t=t.trim();if(!t||t==='—')return null;let m=t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:,?\s*(\d{2}):(\d{2}))?/);if(m)return Date.UTC(+m[3],m[2]-1,+m[1],+(m[4]||0),+(m[5]||0));
 m=t.replace(/R\$\s?/,'').replace(/\s?(%|km|[A-Za-z]{1,3})$/,'').trim();if(/^[-+]?\d{1,3}(\.\d{3})*(,\d+)?$|^[-+]?\d+(,\d+)?$/.test(m))return Number(m.replace(/\./g,'').replace(',','.'));return undefined;};
export function podeMelhorar(table){
 if(!(table instanceof HTMLTableElement)||table.dataset.tpAuto||table.classList.contains('tp-tabela')||table.dataset.semPadrao!==undefined)return false;
 if(table.closest('dialog,td,th,.rv-detalhe,[data-sem-padrao]')||!table.tHead?.rows[0])return false;
 if(table.tHead.rows[0].cells.length<3||table.tBodies[0]?.querySelector('td:not(.table-actions) input:not([type=checkbox]),td:not(.table-actions) select,td:not(.table-actions) textarea'))return false;
 return true;}
export function melhorarTabela(table){
 if(!podeMelhorar(table))return;estilo();
 if(!table.closest('.table-scroll')){const w=document.createElement('div');w.className='table-scroll';table.replaceWith(w);w.append(table);}
 const n=(window.__tpN=(window.__tpN||0)+1),sc=table.closest('.table-scroll'),cab=[...table.tHead.rows[0].cells],titulos=cab.map(th=>th.textContent.trim());
 const chave='bgsys:tabela:'+location.pathname+'|'+titulos.join('|'),pref=ler(chave)||{};let ocultas=new Set(pref.ocultas||[]),ordem=pref.ordem||null,sel=null,ordenando=false;
 table.dataset.tpAuto=String(n);table.dataset.semCartoes='';table.classList.remove('em-cartoes');table.classList.add('tp-auto');sc.classList.add('tp-scroll-auto');
 const acaoCol=i=>!titulos[i]||/^a[çc][õo]es$/i.test(titulos[i])||cab[i]?.classList.contains('actions-head');
 // Barra: célula escolhida, contagem, Colunas, Baixar planilha.
 const barra=criar('div',null,'tp-barra tp-barra-auto'),celulaInfo=criar('div',null,'tp-celula'),ferr=criar('div',null,'tp-ferramentas'),contagem=criar('span',null,'tp-contagem');
 const btCols=criar('button','Colunas','btn btn-quiet tp-btn'),btCsv=criar('button','Baixar planilha','btn btn-quiet tp-btn'),painel=criar('div',null,'tp-colunas');btCols.type=btCsv.type='button';painel.hidden=true;
 celulaInfo.dataset.dica='Clique numa célula para ver o conteúdo inteiro';ferr.append(contagem,btCols,btCsv);barra.append(celulaInfo,ferr,painel);sc.before(barra);
 const marcarAcoes=()=>{const idx=cab.map((_,i)=>i).filter(i=>acaoCol(i));if(!idx.length)return;for(const r of (table.tBodies[0]?.rows||[]))for(const i of idx){const td=r.cells[i];if(td&&!td.classList.contains('table-actions')&&td.colSpan===1&&td.querySelector('button,a[href],select'))td.classList.add('table-actions');}};
 const lateral=acoesLateral(table,sc,{aoLimpar:()=>mostrar(null),titulos:()=>titulos,marcar:marcarAcoes});
 const estiloOc=criar('style');document.head.append(estiloOc);
 const aplicarOcultas=()=>{estiloOc.textContent=[...ocultas].map(i=>`table[data-tp-auto="${n}"] tr>:nth-child(${Number(i)+1}){display:none}`).join('\n');};
 const salvar=()=>gravar(chave,{ocultas:[...ocultas],ordem});
 const linhas=()=>[...(table.tBodies[0]?.rows||[])].filter(r=>!(r.cells.length===1&&r.cells[0].colSpan>1));
 const visivel=r=>r.style.display!=='none'&&!r.hidden;
 // Títulos viram botões de ordenar.
 cab.forEach((th,i)=>{if(acaoCol(i))return;const b=criar('button',titulos[i],'tp-ordenar');b.type='button';b.title='Ordenar por '+titulos[i];th.replaceChildren(b);
  b.onclick=()=>{ordem=ordem?.i!==i?{i,dir:'asc'}:ordem.dir==='asc'?{i,dir:'desc'}:null;salvar();ordenar();};});
 const marcarSeta=()=>cab.forEach((th,i)=>{const b=th.querySelector('.tp-ordenar');if(!b)return;b.querySelector('.tp-seta')?.remove();th.setAttribute('aria-sort',ordem?.i===i?(ordem.dir==='desc'?'descending':'ascending'):'none');if(ordem?.i===i)b.append(criar('span',ordem.dir==='desc'?' ▼':' ▲','tp-seta'));});
 const atualizar=()=>{const v=linhas().filter(visivel).length;contagem.textContent=v===1?'1 linha':v+' linhas';};
 function ordenar(){const tb=table.tBodies[0];marcarSeta();if(!tb){atualizar();return;}const rs=linhas();if(!rs.length){atualizar();return;}
  if(rs.some(r=>r.dataset.tpPos==null))rs.forEach((r,k)=>{r.dataset.tpPos=String(k);});
  let lista;
  if(!ordem)lista=[...rs].sort((a,b)=>a.dataset.tpPos-b.dataset.tpPos);
  else{const i=ordem.i,vals=rs.map(r=>(r.cells[i]?.textContent||'').trim()),nums=vals.map(num),cheios=vals.filter(v=>v&&v!=='—').length;
   const numerica=cheios&&nums.filter(x=>typeof x==='number').length>=cheios*.6,dir=ordem.dir==='desc'?-1:1;
   lista=rs.map((r,k)=>[r,numerica?(typeof nums[k]==='number'?nums[k]:null):vals[k],k]).sort((a,b)=>comparar(a[1],b[1])*dir||a[2]-b[2]).map(x=>x[0]);}
  if(lista.some((r,k)=>r!==rs[k])){ordenando=true;tb.append(...lista);setTimeout(()=>{ordenando=false;},0);}
  atualizar();}
 // Célula escolhida.
 function mostrar(td){table.querySelectorAll('td.tp-sel').forEach(x=>x.classList.remove('tp-sel'));celulaInfo.replaceChildren();sel=td||null;lateral.escolher(td?td.parentElement:null);if(!td)return;td.classList.add('tp-sel');td.tabIndex=-1;
  const i=[...td.parentElement.cells].indexOf(td),txt=td.textContent.trim(),copiar=criar('button','Copiar','btn btn-quiet tp-btn');copiar.type='button';
  copiar.onclick=async()=>{try{await navigator.clipboard.writeText(txt);copiar.textContent='Copiado';}catch{copiar.textContent='Selecione e copie';}setTimeout(()=>{copiar.textContent='Copiar';},1500);};
  celulaInfo.append(criar('b',titulos[i]||''),criar('span',txt||'—','tp-celula-texto'),copiar);}
 table.addEventListener('click',e=>{const td=e.target.closest('td');if(!td||td.closest('table')!==table||e.target.closest('button,a,input,select,label')||td.colSpan>1)return;if(acaoCol([...td.parentElement.cells].indexOf(td)))return;mostrar(td);td.focus({preventScroll:true});});
 // Duplo clique: usa o botão Abrir/Editar/Ver da linha, se existir.
 table.addEventListener('dblclick',e=>{const tr=e.target.closest('tbody tr');if(!tr||e.target.closest('button,a,input,select'))return;const b=[...tr.querySelectorAll('button,a')].find(x=>/^(abrir|editar|ver|detalhes)/i.test(x.textContent.trim())&&!x.disabled);if(b){getSelection()?.removeAllRanges();b.click();}});
 table.addEventListener('keydown',e=>{if(!sel)return;const tr=sel.parentElement,i=[...tr.cells].indexOf(sel);let alvo=null;
  if(e.key==='ArrowRight')alvo=tr.cells[i+1];else if(e.key==='ArrowLeft')alvo=tr.cells[i-1];
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){let o=tr;do{o=e.key==='ArrowDown'?o.nextElementSibling:o.previousElementSibling;}while(o&&!visivel(o));alvo=o?.cells[i];}
  else if(e.key==='Escape'){mostrar(null);return;}else return;
  if(alvo&&alvo.colSpan===1&&!acaoCol([...alvo.parentElement.cells].indexOf(alvo))){e.preventDefault();mostrar(alvo);alvo.focus();}});
 // Colunas.
 const fechar=()=>{painel.hidden=true;btCols.setAttribute('aria-expanded','false');};
 btCols.onclick=()=>{if(!painel.hidden)return fechar();painel.replaceChildren(criar('b','Colunas que aparecem'));
  titulos.forEach((t,i)=>{if(acaoCol(i))return;const l=criar('label'),cb=criar('input');cb.type='checkbox';cb.checked=!ocultas.has(i);cb.disabled=i===0;cb.onchange=()=>{cb.checked?ocultas.delete(i):ocultas.add(i);salvar();aplicarOcultas();};l.append(cb,document.createTextNode(' '+t));painel.append(l);});
  const todas=criar('button','Mostrar todas','btn btn-quiet tp-btn');todas.type='button';todas.onclick=()=>{ocultas.clear();salvar();aplicarOcultas();fechar();};painel.append(todas);painel.hidden=false;btCols.setAttribute('aria-expanded','true');};
 document.addEventListener('click',e=>{if(!painel.hidden&&!barra.contains(e.target))fechar();});
 painel.addEventListener('keydown',e=>{if(e.key==='Escape'){fechar();btCols.focus();}});
 // Planilha com o que aparece na tela.
 btCsv.onclick=()=>{const cols=titulos.map((t,i)=>i).filter(i=>!acaoCol(i)&&!ocultas.has(i)),cel=x=>{const t=String(x??'').replace(/\s+/g,' ').trim();return /[;"\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
  const txt=[cols.map(i=>cel(titulos[i])).join(';'),...linhas().filter(visivel).map(r=>cols.map(i=>cel(r.cells[i]?.textContent)).join(';'))].join('\r\n');
  const nome=(document.querySelector('h1')?.textContent||'tabela').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'tabela';
  const a=criar('a');a.href=URL.createObjectURL(new Blob(['﻿'+txt+'\r\n'],{type:'text/csv;charset=utf-8'}));a.download=nome+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
 // A tela redesenha as linhas: mantém a ordem escolhida e a contagem.
 let agendado=false;
 new MutationObserver(()=>{if(ordenando||agendado)return;agendado=true;requestAnimationFrame(()=>{agendado=false;if(!table.isConnected)return;if(sel&&!sel.isConnected)mostrar(null);if(ordem)ordenar();else atualizar();lateral.atualizar();});})
  .observe(table,{childList:true,subtree:true,attributes:true,attributeFilter:['style','hidden']});
 // Se a tabela sair da tela, a barra sai junto.
 const vigia=setInterval(()=>{if(!table.isConnected){barra.remove();estiloOc.remove();lateral.atualizar();clearInterval(vigia);}},3000);
 aplicarOcultas();if(ordem)ordenar();else{marcarSeta();atualizar();}
 lateral.atualizar();
}
