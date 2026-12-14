import test from 'node:test';import assert from 'node:assert/strict';
import {normalizarVeiculo,carroPayload,camposVazios,totalItens,acharServico,avisoTotal,limparItens} from '../assistente-cadastros-core.mjs';
test('CRLV vira carro no formato da Frota',()=>{
 const v=normalizarVeiculo({placa:'qzj-2a01',marca:'CHEV/ONIX 10MT LT1',modelo:'',ano_fabricacao:'2022',ano_modelo:'2023',cor:'Branca',renavam:'01340103068',chassi:'9BG EB48A0PG227379',motor:'LIJ 223084716',proprietario_documento:'019.932.292-99',exercicio:'2026'});
 assert.equal(v.placa,'QZJ2A01');assert.equal(v.marca,'CHEVROLET');assert.equal(v.modelo,'ONIX 10MT LT1');assert.equal(v.chassi,'9BGEB48A0PG227379');assert.equal(v.proprietario_documento,'01993229299');
 const p=carroPayload(v,{responsavel_adm:'Marcos Paulo',valor_diaria:'',caucao:''});
 assert.equal(p.ano,2023);assert.equal(p.situacao,'Disponível');assert.equal(p.valor_diaria,null);assert.match(p.observacoes,/Fabricação\/modelo 2022\/2023/);assert.match(p.observacoes,/Motor LIJ223084716/);
 assert.equal(normalizarVeiculo({marca:'VOLKSWAGEN',modelo:'VW/GOL 1.0L MC4'}).marca,'VW');
 assert.throws(()=>carroPayload({placa:'AB1'},{}),/placa/);
});
test('carro existente: só completa o vazio',()=>{
 assert.deepEqual(camposVazios({cor:'PRETA',renavam:null,chassi:''},{placa:'X',situacao:'Disponível',cor:'BRANCA',renavam:'123',chassi:'ABC'}),{renavam:'123',chassi:'ABC'});
});
test('orçamento do Gol G4: soma, catálogo e aviso do total errado',()=>{
 const itens=[{descricao:'TROCA DE OLEO - óleo 5W30 sintético',quantidade:3.5,valor_unitario:45,tipo:'servico'},{descricao:'Remoção do cárter e remontagem',quantidade:1,valor_unitario:250},{descricao:'Limpeza e descontaminação do pescador',quantidade:1,valor_unitario:150},{descricao:'  ',quantidade:1,valor_unitario:9}];
 assert.equal(limparItens(itens).length,3);assert.equal(totalItens(itens),557.5);
 const cat=[{id:'a',descricao:'TROCA DE OLEO',ativo:true},{id:'b',descricao:'LIMPEZA DE BICO',ativo:true}];
 assert.equal(acharServico(itens[0].descricao,cat)?.id,'a');assert.equal(acharServico('Troca de óleo do motor',cat)?.id,'a');assert.equal(acharServico(itens[2].descricao,cat),null);
 assert.match(avisoTotal(itens,557),/557,50/);assert.equal(avisoTotal(itens,557.5),'');assert.equal(avisoTotal(itens,null),'');
});
