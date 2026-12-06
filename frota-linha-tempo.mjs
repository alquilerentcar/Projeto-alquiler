// "Quem utilizou o veículo": uma lista só, por data, com o tempo que cada pessoa ficou NESTE carro.
// A substituição muda o carro da locação inteira; aqui a locação é cortada nas trocas (entrou no carro → saiu do carro).
const t=v=>v==null||v===''?null:Date.parse(v);
const clienteDaTroca=d=>d.cliente_id||d.snapshot?.cliente?.id||null;

// carro: id do veículo; periodos: frota_periodos; locacoes: locações antigas (id, carro_id, cliente_id, data_inicio, data_fim, status);
// trocas: frota_substituicoes confirmadas que envolvem o carro; encerradas: frota_ocupacoes_encerradas do levantamento.
export function montarUsos({carro,periodos=[],locacoes=[],trocas=[],encerradas=[],nome=id=>id||'Cliente não identificado',agora=Date.now()}){
 const swaps=trocas.filter(d=>d.anterior_id===carro||d.posterior_id===carro).map(d=>({...d,ts:t(d.data_troca),entra:d.posterior_id===carro,cli:clienteDaTroca(d)})).filter(d=>d.ts!=null).sort((a,b)=>a.ts-b.ts);
 const usadas=new Set(),usos=[];
 const base=[];
 for(const p of periodos.filter(p=>p.carro_id===carro))base.push({chave:'periodo:'+p.id,cli:p.tipo==='locacao'?p.cliente_id:null,tipo:p.tipo,inicio:t(p.inicio),fim:t(p.fim),previsao:null,obs:p.observacoes||'',nome:p.tipo==='locacao'?nome(p.cliente_id):({manutencao:'Manutenção',indisponivel:'Indisponível'}[p.tipo]||p.tipo)});
 for(const r of locacoes.filter(r=>r.carro_id===carro)){const ativa=String(r.status||'').toLowerCase()==='ativa';
  base.push({chave:'locacao:'+r.id,cli:r.cliente_id,tipo:'locacao',inicio:t(r.data_inicio),fim:ativa?null:t(r.data_fim),previsao:ativa?t(r.data_fim):null,obs:ativa?'Locação ativa':'Locação '+(r.status||'').toLowerCase(),nome:nome(r.cliente_id)});}
 // Cada locação/período: corta pelas trocas do mesmo cliente que caem dentro dele.
 for(const b of base){
  const dentro=b.cli?swaps.filter(s=>!usadas.has(s.id)&&s.cli===b.cli&&(b.inicio==null||s.ts>=b.inicio)&&(b.fim==null||s.ts<=b.fim)):[];
  dentro.forEach(s=>usadas.add(s.id));
  let noCarro=dentro.length?!dentro[0].entra:true,ini=b.inicio,entrada=null;
  for(const s of dentro){
   if(s.entra&&!noCarro){noCarro=true;ini=s.ts;entrada=s;}
   else if(!s.entra&&noCarro){usos.push({...b,inicio:ini,fim:s.ts,previsao:null,entrada,saida:s});noCarro=false;entrada=null;}}
  if(noCarro)usos.push({...b,inicio:ini,entrada,saida:null});}
 // Trocas de quem não tem locação/período neste carro (ex.: carro recebido numa troca e depois trocado de novo).
 const resto=swaps.filter(s=>!usadas.has(s.id)),porCliente=new Map();
 for(const s of resto){const k=s.cli||'?';if(!porCliente.has(k))porCliente.set(k,[]);porCliente.get(k).push(s);}
 for(const [cli,lista] of porCliente){let aberta=null;
  const nomeDe=s=>s.snapshot?.cliente?.nome_completo||nome(cli);
  for(const s of lista){
   if(s.entra){if(aberta)usos.push({chave:'troca:'+aberta.id,cli,tipo:'troca',nome:nomeDe(aberta),inicio:aberta.ts,fim:null,semSaida:true,entrada:aberta,saida:null});aberta=s;}
   else{usos.push({chave:'troca:'+(aberta||s).id,cli,tipo:'troca',nome:nomeDe(aberta||s),inicio:aberta?aberta.ts:null,fim:s.ts,entrada:aberta,saida:s});aberta=null;}}
  if(aberta)usos.push({chave:'troca:'+aberta.id,cli,tipo:'troca',nome:nomeDe(aberta),inicio:aberta.ts,fim:null,semSaida:true,entrada:aberta,saida:null});}
 // Devoluções do levantamento.
 for(const d of encerradas.filter(d=>d.origem==='levantamento')){const n=nome(d.snapshot?.cliente_id);
  usos.push({chave:'encerrada:'+d.id,tipo:'levantamento',nome:n==='Cliente não identificado'||!d.snapshot?.cliente_id?(d.snapshot?.responsavel||n):n,inicio:t(d.snapshot?.inicio),fim:t(d.fim),obs:[d.motivo,d.situacao_posterior?'Situação após devolução: '+d.situacao_posterior:''].filter(Boolean).join(' · ')});}
 const ordem=u=>u.inicio??u.fim??0;
 return usos.sort((a,b)=>ordem(b)-ordem(a));}

const tipoTroca=s=>s?.valores?.tipo_substituicao==='temporaria'?'troca temporária':s?.valores?.tipo_substituicao==='permanente'?'troca permanente':'troca';
export function textoTroca(s){if(!s)return '';const a=s.snapshot?.anterior?.placa||'?',p=s.snapshot?.posterior?.placa||'?',m=s.valores?.motivo_alteracao;return `${tipoTroca(s)} ${a} → ${p}${m?' · '+String(m).trim():''}`;}
