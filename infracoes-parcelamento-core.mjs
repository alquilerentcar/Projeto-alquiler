// Parcelamento de infrações: as mesmas contas que o banco faz (sql/infracoes_parcelamento.sql), para mostrar a prévia antes de gravar.
export const PERIODOS={diaria:{nome:'Diária',plural:'diárias'},semanal:{nome:'Semanal',plural:'semanais'},mensal:{nome:'Mensal',plural:'mensais'}};
const data=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?new Date(s+'T00:00:00Z'):null;
const iso=d=>d.toISOString().slice(0,10);
// Soma meses sem estourar o fim do mês (31/01 + 1 mês = 28/02), como o banco faz.
export function somarMeses(s,m){const d=data(s);if(!d)return null;const dia=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+m);const ult=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(dia,ult));return iso(d);}
export function numeroParcelas(inicio,fim,per){
 const a=data(inicio),b=data(fim);if(!a||!b||b<a)return null;const dias=Math.round((b-a)/86400000);
 if(per==='diaria')return dias+1;if(per==='semanal')return Math.floor(dias/7)+1;
 if(per==='mensal'){let n=1;while(n<=731&&somarMeses(inicio,n)<=fim)n++;return n;}return null;}
export function vencimentos(inicio,n,per){return Array.from({length:n},(_,i)=>per==='mensal'?somarMeses(inicio,i):iso(new Date(data(inicio).getTime()+(per==='semanal'?i*7:i)*86400000)));}
// Em centavos, a última parcela fica com o resto.
export function dividir(total,n){const c=Math.round(total*100),base=Math.floor(c/n),resto=c%n;return Array.from({length:n},(_,i)=>(base+(i===n-1?resto:0))/100);}
const PENDENTES=['aberta','vencida','recurso'];
// A seleção só vale se todas forem pendentes e do mesmo locatário.
export function validarSelecao(itens){
 if(!itens.length)return {erro:'Marque as infrações que entram no parcelamento.'};
 if(itens.some(i=>!PENDENTES.includes(i.situacao)))return {erro:'Só entram infrações pendentes (em aberto, vencidas ou em recurso).'};
 if(itens.some(i=>!i.cliente_id))return {erro:'Defina o locatário nas infrações antes de parcelar.'};
 if(new Set(itens.map(i=>i.cliente_id)).size>1)return {erro:'As infrações marcadas são de locatários diferentes. Parcele um locatário de cada vez.'};
 if(itens.length>60)return {erro:'Marque no máximo 60 infrações por parcelamento.'};
 return {cliente_id:itens[0].cliente_id,cliente:itens[0].cliente,total:Math.round(itens.reduce((s,i)=>s+Number(i.valor)*100,0))/100};}
// Frase da prévia: "10 parcelas diárias de R$ 40,00 (última R$ 40,00), de 10/01/2026 a 19/01/2026".
export function previa(total,inicio,fim,per,fmt){
 const n=numeroParcelas(inicio,fim,per);if(n==null)return {erro:'Confira as datas: o último vencimento não pode ser antes do primeiro.'};
 if(n>730)return {erro:'Esse prazo daria '+n+' parcelas. O máximo é 730: encurte o prazo ou use semanal ou mensal.'};
 if(!(total>0))return {erro:'Informe o valor a pagar.'};if(Math.round(total*100)<n)return {erro:'Com '+n+' parcelas, cada uma ficaria abaixo de R$ 0,01.'};
 const v=dividir(total,n),br=s=>s.split('-').reverse().join('/');
 return {n,valores:v,primeira:v[0],ultima:v[n-1],texto:n+(n===1?' parcela':' parcelas '+PERIODOS[per].plural)+' de '+fmt(v[0])+(v[n-1]!==v[0]?' (a última de '+fmt(v[n-1])+')':'')+', de '+br(inicio)+' a '+br(vencimentos(inicio,n,per)[n-1])};}
