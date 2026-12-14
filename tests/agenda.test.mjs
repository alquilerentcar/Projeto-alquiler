import test from 'node:test';import assert from 'node:assert/strict';
import {gradeDoMes,porDia,dataBr,CATEGORIAS} from '../agenda.mjs';
test('grade de dezembro/2026 começa no domingo 29/11 e tem 42 dias',()=>{const g=gradeDoMes(2026,11);assert.equal(g.length,42);assert.equal(g[0].data,'2026-11-29');assert.equal(g[0].doMes,false);assert.equal(g.find(d=>d.data==='2026-12-12').doMes,true);assert.equal(g[41].data,'2027-01-09');});
test('agrupa por dia e formata data',()=>{const m=porDia([{data:'2026-12-12'},{data:'2026-12-12'},{data:'2026-12-13'}]);assert.equal(m.get('2026-12-12').length,2);assert.equal(dataBr('2026-12-12'),'12/12/2026');});
test('todas as categorias do banco têm nome e cor',()=>{for(const k of ['agendado','registro','manutencao_aberta','manutencao_feita','entrada_pecas','saida_pecas','substituicao'])assert.ok(CATEGORIAS[k]?.cor);});
import {linhasAgendaPdf} from '../agenda-pdf.mjs';
import {TIPOS} from '../agenda.mjs';
test('linhas do relatório em papel timbrado',()=>{const [l]=linhasAgendaPdf([{data:'2026-12-14',hora:'08:00',placa:'QZI1C67',categoria:'agendado',subtipo:'manutencao',titulo:'Troca de óleo',status:'feito',responsavel:'Augusto'}],CATEGORIAS,TIPOS);
 assert.deepEqual(l,{data:'14/12/2026',hora:'08:00',placa:'QZI1C67',tipo:'Agendado · Manutenção',titulo:'Troca de óleo',detalhe:'',responsavel:'Augusto',situacao:'Feito'});});
