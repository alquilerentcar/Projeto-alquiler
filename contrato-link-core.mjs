// Contas e textos do link de contrato (página do locatário e lista da equipe). Os valores vêm sempre do banco.
export const reais=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ');
export const quando=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace(', ',' às '):'';
export const nomeCarro=c=>[c?.marca,c?.modelo].filter(Boolean).join(' ');
export const detalheCarro=c=>[c?.ano,c?.cor?String(c.cor).charAt(0)+String(c.cor).slice(1).toLocaleLowerCase('pt-BR'):''].filter(Boolean).join(' · ');
export const tituloOpcao=o=>Number(o.parcela)>0?'Entrada de '+reais(o.entrada):'Caução integral de '+reais(o.entrada);
// "31 parcelas diárias: 30 de R$ 65,00 e a última de R$ 50,00"
export function textoParcelas(o){
 const n=Number(o.parcelas),p=Number(o.parcela),u=Number(o.ultima);if(!(p>0)||!n)return 'Sem parcelas';
 if(n===1)return '1 parcela de '+reais(u);
 return u===p?`${n} parcelas diárias de ${reais(p)}`:`${n} parcelas diárias: ${n-1} de ${reais(p)} e a última de ${reais(u)}`;}
export const porDia=(diaria,o)=>Number(diaria)+Number(o.parcela||0);
export function resumo(diaria,caucao,o,prazo){
 const linhas=[['Diária',reais(diaria)],['Caução',reais(caucao)],[Number(o.parcela)>0?'Entrada para retirar o carro':'Pagamento para retirar o carro',reais(o.entrada)]];
 if(Number(o.parcela)>0)linhas.push(['Restante da caução',textoParcelas(o)],['Você paga por dia',`${reais(porDia(diaria,o))} enquanto houver parcela da caução; depois, ${reais(diaria)}`]);
 else linhas.push(['Você paga por dia',reais(diaria)]);
 if(prazo)linhas.push(['Tempo de contrato',prazo+(Number(prazo)===1?' dia':' dias')]);
 return linhas;}
