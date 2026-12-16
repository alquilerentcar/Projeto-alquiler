import test from 'node:test';import assert from 'node:assert/strict';import {lerValor,partes,filtrar,soma} from '../infracoes.mjs';
test('lê valores em reais',()=>{assert.equal(lerValor('R$ 2.934,70'),2934.7);assert.equal(lerValor('293.47'),293.47);assert.equal(lerValor('195'),195);for(const x of ['','abc','0','1,234','-5'])assert.equal(lerValor(x),null);});
test('mostra a hora de Manaus',()=>assert.deepEqual(partes('2026-01-11T03:30:00Z'),{data:'2026-01-10',hora:'23:30'}));
test('filtra e soma',()=>{const l=[{placa:'AAA1A11',cliente_id:'1',cliente:'João',situacao:'aberta',valor:'130.16'},{placa:'BBB1B11',cliente_id:null,situacao:'vencida',valor:'293.47'},{placa:'AAA1A11',cliente_id:'1',cliente:'João',situacao:'paga',valor:'195.23'}];
 assert.equal(filtrar(l,{situacao:'pendentes'}).length,2);assert.equal(filtrar(l,{locatario:'-'}).length,1);assert.equal(filtrar(l,{busca:'joao'}).length,2);assert.equal(soma(l),618.86);});
