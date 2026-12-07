// Rotina diária dos rastreadores: alertas por empresa (mesmas regras da tela), sino sincronizado e e-mail para a lista escolhida
// (ou o e-mail da empresa); empresa sem alerta não recebe e-mail; rota "Enviar agora" só para administrador.
const assert=require('node:assert/strict');
const E1='e1',E2='e2';const sync=[];const realFetch=global.fetch;
global.fetch=async(url,init={})=>{url=String(url);const ok=j=>new Response(JSON.stringify(j),{status:200,headers:{'content-type':'application/json'}});
 if(url.includes('/rest/v1/empresas'))return ok([{id:E1,nome_fantasia:'ALQUILER',email:'empresa@alquiler.test'},{id:E2,nome_fantasia:'TEMPO',email:'tempo@tempo.test'}]);
 if(url.includes('/rest/v1/carros'))return ok([{id:'c1',placa:'QZA3C46',modelo:'GOL',empresa_id:E1},{id:'c2',placa:'QZZ5H15',modelo:'HB20',empresa_id:E1},{id:'c3',placa:'PAT1O00',modelo:'ARGO',empresa_id:E1},{id:'c9',placa:'TMP0O00',modelo:'KWID',empresa_id:E2}]);
 if(url.includes('/rest/v1/frota_periodos'))return ok([{carro_id:'c1',tipo:'locacao',cliente_id:'k1',empresa_id:E1,fim:null},{carro_id:'c2',tipo:'manutencao',empresa_id:E1,fim:null}]);
 if(url.includes('/rest/v1/clientes'))return ok([{id:'k1',nome_completo:'JOÃO LOCATÁRIO'}]);
 if(url.includes('/rest/v1/rastreador_config'))return ok([{empresa_id:E1,emails:['gestor@alquiler.test','frota@alquiler.test']}]);
 if(url.includes('/rpc/rastreador_avisos_sincronizar')){sync.push(JSON.parse(init.body));return ok(1);}
 return realFetch(url,init);};
const strategia={configurado:()=>true,veiculos:async()=>[{id:1,placa:'QZA3C46',online:'offline'},{id:2,placa:'QZZ5H15',andando:false,parado_seg:57*3600,online:'online'},{id:3,placa:'PAT1O00',andando:false,parado_seg:400*3600,online:'online'},{id:9,placa:'TMP0O00',andando:true,online:'online'}]};
const enviados=[];const email={configurado:()=>true,emailValido:e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e||'')),enviar:async m=>{enviados.push(m);}};
(async()=>{const {rodar}=require('../rastreador-avisos.cjs');
 const r=await rodar({supabaseUrl:'https://sb.test',serviceKey:'srv',strategia,email,agora:new Date('2026-12-07T10:00:00Z')});
 assert.deepEqual({empresas:r.empresas,alertas:r.alertas,emails:r.emails},{empresas:2,alertas:2,emails:2},JSON.stringify(r));
 assert.deepEqual(enviados.map(m=>m.para).sort(),['frota@alquiler.test','gestor@alquiler.test'],'vai para a lista escolhida');
 const m=enviados[0];assert.match(m.assunto,/Rastreadores: 2 alerta\(s\) · ALQUILER/);
 assert.match(m.html,/QZA3C46[\s\S]*Locado e sem sinal do rastreador[\s\S]*JOÃO LOCATÁRIO[\s\S]*Conferir rastreador/);
 assert.match(m.html,/QZZ5H15[\s\S]*Em manutenção e parado há 2 dias e 9h[\s\S]*esquecido na oficina/);
 assert.ok(!m.html.includes('PAT1O00'),'carro no pátio não entra');assert.match(m.html,/07\/12\/2026, 06:00/);
 const s1=sync.find(s=>s.p_empresa===E1);assert.deepEqual(s1.p_itens.map(i=>i.tipo).sort(),['locado_sem_sinal','manutencao_parada']);
 const s2=sync.find(s=>s.p_empresa===E2);assert.deepEqual(s2.p_itens,[],'empresa sem alerta: sino limpo e sem e-mail');
 // Sem lista: e-mail da empresa.
 enviados.length=0;const r2=await rodar({supabaseUrl:'https://sb.test',serviceKey:'srv',strategia,email,soEmpresa:E1,agora:new Date()});
 assert.equal(r2.emails,2);
 // Strategia desligada: não faz nada.
 assert.equal((await rodar({supabaseUrl:'x',serviceKey:'x',strategia:{configurado:()=>false}})).motivo,'Strategia não ligada');
 // Rota "Enviar agora": só administrador.
 const http=require('node:http');process.env.SUPABASE_SERVICE_ROLE_KEY='srv';let admin=false;
 const f2=global.fetch;global.fetch=async(url,init)=>String(url).endsWith('/rpc/acesso_admin_empresa')?new Response(JSON.stringify(admin)):String(url).endsWith('/rpc/acesso_modulo')?new Response('true'):f2(url,init);
 const srv=http.createServer(require('../server.js'));await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{const res=await realFetch('http://127.0.0.1:'+srv.address().port+'/api/rastreadores/avisos-agora',{method:'POST',headers:{Authorization:'Bearer jwt','x-empresa-id':E1}});assert.equal(res.status,403,await res.text());}finally{srv.close();}
 console.log('PASS rotina dos rastreadores: alertas por empresa, sino, e-mail para a lista ou para a empresa, só administrador envia agora.');
})().catch(e=>{console.error(e);process.exit(1);});
