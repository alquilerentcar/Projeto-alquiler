import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth} from './auth-guard.js';
import {diaDe,rotuloDia,graficoLinha} from './dashboard-graficos-core.mjs';
import {kmRodado,kmPorDia} from './km-rodado-core.mjs';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);
const empresa=window.alquilerContext.company.id,raiz=document.querySelector('#dash-km');
const no=(tag,texto,cls)=>{const e=document.createElement(tag);if(texto!=null)e.textContent=texto;if(cls)e.className=cls;return e;};
const br=dia=>dia.split('-').reverse().join('/'),km=n=>Math.round(n).toLocaleString('pt-BR')+' km';
const hoje=diaDe(new Date()),soma=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
raiz.replaceChildren();
const topo=no('div',null,'dg-topo'),t=no('div');t.append(no('h2','KM rodado por carro'),no('p','Escolha o carro e o período, de qualquer tamanho.'));topo.append(t);
const form=no('div',null,'dk-form'),sel=no('select'),de=no('input'),ate=no('input');
sel.id='dk-carro';sel.setAttribute('aria-label','Carro');de.type=ate.type='date';de.id='dk-de';ate.id='dk-ate';de.setAttribute('aria-label','Data inicial');ate.setAttribute('aria-label','Data final');
de.value=soma(hoje,-34);ate.value=hoje;ate.max=hoje;
const rotulo=(txt,campo)=>{const l=no('label');l.append(no('span',txt),campo);return l;};
form.append(rotulo('Carro',sel),rotulo('De',de),rotulo('Até',ate));
const saida=no('div',null,'dk-saida');saida.setAttribute('role','status');
raiz.append(topo,form,saida);
let leituras=[];
async function calcular(){
 saida.replaceChildren();
 if(!sel.value){saida.append(no('p','Escolha um carro.'));return;}
 if(!de.value||!ate.value||de.value>ate.value){saida.append(no('p','Confira as datas: a inicial deve ser antes da final.','dk-aviso'));return;}
 saida.append(no('p','Calculando…'));
 const {data,error}=await db.from('frota_km_diario').select('dia,km_rastreador').eq('empresa_id',empresa).eq('carro_id',sel.value);
 if(error){saida.replaceChildren(no('p','Não foi possível consultar o rastreador: '+error.message,'dk-aviso'));return;}
 const diario=data||[],r=kmRodado({leituras:leituras.filter(l=>l.carro_id===sel.value),diario,de:de.value,ate:ate.value});
 saida.replaceChildren();
 const dias=Math.round((Date.parse(ate.value+'T12:00:00Z')-Date.parse(de.value+'T12:00:00Z'))/86400000)+1;
 const grande=no('div',null,'dk-grande');
 if(r.km==null){grande.append(no('strong','Sem dados suficientes'));}
 else if(r.completo){grande.append(no('strong',km(r.km)),no('span',`de ${br(de.value)} a ${br(ate.value)} · ${dias} dias`));}
 else if(r.metodo==='rastreador'||r.estimativa==null){grande.append(no('strong',km(r.km)),no('span',`de ${br(r.janela.de)} a ${br(r.janela.ate)} · ${r.dias} dias`));}
 else{grande.append(no('strong','≈ '+km(r.estimativa)),no('span',`estimativa para ${br(de.value)} a ${br(ate.value)} · ${dias} dias`));}
 saida.append(grande);
 const detalhes=[];
 if(r.mediaDia!=null)detalhes.push('Média: '+Math.round(r.mediaDia).toLocaleString('pt-BR')+' km por dia');
 if(r.metodo)detalhes.push(r.metodo==='rastreador'?'Fonte: rastreador (registro diário)':'Fonte: leituras de KM do odômetro');
 if(!r.completo&&r.metodo&&r.estimativa!=null)detalhes.push(`Medido: ${km(r.km)} entre ${br(r.janela.de)} e ${br(r.janela.ate)}`);
 if(detalhes.length)saida.append(no('p',detalhes.join(' · '),'dk-detalhe'));
 if(r.aviso)saida.append(no('p',r.aviso,'dk-aviso'));
 const serie=kmPorDia(diario,de.value,ate.value);
 if(serie.length>=3){const c=no('div',null,'dk-grafico');c.append(no('h3','KM por dia'),graficoLinha([{nome:'KM por dia',cor:'#1d6fd8',pontos:serie,area:true}],{descricao:'KM rodado por dia',unidade:' km'}));saida.append(c);}
}
for(const e of [sel,de,ate])e.onchange=calcular;
try{
 const [c,l]=await Promise.all([db.from('carros').select('id,placa,modelo').eq('empresa_id',empresa),db.from('frota_km').select('carro_id,leitura_em,km').eq('empresa_id',empresa)]);
 if(c.error)throw c.error;if(l.error)throw l.error;
 leituras=l.data||[];
 const ordem=(c.data||[]).sort((a,b)=>String(a.placa).localeCompare(String(b.placa)));
 const vazio=no('option','Escolha o carro…');vazio.value='';sel.append(vazio);
 for(const x of ordem){const o=no('option',`${x.placa} · ${x.modelo||''}`.trim());o.value=x.id;sel.append(o);}
 saida.append(no('p','Escolha um carro para ver quanto ele rodou.'));
}catch(e){saida.replaceChildren(no('p','Não foi possível carregar os carros: '+(e.message||e),'dk-aviso'));}
