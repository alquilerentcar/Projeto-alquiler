// Rotina diária dos rastreadores: monta os alertas de cada empresa (mesmas regras da aba Rastreadores),
// atualiza o sino de Notificações e manda um e-mail com a lista para quem foi escolhido (ou o e-mail da empresa).
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function htmlEmail(empresa,itens,quando){
 const linhas=itens.map(i=>`<tr><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0;font-weight:700;white-space:nowrap">${esc(i.placa)}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0">${esc(i.modelo||'')}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0">${esc(i.texto)}${i.quem?'<br><span style="color:#64748b;font-size:12px">'+esc(i.quem)+'</span>':''}</td><td style="padding:10px 12px;border-bottom:1px solid #e5e9f0;color:#b45309">${esc(i.dica)}</td></tr>`).join('');
 return `<div style="font-family:Segoe UI,Arial,sans-serif;color:#0f1a33;max-width:720px">
<h2 style="margin:0 0 4px">Alertas dos rastreadores</h2><p style="margin:0 0 16px;color:#5b6680">${esc(empresa)} · ${esc(quando)} · ${itens.length} alerta(s)</p>
<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr style="background:#f4f7fc;text-align:left"><th style="padding:10px 12px">Placa</th><th style="padding:10px 12px">Veículo</th><th style="padding:10px 12px">Alerta</th><th style="padding:10px 12px">O que fazer</th></tr></thead><tbody>${linhas}</tbody></table>
<p style="margin-top:16px;font-size:13px;color:#5b6680">Veja o mapa e o trajeto em <b>Rastreadores</b> no sistema de gestão.</p></div>`;}

async function rodar({supabaseUrl,serviceKey,soEmpresa=null,strategia=require('./strategia.cjs'),email=require('./crlv-envio.cjs'),agora=new Date()}){
 if(!strategia.configurado())return {empresas:0,alertas:0,emails:0,motivo:'Strategia não ligada'};
 const h={apikey:serviceKey,Authorization:'Bearer '+serviceKey},hj={...h,'Content-Type':'application/json'};
 const get=async q=>{const r=await fetch(supabaseUrl+'/rest/v1/'+q,{headers:h});if(!r.ok)throw new Error('Falha ao ler '+q.split('?')[0]);return r.json();};
 const [veiculos,empresas,carros,periodos,config]=await Promise.all([strategia.veiculos(),get('empresas?select=id,nome_fantasia,razao_social,email'),
  get('carros?select=id,placa,modelo,situacao,empresa_id'),get('frota_periodos?select=id,carro_id,tipo,cliente_id,empresa_id,fim&fim=is.null'),get('rastreador_config?select=empresa_id,emails')]);
 const ids=[...new Set(periodos.map(p=>p.cliente_id).filter(Boolean))];
 const clientes=new Map(ids.length?(await get('clientes?select=id,nome_completo&id=in.('+ids.join(',')+')')).map(c=>[c.id,c.nome_completo]):[]);
 const {montarLinhas}=await import('./rastreadores-core.mjs');
 const quando=agora.toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
 let totalAlertas=0,emails=0,comCarro=0;const erros=[];
 for(const e of empresas.filter(x=>!soEmpresa||x.id===soEmpresa)){
  const meus=periodos.filter(p=>p.empresa_id===e.id);
  const lista=carros.filter(c=>c.empresa_id===e.id||meus.some(p=>p.carro_id===c.id));if(!lista.length)continue;
  const {linhas}=montarLinhas(lista,meus,veiculos);if(!linhas.some(l=>l.veiculo))continue;comCarro++;
  const itens=linhas.flatMap(l=>l.alertas.map(a=>({carro_id:l.carro.id,placa:l.carro.placa,modelo:l.carro.modelo,tipo:a.tipo,texto:a.texto,dica:a.dica,quem:l.situacao.cliente_id?clientes.get(l.situacao.cliente_id)||'':''})));
  totalAlertas+=itens.length;
  await fetch(supabaseUrl+'/rest/v1/rpc/rastreador_avisos_sincronizar',{method:'POST',headers:hj,body:JSON.stringify({p_empresa:e.id,p_itens:itens.map(i=>({carro_id:i.carro_id,tipo:i.tipo,nivel:i.tipo==='locado_parado'?'urgente':'atencao',titulo:`${i.placa} · ${i.texto}`,mensagem:i.dica+(i.quem?' · '+i.quem:'')}))})}).catch(()=>{});
  if(!itens.length||!email.configurado())continue;
  const escolhidos=(config.find(c=>c.empresa_id===e.id)?.emails||[]).filter(email.emailValido);
  const para=escolhidos.length?escolhidos:(email.emailValido(e.email)?[e.email]:[]);
  const nome=e.nome_fantasia||e.razao_social||'Empresa';
  for(const destino of para){try{await email.enviar({para:destino,nome:destino,assunto:`Rastreadores: ${itens.length} alerta(s) · ${nome}`,html:htmlEmail(nome,itens,quando),remetenteNome:nome});emails++;}catch(err){erros.push(destino+': '+err.message);}}
 }
 return {empresas:comCarro,alertas:totalAlertas,emails,erros};}

module.exports={rodar,htmlEmail};
