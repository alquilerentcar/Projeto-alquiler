// Trocas por KM (Frotas): registra a troca (óleo, filtro de óleo, pastilha de freio...) com o KM do painel e mostra,
// carro por carro, quanto já rodou desde a troca e quanto falta para a próxima.
// KM de agora = KM da troca + o que o rastreador contou desde a troca; sem rastreador, usa o último KM digitado no sistema.
import {juntarPorPlaca} from './frota-rastreador.mjs?v=20261206';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const fmt=n=>Math.round(Number(n)).toLocaleString('pt-BR')+' km';
const dataHora=v=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});
export const ITENS=[['Óleo do motor',5000],['Filtro de óleo',10000],['Pastilha de freio',20000],['Filtro de ar',10000],['Filtro de combustível',20000]];
export const AVISO_KM=500;
// Data no formato da Strategia (fuso de Manaus): 'AAAA-MM-DD HH:MM'.
export function paraStrategia(d){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;}
const SETE_DIAS=7*86400e3;
// KM que o rastreador marcava na hora da troca = KM do rastreador agora − o que o carro rodou da troca até agora (trajeto da Strategia, até 7 dias).
export async function baseNaHora(v,feita,trajetoKm,agora=new Date()){
 const atual=kmDoRastreador(v);const idade=agora-feita;if(atual==null||!v?.id||!(idade>0)||idade>SETE_DIAS)return null;
 try{const rodou=await trajetoKm(v.id,paraStrategia(feita),paraStrategia(agora));if(rodou==null||!Number.isFinite(Number(rodou))||Number(rodou)<0)return null;return Math.max(0,Math.round((atual-Number(rodou))*10)/10);}catch{return null;}}
export const trajetoPadrao=(id,de,ate)=>fetch(`/api/rastreadores?veiculo=${encodeURIComponent(id)}&de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`).then(r=>r.ok?r.json():null).then(j=>j?.trajeto?.km??null);
export function kmDoRastreador(v){const n=v?.sensor?.km??v?.total_distance;return n==null||!Number.isFinite(Number(n))?null:Number(n);}

// Para cada troca: km de agora, rodado desde a troca, próxima e quanto falta. situacao: vencida | perto | ok.
export function calcular(trocas,carros,veiculos=[]){
 const {linhas}=juntarPorPlaca(carros,veiculos),porCarro=new Map(linhas.map(l=>[l.carro.id,l]));
 return trocas.map(t=>{const l=porCarro.get(t.carro_id),agoraRast=kmDoRastreador(l?.veiculo),c=l?.carro;
  let atual=null,fonte='';
  if(t.km_rastreador!=null&&agoraRast!=null&&agoraRast>=Number(t.km_rastreador)){atual=Number(t.km)+agoraRast-Number(t.km_rastreador);fonte='rastreador';}
  else if(c?.km!=null&&(!c.data||new Date(c.data)>=new Date(t.feita_em))&&Number(c.km)>=Number(t.km)){atual=Number(c.km);fonte='último KM do sistema';}
  else{atual=Number(t.km);fonte=agoraRast!=null?'rastreador sem base (troca antiga)':'sem rastreador';}
  const rodou=atual-Number(t.km),proxima=Number(t.km)+Number(t.intervalo_km),faltam=proxima-atual;
  return {...t,atual,fonte,rodou,proxima,faltam,situacao:faltam<=0?'vencida':faltam<=AVISO_KM?'perto':'ok'};})
 .sort((a,b)=>a.faltam-b.faltam);}

const CSS=`.trc-dialog{width:min(1000px,calc(100vw - 28px))}
.trc-corpo{padding:16px 22px 22px;overflow:auto;max-height:calc(92vh - 80px);display:grid;gap:16px}
.trc-form{display:grid;gap:12px;padding:14px;border:1px solid var(--ui-border,#e1e6ef);border-radius:14px}
.trc-linha{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.trc-form label{display:grid;gap:5px;font-size:12px;font-weight:650}
.trc-form input,.trc-form select{border:1px solid var(--ui-border,#dfe6f0);border-radius:10px;padding:9px 10px;font:inherit;font-weight:400;background:var(--t-sup,#fff);color:inherit;min-width:0}
.trc-itens{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px}
.trc-item{display:flex!important;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--ui-border,#e1e6ef);border-radius:10px;font-weight:600!important}
.trc-item input[type=number]{width:96px;margin-left:auto;padding:6px 8px}
.trc-item small{font-weight:400;opacity:.7}
.trc-acoes{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.trc-msg{font-size:13px}.trc-msg.erro{color:#b42318}
.trc-tabela{width:100%;border-collapse:collapse;font-size:12.5px;min-width:760px}
.trc-tabela th{text-align:left;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;padding:9px 10px;border-bottom:1px solid var(--ui-border,#e1e6ef);white-space:nowrap}
.trc-tabela td{padding:9px 10px;border-bottom:1px solid var(--ui-border,#eef1f6);vertical-align:top}
.trc-tabela td.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.trc-tabela small{display:block;opacity:.7;font-size:11px;margin-top:2px}
.trc-selo{display:inline-block;font-size:11px;font-weight:800;padding:2px 9px;border-radius:999px;white-space:nowrap}
.trc-selo.vencida{color:#b91c1c;background:rgba(239,68,68,.13)}.trc-selo.perto{color:#b45309;background:rgba(245,158,11,.16)}.trc-selo.ok{color:#047857;background:rgba(16,185,129,.13)}
.trc-nota{font-size:12px;opacity:.75;margin:0;line-height:1.5}
.trc-apagar{border:0;background:none;color:inherit;opacity:.55;cursor:pointer;font-size:16px}.trc-apagar:hover{opacity:1;color:#b91c1c}`;

function agoraLocal(){const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16);}

export async function openTrocas(db,company,carros,{buscar=()=>fetch('/api/rastreadores').then(r=>r.ok?r.json():{ativo:false}).catch(()=>({ativo:false})),placa='',trajetoKm=trajetoPadrao}={}){
 if(!document.querySelector('style[data-trc]')){const s=el('style',CSS);s.dataset.trc='1';document.head.append(s);}
 let dialog=document.querySelector('#fleet-trocas');
 if(!dialog){dialog=el('dialog',null,'client-dialog trc-dialog');dialog.id='fleet-trocas';document.body.append(dialog);}
 dialog.replaceChildren();
 const topo=el('div',null,'dialog-header'),tit=el('div'),fechar=el('button','×','icon-button');fechar.type='button';fechar.setAttribute('aria-label','Fechar');fechar.onclick=()=>dialog.close();
 tit.append(el('div','ÓLEO, FILTROS E FREIOS','eyebrow'),el('h2','Trocas por KM'));topo.append(tit,fechar);
 const corpo=el('div',null,'trc-corpo');dialog.append(topo,corpo);if(!dialog.open)dialog.showModal();

 // ----- Registrar -----
 const form=el('form',null,'trc-form');form.noValidate=true;
 const selCarro=el('select');selCarro.append(new Option('Escolha o carro',''));for(const c of carros)selCarro.append(new Option(`${c.placa}${c.modelo?' · '+c.modelo:''}`,c.id));
 const alvo=carros.find(c=>c.placa.replace(/\W/g,'').toUpperCase()===String(placa).replace(/\W/g,'').toUpperCase());if(alvo)selCarro.value=alvo.id;
 const quando=el('input');quando.type='datetime-local';quando.value=agoraLocal();
 const km=el('input');km.inputMode='numeric';km.placeholder='KM do painel';
 const lab=(t,c)=>{const l=el('label',t);l.append(c);return l;};
 const linha=el('div',null,'trc-linha');linha.append(lab('Carro',selCarro),lab('Data e hora da troca',quando),lab('KM do painel',km));
 const itens=el('div',null,'trc-itens');const marcados=[];
 const addItem=(nome,intervalo,ligado=false)=>{const l=el('label',null,'trc-item'),cb=el('input');cb.type='checkbox';cb.checked=ligado;const n=el('input');n.type='number';n.min='100';n.step='500';n.value=String(intervalo);n.setAttribute('aria-label','Trocar de novo a cada (km): '+nome);
  const txt=el('span',nome);txt.append(el('small',' a cada'));l.append(cb,txt,n);itens.append(l);marcados.push({nome,cb,n});};
 for(const [n,i] of ITENS)addItem(n,i);
 const outro=el('input');outro.placeholder='Outro item (opcional)';const outroKm=el('input');outroKm.type='number';outroKm.min='100';outroKm.step='500';outroKm.value='10000';outroKm.setAttribute('aria-label','Outro item: a cada (km)');
 const linhaOutro=el('div',null,'trc-linha');linhaOutro.append(lab('Outro item',outro),lab('A cada (km)',outroKm));
 const obs=el('input');obs.placeholder='Ex.: óleo 5W30 sintético, oficina Tempo';
 const salvar=el('button','Registrar troca','btn btn-primary');salvar.type='submit';const msg=el('span','','trc-msg');
 const acoes=el('div',null,'trc-acoes');acoes.append(salvar,msg);
 form.append(el('strong','Registrar troca'),linha,el('div','O que foi trocado (e de quantos em quantos km troca de novo):','trc-nota'),itens,linhaOutro,lab('Observação',obs),acoes);
 corpo.append(form);

 // ----- Lista -----
 const lista=el('div');corpo.append(lista);
 corpo.append(el('p',`KM de agora = KM do painel na troca + o que o rastreador contou desde então. Sem rastreador, usa o último KM digitado no sistema. Fica amarelo quando faltam ${AVISO_KM} km ou menos e vermelho quando passou.`,'trc-nota'));

 let rast={ativo:false,veiculos:[]},jaCompletou=false;
 async function carregar(){
  lista.replaceChildren(el('p','Carregando…','trc-nota'));
  const [{data,error},r]=await Promise.all([db.rpc('frota_trocas_listar',{p_empresa:company.id}),buscar()]);rast=r||{ativo:false};
  if(error){lista.replaceChildren(el('p',error.code==='PGRST202'?'Falta rodar sql/frota_trocas.sql no Supabase.':error.message,'trc-msg erro'));return;}
  // Trocas antigas sem a base do rastreador (lançadas depois de 6 h): calcula pela distância rodada desde a troca e grava uma vez.
  if(!jaCompletou&&rast.veiculos?.length){jaCompletou=true;const faltam=new Map();
   for(const t of data||[])if(t.km_rastreador==null&&Date.now()-new Date(t.feita_em)<=SETE_DIAS)faltam.set(t.carro_id+'|'+t.feita_em,t);
   let mudou=false;
   for(const t of faltam.values()){const carro=carros.find(c=>c.id===t.carro_id);const v=carro&&juntarPorPlaca([carro],rast.veiculos).linhas[0]?.veiculo;
    const base=await baseNaHora(v,new Date(t.feita_em),trajetoKm);if(base==null)continue;
    const {data:n}=await db.rpc('frota_troca_definir_base',{p_empresa:company.id,p_carro:t.carro_id,p_feita_em:t.feita_em,p_km_rastreador:base});if(n>0)mudou=true;}
   if(mudou)return carregar();}
  const linhas=calcular(data||[],carros,rast.veiculos||[]);
  if(!linhas.length){lista.replaceChildren(el('p','Nenhuma troca registrada ainda.','trc-nota'));return;}
  const tab=el('table',null,'trc-tabela'),th=el('thead'),trh=el('tr');for(const t of ['Carro','Item','Feita em','Já rodou','Próxima troca','Situação',''])trh.append(el('th',t));th.append(trh);
  const tb=el('tbody');
  for(const t of linhas){const tr=el('tr');tr.dataset.placa=t.placa;
   const tdC=el('td',t.placa);if(t.modelo)tdC.append(el('small',t.modelo));
   const tdF=el('td',fmt(t.km));tdF.append(el('small',dataHora(t.feita_em)));
   const tdR=el('td',fmt(t.rodou),'num');tdR.append(el('small','agora ≈ '+fmt(t.atual)+' · '+t.fonte));
   const tdP=el('td',fmt(t.proxima),'num');tdP.append(el('small','a cada '+fmt(t.intervalo_km)));
   const tdS=el('td');tdS.append(el('span',t.faltam<=0?'Passou '+fmt(-t.faltam):'Faltam '+fmt(t.faltam),'trc-selo '+t.situacao));
   const tdX=el('td');const x=el('button','×','trc-apagar');x.type='button';x.title='Apagar este registro (feito por engano)';x.setAttribute('aria-label','Apagar a troca de '+t.item+' do '+t.placa);
   x.onclick=async()=>{if(!(window.bgConfirmar?await window.bgConfirmar(`Apagar o registro "${t.item}" do ${t.placa}?`):confirm(`Apagar o registro "${t.item}" do ${t.placa}?`)))return;const {error:er}=await db.rpc('frota_troca_excluir',{p_empresa:company.id,p_id:t.id});if(er){msg.className='trc-msg erro';msg.textContent=er.message;return;}carregar();};
   tdX.append(x);tr.append(tdC,el('td',t.item),tdF,tdR,tdP,tdS,tdX);tb.append(tr);}
  tab.append(th,tb);const rola=el('div',null,'table-scroll');rola.append(tab);lista.replaceChildren(el('strong','Próximas trocas'),rola);}

 form.onsubmit=async e=>{e.preventDefault();msg.className='trc-msg';
  const carro=carros.find(c=>c.id===selCarro.value),valorKm=String(km.value).replace(/\D/g,'');
  const escolhidos=marcados.filter(m=>m.cb.checked).map(m=>({item:m.nome,intervalo_km:Number(m.n.value)}));
  if(outro.value.trim())escolhidos.push({item:outro.value.trim(),intervalo_km:Number(outroKm.value)});
  const erro=!carro?'Escolha o carro.':!quando.value?'Informe a data e a hora.':!valorKm?'Informe o KM do painel.':!escolhidos.length?'Marque o que foi trocado.':escolhidos.some(i=>!(i.intervalo_km>=100))?'Confira os km de cada item.':'';
  if(erro){msg.className='trc-msg erro';msg.textContent=erro;return;}
  // KM que o rastreador mostra agora: vira a base para contar dali em diante (só quando a troca é de agora).
  const feita=new Date(quando.value),recente=Math.abs(Date.now()-feita.getTime())<6*3600e3;
  const v=juntarPorPlaca([carro],rast.veiculos||[]).linhas[0]?.veiculo;salvar.disabled=true;msg.textContent='Buscando o KM do rastreador…';const kmRast=recente?kmDoRastreador(v):await baseNaHora(v,feita,trajetoKm);
  salvar.disabled=true;msg.textContent='Salvando…';
  const {error}=await db.rpc('frota_troca_registrar',{p_empresa:company.id,p_carro:carro.id,p_feita_em:feita.toISOString(),p_km:Number(valorKm),p_km_rastreador:kmRast,p_itens:escolhidos,p_observacoes:obs.value.trim()});
  salvar.disabled=false;
  if(error){msg.className='trc-msg erro';msg.textContent=error.code==='PGRST202'?'Falta rodar sql/frota_trocas.sql no Supabase.':error.message;return;}
  msg.textContent=`Troca registrada: ${carro.placa} com ${fmt(valorKm)}.`+(kmRast==null?' (Sem leitura do rastreador: vai contar pelo KM digitado no sistema.)':recente?'':' Base do rastreador na hora da troca: '+fmt(kmRast)+'.');
  for(const m of marcados)m.cb.checked=false;outro.value='';km.value='';obs.value='';carregar();};
 await carregar();
}
