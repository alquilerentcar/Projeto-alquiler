import test from 'node:test';import assert from 'node:assert/strict';
import {numeroParcelas,vencimentos,dividir,validarSelecao,previa,somarMeses} from '../infracoes-parcelamento-core.mjs';
const brl=n=>'R$ '+n.toFixed(2).replace('.',',');
test('número de parcelas pelo prazo, igual ao banco',()=>{
 assert.equal(numeroParcelas('2026-01-10','2026-01-19','diaria'),10);assert.equal(numeroParcelas('2026-01-10','2026-01-10','diaria'),1);
 assert.equal(numeroParcelas('2026-01-10','2026-02-07','semanal'),5);assert.equal(numeroParcelas('2026-01-31','2026-04-30','mensal'),4);assert.equal(numeroParcelas('2026-01-10','2026-01-09','diaria'),null);
});
test('vencimentos: mensal não estoura o fim do mês',()=>{
 assert.equal(somarMeses('2026-01-31',1),'2026-02-28');assert.deepEqual(vencimentos('2026-01-31',4,'mensal'),['2026-01-31','2026-02-28','2026-03-31','2026-04-30']);
 assert.deepEqual(vencimentos('2026-01-10',3,'semanal'),['2026-01-10','2026-01-17','2026-01-24']);assert.deepEqual(vencimentos('2026-12-30',3,'diaria'),['2026-12-30','2026-12-31','2027-01-01']);
});
test('divisão em centavos: o resto vai na última e a soma fecha',()=>{
 assert.deepEqual(dividir(100,3),[33.33,33.33,33.34]);assert.equal(Math.round(dividir(423.63,7).reduce((s,v)=>s+v,0)*100),42363);assert.deepEqual(dividir(400,10).every(v=>v===40),true);
});
test('seleção: só pendentes, com locatário e do mesmo locatário',()=>{
 const a={cliente_id:'1',cliente:'Ana',valor:293.47,situacao:'aberta'},b={cliente_id:'1',cliente:'Ana',valor:130.16,situacao:'vencida'};
 const ok=validarSelecao([a,b]);assert.equal(ok.total,423.63);assert.equal(ok.cliente,'Ana');
 assert.match(validarSelecao([]).erro,/Marque/);assert.match(validarSelecao([a,{...b,situacao:'paga'}]).erro,/pendentes/);assert.match(validarSelecao([a,{...b,cliente_id:null}]).erro,/Defina o locatário/);assert.match(validarSelecao([a,{...b,cliente_id:'2'}]).erro,/diferentes/);
});
test('prévia fala o que vai acontecer ou o que está errado',()=>{
 assert.equal(previa(400,'2026-01-10','2026-01-19','diaria',brl).texto,'10 parcelas diárias de R$ 40,00, de 10/01/2026 a 19/01/2026');
 assert.match(previa(100,'2026-02-01','2026-02-15','semanal',brl).texto,/3 parcelas semanais de R\$ 33,33 \(a última de R\$ 33,34\), de 01\/02\/2026 a 15\/02\/2026/);
 assert.match(previa(400,'2026-01-10','2026-01-09','diaria',brl).erro,/não pode ser antes/);assert.match(previa(400,'2026-01-10','2029-01-10','diaria',brl).erro,/máximo é 730/);assert.match(previa(0.05,'2026-01-10','2026-01-19','diaria',brl).erro,/abaixo de R\$ 0,01/);assert.match(previa(0,'2026-01-10','2026-01-19','diaria',brl).erro,/valor a pagar/);
 assert.match(previa(50,'2026-01-10','2026-01-10','diaria',brl).texto,/^1 parcela de/);
});
