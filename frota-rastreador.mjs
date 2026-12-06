// KM do rastreador (Strategia): mostra o KM que o rastreador informa ao lado do último KM do sistema, carro por carro (pela placa).
// Só consulta: não grava nada e não manda comando ao rastreador.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const fmtKm=n=>n==null||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('pt-BR')+' km';
const dia=v=>v?new Date(v).toLocaleDateString('pt-BR',{timeZone:'America/Manaus'}):'';
const placaDe=t=>String(t||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const CSS=`.trk-dialog{width:min(1100px,calc(100vw - 28px))}
.trk-corpo{padding:16px 22px 20px;overflow:auto;max-height:calc(92vh - 80px)}
.trk-aviso{padding:12px 14px;border-radius:12px;border:1px solid var(--ui-border,#e1e6ef);background:var(--t-sup2,#f7f9fd);font-size:13px;line-height:1.5}
.trk-aviso.erro{border-color:#f0a3a3;background:rgba(220,38,38,.07)}
.trk-tabela{width:100%;border-collapse:collapse;min-width:820px;font-size:12.5px}
.trk-tabela th{text-align:left;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;padding:9px 10px;border-bottom:1px solid var(--ui-border,#e1e6ef);white-space:nowrap}
.trk-tabela td{padding:9px 10px;border-bottom:1px solid var(--ui-border,#eef1f6);vertical-align:top}
.trk-tabela td.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.trk-tabela small{display:block;opacity:.7;font-size:11px;margin-top:2px}
.trk-dif.alta{color:#b45309;font-weight:700}.trk-dif.ok{color:#047857;font-weight:700}
.trk-on{display:inline-block;width:8px;height:8px;border-radius:50%;background:#10b981;margin-right:6px}.trk-on.off{background:#94a3b8}
.trk-sub{margin:18px 0 6px;font-size:13px}
.trk-nota{font-size:12px;opacity:.75;margin:10px 0 0;line-height:1.5}`;

function kmDoRastreador(v){if(v?.sensor?.km!=null)return {km:v.sensor.km,fonte:'sensor “'+v.sensor.nome+'”'};if(v?.total_distance!=null)return {km:v.total_distance,fonte:'distância total do aparelho'};return {km:null,fonte:''};}

// Junta carros do sistema e veículos da Strategia pela placa (campo placa do aparelho ou placa escrita no nome).
export function juntarPorPlaca(carros,veiculos){
 const usados=new Set(),linhas=[];
 for(const c of carros){const p=placaDe(c.placa);
  const v=veiculos.find(x=>!usados.has(x.id)&&(placaDe(x.placa)===p||(p.length>=7&&placaDe(x.nome).includes(p))));
  if(v)usados.add(v.id);linhas.push({carro:c,veiculo:v||null});}
 return {linhas,sobra:veiculos.filter(v=>!usados.has(v.id))};}

export async function openTrackerKm(carros,{buscar=()=>fetch('/api/strategia-teste').then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'A consulta falhou ('+r.status+').');return j;})}={}){
 if(!document.querySelector('style[data-trk]')){const s=el('style',CSS);s.dataset.trk='1';document.head.append(s);}
 let dialog=document.querySelector('#fleet-tracker-km');
 if(!dialog){dialog=el('dialog',null,'client-dialog trk-dialog');dialog.id='fleet-tracker-km';document.body.append(dialog);}
 dialog.replaceChildren();
 const topo=el('div',null,'dialog-header'),tit=el('div'),fechar=el('button','×','icon-button');fechar.type='button';fechar.setAttribute('aria-label','Fechar');fechar.onclick=()=>dialog.close();
 tit.append(el('div','RASTREADOR · STRATEGIA','eyebrow'),el('h2','KM do rastreador'));topo.append(tit,fechar);
 const corpo=el('div',null,'trk-corpo');corpo.append(el('div','Consultando a Strategia…','trk-aviso'));
 dialog.append(topo,corpo);if(!dialog.open)dialog.showModal();
 let r;try{r=await buscar();}catch(e){corpo.replaceChildren(el('div',e.message||'Não foi possível consultar a Strategia.','trk-aviso erro'));return;}
 if(!r?.ativo){corpo.replaceChildren(el('div','A Strategia ainda não está ligada. Falta colocar a chave STRATEGIA_API_HASH na Vercel (Production) e fazer o Redeploy. Depois é só abrir esta janela de novo.','trk-aviso'));return;}
 const veiculos=Array.isArray(r.veiculos)?r.veiculos:[];const {linhas,sobra}=juntarPorPlaca(carros,veiculos);
 corpo.replaceChildren();
 const achados=linhas.filter(l=>l.veiculo).length;
 corpo.append(el('p',`${veiculos.length} veículo(s) na Strategia · ${achados} de ${carros.length} carro(s) do sistema encontrados pela placa.`,'trk-nota'));
 const tab=el('table',null,'trk-tabela'),th=el('thead'),trh=el('tr');
 for(const t of ['Placa','Veículo','Rastreador','KM do rastreador','Último KM no sistema','Diferença','Comunicação'])trh.append(el('th',t));th.append(trh);
 const tb=el('tbody');
 for(const {carro:c,veiculo:v} of linhas){const tr=el('tr');tr.dataset.placa=c.placa;
  const k=kmDoRastreador(v);const dif=k.km!=null&&c.km!=null?k.km-c.km:null;
  const tdR=el('td',v?v.nome:'Sem rastreador com essa placa');if(v?.grupo)tdR.append(el('small',v.grupo));
  const tdK=el('td',fmtKm(k.km),'num');if(k.fonte)tdK.append(el('small',k.fonte));
  const tdS=el('td',fmtKm(c.km),'num');if(c.data)tdS.append(el('small','em '+dia(c.data)));
  const tdD=el('td',dif==null?'—':(dif>0?'+':'')+fmtKm(dif),'num');if(dif!=null)tdD.className='num trk-dif '+(Math.abs(dif)>500?'alta':'ok');
  const tdC=el('td');if(v){const b=el('span',null,'trk-on'+(v.online&&v.online!=='offline'?'':' off'));tdC.append(b,document.createTextNode(String(v.ultima_comunicacao||v.online||'—')));}else tdC.textContent='—';
  tr.append(el('td',c.placa),el('td',c.modelo||''),tdR,tdK,tdS,tdD,tdC);tb.append(tr);}
 tab.append(th,tb);const rola=el('div',null,'table-scroll');rola.append(tab);corpo.append(rola);
 if(sobra.length){corpo.append(el('h3','Na Strategia sem carro com a mesma placa no sistema','trk-sub'));
  const ul=el('ul');for(const v of sobra){const k=kmDoRastreador(v);ul.append(el('li',`${v.nome}${v.placa?' · placa '+v.placa:''} · ${fmtKm(k.km)}`));}corpo.append(ul);}
 corpo.append(el('p','Diferença = KM do rastreador − último KM digitado no sistema. Diferença grande costuma ser rastreador sem o KM inicial acertado (conta só desde a instalação) ou KM do sistema antigo. Nada aqui é gravado.','trk-nota'));
}
