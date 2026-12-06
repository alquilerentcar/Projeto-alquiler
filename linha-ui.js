// Tabelas de todas as telas (carregado pelo site-ui.js):
// 1) Linha com muitos botões: fica 1 principal à vista e o resto vai para "⋯ Mais" (os botões continuam dentro da linha,
//    então cliques e permissões funcionam igual).
// 2) Coluna "Situação"/"Status": o texto vira etiqueta colorida (Locado azul, Disponível verde, Manutenção laranja,
//    Vendido cinza, atraso vermelho). O texto da célula não muda (busca, ordenação e exportação seguem iguais).
(function(){
 if(window.__linhaUi)return;window.__linhaUi=true;
 const CSS=`
.la-mais{position:relative;display:inline-flex;vertical-align:middle}
.tp-tabela td.table-actions>.la-mais,td.table-actions>.la-mais{padding:0!important;margin:0!important;min-height:0!important;border:0!important;background:none!important}
.la-mais-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;font-size:12.5px;border-radius:9px;cursor:pointer;border:1px solid var(--ui-border,#d6dbe4);background:var(--ui-surface,#fff);color:inherit;font-weight:650;line-height:1.2}
.la-mais-btn:hover,.la-mais-btn[aria-expanded="true"]{border-color:var(--t-neon2,#3b82f6);box-shadow:0 0 0 3px color-mix(in srgb,var(--t-neon2,#3b82f6) 18%,transparent)}
.la-mais-btn svg{width:15px;height:15px}
.la-menu{position:fixed;z-index:1000;min-width:210px;max-width:300px;max-height:min(60vh,420px);overflow:auto;padding:6px;border-radius:12px;background:var(--ui-surface,#fff);color:var(--ui-text,#111827);border:1px solid var(--ui-border,#d6dbe4);box-shadow:0 18px 40px rgba(15,23,42,.22),0 0 0 1px color-mix(in srgb,var(--t-neon,#22d3ee) 14%,transparent);display:flex;flex-direction:column;gap:2px;animation:la-abre .14s ease-out}
.la-menu[hidden]{display:none}
.la-menu>*{display:flex!important;width:100%!important;justify-content:flex-start!important;text-align:left!important;margin:0!important;padding:8px 11px!important;min-height:0!important;font-size:13px!important;border:0!important;border-radius:8px!important;background:none!important;box-shadow:none!important;color:inherit!important;text-decoration:none!important;white-space:nowrap;font-weight:550!important;cursor:pointer}
.la-menu>*:hover,.la-menu>*:focus-visible{background:color-mix(in srgb,var(--t-neon2,#3b82f6) 12%,transparent)!important;outline:none}
.la-menu>[disabled],.la-menu>[aria-disabled="true"]{opacity:.45;cursor:not-allowed}
.la-menu>[data-action-tone="danger"]{color:#dc2626!important}
@keyframes la-abre{from{opacity:0;transform:translateY(-4px)}}
.etq{display:inline-flex;align-items:center;gap:6px;padding:2px 10px 2px 8px;border-radius:999px;font-size:12px;font-weight:700;line-height:1.5;white-space:nowrap;border:1px solid transparent}
.etq::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;box-shadow:0 0 6px currentColor}
.etq-azul{color:#1d4ed8;background:rgba(59,130,246,.12);border-color:rgba(59,130,246,.28)}
.etq-verde{color:#15803d;background:rgba(34,197,94,.12);border-color:rgba(34,197,94,.3)}
.etq-laranja{color:#c2410c;background:rgba(249,115,22,.12);border-color:rgba(249,115,22,.3)}
.etq-cinza{color:#475569;background:rgba(100,116,139,.12);border-color:rgba(100,116,139,.28)}
.etq-vermelho{color:#dc2626;background:rgba(239,68,68,.12);border-color:rgba(239,68,68,.3)}
html[data-tema="escuro"] .etq-azul{color:#93c5fd}html[data-tema="escuro"] .etq-verde{color:#86efac}html[data-tema="escuro"] .etq-laranja{color:#fdba74}html[data-tema="escuro"] .etq-cinza{color:#cbd5e1}html[data-tema="escuro"] .etq-vermelho{color:#fca5a5}
@media(prefers-reduced-motion:reduce){.la-menu{animation:none}}
@media print{.la-mais{display:none!important}}`;
 const norm=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
 // ===== Etiquetas =====
 const CORES=[
  ['vermelho',/(atras|vencid|bloquead|recusad|negad|inadimpl|reprovad)/],
  ['laranja',/(manutenc|revisao|oficina|pendent|aguard|em analise|aberta|aberto|parcial|reservad|indisponivel|rascunho|enviado|a receber|a vencer)/],
  ['cinza',/(vendid|inativ|encerrad|finalizad|arquivad|devolvid|expirad|baixad|cancelad|sem )/],
  ['verde',/(disponivel|pago|paga|recebid|quitad|conclu|resolvid|assinad|aprovad|liberad|em dia|ok$)/],
  ['azul',/(locad|em andamento|em uso|alugad|ocupad|fidelidade|substitu|ativo|ativa)/]];
 const corDe=t=>{const k=norm(t);if(!k||k.length>40)return null;for(const [c,re] of CORES)if(re.test(k))return c;return null;};
 const COLUNA=/^(situacao|status|situacao do veiculo|situacao atual|status do pagamento)$/;
 function etiquetas(table){
  const ths=[...table.querySelectorAll('thead th')];if(!ths.length)return;
  const idx=ths.map((th,i)=>COLUNA.test(norm(th.textContent))?i:-1).filter(i=>i>=0);if(!idx.length)return;
  for(const tr of table.tBodies[0]?.rows||[])for(const i of idx){const td=tr.cells[i];if(!td||td.classList.contains('table-actions'))continue;
   const span=td.firstElementChild;
   if(span&&span.classList.contains('etq')&&td.childNodes.length===1){const c=corDe(span.textContent);if(c&&!span.classList.contains('etq-'+c))span.className='etq etq-'+c;continue;}
   if(td.children.length||td.childNodes.length!==1)continue;
   const texto=td.textContent.trim(),c=corDe(texto);if(!c)continue;
   const s=document.createElement('span');s.className='etq etq-'+c;s.textContent=texto;td.replaceChildren(s);}
 }
 // ===== ⋯ Mais =====
 let aberto=null;
 const fechar=()=>{if(!aberto)return;aberto.menu.hidden=true;aberto.btn.setAttribute('aria-expanded','false');aberto=null;};
 function posicionar(btn,menu){const r=btn.getBoundingClientRect();menu.style.visibility='hidden';menu.hidden=false;
  const w=menu.offsetWidth,h=menu.offsetHeight;let left=Math.min(r.right-w,innerWidth-w-8);left=Math.max(8,left);
  let top=r.bottom+6;if(top+h>innerHeight-8&&r.top-h-6>8)top=r.top-h-6;
  menu.style.left=left+'px';menu.style.top=top+'px';menu.style.visibility='';}
 const visivel=n=>!n.hidden&&n.style.display!=='none';
 const acao=n=>(n.matches('button,a[href],a.btn')&&!n.classList.contains('la-mais-btn'));
 function agrupar(td){
  if(td.querySelector(':scope>.la-mais')){return;}
  const itens=[...td.children].filter(n=>acao(n)&&visivel(n));
  if(itens.length<=2)return;
  const principal=itens.find(n=>n.classList.contains('btn-primary')&&!n.disabled)||itens.find(n=>!n.disabled)||itens[0];
  const resto=itens.filter(n=>n!==principal);
  const caixa=document.createElement('div');caixa.className='la-mais';
  const btn=document.createElement('button');btn.type='button';btn.className='la-mais-btn';btn.setAttribute('aria-haspopup','menu');btn.setAttribute('aria-expanded','false');
  btn.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><span>Mais</span>';
  btn.title='Mais ações';
  const menu=document.createElement('div');menu.className='la-menu';menu.setAttribute('role','menu');menu.hidden=true;
  for(const n of resto){n.setAttribute('role','menuitem');menu.append(n);}
  caixa.append(btn,menu);
  // A caixa entra logo depois do principal (selects e outros controles ficam onde estavam).
  principal.after(caixa);
  btn.addEventListener('click',e=>{e.stopPropagation();if(aberto&&aberto.menu===menu){fechar();return;}fechar();posicionar(btn,menu);btn.setAttribute('aria-expanded','true');aberto={btn,menu};menu.querySelector('[role=menuitem]:not([disabled])')?.focus({preventScroll:true});});
  menu.addEventListener('click',e=>{e.stopPropagation();if(e.target.closest('[role=menuitem]'))setTimeout(fechar,0);});
  menu.addEventListener('keydown',e=>{const l=[...menu.querySelectorAll('[role=menuitem]:not([disabled])')],i=l.indexOf(document.activeElement);
   if(e.key==='ArrowDown'){e.preventDefault();l[(i+1)%l.length]?.focus();}else if(e.key==='ArrowUp'){e.preventDefault();l[(i-1+l.length)%l.length]?.focus();}else if(e.key==='Escape'){e.preventDefault();fechar();btn.focus();}});
 }
 function varrer(root){
  for(const td of root.querySelectorAll('td.table-actions'))agrupar(td);
  for(const t of root.querySelectorAll('table'))etiquetas(t);
 }
 function iniciar(){
  const s=document.createElement('style');s.id='linha-ui-css';s.textContent=CSS;document.head.append(s);
  varrer(document);let pendente=false;
  new MutationObserver(()=>{if(pendente)return;pendente=true;requestAnimationFrame(()=>{pendente=false;varrer(document);});}).observe(document.body,{childList:true,subtree:true,characterData:true});
  document.addEventListener('click',e=>{if(aberto&&!aberto.menu.contains(e.target))fechar();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')fechar();});
  window.addEventListener('scroll',e=>{if(aberto&&!aberto.menu.contains(e.target))fechar();},true);window.addEventListener('resize',fechar);
 }
 window.bgLinhaUi={varrer,corDe};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar,{once:true});else iniciar();
})();
