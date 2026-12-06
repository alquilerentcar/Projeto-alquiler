// Chat "Informar erro": usuário envia e vê só os seus; desenvolvedor vê todos e responde; outro usuário não responde.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const db=new PGlite();const E='00000000-0000-0000-0000-0000000000e1',A='00000000-0000-0000-0000-00000000000a',B='00000000-0000-0000-0000-00000000000b',D='00000000-0000-0000-0000-00000000000d';
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table public.empresas(id uuid primary key,nome_fantasia text);insert into public.empresas values('${E}','ALQUILER');
 create table public.usuarios_empresa(id uuid primary key default gen_random_uuid(),auth_user_id uuid,empresa_id uuid,nome text);
 insert into public.usuarios_empresa(auth_user_id,empresa_id,nome) values('${A}','${E}','ANA'),('${B}','${E}','BRUNO');
 create function public.acesso_desenvolvedor() returns boolean language sql stable as $$select auth.uid()='${D}'::uuid$$;`);
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/sistema_relatos.sql','utf8'));
 const como=async(uid,sql,args=[])=>{await db.exec(`set test.uid='${uid}';set role authenticated`);try{return (await db.query(sql,args)).rows[0];}catch(e){return {erro:e.message};}finally{await db.exec('reset role')}};
 const id=(await como(A,`select public.sistema_relato_enviar($1,'/locacao/frota','O botão salvar não funciona','{"navegador":"Edge"}') v`,[E])).v;assert.ok(id);
 await como(B,`select public.sistema_relato_enviar($1,'/financeiro','Valor errado') v`,[E]);
 assert.match((await como(A,`select public.sistema_relato_enviar($1,'x','  ') v`,[E])).erro,/Escreva/);
 assert.match((await como('',`select public.sistema_relato_enviar($1,'x','teste') v`,[E])).erro,/Entre no sistema/);
 const daAna=(await como(A,'select public.sistema_relatos_listar() v')).v;assert.equal(daAna.length,1);assert.equal(daAna[0].usuario_nome,'ANA');assert.equal(daAna[0].empresa,'ALQUILER');assert.equal(daAna[0].detalhes,undefined,'detalhes não voltam na lista');
 assert.equal((await como(D,'select public.sistema_relatos_listar() v')).v.length,2,'suporte vê todos');
 assert.match((await como(B,`select public.sistema_relato_responder($1,'ok','resolvido') v`,[id])).erro,/suporte/);
 await como(D,`select public.sistema_relato_responder($1,'Corrigido, atualize a página.','resolvido') v`,[id]);
 const r=(await como(A,'select public.sistema_relatos_listar() v')).v[0];assert.equal(r.status,'resolvido');assert.equal(r.resposta,'Corrigido, atualize a página.');
 assert.match((await como(A,'select count(*) from public.sistema_relatos')).erro,/permission denied/,'tabela fechada');
 console.log('PASS SQL: chat de erros (enviar, listar só os seus, suporte vê todos e responde).');
})().catch(e=>{console.error(e);process.exit(1)});
