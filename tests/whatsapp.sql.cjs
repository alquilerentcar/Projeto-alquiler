// WhatsApp no banco: só o administrador cadastra números, só quem tem Locação envia e vê, outra empresa não vê nada.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const db=new PGlite();const E='00000000-0000-0000-0000-0000000000e1',O='00000000-0000-0000-0000-0000000000e2',U='00000000-0000-0000-0000-00000000000a',F='00000000-0000-0000-0000-00000000000b';
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table public.empresas(id uuid primary key);insert into public.empresas values('${E}'),('${O}');
 create function public.acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid() in ('${U}'::uuid,'${F}'::uuid) and p='${E}'::uuid and m='locacao'$$;
 create function public.acesso_admin_empresa(p uuid) returns boolean language sql stable as $$select auth.uid()='${U}'::uuid and p='${E}'::uuid$$;`);
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/whatsapp.sql','utf8'));
 const como=async(uid,sql,args=[])=>{await db.exec(`set test.uid='${uid}';set role authenticated`);try{return (await db.query(sql,args)).rows[0];}catch(e){return {erro:e.message};}finally{await db.exec('reset role')}};

 assert.match((await como(F,`select public.whatsapp_numero_salvar($1,null,'123456789012345','92999990000','Comercial',null,true) id`,[E])).erro,/administrador/,'funcionário não cadastra número');
 const n=(await como(U,`select public.whatsapp_numero_salvar($1,null,'123456789012345','(92) 99999-0000','Comercial','Atendimento e IA',true) id`,[E])).id;
 assert.ok(n);
 assert.equal((await db.query('select numero from public.whatsapp_numeros')).rows[0].numero,'5592999990000','coloca o 55 na frente');
 assert.equal((await como(F,'select public.whatsapp_numero_envio($1,$2) v',[E,n])).v,'123456789012345');
 assert.match((await como(F,'select public.whatsapp_numero_envio($1,$2) v',[O,n])).erro,/Sem permissão/,'outra empresa não usa o número');

 // Chegou mensagem (o servidor grava com a chave de serviço) e a equipe responde.
 await db.query(`insert into public.whatsapp_mensagens(empresa_id,numero_id,contato,contato_nome,direcao,tipo,texto,wamid,status) values($1,$2,'5592988887777','Fulano','entrada','text','Quero alugar','wamid.A','recebido')`,[E,n]);
 assert.ok((await como(F,`select public.whatsapp_registrar_envio($1,$2,'+55 92 98888-7777','text','Temos carros!',null,'wamid.B',null) id`,[E,n])).id);
 const conv=(await como(F,'select public.whatsapp_conversas($1) c',[E])).c;
 assert.equal(conv.length,1);assert.equal(conv[0].nome,'Fulano');assert.equal(conv[0].janela_aberta,true);assert.equal(conv[0].ultimo_texto,'Temos carros!');
 const msgs=(await como(F,'select public.whatsapp_mensagens_contato($1,$2) m',[E,'5592988887777'])).m;
 assert.deepEqual(msgs.map(m=>m.direcao),['entrada','saida']);
 assert.equal((await db.query("select enviado_por::text from public.whatsapp_mensagens where wamid='wamid.B'")).rows[0].enviado_por,F,'registra quem enviou');
 assert.match((await como(O,'select public.whatsapp_conversas($1) c',[E])).erro,/Sem permissão/);
 assert.match((await como(U,'select * from public.whatsapp_mensagens')).erro||'',/permission denied/,'tabela só pelas funções');
 console.log('PASS sql: WhatsApp — números só pelo administrador, envio e conversas só com acesso à Locação, sem acesso direto à tabela.');
})().catch(e=>{console.error(e);process.exit(1);});
