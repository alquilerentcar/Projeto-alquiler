import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth} from './auth-guard.js';
import {diaDe,intervaloDias,rotuloDia,rotuloLongo,fechadasPorDia,encerradasPorDia,ativasPorDia,mediaMovel,fechadasPorSemana,fechadasPorDiaDaSemana,maior,graficoLinha,graficoBarras} from './dashboard-graficos-core.mjs';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);
const empresa=window.alquilerContext.company.id,raiz=document.querySelector('#dash-graficos');
const no=(tag,texto,cls)=>{const e=document.createElement(tag);if(texto!=null)e.textContent=texto;if(cls)e.className=cls;return e;};
const MEIO={largura:360,altura:170},AZUL='#1d6fd8',LARANJA='#d9480f',VERDE='#17805d';
raiz.replaceChildren();
const topo=no('div',null,'dg-topo'),titulos=no('div');titulos.append(no('h2','Operação de locações'),no('p','Quando as locações foram fechadas e como a frota ficou ocupada.'));
const seletor=no('select');seletor.id='dg-periodo';seletor.setAttribute('aria-label','Período dos gráficos');
for(const [v,t] of [['30','Últimos 30 dias'],['60','Últimos 60 dias'],['90','Últimos 90 dias'],['180','Últimos 180 dias'],['0','Desde o início']]){const o=no('option',t);o.value=v;seletor.append(o);}
seletor.value='90';topo.append(titulos,seletor);
const resumo=no('div',null,'dg-resumo'),grade=no('div',null,'dg-grade-cards'),estado=no('p','Carregando gráficos…');estado.setAttribute('role','status');
raiz.append(topo,estado,resumo,grade);
let locacoes=[];
const card=(titulo,sub,conteudo,larga)=>{const c=no('article',null,'dg-card'+(larga?' dg-larga':''));const h=no('h3',titulo);c.append(h);if(sub)c.append(no('p',sub,'dg-sub'));c.append(conteudo);return c;};
const chip=(rotulo,valor,nota)=>{const c=no('div',null,'dg-chip');c.append(no('span',rotulo),no('strong',valor));if(nota)c.append(no('small',nota));return c;};
function desenhar(){
 const hoje=diaDe(new Date()),validas=locacoes.filter(l=>l.status!=='Cancelada'&&l.data_inicio&&diaDe(l.data_inicio)<=hoje);
 let de;const n=Number(seletor.value);
 if(n>0){const d=new Date(Date.now()-(n-1)*86400000);de=diaDe(d);}
 else de=validas.reduce((m,l)=>{const d=diaDe(l.data_inicio);return !m||d<m?d:m;},null)||hoje;
 const dias=intervaloDias(de,hoje);
 grade.replaceChildren();resumo.replaceChildren();
 if(!validas.length){estado.textContent='Ainda não há locações para mostrar nos gráficos.';return;}
 estado.textContent='';
 const fechadas=fechadasPorDia(validas,dias),encerradas=encerradasPorDia(locacoes,dias,hoje),ativas=ativasPorDia(locacoes,dias,hoje),semanas=fechadasPorSemana(validas,dias),semana=fechadasPorDiaDaSemana(validas,dias);
 const totalFechadas=fechadas.reduce((s,p)=>s+p.valor,0),totalEncerradas=encerradas.reduce((s,p)=>s+p.valor,0),picoDia=maior(fechadas),picoSemana=maior(semanas),picoSem=maior(semana);
 resumo.append(
  chip('Locações fechadas',String(totalFechadas),'no período'),
  chip('Ativas hoje',String(ativas.at(-1)?.valor??0),'locações valendo'),
  chip('Encerradas',String(totalEncerradas),'no período'),
  chip('Dia com mais fechamentos',picoDia?rotuloLongo(picoDia.dia):'—',picoDia?picoDia.valor+' locação(ões)':''),
  chip('Semana com mais fechamentos',picoSemana?'a partir de '+rotuloDia(picoSemana.dia):'—',picoSemana?picoSemana.valor+' locação(ões)':''),
  chip('Dia da semana de pico',picoSem?picoSem.dia:'—',picoSem?picoSem.valor+' locação(ões)':''));
 const suave=dias.length>14?mediaMovel(fechadas,7):null;
 const grafA=graficoLinha([{nome:'Fechadas',cor:AZUL,pontos:fechadas,area:true},...(suave?[{nome:'Média de 7 dias',cor:LARANJA,pontos:suave,tracejado:true}]:[])],{descricao:`Locações fechadas por dia, ${totalFechadas} no período`,unidade:' locação(ões)'});
 const legenda=no('p',null,'dg-legenda');legenda.append(no('span','● Fechadas por dia','dg-l1'));if(suave)legenda.append(no('span','┅ Média de 7 dias','dg-l2'));
 grade.append(
  card('Locações fechadas por dia','Contratos que começaram em cada dia.',(()=>{const w=no('div');w.append(grafA,legenda);return w;})(),true),
  card('Locações ativas por dia','Quantas estavam valendo (ocupação da frota).',graficoLinha([{nome:'Ativas',cor:VERDE,pontos:ativas,area:true}],{descricao:'Locações ativas por dia',unidade:' ativa(s)',...MEIO})),
  card('Encerramentos por dia','Pela data final registrada no contrato.',graficoLinha([{nome:'Encerradas',cor:LARANJA,pontos:encerradas,area:true}],{descricao:`Locações encerradas por dia, ${totalEncerradas} no período`,unidade:' encerrada(s)',...MEIO})),
  card('Fechadas por semana','Semanas com mais locações (início na segunda).',graficoLinha([{nome:'Semana',cor:AZUL,pontos:semanas,area:true}],{descricao:'Locações fechadas por semana',formato:d=>rotuloDia(d),unidade:' locação(ões)',...MEIO})),
  card('Fechadas por dia da semana','Em quais dias costuma fechar mais.',graficoBarras(semana,{descricao:'Locações fechadas por dia da semana',largura:360,altura:170})));
}
seletor.onchange=desenhar;
try{
 const {data,error}=await db.from('locacoes').select('id,status,data_inicio,data_fim').eq('empresa_id',empresa);
 if(error)throw error;locacoes=data||[];desenhar();
}catch(e){estado.textContent='Não foi possível carregar os gráficos: '+(e.message||e);}
