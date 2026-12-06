// Rastreadores: rota do servidor (quem tem o módulo Locação; posição, parado há quanto tempo, trajeto com paradas; só leitura)
// e as regras de alerta (locado parado 12h+, manutenção parada 48h+, locado sem sinal).
const assert=require('node:assert/strict'),http=require('node:http');
process.env.STRATEGIA_API_HASH='$2y$10$chave-secreta-teste';
const chamadas=[];const realFetch=global.fetch;let modulo=true;
global.fetch=async(url,init={})=>{url=String(url);if(url.startsWith('http://127.0.0.1'))return realFetch(url,init);chamadas.push(url);
 const ok=(j,st=200)=>new Response(JSON.stringify(j),{status:st,headers:{'content-type':'application/json'}});
 if(url.endsWith('/rpc/acesso_modulo'))return ok(modulo);
 if(url.includes('/get_devices'))return ok([{title:'Alquiler',items:[
  {id:77,name:'TERA QZA1B23',online:'online',time:'06-12-2026 10:00:00',lat:'-3.0901',lng:'-60.0201',speed:0,course:90,stop_duration:'14h 20min',
   sensors:[{name:'Ignição',value:'Desligada'},{name:'Odômetro',value:'5.010 km'}],device_data:{plate_number:'QZA-1B23',imei:'123456789012345'}},
  {id:78,name:'GOL ABC1D23',online:'online',lat:-3.1,lng:-60.01,speed:62,stop_duration:'0min',sensors:[{name:'Ignição',value:'Ligada'}],device_data:{plate_number:'ABC1D23'}},
  {id:79,name:'HB20',online:'offline',lat:0,lng:0,speed:0,device_data:{}}]}]);
 if(url.includes('/get_history')){assert.match(url,/device_id=77&from_date=2026-12-06&from_time=00%3A00&to_date=2026-12-06&to_time=13%3A40/);
  return ok({distance_sum:'42.1 km',move_duration:'1h 30min',stop_duration:'12h 10min',top_speed:'88 km/h',items:[
   {status:2,show:'06-12-2026 00:00',time:'7h 10min',items:[{lat:-3.09,lng:-60.02,time:'06-12-2026 00:00'}]},
   {status:1,items:[{lat:-3.09,lng:-60.02,time:'06-12-2026 07:10',speed:20},{lat:-3.10,lng:-60.03,time:'06-12-2026 07:20',speed:55},{lat:0,lng:0}]},
   {status:2,show:'06-12-2026 07:40',time:'5h',items:[{lat:-3.10,lng:-60.03,time:'06-12-2026 07:40'}]}]});}
 return ok({error:'inesperado '+url},500);};
const handler=require('../server.js');
(async()=>{const srv=http.createServer(handler);await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 const h={Authorization:'Bearer jwt','x-empresa-id':'emp-1'};
 try{
  let r=await realFetch(base+'/api/rastreadores',{headers:h});const t=await r.text();assert.equal(r.status,200,t);
  assert.ok(!t.includes('chave-secreta')&&!t.includes('123456789012345'),'sem chave nem IMEI');
  const vs=JSON.parse(t).veiculos;const tera=vs.find(v=>v.id===77),gol=vs.find(v=>v.id===78),hb=vs.find(v=>v.id===79);
  assert.equal(tera.lat,-3.0901);assert.equal(tera.lng,-60.0201);assert.equal(tera.andando,false);assert.equal(tera.parado_seg,14*3600+20*60);assert.equal(tera.ignicao,false);
  assert.equal(gol.andando,true);assert.equal(gol.ignicao,true);assert.equal(hb.lat,null,'posição 0,0 não vale');
  r=await realFetch(base+'/api/rastreadores?veiculo=77&de=2026-12-06%2000:00&ate=2026-12-06%2013:40',{headers:h});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));
  assert.equal(j.trajeto.km,42.1);assert.equal(j.trajeto.pontos.length,4,'ponto 0,0 descartado');assert.deepEqual(j.trajeto.pontos[1],[-3.09,-60.02,'06-12-2026 07:10',20]);
  assert.equal(j.trajeto.paradas.length,2);assert.equal(j.trajeto.paradas[0].duracao_seg,7*3600+600);assert.equal(j.trajeto.paradas[1].lat,-3.10);
  r=await realFetch(base+'/api/rastreadores?veiculo=77&de=2026-11-01%2000:00&ate=2026-12-06%2013:40',{headers:h});assert.equal(r.status,400,'no máximo 7 dias');
  r=await realFetch(base+'/api/rastreadores?veiculo=1;x&de=2026-12-06%2000:00&ate=2026-12-06%2013:40',{headers:h});assert.equal(r.status,400);
  modulo=false;r=await realFetch(base+'/api/rastreadores',{headers:h});assert.equal(r.status,403);modulo=true;
  r=await realFetch(base+'/api/rastreadores',{headers:{'x-empresa-id':'emp-1'}});assert.equal(r.status,401,'sem login');
  assert.ok(!chamadas.some(u=>/add_|edit_|destroy_|delete_|send/.test(u)),'nunca altera nada na Strategia');
  delete process.env.STRATEGIA_API_HASH;r=await realFetch(base+'/api/rastreadores',{headers:h});assert.deepEqual(await r.json(),{ativo:false});
  // Regras de alerta
  const {montarLinhas,horas}=await import('../rastreadores-core.mjs');
  const carros=[{id:'c1',placa:'QZA1B23',modelo:'TERA'},{id:'c2',placa:'ABC1D23',modelo:'GOL'},{id:'c3',placa:'MAN0T00',modelo:'ONIX'},{id:'c4',placa:'PAT1O00',modelo:'ARGO',situacao:'Disponível'},{id:'c5',placa:'OFF1L00',modelo:'KWID'},{id:'c6',placa:'SEM0R00',modelo:'MOBI'}];
  const periodos=[{carro_id:'c1',tipo:'locacao',cliente_id:'k1',fim:null},{carro_id:'c2',tipo:'locacao',fim:null},{carro_id:'c3',tipo:'manutencao',fim:null},{carro_id:'c5',tipo:'locacao',fim:null},{carro_id:'c4',tipo:'locacao',fim:'2026-11-01'}];
  const veic=[{id:1,placa:'QZA1B23',andando:false,parado_seg:12.5*3600,online:'online'},{id:2,placa:null,nome:'GOL ABC-1D23',andando:true,parado_seg:0,online:'online'},
   {id:3,placa:'MAN0T00',andando:false,parado_seg:49*3600,online:'online'},{id:4,placa:'PAT1O00',andando:false,parado_seg:300*3600,online:'online'},{id:5,placa:'OFF1L00',online:'offline'},{id:9,placa:'XXX9X99'}];
  const {linhas,sobra}=montarLinhas(carros,periodos,veic);const L=p=>linhas.find(l=>l.carro.placa===p);
  assert.deepEqual(L('QZA1B23').alertas.map(a=>a.tipo),['locado_parado']);assert.match(L('QZA1B23').alertas[0].texto,/12h30/);
  assert.equal(L('ABC1D23').veiculo.id,2,'achou pela placa no nome');assert.deepEqual(L('ABC1D23').alertas,[]);assert.equal(L('ABC1D23').estado.codigo,'andando');
  assert.deepEqual(L('MAN0T00').alertas.map(a=>a.tipo),['manutencao_parada']);
  assert.deepEqual(L('PAT1O00').alertas,[],'carro no pátio parado não avisa');
  assert.deepEqual(L('OFF1L00').alertas.map(a=>a.tipo),['locado_sem_sinal']);
  assert.equal(L('SEM0R00').estado.codigo,'sem');assert.deepEqual(sobra.map(v=>v.id),[9]);
  // 11h59 parado ainda não avisa
  assert.deepEqual(montarLinhas([carros[0]],periodos,[{...veic[0],parado_seg:11.98*3600}]).linhas[0].alertas,[]);
  assert.equal(horas(0.5),'30 min');assert.equal(horas(12),'12h');assert.equal(horas(50),'2 dias e 2h');
  console.log('PASS Rastreadores: servidor (posição, parado há, trajeto, só leitura, acesso) e regras de alerta.');
 }finally{srv.close();}
})().catch(e=>{console.error(e);process.exit(1);});
