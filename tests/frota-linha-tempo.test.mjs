// Linha do tempo do veículo com o caso real do TSM1D73: lista única por data, locação cortada nas trocas,
// locação ativa "em andamento" (fim previsto não vira devolução), troca sem locação no carro vira período próprio.
import assert from 'node:assert/strict';
import {montarUsos,textoTroca} from '../frota-linha-tempo.mjs';
const T='tsm',Q='qzz',G='gol';const nomes={david:'DAVID',augusto:'AUGUSTO',elivan:'ELIVAN',thiago:'THIAGO'};
const troca=(id,cli,ant,pos,quando,tipo,motivo,pa,pp)=>({id,cliente_id:cli,anterior_id:ant,posterior_id:pos,data_troca:quando,valores:{tipo_substituicao:tipo,motivo_alteracao:motivo},snapshot:{cliente:{nome_completo:nomes[cli]},anterior:{placa:pa},posterior:{placa:pp}}});
const usos=montarUsos({carro:T,nome:id=>nomes[id]||'Cliente não identificado',
 locacoes:[{id:'l1',carro_id:T,cliente_id:'david',data_inicio:'2026-12-05T12:52:00Z',data_fim:'2027-06-03T12:52:00Z',status:'Ativa'},
  {id:'l2',carro_id:T,cliente_id:'augusto',data_inicio:'2026-10-26T21:06:00Z',data_fim:'2026-10-29T13:04:00Z',status:'Encerrada'}],
 trocas:[troca('s1','elivan',G,T,'2026-11-03T16:03:00Z','temporaria','revisão no gol','QZY6G45','TSM1D73'),
  troca('s2','elivan',T,Q,'2026-12-03T20:31:00Z','permanente','Veículo substituído por falta de pagamento','TSM1D73','QZZ7H18'),
  troca('s3','david',Q,T,'2026-12-05T23:28:00Z','temporaria','o anterior vai para manutenção','QZZ7H18','TSM1D73')],
 encerradas:[{id:'e1',origem:'levantamento',fim:'2026-10-23T20:00:00Z',motivo:'Não pagamento',situacao_posterior:'Disponível',snapshot:{responsavel:'THIAGO',cliente_id:null,inicio:null}}]});
const resumo=usos.map(u=>[u.nome,u.inicio&&new Date(u.inicio).toISOString(),u.fim&&new Date(u.fim).toISOString()]);
assert.deepEqual(resumo,[
 ['DAVID','2026-12-05T23:28:00.000Z',null],
 ['ELIVAN','2026-11-03T16:03:00.000Z','2026-12-03T20:31:00.000Z'],
 ['AUGUSTO','2026-10-26T21:06:00.000Z','2026-10-29T13:04:00.000Z'],
 ['THIAGO',null,'2026-10-23T20:00:00.000Z']],JSON.stringify(resumo));
const david=usos[0];assert.equal(david.previsao,Date.parse('2027-06-03T12:52:00Z'),'fim do contrato só como previsão');assert.equal(david.entrada.id,'s3');assert.equal(david.saida,null);
assert.equal(textoTroca(david.entrada),'troca temporária QZZ7H18 → TSM1D73 · o anterior vai para manutenção');
assert.equal(usos[1].entrada.id,'s1');assert.equal(usos[1].saida.id,'s2');
// Troca temporária de ida e volta dentro da mesma locação: dois pedaços no carro original.
const ida=montarUsos({carro:'A',nome:x=>x,locacoes:[{id:'l',carro_id:'A',cliente_id:'c',data_inicio:'2026-01-01T12:00:00Z',status:'Ativa'}],
 trocas:[troca('t1','c','A','B','2026-01-05T12:00:00Z','temporaria','revisão','AAA','BBB'),troca('t2','c','B','A','2026-01-08T12:00:00Z','temporaria','volta','BBB','AAA')]});
assert.deepEqual(ida.map(u=>[new Date(u.inicio).toISOString().slice(0,10),u.fim&&new Date(u.fim).toISOString().slice(0,10)]),[['2026-01-08',null],['2026-01-01','2026-01-05']]);
// Entrou por troca e não tem saída registrada nem locação no carro.
const sem=montarUsos({carro:'B',nome:x=>x,trocas:[troca('t3','c','A','B','2026-02-01T12:00:00Z','permanente','x','AAA','BBB')]});
assert.equal(sem.length,1);assert.equal(sem[0].semSaida,true);
console.log('PASS linha do tempo do veículo: ordem por data, locação cortada nas trocas, previsão, troca de ida e volta.');
