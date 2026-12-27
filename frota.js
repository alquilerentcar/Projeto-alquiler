import {vehicleMileage} from './relatorios-frota.mjs';
import {editFleetStatus} from './frota-situacao-editor.mjs';
import {editFleetOccupant} from './frota-locatario-editor.mjs';
import {closeOccupation} from './encerrar-ocupacao.mjs?v=20261103';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth,bindLogout} from './auth-guard.js';
import {openVehicleHistory} from './frota-km.js?v=20261206-linha';
import {tabelaPadrao} from './tabela-padrao.mjs?v=20261227-locacao';
import {openKmConference} from './frota-km-conferencia.mjs?v=20261204';
import {openTrackerKm} from './frota-rastreador.mjs?v=20261206';import {openTrocas,baseNaHora,kmDoRastreador,trajetoPadrao} from './frota-trocas.mjs?v=20261209-km';import {juntarPorPlaca} from './frota-rastreador.mjs?v=20261206';
import {money,localDate,fleetStatus,totals} from './frota-core.mjs';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);bindLogout(db);
const $=s=>document.querySelector(s),company=window.alquilerContext.company,form=$('#fleet-form');
let state={carros:[],clientes:[],periodos:[]},legacy=[],action='iniciar',current=null,busy=false,loadGeneration=0;
const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text??'';if(cls)n.className=cls;return n;};
const stamp=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus'}):'Em andamento';
const clientName=id=>state.clientes.find(c=>c.id===id)?.nome||'Cliente não informado';
const localNow=()=>new Date(Date.now()-4*3600000).toISOString().slice(0,16);
async function loadClients(){
 const rows=[];for(let from=0;;from+=500){const {data,error}=await db.from('clientes').select('id,nome_completo,contato_1_numero,situacao').eq('empresa_id',company.id).order('nome_completo').order('id').range(from,from+499);if(error)throw new Error('Não foi possível atualizar os locatários: '+error.message);rows.push(...(data||[]));if((data||[]).length<500)break;}return rows.map(c=>({...c,nome:c.nome_completo||'Cadastro sem nome'}));
}
function notify(text){$('#toast').textContent=text;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),5000);}
async function rpc(name,args){const {data,error}=await db.rpc(name,{p_empresa:company.id,...args});if(error)throw new Error(error.code==='PGRST202'?'Aplique frota_operacao.sql no Supabase para ativar esta área.':error.message);return data;}
const ORIGENS={operacao:'Período da frota',contrato:'Locação com contrato',levantamento:'Ocupação informada',livre:'Sem ocupação'};
const kmDate=v=>v?new Date(v).toLocaleDateString('pt-BR',{timeZone:'America/Manaus'}):'';
function fleetActions(r){const {car,p,old,o,status,occupied}=r,out=[];
 const select=document.createElement('select');select.setAttribute('aria-label','Situação do veículo '+car.placa);select.className='fleet-situation-select';
 for(const value of [...new Set([status,'Disponível','Indisponível','Manutenção','Revisão'])])select.add(new Option(value,value));select.value=status;
 select.disabled=occupied||car.pendenteCadastro||car.empresa_id!==company.id||['Vendido','Inativo'].includes(car.situacao);select.title=occupied?'Encerre a ocupação ou o período antes de alterar a situação.':'Alterar situação do veículo';select.onchange=()=>editFleetStatus(db,company,car,select.value,load,()=>select.value=status);out.push(select);
 const history=node('button','Histórico / KM','btn btn-quiet');history.disabled=!!car.pendenteCadastro;history.onclick=()=>timeline(car);out.push(history);
 const full=node('a','Histórico completo','btn btn-quiet');full.href='/historico?carro='+encodeURIComponent(car.id);out.push(full);
 const currentOccupation=!old&&(p?.tipo==='locacao'?p:!p?o:null);
 if(currentOccupation){const edit=node('button','Alterar locatário','btn btn-quiet');edit.onclick=()=>editFleetOccupant(db,company,p?'periodo':'levantamento',currentOccupation,state.clientes,car,load);const end=node('button','Encerrar ocupação','btn btn-quiet');end.onclick=()=>closeOccupation(db,company,p?'periodo':'levantamento',currentOccupation,load);const swap=node('a','Substituir veículo','btn btn-quiet');swap.href='/locacao/substituicao?placa='+encodeURIComponent(car.placa);out.push(edit,end,swap);}
 else if(old){const end=node('a','Encerrar ocupação','btn btn-quiet');end.href='/locacao/locacoes?encerrar='+encodeURIComponent(old.id);end.title='Conferir devolução e encerramento da locação vinculada';const rental=node('a','Gerenciar locação','btn btn-quiet');rental.href='/locacao/locacoes';out.push(end,rental);}
 else if(p){if(p.tipo==='manutencao'){const finish=node('a','Concluir manutenção','btn btn-quiet');finish.href='/historico?carro='+encodeURIComponent(car.id)+'&manutencao='+encodeURIComponent(p.id);out.push(finish);}else{const finish=node('button','Concluir período','btn btn-quiet');finish.onclick=()=>open('encerrar',p);out.push(finish);}}
 else if(!occupied&&car.situacao==='Disponível'){const add=node('button','Registrar ocupação','btn btn-primary');add.onclick=()=>open('iniciar',null,car.id);out.push(add);}
 const personId=p?.cliente_id||old?.cliente_id||o?.cliente_id;if(personId){const personHistory=node('a','Histórico do locatário','btn btn-quiet');personHistory.href='/historico?cliente='+encodeURIComponent(personId);const terms=node('a','Termos do locatário','btn btn-quiet');terms.href='/locacao/substituicao?cliente='+encodeURIComponent(personId);out.push(personHistory,terms);}
 return out;}
const fleetGrid=tabelaPadrao({id:'frota-ocupacoes',arquivo:'frota-e-ocupacoes',vazio:'Nenhum veículo neste filtro.',acoes:fleetActions,aoAbrir:r=>{if(!r.car.pendenteCadastro)timeline(r.car);},colunas:[
 {k:'placa',t:'Placa',valor:r=>r.car.placa},
 {k:'modelo',t:'Veículo',valor:r=>r.car.modelo||'Cadastro pendente'},
 {k:'situacao',t:'Situação',valor:r=>r.status,classe:r=>r.status==='Disponível'?'tp-verde':['Manutenção','Revisão','Indisponível'].includes(r.status)?'tp-laranja':''},
 {k:'locatario',t:'Locatário atual',valor:r=>r.name||'Sem locatário atual'},
 {k:'contato',t:'Contato',valor:r=>r.contact||''},
 {k:'km',t:'KM atual',num:true,valor:r=>r.reading.km==null?'Não informado':Number(r.reading.km).toLocaleString('pt-BR')+' km'+(r.reading.fonte==='rastreador'?' (rastreador)':''),ordem:r=>r.reading.km==null?null:Number(r.reading.km)},
 {k:'km_data',t:'Data do KM',valor:r=>kmDate(r.reading.date),ordem:r=>r.reading.date?Date.parse(r.reading.date):null},
 {k:'diaria',t:'Diária',num:true,valor:r=>r.daily==null?'A informar':money(r.daily),ordem:r=>r.daily==null?null:Number(r.daily)},
 {k:'pendencias',t:'Pendências',valor:r=>r.pending.join(' · '),classe:r=>r.pending.length?'tp-laranja':''},
 {k:'descricao',t:'Manutenção / revisão',valor:r=>r.descricao},
 {k:'origem',t:'Origem',valor:r=>ORIGENS[r.origin]||''},
 {k:'proprietario',t:'Proprietário',valor:r=>r.car.proprietario_nome||'Não informado'}]});
$('#fleet-grid').append(fleetGrid.el);
$('#fleet-date').value=localDate();$('#fleet-search').value=new URLSearchParams(location.search).get('placa')||'';
async function load(){const generation=++loadGeneration;$('#fleet-error').textContent='';$('#fleet-new').disabled=true;try{
 const [panel,old,people,km]=await Promise.all([rpc('frota_painel',{}),db.from('locacoes').select('id,carro_id,cliente_id,data_inicio,data_fim,valor_diaria,status').eq('empresa_id',company.id).in('status',['Ativa','Encerrada']),loadClients(),db.from('frota_km').select('carro_id,km,leitura_em,km_rastreador').eq('empresa_id',company.id)]);
 if(old.error)throw new Error(old.error.message);if(generation!==loadGeneration)return;state={...panel,readings:km.data||[],clientes:people};legacy=old.data||[];const occupationResult=await db.from('frota_levantamento').select('*').eq('empresa_id',company.id).eq('ativo',true);if(occupationResult.error)throw new Error('Não foi possível consultar as ocupações informadas. Aplique importar-ocupacoes-atuais.sql se ainda não estiver ativo.');if(generation!==loadGeneration)return;state.levantamento=occupationResult.data||[];render();kmPeloRastreador(generation);if($('#fleet-finance-details').open)await dues();$('#fleet-new').disabled=false;
 }catch(e){$('#fleet-error').textContent=e.message;$('#fleet-dues').replaceChildren();fleetGrid.definir([]);$('#fleet-money').replaceChildren();}}
// KM atual pelo rastreador: último KM digitado (ou da troca) + o que o rastreador contou desde então.
// Leitura sem a base do rastreador e com até 7 dias: calcula pelo trajeto da Strategia e grava (a rotina de hora em hora também faz).
let kmRast=new Map();
async function kmPeloRastreador(gen){try{
 const r=await fetch('/api/rastreadores').then(x=>x.ok?x.json():null).catch(()=>null);
 if(gen!==loadGeneration||!r?.veiculos?.length)return;
 const ultima=new Map(),ancora=new Map();
 for(const k of state.readings||[]){const t=Date.parse(k.leitura_em);if(!ultima.has(k.carro_id)||t>Date.parse(ultima.get(k.carro_id).leitura_em))ultima.set(k.carro_id,k);
  if(k.km_rastreador!=null&&(!ancora.has(k.carro_id)||t>Date.parse(ancora.get(k.carro_id).leitura_em)))ancora.set(k.carro_id,k);}
 const {linhas}=juntarPorPlaca(state.carros.filter(c=>ultima.has(c.id)),r.veiculos);const res=new Map();
 for(const {carro,veiculo} of linhas){const agora=kmDoRastreador(veiculo);if(agora==null)continue;const u=ultima.get(carro.id);let a=ancora.get(carro.id);
  if(u.km_rastreador==null){const base=await baseNaHora(veiculo,new Date(u.leitura_em),trajetoPadrao);
   if(base!=null){a={...u,km_rastreador:base};db.rpc('frota_km_definir_base',{p_empresa:company.id,p_carro:carro.id,p_leitura:u.leitura_em,p_km_rastreador:base}).then(()=>{},()=>{});}}
  if(!a)continue;
  if(Date.parse(a.leitura_em)<Date.parse(u.leitura_em))continue; // KM digitado depois sem base (antigo): vale o digitado
  if(agora<Number(a.km_rastreador))continue;res.set(carro.id,{km:Math.round(Number(a.km)+agora-Number(a.km_rastreador)),date:new Date().toISOString(),base:a.leitura_em});}
 if(gen!==loadGeneration)return;kmRast=res;if(res.size)render();}catch{}}
function render(){
 const q=$('#fleet-search').value.toLocaleLowerCase('pt-BR'),filter=$('#fleet-filter').value;const counts={};
 const cars=state.carros.filter(c=>c.empresa_id===company.id||state.periodos.some(p=>p.carro_id===c.id&&!p.fim)||state.levantamento?.some(r=>r.carro_id===c.id));
 for(const o of state.levantamento||[])if(!cars.some(c=>c.id===o.carro_id||c.placa===o.placa))cars.push({id:'levantamento-'+o.id,placa:o.placa,pendenteCadastro:true});
 cars.sort((a,b)=>a.placa.localeCompare(b.placa));let shown=0;const gridRows=[];const owner=$('#fleet-owner').value,source=$('#fleet-source').value,onlyPending=$('#fleet-pending').checked;
 for(const car of cars){
  const p=state.periodos.find(p=>p.carro_id===car.id&&!p.fim),old=legacy.find(r=>r.carro_id===car.id&&r.status==='Ativa'),o=state.levantamento?.find(o=>o.carro_id===car.id||o.placa===car.placa),status=fleetStatus(car,p,old||o),name=p?.cliente_id?clientName(p.cliente_id):old?clientName(old.cliente_id):o?.cliente_id?clientName(o.cliente_id):o?.responsavel||'',origin=p?'operacao':old?'contrato':o?'levantamento':'livre';counts[status]=(counts[status]||0)+1;
  const pending=[];if(car.pendenteCadastro)pending.push('Cadastrar veículo');if(o&&!p&&!old){if(!o.cliente_id)pending.push('Vincular locatário');if(!o.inicio)pending.push('Informar início');if(o.diaria==null)pending.push('Informar diária');}let reading=vehicleMileage(car,state.readings||[],state.levantamento||[]);const pr=kmRast.get(car.id);if(pr&&(!reading.date||Date.parse(pr.base)>=Date.parse(reading.date)))reading={...reading,km:pr.km,date:pr.date,fonte:'rastreador'};if(reading.km==null)pending.push('Informar KM');
  if(filter&&filter!==status||owner&&owner!==car.proprietario_nome||source&&source!==origin||onlyPending&&!pending.length||!`${car.placa} ${car.modelo||''} ${name} ${car.proprietario_nome||''}`.toLocaleLowerCase('pt-BR').includes(q))continue;shown++;
  const contact=state.clientes.find(c=>c.id===(p?.cliente_id||old?.cliente_id||o?.cliente_id))?.contato_1_numero||(!o?.cliente_id?o?.contato:'');
  const daily=p?.tipo==='locacao'?p.diaria:old?old.valor_diaria:o?.diaria??car.valor_diaria;
  const occupied=!!p||!!old||!!o||car.ocupado_externo;
  gridRows.push({car,p,old,o,status,name,contact,pending,reading,daily,origin,occupied,descricao:['Manutenção','Revisão'].includes(status)?(car.observacoes||p?.observacoes||'Descrição a informar'):''});
 }
 const metrics=$('#fleet-metrics');metrics.replaceChildren();for(const [label,value,f]of [['Total',cars.length,''],['Locados',counts.Locado||0,'Locado'],['Disponíveis',counts.Disponível||0,'Disponível'],['Manutenção',counts.Manutenção||0,'Manutenção'],['Revisão',counts.Revisão||0,'Revisão'],['Vendidos',counts.Vendido||0,'Vendido']]){const metric=node('button','','metric metric-filtro');metric.type='button';metric.title=f?'Mostrar só '+label.toLowerCase():'Mostrar todos';metric.setAttribute('aria-pressed',String(!!f&&filter===f));metric.onclick=()=>{const s=$('#fleet-filter');s.value=s.value===f?'':f;render();};metric.append(node('span',label),node('strong',value));metrics.append(metric);}
 $('#fleet-result-count').textContent=shown+' de '+cars.length+' veículos';fleetGrid.definir(gridRows);
}

async function dues(){const day=$('#fleet-date').value;if(!day)return;const rows=await rpc('frota_previsto',{p_dia:day});if(day!==$('#fleet-date').value)return;
 const t=totals(rows),metrics=$('#fleet-money');metrics.replaceChildren();for(const [label,val] of [['Previsto',t.previsto],['Recebido registrado',t.recebido],['Saldo a receber',t.saldo]]){const m=node('div','','metric');m.append(node('span',label),node('strong',money(val)));metrics.append(m);}
 const body=$('#fleet-dues');body.replaceChildren();for(const row of rows){const tr=node('tr');for(const v of [row.cliente,row.placa,money(row.diaria),money(row.recebido),money(Number(row.diaria)-Number(row.recebido))])tr.append(node('td',v));const cell=node('td'),btn=node('button','Registrar recebido','btn btn-quiet');btn.disabled=day>localDate()||Number(row.recebido)>=Number(row.diaria);btn.onclick=async()=>{const raw=await (window.bgPerguntar||prompt)('Valor recebido para esta diária (R$):',String((Number(row.diaria)-Number(row.recebido)).toFixed(2)).replace('.',','),{titulo:'Receber diária',tipo:'dinheiro',ok:'Registrar'});if(raw===null)return;const value=Number(raw.replace(',','.'));if(!Number.isFinite(value)||value<=0)return notify('Informe um valor positivo.');btn.disabled=true;try{await rpc('frota_receber',{p_grupo:row.grupo_id,p_dia:day,p_valor:value});await dues();notify('Recebimento registrado.');}catch(e){notify(e.message);btn.disabled=false;}};cell.append(btn);tr.append(cell);body.append(tr);}
 if(!rows.length){const tr=node('tr'),cell=node('td','Nenhuma diária registrada para este dia.');cell.colSpan=6;tr.append(cell);body.append(tr);}
 const normal=legacy.filter(r=>r.status==='Ativa'&&localDate(new Date(r.data_inicio))<=day&&(!r.data_fim||localDate(new Date(r.data_fim))>=day));
 $('#fleet-legacy-note').textContent=normal.length?`${normal.length} locação(ões) do fluxo de contratos: previsão adicional de ${money(normal.reduce((sum,r)=>sum+Number(r.valor_diaria||0),0))}. Não incluídas nos recebimentos acima; conferir no Financeiro.`:'';
}
async function open(a,p=null,carId=''){if(busy)return;busy=true;try{if(a==='iniciar')state.clientes=await loadClients();}catch(e){notify(e.message);return;}finally{busy=false;}action=a;current=p;form.reset();$('#fleet-form-error').textContent='';form.elements.data.value=localNow();$('#fleet-dialog-title').textContent=a==='trocar'?'Trocar veículo':a==='encerrar'?'Concluir período':'Registrar ocupação atual';
 const carSelect=form.elements.carro;carSelect.replaceChildren(new Option('Selecione um veículo',''));for(const car of state.carros){const occupied=state.periodos.some(p=>p.carro_id===car.id&&!p.fim)||legacy.some(r=>r.carro_id===car.id&&r.status==='Ativa')||car.ocupado_externo||state.levantamento?.some(r=>r.carro_id===car.id);if(!occupied&&car.situacao==='Disponível')carSelect.add(new Option(`${car.placa} · ${car.modelo||''} · ${car.empresa_nome}`,car.id));}carSelect.value=carId;
 form.elements.cliente.replaceChildren(new Option('Selecione o cliente',''));for(const c of state.clientes)form.elements.cliente.add(new Option(c.nome,c.id));
 for(const name of ['tipo','carro','cliente','diaria','previsao','localizacao','observacoes']){form.elements[name].closest('label').hidden=a==='encerrar';form.elements[name].required=a!=='encerrar'&&name==='carro';}
 form.elements.tipo.closest('label').hidden=a!=='iniciar';form.elements.cliente.closest('label').hidden=a!=='iniciar';
 $('#fleet-maintenance-option').hidden=false;
 if(p){form.elements.cliente.value=p.cliente_id||'';form.elements.tipo.value=p.tipo;form.elements.diaria.value=p.diaria??'';}
 form.elements.data.min=p?new Date(new Date(p.inicio).getTime()-4*3600000+60000).toISOString().slice(0,16):'';
 $('#fleet-dialog').showModal();typeFields();
}
function typeFields(){const maintenance=action!=='encerrar'&&form.elements.tipo.value==='manutencao';form.elements.observacoes.closest('label').querySelector('span').textContent=maintenance?'Descrição da manutenção':'Observações / motivo da troca';form.elements.observacoes.required=maintenance;const supplier=form.elements.namedItem('fornecedor');if(supplier){supplier.closest('label').hidden=!maintenance;supplier.required=maintenance;if(maintenance)loadWorkshops();}const rental=form.elements.tipo.value==='locacao';for(const name of ['cliente','diaria']){form.elements[name].closest('label').hidden=action==='encerrar'||!rental||(name==='cliente'&&action==='trocar');form.elements[name].required=action!=='encerrar'&&rental;}}
const supplierLabel=document.createElement('label');supplierLabel.innerHTML='<span>Oficina responsável</span><select name="fornecedor"><option value="">Selecione uma oficina</option></select>';form.querySelector('.form-grid').append(supplierLabel);const originalTypeFields=typeFields;form.elements.tipo.onchange=typeFields;
form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('#fleet-save').disabled=true;try{const data=Object.fromEntries(new FormData(form));data.acao=action;data.periodo=current?.id;data.data=new Date(data.data+'-04:00').toISOString();data.previsao=data.previsao?new Date(data.previsao+'-04:00').toISOString():null;if(data.tipo==='manutencao'&&action==='iniciar'){await rpc('frota_registrar_manutencao',{p_carro:data.carro,p_fornecedor:data.fornecedor,p_inicio:data.data,p_previsao:data.previsao,p_motivo:data.observacoes});}else await rpc('frota_movimentar',{p_dados:data});$('#fleet-dialog').close();notify('Movimentação registrada.');await load();}catch(e){$('#fleet-form-error').textContent=e.message;}finally{busy=false;$('#fleet-save').disabled=false;}};
function timeline(car){openVehicleHistory(db,company,car,state,legacy);}
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>document.getElementById(button.dataset.close).close();
$('#fleet-finance-details').ontoggle=()=>{if($('#fleet-finance-details').open)dues().catch(e=>notify(e.message));};
function kmConferenceRows(){const cars=state.carros.filter(c=>c.empresa_id===company.id||state.periodos.some(p=>p.carro_id===c.id&&!p.fim)||state.levantamento?.some(r=>r.carro_id===c.id));return cars.sort((a,b)=>a.placa.localeCompare(b.placa)).map(car=>{const p=state.periodos.find(p=>p.carro_id===car.id&&!p.fim),old=legacy.find(r=>r.carro_id===car.id&&r.status==='Ativa'),o=state.levantamento?.find(o=>o.carro_id===car.id||o.placa===car.placa),reading=vehicleMileage(car,state.readings||[],state.levantamento||[]);return {id:car.id,placa:car.placa,modelo:car.modelo,quem:p?.cliente_id?clientName(p.cliente_id):old?clientName(old.cliente_id):o?.cliente_id?clientName(o.cliente_id):o?.responsavel||'',km:reading.km==null?null:Number(reading.km),data:reading.date};});}
$('#fleet-tracker-km-open').onclick=()=>openTrackerKm(kmConferenceRows());$('#fleet-trocas-open').onclick=()=>openTrocas(db,company,kmConferenceRows());
$('#fleet-km-conference-open').onclick=()=>openKmConference(db,company,kmConferenceRows(),(ok,falha)=>{notify(ok+' KM conferido(s) salvos'+(falha?', '+falha+' com problema':'')+'.');load();});
$('#fleet-new').onclick=()=>open('iniciar');$('#fleet-refresh').onclick=load;$('#fleet-search').oninput=render;$('#fleet-filter').onchange=render;$('#fleet-date').onchange=()=>dues().catch(e=>notify(e.message));await load();

for(const key of ['#fleet-owner','#fleet-source','#fleet-pending'])$(key).addEventListener('change',render);

async function loadWorkshops(){const select=form.elements.namedItem('fornecedor');const result=await db.from('fornecedores').select('id,razao_social,nome_fantasia').eq('empresa_id',company.id).eq('situacao','Ativo').in('categoria_fornecedor',['oficina','ambos']).order('razao_social');if(result.error){$('#fleet-form-error').textContent='Aplique fornecedores_manutencao.sql e cadastre a oficina. '+result.error.message;return;}const previous=select.value;select.replaceChildren(new Option('Selecione uma oficina',''));for(const row of result.data||[])select.add(new Option(row.nome_fantasia||row.razao_social,row.id));select.value=previous;}
