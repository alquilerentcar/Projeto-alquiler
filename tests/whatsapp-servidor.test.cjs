// WhatsApp no servidor com a Meta e o Supabase simulados: liga o webhook, recusa aviso sem assinatura,
// grava mensagens recebidas e status, envia texto e PDF (sobe o arquivo e manda como documento).
const assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto');
process.env.WHATSAPP_TOKEN='tok-teste';process.env.WHATSAPP_APP_SECRET='segredo-teste';process.env.WHATSAPP_VERIFY_TOKEN='frase-teste';process.env.SUPABASE_SERVICE_ROLE_KEY='srv-teste';
const chamadas=[];const realFetch=global.fetch;
global.fetch=async(url,init={})=>{url=String(url);if(url.startsWith('http://127.0.0.1'))return realFetch(url,init);
 chamadas.push({url,method:init.method||'GET',headers:init.headers||{},body:init.body});
 const ok=(j,st=200)=>new Response(typeof j==='string'?j:JSON.stringify(j),{status:st,headers:{'content-type':'application/json'}});
 if(url.endsWith('/rpc/acesso_modulo'))return ok(true);
 if(url.endsWith('/rpc/whatsapp_numero_envio'))return ok('123456789012345');
 if(url.endsWith('/rpc/whatsapp_registrar_envio'))return ok('"x"');
 if(url.includes('/storage/v1/object/authenticated/cadastro-convites/'))return new Response(Buffer.from('%PDF-1.4 cnh'),{status:200,headers:{'content-type':'application/pdf'}});
 if(url.includes('/rest/v1/whatsapp_numeros?'))return ok([{id:'num-1',empresa_id:'emp-1',phone_number_id:'123456789012345'}]);
 if(url.includes('/rest/v1/whatsapp_mensagens'))return new Response(null,{status:201});
 if(url.endsWith('/123456789012345/media'))return ok({id:'media-9'});
 if(url.endsWith('/123456789012345/messages')){const b=JSON.parse(init.body);if(b.to==='5592900000000')return ok({error:{code:131047,message:'Re-engagement message'}},400);return ok({messages:[{id:'wamid.SAIU'}]});}
 return ok({error:'inesperado '+url},500);};
const handler=require('../server.js');
(async()=>{const srv=http.createServer(handler);await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 try{
  // Ligar o webhook
  let r=await realFetch(base+'/api/whatsapp-webhook?hub.mode=subscribe&hub.verify_token=frase-teste&hub.challenge=4242');assert.equal(r.status,200);assert.equal(await r.text(),'4242');
  r=await realFetch(base+'/api/whatsapp-webhook?hub.mode=subscribe&hub.verify_token=errada&hub.challenge=4242');assert.equal(r.status,403);
  // Aviso da Meta
  const aviso=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'123456789012345'},contacts:[{wa_id:'5592988887777',profile:{name:'Fulano'}}],
   messages:[{from:'5592988887777',id:'wamid.ENTROU',timestamp:'1764700000',type:'text',text:{body:'Quais carros tem?'}},{from:'5592988887777',id:'wamid.DOC',timestamp:'1764700001',type:'document',document:{id:'m1',filename:'cnh.pdf',caption:'minha cnh'}}],
   statuses:[{id:'wamid.SAIU',status:'read',timestamp:'1764700002'}]}}]}]});
  r=await realFetch(base+'/api/whatsapp-webhook',{method:'POST',body:aviso,headers:{'x-hub-signature-256':'sha256='+'0'.repeat(64)}});assert.equal(r.status,401,'sem assinatura certa não grava');
  assert.equal(chamadas.filter(c=>c.url.includes('whatsapp_mensagens')).length,0);
  const sig='sha256='+crypto.createHmac('sha256','segredo-teste').update(aviso).digest('hex');
  r=await realFetch(base+'/api/whatsapp-webhook',{method:'POST',body:aviso,headers:{'x-hub-signature-256':sig}});assert.equal(r.status,200);assert.deepEqual(await r.json(),{mensagens:2,status:1});
  const ins=chamadas.find(c=>c.method==='POST'&&c.url.includes('/rest/v1/whatsapp_mensagens'));const linhas=JSON.parse(ins.body);
  assert.equal(linhas[0].texto,'Quais carros tem?');assert.equal(linhas[0].contato_nome,'Fulano');assert.equal(linhas[0].empresa_id,'emp-1');assert.equal(linhas[1].arquivo_nome,'cnh.pdf');assert.equal(linhas[1].texto,'minha cnh');
  assert.equal(ins.headers.Authorization,'Bearer srv-teste');
  const pat=chamadas.find(c=>c.method==='PATCH');assert.match(pat.url,/wamid=eq\.wamid\.SAIU/);assert.equal(JSON.parse(pat.body).status,'read');
  // Enviar texto
  const h={Authorization:'Bearer jwt-usuario','x-empresa-id':'emp-1','Content-Type':'application/json'};
  r=await realFetch(base+'/api/whatsapp-enviar',{method:'POST',headers:h,body:JSON.stringify({numero_id:'num-1',para:'5592988887777',texto:'Olá!'})});
  assert.equal(r.status,200);assert.equal((await r.json()).wamid,'wamid.SAIU');
  const msg=chamadas.filter(c=>c.url.endsWith('/messages')).at(-1);assert.equal(msg.headers.Authorization,'Bearer tok-teste');assert.deepEqual(JSON.parse(msg.body).text.body,'Olá!');
  // Enviar PDF da CNH com nome e CPF
  r=await realFetch(base+'/api/whatsapp-enviar',{method:'POST',headers:h,body:JSON.stringify({numero_id:'num-1',para:'5592977776666',texto:'Nome: FULANO\nCPF: 000',arquivo:{bucket:'cadastro-convites',caminho:'abc/cnh/x.pdf',nome:'CNH FULANO.pdf'}})});
  assert.equal(r.status,200);
  const st=chamadas.find(c=>c.url.includes('/storage/v1/object/authenticated/'));assert.equal(st.headers.Authorization,'Bearer jwt-usuario','arquivo lido com a sessão de quem envia');
  const doc=JSON.parse(chamadas.filter(c=>c.url.endsWith('/messages')).at(-1).body);assert.equal(doc.type,'document');assert.equal(doc.document.id,'media-9');assert.equal(doc.document.filename,'CNH FULANO.pdf');assert.match(doc.document.caption,/CPF/);
  // Fora das 24 horas
  r=await realFetch(base+'/api/whatsapp-enviar',{method:'POST',headers:h,body:JSON.stringify({numero_id:'num-1',para:'5592900000000',texto:'Oi'})});
  assert.equal(r.status,502);assert.match((await r.json()).error,/24 horas/);
  assert.ok(JSON.parse(chamadas.filter(c=>c.url.endsWith('/rpc/whatsapp_registrar_envio')).at(-1).body).p_erro,'registra a falha');
  // Sem login
  r=await realFetch(base+'/api/whatsapp-enviar',{method:'POST',headers:{'Content-Type':'application/json','x-empresa-id':'emp-1'},body:'{}'});assert.equal(r.status,401);
  console.log('PASS servidor: WhatsApp — webhook ligado e conferido pela assinatura, mensagens gravadas, texto e PDF enviados, aviso de 24 horas.');
 }finally{srv.close();}
})().catch(e=>{console.error(e);process.exit(1);});
