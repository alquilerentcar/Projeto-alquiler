const test=require('node:test'),assert=require('node:assert/strict');
const core=()=>import('../km-rodado-core.mjs');
const L=(dia,km)=>({leitura_em:dia+'T16:00:00Z',km});
test('rastreador completo: contador do fim do dia anterior ao fim do último dia',async()=>{
 const {kmRodado}=await core();
 const d=[{dia:'2026-11-09',km_rastreador:1000},{dia:'2026-12-10',km_rastreador:3500.5}];
 const r=kmRodado({diario:d,de:'2026-11-10',ate:'2026-12-10'});
 assert.equal(r.km,2500.5);assert.equal(r.metodo,'rastreador');assert.equal(r.completo,true);assert.equal(r.dias,31);
});
test('rastreador começou depois do início pedido: mostra só o trecho e estima o resto',async()=>{
 const {kmRodado}=await core();
 const r=kmRodado({diario:[{dia:'2026-12-20',km_rastreador:100},{dia:'2026-12-27',km_rastreador:800}],de:'2026-11-27',ate:'2026-12-27'});
 assert.equal(r.km,700);assert.equal(r.completo,false);assert.equal(r.estimativa,3100);assert.match(r.aviso,/20\/12\/2026/);
});
test('sem rastreador: usa duas leituras do odômetro e estima o período pedido',async()=>{
 const {kmRodado}=await core();
 const r=kmRodado({leituras:[L('2026-10-10',81554),L('2026-12-27',98036)],de:'2026-11-01',ate:'2026-12-27'});
 assert.equal(r.metodo,'odometro');assert.equal(r.km,16482);assert.equal(r.dias,78);assert.equal(r.mediaDia,211.3);assert.equal(r.completo,false);assert.equal(r.estimativa,Math.round(16482/78*57));
});
test('odômetro exato nas duas datas não é estimativa',async()=>{
 const {kmRodado}=await core();
 const r=kmRodado({leituras:[L('2026-10-10',1000),L('2026-12-27',5000)],de:'2026-10-10',ate:'2026-12-27'});
 assert.equal(r.km,4000);assert.equal(r.completo,true);assert.equal(r.estimativa,null);assert.equal(r.aviso,null);
});
test('leituras incompatíveis e carro sem leituras',async()=>{
 const {kmRodado}=await core();
 const r=kmRodado({leituras:[L('2026-10-10',164452),L('2026-12-26',115436)],de:'2026-10-10',ate:'2026-12-27'});
 assert.equal(r.km,null);assert.match(r.aviso,/incompatíveis/);
 assert.match(kmRodado({leituras:[L('2026-12-26',1)],de:'2026-12-01',ate:'2026-12-27'}).aviso,/duas leituras/);
});
test('km por dia só entre dias seguidos',async()=>{
 const {kmPorDia}=await core();
 const s=kmPorDia([{dia:'2026-12-01',km_rastreador:10},{dia:'2026-12-02',km_rastreador:60},{dia:'2026-12-04',km_rastreador:90}],'2026-12-01','2026-12-04');
 assert.deepEqual(s,[{dia:'2026-12-02',valor:50}]);
});
