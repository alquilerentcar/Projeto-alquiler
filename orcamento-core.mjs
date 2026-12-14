// Orçamento da manutenção: textos e totais usados na tela e no PDF em papel timbrado.
export const brl=v=>(Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const qtd=v=>(Number(v)||0).toLocaleString('pt-BR',{maximumFractionDigits:3});
const data=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
const cpf=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===11?d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):d;};
const cnpj=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===14?d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,'$1.$2.$3/$4-$5'):d;};
const documento=v=>{const d=String(v||'').replace(/[^0-9A-Za-z]/g,'');return d.length===11?'CPF '+cpf(d):d.length===14?'CNPJ '+cnpj(d):d?'Documento '+d:'';};
const telefone=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===11?d.replace(/(\d{2})(\d{5})(\d{4})/,'($1) $2-$3'):d.length===10?d.replace(/(\d{2})(\d{4})(\d{4})/,'($1) $2-$3'):d;};
export const NATUREZA={corretiva:'Corretiva',preventiva:'Preventiva',avaria:'Batida / avaria',uso_consumo:'Uso e consumo'};
export const CATEGORIAS={mecanica:'Mecânica',eletrica:'Elétrica',ar_condicionado:'Ar-condicionado',suspensao:'Suspensão',motor:'Motor',lavagem:'Lavagem',higienizacao:'Higienização',lanternagem:'Lanternagem',pintura:'Pintura',polimento:'Polimento'};
// O PDF usa fontes padrão: troca caracteres que elas não desenham.
export const seguro=t=>String(t??'').replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x20-\x7e\xa0-\xff]/g,'');

export function montarOrcamento(o){
 const m=o.manutencao,v=o.veiculo,r=o.responsavel,loc=o.locadora;
 // Ordem pedida: oficina, locadora dona do carro, carro, manutenção, locatário.
 // Nome fantasia só aparece quando não está contido na razão social (evita "ALQUILER RENT A CAR · ALQUILER RENT A CAR LTDA").
 const nrm=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
 const fantasiaExtra=e=>e?.nome_fantasia&&!(e?.razao_social&&nrm(e.razao_social).includes(nrm(e.nome_fantasia)))?e.nome_fantasia:'';
 const empresa=e=>[e?.razao_social||e?.nome_fantasia,e?.razao_social?fantasiaExtra(e):'',e?.cnpj?'CNPJ '+cnpj(e.cnpj):''].filter(Boolean).join(' · ');
 const cabecalho=[
  ['Orçamento','Nº '+String(m.numero).padStart(5,'0')+' · '+data(m.entrada_em)],
  ['Oficina',empresa(o.empresa)],
  ...(loc?[['Cliente',empresa(loc)]]:[]),
  ['Veículo',[m.placa,v?[v.marca,v.modelo,v.ano].filter(Boolean).join(' '):m.veiculo,v?.cor].filter(Boolean).join(' · ')],
  ['Manutenção',NATUREZA[m.tipo]+(m.km?' · KM '+Number(m.km).toLocaleString('pt-BR'):'')],
  ['Motivo',m.motivo],
  [o.fora?'Cliente':'Locatário',r?r.nome:(m.cliente_externo?(o.cliente?.nome||m.cliente_externo)+(o.fora?'':' (cliente)'):'Sem locatário · custo da empresa')]].filter(([,v])=>v);
 // Carro da locadora: o orçamento sai em nome dela (bloco do cliente no topo) e o locatário vem depois.
 const cliente=loc?{nome:loc.razao_social||loc.nome_fantasia,linhas:[
   loc.razao_social?fantasiaExtra(loc):'',
   loc.cnpj?'CNPJ '+cnpj(loc.cnpj):'',
   [[loc.endereco,loc.numero].filter(Boolean).join(', '),loc.complemento,loc.bairro,[loc.cidade,loc.uf].filter(Boolean).join('/'),loc.cep?'CEP '+loc.cep:''].filter(Boolean).join(' · '),
   [loc.telefone?'Tel. '+loc.telefone:'',loc.email].filter(Boolean).join(' · ')].filter(Boolean)}
  // Cliente de fora (ex.: empresa com CNPJ): o orçamento sai em nome dele.
  :o.fora&&o.cliente?{nome:o.cliente.nome,linhas:[documento(o.cliente.documento),[o.cliente.telefone?'Tel. '+telefone(o.cliente.telefone):'',o.cliente.email].filter(Boolean).join(' · ')].filter(Boolean)}:null;
 const locatario=loc?(r?{nome:r.nome,linhas:[r.cpf?'CPF '+cpf(r.cpf):'',r.telefone?'Tel. '+r.telefone:''].filter(Boolean)}:{nome:'Sem locatário responsável',linhas:['Custo da '+(loc.nome_fantasia||loc.razao_social)+'.']}):null;
 const linhas=o.linhas.map(l=>({
  tipo:l.tipo==='peca'?'Peça':'Serviço'+(l.externo?' de fora':''),
  descricao:l.descricao+(l.tipo==='servico'&&l.externo&&l.fornecedor?' ('+l.fornecedor+')':'')+(l.tipo==='servico'&&l.categoria?' · '+(CATEGORIAS[l.categoria]||l.categoria):''),
  quantidade:qtd(l.quantidade)+' '+(l.tipo==='peca'?l.unidade:'').trim(),
  unitario:brl(l.valor_unitario),total:brl(l.total),natureza:NATUREZA[l.natureza]||l.natureza,
  locatario:r?Number(l.pct_locatario).toLocaleString('pt-BR')+'% · '+brl(l.valor_locatario):o.fora?'Cliente':'—'}));
 const t=o.totais,regra=`Corretiva: ${o.rateio.corretiva}% locatário e ${100-o.rateio.corretiva}% empresa. Preventiva: ${o.rateio.preventiva?o.rateio.preventiva+'% locatário e '+(100-o.rateio.preventiva)+'% empresa':'100% empresa'}. Batida / avaria: 100% locatário. Uso e consumo: 100% empresa.`;
 const desc=Number(t.desconto)||0;const totais=[['Peças',brl(t.pecas)],['Serviços',brl(t.servicos)],...(desc>0?[['Subtotal',brl(t.bruto??(Number(t.geral)+desc))],['Desconto'+(m.desconto_motivo?' ('+m.desconto_motivo+')':''),'- '+brl(desc)]]:[]),['Total da manutenção',brl(t.geral)]];
 if(r)totais.push(['Parte do locatário',brl(t.locatario)],['Parte da '+(loc?loc.nome_fantasia||loc.razao_social:'empresa'),brl(t.empresa)]);
 else if(m.cliente_externo)totais.push(['Total a pagar pelo cliente',brl(t.geral)]);
 return {titulo:'ORÇAMENTO DE MANUTENÇÃO',locadora:loc?loc.nome_fantasia||loc.razao_social:'',empresa:[o.empresa?.razao_social||o.empresa?.nome_fantasia,o.empresa?.cnpj?'CNPJ '+cnpj(o.empresa.cnpj):''].filter(Boolean).join(' · '),
  cabecalho,cliente,locatario,linhas,totais,regra:r?(loc?regra.replace(/empresa/g,loc.nome_fantasia||loc.razao_social):regra):m.cliente_externo?'Cliente de fora: o valor total fica por conta do cliente.'+(o.recebivel?' Conta a receber gerada com vencimento em '+data(o.recebivel.vencimento)+'.':''):'Sem locatário responsável: o custo fica com a empresa.',cobrado:m.cobrada_em?'Parte do locatário lançada no financeiro em '+data(m.cobrada_em)+'.':''};
}

// Resumo das saídas de uma peça: em quais carros foi usada e quanto em cada um.
export function resumoSaidas(movimentos){
 const saidas=movimentos.filter(x=>x.tipo==='saida'),porPlaca=new Map();
 for(const x of saidas){const k=x.placa||'—',g=porPlaca.get(k)||{placa:k,quantidade:0,usos:[]};g.quantidade+=-Number(x.quantidade);g.usos.push(x);porPlaca.set(k,g);}
 return {total:saidas.reduce((s,x)=>s-Number(x.quantidade),0),carros:[...porPlaca.values()].sort((a,b)=>b.quantidade-a.quantidade||a.placa.localeCompare(b.placa))};
}
