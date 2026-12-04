// E-mail pelo Gmail da empresa (senha de app): usa o Gmail quando configurado, manda anexos, responde para a empresa,
// e senha errada vira aviso claro. Sem Gmail, continua usando o Brevo. O Gmail é simulado (nada sai daqui).
const assert=require('node:assert/strict'),path=require('node:path');
const enviados=[];let falhar=null;
require.cache[require.resolve('nodemailer')]={id:'nodemailer',filename:'nodemailer',loaded:true,exports:{createTransport:cfg=>({cfg,sendMail:async m=>{if(falhar)throw falhar;enviados.push({cfg,m});return {messageId:'x'};}})}};
(async()=>{
 delete process.env.BREVO_API_KEY;delete process.env.EMAIL_REMETENTE;
 let c=require('../crlv-envio.cjs');assert.equal(c.configurado(),false);assert.equal(c.provedor(),null);
 process.env.GMAIL_USER='empresa@exemplo.test';process.env.GMAIL_APP_PASSWORD='abcd efgh ijkl mnop';
 assert.equal(c.configurado(),true);assert.equal(c.provedor(),'gmail');
 await c.enviar({para:'cliente@exemplo.test',nome:'ANA\r\nBcc: x',assunto:'CRLV',html:'<p>oi</p>',anexos:[{name:'crlv.pdf',content:Buffer.from('%PDF').toString('base64')}],remetenteNome:'ALQUILER',responderPara:'contato@exemplo.test'});
 const {cfg,m}=enviados[0];
 assert.equal(cfg.host,'smtp.gmail.com');assert.equal(cfg.port,465);assert.equal(cfg.auth.pass,'abcdefghijklmnop','tira os espaços da senha de app');
 assert.deepEqual(m.from,{name:'ALQUILER',address:'empresa@exemplo.test'});assert.equal(m.to.address,'cliente@exemplo.test');assert.ok(!/[\r\n]/.test(m.to.name),'nome sem quebra de linha');
 assert.equal(m.replyTo,'contato@exemplo.test');assert.equal(m.attachments[0].filename,'crlv.pdf');assert.equal(m.attachments[0].content.toString(),'%PDF');
 falhar=Object.assign(new Error('Invalid login'),{code:'EAUTH',responseCode:535});
 await assert.rejects(()=>c.enviar({para:'cliente@exemplo.test',nome:'A',assunto:'x',html:'x',anexos:[]}),/recusou o login/);
 console.log('PASS: e-mail pelo Gmail da empresa — senha de app sem espaços, anexos, responder-para, nome seguro, aviso de senha errada.');
})().catch(e=>{console.error(e);process.exit(1);});
