// Pix do app do locatário: gera no Mercado Pago, registra e dá baixa pelo aviso (Mercado Pago e Supabase simulados).
const assert=require('assert');
process.env.MERCADOPAGO_ACCESS_TOKEN='TESTE';process.env.SUPABASE_SERVICE_ROLE_KEY=process.env.SUPABASE_SERVICE_ROLE_KEY||'servico-teste';
const chamadas=[];const ID='11111111-1111-4111-8111-111111111111';
global.fetch=async(url,op={})=>{const corpo=op.body?JSON.parse(op.body):null;chamadas.push({url:String(url),corpo,headers:op.headers});
 const J=(d,s=200)=>({ok:s<300,status:s,json:async()=>d,text:async()=>JSON.stringify(d)});
 if(/rpc\/app_pix_preparar/.test(url))return J({id:ID,valor:340,status:'criando',expira_em:'2026-12-10T04:00:00Z',quantidade:3,email:'',nome:'JOÃO TESTE'});
 if(/rpc\/app_pix_registrar/.test(url))return J(null);
 if(/rpc\/app_pix_confirmar_servico/.test(url))return J({ok:true,baixados:3});
 if(url==='https://api.mercadopago.com/v1/payments')return J({id:987,point_of_interaction:{transaction_data:{qr_code:'0002PIX',qr_code_base64:'iVBOR',ticket_url:'https://mp.test/t'}}},201);
 if(/v1\/payments\/987$/.test(url))return J({id:987,status:'approved',external_reference:ID,transaction_amount:340,date_approved:'2026-12-09T20:00:00.000-04:00'});
 if(/v1\/payments\/555$/.test(url))return J({id:555,status:'pending',external_reference:ID,transaction_amount:340});
 throw new Error('inesperado '+url);};
const api=require('../app-locatario/api/acesso.js');
(async()=>{
 const r=await api.acao({acao:'pix'},'1.1.1.1','Bearer '+'a'.repeat(40));
 assert.equal(r.pix.qr_code,'0002PIX');assert.equal(r.pix.link,'https://mp.test/t');
 const mp=chamadas.find(c=>c.url==='https://api.mercadopago.com/v1/payments');
 assert.equal(mp.corpo.transaction_amount,340);assert.equal(mp.corpo.payment_method_id,'pix');assert.equal(mp.corpo.external_reference,ID);
 assert.equal(mp.corpo.date_of_expiration,'2026-12-10T00:00:00.000-04:00');assert.equal(mp.headers['X-Idempotency-Key'],ID);
 assert(chamadas.some(c=>/app_pix_registrar/.test(c.url)&&c.corpo.p_mp_id==='987'));
 await assert.rejects(api.acao({acao:'pix'},'1.1.1.1',''),/Entre de novo/);
 // Parcial: o valor escolhido vai para o banco; valor inválido nem chega lá.
 chamadas.length=0;await api.acao({acao:'pix',valor:150.5},'1.1.1.1','Bearer '+'a'.repeat(40));
 assert.deepEqual(chamadas.find(c=>/app_pix_preparar/.test(c.url)).corpo,{p_valor:150.5});
 chamadas.length=0;await assert.rejects(api.acao({acao:'pix',valor:0.5},'1.1.1.1','Bearer '+'a'.repeat(40)),/R\$ 1,00/);
 await assert.rejects(api.acao({acao:'pix',valor:'abc'},'1.1.1.1','Bearer '+'a'.repeat(40)),/R\$ 1,00/);assert.equal(chamadas.length,0);
 chamadas.length=0;await api.avisoMp({type:'payment',data:{id:'987'}},new URLSearchParams());
 const c=chamadas.find(x=>/app_pix_confirmar_servico/.test(x.url));assert(c);assert.deepEqual([c.corpo.p_id,c.corpo.p_mp_id,c.corpo.p_valor],[ID,'987',340]);
 chamadas.length=0;await api.avisoMp({type:'payment',data:{id:'555'}},new URLSearchParams());
 assert(!chamadas.some(x=>/confirmar/.test(x.url)),'pendente não dá baixa');
 chamadas.length=0;await api.avisoMp({type:'payment',data:{id:'abc;drop'}},new URLSearchParams());assert.equal(chamadas.length,0);
 console.log('app-pix ok');})().catch(e=>{console.error(e);process.exit(1);});
