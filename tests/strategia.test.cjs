// Strategia com a API simulada: só o administrador consulta, a chave nunca volta na resposta,
// lista veículos com placa e hodômetro e resume o KM do dia; chave errada vira aviso claro.
const assert=require('node:assert/strict'),http=require('node:http');
process.env.STRATEGIA_API_HASH='$2y$10$chave-secreta-teste';
const chamadas=[];const realFetch=global.fetch;let admin=true,chaveErrada=false;
global.fetch=async(url,init={})=>{url=String(url);if(url.startsWith('http://127.0.0.1'))return realFetch(url,init);chamadas.push(url);
 const ok=(j,st=200)=>new Response(JSON.stringify(j),{status:st,headers:{'content-type':'application/json'}});
 if(url.endsWith('/rpc/acesso_modulo'))return ok(true);
 if(url.endsWith('/rpc/acesso_admin_empresa'))return ok(admin);
 if(url.includes('strategiarastreamento.com.br/api/')){
  if(chaveErrada)return ok({status:0,message:'Credenciais erradas.'},401);
  assert.match(url,/user_api_hash=%242y%2410%24chave-secreta-teste/);
  if(url.includes('/get_devices'))return ok([{title:'Alquiler',items:[{id:77,name:'ONIX QZA1B23',online:'online',time:'03-12-2026 10:00:00',timestamp:1764770400,speed:0,
   sensors:[{name:'Odômetro',value:'48.215 km'},{name:'Ignição',value:'Desligada'}],device_data:{plate_number:'QZA-1B23',imei:'123456789012345',sim_number:'92999990000',total_distance:'48215.4'}}]}]);
  if(url.includes('/get_history')){assert.match(url,/device_id=77&from_date=2026-12-02&from_time=00%3A00&to_date=2026-12-02&to_time=23%3A59/);
   return ok({distance_sum:'87.4 km',move_duration:'2h 10min',stop_duration:'21h 49min',top_speed:'96 km/h',engine_hours:'2h 30min',items:[{},{},{}],status:1});}
 }
 return ok({error:'inesperado '+url},500);};
const handler=require('../server.js');
(async()=>{const srv=http.createServer(handler);await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 const h={Authorization:'Bearer jwt','x-empresa-id':'emp-1'};
 try{
  let r=await realFetch(base+'/api/strategia-teste',{headers:h});const t=await r.text();assert.equal(r.status,200,t);
  assert.ok(!t.includes('chave-secreta'),'chave não volta na resposta');assert.ok(!t.includes('123456789012345')&&!t.includes('92999990000'),'sem IMEI nem chip');
  const v=JSON.parse(t).veiculos[0];assert.equal(v.id,77);assert.equal(v.placa,'QZA1B23');assert.equal(v.sensor.km,48.215);assert.equal(v.total_distance,48215.4);assert.deepEqual(v.sensores,['Odômetro','Ignição']);
  r=await realFetch(base+'/api/strategia-teste?veiculo=77&dia=2026-12-02',{headers:h});const hj=await r.json();assert.equal(r.status,200);
  assert.equal(hj.historico.km,87.4);assert.equal(hj.historico.tempo_parado,'21h 49min');assert.equal(hj.historico.pontos,3);
  r=await realFetch(base+'/api/strategia-teste?veiculo=77;drop&dia=2026-12-02',{headers:h});assert.equal(r.status,400);
  chaveErrada=true;r=await realFetch(base+'/api/strategia-teste',{headers:h});const e=await r.json();assert.equal(r.status,502);assert.match(e.error,/chave da Strategia/);assert.ok(!JSON.stringify(e).includes('chave-secreta'));chaveErrada=false;
  admin=false;r=await realFetch(base+'/api/strategia-teste',{headers:h});assert.equal(r.status,403);
  assert.ok(!chamadas.some(u=>/add_|edit_|destroy_|delete_|send/.test(u)),'nunca altera nada na Strategia');
  delete process.env.STRATEGIA_API_HASH;admin=true;r=await realFetch(base+'/api/strategia-teste',{headers:h});assert.deepEqual(await r.json(),{ativo:false});
  console.log('PASS servidor: Strategia — só administrador, chave escondida, veículos com placa e hodômetro, KM e tempo parado do dia, só leitura.');
 }finally{srv.close();}
})().catch(e=>{console.error(e);process.exit(1);});
