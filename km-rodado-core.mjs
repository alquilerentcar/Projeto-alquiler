// Quanto um carro rodou entre duas datas. Usa o KM do rastreador guardado por dia; sem ele, as leituras de KM do odômetro.
import {diaDe,intervaloDias} from './dashboard-graficos-core.mjs';
const soma=(dia,n)=>new Date(Date.parse(dia+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const diasEntre=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const r1=n=>Math.round(n*10)/10;

// leituras: [{leitura_em, km}], diario: [{dia, km_rastreador}] do mesmo carro. de/ate: 'AAAA-MM-DD' (inclusive).
export function kmRodado({leituras=[],diario=[],de,ate}){
 const pedidoDias=diasEntre(de,ate)+1;
 const snaps=[...diario].map(d=>({dia:String(d.dia).slice(0,10),v:Number(d.km_rastreador)})).filter(d=>Number.isFinite(d.v)).sort((a,b)=>a.dia<b.dia?-1:1);
 // 1) rastreador: contador no fim do dia anterior ao início e no fim do último dia
 const antes=[...snaps].filter(s=>s.dia<=soma(de,-1)).pop(),primeiro=snaps.find(s=>s.dia>=de&&s.dia<=ate),fim=[...snaps].filter(s=>s.dia<=ate).pop();
 const ini=antes||primeiro;
 if(ini&&fim&&fim.dia>ini.dia&&fim.v>=ini.v){
  const km=r1(fim.v-ini.v),janelaDe=antes?de:ini.dia,janelaAte=fim.dia,dias=diasEntre(antes?soma(de,-1):ini.dia,fim.dia);
  const completo=!!antes&&fim.dia>=ate;
  return {km,metodo:'rastreador',completo,janela:{de:janelaDe,ate:janelaAte},dias,mediaDia:dias>0?r1(km/dias):null,
   estimativa:completo||!dias?null:Math.round((km/dias)*pedidoDias),aviso:completo?null:'O rastreador só tem registro diário a partir de '+ini.dia.split('-').reverse().join('/')+(fim.dia<ate?' até '+fim.dia.split('-').reverse().join('/'):'')+'. O KM mostrado cobre só esse trecho.'};
 }
 // 2) odômetro: leituras digitadas
 const ls=[...leituras].map(l=>({dia:diaDe(l.leitura_em),km:Number(l.km),em:Date.parse(l.leitura_em)})).filter(l=>l.dia&&Number.isFinite(l.km)).sort((a,b)=>a.em-b.em);
 const a=[...ls].filter(l=>l.dia<=de).pop()||ls.find(l=>l.dia>=de&&l.dia<=ate),b=[...ls].filter(l=>l.dia<=ate).pop();
 if(!a||!b||b.em<=a.em)return {km:null,metodo:null,completo:false,janela:null,dias:0,mediaDia:null,estimativa:null,aviso:ls.length<2?'Este carro ainda não tem duas leituras de KM, nem registro diário do rastreador, para calcular o período.':'Não há leituras de KM dentro do período para calcular.'};
 if(b.km<a.km)return {km:null,metodo:null,completo:false,janela:{de:a.dia,ate:b.dia},dias:diasEntre(a.dia,b.dia),mediaDia:null,estimativa:null,aviso:`As leituras de ${a.dia.split('-').reverse().join('/')} (${a.km.toLocaleString('pt-BR')} km) e ${b.dia.split('-').reverse().join('/')} (${b.km.toLocaleString('pt-BR')} km) estão incompatíveis: o KM diminuiu. Corrija a leitura errada.`};
 const km=b.km-a.km,dias=Math.max(1,diasEntre(a.dia,b.dia)),completo=a.dia===de&&b.dia===ate||(a.dia<=de&&b.dia>=ate);
 const exato=a.dia<=de&&b.dia>=ate&&a.dia===de&&b.dia===ate;
 return {km,metodo:'odometro',completo:exato,janela:{de:a.dia,ate:b.dia},dias,mediaDia:r1(km/dias),
  estimativa:exato?null:Math.round((km/dias)*pedidoDias),
  aviso:exato?null:`Pelas leituras do odômetro de ${a.dia.split('-').reverse().join('/')} a ${b.dia.split('-').reverse().join('/')} (${dias} dias). Para o período pedido, o valor é uma estimativa pela média diária.`};
}
// KM por dia (diferença entre dias seguidos do rastreador), só onde há registro de dias consecutivos.
export function kmPorDia(diario,de,ate){
 const m=new Map(diario.map(d=>[String(d.dia).slice(0,10),Number(d.km_rastreador)])),serie=[];
 for(const dia of intervaloDias(de,ate)){const hoje=m.get(dia),ontem=m.get(soma(dia,-1));if(hoje!=null&&ontem!=null&&hoje>=ontem)serie.push({dia,valor:r1(hoje-ontem)});}
 return serie;
}
