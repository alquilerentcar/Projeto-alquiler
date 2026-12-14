import test from 'node:test';import assert from 'node:assert/strict';
import {buscarPecasPorNome,NATUREZAS_SAIDA} from '../oficina-core.mjs';
const P=[{id:1,descricao:'Pastilha de freio dianteira Onix',marca:'Cobreq',saldo:0,unidade:'JG'},{id:2,descricao:'Pastilha de Freio Ranger',marca:'Bosch',saldo:3,unidade:'JG'},{id:3,descricao:'Óleo 5W30',marca:'Mobil',saldo:10,codigo_barras:'7891234567890'},{id:4,descricao:'Filtro de óleo',saldo:2,arquivado_em:'2026-01-01'}];
test('acha pelo nome sem acento e sem maiúscula, com estoque primeiro',()=>{assert.deepEqual(buscarPecasPorNome(P,'pastilha FREIO').map(p=>p.id),[2,1]);assert.deepEqual(buscarPecasPorNome(P,'oleo').map(p=>p.id),[3]);});
test('todas as palavras precisam aparecer; marca e código contam',()=>{assert.deepEqual(buscarPecasPorNome(P,'pastilha onix').map(p=>p.id),[1]);assert.deepEqual(buscarPecasPorNome(P,'bosch').map(p=>p.id),[2]);assert.deepEqual(buscarPecasPorNome(P,'78912345').map(p=>p.id),[3]);});
test('texto curto ou vazio não busca',()=>{assert.deepEqual(buscarPecasPorNome(P,'p'),[]);assert.deepEqual(buscarPecasPorNome(P,'  '),[]);});
test('uso e consumo entre os tipos da retirada',()=>{assert.ok(NATUREZAS_SAIDA.some(([k])=>k==='uso_consumo'));});
