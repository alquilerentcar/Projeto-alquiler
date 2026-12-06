// Janela de confirmação e de pergunta do próprio sistema (no lugar do confirm()/prompt() do navegador).
// bgConfirmar(texto,{titulo,ok,cancelar,perigo}) → Promise<boolean>
// bgPerguntar(texto,valorInicial,{titulo,ok,tipo:'texto'|'dinheiro'|'numero'|'cpf'|'longo',min,obrigatorio}) → Promise<string|null>
//   tipo 'dinheiro' mostra o campo com R$ e devolve o número como texto ("1234.56"); cancelar devolve null (igual ao prompt).
(function(){
 if(window.bgConfirmar)return;
 const CSS=`
.dg{border:0;padding:0;border-radius:18px;width:min(440px,calc(100vw - 28px));background:var(--ui-surface,#fff);color:var(--ui-text,#111827);box-shadow:0 30px 70px rgba(2,6,23,.35),0 0 0 1px color-mix(in srgb,var(--t-neon,#22d3ee) 22%,transparent);overflow:hidden}
.dg::backdrop{background:rgba(2,6,23,.5);backdrop-filter:blur(3px)}
.dg[open]{animation:dg-entra .18s cubic-bezier(.2,.9,.3,1.2)}
.dg form{margin:0;display:flex;flex-direction:column}
.dg-topo{display:flex;align-items:center;gap:12px;padding:18px 20px 6px}
.dg-icone{width:38px;height:38px;flex:none;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--t-neon2,#3b82f6),var(--t-neon,#22d3ee));box-shadow:0 0 16px color-mix(in srgb,var(--t-neon,#22d3ee) 45%,transparent)}
.dg-icone svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.dg.perigo .dg-icone{background:linear-gradient(135deg,#ef4444,#f97316);box-shadow:0 0 16px rgba(239,68,68,.45)}
.dg-topo h2{margin:0;font-size:17px;line-height:1.3}
.dg-texto{margin:0;padding:6px 20px 4px 70px;font-size:14px;line-height:1.5;white-space:pre-line;color:var(--ui-muted,#4b5563);max-height:45vh;overflow:auto}
.dg-campo{margin:10px 20px 0 70px;display:flex;align-items:center;border:1px solid var(--ui-border,#d6dbe4);border-radius:11px;background:var(--ui-surface,#fff);overflow:hidden}
.dg-campo:focus-within{border-color:var(--t-neon2,#3b82f6);box-shadow:0 0 0 3px color-mix(in srgb,var(--t-neon2,#3b82f6) 20%,transparent)}
.dg-campo b{padding:0 0 0 12px;font-size:14px;color:var(--ui-muted,#4b5563)}
.dg-campo :is(input,textarea){flex:1;min-width:0;border:0!important;outline:0!important;box-shadow:none!important;background-image:none!important;background:transparent!important;color:inherit;font:inherit;font-size:15px;padding:10px 12px}
.dg-campo textarea{min-height:84px;resize:vertical}
.dg-erro{margin:6px 20px 0 70px;font-size:12.5px;color:#dc2626;min-height:1em}
.dg-botoes{display:flex;justify-content:flex-end;gap:10px;padding:16px 20px 18px}
.dg-botoes .btn{min-width:110px;justify-content:center}
.dg.perigo .dg-ok{background:linear-gradient(135deg,#dc2626,#ef4444)!important;border-color:transparent!important;color:#fff!important}
@keyframes dg-entra{from{opacity:0;transform:translateY(10px) scale(.97)}}
@media(max-width:520px){.dg-texto,.dg-campo,.dg-erro{margin-left:20px;padding-left:0}.dg-texto{padding-left:20px}.dg-botoes .btn{flex:1;min-width:0}}
@media(prefers-reduced-motion:reduce){.dg[open]{animation:none}}`;
 const ICONE={pergunta:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  alerta:'<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20L12 3zM12 10v4M12 17h.01"/></svg>',
  editar:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>'};
 const PERIGO=/^(excluir|remover|apagar|cancelar|recusar|bloquear|arquivar|desativar|encerrar|tirar|descartar|substituir o texto|trocar o link)/i;
 let estilo=false;
 function montar(){if(!estilo){const s=document.createElement('style');s.textContent=CSS;document.head.append(s);estilo=true;}
  const d=document.createElement('dialog');d.className='dg';d.innerHTML='<form method="dialog"><div class="dg-topo"><span class="dg-icone"></span><h2></h2></div><p class="dg-texto"></p><div class="dg-botoes"><button type="button" class="btn btn-quiet dg-cancelar"></button><button type="submit" class="btn btn-primary dg-ok"></button></div></form>';
  document.body.append(d);return d;}
 const dinheiro=v=>{const s=String(v??'').replace(/[^\d,.-]/g,'');if(!s)return NaN;const n=s.includes(',')?Number(s.replace(/\./g,'').replace(',','.')):Number(s);return n;};
 function abrir(texto,{titulo,ok='Confirmar',cancelar='Cancelar',perigo,campo}={}){
  return new Promise(resolve=>{
   if(!document.body){resolve(campo?window.prompt(texto,campo.valor??''):window.confirm(texto));return;}
   const d=montar(),f=d.querySelector('form');const txt=String(texto??'');
   const primeira=txt.split(/\n/)[0];const longo=txt.length>90||txt.includes('\n');
   const perig=perigo??(!campo&&PERIGO.test(primeira.trim()));d.classList.toggle('perigo',!!perig);
   d.querySelector('.dg-icone').innerHTML=campo?ICONE.editar:perig?ICONE.alerta:ICONE.pergunta;
   d.querySelector('h2').textContent=titulo||(campo?'Informe':longo?'Confirme':primeira);
   const p=d.querySelector('.dg-texto');p.textContent=titulo||longo||campo?txt:'';p.hidden=!p.textContent;
   d.querySelector('.dg-ok').textContent=ok;const bc=d.querySelector('.dg-cancelar');bc.textContent=cancelar||'';bc.hidden=cancelar===null;
   let entrada=null,erro=null;
   if(campo){const box=document.createElement('label');box.className='dg-campo';
    if(campo.tipo==='dinheiro'){const b=document.createElement('b');b.textContent='R$';box.append(b);}
    entrada=document.createElement(campo.tipo==='longo'?'textarea':'input');entrada.setAttribute('aria-label',titulo||primeira||'Valor');
    if(campo.tipo==='dinheiro'||campo.tipo==='numero'){entrada.inputMode='decimal';entrada.placeholder=campo.tipo==='dinheiro'?'0,00':'0';}
    if(campo.tipo==='cpf'){entrada.inputMode='numeric';entrada.placeholder='000.000.000-00';}
    const v=campo.valor??'';entrada.value=campo.tipo==='dinheiro'&&v!==''&&Number.isFinite(Number(v))?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):String(v);
    box.append(entrada);p.after(box);erro=document.createElement('p');erro.className='dg-erro';box.after(erro);entrada.addEventListener('input',()=>{erro.textContent='';});}
   let fim=false;const terminar=r=>{if(fim)return;fim=true;d.close();d.remove();resolve(r);};
   d.querySelector('.dg-cancelar').onclick=()=>terminar(campo?null:false);
   d.addEventListener('cancel',e=>{e.preventDefault();terminar(campo?null:false);});
   f.onsubmit=e=>{e.preventDefault();if(!campo)return terminar(true);
    let v=entrada.value.trim();
    if(campo.tipo==='dinheiro'){const n=dinheiro(v);if(!Number.isFinite(n)||n<(campo.min??0)){erro.textContent='Informe um valor em reais, ex.: 150,00.';entrada.focus();return;}v=String(Math.round(n*100)/100);}
    else if(campo.tipo==='numero'){const n=dinheiro(v);if(!Number.isFinite(n)){erro.textContent='Informe um número.';entrada.focus();return;}}
    if(campo.obrigatorio!==false&&!v){erro.textContent='Preencha o campo.';entrada.focus();return;}
    if(campo.min&&campo.tipo!=='dinheiro'&&v.length<campo.min){erro.textContent=`Escreva pelo menos ${campo.min} caracteres.`;entrada.focus();return;}
    terminar(v);};
   d.showModal();setTimeout(()=>(entrada||d.querySelector(perig?'.dg-cancelar':'.dg-ok')).focus(),20);
   if(entrada&&entrada.select)entrada.select();
  });}
 window.bgConfirmar=(texto,o={})=>abrir(texto,o);
 window.bgPerguntar=(texto,valor='',o={})=>abrir(texto,{ok:'OK',...o,campo:{valor,tipo:o.tipo||'texto',min:o.min,obrigatorio:o.obrigatorio}});
 window.bgAvisar=(texto,o={})=>abrir(texto,{ok:'Entendi',cancelar:null,...o}).then(()=>undefined);
})();
