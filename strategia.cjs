// Strategia Rastreamento (plataforma GPSWOX): só CONSULTA. Nunca envia comando ao rastreador nem apaga trajeto.
// Variáveis na Vercel (nunca no código nem no chat):
//  STRATEGIA_API_HASH  chave "user_api_hash" da conta (gerada pelo login da Strategia)
//  STRATEGIA_URL       opcional (padrão https://app.strategiarastreamento.com.br/api)
const BASE=()=>(process.env.STRATEGIA_URL||'https://app.strategiarastreamento.com.br/api').replace(/\/+$/,'');
function configurado(){return Boolean(process.env.STRATEGIA_API_HASH);}

async function chamar(caminho,params){
 if(!configurado())throw Object.assign(new Error('A Strategia ainda não foi ligada no servidor (falta STRATEGIA_API_HASH na Vercel).'),{status:503});
 const q=new URLSearchParams({lang:'pt',...params,user_api_hash:process.env.STRATEGIA_API_HASH});
 let r,j;
 try{r=await fetch(BASE()+caminho+'?'+q,{headers:{accept:'application/json'},signal:AbortSignal.timeout(30000)});j=await r.json().catch(()=>null);}
 catch{throw Object.assign(new Error('A Strategia não respondeu. Tente de novo em instantes.'),{status:504});}
 if(r.status===401||j?.status===0)throw Object.assign(new Error('A chave da Strategia (STRATEGIA_API_HASH) está errada ou venceu. Gere outra e troque na Vercel.'),{status:502});
 if(!r.ok||!j)throw Object.assign(new Error('A Strategia recusou a consulta ('+r.status+').'),{status:502});
 return j;}

const num=v=>{if(v==null||v==='')return null;const n=Number(String(v).replace(/[^\d.,-]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;};
// Hodômetro: sensor com nome de odômetro/hodômetro/km total, ou o total do aparelho.
function hodometro(item){
 const s=(item.sensors||[]).find(x=>/od[oô]metro|hod[oô]metro|odometer|km\s*total|quilometragem/i.test(x?.name||''));
 const dd=item.device_data||{};
 return {sensor:s?{nome:String(s.name).slice(0,60),valor:String(s.value??'').slice(0,40),km:num(s.value)}:null,
  total_distance:num(dd.total_distance??item.total_distance),unidade:String(item.distance_unit_hour||dd.distance_unit_hour||'').slice(0,20)||null};}

// Lista os veículos da conta (só o necessário; sem IMEI completo nem chip).
async function veiculos(){
 const j=await chamar('/get_devices',{});
 const grupos=Array.isArray(j)?j:(j.items||j.data||[]);
 const out=[];
 for(const g of grupos)for(const it of (g?.items||[])){const dd=it.device_data||{};
  out.push({id:it.id,nome:String(it.name||'').slice(0,80),placa:String(dd.plate_number||dd.registration_number||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,10)||null,
   grupo:String(g.title||'').slice(0,60)||null,online:it.online||null,ultima_comunicacao:it.time||null,timestamp:it.timestamp||null,velocidade:num(it.speed),
   ...hodometro(it),sensores:(it.sensors||[]).map(s=>String(s?.name||'').slice(0,40)).filter(Boolean).slice(0,15)});}
 return out;}

// Resumo de um período (ex.: um dia): KM rodado, tempo andando e parado. Datas e horas no fuso da conta da Strategia.
async function historico(id,de,ate){
 if(!/^\d{1,12}$/.test(String(id)))throw Object.assign(new Error('Veículo da Strategia inválido.'),{status:400});
 const ok=s=>/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s);if(!ok(de)||!ok(ate))throw Object.assign(new Error('Período inválido.'),{status:400});
 const j=await chamar('/get_history',{device_id:String(id),from_date:de.slice(0,10),from_time:de.slice(11),to_date:ate.slice(0,10),to_time:ate.slice(11)});
 return {distancia:String(j.distance_sum??'').slice(0,30),km:num(j.distance_sum),tempo_andando:String(j.move_duration??'').slice(0,30),tempo_parado:String(j.stop_duration??'').slice(0,30),
  velocidade_maxima:String(j.top_speed??'').slice(0,30),motor_ligado:String(j.engine_hours??j.engine_work??'').slice(0,30),pontos:Array.isArray(j.items)?j.items.length:null};}

module.exports={configurado,veiculos,historico,hodometro,num};
