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
  tipo:l.tipo==='peca'?'Peça':l.grupo==='peca'?'Peça avulsa':l.grupo==='remocao'?'Remoção':'Serviço'+(l.externo?' de fora':''),
  descricao:l.descricao+(l.tipo==='servico'&&l.externo&&l.fornecedor?' ('+l.fornecedor+')':'')+(l.tipo==='servico'&&(l.grupo||'servico')==='servico'&&l.categoria?' · '+(CATEGORIAS[l.categoria]||l.categoria):''),
  quantidade:qtd(l.quantidade)+' '+(l.tipo==='peca'?l.unidade:'').trim(),
  unitario:brl(l.valor_unitario),total:brl(l.total),natureza:NATUREZA[l.natureza]||l.natureza,
  locatario:r?Number(l.pct_locatario).toLocaleString('pt-BR')+'% · '+brl(l.valor_locatario):o.fora?'Cliente':'—'}));
 const t=o.totais,regra=`Corretiva: ${o.rateio.corretiva}% locatário e ${100-o.rateio.corretiva}% empresa. Preventiva: ${o.rateio.preventiva?o.rateio.preventiva+'% locatário e '+(100-o.rateio.preventiva)+'% empresa':'100% empresa'}. Batida / avaria: 100% locatário. Uso e consumo: 100% empresa.`;
 const desc=Number(t.desconto)||0;const totais=[['Peças',brl(t.pecas)],['Serviços',brl(t.servicos)],...(Number(t.remocao)>0?[['Remoção (guincho)',brl(t.remocao)]]:[]),...(desc>0?[['Subtotal',brl(t.bruto??(Number(t.geral)+desc))],['Desconto'+(m.desconto_motivo?' ('+m.desconto_motivo+')':''),'- '+brl(desc)]]:[]),['Total da manutenção',brl(t.geral)]];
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

// Ordem de orçamento (modelo com locatário, veículo, itens numerados, totais por grupo e página de sinistro com fotos).
const GRUPOS=['peca','servico','remocao'];
const dataBr=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'';
export function montarOrdemOrcamento(o,{emissao=new Date()}={}){
 const m=o.manutencao,v=o.veiculo,r=o.responsavel,loc=o.locadora,emp=loc||o.empresa||{},t=o.totais||{},s=o.sinistro||{},fotos=o.fotos||[];
 const hoje=new Date(emissao.getTime()-4*3600000).toISOString().slice(0,10);
 const aprovado=m.orcamento_status==='aprovado';
 const em=emp.nome_fantasia||emp.razao_social||'';
 const emitente={nome:em,linhas:[emp.cnpj?'CNPJ: '+cnpj(emp.cnpj):'',[[emp.endereco,emp.numero].filter(Boolean).join(', '),emp.bairro,[emp.cidade,emp.uf].filter(Boolean).join('/'),emp.cep?'CEP '+emp.cep:''].filter(Boolean).join(' - '),[emp.telefone,emp.email].filter(Boolean).join(' | ')].filter(Boolean)};
 const ender=x=>[[x.endereco,x.numero?'nº '+x.numero:''].filter(Boolean).join(', '),x.bairro,x.cep?'CEP '+x.cep:'',[x.cidade,x.uf].filter(Boolean).join('/')].filter(Boolean).join(' - ');
 const par=(...x)=>x.filter(Boolean).join(' | ');
 let pessoa;
 if(r)pessoa={titulo:'DADOS DO LOCATÁRIO',nome:r.nome,linhas:[par(r.cpf?'CPF: '+cpf(r.cpf):'',r.rg?'RG: '+r.rg:''),par(r.cnh?'CNH: '+r.cnh:'',r.cnh_validade?'Validade: '+dataBr(r.cnh_validade):''),ender(r)?'Endereço: '+ender(r):'',par(r.telefone?'Tel.: '+r.telefone:'',r.email?'E-mail: '+r.email:'')].filter(Boolean)};
 else if(o.fora&&o.cliente)pessoa={titulo:'DADOS DO CLIENTE',nome:o.cliente.nome,linhas:[par(documento(o.cliente.documento),o.cliente.telefone?'Tel.: '+telefone(o.cliente.telefone):'',o.cliente.email)].filter(Boolean)};
 else pessoa={titulo:'RESPONSÁVEL',nome:'Sem locatário responsável',linhas:['Custo da '+(em||'empresa')+'.']};
 const ctr=s.contrato&&(s.contrato.data_assinatura||s.contrato.data_inicio);
 const veiculo={titulo:'IDENTIFICAÇÃO DO VEÍCULO',nome:v?[[v.marca,v.modelo].filter(Boolean).join(' '),v.cor?String(v.cor).toLowerCase().replace(/^./,c=>c.toUpperCase()):'',v.ano?'Ano/modelo '+v.ano:''].filter(Boolean).join(' • '):(m.veiculo||m.placa),
  linhas:[par('Placa: '+m.placa,v?.renavam?'RENAVAM: '+v.renavam:''),par(v?.chassi?'Chassi: '+v.chassi:'',ctr?'Contrato: '+dataBr(ctr):'')].filter(Boolean)};
 const ordem=[...o.linhas].sort((a,b)=>GRUPOS.indexOf(a.grupo||'servico')-GRUPOS.indexOf(b.grupo||'servico')||String(a.data).localeCompare(String(b.data)));
 const itens=ordem.map((l,i)=>{const q=Number(l.quantidade),det=q!==1?' ('+qtd(q)+(l.tipo==='peca'&&l.unidade?' '+l.unidade:'')+' × '+brl(l.valor_unitario)+')':'';
  return {n:String(i+1).padStart(2,'0'),descricao:l.descricao+det,valor:brl(l.total)};});
 const desc=Number(t.desconto)||0;
 const subtotais=[['Peças e componentes',t.pecas],['Serviços de reparação',t.servicos],['Remoção (guincho)',t.remocao]].filter(([,x])=>Number(x)>0).map(([k,x])=>[k,brl(x)]);
 if(desc>0)subtotais.push(['Desconto'+(m.desconto_motivo?' ('+m.desconto_motivo+')':''),'- '+brl(desc)]);
 const rateio=r&&Number(t.empresa)>0?'Parte do locatário '+brl(t.locatario)+' · Parte da '+(em||'empresa')+' '+brl(t.empresa):'';
 const temPagina2=Boolean(s.ocorrencia||s.ressalvas||fotos.length);
 return {titulo:'ORDEM DE ORÇAMENTO',subtitulo:m.motivo,numero:'Nº '+String(m.numero).padStart(5,'0'),emissao:'Emissão: '+dataBr(hoje),emitente,blocos:[pessoa,veiculo],itens,subtotais,
  totalRotulo:aprovado?'TOTAL DA ORDEM':'TOTAL ESTIMADO DA ORDEM',total:brl(t.geral),rateio,
  nota:'Valor exclusivo dos itens discriminados.'+(temPagina2?' Condições, ressalvas e fotos na página {pag}.':''),
  pagina2:temPagina2?{ocorrencia:s.ocorrencia||'',ressalvas:s.ressalvas||'',fotos:fotos.map(f=>({path:f.arquivo_path,legenda:f.legenda||''}))}:null,
  local:[(emp.cidade||'Manaus').toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase()),emp.uf||'AM'].join('/')+', '+(()=>{const [a,mm,d]=hoje.split('-');return Number(d)+' de '+['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][Number(mm)-1]+' de '+a;})()+'.',
  assinaturas:[em||'Oficina','Ciência do locatário (sem quitação)'],rodape:'ORDEM DE ORÇAMENTO  |  '+m.placa};
}
