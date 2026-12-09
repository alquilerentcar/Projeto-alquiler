// Formatos usados nas telas (dinheiro, datas, CPF) e as contas do Financeiro.
export const brl=v=>'R$ '+(Number(v)||0).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.');
export const data=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'';
export const cpfFmt=v=>{const d=String(v).replace(/\D/g,'').slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');};
export const nascFmt=v=>{const d=String(v).replace(/\D/g,'').slice(0,8);return d.replace(/(\d{2})(\d)/,'$1/$2').replace(/(\d{2})\/(\d{2})(\d)/,'$1/$2/$3');};
// "25/03/1990" → "1990-03-25" (ou '' se a data não existe).
export function nascIso(v){const m=String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return '';const iso=`${m[3]}-${m[2]}-${m[1]}`;const d=new Date(iso+'T12:00:00Z');
 return Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==iso?'':iso;}
export const primeiroNome=n=>String(n||'').split(' ')[0].toLowerCase().replace(/^./,c=>c.toUpperCase());
export const DIAS=['dom','seg','ter','qua','qui','sex','sáb'];
export const diaSemana=d=>{const [a,m,dd]=String(d).slice(0,10).split('-');return DIAS[new Date(Date.UTC(+a,+m-1,+dd)).getUTCDay()];};
export const NOME={diaria:'Diária',caucao:'Caução',manutencao:'Manutenção',multa:'Multa',outro:'Outro'};
export const senhaValida=s=>String(s).length>=12&&/[A-Za-z]/.test(s)&&/\d/.test(s);

// Financeiro: separa o que está atrasado, o que vence hoje e os próximos 7 dias (mesma regra do app web).
export function separar(f){const hoje=String(f?.hoje||'').slice(0,10),aberto=f?.aberto||[];const falta=x=>Number(x.valor)-Number(x.recebido);const soma=l=>l.reduce((s,x)=>s+falta(x),0);
 const limite=new Date(Date.parse(hoje+'T12:00:00Z')+7*86400000).toISOString().slice(0,10);
 const atraso=aberto.filter(x=>x.vencimento<hoje),deHoje=aberto.filter(x=>x.vencimento===hoje),proximos=aberto.filter(x=>x.vencimento>hoje),semana=proximos.filter(x=>x.vencimento<=limite);
 return {hoje,atraso,deHoje,proximos,semana,falta,soma,emDia:soma(atraso)+soma(deHoje)};}
