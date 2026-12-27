const test=require('node:test'),assert=require('node:assert/strict');
const core=()=>import('../dashboard-graficos-core.mjs');
const loc=(ini,fim,status='Ativa')=>({status,data_inicio:ini,data_fim:fim});
test('fechadas por dia usa o dia de Manaus e ignora canceladas',async()=>{
 const c=await core(),dias=c.intervaloDias('2026-12-01','2026-12-05');
 const l=[loc('2026-12-02T01:30:00Z',null),loc('2026-12-02T15:00:00Z',null),loc('2026-12-04T12:00:00Z',null),loc('2026-12-03T12:00:00Z',null,'Cancelada')];
 // 01:30Z de 02/12 ainda é 01/12 em Manaus (UTC-4)
 assert.deepEqual(c.fechadasPorDia(l,dias).map(p=>p.valor),[1,1,0,1,0]);
});
test('ativas por dia: ativa vale até hoje; encerrada até a data final',async()=>{
 const c=await core(),dias=c.intervaloDias('2026-12-01','2026-12-05'),hoje='2026-12-05';
 const l=[loc('2026-12-02T12:00:00Z',null),loc('2026-12-01T12:00:00Z','2026-12-03T12:00:00Z','Encerrada')];
 assert.deepEqual(c.ativasPorDia(l,dias,hoje).map(p=>p.valor),[1,2,2,1,1]);
});
test('encerradas por dia só conta data final até hoje',async()=>{
 const c=await core(),dias=c.intervaloDias('2026-12-01','2026-12-05');
 const l=[loc('2026-11-01T12:00:00Z','2026-12-03T12:00:00Z','Encerrada'),loc('2026-11-01T12:00:00Z','2027-04-28T12:00:00Z','Encerrada')];
 assert.deepEqual(c.encerradasPorDia(l,dias,'2026-12-05').map(p=>p.valor),[0,0,1,0,0]);
});
test('semanas começam na segunda e dias da semana somam o total',async()=>{
 const c=await core(),dias=c.intervaloDias('2026-12-01','2026-12-14');
 const l=[loc('2026-12-02T12:00:00Z',null),loc('2026-12-06T12:00:00Z',null),loc('2026-12-07T12:00:00Z',null)];
 assert.deepEqual(c.fechadasPorSemana(l,dias),[{dia:'2026-11-30',valor:2},{dia:'2026-12-07',valor:1},{dia:'2026-12-14',valor:0}]);
 assert.equal(c.fechadasPorDiaDaSemana(l,dias).reduce((s,p)=>s+p.valor,0),3);
 assert.equal(c.maior(c.fechadasPorDia(l,dias)).valor,1);
 assert.equal(c.maior([{dia:'a',valor:0}]),null);
});
test('média móvel de 7 dias',async()=>{
 const c=await core(),s=[1,1,1,1,1,1,8].map((valor,i)=>({dia:'d'+i,valor}));
 assert.equal(c.mediaMovel(s,7).at(-1).valor,2);
});
