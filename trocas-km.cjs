// Rotina de hora em hora (o pg_cron do Supabase chama /api/trocas-km): KM de cada carro pelo rastreador e aviso de troca.
// KM de agora = último KM com base do rastreador (troca ou KM digitado) + o que o rastreador contou depois.
// Leitura/troca lançada com atraso (até 7 dias) sem base: calcula pelo trajeto da Strategia e grava uma vez.
// Avisa pelo sino quando faltam AVISO_KM ou menos e quando passa; o e-mail sai só para aviso novo ou que piorou.
const AVISO_KM=500,SETE_DIAS=7*86400e3;
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(Number(n)).toLocaleString('pt-BR')+' km';
const placaDe=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function kmDoRastreador(v){const n=v?.sensor?.km??v?.total_distance;return n==null||!Number.isFinite(Number(n))?null:Number(n);}
function paraStrategia(d){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;}
function acharVeiculo(carro,veiculos){const p=placaDe(carro.placa);return veiculos.find(x=>placaDe(x.placa)===p||(p.length>=7&&placaDe(x.nome).includes(p)))||null;}

// Situação de cada troca. ancora = {km,km_rastreador,em} mais recente do carro; agora = KM do rastreador agora.
function situacao(t,ancora,agora){
 const base=ancora&&Date.parse(ancora.em)>=Date.parse(t.feita_em)?ancora:(t.km_rastreador!=null?{km:t.km,km_rastreador:t.km_rastreador}:null);
 if(!base||agora==null||agora<Number(base.km_rastreador))return null;
 const atual=Number(base.km)+agora-Number(base.km_rastreador),proxima=Number(t.km)+Number(t.intervalo_km),faltam=proxima-atual;
 return {atual,proxima,faltam,nivel:faltam<=0?'urgente':faltam<=AVISO_KM?'atencao':null};}

function htmlEmail(empresa,itens){
 const linhas=itens.map(i=>`<tr><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0;font-weight:700">${esc(i.placa)}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0">${esc(i.item)}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0;color:${i.nivel==='urgente'?'#b91c1c':'#b45309'};font-weight:700">${esc(i.texto)}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0">${esc(i.mensagem)}</td></tr>`).join('');
 return `<div style="font-family:Segoe UI,Arial,sans-serif;color:#0f1a33;max-width:720px"><h2 style="margin:0 0 4px">Troca por KM</h2><p style="margin:0 0 16px;color:#5b6680">${esc(empresa)} · ${itens.length} aviso(s)</p>
<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr style="background:#f4f7fc;text-align:left"><th style="padding:10px 12px">Placa</th><th style="padding:10px 12px">Item</th><th style="padding:10px 12px">Situação</th><th style="padding:10px 12px">KM</th></tr></thead><tbody>${linhas}</tbody></table>
<p style="margin-top:16px;color:#5b6680;font-size:12px">KM de agora = KM informado + o que o rastreador contou depois. Veja em Frotas → Trocas por KM.</p></div>`;}

async function rodar({supabaseUrl,serviceKey,strategia=require('./strategia.cjs'),email=require('./crlv-envio.cjs'),agora=new Date()}){
 if(!strategia.configurado())return {motivo:'Strategia não ligada',avisos:0,emails:0};
 const h={apikey:serviceKey,Authorization:'Bearer '+serviceKey},hj={...h,'Content-Type':'application/json'};
 const rpc=async(n,body={})=>{const r=await fetch(supabaseUrl+'/rest/v1/rpc/'+n,{method:'POST',headers:hj,body:JSON.stringify(body)});if(!r.ok)throw new Error('Falha em '+n);return r.json();};
 const get=async q=>{const r=await fetch(supabaseUrl+'/rest/v1/'+q,{headers:h});if(!r.ok)throw new Error('Falha ao ler '+q.split('?')[0]);return r.json();};
 const [veiculos,dados,empresas,config]=await Promise.all([strategia.veiculos(),rpc('trocas_km_dados_servico'),get('empresas?select=id,nome_fantasia,razao_social,email'),get('rastreador_config?select=empresa_id,emails')]);
 const carros=new Map(dados.carros.map(c=>[c.id,c])),ancoras=new Map(dados.ancoras.map(a=>[a.carro_id,{km:a.km,km_rastreador:a.km_rastreador,em:a.leitura_em}]));
 const atualDe=new Map();let bases=0;
 const kmAgora=id=>{if(!atualDe.has(id)){const c=carros.get(id),v=c&&acharVeiculo(c,veiculos);atualDe.set(id,{v,km:kmDoRastreador(v)});}return atualDe.get(id);};
 // Base que falta (última leitura do carro e trocas), pelo trajeto desde aquele horário.
 const falta=new Map();
 for(const u of dados.ultimas)if(u.km_rastreador==null)falta.set(u.carro_id+'|'+u.leitura_em,{carro_id:u.carro_id,em:u.leitura_em,km:u.km});
 for(const t of dados.trocas)if(t.km_rastreador==null)falta.set(t.carro_id+'|'+t.feita_em,{carro_id:t.carro_id,em:t.feita_em,km:t.km});
 for(const f of falta.values()){const idade=agora-new Date(f.em);if(!(idade>0)||idade>SETE_DIAS)continue;const {v,km}=kmAgora(f.carro_id);if(!v||km==null)continue;
  try{const tr=await strategia.trajeto(v.id,paraStrategia(new Date(f.em)),paraStrategia(agora));const rodou=Number(tr?.km);if(!Number.isFinite(rodou)||rodou<0)continue;
   const base=Math.max(0,Math.round((km-rodou)*10)/10);await rpc('trocas_km_base_servico',{p_carro:f.carro_id,p_em:f.em,p_km_rastreador:base});bases++;
   for(const t of dados.trocas)if(t.carro_id===f.carro_id&&t.feita_em===f.em&&t.km_rastreador==null)t.km_rastreador=base;
   const a=ancoras.get(f.carro_id);if(!a||Date.parse(f.em)>Date.parse(a.em))ancoras.set(f.carro_id,{km:f.km,km_rastreador:base,em:f.em});}catch{}}
 // KM do rastreador de cada carro, guardado por dia (vale o último de cada dia) para consultar qualquer período.
 const diaManaus=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Manaus',year:'numeric',month:'2-digit',day:'2-digit'}).format(agora),diario=[];
 for(const c of carros.values()){const {km}=kmAgora(c.id);if(km!=null&&km>=0)diario.push({carro:c.id,dia:diaManaus,km_rastreador:km});}
 if(diario.length)await rpc('km_diario_gravar_servico',{p_itens:diario}).catch(()=>{});
 let avisos=0,emails=0;const erros=[];
 for(const e of empresas){
  const itens=[];
  for(const t of dados.trocas.filter(x=>x.empresa_id===e.id)){const c=carros.get(t.carro_id);if(!c)continue;
   const s=situacao(t,ancoras.get(t.carro_id),kmAgora(t.carro_id).km);if(!s?.nivel)continue;
   const texto=s.faltam<=0?'Passou '+fmt(-s.faltam):'Faltam '+fmt(s.faltam);
   itens.push({carro_id:t.carro_id,placa:c.placa,item:t.item,nivel:s.nivel,texto,titulo:`${c.placa} · ${t.item}: ${texto.toLowerCase()}`,
    mensagem:`Agora ≈ ${fmt(s.atual)} · troca em ${fmt(s.proxima)} (feita com ${fmt(t.km)}, a cada ${fmt(t.intervalo_km)})`});}
  const novos=await rpc('trocas_avisos_sincronizar',{p_empresa:e.id,p_itens:itens}).catch(()=>[]);avisos+=itens.length;
  if(!novos.length||!email.configurado())continue;
  const escolhidos=(config.find(c=>c.empresa_id===e.id)?.emails||[]).filter(email.emailValido);
  const para=escolhidos.length?escolhidos:(email.emailValido(e.email)?[e.email]:[]);const nome=e.nome_fantasia||e.razao_social||'Empresa';
  for(const destino of para){try{await email.enviar({para:destino,nome:destino,assunto:`Troca por KM: ${novos.map(n=>n.placa+' '+n.item.toLowerCase()).join(', ').slice(0,120)}`,html:htmlEmail(nome,novos),remetenteNome:nome});emails++;}catch(err){erros.push(destino+': '+err.message);}}
 }
 return {avisos,emails,bases,erros,diario:diario.length};}

module.exports={rodar,situacao,paraStrategia,AVISO_KM};
