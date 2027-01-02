// Rotina diária dos rastreadores: monta os alertas de cada empresa (mesmas regras da aba Rastreadores),
// atualiza o sino de Notificações e manda um e-mail com a lista para quem foi escolhido (ou o e-mail da empresa).
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// E-mail em tabela simples (só estilo inline, funciona no Gmail e no Outlook): faixa de cabeçalho, resumo por tipo,
// uma linha por carro com etiqueta colorida.
const TIPOS_EMAIL={
 locado_parado:{rotulo:'Locado e parado',cor:'#b91c1c',fundo:'#fee2e2',ordem:0},
 locado_sem_sinal:{rotulo:'Sem sinal',cor:'#b45309',fundo:'#fef3c7',ordem:1},
 manutencao_parada:{rotulo:'Parado na oficina',cor:'#1d4ed8',fundo:'#dbeafe',ordem:2}};
const TIPO_PADRAO={rotulo:'Atenção',cor:'#475569',fundo:'#e2e8f0',ordem:9};
function htmlEmail(empresa,itens,quando){
 const info=i=>TIPOS_EMAIL[i.tipo]||TIPO_PADRAO;
 const ord=[...itens].sort((x,y)=>info(x).ordem-info(y).ordem||String(x.placa).localeCompare(String(y.placa)));
 const resumo=Object.entries(ord.reduce((m,i)=>{const t=info(i);m[t.rotulo]=m[t.rotulo]||{t,n:0};m[t.rotulo].n++;return m;},{}))
  .map(([r,{t,n}])=>`<td style="padding:0 8px 0 0"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${t.fundo};color:${t.cor};font-size:13px;font-weight:700">${n} · ${esc(r)}</span></td>`).join('');
 const linhas=ord.map((i,k)=>{const t=info(i);
  return `<tr style="background:${k%2?'#f8fafc':'#ffffff'}"><td style="padding:14px 12px;border-bottom:1px solid #e2e8f0;border-left:4px solid ${t.cor};white-space:nowrap"><div style="font-size:16px;font-weight:800;letter-spacing:.5px;color:#0f1a33">${esc(i.placa)}</div><div style="font-size:12px;color:#64748b">${esc(i.modelo||'')}</div></td>`
  +`<td style="padding:14px 12px;border-bottom:1px solid #e2e8f0"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${t.fundo};color:${t.cor};font-size:12px;font-weight:700">${esc(t.rotulo)}</span><div style="margin-top:6px;font-size:14px;color:#0f1a33">${esc(i.texto)}</div>${i.quem?'<div style="margin-top:2px;font-size:12px;color:#64748b">Locatário: '+esc(i.quem)+'</div>':''}</td>`
  +`<td style="padding:14px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155">${esc(i.dica)}</td></tr>`;}).join('');
 return `<div style="background:#eef2f7;padding:20px 8px;font-family:Segoe UI,Arial,sans-serif">
<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:12px;border-collapse:separate;overflow:hidden">
<tr><td style="background:#0f2447;padding:20px 24px"><div style="font-size:12px;letter-spacing:1px;color:#9fb3d9;text-transform:uppercase">${esc(empresa)}</div><div style="font-size:22px;font-weight:800;color:#ffffff;margin-top:2px">Alertas dos rastreadores</div><div style="font-size:13px;color:#c7d4ee;margin-top:4px">${esc(quando)} · ${itens.length} alerta(s)</div></td></tr>
<tr><td style="padding:16px 24px 8px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${resumo}</tr></table></td></tr>
<tr><td style="padding:8px 16px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px"><thead><tr style="background:#f1f5f9;text-align:left"><th style="padding:10px 12px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:.5px">Carro</th><th style="padding:10px 12px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:.5px">Situação</th><th style="padding:10px 12px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:.5px">O que fazer</th></tr></thead><tbody>${linhas}</tbody></table></td></tr>
<tr><td style="padding:8px 24px 24px;font-size:12px;color:#64748b">Veja o mapa e o trajeto de cada carro na tela Rastreadores do sistema.</td></tr>
</table></div>`;}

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
