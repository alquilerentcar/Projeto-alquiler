// Rotina de hora em hora da troca por KM: base pelo trajeto, KM de agora, aviso "perto"/"passou" e e-mail só do que é novo.
const assert=require('node:assert/strict');const {rodar,situacao}=require('../trocas-km.cjs');
(async()=>{
 // situacao: base da troca, ou leitura de KM mais nova com base.
 assert.equal(situacao({feita_em:'2026-12-01T00:00:00Z',km:100000,km_rastreador:5000,intervalo_km:5000},null,9700).nivel,'atencao');
 assert.equal(situacao({feita_em:'2026-12-01T00:00:00Z',km:100000,km_rastreador:5000,intervalo_km:5000},null,10100).nivel,'urgente');
 assert.equal(situacao({feita_em:'2026-12-01T00:00:00Z',km:100000,km_rastreador:5000,intervalo_km:5000},null,6000).nivel,null);
 assert.equal(situacao({feita_em:'2026-12-01T00:00:00Z',km:100000,km_rastreador:null,intervalo_km:5000},{km:104000,km_rastreador:8000,em:'2026-12-05T00:00:00Z'},8800).faltam,200);
 assert.equal(situacao({feita_em:'2026-12-01T00:00:00Z',km:100000,km_rastreador:null,intervalo_km:5000},null,8800),null);

 const agora=new Date('2026-12-09T20:00:00Z'),feita='2026-12-07T15:10:00+00:00';
 const chamadas=[];let sino=null;
 global.fetch=async(url,init={})=>{const u=String(url),body=init.body?JSON.parse(init.body):null;chamadas.push([u.split('/rest/v1/')[1],body]);
  const ok=d=>({ok:true,json:async()=>d});
  if(u.includes('rpc/trocas_km_dados_servico'))return ok({carros:[{id:'polo',placa:'TSB7D85',modelo:'POLO',empresa_id:'e1'}],
   trocas:[{empresa_id:'e1',carro_id:'polo',item:'Óleo do motor',feita_em:feita,km:125401,km_rastreador:null,intervalo_km:5000},
           {empresa_id:'e1',carro_id:'polo',item:'Pastilha de freio',feita_em:feita,km:125401,km_rastreador:null,intervalo_km:20000}],
   ultimas:[{carro_id:'polo',leitura_em:feita,km:125401,km_rastreador:null}],ancoras:[]});
  if(u.includes('rpc/trocas_km_base_servico'))return ok(2);
  if(u.includes('rpc/km_diario_gravar_servico'))return ok(body.p_itens.length);
  if(u.includes('rpc/trocas_avisos_sincronizar')){sino=body;return ok(body.p_itens);}
  if(u.includes('empresas?'))return ok([{id:'e1',nome_fantasia:'ALQUILER',email:'frota@exemplo.test'}]);
  if(u.includes('rastreador_config?'))return ok([]);
  throw new Error('inesperado '+u);};
 const pedidos=[];const enviados=[];
 const strategia={configurado:()=>true,veiculos:async()=>[{id:77,nome:'POLO TSB7D85',placa:'TSB7D85',sensor:{nome:'Hodômetro',km:60000}}],
  trajeto:async(id,de,ate)=>{pedidos.push([id,de,ate]);return {km:4700};}};
 const email={configurado:()=>true,emailValido:e=>/@/.test(e||''),enviar:async m=>enviados.push(m)};
 const r=await rodar({supabaseUrl:'https://db.test',serviceKey:'k',strategia,email,agora});
 // Trajeto desde a troca no fuso de Manaus; base = 60.000 − 4.700 = 55.300, uma vez para o horário.
 assert.deepEqual(pedidos,[[77,'2026-12-07 11:10','2026-12-09 16:00']]);
 assert.deepEqual(chamadas.find(c=>c[0]==='rpc/trocas_km_base_servico')[1],{p_carro:'polo',p_em:feita,p_km_rastreador:55300});
 // KM agora = 125.401 + 4.700 = 130.101: óleo (troca em 130.401) faltam 300 → perto; pastilha ok.
 assert.equal(sino.p_itens.length,1);assert.equal(sino.p_itens[0].nivel,'atencao');assert.match(sino.p_itens[0].titulo,/TSB7D85 · Óleo do motor: faltam 300 km/);
 assert.match(sino.p_itens[0].mensagem,/Agora ≈ 130\.101 km · troca em 130\.401 km/);
 assert.equal(enviados.length,1);assert.equal(enviados[0].para,'frota@exemplo.test');assert.match(enviados[0].assunto,/TSB7D85 óleo do motor/);
 assert.deepEqual({avisos:r.avisos,emails:r.emails,bases:r.bases},{avisos:1,emails:1,bases:1});
 console.log('ok: rotina de troca por KM (base pelo trajeto, aviso e e-mail)');
})().catch(e=>{console.error(e);process.exit(1)});
