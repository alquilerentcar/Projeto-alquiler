import test from 'node:test';import assert from 'node:assert/strict';
import {limparItensAgenda,acharPlaca,prepararItens,chaveItem,resumoAgenda} from '../assistente-agenda-core.mjs';
import {registrarAgenda} from '../assistente-cadastros.mjs';
const frota=[{placa:'PHW0B78',empresa_id:'E1'},{placa:'QZZ7H18',empresa_id:'E1'},{placa:'QZS8C37',empresa_id:'E2'},{placa:'QZS2H94',empresa_id:'E1'},{placa:'QZS2H84',empresa_id:'E1'}];

test('limpa itens: sem título é descartado, tipo e status inválidos viram padrão, placa sem hífen',()=>{
 const r=limparItensAgenda([{data:'2026-12-28',tipo:'xx',titulo:'Levar para o Neto',placa:'phs-1b59',status:'feito?'},{data:'2026-12-28',titulo:'a'},{titulo:'Sem data',tipo:'outro',status:'agendado'}],{hoje:'2026-12-27'});
 assert.equal(r.length,2);assert.deepEqual([r[0].tipo,r[0].status,r[0].placa],['outro','agendado','PHS1B59']);assert.equal(r[1].data,'2026-12-27');
});
test('placa: igual usa; uma letra trocada e único parecido ajusta; ambígua ou estranha fica sem placa',()=>{
 assert.equal(acharPlaca('QZZ7H18',frota).situacao,'ok');
 const a=acharPlaca('PHW0B79',frota);assert.deepEqual([a.placa,a.situacao,a.original],['PHW0B78','ajustada','PHW0B79']);
 assert.equal(acharPlaca('QZS2H04',frota).situacao,'desconhecida','QZS2H94 e QZS2H84 diferem em 1: ambígua não chuta');
 assert.equal(acharPlaca('ZZZ9Z99',frota).placa,'');assert.equal(acharPlaca('',frota).situacao,'sem');
});
test('empresa do item é a do carro; placa ajustada e desconhecida deixam rastro na descrição',()=>{
 const p=prepararItens(limparItensAgenda([{data:'2026-12-29',tipo:'manutencao',titulo:'GNV',placa:'PHW0B79',status:'agendado',descricao:'Falhando'},{data:'2026-12-29',tipo:'manutencao',titulo:'Carpete',placa:'QZS8C37',status:'agendado'},{data:'2026-12-28',tipo:'outro',titulo:'Cronos',status:'agendado'},{data:'2026-12-28',tipo:'outro',titulo:'Xis',placa:'ZZZ9Z99',status:'agendado'}]),frota,'E9');
 assert.equal(p[0].empresa_id,'E1');assert.match(p[0].descricao,/PHW0B79.*PHW0B78/);assert.equal(p[1].empresa_id,'E2');assert.equal(p[2].empresa_id,'E9');assert.match(p[3].descricao,/não encontrada/);
});
test('resumo: conta feitos e agendados e lista o que merece olhar, sem perguntar',()=>{
 const t=resumoAgenda({gravados:[{status:'feito',aviso:'ok'},{status:'agendado',aviso:'ajustada',placa:'PHW0B78'},{status:'agendado',aviso:'sem',titulo:'Cronos'}],repetidos:[{placa:'X',titulo:'y'}],erros:[]});
 assert.match(t,/Registrei 3 itens.*1 feito e 2 agendados/);assert.match(t,/PHW0B78/);assert.match(t,/Sem placa: Cronos/);assert.doesNotMatch(t,/\?/);
});

// banco de mentira: guarda o que o RECRUTA mandar gravar
function bancoFalso({existentes=[]}={}){
 const salvos=[],status=[];let n=0;
 return {salvos,status,
  from:t=>({select:()=>({range:async()=>({data:frota})})}),
  rpc:async(nome,args)=>{
   if(nome==='agenda_eventos')return {data:{eventos:existentes}};
   if(nome==='agenda_salvar'){const row={id:'id'+(++n),...args.p_dados};salvos.push(row);return {data:row};}
   if(nome==='agenda_status'){status.push(args);return {data:{}};}
   return {error:{message:'rpc?'}};},
  auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}})}};
}
test('RECRUTA grava o relatório sozinho: feitos viram feito, repetido não duplica, resumo no chat',async()=>{
 const db=bancoFalso({existentes:[{item_id:'a',data:'2026-12-28',placa:'QZZ7H18',titulo:'Levar para a WDG',status:'agendado'}]});const msgs=[];
 await registrarAgenda({action:{tipo:'agenda',itens:[
  {data:'2026-12-28',tipo:'outro',titulo:'Levar para a WDG',placa:'QZZ7H18',status:'agendado'},
  {data:'2026-12-28',tipo:'outro',titulo:'Fiat Cronos: acompanhar pintura',status:'agendado'},
  {data:'2026-12-29',tipo:'manutencao',titulo:'GNV falhando',placa:'PHW0B79',status:'agendado'},
  {data:'2026-12-27',tipo:'manutencao',titulo:'Troca de óleo realizada',placa:'QZS2H94',status:'feito'}]},
  db,context:{company:{id:'E1'}},notify:m=>msgs.push(m),userId:'u1'});
 assert.equal(db.salvos.length,3,'o repetido ficou de fora');
 assert.equal(db.status.length,1);assert.equal(db.status[0].p_status,'feito');assert.equal(db.status[0].p_id,db.salvos.find(s=>/óleo/.test(s.titulo)).id);
 assert.equal(db.salvos.find(s=>/GNV/.test(s.titulo)).placa,'PHW0B78');
 assert.equal(msgs.length,1);assert.match(msgs[0],/Registrei 3 itens/);assert.match(msgs[0],/Já estavam na Agenda/);
});
test('sessão de outra conta: não grava nada',async()=>{
 const db=bancoFalso();await assert.rejects(()=>registrarAgenda({action:{tipo:'agenda',itens:[{data:'2026-12-28',tipo:'outro',titulo:'Teste',status:'agendado'}]},db,context:{company:{id:'E1'}},notify(){},userId:'outra'}),/conta mudou/);assert.equal(db.salvos.length,0);
});
