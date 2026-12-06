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
   ...hodometro(it),sensores:(it.sensors||[]).map(s=>String(s?.name||'').slice(0,40)).filter(Boolean).slice(0,15),...posicao(it)});}
 return out;}

// "2h 15min 30s", "1d 3h", "45 min" → segundos (null se não der para ler).
function segundos(t){if(t==null||t==='')return null;if(typeof t==='number')return Number.isFinite(t)?t:null;const s=String(t).toLowerCase();let total=0,achou=false;
 for(const [re,mult] of [[/(\d+)\s*d/,86400],[/(\d+)\s*h/,3600],[/(\d+)\s*min/,60],[/(\d+)\s*s(?!\w)/,1]]){const m=s.match(re);if(m){total+=Number(m[1])*mult;achou=true;}}
 if(!achou&&/^\d+$/.test(s.trim()))return Number(s);return achou?total:null;}
// Onde está e se anda: posição, velocidade, ignição e há quanto tempo está parado.
function posicao(it){const lat=num(it.lat),lng=num(it.lng);const ign=(it.sensors||[]).find(x=>/igni[cç][aã]o|ignition|acc|motor/i.test(x?.name||'')||x?.type==='acc');
 const ignTxt=ign?String(ign.value??'').toLowerCase():'';const ignicao=ign?(/lig|on|true|1|sim/.test(ignTxt)&&!/deslig|off|false|n[aã]o/.test(ignTxt)):null;
 const vel=num(it.speed);const parado=segundos(it.stop_duration_sec??it.stop_duration);
 return {lat:Number.isFinite(lat)&&Math.abs(lat)<=90&&lat!==0?lat:null,lng:Number.isFinite(lng)&&Math.abs(lng)<=180&&lng!==0?lng:null,direcao:num(it.course),
  ignicao,andando:vel!=null?vel>3:null,parado_seg:parado,parado_txt:it.stop_duration?String(it.stop_duration).slice(0,30):null};}

// Resumo de um período (ex.: um dia): KM rodado, tempo andando e parado. Datas e horas no fuso da conta da Strategia.
async function historico(id,de,ate){
 if(!/^\d{1,12}$/.test(String(id)))throw Object.assign(new Error('Veículo da Strategia inválido.'),{status:400});
 const ok=s=>/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s);if(!ok(de)||!ok(ate))throw Object.assign(new Error('Período inválido.'),{status:400});
 const j=await chamar('/get_history',{device_id:String(id),from_date:de.slice(0,10),from_time:de.slice(11),to_date:ate.slice(0,10),to_time:ate.slice(11)});
 return {distancia:String(j.distance_sum??'').slice(0,30),km:num(j.distance_sum),tempo_andando:String(j.move_duration??'').slice(0,30),tempo_parado:String(j.stop_duration??'').slice(0,30),
  velocidade_maxima:String(j.top_speed??'').slice(0,30),motor_ligado:String(j.engine_hours??j.engine_work??'').slice(0,30),pontos:Array.isArray(j.items)?j.items.length:null};}

// Trajeto de um período: pontos para desenhar no mapa (até 4.000) e as paradas com duração. Só leitura.
async function trajeto(id,de,ate){
 if(!/^\d{1,12}$/.test(String(id)))throw Object.assign(new Error('Veículo da Strategia inválido.'),{status:400});
 const ok=s=>/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s);if(!ok(de)||!ok(ate))throw Object.assign(new Error('Período inválido.'),{status:400});
 if(new Date(ate.replace(' ','T'))-new Date(de.replace(' ','T'))>7*86400000+60000)throw Object.assign(new Error('Escolha no máximo 7 dias.'),{status:400});
 const j=await chamar('/get_history',{device_id:String(id),from_date:de.slice(0,10),from_time:de.slice(11),to_date:ate.slice(0,10),to_time:ate.slice(11)});
 const grupos=Array.isArray(j.items)?j.items:[];let pontos=[];const paradas=[];
 for(const g of grupos){const pts=Array.isArray(g?.items)?g.items:[];
  for(const p of pts){const lat=num(p.lat),lng=num(p.lng);if(lat==null||lng==null||lat===0||lng===0)continue;pontos.push([lat,lng,String(p.time||p.raw_time||'').slice(0,25),num(p.speed)]);}
  if(Number(g?.status)===2){const p=pts[0]||{};const lat=num(p.lat??g.lat),lng=num(p.lng??g.lng);
   paradas.push({lat,lng,inicio:String(g.show||g.left||p.time||'').slice(0,25),fim:String(g.right||'').slice(0,25),duracao:String(g.time||'').slice(0,30),duracao_seg:segundos(g.time)});}}
 if(pontos.length>4000){const passo=Math.ceil(pontos.length/4000);pontos=pontos.filter((_,i)=>i%passo===0||i===pontos.length-1);}
 return {km:num(j.distance_sum),distancia:String(j.distance_sum??'').slice(0,30),tempo_andando:String(j.move_duration??'').slice(0,30),tempo_parado:String(j.stop_duration??'').slice(0,30),
  velocidade_maxima:String(j.top_speed??'').slice(0,30),pontos,paradas:paradas.slice(0,300)};}

module.exports={configurado,veiculos,historico,trajeto,hodometro,num,segundos};
