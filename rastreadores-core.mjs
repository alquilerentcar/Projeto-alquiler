// Regras da aba Rastreadores (sem tela): junta carro do sistema com o rastreador pela placa, diz se está andando/parado/sem sinal
// e levanta os alertas combinados com o Grupo Alquiler.
export const LIMITES={locadoParadoH:12,locadoAndandoH:13,manutencaoParadaH:48};
const placaDe=t=>String(t||'').toUpperCase().replace(/[^A-Z0-9]/g,'');

export function situacaoDoCarro(carro,periodos){
 const p=(periodos||[]).find(x=>x.carro_id===carro.id&&!x.fim);
 if(p?.tipo==='locacao')return {codigo:'locado',texto:'Locado',cliente_id:p.cliente_id||null};
 if(p?.tipo==='manutencao')return {codigo:'manutencao',texto:'Manutenção',cliente_id:null};
 const s=String(carro.situacao||'').toLowerCase();
 if(s.startsWith('locad'))return {codigo:'locado',texto:'Locado',cliente_id:null};
 if(s.startsWith('manut'))return {codigo:'manutencao',texto:'Manutenção',cliente_id:null};
 return {codigo:s?s.normalize('NFD').replace(/[̀-ͯ]/g,''):'outro',texto:carro.situacao||'—',cliente_id:null};}

export function estadoDoRastreador(v){
 if(!v)return {codigo:'sem',texto:'Sem rastreador'};
 if(String(v.online||'').toLowerCase()==='offline')return {codigo:'offline',texto:'Sem sinal'};
 if(v.andando)return {codigo:'andando',texto:'Andando'};
 return {codigo:'parado',texto:'Parado'};}

// Junta pela placa do aparelho ou pela placa escrita no nome. Aparelhos sem carro voltam em "sobra".
export function montarLinhas(carros,periodos,veiculos){
 const usados=new Set(),linhas=[];
 for(const c of carros){const p=placaDe(c.placa);
  const v=(veiculos||[]).find(x=>!usados.has(x.id)&&(placaDe(x.placa)===p||(p.length>=7&&placaDe(x.nome).includes(p))));
  if(v)usados.add(v.id);linhas.push({carro:c,veiculo:v||null,situacao:situacaoDoCarro(c,periodos),estado:estadoDoRastreador(v)});}
 for(const l of linhas)l.alertas=alertasDe(l);
 return {linhas,sobra:(veiculos||[]).filter(v=>!usados.has(v.id))};}

// Alertas que dá para ver só com a posição atual. "Andando mais de 13h" precisa do histórico do dia (vem da rotina de avisos).
export function alertasDe({situacao,veiculo,estado},lim=LIMITES){
 const out=[];if(!veiculo)return out;const h=(veiculo.parado_seg??0)/3600;
 if(situacao.codigo==='locado'&&estado.codigo==='parado'&&h>=lim.locadoParadoH)out.push({tipo:'locado_parado',texto:`Locado e parado há ${horas(h)}`,dica:'Suspeita de abandono'});
 if(situacao.codigo==='manutencao'&&estado.codigo==='parado'&&h>=lim.manutencaoParadaH)out.push({tipo:'manutencao_parada',texto:`Em manutenção e parado há ${horas(h)}`,dica:'Pode ter sido esquecido na oficina'});
 if(situacao.codigo==='locado'&&estado.codigo==='offline')out.push({tipo:'locado_sem_sinal',texto:'Locado e sem sinal do rastreador',dica:'Conferir rastreador'});
 return out;}

export function horas(h){if(h<1)return Math.round(h*60)+' min';if(h<48)return Math.floor(h)+'h'+(Math.round((h%1)*60)?String(Math.round((h%1)*60)).padStart(2,'0'):'');return Math.floor(h/24)+' dias e '+Math.floor(h%24)+'h';}
