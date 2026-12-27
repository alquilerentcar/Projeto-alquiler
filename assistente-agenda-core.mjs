// RECRUTA na Agenda: lê um relatório de frota (o que foi feito hoje, o que fica para amanhã) e grava os itens sozinho.
// Aqui fica só a parte sem tela e sem banco: limpar os itens, achar a placa certa na frota e resumir o resultado.
import {soPlaca} from './assistente-cadastros-core.mjs?v=20261216';

const TIPOS=['manutencao','revisao','registro','outro'];
const txt=v=>typeof v==='string'?v.trim():v==null?'':String(v).trim();
const tira=(v,n)=>txt(v).replace(/\s+/g,' ').slice(0,n);

// Deixa cada item no formato que a Agenda aceita. Item sem data ou sem título é descartado.
export function limparItensAgenda(lista=[],{hoje}={}){
 return (Array.isArray(lista)?lista:[]).slice(0,60).map(i=>{
  const data=txt(i?.data),hora=txt(i?.hora).padStart(5,'0'),titulo=tira(i?.titulo,200),resp=tira(i?.responsavel,60);
  return {data:/^\d{4}-\d{2}-\d{2}$/.test(data)?data:(hoje||''),hora:/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)?hora:'',
   tipo:TIPOS.includes(i?.tipo)?i.tipo:'outro',titulo,descricao:txt(i?.descricao).slice(0,2000),placa:soPlaca(i?.placa).slice(0,8),
   responsavel:resp.length>=2?resp:'',status:i?.status==='feito'?'feito':'agendado'};
 }).filter(i=>i.data&&i.titulo.length>=2);
}

const diferencas=(a,b)=>{let n=0;for(let k=0;k<a.length;k++)if(a[k]!==b[k])n++;return n;};
// Placa do relatório → placa da frota. Igual: usa. Uma letra ou número trocado e só um carro parecido: usa esse e avisa.
// Nada parecido: segue sem placa e guarda a placa original na descrição.
export function acharPlaca(placa,frota=[]){
 const p=soPlaca(placa);if(!p)return {placa:'',situacao:'sem'};
 const exata=frota.find(c=>c.placa===p);if(exata)return {placa:p,carro:exata,situacao:'ok'};
 const parecidas=frota.filter(c=>c.placa.length===p.length&&diferencas(c.placa,p)===1);
 if(parecidas.length===1)return {placa:parecidas[0].placa,carro:parecidas[0],situacao:'ajustada',original:p};
 return {placa:'',situacao:'desconhecida',original:p};
}

// Chave para não gravar de novo o mesmo item quando o relatório é colado duas vezes.
export const chaveItem=i=>[i.data,soPlaca(i.placa),txt(i.titulo).toLowerCase().replace(/\s+/g,' ')].join('|');

// Prepara os itens para gravar: acerta a placa e a empresa (a do carro; senão a empresa aberta na tela).
export function prepararItens(itens,frota,empresaAtual){
 return itens.map(i=>{
  const r=acharPlaca(i.placa,frota);let descricao=i.descricao;
  if(r.situacao==='ajustada')descricao=(descricao?descricao+' ':'')+'Placa do relatório: '+r.original+' (registrado em '+r.placa+', conferir).';
  if(r.situacao==='desconhecida')descricao=(descricao?descricao+' ':'')+'Placa do relatório: '+r.original+' (não encontrada na Frota).';
  return {...i,placa:r.placa,descricao:descricao.slice(0,2000),empresa_id:r.carro?.empresa_id||empresaAtual||null,aviso:r.situacao};
 });
}

const lista=(a)=>a.length<=1?a.join(''):a.slice(0,-1).join(', ')+' e '+a[a.length-1];
// Texto final para o chat: o que foi gravado e o que merece uma olhada. Nunca pergunta nada.
export function resumoAgenda({gravados=[],repetidos=[],erros=[]}){
 const linhas=[];
 const feitos=gravados.filter(i=>i.status==='feito').length,agendados=gravados.length-feitos;
 if(gravados.length){const partes=[];if(feitos)partes.push(feitos+(feitos===1?' feito':' feitos'));if(agendados)partes.push(agendados+(agendados===1?' agendado':' agendados'));
  linhas.push('Registrei '+gravados.length+(gravados.length===1?' item':' itens')+' na Agenda ('+partes.join(' e ')+').');}
 else linhas.push('Nada novo para registrar na Agenda.');
 if(repetidos.length)linhas.push('Já estavam na Agenda, não repeti: '+lista(repetidos.map(i=>(i.placa||'sem placa')+' ('+i.titulo+')'))+'.');
 const ajust=gravados.filter(i=>i.aviso==='ajustada'),desc=gravados.filter(i=>i.aviso==='desconhecida'),semPlaca=gravados.filter(i=>i.aviso==='sem');
 if(ajust.length)linhas.push('Placa ajustada para a mais parecida da Frota: '+lista(ajust.map(i=>i.placa))+'.');
 if(desc.length)linhas.push('Placa que não está na Frota: '+lista(desc.map(i=>i.titulo))+'.');
 if(semPlaca.length)linhas.push('Sem placa: '+lista(semPlaca.map(i=>i.titulo))+'.');
 if(erros.length)linhas.push('Não consegui gravar: '+lista(erros.map(e=>e.titulo+' ('+e.motivo+')'))+'.');
 return linhas.join('\n');
}
